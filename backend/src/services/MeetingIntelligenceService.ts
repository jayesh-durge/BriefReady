import {
  AskMeetingResponse,
  FollowUpDraft,
  MeetingScorecard,
  ScopeSession,
  SourceEvidence,
} from '../types/domain.js';
import { HuggingFaceService } from './HuggingFaceService.js';
import { normalizeForComparison, SourceEvidenceService } from './SourceEvidenceService.js';

export class MeetingIntelligenceService {
  private readonly hfService: HuggingFaceService;
  private readonly evidenceService: SourceEvidenceService;

  constructor(deps: {
    hfService: HuggingFaceService;
    evidenceService: SourceEvidenceService;
  }) {
    this.hfService = deps.hfService;
    this.evidenceService = deps.evidenceService;
  }

  /**
   * Compute measurable meeting indicators strictly from real session state (no fabricated scores).
   */
  public computeScorecard(session: ScopeSession): MeetingScorecard {
    const actionItemsTotal = session.actionItems.length;
    const actionItemsCompleted = session.actionItems.filter(
      (a) => a.status === 'completed'
    ).length;
    const actionItemsUnassigned = session.actionItems.filter(
      (a) => a.owner === 'Unassigned'
    ).length;
    const actionItemCompletionPct =
      actionItemsTotal === 0
        ? 0
        : Math.round((actionItemsCompleted / actionItemsTotal) * 100);

    const decisionsCaptured = session.proposedDecisions.length;
    const decisionsApproved = session.proposedDecisions.filter(
      (d) => d.status === 'approved'
    ).length;
    const decisionsPendingOrUnresolved = session.proposedDecisions.filter(
      (d) => d.status === 'pending_approval' || d.status === 'unresolved'
    ).length;

    const totalQuestions = session.questions.length;
    const unresolvedQuestions = session.questions.filter((q) => q.status === 'open').length;

    // Verified evidence rate across action items + discussion points + risks
    const totalEvidencedClaims =
      session.actionItems.length +
      session.intelligence.discussionPoints.length +
      session.intelligence.risksAndBlockers.length;
    const verifiedClaims =
      session.actionItems.filter((a) => a.evidenceStatus === 'verified').length +
      session.intelligence.discussionPoints.filter((d) => d.evidenceStatus === 'verified')
        .length +
      session.intelligence.risksAndBlockers.filter((r) => r.evidenceStatus === 'verified')
        .length;
    const verifiedEvidenceRatePct =
      totalEvidencedClaims === 0
        ? 100
        : Math.round((verifiedClaims / totalEvidencedClaims) * 100);

    const speakerCounts = new Map<string, number>();
    const finalized = session.transcriptSegments.filter((s) => s.isFinal);
    for (const seg of finalized) {
      speakerCounts.set(seg.speaker, (speakerCounts.get(seg.speaker) ?? 0) + 1);
    }
    const speakerDistribution = Array.from(speakerCounts.entries()).map(
      ([speaker, segments]) => ({
        speaker,
        segments,
        sharePct: finalized.length === 0 ? 0 : Math.round((segments / finalized.length) * 100),
      })
    );

    const topicCounts = new Map<string, number>();
    for (const t of session.intelligence.topics) {
      topicCounts.set(t, (topicCounts.get(t) ?? 0) + 1);
    }
    for (const dp of session.intelligence.discussionPoints) {
      topicCounts.set(dp.topic, (topicCounts.get(dp.topic) ?? 0) + 1);
    }
    const topicDistribution = Array.from(topicCounts.entries()).map(([topic, count]) => ({
      topic,
      count,
    }));

    return {
      actionItemsTotal,
      actionItemsCompleted,
      actionItemsUnassigned,
      actionItemCompletionPct,
      decisionsCaptured,
      decisionsApproved,
      decisionsPendingOrUnresolved,
      unresolvedQuestions,
      totalQuestions,
      verifiedEvidenceRatePct,
      speakerDistribution,
      topicDistribution,
      formulas: {
        actionItemCompletionPct: 'completed_action_items / total_action_items * 100',
        verifiedEvidenceRatePct: 'verified_claims / total_extracted_claims * 100',
        speakerDistribution: 'speaker_finalized_segments / total_finalized_segments * 100',
      },
    };
  }

