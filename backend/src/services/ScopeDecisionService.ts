import { randomUUID } from 'node:crypto';
import {
  ClarificationQuestion,
  OpenScopeDecision,
  ProjectBrief,
  ProposedDecision,
  ScopeField,
  ScopeSession,
  SessionSourceType,
  SttConnectionStatus,
  TranscriptSegment,
} from '../types/domain.js';

export class SessionNotFoundError extends Error {
  constructor(sessionId: string) {
    super(`Session "${sessionId}" not found.`);
    this.name = 'SessionNotFoundError';
  }
}

export class InvalidStateTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidStateTransitionError';
  }
}

const TRACKED_BASELINE_FIELDS: Array<{ field: ScopeField; label: string }> = [
  { field: 'deadline', label: 'Launch Deadline' },
  { field: 'content_owner', label: 'Content Owner' },
  { field: 'pages', label: 'Pages / Scope Size' },
  { field: 'deliverables', label: 'Confirmed Deliverables' },
];

export class ScopeDecisionService {
  private readonly sessions = new Map<string, ScopeSession>();

  public createSession(options: {
    sourceType?: SessionSourceType;
    consentConfirmed?: boolean;
    projectName?: string;
  } = {}): ScopeSession {
    const now = new Date().toISOString();
    const id = randomUUID();
    const brief: ProjectBrief = {
      projectName: options.projectName?.trim() || 'Untitled Client Project',
      summary: '',
      deadline: null,
      contentOwner: null,
      pages: null,
      budget: null,
      techStack: null,
      designStyle: null,
      integrations: [],
      targetAudience: null,
      confirmedDeliverables: [],
      notes: [],
      updatedAt: now,
    };

    const session: ScopeSession = {
      id,
      sourceType: options.sourceType ?? 'live_meet',
      consentConfirmed: Boolean(options.consentConfirmed),
      status: 'created',
      sttStatus: 'idle',
      transcriptSegments: [],
      interimTranscript: null,
      questions: [],
      proposedDecisions: [],
      openScopeDecisions: [],
      brief,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };

    this.recomputeOpenScopeDecisions(session);
    this.sessions.set(id, session);
    return session;
  }

