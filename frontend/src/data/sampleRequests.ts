import {
  ScopeAnalysisResultSchema,
  type ClarificationQuestion,
  type ProposedDecision,
  type ScopeAnalysisResult,
} from '../types/scope';

export interface SampleClientRequest {
  id: string;
  title: string;
  channel: string;
  text: string;
}

export const SAMPLE_REQUESTS: SampleClientRequest[] = [
  {
    id: 'saas-redesign',
    title: 'SaaS Marketing Redesign',
    channel: 'Email · Discovery Follow-up',
    text: `Hi team, we want to rebuild our main marketing website so it feels much more modern and trustworthy for enterprise buyers. We definitely need a new pricing page and a customer case-studies section. Also, please add a simple analytics dashboard for our internal team if possible. We're aiming to launch sometime next month, and our marketing lead will share whatever brand assets we have once we kick off.`,
  },
  {
    id: 'conflicting-portal',
    title: 'Client Portal (Conflicting Timeline)',
    channel: 'Slack · Initial Brief',
    text: `Hey! We need a client onboarding portal with user accounts, document uploads, and automated email reminders. Earlier I mentioned we could launch in 6 weeks, though the board actually wants the MVP live by the end of this month. Copy and product screenshots aren't ready yet—can your team draft placeholder text or do we need to supply final copy?`,
  },
  {
    id: 'booking-flow',
    title: 'Boutique Studio Booking Flow',
    channel: 'Google Meet Transcript · 14:22',
    text: `We run three pilates studios and want customers to book classes online and view instructor schedules. Mobile responsiveness is a must. We haven't decided on Stripe vs Razorpay yet, and we're not sure who is handling domain DNS and hosting setup after launch.`,
  },
];

function verifyQuote(rawText: string, quote: string): boolean {
  if (!quote.trim()) return false;
  return rawText.toLowerCase().includes(quote.toLowerCase());
}

function extractMatchingPhrase(rawText: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = rawText.match(pattern);
    if (match?.[0]) {
      return match[0].trim();
    }
  }
  return '';
}

/**
 * Deterministic, Zod-validated client-side analyzer for M1 preview.
 * Mirrors the planned backend pipeline:
 * 1. Categorize Confirmed / Unclear / Missing
 * 2. Verify every sourceQuote directly against rawText
 * 3. Hold vague/conflicting statements as Unclear rather than auto-confirming
 */