  /**
   * Grounded Q&A over the meeting transcript. Uses Hugging Face when configured,
   * verifies returned quotes against finalized segments, and falls back to
   * deterministic transcript search when HF is unavailable.
   */
  public async askMeeting(
    session: ScopeSession,
    question: string
  ): Promise<AskMeetingResponse> {
    const finalized = session.transcriptSegments.filter((s) => s.isFinal);
    if (finalized.length === 0) {
      return {
        question,
        answer: 'No finalized transcript segments are available yet to answer this question.',
        grounded: false,
        evidence: [],
      };
    }

    if (this.hfService.isConfigured()) {
      try {
        const aiResult = await this.hfService.answerMeetingQuestion(question, session);
        const verifiedEvidence: SourceEvidence[] = [];
        for (const ev of aiResult.evidence) {
          const check = this.evidenceService.verifyQuote(
            ev.quote,
            ev.transcriptSegmentId,
            finalized
          );
          if (check.valid && check.evidence) {
            verifiedEvidence.push(check.evidence);
          }
        }

        if (aiResult.grounded && verifiedEvidence.length === 0) {
          return {
            question,
            answer: 'The transcript does not contain verified evidence to answer this.',
            grounded: false,
            evidence: [],
          };
        }

        return {
          question,
          answer: aiResult.answer,
          grounded: aiResult.grounded && verifiedEvidence.length > 0,
          evidence: verifiedEvidence,
        };
      } catch {
        // Fall through to deterministic transcript search if upstream AI fails or times out.
      }
    }

    return this.deterministicAskFallback(session, question);
  }

  public generateFollowUp(session: ScopeSession): FollowUpDraft {
    const projectName = session.brief.projectName || 'Project Scope Review';
    const summaryText =
      session.intelligence.executiveSummary ||
      session.brief.summary ||
      'Thank you for sharing your project requirements. Below is the verified scope summary and open items.';

    const approvedDecisions = session.proposedDecisions.filter(
      (d) => d.status === 'approved'
    );
    const openQuestions = session.questions.filter((q) => q.status === 'open');

    const decisionLines = approvedDecisions.length
      ? approvedDecisions.map((d) => `- **${d.field.replace('_', ' ')}:** ${d.value}`).join('\n')
      : '- No decisions have been formally approved yet.';

    const actionLines = session.actionItems.length
      ? session.actionItems
          .map(
            (a) =>
              `- [${a.status === 'completed' ? 'x' : ' '}] ${a.description} (Owner: ${a.owner} | Deadline: ${a.deadline})`
          )
          .join('\n')
      : '- No action items captured yet.';

    const agendaLines = openQuestions.length
      ? openQuestions.map((q, idx) => `${idx + 1}. ${q.question}`).join('\n')
      : '1. Confirm final deliverables and sign-off timeline.';

    const followUpEmail = [
      `Subject: ${projectName} — Scope Recap & Next Steps`,
      '',
      'Hi there,',
      '',
      `Thanks for your time today discussing ${projectName}. Here is a quick summary of what we confirmed and what we still need to finalize:`,
      '',
      'Confirmed Decisions:',
      approvedDecisions.length
        ? approvedDecisions.map((d) => `• ${d.field.replace('_', ' ')}: ${d.value}`).join('\n')
        : '• Pending confirmation on key scope items.',
      '',
      'Action Items:',
      session.actionItems.length
        ? session.actionItems
            .map((a) => `• ${a.description} (${a.owner} — ${a.deadline})`)
            .join('\n')
        : '• Review open clarification questions below.',
      '',
      'Open Questions for Confirmation:',
      openQuestions.length
        ? openQuestions.map((q) => `• ${q.question}`).join('\n')
        : '• None remaining.',
      '',
      'Best regards,',
      'BriefReady Live Workspace',
    ].join('\n');

    const meetingRecap = [
      `# ${projectName} — Meeting Recap`,
      '',
      '## Executive Summary',
      summaryText,
      '',
      '## Confirmed Decisions',
      decisionLines,
      '',
      '## Action Items',
      actionLines,
      '',
      '## Open Questions',
      openQuestions.length
        ? openQuestions.map((q) => `- ${q.question}`).join('\n')
        : '- None.',
    ].join('\n');

    const nextMeetingAgenda = [
      `# Next Meeting Agenda — ${projectName}`,
      '',
      agendaLines,
    ].join('\n');

    return {
      followUpEmail,
      meetingRecap,
      taskListMarkdown: actionLines,
      professionalSummary: summaryText,
      nextMeetingAgenda,
      generatedAt: new Date().toISOString(),
    };
  }

