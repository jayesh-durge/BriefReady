import { randomUUID } from 'node:crypto';
import {
  ActionItem,
  ActionItemStatus,
  ClarificationQuestion,
  DiscussionPoint,
  OpenScopeDecision,
  ProjectBrief,
  ProposedDecision,
  RiskItem,
  ScopeField,
  ScopeSession,
  SessionSourceType,
  SttConnectionStatus,
  TimelineEvent,
  TranscriptSegment,
} from '../types/domain.js';
import { normalizeForComparison } from './SourceEvidenceService.js';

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
    language?: string;
    vocabularyHints?: string[];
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
      language: options.language?.trim() || 'en-US',
      vocabularyHints: options.vocabularyHints?.map((v) => v.trim()).filter(Boolean) ?? [],
      status: 'created',
      sttStatus: 'idle',
      transcriptSegments: [],
      interimTranscript: null,
      questions: [],
      proposedDecisions: [],
      openScopeDecisions: [],
      actionItems: [],
      intelligence: {
        executiveSummary: '',
        discussionPoints: [],
        risksAndBlockers: [],
        topics: [],
        updatedAt: now,
      },
      timeline: [],
      brief,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };

    this.recomputeOpenScopeDecisions(session);
    this.sessions.set(id, session);
    return session;
  }

  public listSessions(query?: string): ScopeSession[] {
    const all = Array.from(this.sessions.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    const trimmed = query?.trim().toLowerCase();
    if (!trimmed) return all;

    return all.filter((session) => {
      const haystack = [
        session.brief.projectName,
        session.brief.summary,
        session.intelligence.executiveSummary,
        ...session.intelligence.topics,
        ...session.transcriptSegments.map((s) => `${s.speaker} ${s.text}`),
        ...session.proposedDecisions.map((d) => `${d.field} ${d.value}`),
        ...session.actionItems.map((a) => `${a.description} ${a.owner} ${a.deadline}`),
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(trimmed);
    });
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
    this.rebuildTimeline(session);
    return session;
  }

  /**
   * Ingest a transcript update. Partial segments only update `interimTranscript`
   * and are never processed by AI. Finalized segments are deduplicated by id and
   * consecutive identical text, and kept ordered by `sequence`.
   */
  public ingestTranscriptSegment(
    sessionId: string,
    input: {
      segmentId?: string;
      sequence?: number;
      speaker?: string;
      text: string;
      rawText?: string;
      isFinal: boolean;
      confidence?: number | null;
      speechFinal?: boolean;
      language?: string;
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

    // Prevent consecutive duplicate finalized segments (e.g., overlapping reconnect boundary).
    const normalizedIncoming = normalizeForComparison(trimmedText);
    const lastSegment = session.transcriptSegments[session.transcriptSegments.length - 1];
    if (
      lastSegment &&
      normalizedIncoming &&
      normalizeForComparison(lastSegment.text) === normalizedIncoming
    ) {
      session.interimTranscript = null;
      return { session, segment: lastSegment, duplicate: true };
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
      rawText: input.rawText?.trim() || trimmedText,
      text: trimmedText,
      isFinal: true,
      confidence: input.confidence ?? null,
      speechFinal: input.speechFinal,
      language: input.language ?? session.language,
      receivedAt: now,
      processedForAi: false,
    };

    session.transcriptSegments.push(segment);
    session.transcriptSegments.sort((a, b) => a.sequence - b.sequence);
    session.interimTranscript = null;
    session.updatedAt = now;
    this.rebuildTimeline(session);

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
    this.rebuildTimeline(session);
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
    this.rebuildTimeline(session);
    session.updatedAt = now;
    return created;
  }

  public addActionItem(
    sessionId: string,
    item: Omit<ActionItem, 'id' | 'sessionId' | 'createdAt' | 'updatedAt' | 'status'> & {
      status?: ActionItemStatus;
    }
  ): ActionItem | null {
    const session = this.getSession(sessionId);
    const normDesc = normalizeForComparison(item.description);
    const existing = session.actionItems.find(
      (a) => normalizeForComparison(a.description) === normDesc
    );
    if (existing) {
      return null;
    }

    const now = new Date().toISOString();
    const created: ActionItem = {
      id: randomUUID(),
      sessionId,
      description: item.description.trim(),
      owner: item.owner?.trim() || 'Unassigned',
      deadline: item.deadline?.trim() || 'No deadline mentioned',
      priority: item.priority,
      status: item.status ?? 'pending',
      evidence: item.evidence,
      evidenceStatus: item.evidenceStatus,
      timestamp: item.timestamp,
      createdAt: now,
      updatedAt: now,
    };
    session.actionItems.push(created);
    this.rebuildTimeline(session);
    session.updatedAt = now;
    return created;
  }

  public updateActionItem(
    sessionId: string,
    actionItemId: string,
    patch: { status?: ActionItemStatus; owner?: string; deadline?: string }
  ): { session: ScopeSession; actionItem: ActionItem } {
    const session = this.getSession(sessionId);
    const actionItem = session.actionItems.find((a) => a.id === actionItemId);
    if (!actionItem) {
      throw new InvalidStateTransitionError(`Action item "${actionItemId}" not found.`);
    }

    const now = new Date().toISOString();
    if (patch.status) actionItem.status = patch.status;
    if (patch.owner !== undefined) actionItem.owner = patch.owner.trim() || 'Unassigned';
    if (patch.deadline !== undefined) {
      actionItem.deadline = patch.deadline.trim() || 'No deadline mentioned';
    }
    actionItem.updatedAt = now;
    session.updatedAt = now;
    this.rebuildTimeline(session);
    return { session, actionItem };
  }

  public updateIntelligence(
    sessionId: string,
    patch: {
      executiveSummary?: string;
      topics?: string[];
      discussionPoints?: DiscussionPoint[];
      risksAndBlockers?: RiskItem[];
    }
  ): void {
    const session = this.getSession(sessionId);
    const now = new Date().toISOString();

    if (patch.executiveSummary?.trim()) {
      session.intelligence.executiveSummary = patch.executiveSummary.trim();
    }

    if (patch.topics?.length) {
      for (const topic of patch.topics) {
        if (!session.intelligence.topics.includes(topic)) {
          session.intelligence.topics.push(topic);
        }
      }
    }

    if (patch.discussionPoints?.length) {
      for (const dp of patch.discussionPoints) {
        const exists = session.intelligence.discussionPoints.some(
          (existing) =>
            normalizeForComparison(existing.topic) === normalizeForComparison(dp.topic) &&
            normalizeForComparison(existing.summary) === normalizeForComparison(dp.summary)
        );
        if (!exists) {
          session.intelligence.discussionPoints.push(dp);
        }
      }
    }

    if (patch.risksAndBlockers?.length) {
      for (const risk of patch.risksAndBlockers) {
        const exists = session.intelligence.risksAndBlockers.some(
          (existing) =>
            normalizeForComparison(existing.description) ===
            normalizeForComparison(risk.description)
        );
        if (!exists) {
          session.intelligence.risksAndBlockers.push(risk);
        }
      }
    }

    session.intelligence.updatedAt = now;
    session.updatedAt = now;
    this.rebuildTimeline(session);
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
    this.rebuildTimeline(session);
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

    if (
      decision.field !== 'deliverables' &&
      decision.field !== 'integrations' &&
      decision.field !== 'other'
    ) {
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
    this.rebuildTimeline(session);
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
    this.rebuildTimeline(session);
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

  public rebuildTimeline(session: ScopeSession): void {
    const events: TimelineEvent[] = [];

    if (session.transcriptSegments.length > 0) {
      const firstSeg = session.transcriptSegments[0];
      events.push({
        id: `transition-start-${session.id}`,
        type: 'transition',
        title: session.sourceType === 'live_meet' ? 'Live call started' : 'Scope review started',
        detail: `${firstSeg.speaker}: ${firstSeg.text.slice(0, 90)}${firstSeg.text.length > 90 ? '…' : ''}`,
        timestamp: firstSeg.receivedAt,
        transcriptSegmentId: firstSeg.id,
        status: session.status,
      });
    }

    for (const dp of session.intelligence.discussionPoints) {
      events.push({
        id: `topic-${dp.id}`,
        type: 'topic',
        title: dp.topic,
        detail: dp.summary,
        timestamp: dp.timestamp,
        transcriptSegmentId: dp.evidence.transcriptSegmentId,
        status: dp.evidenceStatus,
      });
    }

    for (const q of session.questions) {
      events.push({
        id: `question-${q.id}`,
        type: 'question',
        title: `Clarification (${q.relatedField.replace('_', ' ')})`,
        detail: q.question,
        timestamp: q.evidence?.timestamp ?? q.createdAt,
        transcriptSegmentId: q.evidence?.transcriptSegmentId ?? null,
        status: q.status,
      });
    }

    for (const d of session.proposedDecisions) {
      events.push({
        id: `decision-${d.id}`,
        type: 'decision',
        title: `${d.field.replace('_', ' ')}: ${d.value}`,
        detail: d.evidence.quote,
        timestamp: d.evidence.timestamp ?? d.createdAt,
        transcriptSegmentId: d.evidence.transcriptSegmentId,
        status: d.status,
      });
    }

    for (const a of session.actionItems) {
      events.push({
        id: `action-${a.id}`,
        type: 'action_item',
        title: a.description,
        detail: `Owner: ${a.owner} · Due: ${a.deadline}`,
        timestamp: a.timestamp || a.createdAt,
        transcriptSegmentId: a.evidence.transcriptSegmentId,
        status: a.status,
      });
    }

    if (session.status === 'stopped') {
      events.push({
        id: `transition-stop-${session.id}`,
        type: 'transition',
        title: 'Session completed',
        detail: `${session.transcriptSegments.length} segments captured`,
        timestamp: session.updatedAt,
        transcriptSegmentId: null,
        status: 'stopped',
      });
    }

    events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    session.timeline = events;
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
