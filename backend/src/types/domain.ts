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

export type EvidenceStatus = 'verified' | 'unverified';

export interface TranscriptSegment {
  id: string;
  sessionId: string;
  sequence: number;
  speaker: string;
  rawText: string;
  text: string;
  isFinal: boolean;
  confidence: number | null;
  speechFinal?: boolean;
  language?: string;
  receivedAt: string;
  processedForAi: boolean;
}

export interface SourceEvidence {
  quote: string;
  transcriptSegmentId: string;
  timestamp?: string;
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

export type ActionItemStatus = 'pending' | 'in_progress' | 'completed';

export interface ActionItem {
  id: string;
  sessionId: string;
  description: string;
  owner: string;
  deadline: string;
  priority: QuestionPriority;
  status: ActionItemStatus;
  evidence: SourceEvidence;
  evidenceStatus: EvidenceStatus;
  timestamp: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiscussionPoint {
  id: string;
  topic: string;
  summary: string;
  evidence: SourceEvidence;
  evidenceStatus: EvidenceStatus;
  timestamp: string;
}

export interface RiskItem {
  id: string;
  description: string;
  severity: QuestionPriority;
  evidence: SourceEvidence;
  evidenceStatus: EvidenceStatus;
}

export interface MeetingBriefIntelligence {
  executiveSummary: string;
  discussionPoints: DiscussionPoint[];
  risksAndBlockers: RiskItem[];
  topics: string[];
  updatedAt: string;
}

export interface TimelineEvent {
  id: string;
  type: 'topic' | 'decision' | 'action_item' | 'question' | 'transition';
  title: string;
  detail: string;
  timestamp: string;
  transcriptSegmentId: string | null;
  status: string;
}

export interface MeetingScorecard {
  actionItemsTotal: number;
  actionItemsCompleted: number;
  actionItemsUnassigned: number;
  actionItemCompletionPct: number;
  decisionsCaptured: number;
  decisionsApproved: number;
  decisionsPendingOrUnresolved: number;
  unresolvedQuestions: number;
  totalQuestions: number;
  verifiedEvidenceRatePct: number;
  speakerDistribution: Array<{ speaker: string; segments: number; sharePct: number }>;
  topicDistribution: Array<{ topic: string; count: number }>;
  formulas: Record<string, string>;
}

export interface AskMeetingResponse {
  question: string;
  answer: string;
  grounded: boolean;
  evidence: SourceEvidence[];
}

export interface FollowUpDraft {
  followUpEmail: string;
  meetingRecap: string;
  taskListMarkdown: string;
  professionalSummary: string;
  nextMeetingAgenda: string;
  generatedAt: string;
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
  language: string;
  vocabularyHints: string[];
  status: SessionStatus;
  sttStatus: SttConnectionStatus;
  transcriptSegments: TranscriptSegment[];
  interimTranscript: string | null;
  questions: ClarificationQuestion[];
  proposedDecisions: ProposedDecision[];
  openScopeDecisions: OpenScopeDecision[];
  actionItems: ActionItem[];
  intelligence: MeetingBriefIntelligence;
  timeline: TimelineEvent[];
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
  addedActionItems: ActionItem[];
  rejectedProposals: RejectedProposal[];
}
