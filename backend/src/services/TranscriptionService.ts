import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import { AppEnv, sanitizeErrorMessage } from '../config/env.js';
import { SttConnectionStatus } from '../types/domain.js';
import { QuestionGenerationService } from './QuestionGenerationService.js';
import { ScopeDecisionService } from './ScopeDecisionService.js';

export interface TranscriptUpdateEvent {
  text: string;
  isFinal: boolean;
  speaker?: string;
  confidence?: number | null;
  speechFinal?: boolean;
  language?: string;
  sequence?: number;
  segmentId?: string;
}

export interface StreamingClientHandlers {
  onTranscript: (update: TranscriptUpdateEvent) => void;
  onDisconnected: (reason: string) => void;
  onError: (error: Error) => void;
  language?: string;
  vocabularyHints?: string[];
}

export interface StreamingTranscriptionClient {
  connect(handlers: StreamingClientHandlers): Promise<void>;
  sendAudio(chunk: Buffer): void;
  close(): Promise<void>;
}

export type TranscriptionClientFactory = (sessionId: string) => StreamingTranscriptionClient;

const MAX_WS_BUFFERED_BYTES = 1024 * 1024; // 1 MB backpressure guard
const DEEPGRAM_KEEPALIVE_MS = 8000;

export class DeepgramStreamingClient implements StreamingTranscriptionClient {
  private readonly env: AppEnv;
  private socket: WebSocket | null = null;
  private keepAliveTimer: NodeJS.Timeout | null = null;
  private closedIntentionally = false;

  constructor(env: AppEnv) {
    this.env = env;
  }

  public buildListenUrl(options?: {
    language?: string;
    vocabularyHints?: string[];
  }): string {
    const language = options?.language?.trim() || this.env.DEEPGRAM_LANGUAGE;
    const params = new URLSearchParams({
      model: this.env.DEEPGRAM_MODEL,
      language,
      encoding: 'linear16',
      sample_rate: '16000',
      channels: '1',
      interim_results: 'true',
      endpointing: '300',
      utterance_end_ms: '1000',
      vad_events: 'true',
      smart_format: 'true',
      punctuate: 'true',
      diarize: 'true',
    });

    for (const hint of options?.vocabularyHints ?? []) {
      const clean = hint.trim();
      if (clean) {
        params.append('keyterm', clean);
      }
    }

    return `wss://api.deepgram.com/v1/listen?${params.toString()}`;
  }

  public async connect(handlers: StreamingClientHandlers): Promise<void> {
    if (!this.env.DEEPGRAM_API_KEY) {
      throw new Error(
        'DEEPGRAM_API_KEY is not configured on the backend for live transcription.'
      );
    }

    this.closedIntentionally = false;
    const url = this.buildListenUrl({
      language: handlers.language,
      vocabularyHints: handlers.vocabularyHints,
    });

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(url, {
        headers: {
          Authorization: `Token ${this.env.DEEPGRAM_API_KEY}`,
        },
      });
      this.socket = ws;

      let settled = false;

      ws.on('open', () => {
        settled = true;
        this.startKeepAlive(ws);
        resolve();
      });

      ws.on('message', (data) => {
        if (this.closedIntentionally) return;
        try {
          const parsed = JSON.parse(data.toString('utf8')) as {
            type?: string;
            is_final?: boolean;
            speech_final?: boolean;
            channel?: {
              detected_language?: string;
              alternatives?: Array<{
                transcript?: string;
                confidence?: number;
                words?: Array<{ speaker?: number }>;
              }>;
            };
          };

          const alternative = parsed.channel?.alternatives?.[0];
          const transcript = alternative?.transcript?.trim();
          if (!transcript) return;

          const isFinal = Boolean(parsed.is_final);
          const rawSpeaker = alternative?.words?.[0]?.speaker;
          const speaker =
            typeof rawSpeaker === 'number' ? `Speaker ${rawSpeaker + 1}` : 'Client';

          handlers.onTranscript({
            text: transcript,
            isFinal,
            speaker,
            confidence:
              typeof alternative?.confidence === 'number' ? alternative.confidence : null,
            speechFinal: Boolean(parsed.speech_final),
            language: parsed.channel?.detected_language,
          });
        } catch (err) {
          handlers.onError(err instanceof Error ? err : new Error(String(err)));
        }
      });

      ws.on('error', (err) => {
        this.clearKeepAlive();
        const safeErr = new Error(
          sanitizeErrorMessage(err.message, [this.env.DEEPGRAM_API_KEY])
        );
        if (!settled) {
          settled = true;
          ws.removeAllListeners();
          this.socket = null;
          reject(safeErr);
          return;
        }
        handlers.onError(safeErr);
      });

      ws.on('close', (code, reason) => {
        this.clearKeepAlive();
        ws.removeAllListeners();
        if (this.socket === ws) {
          this.socket = null;
        }
        if (!this.closedIntentionally) {
          const reasonText = reason.toString('utf8') || `WebSocket closed (${code})`;
          handlers.onDisconnected(reasonText);
        }
      });
    });
  }

  public sendAudio(chunk: Buffer): void {
    if (!Buffer.isBuffer(chunk) || chunk.length === 0) {
      return;
    }
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    if (this.socket.bufferedAmount > MAX_WS_BUFFERED_BYTES) {
      return;
    }
    this.socket.send(chunk);
  }

  public async close(): Promise<void> {
    this.closedIntentionally = true;
    this.clearKeepAlive();
    const ws = this.socket;
    this.socket = null;
    if (!ws) return;

    ws.removeAllListeners();

    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'CloseStream' }));
        ws.close(1000, 'Session terminated');
      } else if (ws.readyState === WebSocket.CONNECTING) {
        ws.terminate();
      }
    } catch {
      // Ignore cleanup close errors
    }
  }

  private startKeepAlive(ws: WebSocket): void {
    this.clearKeepAlive();
    this.keepAliveTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'KeepAlive' }));
        } catch {
          // Ignore keepalive send errors
        }
      }
    }, DEEPGRAM_KEEPALIVE_MS);
    this.keepAliveTimer.unref?.();
  }

  private clearKeepAlive(): void {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }
}

