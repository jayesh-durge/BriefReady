import { ClarificationQuestion, ScopeField } from '../types/domain.js';

const QUESTION_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'was',
  'were',
  'will',
  'would',
  'should',
  'could',
  'can',
  'do',
  'does',
  'did',
  'what',
  'when',
  'who',
  'which',
  'where',
  'how',
  'for',
  'of',
  'to',
  'in',
  'on',
  'by',
  'with',
  'your',
  'our',
  'their',
  'this',
  'that',
  'please',
  'be',
  'project',
  'website',
  'site',
]);

export function normalizeQuestionTokens(question: string): string[] {
  return question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !QUESTION_STOP_WORDS.has(t));
}

function jaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export class DuplicateSuppressionService {
  /**
   * Returns true if a candidate clarification question is structurally or semantically
   * repetitive compared to already-open questions in the session.
   */
  public isDuplicateQuestion(
    candidateText: string,
    relatedField: ScopeField,
    existingQuestions: ClarificationQuestion[],
    options: { allowConflictFollowUp?: boolean } = {}
  ): boolean {
    const normalizedCandidate = candidateText.toLowerCase().replace(/\s+/g, ' ').trim();
    const candidateTokens = normalizeQuestionTokens(candidateText);

    const activeQuestions = existingQuestions.filter((q) => q.status === 'open');

    for (const existing of activeQuestions) {
      const normalizedExisting = existing.question
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

      if (normalizedCandidate === normalizedExisting) {
        return true;
      }

      // If an open clarification question already exists for the same concrete scope field
      // (e.g., deadline or content_owner), suppress duplicate prompts for that same field
      // unless explicitly surfacing a newly detected conflict.
      if (
        !options.allowConflictFollowUp &&
        relatedField !== 'other' &&
        existing.relatedField === relatedField
      ) {
        return true;
      }

      const existingTokens = normalizeQuestionTokens(existing.question);
      if (jaccardSimilarity(candidateTokens, existingTokens) >= 0.6) {
        return true;
      }
    }

    return false;
  }
}