  public getSession(sessionId: string): ScopeSession {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new SessionNotFoundError(sessionId);
    }
    return session;
  }

  public setConsent(sessionId: string, consentConfirmed: boolean): ScopeSession {
    const session = this.getSession(sessionId);
    if (session.status === 'stopped') {
      throw new InvalidStateTransitionError('Cannot update consent on a stopped session.');
    }
    session.consentConfirmed = consentConfirmed;
    session.updatedAt = new Date().toISOString();
    return session;
  }

  public setSessionActive(sessionId: string): ScopeSession {
    const session = this.getSession(sessionId);
    if (session.status === 'stopped') {
      throw new InvalidStateTransitionError('Cannot reactivate a stopped session.');
    }
    session.status = 'active';
    session.updatedAt = new Date().toISOString();
    return session;
  }

  public setSttStatus(
    sessionId: string,
    sttStatus: SttConnectionStatus,
    errorMessage: string | null = null
  ): ScopeSession {
    const session = this.getSession(sessionId);
    session.sttStatus = sttStatus;
    session.lastError = errorMessage;
    session.updatedAt = new Date().toISOString();
    return session;
  }

  public stopSession(sessionId: string): ScopeSession {
    const session = this.getSession(sessionId);
    session.status = 'stopped';
    session.sttStatus = 'closed';
    session.interimTranscript = null;
    session.updatedAt = new Date().toISOString();
    return session;
  }

  /**
   * Ingest a transcript update. Partial segments only update `interimTranscript`
   * and are never processed by AI. Finalized segments are deduplicated by id/sequence
   * and kept ordered by `sequence`.
   */
  public ingestTranscriptSegment(
    sessionId: string,
    input: {
      segmentId?: string;
      sequence?: number;
      speaker?: string;
      text: string;
      isFinal: boolean;
    }
  ): { session: ScopeSession; segment: TranscriptSegment | null; duplicate: boolean } {
    const session = this.getSession(sessionId);
    if (session.status === 'stopped') {
      throw new InvalidStateTransitionError('Cannot ingest transcript into a stopped session.');
    }

    const trimmedText = input.text.trim();
    if (!trimmedText) {
      return { session, segment: null, duplicate: false };
    }

    if (session.status === 'created') {
      session.status = 'active';
    }

    const now = new Date().toISOString();

    if (!input.isFinal) {
      session.interimTranscript = trimmedText;
      session.updatedAt = now;
      return { session, segment: null, duplicate: false };
    }

    const segId = input.segmentId?.trim() || randomUUID();
    const existingById = session.transcriptSegments.find((s) => s.id === segId);
    if (existingById) {
      return { session, segment: existingById, duplicate: true };
    }

    const nextSeq =
      input.sequence ??
      (session.transcriptSegments.length === 0
        ? 0
        : Math.max(...session.transcriptSegments.map((s) => s.sequence)) + 1);

    const segment: TranscriptSegment = {
      id: segId,
      sessionId,
      sequence: nextSeq,
      speaker: input.speaker?.trim() || 'Client',
      text: trimmedText,
      isFinal: true,
      receivedAt: now,
      processedForAi: false,
    };

    session.transcriptSegments.push(segment);
    session.transcriptSegments.sort((a, b) => a.sequence - b.sequence);
    session.interimTranscript = null;
    session.updatedAt = now;

    return { session, segment, duplicate: false };
  }

  public addQuestion(
    sessionId: string,
    question: Omit<ClarificationQuestion, 'id' | 'sessionId' | 'createdAt' | 'resolvedAt'>
  ): ClarificationQuestion {
    const session = this.getSession(sessionId);
    const created: ClarificationQuestion = {
      id: randomUUID(),
      sessionId,
      ...question,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    session.questions.push(created);
    this.recomputeOpenScopeDecisions(session);
    session.updatedAt = new Date().toISOString();
    return created;
  }

  public addProposedDecision(
    sessionId: string,
    decision: Omit<ProposedDecision, 'id' | 'sessionId' | 'createdAt' | 'updatedAt'>
  ): ProposedDecision {
    const session = this.getSession(sessionId);
    const now = new Date().toISOString();
    const created: ProposedDecision = {
      id: randomUUID(),
      sessionId,
      ...decision,
      createdAt: now,
      updatedAt: now,
    };
    session.proposedDecisions.push(created);
    this.recomputeOpenScopeDecisions(session);
    session.updatedAt = now;
    return created;
  }

  public markDecisionsConflicting(
    sessionId: string,
    decisionIds: string[],
    conflictReason: string
  ): void {
    const session = this.getSession(sessionId);
    const now = new Date().toISOString();
    for (const decision of session.proposedDecisions) {
      if (decisionIds.includes(decision.id) && decision.status !== 'rejected') {
        decision.status = 'unresolved';
        decision.conflictReason = conflictReason;
        decision.updatedAt = now;
      }
    }
    this.recomputeOpenScopeDecisions(session);
    session.updatedAt = now;
  }

  /**
   * Explicit freelancer approval gate: only approved decisions update confirmed brief fields.
   */
  public approveDecision(
    sessionId: string,
    decisionId: string,
    resolvedValue?: string
  ): { session: ScopeSession; decision: ProposedDecision } {
    const session = this.getSession(sessionId);
    const decision = session.proposedDecisions.find((d) => d.id === decisionId);
    if (!decision) {
      throw new InvalidStateTransitionError(`Decision "${decisionId}" not found.`);
    }
    if (decision.status === 'approved' || decision.status === 'rejected') {
      throw new InvalidStateTransitionError(
        `Decision "${decisionId}" is already ${decision.status} and cannot transition again.`
      );
    }

    if (decision.status === 'unresolved' && !resolvedValue?.trim()) {
      throw new InvalidStateTransitionError(
        'Conflicting or unresolved decision requires an explicit resolvedValue from the freelancer.'
      );
    }

    const finalValue = resolvedValue?.trim() || decision.value;
    const now = new Date().toISOString();

    decision.value = finalValue;
    decision.status = 'approved';
    decision.conflictReason = null;
    decision.updatedAt = now;

    // Supersede any other open/unresolved proposals for the same single-valued field.
    if (decision.field !== 'deliverables' && decision.field !== 'integrations' && decision.field !== 'other') {
      for (const other of session.proposedDecisions) {
        if (
          other.id !== decision.id &&
          other.field === decision.field &&
          (other.status === 'pending_approval' || other.status === 'unresolved')
        ) {
          other.status = 'rejected';
          other.conflictReason = `Superseded by freelancer-approved value "${finalValue}".`;
          other.updatedAt = now;
        }
      }
    }

    this.applyApprovedFieldToBrief(session.brief, decision.field, finalValue, now);
    this.resolveQuestionsForField(session, decision.field, now);
    this.recomputeOpenScopeDecisions(session);
    session.updatedAt = now;

    return { session, decision };
  }

  public rejectDecision(
    sessionId: string,
    decisionId: string,
    reason?: string
  ): { session: ScopeSession; decision: ProposedDecision } {
    const session = this.getSession(sessionId);
    const decision = session.proposedDecisions.find((d) => d.id === decisionId);
    if (!decision) {
      throw new InvalidStateTransitionError(`Decision "${decisionId}" not found.`);
    }
    if (decision.status === 'approved' || decision.status === 'rejected') {
      throw new InvalidStateTransitionError(
        `Decision "${decisionId}" is already ${decision.status} and cannot transition again.`
      );
    }

    const now = new Date().toISOString();
    decision.status = 'rejected';
    decision.conflictReason = reason?.trim() || decision.conflictReason;
    decision.updatedAt = now;

    this.recomputeOpenScopeDecisions(session);
    session.updatedAt = now;

    return { session, decision };
  }

  public updateBrief(
    sessionId: string,
    patch: Partial<Omit<ProjectBrief, 'updatedAt'>>
  ): ScopeSession {
    const session = this.getSession(sessionId);
    const now = new Date().toISOString();

    session.brief = {
      ...session.brief,
      ...patch,
      updatedAt: now,
    };

    if (patch.deadline) this.resolveQuestionsForField(session, 'deadline', now);
    if (patch.contentOwner) this.resolveQuestionsForField(session, 'content_owner', now);
    if (patch.pages) this.resolveQuestionsForField(session, 'pages', now);
    if (patch.confirmedDeliverables && patch.confirmedDeliverables.length > 0) {
      this.resolveQuestionsForField(session, 'deliverables', now);
    }

    this.recomputeOpenScopeDecisions(session);
    session.updatedAt = now;
    return session;
  }

  public getOpenDecisionsView(sessionId: string): {
    openScopeDecisions: OpenScopeDecision[];
    openQuestions: ClarificationQuestion[];
    proposedDecisions: ProposedDecision[];
  } {
    const session = this.getSession(sessionId);
    this.recomputeOpenScopeDecisions(session);
    return {
      openScopeDecisions: session.openScopeDecisions,
      openQuestions: session.questions.filter((q) => q.status === 'open'),
      proposedDecisions: session.proposedDecisions,
    };
  }

  public recomputeOpenScopeDecisions(session: ScopeSession): void {
    const openDecisions: OpenScopeDecision[] = [];

    for (const item of TRACKED_BASELINE_FIELDS) {
      const isBriefResolved = this.isFieldConfirmedInBrief(session.brief, item.field);
      if (isBriefResolved) {
        continue;
      }

      const fieldProposals = session.proposedDecisions.filter(
        (d) => d.field === item.field && d.status !== 'rejected'
      );
      const hasConflict = fieldProposals.some((d) => d.status === 'unresolved');
      const hasPending = fieldProposals.some((d) => d.status === 'pending_approval');
      const hasOpenQuestion = session.questions.some(
        (q) => q.relatedField === item.field && q.status === 'open'
      );

      if (hasConflict) {
        openDecisions.push({
          field: item.field,
          label: item.label,
          status: 'conflicting',
          reason: `Conflicting ${item.label.toLowerCase()} statements require freelancer resolution.`,
        });
      } else if (hasPending) {
        openDecisions.push({
          field: item.field,
          label: item.label,
          status: 'pending_approval',
          reason: `Proposed ${item.label.toLowerCase()} is awaiting freelancer approval.`,
        });
      } else if (hasOpenQuestion) {
        openDecisions.push({
          field: item.field,
          label: item.label,
          status: 'unclear',
          reason: `${item.label} needs clarification with the client.`,
        });
      } else {
        openDecisions.push({
          field: item.field,
          label: item.label,
          status: 'missing',
          reason: `${item.label} has not been confirmed yet.`,
        });
      }
    }

    // Include any additional non-baseline open questions or unresolved/pending proposals
    for (const q of session.questions) {
      if (
        q.status === 'open' &&
        !TRACKED_BASELINE_FIELDS.some((b) => b.field === q.relatedField) &&
        !openDecisions.some((o) => o.field === q.relatedField)
      ) {
        openDecisions.push({
          field: q.relatedField,
          label: q.relatedField,
          status: 'unclear',
          reason: q.question,
        });
      }
    }

    session.openScopeDecisions = openDecisions;
  }

  private isFieldConfirmedInBrief(brief: ProjectBrief, field: ScopeField): boolean {
    switch (field) {
      case 'deadline':
        return Boolean(brief.deadline);
      case 'content_owner':
        return Boolean(brief.contentOwner);
      case 'pages':
        return Boolean(brief.pages);
      case 'deliverables':
        return brief.confirmedDeliverables.length > 0;
      case 'budget':
        return Boolean(brief.budget);
      case 'tech_stack':
        return Boolean(brief.techStack);
      case 'design_style':
        return Boolean(brief.designStyle);
      case 'target_audience':
        return Boolean(brief.targetAudience);
      case 'integrations':
        return brief.integrations.length > 0;
      default:
        return false;
    }
  }

  private applyApprovedFieldToBrief(
    brief: ProjectBrief,
    field: ScopeField,
    value: string,
    now: string
  ): void {
    switch (field) {
      case 'deadline':
        brief.deadline = value;
        break;
      case 'content_owner':
        brief.contentOwner = value;
        break;
      case 'pages':
        brief.pages = value;
        break;
      case 'budget':
        brief.budget = value;
        break;
      case 'tech_stack':
        brief.techStack = value;
        break;
      case 'design_style':
        brief.designStyle = value;
        break;
      case 'target_audience':
        brief.targetAudience = value;
        break;
      case 'integrations':
        if (!brief.integrations.includes(value)) {
          brief.integrations.push(value);
        }
        break;
      case 'deliverables':
        if (!brief.confirmedDeliverables.includes(value)) {
          brief.confirmedDeliverables.push(value);
        }
        break;
      case 'other':
        if (!brief.notes.includes(value)) {
          brief.notes.push(value);
        }
        break;
    }
    brief.updatedAt = now;
  }

  private resolveQuestionsForField(
    session: ScopeSession,
    field: ScopeField,
    now: string
  ): void {
    for (const q of session.questions) {
      if (q.relatedField === field && q.status === 'open') {
        q.status = 'resolved';
        q.resolvedAt = now;
      }
    }
  }
}
