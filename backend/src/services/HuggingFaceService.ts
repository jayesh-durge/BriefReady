import { AppEnv, sanitizeErrorMessage } from '../config/env.js';
import {
  AiAnalysisOutput,
  AiAnalysisOutputSchema,
  AskMeetingOutput,
  AskMeetingOutputSchema,
} from '../schemas/aiSchemas.js';
import { OpenScopeDecision, ScopeSession, TranscriptSegment } from '../types/domain.js';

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

    // Attempt once, and perform at most 1 controlled retry if the model emits invalid JSON / Zod schema mismatch.
    let lastValidationError: AiValidationError | null = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const messages =
        attempt === 0
          ? [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ]
          : [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
              {
                role: 'user',
                content:
                  `Your previous response failed JSON/schema validation (${lastValidationError?.message}). ` +
                  'Return ONLY valid JSON matching { "items": [...] } with exact transcript quotes.',
              },
            ];

      const rawContent = await this.callChatCompletion(messages, 1200);
      try {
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
      } catch (err) {
        if (err instanceof AiValidationError) {
          lastValidationError = err;
          continue;
        }
        throw err;
      }
    }

    throw lastValidationError ?? new AiValidationError('AI output failed validation after retry.');
  }

  public async answerMeetingQuestion(
    question: string,
    session: ScopeSession
  ): Promise<AskMeetingOutput> {
    if (!this.isConfigured()) {
      throw new AiServiceError(
        'Hugging Face API token is not configured on the backend (HF_API_TOKEN).',
        { statusCode: 503, retryable: false, code: 'HF_NOT_CONFIGURED' }
      );
    }

    const systemPrompt = [
      'You are BriefReady Live, answering a user question strictly from the meeting transcript and approved brief.',
      'Return strictly valid JSON: { "answer": string, "grounded": boolean, "evidence": [{ "quote": string, "transcriptSegmentId": string }] }.',
      'RULES:',
      '1. Never invent facts, owners, deadlines, or decisions not explicitly present in the transcript.',
      '2. Every quote in evidence MUST be an exact verbatim substring from finalizedSegments.',
      '3. If the transcript does not contain enough information to answer, set grounded=false and answer: "The transcript does not contain enough information to answer this."',
    ].join('\n');

    const userPrompt = JSON.stringify({
      question,
      finalizedSegments: session.transcriptSegments
        .filter((s) => s.isFinal)
        .map((s) => ({ id: s.id, speaker: s.speaker, text: s.text, timestamp: s.receivedAt })),
      approvedBrief: session.brief,
      proposedDecisions: session.proposedDecisions,
      actionItems: session.actionItems,
    });

    const rawContent = await this.callChatCompletion(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      600
    );

    const parsedJson = this.parseJsonContent(rawContent);
    const validated = AskMeetingOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiValidationError('Ask-your-meeting response failed Zod validation.');
    }
    return validated.data;
  }

  private async callChatCompletion(
    messages: Array<{ role: string; content: string }>,
    maxTokens: number
  ): Promise<string> {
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
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
          messages,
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

    return this.extractAssistantContent(payload);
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
      'You are BriefReady Live, an AI meeting intelligence assistant helping freelancers clarify project scope during client calls.',
      'Analyze ONLY the provided finalized transcript segments and open scope decisions.',
      'Return strictly valid JSON with shape:',
      '{',
      '  "items": [',
      '    {',
      '      "question": string | null,',
      '      "relatedField": "deadline" | "deliverables" | "pages" | "content_owner" | "budget" | "tech_stack" | "design_style" | "integrations" | "target_audience" | "other",',
      '      "priority": "high" | "medium" | "low",',
      '      "evidence": { "quote": string, "transcriptSegmentId": string },',
      '      "proposedDecision": { "field": <same enum>, "value": string } | null,',
      '      "status": "pending_approval" | "unresolved"',
      '    }',
      '  ],',
      '  "executiveSummary": string,',
      '  "topics": string[],',
      '  "discussionPoints": [{ "topic": string, "summary": string, "evidence": { "quote": string, "transcriptSegmentId": string } }],',
      '  "actionItems": [{ "description": string, "owner": string | null, "deadline": string | null, "priority": "high"|"medium"|"low", "evidence": { "quote": string, "transcriptSegmentId": string } }],',
      '  "risksAndBlockers": [{ "description": string, "severity": "high"|"medium"|"low", "evidence": { "quote": string, "transcriptSegmentId": string } }]',
      '}',
      'CRITICAL ACCURACY RULES:',
      '1. Never invent decisions, action items, owners, or deadlines not explicitly stated in the transcript.',
      '2. If an action item has no explicit owner, set owner to "Unassigned" (or null). If no deadline is mentioned, set deadline to "No deadline mentioned" (or null).',
      '3. If a statement is vague (e.g., "launch quickly", "make it modern"), set proposedDecision to null, status to "unresolved", and ask a concise clarification question.',
      '4. Every evidence.quote MUST be an exact verbatim substring from the finalized transcript segments, paired with its transcriptSegmentId.',
      '5. Do not repeat questions already listed in existingOpenQuestions.',
      '6. Prioritize high-impact missing or unclear items such as launch deadlines, content ownership, and deliverables.',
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
