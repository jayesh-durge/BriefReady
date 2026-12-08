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

export type DecisionStatus = 'pending_approval' | 'approved' | 'rejected' | 'unresolved';

export interface Evidence {
  quote: string;
  transcriptSegmentId?: string;
  timestamp?: string;
}

export interface TranscriptSegment {
  id: string;
  sequence: number;
  speaker: string;
  rawText?: string;
  text: string;
  isFinal: boolean;
  confidence?: number | null;
  language?: string;
  receivedAt: string;
}

export interface Question {
  id: string;
  question: string;
  relatedField: ScopeField;
  priority: 'high' | 'medium' | 'low';
  evidence: Evidence | null;
  status: 'open' | 'resolved' | 'suppressed';
}

export interface Decision {
  id: string;
  field: ScopeField;
  value: string;
  evidence: Evidence;
  status: DecisionStatus;
  conflictReason: string | null;
}

export interface ActionItem {
  id: string;
  description: string;
  owner: string;
  deadline: string;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'in_progress' | 'completed';
  evidence: Evidence;
  evidenceStatus: 'verified' | 'unverified';
  timestamp: string;
}

export interface DiscussionPoint {
  id: string;
  topic: string;
  summary: string;
  evidence: Evidence;
  evidenceStatus: 'verified' | 'unverified';
  timestamp: string;
}

export interface RiskItem {
  id: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
  evidence: Evidence;
  evidenceStatus: 'verified' | 'unverified';
}

export interface MeetingIntelligence {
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
  evidence: Evidence[];
}

export interface FollowUpDraft {
  followUpEmail: string;
  meetingRecap: string;
  taskListMarkdown: string;
  professionalSummary: string;
  nextMeetingAgenda: string;
  generatedAt: string;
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

export interface Session {
  id: string;
  sourceType: 'live_meet' | 'pasted_request';
  consentConfirmed?: boolean;
  language?: string;
  vocabularyHints?: string[];
  status: string;
  sttStatus?: string;
  transcriptSegments: TranscriptSegment[];
  interimTranscript?: string | null;
  questions: Question[];
  proposedDecisions: Decision[];
  openScopeDecisions: { field: ScopeField; label: string; status: string; reason: string }[];
  actionItems?: ActionItem[];
  intelligence?: MeetingIntelligence;
  timeline?: TimelineEvent[];
  brief: ProjectBrief;
  lastError: string | null;
  updatedAt?: string;
}

export interface Health {
  status: string;
  hfConfigured: boolean;
  hfModel: string;
  sttProvider: string;
  sttConfigured: boolean;
}