  public exportMarkdown(session: ScopeSession): string {
    const lines: string[] = [
      `# ${session.brief.projectName || 'Project Brief'}`,
      '',
      `- **Session ID:** ${session.id}`,
      `- **Source:** ${session.sourceType}`,
      `- **Updated:** ${session.brief.updatedAt}`,
      '',
      '## Executive Summary',
      session.intelligence.executiveSummary || session.brief.summary || 'No summary yet.',
      '',
      '## Confirmed Scope',
      `- **Launch Date:** ${session.brief.deadline ?? 'No deadline mentioned'}`,
      `- **Content Owner:** ${session.brief.contentOwner ?? 'Unassigned'}`,
      `- **Pages / Scope:** ${session.brief.pages ?? 'Not specified'}`,
      `- **Budget:** ${session.brief.budget ?? 'Not specified'}`,
      `- **Technology:** ${session.brief.techStack ?? 'Not specified'}`,
      `- **Design Direction:** ${session.brief.designStyle ?? 'Not specified'}`,
      `- **Target Audience:** ${session.brief.targetAudience ?? 'Not specified'}`,
      '',
      '## Confirmed Deliverables',
      ...(session.brief.confirmedDeliverables.length
        ? session.brief.confirmedDeliverables.map((d) => `- [x] ${d}`)
        : ['- None confirmed yet.']),
      '',
      '## Evidence-Linked Action Items',
      ...(session.actionItems.length
        ? session.actionItems.map(
            (a) =>
              `- [${a.status === 'completed' ? 'x' : ' '}] **${a.description}** — Owner: ${a.owner}, Deadline: ${a.deadline} (${a.evidenceStatus})\n  > "${a.evidence.quote}"`
          )
        : ['- No action items recorded.']),
      '',
      '## Approved & Proposed Decisions with Source Evidence',
      ...(session.proposedDecisions.length
        ? session.proposedDecisions.map(
            (d) =>
              `- **${d.field}** = \`${d.value}\` [${d.status}]\n  > "${d.evidence.quote}"`
          )
        : ['- No decisions recorded.']),
      '',
      '## Open Clarification Questions',
      ...(session.questions.filter((q) => q.status === 'open').length
        ? session.questions
            .filter((q) => q.status === 'open')
            .map(
              (q) =>
                `- (${q.priority}) ${q.question}${q.evidence ? `\n  > "${q.evidence.quote}"` : ''}`
            )
        : ['- No open questions.']),
    ];

    return lines.join('\n');
  }

  private deterministicAskFallback(
    session: ScopeSession,
    question: string
  ): AskMeetingResponse {
    const queryTokens = normalizeForComparison(question)
      .split(' ')
      .filter((t) => t.length > 2);

    const finalized = session.transcriptSegments.filter((s) => s.isFinal);
    const matches = finalized
      .map((seg) => {
        const segNorm = normalizeForComparison(seg.text);
        const hits = queryTokens.filter((tok) => segNorm.includes(tok)).length;
        return { seg, hits };
      })
      .filter((entry) => entry.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 3);

    if (matches.length === 0) {
      return {
        question,
        answer: 'The transcript does not contain enough information to answer this.',
        grounded: false,
        evidence: [],
      };
    }

    const evidence: SourceEvidence[] = matches.map((m) => ({
      quote: m.seg.text,
      transcriptSegmentId: m.seg.id,
      timestamp: m.seg.receivedAt,
    }));

    return {
      question,
      answer: `Based on the transcript: ${matches.map((m) => `"${m.seg.text}"`).join(' ')}`,
      grounded: true,
      evidence,
    };
  }
}
