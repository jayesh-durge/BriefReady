import { Router } from 'express';
import {
  AnalyzeRequestSchema,
  ApprovalActionSchema,
  CreateSessionSchema,
  type ProposedDecision,
} from '../schemas/scope.js';
import { verifySourceQuote } from '../services/quoteVerifier.js';

interface SessionRecord {
  id: string;
  mode: 'pasted' | 'live';
  consentConfirmed: boolean;
  sourceText: string;
  proposedDecisions: ProposedDecision[];
  confirmedBrief: {
    goal: string;
    timeline: string;
    ownership: string;
    exclusions: string;
    deliverables: string[];
  };
}

const sessions = new Map<string, SessionRecord>();

export const sessionsRouter = Router();

sessionsRouter.post('/', (req, res) => {
  const parsed = CreateSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid session payload', details: parsed.error.flatten() });
    return;
  }

  if (parsed.data.mode === 'live' && !parsed.data.consentConfirmed) {
    res.status(403).json({
      error: 'Participant consent is required before starting live transcription.',
    });
    return;
  }

  const id = `sess_${Date.now().toString(36)}`;
  const record: SessionRecord = {
    id,
    mode: parsed.data.mode,
    consentConfirmed: parsed.data.consentConfirmed,
    sourceText: '',
    proposedDecisions: [],
    confirmedBrief: {
      goal: '',
      timeline: '',
      ownership: '',
      exclusions: '',
      deliverables: [],
    },
  };
  sessions.set(id, record);
  res.status(201).json(record);
});

sessionsRouter.post('/:id/analyze', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  const parsed = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request text', details: parsed.error.flatten() });
    return;
  }

  session.sourceText = parsed.data.text;

  // Placeholder proposal verified against source text until HF service is wired
  const firstSentence = parsed.data.text.split(/[.!?]/)[0]?.trim() ?? '';
  const proposal: ProposedDecision = {
    id: `dec_${Date.now().toString(36)}`,
    title: 'Primary project objective',
    proposedValue: firstSentence || 'Clarify project objective',
    targetField: 'goal',
    status: 'Unclear',
    sourceQuote: firstSentence,
    quoteVerified: verifySourceQuote(session.sourceText, firstSentence),
    approvalState: 'pending',
  };

  session.proposedDecisions = [proposal];
  res.json({
    sessionId: session.id,
    proposedDecisions: session.proposedDecisions,
    confirmedBrief: session.confirmedBrief,
  });
});

sessionsRouter.post('/:id/approve', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  const parsed = ApprovalActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid approval action', details: parsed.error.flatten() });
    return;
  }

  const decision = session.proposedDecisions.find((d) => d.id === parsed.data.decisionId);
  if (!decision) {
    res.status(404).json({ error: 'Proposed decision not found' });
    return;
  }

  if (parsed.data.action === 'reject') {
    decision.approvalState = 'rejected';
    res.json({ decision, confirmedBrief: session.confirmedBrief });
    return;
  }

  const finalValue = parsed.data.editedValue?.trim() || decision.proposedValue;
  decision.proposedValue = finalValue;
  decision.approvalState = 'approved';
  decision.status = 'Confirmed';

  if (decision.targetField === 'deliverable') {
    if (!session.confirmedBrief.deliverables.includes(finalValue)) {
      session.confirmedBrief.deliverables.push(finalValue);
    }
  } else if (decision.targetField === 'exclusion') {
    session.confirmedBrief.exclusions = finalValue;
  } else {
    session.confirmedBrief[decision.targetField] = finalValue;
  }

  res.json({ decision, confirmedBrief: session.confirmedBrief });
});