export function analyzeClientRequest(rawText: string): ScopeAnalysisResult {
  const normalized = rawText.trim();
  const lower = normalized.toLowerCase();

  const questions: ClarificationQuestion[] = [];
  const proposedDecisions: ProposedDecision[] = [];

  // 1. Check for vague aesthetic or undefined dashboard/account requests
  const vagueQuote = extractMatchingPhrase(normalized, [
    /much more modern[^.]*\./i,
    /simple analytics dashboard[^.]*\./i,
    /user accounts[^.]*\./i,
    /make it modern[^.]*\./i,
  ]);
  if (vagueQuote) {
    questions.push({
      id: 'q-vague-scope',
      question:
        'What specific metrics, user roles, or reference sites define the requested UI/dashboard scope?',
      category: 'Unclear',
      priority: 'High',
      reason: 'Ambiguous feature phrasing ("modern", "dashboard", "user accounts") creates estimate risk.',
      sourceQuote: vagueQuote,
      quoteVerified: verifyQuote(normalized, vagueQuote),
    });
  }

  // 2. Check for conflicting or missing deadlines
  const conflictTimelineQuote = extractMatchingPhrase(normalized, [
    /Earlier I mentioned[^.]*end of this month\./i,
    /sometime next month/i,
  ]);
  if (conflictTimelineQuote) {
    const isConflict = /earlier/i.test(conflictTimelineQuote) || /though/i.test(conflictTimelineQuote);
    questions.push({
      id: 'q-timeline',
      question: isConflict
        ? 'Which launch date governs the contract: 6 weeks out or end of this month?'
        : 'What is the exact target launch date and milestone sign-off schedule?',
      category: isConflict ? 'Unclear' : 'Missing',
      priority: 'High',
      reason: isConflict
        ? 'Conflicting deadline statements detected; held unresolved until client confirms.'
        : 'Approximate timeline ("sometime next month") lacks a hard delivery date.',
      sourceQuote: conflictTimelineQuote,
      quoteVerified: verifyQuote(normalized, conflictTimelineQuote),
    });

    proposedDecisions.push({
      id: 'd-timeline',
      title: isConflict ? 'Resolve conflicting launch deadline' : 'Target launch window',
      proposedValue: isConflict
        ? 'Hold unresolved: client cited both 6 weeks and end of month'
        : 'Tentative next-month launch (exact date pending client confirmation)',
      targetField: 'timeline',
      status: 'Unclear',
      sourceQuote: conflictTimelineQuote,
      quoteVerified: verifyQuote(normalized, conflictTimelineQuote),
      approvalState: 'pending',
    });
  } else if (!/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|week|month|deadline|date|202\d)\b/i.test(lower)) {
    questions.push({
      id: 'q-missing-deadline',
      question: 'What is the target launch date and are there any hard external deadlines?',
      category: 'Missing',
      priority: 'High',
      reason: 'No delivery timeline or milestone date was mentioned in the request.',
      sourceQuote: '',
      quoteVerified: false,
    });
  }

  // 3. Check for content / asset / hosting ownership
  const ownershipQuote = extractMatchingPhrase(normalized, [
    /share whatever brand assets[^.]*\./i,
    /Copy and product screenshots aren't ready[^.]*\?/i,
    /not sure who is handling domain DNS[^.]*\./i,
  ]);
  if (ownershipQuote) {
    questions.push({
      id: 'q-ownership',
      question:
        'Who is responsible for delivering final copy, visual assets, and DNS/hosting setup before build?',
      category: 'Unclear',
      priority: 'High',
      reason: 'Unclear content/infrastructure ownership commonly stalls launch.',
      sourceQuote: ownershipQuote,
      quoteVerified: verifyQuote(normalized, ownershipQuote),
    });

    proposedDecisions.push({
      id: 'd-ownership',
      title: 'Content & infrastructure ownership',
      proposedValue: 'Client to supply final copy & brand assets; hosting/DNS responsibility TBD',
      targetField: 'ownership',
      status: 'Unclear',
      sourceQuote: ownershipQuote,
      quoteVerified: verifyQuote(normalized, ownershipQuote),
      approvalState: 'pending',
    });
  } else {
    questions.push({
      id: 'q-missing-ownership',
      question: 'Who owns copywriting, brand imagery, and production hosting/domain setup?',
      category: 'Missing',
      priority: 'Medium',
      reason: 'Asset and hosting ownership is not explicitly assigned.',
      sourceQuote: '',
      quoteVerified: false,
    });
  }

  // 4. Extract clear, concrete deliverables
  const deliverableQuote = extractMatchingPhrase(normalized, [
    /new pricing page and a customer case-studies section\./i,
    /document uploads, and automated email reminders\./i,
    /book classes online and view instructor schedules\./i,
  ]);
  if (deliverableQuote) {
    proposedDecisions.push({
      id: 'd-deliverable-1',
      title: 'Core functional deliverable',
      proposedValue: deliverableQuote.replace(/\.$/, ''),
      targetField: 'deliverable',
      status: 'Confirmed',
      sourceQuote: deliverableQuote,
      quoteVerified: verifyQuote(normalized, deliverableQuote),
      approvalState: 'pending',
    });
  }

  // 5. Payment / integration ambiguity
  const paymentQuote = extractMatchingPhrase(normalized, [
    /haven't decided on Stripe vs Razorpay yet/i,
  ]);
  if (paymentQuote) {
    questions.push({
      id: 'q-payment',
      question: 'Which payment gateway (Stripe or Razorpay) should be scoped into the base quote?',
      category: 'Unclear',
      priority: 'High',
      reason: 'Gateway choice affects checkout APIs, compliance, and billing timeline.',
      sourceQuote: paymentQuote,
      quoteVerified: verifyQuote(normalized, paymentQuote),
    });
  }

  // Fallback if user pastes a very short custom prompt
  if (questions.length === 0 && proposedDecisions.length === 0 && normalized.length > 0) {
    const firstSentence = normalized.split(/[.!?]/)[0]?.trim() ?? normalized;
    proposedDecisions.push({
      id: 'd-custom-goal',
      title: 'Primary project objective',
      proposedValue: firstSentence,
      targetField: 'goal',
      status: 'Unclear',
      sourceQuote: firstSentence,
      quoteVerified: verifyQuote(normalized, firstSentence),
      approvalState: 'pending',
    });
    questions.push({
      id: 'q-custom-clarify',
      question: 'What are the explicit deliverables, target launch date, and out-of-scope items?',
      category: 'Missing',
      priority: 'High',
      reason: 'Insufficient detail to lock scope boundaries without follow-up.',
      sourceQuote: '',
      quoteVerified: false,
    });
  }

  const confirmedCount = proposedDecisions.filter((d) => d.status === 'Confirmed').length;
  const unclearCount =
    questions.filter((q) => q.category === 'Unclear').length +
    proposedDecisions.filter((d) => d.status === 'Unclear').length;
  const missingCount = questions.filter((q) => q.category === 'Missing').length;

  return ScopeAnalysisResultSchema.parse({
    summary: {
      confirmedCount,
      unclearCount,
      missingCount,
    },
    questions,
    proposedDecisions,
  });
}
