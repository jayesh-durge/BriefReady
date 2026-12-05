export type ScopeField =
  | 'deadline'
  | 'deliverables'
  | 'pages'
  | 'content_owner'
  | 'budget'
  | 'tech_stack'
  | 'design_style'
  | 'integrations'
  | 'target_audience'
  | 'other';

export type QuestionPriority = 'high' | 'medium' | 'low';

export type DecisionStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'unresolved';

export type QuestionStatus = 'open' | 'resolved' | 'suppressed';

export type SessionSourceType = 'live_meet' | 'pasted_request';

export type SessionStatus = 'created' | 'active' | 'stopped';

export type SttConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'closed'
  | 'error';

export interface TranscriptSegment {
  id: string;
  sessionId: string;
  sequence: number;
  speaker: string;
  text: string;
  isFinal: boolean;
  receivedAt: string;
  processedForAi: boolean;
}

export interface SourceEvidence {
  quote: string;
  transcriptSegmentId: string;
}

export interface ClarificationQuestion {
  id: string;
  sessionId: string;
  question: string;
  relatedField: ScopeField;
  priority: QuestionPriority;
  evidence: SourceEvidence | null;
  status: QuestionStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ProposedDecision {
  id: string;
  sessionId: string;
  field: ScopeField;
  value: string;
  evidence: SourceEvidence;
  status: DecisionStatus;
  conflictReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OpenScopeDecision {
  field: ScopeField;
  label: string;
  status: 'missing' | 'unclear' | 'conflicting' | 'pending_approval' | 'resolved';
  reason: string;
}

export interface ProjectBrief {
  projectName: string;
  summary: string;
  deadline: string | null;
  contentOwner: string | null;
  pages: string | null;
  budget: string | null;
  techStack: string | null;
  designStyle: string | null;
  integrations: string[];
  targetAudience: string | null;
  confirmedDeliverables: string[];
  notes: string[];
  updatedAt: string;
}

export interface ScopeSession {
  id: string;
  sourceType: SessionSourceType;
  consentConfirmed: boolean;
  status: SessionStatus;
  sttStatus: SttConnectionStatus;
  transcriptSegments: TranscriptSegment[];
  interimTranscript: string | null;
  questions: ClarificationQuestion[];
  proposedDecisions: ProposedDecision[];
  openScopeDecisions: OpenScopeDecision[];
  brief: ProjectBrief;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RejectedProposal {
  field: ScopeField;
  value: string;
  quote: string;
  reason: string;
}

export interface AiProcessingReport {
  processedSegmentIds: string[];
  addedQuestions: ClarificationQuestion[];
  suppressedQuestionsCount: number;
  addedDecisions: ProposedDecision[];
  rejectedProposals: RejectedProposal[];
}
