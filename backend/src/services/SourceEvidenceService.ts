import {
  ProposedDecision,
  ScopeField,
  SourceEvidence,
  TranscriptSegment,
} from '../types/domain.js';

const NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  hundred: '100',
};

const VAGUE_PHRASES = [
  'quickly',
  'asap',
  'as soon as possible',
  'soon',
  'fast',
  'sometime',
  'flexible',
  'tbd',
  'not sure',
  'maybe',
  'probably',
  'modern',
  'nice',
  'clean',
  'later',
  'eventually',
];

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'by',
  'on',
  'in',
  'at',
  'to',
  'for',
  'of',
  'and',
  'or',
  'with',
  'is',
  'are',
  'be',
  'will',
  'must',
  'should',
  'need',
  'want',
  'around',
  'about',
  'live',
  'launch',
  'website',
]);

const SINGLE_VALUE_FIELDS = new Set<ScopeField>([
  'deadline',
  'content_owner',
  'pages',
  'budget',
  'tech_stack',
  'design_style',
  'target_audience',
]);

export interface EvidenceVerificationResult {
  valid: boolean;
  evidence: SourceEvidence | null;
  matchedSegmentText: string | null;
  reason?: string;
}

export interface ProposalSupportResult {
  supported: boolean;
  vague: boolean;
  reason?: string;
}

export function normalizeForComparison(text: string): string {
  const lowered = text
    .toLowerCase()
    .replace(/[“”"'`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return lowered
    .split(' ')
    .map((token) => NUMBER_WORDS[token] ?? token)
    .join(' ');
}

function normalizeSpacingOnly(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function tokenizeMeaningful(text: string): string[] {
  return normalizeForComparison(text)
    .split(' ')
    .filter((token) => token.length > 0 && !STOP_WORDS.has(token));
}

export class SourceEvidenceService {
  /**
   * Verify that the AI-provided quote exists verbatim (allowing minor whitespace/case differences)
   * inside an authoritative finalized transcript segment.
   */
  public verifyQuote(
    quote: string,
    requestedSegmentId: string | undefined,
    finalizedSegments: TranscriptSegment[]
  ): EvidenceVerificationResult {
    const trimmedQuote = quote.trim();
    if (!trimmedQuote) {
      return {
        valid: false,
        evidence: null,
        matchedSegmentText: null,
        reason: 'Evidence quote is empty.',
      };
    }

    const normQuoteSpace = normalizeSpacingOnly(trimmedQuote);
    const normQuoteClean = normalizeForComparison(trimmedQuote);

    if (!normQuoteClean) {
      return {
        valid: false,
        evidence: null,
        matchedSegmentText: null,
        reason: 'Evidence quote contains no verifiable text.',
      };
    }

    const orderedCandidates: TranscriptSegment[] = [];
    if (requestedSegmentId) {
      const exactSegment = finalizedSegments.find(
        (s) => s.isFinal && s.id === requestedSegmentId
      );
      if (exactSegment) {
        orderedCandidates.push(exactSegment);
      }
    }

    for (let i = finalizedSegments.length - 1; i >= 0; i -= 1) {
      const seg = finalizedSegments[i];
      if (seg.isFinal && seg.id !== requestedSegmentId) {
        orderedCandidates.push(seg);
      }
    }

    for (const segment of orderedCandidates) {
      const segSpace = normalizeSpacingOnly(segment.text);
      const segClean = normalizeForComparison(segment.text);

      if (segSpace.includes(normQuoteSpace) || segClean.includes(normQuoteClean)) {
        return {
          valid: true,
          evidence: {
            quote: trimmedQuote,
            transcriptSegmentId: segment.id,
            timestamp: segment.receivedAt,
          },
          matchedSegmentText: segment.text,
        };
      }
    }

    return {
      valid: false,
      evidence: null,
      matchedSegmentText: null,
      reason: `Fabricated or unverified quote: "${trimmedQuote}" was not found in finalized transcript segments.`,
    };
  }

  /**
   * Ensure a proposed concrete decision value (such as a deadline date, page count, or budget)
   * is genuinely supported by the matched transcript quote rather than guessed from a vague phrase.
   */
  public verifyProposalSupport(
    field: ScopeField,
    proposedValue: string,
    matchedSegmentText: string,
    quoteText: string
  ): ProposalSupportResult {
    const normalizedValue = normalizeForComparison(proposedValue);
    const normalizedQuote = normalizeForComparison(quoteText);
    const normalizedSegment = normalizeForComparison(matchedSegmentText);

    if (!normalizedValue) {
      return {
        supported: false,
        vague: true,
        reason: 'Proposed decision value is empty.',
      };
    }

    // Check if the proposed value itself is vague (e.g. "quickly", "soon", "modern")
    const valueIsVague = VAGUE_PHRASES.some(
      (phrase) => normalizedValue === phrase || normalizedValue.includes(phrase)
    );
    if (valueIsVague) {
      return {
        supported: false,
        vague: true,
        reason: `Proposed value "${proposedValue}" is vague and must remain unresolved.`,
      };
    }

    const valueTokens = tokenizeMeaningful(proposedValue);
    const evidenceSource = `${normalizedQuote} ${normalizedSegment}`;
    const evidenceTokens = new Set(tokenizeMeaningful(evidenceSource));

    if (valueTokens.length === 0) {
      return {
        supported: false,
        vague: true,
        reason: `Proposed value "${proposedValue}" lacks concrete details.`,
      };
    }

    // Every numeric token in the proposed value (dates, budgets, page counts) MUST appear in evidence.
    const numericTokens = valueTokens.filter((t) => /\d/.test(t));
    for (const numToken of numericTokens) {
      if (!evidenceTokens.has(numToken)) {
        return {
          supported: false,
          vague: false,
          reason: `Evidence does not support proposed ${field} "${proposedValue}" (missing "${numToken}").`,
        };
      }
    }

    // Check token overlap between proposed value and verified source text.
    const matchedCount = valueTokens.filter((t) => evidenceTokens.has(t)).length;
    const overlapRatio = matchedCount / valueTokens.length;

    if (SINGLE_VALUE_FIELDS.has(field)) {
      if (matchedCount === 0 || overlapRatio < 0.5) {
        return {
          supported: false,
          vague: false,
          reason: `Transcript evidence "${quoteText}" does not support ${field} = "${proposedValue}".`,
        };
      }
    } else if (matchedCount === 0) {
      return {
        supported: false,
        vague: false,
        reason: `Transcript evidence "${quoteText}" does not support ${field} = "${proposedValue}".`,
      };
    }

    return {
      supported: true,
      vague: false,
    };
  }

  /**
   * Detect conflicting values for single-valued scope fields (e.g. two different launch deadlines).
   */
  public findConflictingDecisions(
    field: ScopeField,
    proposedValue: string,
    existingDecisions: ProposedDecision[]
  ): ProposedDecision[] {
    if (!SINGLE_VALUE_FIELDS.has(field)) {
      return [];
    }

    const normalizedCandidate = normalizeForComparison(proposedValue);
    return existingDecisions.filter((decision) => {
      if (decision.field !== field) return false;
      if (decision.status === 'rejected') return false;
      const existingNorm = normalizeForComparison(decision.value);
      return existingNorm !== normalizedCandidate;
    });
  }
}
