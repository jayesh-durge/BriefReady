import { AppEnv, sanitizeErrorMessage } from '../config/env.js';
import { AiAnalysisOutput, AiAnalysisOutputSchema } from '../schemas/aiSchemas.js';
import { OpenScopeDecision, TranscriptSegment } from '../types/domain.js';

export class AiServiceError extends Error {
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly code: string;

  constructor(
    message: string,
    options: { statusCode?: number; retryable?: boolean; code?: string } = {}
  ) {
    super(message);
    this.name = 'AiServiceError';
    this.statusCode = options.statusCode ?? 502;
    this.retryable = options.retryable ?? false;
    this.code = options.code ?? 'AI_PROVIDER_ERROR';
  }
}

export class AiTimeoutError extends AiServiceError {
  constructor(message = 'Hugging Face inference request timed out.') {
    super(message, { statusCode: 504, retryable: true, code: 'AI_TIMEOUT' });
    this.name = 'AiTimeoutError';
  }
}

export class AiValidationError extends AiServiceError {
  constructor(message = 'AI response failed structured Zod validation.') {
    super(message, { statusCode: 502, retryable: true, code: 'AI_INVALID_OUTPUT' });
    this.name = 'AiValidationError';
  }
}

export type FetchLike = typeof fetch;

export interface AnalyzeTranscriptInput {
  newFinalizedSegments: TranscriptSegment[];
  allFinalizedSegments: TranscriptSegment[];
  openScopeDecisions: OpenScopeDecision[];
  existingOpenQuestions: string[];
}

export class HuggingFaceService {
  private readonly env: AppEnv;
  private readonly fetchFn: FetchLike;

  constructor(env: AppEnv, fetchFn: FetchLike = fetch) {
    this.env = env;
    this.fetchFn = fetchFn;
  }

  public isConfigured(): boolean {
    return Boolean(this.env.HF_API_TOKEN && this.env.HF_API_TOKEN.trim().length > 0);
  }

  public getModelName(): string {
    return this.env.HF_MODEL;
  }

  public async analyzeTranscript(input: AnalyzeTranscriptInput): Promise<AiAnalysisOutput> {
    if (!this.isConfigured()) {
      throw new AiServiceError(
        'Hugging Face API token is not configured on the backend (HF_API_TOKEN).',
        { statusCode: 503, retryable: false, code: 'HF_NOT_CONFIGURED' }
      );
    }

    const systemPrompt = this.buildSystemPrompt();
    const userPrompt = this.buildUserPrompt(input);

    let response: Response;
    try {
      response = await this.fetchFn(this.env.HF_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.env.HF_API_TOKEN}`,
        },
        body: JSON.stringify({
          model: this.env.HF_MODEL,
          temperature: 0.1,
          max_tokens: 900,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(this.env.HF_TIMEOUT_MS),
      });
    } catch (error) {
      const errName = error instanceof Error ? error.name : '';
      const rawMsg = error instanceof Error ? error.message : String(error);
      if (errName === 'TimeoutError' || errName === 'AbortError') {
        throw new AiTimeoutError(
          `Hugging Face request timed out after ${this.env.HF_TIMEOUT_MS}ms.`
        );
      }
      throw new AiServiceError(
        sanitizeErrorMessage(`Hugging Face network failure: ${rawMsg}`, [
          this.env.HF_API_TOKEN,
        ]),
        { statusCode: 502, retryable: true, code: 'HF_NETWORK_ERROR' }
      );
    }

    if (!response.ok) {
      let bodyText = '';
      try {
        bodyText = await response.text();
      } catch {
        bodyText = '';
      }
      const safeBody = sanitizeErrorMessage(bodyText.slice(0, 300), [this.env.HF_API_TOKEN]);
      const retryable = response.status === 429 || response.status >= 500;
      throw new AiServiceError(
        `Hugging Face API returned HTTP ${response.status}${safeBody ? `: ${safeBody}` : ''}`,
        {
          statusCode: response.status === 429 ? 429 : 502,
          retryable,
          code: 'HF_HTTP_ERROR',
        }
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AiValidationError('Hugging Face API returned non-JSON HTTP response.');
    }

    const rawContent = this.extractAssistantContent(payload);
    const parsedJson = this.parseJsonContent(rawContent);
    const validated = AiAnalysisOutputSchema.safeParse(parsedJson);

    if (!validated.success) {
      throw new AiValidationError(
        `Hugging Face structured output failed Zod validation: ${validated.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ')}`
      );
    }

    return validated.data;
  }

  private extractAssistantContent(payload: unknown): string {
    if (
      typeof payload === 'object' &&
      payload !== null &&
      'choices' in payload &&
      Array.isArray((payload as { choices: unknown[] }).choices)
    ) {
      const firstChoice = (payload as { choices: Array<{ message?: { content?: unknown } }> })
        .choices[0];
      const content = firstChoice?.message?.content;
      if (typeof content === 'string' && content.trim().length > 0) {
        return content;
      }
    }

    throw new AiValidationError('Hugging Face response did not contain choices[0].message.content.');
  }

  private parseJsonContent(rawContent: string): unknown {
    const trimmed = rawContent.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    const jsonCandidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

    try {
      return JSON.parse(jsonCandidate);
    } catch {
      throw new AiValidationError('AI output content is not valid JSON.');
    }
  }

  private buildSystemPrompt(): string {
    return [
      'You are BriefReady Live, an assistant helping freelancers clarify project scope during client calls.',
      'Analyze ONLY the provided finalized transcript segments and open scope decisions.',
      'Return strictly valid JSON with shape: { "items": [ ... ] }.',
      'Each item must follow:',
      '{',
      '  "question": string | null,',
      '  "relatedField": "deadline" | "deliverables" | "pages" | "content_owner" | "budget" | "tech_stack" | "design_style" | "integrations" | "target_audience" | "other",',
      '  "priority": "high" | "medium" | "low",',
      '  "evidence": { "quote": string, "transcriptSegmentId": string },',
      '  "proposedDecision": { "field": <same enum>, "value": string } | null,',
      '  "status": "pending_approval" | "unresolved"',
      '}',
      'CRITICAL RULES:',
      '1. Never invent concrete dates, budgets, page counts, or deliverables not explicitly stated.',
      '2. If a statement is vague (e.g., "launch quickly", "make it modern"), set proposedDecision to null, status to "unresolved", and ask a concise clarification question.',
      '3. evidence.quote MUST be an exact verbatim substring from one of the finalized transcript segments, paired with its transcriptSegmentId.',
      '4. Do not repeat questions already listed in existingOpenQuestions.',
      '5. Prioritize high-impact missing or unclear items such as launch deadlines, content ownership, and deliverables.',
    ].join('\n');
  }

  private buildUserPrompt(input: AnalyzeTranscriptInput): string {
    return JSON.stringify(
      {
        newFinalizedSegments: input.newFinalizedSegments.map((s) => ({
          id: s.id,
          sequence: s.sequence,
          speaker: s.speaker,
          text: s.text,
        })),
        recentContextSegments: input.allFinalizedSegments.slice(-10).map((s) => ({
          id: s.id,
          sequence: s.sequence,
          speaker: s.speaker,
          text: s.text,
        })),
        openScopeDecisions: input.openScopeDecisions,
        existingOpenQuestions: input.existingOpenQuestions,
      },
      null,
      2
    );
  }
}
