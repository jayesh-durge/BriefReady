import { z } from 'zod';

export const ScopeStatusSchema = z.enum(['Confirmed', 'Unclear', 'Missing']);
export type ScopeStatus = z.infer<typeof ScopeStatusSchema>;

export const ImpactPrioritySchema = z.enum(['High', 'Medium', 'Low']);
export type ImpactPriority = z.infer<typeof ImpactPrioritySchema>;

export const ApprovalStateSchema = z.enum(['pending', 'approved', 'rejected']);
export type ApprovalState = z.infer<typeof ApprovalStateSchema>;

export const ClarificationQuestionSchema = z.object({
  id: z.string(),
  question: z.string().min(1),
  category: ScopeStatusSchema,
  priority: ImpactPrioritySchema,
  reason: z.string(),
  sourceQuote: z.string(),
  quoteVerified: z.boolean(),
});

export type ClarificationQuestion = z.infer<typeof ClarificationQuestionSchema>;

export const ProposedDecisionSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  proposedValue: z.string().min(1),
  targetField: z.enum(['goal', 'timeline', 'ownership', 'deliverable', 'exclusion']),
  status: ScopeStatusSchema,
  sourceQuote: z.string(),
  quoteVerified: z.boolean(),
  approvalState: ApprovalStateSchema,
});

export type ProposedDecision = z.infer<typeof ProposedDecisionSchema>;

export const DeliverableItemSchema = z.object({
  id: z.string(),
  label: z.string().min(1),
  confirmed: z.boolean(),
  sourceQuote: z.string().optional(),
});

export type DeliverableItem = z.infer<typeof DeliverableItemSchema>;

export const ProjectBriefSchema = z.object({
  projectName: z.string(),
  goal: z.string(),
  timeline: z.string(),
  contentOwnership: z.string(),
  exclusions: z.string(),
  deliverables: z.array(DeliverableItemSchema),
});

export type ProjectBrief = z.infer<typeof ProjectBriefSchema>;

export const ScopeAnalysisResultSchema = z.object({
  summary: z.object({
    confirmedCount: z.number(),
    unclearCount: z.number(),
    missingCount: z.number(),
  }),
  questions: z.array(ClarificationQuestionSchema),
  proposedDecisions: z.array(ProposedDecisionSchema),
});

export type ScopeAnalysisResult = z.infer<typeof ScopeAnalysisResultSchema>;
