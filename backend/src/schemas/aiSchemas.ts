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

export const AiAnalysisOutputSchema = z.object({
  items: z.array(AiSuggestionItemSchema).max(20),
});

export type AiSuggestionItem = z.infer<typeof AiSuggestionItemSchema>;
export type AiAnalysisOutput = z.infer<typeof AiAnalysisOutputSchema>;

// HTTP Request Validation Schemas

export const CreateSessionRequestSchema = z.object({
  sourceType: z.enum(['live_meet', 'pasted_request']).default('live_meet'),
  consentConfirmed: z.boolean().default(false),
  projectName: z.string().trim().min(1).max(200).optional(),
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
