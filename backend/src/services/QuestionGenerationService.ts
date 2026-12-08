import { randomUUID } from 'node:crypto';
import {
  ActionItem,
  AiProcessingReport,
  ClarificationQuestion,
  DiscussionPoint,
  ProposedDecision,
  RejectedProposal,
  RiskItem,
} from '../types/domain.js';
import { DuplicateSuppressionService } from './DuplicateSuppressionService.js';
import { HuggingFaceService } from './HuggingFaceService.js';
import { ScopeDecisionService } from './ScopeDecisionService.js';
import { SourceEvidenceService } from './SourceEvidenceService.js';

export class QuestionGenerationService {
  private readonly hfService: HuggingFaceService;
  private readonly evidenceService: SourceEvidenceService;
  private readonly duplicateService: DuplicateSuppressionService;
  private readonly scopeService: ScopeDecisionService;

  constructor(deps: {
    hfService: HuggingFaceService;
    evidenceService: SourceEvidenceService;
    duplicateService: DuplicateSuppressionService;
    scopeService: ScopeDecisionService;
  }) {
    this.hfService = deps.hfService;
    this.evidenceService = deps.evidenceService;
    this.duplicateService = deps.duplicateService;
    this.scopeService = deps.scopeService;
  }

  /**
   * Process unprocessed finalized transcript segments for a session using Hugging Face,
   * validating structured output via Zod, verifying source quotes, detecting conflicts,
   * extracting evidence-linked action items & brief intelligence, and suppressing duplicates.
   */
  public async processFinalizedSegments(sessionId: string): Promise<AiProcessingReport> {
    const session = this.scopeService.getSession(sessionId);
    const finalizedSegments = session.transcriptSegments.filter((s) => s.isFinal);
    const pendingSegments = finalizedSegments.filter((s) => !s.processedForAi);

    if (pendingSegments.length === 0) {
      return {
        processedSegmentIds: [],
        addedQuestions: [],
        suppressedQuestionsCount: 0,
        addedDecisions: [],
        addedActionItems: [],
        rejectedProposals: [],
      };
    }

    this.scopeService.recomputeOpenScopeDecisions(session);

    const aiOutput = await this.hfService.analyzeTranscript({
      newFinalizedSegments: pendingSegments,
      allFinalizedSegments: finalizedSegments,
      openScopeDecisions: session.openScopeDecisions,
      existingOpenQuestions: session.questions
        .filter((q) => q.status === 'open')
        .map((q) => q.question),
    });

    const addedQuestions: ClarificationQuestion[] = [];
    const addedDecisions: ProposedDecision[] = [];
    const addedActionItems: ActionItem[] = [];
    const rejectedProposals: RejectedProposal[] = [];
    let suppressedQuestionsCount = 0;

    for (const item of aiOutput.items) {
      const evidenceCheck = this.evidenceService.verifyQuote(
        item.evidence.quote,
        item.evidence.transcriptSegmentId,
        finalizedSegments
      );

      if (!evidenceCheck.valid || !evidenceCheck.evidence || !evidenceCheck.matchedSegmentText) {
        if (item.proposedDecision) {
          rejectedProposals.push({
            field: item.proposedDecision.field,
            value: item.proposedDecision.value,
            quote: item.evidence.quote,
            reason: evidenceCheck.reason ?? 'Quote verification failed.',
          });
        }
        continue;
      }

      let detectedConflictForItem = false;

      if (item.proposedDecision) {
        const supportCheck = this.evidenceService.verifyProposalSupport(
          item.proposedDecision.field,
          item.proposedDecision.value,
          evidenceCheck.matchedSegmentText,
          evidenceCheck.evidence.quote
        );

        if (!supportCheck.supported) {
          rejectedProposals.push({
            field: item.proposedDecision.field,
            value: item.proposedDecision.value,
            quote: evidenceCheck.evidence.quote,
            reason: supportCheck.reason ?? 'Proposed value is not supported by evidence.',
          });
        } else {
          const conflicts = this.evidenceService.findConflictingDecisions(
            item.proposedDecision.field,
            item.proposedDecision.value,
            session.proposedDecisions
          );

          if (conflicts.length > 0) {
            detectedConflictForItem = true;
            const conflictSummary = `Conflicting ${item.proposedDecision.field} values detected: ${conflicts
              .map((c) => `"${c.value}"`)
              .join(', ')} vs "${item.proposedDecision.value}".`;

            this.scopeService.markDecisionsConflicting(
              sessionId,
              conflicts.map((c) => c.id),
              conflictSummary
            );

            const conflictDecision = this.scopeService.addProposedDecision(sessionId, {
              field: item.proposedDecision.field,
              value: item.proposedDecision.value,
              evidence: evidenceCheck.evidence,
              status: 'unresolved',
              conflictReason: conflictSummary,
            });
            addedDecisions.push(conflictDecision);
          } else {
            const alreadyProposedSame = session.proposedDecisions.some(
              (d) =>
                d.field === item.proposedDecision?.field &&
                d.value.toLowerCase() === item.proposedDecision.value.toLowerCase() &&
                d.status !== 'rejected'
            );

            if (!alreadyProposedSame) {
              const decision = this.scopeService.addProposedDecision(sessionId, {
                field: item.proposedDecision.field,
                value: item.proposedDecision.value,
                evidence: evidenceCheck.evidence,
                status: item.status === 'unresolved' ? 'unresolved' : 'pending_approval',
                conflictReason: null,
              });
              addedDecisions.push(decision);
            }
          }
        }
      }

      const candidateQuestionText =
        item.question?.trim() ||
        (detectedConflictForItem && item.proposedDecision
          ? `Which ${item.proposedDecision.field.replace('_', ' ')} should be confirmed given the conflicting client statements?`
          : '');

      if (candidateQuestionText) {
        const isDuplicate = this.duplicateService.isDuplicateQuestion(
          candidateQuestionText,
          item.relatedField,
          session.questions,
          { allowConflictFollowUp: detectedConflictForItem }
        );

        if (isDuplicate) {
          suppressedQuestionsCount += 1;
        } else {
          const question = this.scopeService.addQuestion(sessionId, {
            question: candidateQuestionText,
            relatedField: item.relatedField,
            priority: detectedConflictForItem ? 'high' : item.priority,
            evidence: evidenceCheck.evidence,
            status: 'open',
          });
          addedQuestions.push(question);
        }
      }
    }

    // Verify & store evidence-linked action items (defaulting missing owner/deadline safely).
    if (aiOutput.actionItems?.length) {
      for (const rawAction of aiOutput.actionItems) {
        const evidenceCheck = this.evidenceService.verifyQuote(
          rawAction.evidence.quote,
          rawAction.evidence.transcriptSegmentId,
          finalizedSegments
        );
        if (!evidenceCheck.valid || !evidenceCheck.evidence) {
          // Do not present unverified action items as verified.
          continue;
        }

        const owner = rawAction.owner?.trim() || 'Unassigned';
        const deadline = rawAction.deadline?.trim() || 'No deadline mentioned';

        // If AI claimed a specific deadline, verify it actually appears in the segment; otherwise mark No deadline mentioned.
        const safeDeadline =
          deadline !== 'No deadline mentioned' &&
          evidenceCheck.matchedSegmentText &&
          this.evidenceService.verifyProposalSupport(
            'deadline',
            deadline,
            evidenceCheck.matchedSegmentText,
            evidenceCheck.evidence.quote
          ).supported
            ? deadline
            : 'No deadline mentioned';

        const created = this.scopeService.addActionItem(sessionId, {
          description: rawAction.description,
          owner,
          deadline: safeDeadline,
          priority: rawAction.priority,
          evidence: evidenceCheck.evidence,
          evidenceStatus: 'verified',
          timestamp: evidenceCheck.evidence.timestamp ?? new Date().toISOString(),
        });

        if (created) {
          addedActionItems.push(created);
        }
      }
    }

    // Verify discussion points and risks against finalized transcript segments.
    const verifiedDiscussionPoints: DiscussionPoint[] = [];
    for (const dp of aiOutput.discussionPoints ?? []) {
      const check = this.evidenceService.verifyQuote(
        dp.evidence.quote,
        dp.evidence.transcriptSegmentId,
        finalizedSegments
      );
      if (check.valid && check.evidence) {
        verifiedDiscussionPoints.push({
          id: randomUUID(),
          topic: dp.topic,
          summary: dp.summary,
          evidence: check.evidence,
          evidenceStatus: 'verified',
          timestamp: check.evidence.timestamp ?? new Date().toISOString(),
        });
      }
    }

    const verifiedRisks: RiskItem[] = [];
    for (const risk of aiOutput.risksAndBlockers ?? []) {
      const check = this.evidenceService.verifyQuote(
        risk.evidence.quote,
        risk.evidence.transcriptSegmentId,
        finalizedSegments
      );
      if (check.valid && check.evidence) {
        verifiedRisks.push({
          id: randomUUID(),
          description: risk.description,
          severity: risk.severity,
          evidence: check.evidence,
          evidenceStatus: 'verified',
        });
      }
    }

    this.scopeService.updateIntelligence(sessionId, {
      executiveSummary: aiOutput.executiveSummary,
      topics: aiOutput.topics,
      discussionPoints: verifiedDiscussionPoints,
      risksAndBlockers: verifiedRisks,
    });

    for (const seg of pendingSegments) {
      seg.processedForAi = true;
    }

    this.scopeService.recomputeOpenScopeDecisions(session);
    this.scopeService.rebuildTimeline(session);

    return {
      processedSegmentIds: pendingSegments.map((s) => s.id),
      addedQuestions,
      suppressedQuestionsCount,
      addedDecisions,
      addedActionItems,
      rejectedProposals,
    };
  }
}
