import {
  AiProcessingReport,
  ClarificationQuestion,
  ProposedDecision,
  RejectedProposal,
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
   * and suppressing duplicate clarification questions.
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

    // Mark segments as processed only after AI + validation succeeded cleanly.
    for (const seg of pendingSegments) {
      seg.processedForAi = true;
    }

    this.scopeService.recomputeOpenScopeDecisions(session);

    return {
      processedSegmentIds: pendingSegments.map((s) => s.id),
      addedQuestions,
      suppressedQuestionsCount,
      addedDecisions,
      rejectedProposals,
    };
  }
}