export class MockStreamingClient implements StreamingTranscriptionClient {
  public closed = false;
  public audioChunksReceived = 0;
  private readonly simulatedFinalText: string;
  private handlers: StreamingClientHandlers | null = null;

  constructor(simulatedFinalText = 'We need a website with five pages.') {
    this.simulatedFinalText = simulatedFinalText;
  }

  public async connect(handlers: StreamingClientHandlers): Promise<void> {
    this.handlers = handlers;
    this.closed = false;
  }

  public sendAudio(chunk: Buffer): void {
    if (this.closed || !Buffer.isBuffer(chunk) || chunk.length === 0) {
      return;
    }
    this.audioChunksReceived += 1;
    if (!this.handlers) return;

    if (this.audioChunksReceived === 1) {
      this.handlers.onTranscript({
        text: 'We need a website',
        isFinal: false,
        speaker: 'Client',
        confidence: 0.89,
      });
    } else if (this.audioChunksReceived === 2) {
      this.handlers.onTranscript({
        text: this.simulatedFinalText,
        isFinal: true,
        speaker: 'Client',
        confidence: 0.96,
        speechFinal: true,
      });
    }
  }

  public async close(): Promise<void> {
    this.closed = true;
    this.handlers = null;
  }
}

export class ConsentRequiredError extends Error {
  constructor() {
    super('Participant consent must be confirmed before starting live transcription.');
    this.name = 'ConsentRequiredError';
  }
}

export class TranscriptionService extends EventEmitter {
  private readonly env: AppEnv;
  private readonly scopeService: ScopeDecisionService;
  private readonly questionService: QuestionGenerationService;
  private readonly clientFactory: TranscriptionClientFactory;
  private readonly activeStreams = new Map<string, StreamingTranscriptionClient>();
  private readonly processingChains = new Map<string, Promise<void>>();

  constructor(deps: {
    env: AppEnv;
    scopeService: ScopeDecisionService;
    questionService: QuestionGenerationService;
    clientFactory?: TranscriptionClientFactory;
  }) {
    super();
    this.env = deps.env;
    this.scopeService = deps.scopeService;
    this.questionService = deps.questionService;
    this.clientFactory =
      deps.clientFactory ??
      ((_sessionId) =>
        this.env.STT_PROVIDER === 'mock'
          ? new MockStreamingClient()
          : new DeepgramStreamingClient(this.env));
  }

  public getActiveStreamCount(): number {
    return this.activeStreams.size;
  }

  public async startStream(sessionId: string): Promise<SttConnectionStatus> {
    const session = this.scopeService.getSession(sessionId);
    if (!session.consentConfirmed) {
      throw new ConsentRequiredError();
    }
    if (session.status === 'stopped') {
      throw new Error('Cannot start transcription on a stopped session.');
    }
    if (this.activeStreams.has(sessionId)) {
      return session.sttStatus;
    }

    this.scopeService.setSessionActive(sessionId);
    this.scopeService.setSttStatus(sessionId, 'connecting', null);

    const client = this.clientFactory(sessionId);
    this.activeStreams.set(sessionId, client);

    try {
      await client.connect({
        language: session.language,
        vocabularyHints: session.vocabularyHints,
        onTranscript: (update) => {
          this.handleIncomingTranscript(sessionId, update);
        },
        onDisconnected: (reason) => {
          this.handleUnexpectedDisconnect(sessionId, reason);
        },
        onError: (err) => {
          const safeMsg = sanitizeErrorMessage(err.message, [
            this.env.DEEPGRAM_API_KEY,
            this.env.HF_API_TOKEN,
          ]);
          this.scopeService.setSttStatus(sessionId, 'error', safeMsg);
          this.emit('sessionEvent', sessionId, { type: 'stt.error', error: safeMsg });
        },
      });

      this.scopeService.setSttStatus(sessionId, 'connected', null);
      this.emit('sessionEvent', sessionId, { type: 'stt.connected' });
      return 'connected';
    } catch (error) {
      this.activeStreams.delete(sessionId);
      await client.close();
      const safeMsg = sanitizeErrorMessage(
        error instanceof Error ? error.message : String(error),
        [this.env.DEEPGRAM_API_KEY, this.env.HF_API_TOKEN]
      );
      this.scopeService.setSttStatus(sessionId, 'error', safeMsg);
      throw new Error(safeMsg);
    }
  }

