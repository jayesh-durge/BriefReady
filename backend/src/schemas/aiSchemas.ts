import { z } from 'zod';

export const ScopeFieldSchema = z.enum([
  'deadline',
  'deliverables',
  'pages',
  'content_owner',
  'budget',
  'tech_stack',
  'design_style',
  'integrations',
  'target_audience',
  'other',
]);

export const QuestionPrioritySchema = z.enum(['high', 'medium', 'low']);

export const AiEvidenceSchema = z.object({
  quote: z.string().trim().min(1),
  transcriptSegmentId: z.string().trim().min(1).optional(),
});

export const AiProposedDecisionSchema = z.object({
  field: ScopeFieldSchema,
  value: z.string().trim().min(1),
});

export const AiSuggestionItemSchema = z.object({
  question: z.string().trim().min(1).nullable().optional(),
  relatedField: ScopeFieldSchema,
  priority: QuestionPrioritySchema.default('medium'),
  evidence: AiEvidenceSchema,
  proposedDecision: AiProposedDecisionSchema.nullable().optional(),
  status: z.enum(['pending_approval', 'unresolved']).default('pending_approval'),
});

export const AiDiscussionPointSchema = z.object({
  topic: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  evidence: AiEvidenceSchema,
});

export const AiActionItemSchema = z.object({
  description: z.string().trim().min(1),
  owner: z.string().trim().min(1).nullable().optional(),
  deadline: z.string().trim().min(1).nullable().optional(),
  priority: QuestionPrioritySchema.default('medium'),
  evidence: AiEvidenceSchema,
});

export const AiRiskSchema = z.object({
  description: z.string().trim().min(1),
  severity: QuestionPrioritySchema.default('medium'),
  evidence: AiEvidenceSchema,
});

export const AiAnalysisOutputSchema = z.object({
  items: z.array(AiSuggestionItemSchema).max(20),
  executiveSummary: z.string().trim().max(1500).optional(),
  topics: z.array(z.string().trim().min(1)).max(15).optional(),
  discussionPoints: z.array(AiDiscussionPointSchema).max(15).optional(),
  actionItems: z.array(AiActionItemSchema).max(15).optional(),
  risksAndBlockers: z.array(AiRiskSchema).max(10).optional(),
});

export const AskMeetingOutputSchema = z.object({
  answer: z.string().trim().min(1),
  grounded: z.boolean(),
  evidence: z.array(AiEvidenceSchema).max(6).default([]),
});

export type AiSuggestionItem = z.infer<typeof AiSuggestionItemSchema>;
export type AiAnalysisOutput = z.infer<typeof AiAnalysisOutputSchema>;
export type AskMeetingOutput = z.infer<typeof AskMeetingOutputSchema>;

// HTTP Request Validation Schemas

export const CreateSessionRequestSchema = z.object({
  sourceType: z.enum(['live_meet', 'pasted_request']).default('live_meet'),
  consentConfirmed: z.boolean().default(false),
  projectName: z.string().trim().min(1).max(200).optional(),
  language: z.string().trim().min(2).max(20).optional(),
  vocabularyHints: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
});

export const ConsentUpdateRequestSchema = z.object({
  consentConfirmed: z.boolean(),
});

export const IngestTranscriptRequestSchema = z.object({
  segmentId: z.string().trim().min(1).optional(),
  sequence: z.number().int().nonnegative().optional(),
  speaker: z.string().trim().min(1).max(100).default('Client'),
  text: z.string().trim().min(1),
  isFinal: z.boolean().default(true),
  confidence: z.number().min(0).max(1).nullable().optional(),
  language: z.string().trim().min(2).max(20).optional(),
  autoAnalyze: z.boolean().default(true),
});

export const AnalyzeTextRequestSchema = z.object({
  text: z.string().trim().min(1).max(20000),
  speaker: z.string().trim().min(1).max(100).default('Client'),
});

export const ApproveDecisionRequestSchema = z.object({
  resolvedValue: z.string().trim().min(1).max(500).optional(),
});

export const RejectDecisionRequestSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const UpdateBriefRequestSchema = z.object({
  projectName: z.string().trim().min(1).max(200).optional(),
  summary: z.string().trim().max(2000).optional(),
  deadline: z.string().trim().max(200).nullable().optional(),
  contentOwner: z.string().trim().max(200).nullable().optional(),
  pages: z.string().trim().max(500).nullable().optional(),
  budget: z.string().trim().max(200).nullable().optional(),
  techStack: z.string().trim().max(300).nullable().optional(),
  designStyle: z.string().trim().max(300).nullable().optional(),
  integrations: z.array(z.string().trim().min(1).max(200)).optional(),
  targetAudience: z.string().trim().max(300).nullable().optional(),
  confirmedDeliverables: z.array(z.string().trim().min(1).max(300)).optional(),
  notes: z.array(z.string().trim().min(1).max(500)).optional(),
});

export const UpdateActionItemRequestSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
  owner: z.string().trim().min(1).max(120).optional(),
  deadline: z.string().trim().min(1).max(120).optional(),
});

export const AskMeetingRequestSchema = z.object({
  question: z.string().trim().min(2).max(1000),
});
