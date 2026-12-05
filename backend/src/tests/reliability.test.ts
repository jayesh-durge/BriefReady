import assert from 'node:assert/strict';
import { createServer, Server as HttpServer } from 'node:http';
import test from 'node:test';
import WebSocket from 'ws';
import { createApp } from '../app.js';
import { AppEnv, loadEnv } from '../config/env.js';
import {
  AiTimeoutError,
  AiValidationError,
  FetchLike,
} from '../services/HuggingFaceService.js';
import {
  StreamingTranscriptionClient,
  TranscriptUpdateEvent,
} from '../services/TranscriptionService.js';
import { attachTranscriptionWebSocketServer } from '../ws/transcriptionWs.js';

function makeTestEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    ...loadEnv({
      PORT: '4000',
      HF_API_TOKEN: 'hf_test_secret_token_12345',
      DEEPGRAM_API_KEY: 'dg_test_secret_key_67890',
      HF_MODEL: 'Qwen/Qwen2.5-7B-Instruct',
      HF_TIMEOUT_MS: '5000',
      STT_PROVIDER: 'mock',
    }),
    ...overrides,
  };
}

function makeHfResponseFetch(
  handler: (body: Record<string, unknown>) => unknown
): FetchLike {
  return (async (_input, init) => {
    const parsedBody =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : {};
    const contentObj = handler(parsedBody);
    const contentString =
      typeof contentObj === 'string' ? contentObj : JSON.stringify(contentObj);

    return new Response(
      JSON.stringify({
        choices: [{ message: { content: contentString } }],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }) as FetchLike;
}

class ControllableSttClient implements StreamingTranscriptionClient {
  public connected = false;
  public closed = false;
  public audioChunks: Buffer[] = [];
  private handlers?: {
    onTranscript: (update: TranscriptUpdateEvent) => void;
    onDisconnected: (reason: string) => void;
    onError: (error: Error) => void;
  };

  public async connect(handlers: {
    onTranscript: (update: TranscriptUpdateEvent) => void;
    onDisconnected: (reason: string) => void;
    onError: (error: Error) => void;
  }): Promise<void> {
    this.handlers = handlers;
    this.connected = true;
    this.closed = false;
  }

  public sendAudio(chunk: Buffer): void {
    this.audioChunks.push(chunk);
  }

  public emitTranscript(update: TranscriptUpdateEvent): void {
    this.handlers?.onTranscript(update);
  }

  public simulateDisconnect(reason = 'Upstream socket closed unexpectedly'): void {
    this.connected = false;
    this.handlers?.onDisconnected(reason);
  }

  public async close(): Promise<void> {
    this.connected = false;
    this.closed = true;
  }
}

async function startTestServer(container: ReturnType<typeof createApp>): Promise<{
  baseUrl: string;
  wsBaseUrl: string;
  close: () => Promise<void>;
}> {
  const httpServer: HttpServer = createServer(container.app);
  const wss = attachTranscriptionWebSocketServer(httpServer, {
    scopeService: container.scopeService,
    transcriptionService: container.transcriptionService,
  });

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = httpServer.address();
  assert(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  const wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws/transcription`;

  return {
    baseUrl,
    wsBaseUrl,
    close: async () => {
      wss.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    },
  };
}

test('TEST 1 — Clear Deadline proposes deadline with verified evidence and pending_approval', async () => {
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch((body) => {
      const userJson = JSON.parse((body.messages as Array<{ content: string }>)[1].content);
      const segId = userJson.newFinalizedSegments[0].id;
      return {
        items: [
          {
            question: null,
            relatedField: 'deadline',
            priority: 'high',
            evidence: {
              quote: 'The website must be live by 18 January.',
              transcriptSegmentId: segId,
            },
            proposedDecision: {
              field: 'deadline',
              value: '18 January',
            },
            status: 'pending_approval',
          },
        ],
      };
    }),
  });

  const session = container.scopeService.createSession({ sourceType: 'live_meet' });
  container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'The website must be live by 18 January.',
    isFinal: true,
  });

  const report = await container.questionService.processFinalizedSegments(session.id);

  assert.equal(report.addedDecisions.length, 1);
  assert.equal(report.addedDecisions[0].field, 'deadline');
  assert.equal(report.addedDecisions[0].value, '18 January');
  assert.equal(report.addedDecisions[0].status, 'pending_approval');
  assert.equal(
    report.addedDecisions[0].evidence.quote,
    'The website must be live by 18 January.'
  );
  // Not auto-confirmed in project brief until freelancer approves
  assert.equal(container.scopeService.getSession(session.id).brief.deadline, null);
});

test('TEST 2 — Vague Deadline generates clarification question and rejects invented date', async () => {
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch((body) => {
      const userJson = JSON.parse((body.messages as Array<{ content: string }>)[1].content);
      const segId = userJson.newFinalizedSegments[0].id;
      return {
        items: [
          {
            question: 'What date should the website go live?',
            relatedField: 'deadline',
            priority: 'high',
            evidence: {
              quote: 'We want to launch quickly.',
              transcriptSegmentId: segId,
            },
            // Simulate LLM attempting to invent a concrete deadline from vague input
            proposedDecision: {
              field: 'deadline',
              value: '18 January',
            },
            status: 'pending_approval',
          },
        ],
      };
    }),
  });

  const session = container.scopeService.createSession({ sourceType: 'live_meet' });
  container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'We want to launch quickly.',
    isFinal: true,
  });

  const report = await container.questionService.processFinalizedSegments(session.id);

  assert.equal(report.addedQuestions.length, 1);
  assert.equal(report.addedQuestions[0].question, 'What date should the website go live?');
  assert.equal(report.addedDecisions.length, 0);
  assert.equal(report.rejectedProposals.length, 1);
  assert.equal(container.scopeService.getSession(session.id).brief.deadline, null);
});

test('TEST 3 — Missing Content Owner keeps content_owner open in openScopeDecisions', async () => {
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch((body) => {
      const userJson = JSON.parse((body.messages as Array<{ content: string }>)[1].content);
      const segId = userJson.newFinalizedSegments[0].id;
      return {
        items: [
          {
            question: 'Who will provide the copy and images for the five pages?',
            relatedField: 'content_owner',
            priority: 'high',
            evidence: {
              quote: 'We need a website with five pages.',
              transcriptSegmentId: segId,
            },
            proposedDecision: {
              field: 'pages',
              value: 'five pages',
            },
            status: 'pending_approval',
          },
        ],
      };
    }),
  });

  const session = container.scopeService.createSession({ sourceType: 'pasted_request' });
  container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'We need a website with five pages.',
    isFinal: true,
  });

  await container.questionService.processFinalizedSegments(session.id);
  const view = container.scopeService.getOpenDecisionsView(session.id);

  const contentOwnerDecision = view.openScopeDecisions.find(
    (d) => d.field === 'content_owner'
  );
  assert(contentOwnerDecision);
  assert.notEqual(contentOwnerDecision.status, 'resolved');
  assert.equal(container.scopeService.getSession(session.id).brief.contentOwner, null);
});

test('TEST 4 — Conflicting Dates keeps deadline unresolved until freelancer resolves conflict', async () => {
  let callCount = 0;
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch((body) => {
      callCount += 1;
      const userJson = JSON.parse((body.messages as Array<{ content: string }>)[1].content);
      const segId = userJson.newFinalizedSegments[0].id;

      if (callCount === 1) {
        return {
          items: [
            {
              question: null,
              relatedField: 'deadline',
              priority: 'high',
              evidence: { quote: 'Launch on 18 January.', transcriptSegmentId: segId },
              proposedDecision: { field: 'deadline', value: '18 January' },
              status: 'pending_approval',
            },
          ],
        };
      }

      return {
        items: [
          {
            question: 'Which launch date should we confirm: 18 January or 25 January?',
            relatedField: 'deadline',
            priority: 'high',
            evidence: {
              quote: 'Actually, make it 25 January.',
              transcriptSegmentId: segId,
            },
            proposedDecision: { field: 'deadline', value: '25 January' },
            status: 'pending_approval',
          },
        ],
      };
    }),
  });

  const session = container.scopeService.createSession({ sourceType: 'live_meet' });
  container.scopeService.ingestTranscriptSegment(session.id, {
    sequence: 0,
    text: 'Launch on 18 January.',
    isFinal: true,
  });
  await container.questionService.processFinalizedSegments(session.id);

  container.scopeService.ingestTranscriptSegment(session.id, {
    sequence: 1,
    text: 'Actually, make it 25 January.',
    isFinal: true,
  });
  await container.questionService.processFinalizedSegments(session.id);

  const current = container.scopeService.getSession(session.id);
  assert.equal(current.proposedDecisions.length, 2);
  assert(current.proposedDecisions.every((d) => d.status === 'unresolved'));
  assert.equal(current.brief.deadline, null);

  const deadlineOpen = current.openScopeDecisions.find((d) => d.field === 'deadline');
  assert.equal(deadlineOpen?.status, 'conflicting');

  // Cannot approve an unresolved conflicting decision without explicit resolvedValue
  assert.throws(() => {
    container.scopeService.approveDecision(session.id, current.proposedDecisions[1].id);
  });

  // Freelancer resolves conflict explicitly
  container.scopeService.approveDecision(
    session.id,
    current.proposedDecisions[1].id,
    '25 January'
  );
  assert.equal(container.scopeService.getSession(session.id).brief.deadline, '25 January');
});

test('TEST 5 — Duplicate Questions are suppressed across repeated transcript mentions', async () => {
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch((body) => {
      const userJson = JSON.parse((body.messages as Array<{ content: string }>)[1].content);
      const seg = userJson.newFinalizedSegments[0];
      return {
        items: [
          {
            question:
              seg.sequence === 0
                ? 'What is the target launch date?'
                : 'What date should the website launch?',
            relatedField: 'deadline',
            priority: 'high',
            evidence: { quote: seg.text, transcriptSegmentId: seg.id },
            proposedDecision: null,
            status: 'unresolved',
          },
        ],
      };
    }),
  });

  const session = container.scopeService.createSession();
  container.scopeService.ingestTranscriptSegment(session.id, {
    sequence: 0,
    text: 'We need to launch quickly.',
    isFinal: true,
  });
  const firstReport = await container.questionService.processFinalizedSegments(session.id);
  assert.equal(firstReport.addedQuestions.length, 1);

  container.scopeService.ingestTranscriptSegment(session.id, {
    sequence: 1,
    text: 'Yes, we really need to launch quickly.',
    isFinal: true,
  });
  const secondReport = await container.questionService.processFinalizedSegments(session.id);
  assert.equal(secondReport.addedQuestions.length, 0);
  assert.equal(secondReport.suppressedQuestionsCount, 1);
  assert.equal(container.scopeService.getSession(session.id).questions.length, 1);
});

test('TEST 6 — Invalid Hugging Face Response is rejected by Zod validation', async () => {
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch(() => ({
      items: [
        {
          question: 'Missing evidence and invalid field',
          relatedField: 'not_a_valid_field',
        },
      ],
    })),
  });

  const session = container.scopeService.createSession();
  container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'We want an online store.',
    isFinal: true,
  });

  await assert.rejects(
    () => container.questionService.processFinalizedSegments(session.id),
    (err: unknown) => err instanceof AiValidationError
  );
  // Segment remains unprocessed so caller can retry safely
  assert.equal(
    container.scopeService.getSession(session.id).transcriptSegments[0].processedForAi,
    false
  );
});

test('TEST 7 — Fabricated Evidence is rejected by SourceEvidenceService', async () => {
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch((body) => {
      const userJson = JSON.parse((body.messages as Array<{ content: string }>)[1].content);
      const segId = userJson.newFinalizedSegments[0].id;
      return {
        items: [
          {
            question: null,
            relatedField: 'budget',
            priority: 'high',
            evidence: {
              quote: 'Client confirmed budget is $5000.',
              transcriptSegmentId: segId,
            },
            proposedDecision: {
              field: 'budget',
              value: '$5000',
            },
            status: 'pending_approval',
          },
        ],
      };
    }),
  });

  const session = container.scopeService.createSession();
  container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'We need a company portfolio website.',
    isFinal: true,
  });

  const report = await container.questionService.processFinalizedSegments(session.id);

  assert.equal(report.addedDecisions.length, 0);
  assert.equal(report.rejectedProposals.length, 1);
  assert.match(report.rejectedProposals[0].reason, /Fabricated or unverified quote/i);
  assert.equal(container.scopeService.getSession(session.id).brief.budget, null);
});

test('TEST 8 — API Timeout returns retryable 504 error and allows retry', async () => {
  let shouldTimeout = true;
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: (async (_input, init) => {
      if (shouldTimeout) {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      }
      const parsedBody =
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as { messages: Array<{ content: string }> })
          : { messages: [{ content: '{}' }, { content: '{}' }] };
      const userJson = JSON.parse(parsedBody.messages[1].content);
      const segId = userJson.newFinalizedSegments[0].id;
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: [
                    {
                      question: 'What is the target deadline?',
                      relatedField: 'deadline',
                      priority: 'high',
                      evidence: { quote: 'We need it soon.', transcriptSegmentId: segId },
                      proposedDecision: null,
                      status: 'unresolved',
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as FetchLike,
  });

  const server = await startTestServer(container);
  try {
    const createRes = await fetch(`${server.baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceType: 'pasted_request' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    const timeoutRes = await fetch(`${server.baseUrl}/sessions/${session.id}/analyze-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'We need it soon.' }),
    });
    assert.equal(timeoutRes.status, 504);
    const errBody = (await timeoutRes.json()) as { error: string; retryable: boolean };
    assert.equal(errBody.error, 'AI_TIMEOUT');
    assert.equal(errBody.retryable, true);

    // Retry succeeds cleanly once upstream recovers
    shouldTimeout = false;
    const retryRes = await fetch(
      `${server.baseUrl}/sessions/${session.id}/questions/generate`,
      { method: 'POST' }
    );
    assert.equal(retryRes.status, 200);
    const retryBody = (await retryRes.json()) as {
      aiReport: { addedQuestions: Array<{ question: string }> };
    };
    assert.equal(retryBody.aiReport.addedQuestions.length, 1);
  } finally {
    await server.close();
  }
});

test('TEST 9 — Dropped Transcription Connection updates session status and supports recovery', async () => {
  const clients: ControllableSttClient[] = [];
  const container = createApp({
    env: makeTestEnv(),
    transcriptionClientFactory: () => {
      const c = new ControllableSttClient();
      clients.push(c);
      return c;
    },
  });

  const session = container.scopeService.createSession({
    sourceType: 'live_meet',
    consentConfirmed: true,
  });

  const status = await container.transcriptionService.startStream(session.id);
  assert.equal(status, 'connected');
  assert.equal(clients.length, 1);

  // Partial segment must NOT trigger AI processing
  clients[0].emitTranscript({ text: 'We need a landing', isFinal: false });
  assert.equal(container.scopeService.getSession(session.id).interimTranscript, 'We need a landing');
  assert.equal(container.scopeService.getSession(session.id).transcriptSegments.length, 0);

  // Unexpected drop
  clients[0].simulateDisconnect('Socket closed 1006');
  assert.equal(container.scopeService.getSession(session.id).sttStatus, 'disconnected');
  assert.equal(container.transcriptionService.getActiveStreamCount(), 0);

  // Recovery reconnect creates fresh stream
  const recovered = await container.transcriptionService.reconnectStream(session.id);
  assert.equal(recovered, 'connected');
  assert.equal(clients.length, 2);
  assert.equal(container.scopeService.getSession(session.id).sttStatus, 'connected');
});

test('TEST 10 — Freelancer Approval updates only approved brief fields and protects against invalid transitions', async () => {
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: makeHfResponseFetch((body) => {
      const userJson = JSON.parse((body.messages as Array<{ content: string }>)[1].content);
      const segId = userJson.newFinalizedSegments[0].id;
      return {
        items: [
          {
            question: null,
            relatedField: 'deadline',
            priority: 'high',
            evidence: { quote: 'Live by 18 January.', transcriptSegmentId: segId },
            proposedDecision: { field: 'deadline', value: '18 January' },
            status: 'pending_approval',
          },
          {
            question: null,
            relatedField: 'deliverables',
            priority: 'medium',
            evidence: { quote: 'Include a contact form.', transcriptSegmentId: segId },
            proposedDecision: { field: 'deliverables', value: 'Contact form' },
            status: 'pending_approval',
          },
        ],
      };
    }),
  });

  const session = container.scopeService.createSession();
  container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'Live by 18 January. Include a contact form.',
    isFinal: true,
  });
  const report = await container.questionService.processFinalizedSegments(session.id);
  assert.equal(report.addedDecisions.length, 2);

  // Before approval, brief is empty
  assert.equal(container.scopeService.getSession(session.id).brief.deadline, null);
  assert.deepEqual(
    container.scopeService.getSession(session.id).brief.confirmedDeliverables,
    []
  );

  // Approve deadline, reject deliverable
  container.scopeService.approveDecision(session.id, report.addedDecisions[0].id);
  container.scopeService.rejectDecision(
    session.id,
    report.addedDecisions[1].id,
    'Out of initial scope'
  );

  const updated = container.scopeService.getSession(session.id);
  assert.equal(updated.brief.deadline, '18 January');
  assert.deepEqual(updated.brief.confirmedDeliverables, []);
  assert.throws(() => {
    container.scopeService.approveDecision(session.id, report.addedDecisions[0].id);
  });
});

test('TEST 11 — Session Termination cleans up active transcription resources', async () => {
  const clients: ControllableSttClient[] = [];
  const container = createApp({
    env: makeTestEnv(),
    transcriptionClientFactory: () => {
      const c = new ControllableSttClient();
      clients.push(c);
      return c;
    },
  });

  const session = container.scopeService.createSession({
    sourceType: 'live_meet',
    consentConfirmed: true,
  });
  await container.transcriptionService.startStream(session.id);
  assert.equal(container.transcriptionService.getActiveStreamCount(), 1);

  await container.transcriptionService.stopStream(session.id);

  assert.equal(clients[0].closed, true);
  assert.equal(container.transcriptionService.getActiveStreamCount(), 0);
  const stopped = container.scopeService.getSession(session.id);
  assert.equal(stopped.status, 'stopped');
  assert.equal(stopped.sttStatus, 'closed');
});

test('TEST 12 — API Key Security never leaks secrets in health, session, or error responses', async () => {
  const hfSecret = 'hf_super_secret_do_not_leak_999';
  const dgSecret = 'dg_super_secret_do_not_leak_888';

  const container = createApp({
    env: makeTestEnv({
      HF_API_TOKEN: hfSecret,
      DEEPGRAM_API_KEY: dgSecret,
    }),
    fetchFn: (async () => {
      throw new Error(`Connection refused with Bearer ${hfSecret} and Token ${dgSecret}`);
    }) as FetchLike,
  });

  const server = await startTestServer(container);
  try {
    const healthRes = await fetch(`${server.baseUrl}/health`);
    const healthText = await healthRes.text();
    assert(!healthText.includes(hfSecret));
    assert(!healthText.includes(dgSecret));

    const createRes = await fetch(`${server.baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceType: 'pasted_request' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    const errRes = await fetch(`${server.baseUrl}/sessions/${session.id}/analyze-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Need an e-commerce website.' }),
    });
    assert.equal(errRes.status, 502);
    const errText = await errRes.text();
    assert(!errText.includes(hfSecret));
    assert(!errText.includes(dgSecret));
    assert(errText.includes('[REDACTED]'));
  } finally {
    await server.close();
  }
});

test('Integration — Consent gate, out-of-order segment ordering, and WebSocket audio streaming', async () => {
  const clients: ControllableSttClient[] = [];
  const container = createApp({
    env: makeTestEnv(),
    transcriptionClientFactory: () => {
      const c = new ControllableSttClient();
      clients.push(c);
      return c;
    },
    fetchFn: makeHfResponseFetch(() => ({ items: [] })),
  });

  const server = await startTestServer(container);
  try {
    const createRes = await fetch(`${server.baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceType: 'live_meet', consentConfirmed: false }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    // Starting transcription before consent returns 403
    const deniedRes = await fetch(
      `${server.baseUrl}/sessions/${session.id}/transcription/start`,
      { method: 'POST' }
    );
    assert.equal(deniedRes.status, 403);

    // Out-of-order segment ingestion sorts by sequence
    await fetch(`${server.baseUrl}/sessions/${session.id}/transcript`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        segmentId: 'seg-2',
        sequence: 2,
        text: 'Second sentence.',
        isFinal: true,
        autoAnalyze: false,
      }),
    });
    await fetch(`${server.baseUrl}/sessions/${session.id}/transcript`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        segmentId: 'seg-1',
        sequence: 1,
        text: 'First sentence.',
        isFinal: true,
        autoAnalyze: false,
      }),
    });
    const sortedSegs = container.scopeService.getSession(session.id).transcriptSegments;
    assert.deepEqual(
      sortedSegs.map((s) => s.id),
      ['seg-1', 'seg-2']
    );

    // Confirm consent and stream audio over WebSocket
    await fetch(`${server.baseUrl}/sessions/${session.id}/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentConfirmed: true }),
    });

    const ws = new WebSocket(`${server.wsBaseUrl}?sessionId=${session.id}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    ws.send(JSON.stringify({ type: 'start' }));
    await new Promise<void>((resolve) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8')) as { type: string };
        if (msg.type === 'stt.started') resolve();
      });
    });

    ws.send(Buffer.from([1, 2, 3, 4]));
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(clients[0].audioChunks.length, 1);

    ws.close();
    await container.transcriptionService.stopStream(session.id);
  } finally {
    await server.close();
  }
});
