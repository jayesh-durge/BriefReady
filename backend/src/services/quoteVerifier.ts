/**
 * Verifies that a proposed source quote actually exists in the session transcript
 * or pasted client request text (case-insensitive substring match).
 */
export function verifySourceQuote(sourceText: string, quote: string): boolean {
  const trimmedQuote = quote.trim();
  if (!trimmedQuote) return false;
  return sourceText.toLowerCase().includes(trimmedQuote.toLowerCase());
}
