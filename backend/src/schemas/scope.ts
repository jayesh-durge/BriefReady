import { z } from 'zod';

export const ScopeStatusSchema = z.enum(['Confirmed', 'Unclear', 'Missing']);
export type ScopeStatus = z.infer<typeof ScopeStatusSchema>;

export const ClarificationQuestionSchema = z.object({
  id: z.string(),
  question: z.string().min(1),
  category: ScopeStatusSchema,
  priority: z.enum(['High', 'Medium', 'Low']),
  reason: z.string(),
  sourceQuote: z.string(),
  quoteVerified: z.boolean(),
});

export const ProposedDecisionSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  proposedValue: z.string().min(1),
  targetField: z.enum(['goal', 'timeline', 'ownership', 'deliverable', 'exclusion']),
  status: ScopeStatusSchema,
  sourceQuote: z.string(),
  quoteVerified: z.boolean(),
  approvalState: z.enum(['pending', 'approved', 'rejected']),
});

export const CreateSessionSchema = z.object({
  mode: z.enum(['pasted', 'live']),
  consentConfirmed: z.boolean(),
});

export const AnalyzeRequestSchema = z.object({
  text: z.string().min(1, 'Client request text is required'),
});

export const ApprovalActionSchema = z.object({
  decisionId: z.string().min(1),
  action: z.enum(['approve', 'edit', 'reject']),
  editedValue: z.string().optional(),
});

export type ClarificationQuestion = z.infer<typeof ClarificationQuestionSchema>;
export type ProposedDecision = z.infer<typeof ProposedDecisionSchema>;