  public forwardAudioChunk(sessionId: string, chunk: Buffer): void {
    const session = this.scopeService.getSession(sessionId);
    if (!session.consentConfirmed) {
      throw new ConsentRequiredError();
    }
    if (session.status === 'stopped') {
      throw new Error('Cannot forward audio to a stopped session.');
    }
    if (!Buffer.isBuffer(chunk)) {
      throw new Error('Audio chunk must be a binary Buffer.');
    }
    if (chunk.length === 0) {
      return;
    }
    const client = this.activeStreams.get(sessionId);
    if (!client) {
      throw new Error('Transcription stream is not active for this session.');
    }
    client.sendAudio(chunk);
  }

  public async reconnectStream(sessionId: string): Promise<SttConnectionStatus> {
    const session = this.scopeService.getSession(sessionId);
    if (!session.consentConfirmed) {
      throw new ConsentRequiredError();
    }
    if (session.status === 'stopped') {
      throw new Error('Cannot reconnect transcription on a stopped session.');
    }

    await this.stopStream(sessionId, { keepSessionOpen: true });
    const status = await this.startStream(sessionId);
    this.emit('sessionEvent', sessionId, { type: 'stt.recovered', status });
    return status;
  }

  public async stopStream(
    sessionId: string,
    options: { keepSessionOpen?: boolean } = {}
  ): Promise<void> {
    const session = this.scopeService.getSession(sessionId);
    const alreadyStopped = session.status === 'stopped';

    const client = this.activeStreams.get(sessionId);
    this.activeStreams.delete(sessionId);

    if (client) {
      await client.close();
    }

    if (!options.keepSessionOpen && !alreadyStopped) {
      this.scopeService.stopSession(sessionId);
      this.processingChains.delete(sessionId);
      this.emit('sessionEvent', sessionId, { type: 'session.stopped' });
    }
  }

  public handleIncomingTranscript(sessionId: string, update: TranscriptUpdateEvent): void {
    let session;
    try {
      session = this.scopeService.getSession(sessionId);
    } catch {
      return;
    }

    if (session.status === 'stopped') {
      return;
    }

    const { segment, duplicate } = this.scopeService.ingestTranscriptSegment(sessionId, {
      segmentId: update.segmentId,
      sequence: update.sequence,
      speaker: update.speaker,
      text: update.text,
      rawText: update.text,
      isFinal: update.isFinal,
      confidence: update.confidence,
      speechFinal: update.speechFinal,
      language: update.language,
    });

    if (!update.isFinal) {
      this.emit('sessionEvent', sessionId, {
        type: 'transcript.interim',
        text: update.text,
        confidence: update.confidence ?? null,
      });
      return;
    }

    if (!segment || duplicate) {
      return;
    }

    this.emit('sessionEvent', sessionId, {
      type: 'transcript.final',
      segment,
    });

    const previous = this.processingChains.get(sessionId) ?? Promise.resolve();
    const next = previous
      .then(async () => {
        const current = this.scopeService.getSession(sessionId);
        if (current.status === 'stopped') return;
        const report = await this.questionService.processFinalizedSegments(sessionId);
        this.emit('sessionEvent', sessionId, {
          type: 'questions.updated',
          report,
        });
      })
      .catch((err) => {
        const safeMsg = sanitizeErrorMessage(
          err instanceof Error ? err.message : String(err),
          [this.env.HF_API_TOKEN, this.env.DEEPGRAM_API_KEY]
        );
        this.scopeService.getSession(sessionId).lastError = safeMsg;
        this.emit('sessionEvent', sessionId, {
          type: 'ai.error',
          error: safeMsg,
        });
      });

    this.processingChains.set(sessionId, next);
  }

  private handleUnexpectedDisconnect(sessionId: string, reason: string): void {
    this.activeStreams.delete(sessionId);
    try {
      const session = this.scopeService.getSession(sessionId);
      if (session.status === 'stopped') return;
      const safeReason = sanitizeErrorMessage(reason, [
        this.env.DEEPGRAM_API_KEY,
        this.env.HF_API_TOKEN,
      ]);
      this.scopeService.setSttStatus(sessionId, 'disconnected', safeReason);
      this.emit('sessionEvent', sessionId, {
        type: 'stt.disconnected',
        reason: safeReason,
      });
    } catch {
      // Session already gone
    }
  }
}
