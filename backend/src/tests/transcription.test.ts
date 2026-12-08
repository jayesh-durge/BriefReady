import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../app.js';
import { AppEnv, loadEnv } from '../config/env.js';
import { FetchLike } from '../services/HuggingFaceService.js';
import {
  ConsentRequiredError,
  DeepgramStreamingClient,
  MockStreamingClient,
  StreamingClientHandlers,
  StreamingTranscriptionClient,
} from '../services/TranscriptionService.js';

function makeTestEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    ...loadEnv({
      PORT: '4000',
      HF_API_TOKEN: 'hf_test_secret_abc',
      DEEPGRAM_API_KEY: 'dg_test_secret_xyz',
      STT_PROVIDER: 'mock',
    }),
    ...overrides,
  };
}

const emptyHfFetch: FetchLike = (async () =>
  new Response(
    JSON.stringify({ choices: [{ message: { content: JSON.stringify({ items: [] }) } }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  )) as FetchLike;

test('Consent — blocks startStream, forwardAudioChunk, and reconnectStream when consent is false or missing', async () => {
  const container = createApp({ env: makeTestEnv(), fetchFn: emptyHfFetch });

  // Default consent (missing -> false)
  const s1 = container.scopeService.createSession({ sourceType: 'live_meet' });
  await assert.rejects(
    () => container.transcriptionService.startStream(s1.id),
    (err: unknown) => err instanceof ConsentRequiredError
  );
  assert.throws(
    () => container.transcriptionService.forwardAudioChunk(s1.id, Buffer.from([1, 2])),
    (err: unknown) => err instanceof ConsentRequiredError
  );

  // Explicit false consent
  const s2 = container.scopeService.createSession({
    sourceType: 'live_meet',
    consentConfirmed: false,
  });
  await assert.rejects(
    () => container.transcriptionService.startStream(s2.id),
    (err: unknown) => err instanceof ConsentRequiredError
  );

  // Revoking consent mid-session blocks reconnectStream
  container.scopeService.setConsent(s2.id, true);
  await container.transcriptionService.startStream(s2.id);
  container.scopeService.setConsent(s2.id, false);
  await assert.rejects(
    () => container.transcriptionService.reconnectStream(s2.id),
    (err: unknown) => err instanceof ConsentRequiredError
  );

  await container.transcriptionService.stopStream(s2.id);
});

test('Mock Provider — works without DEEPGRAM_API_KEY and simulates interim & final transcripts', async () => {
  const container = createApp({
    env: makeTestEnv({ STT_PROVIDER: 'mock', DEEPGRAM_API_KEY: '' }),
    fetchFn: emptyHfFetch,
  });

  const session = container.scopeService.createSession({
    sourceType: 'live_meet',
    consentConfirmed: true,
  });

  const events: string[] = [];
  container.transcriptionService.on('sessionEvent', (_sid, ev: { type: string }) => {
    events.push(ev.type);
  });

  const status = await container.transcriptionService.startStream(session.id);
  assert.equal(status, 'connected');

  // Chunk 1 -> interim
  container.transcriptionService.forwardAudioChunk(session.id, Buffer.from([1, 2, 3]));
  assert.equal(container.scopeService.getSession(session.id).interimTranscript, 'We need a website');

  // Chunk 2 -> final
  container.transcriptionService.forwardAudioChunk(session.id, Buffer.from([4, 5, 6]));
  const updated = container.scopeService.getSession(session.id);
  assert.equal(updated.transcriptSegments.length, 1);
  assert.equal(updated.transcriptSegments[0].text, 'We need a website with five pages.');
  assert.equal(updated.interimTranscript, null);
  assert(events.includes('transcript.interim'));
  assert(events.includes('transcript.final'));

  await container.transcriptionService.stopStream(session.id);
});

test('Deepgram Provider — builds expected listen URL with required query params and fails safely without key', async () => {
  const env = makeTestEnv({ STT_PROVIDER: 'deepgram', DEEPGRAM_API_KEY: '' });
  const client = new DeepgramStreamingClient(env);

  const url = new URL(client.buildListenUrl());
  assert.equal(url.origin, 'wss://api.deepgram.com');
  assert.equal(url.pathname, '/v1/listen');
  assert.equal(url.searchParams.get('model'), 'nova-3');
  assert.equal(url.searchParams.get('encoding'), 'linear16');
  assert.equal(url.searchParams.get('sample_rate'), '16000');
  assert.equal(url.searchParams.get('channels'), '1');
  assert.equal(url.searchParams.get('interim_results'), 'true');
  assert.equal(url.searchParams.get('endpointing'), '300');
  assert.equal(url.searchParams.get('smart_format'), 'true');

  await assert.rejects(
    () =>
      client.connect({
        onTranscript: () => {},
        onDisconnected: () => {},
        onError: () => {},
      }),
    /DEEPGRAM_API_KEY is not configured/
  );
});

test('Lifecycle — failed connect cleans up stream, repeated start/stop are safe, and late transcripts are ignored', async () => {
  let closeCalls = 0;
  let capturedHandlers: StreamingClientHandlers | null = null;
  let shouldFailConnect = true;

  const container = createApp({
    env: makeTestEnv(),
    fetchFn: emptyHfFetch,
    transcriptionClientFactory: (): StreamingTranscriptionClient => ({
      connect: async (handlers) => {
        capturedHandlers = handlers;
        if (shouldFailConnect) {
          throw new Error('Connect failed with Token dg_test_secret_xyz');
        }
      },
      sendAudio: () => {},
      close: async () => {
        closeCalls += 1;
      },
    }),
  });

  const session = container.scopeService.createSession({
    sourceType: 'live_meet',
    consentConfirmed: true,
  });

  // Start -> error -> cleanup
  await assert.rejects(() => container.transcriptionService.startStream(session.id), (err: unknown) => {
    assert(err instanceof Error);
    assert(!err.message.includes('dg_test_secret_xyz'));
    assert(err.message.includes('[REDACTED]'));
    return true;
  });
  assert.equal(container.transcriptionService.getActiveStreamCount(), 0);
  assert.equal(closeCalls, 1);
  assert.equal(container.scopeService.getSession(session.id).sttStatus, 'error');

  // Start -> connected (repeated startStream returns existing status without opening duplicate stream)
  shouldFailConnect = false;
  assert.equal(await container.transcriptionService.startStream(session.id), 'connected');
  assert.equal(await container.transcriptionService.startStream(session.id), 'connected');
  assert.equal(container.transcriptionService.getActiveStreamCount(), 1);

  // Provider error event redacts secrets
  capturedHandlers!.onError(new Error('Upstream error with Token dg_test_secret_xyz'));
  assert(!container.scopeService.getSession(session.id).lastError?.includes('dg_test_secret_xyz'));

  // Multiple stop calls are safe and emit session.stopped once
  let stopEvents = 0;
  container.transcriptionService.on('sessionEvent', (_sid, ev: { type: string }) => {
    if (ev.type === 'session.stopped') stopEvents += 1;
  });

  await container.transcriptionService.stopStream(session.id);
  await container.transcriptionService.stopStream(session.id);
  assert.equal(stopEvents, 1);
  assert.equal(container.transcriptionService.getActiveStreamCount(), 0);

  // Audio forwarding after stop throws safely
  assert.throws(
    () => container.transcriptionService.forwardAudioChunk(session.id, Buffer.from([1])),
    /stopped session/i
  );

  // Late transcript events after stop are ignored without throwing
  capturedHandlers!.onTranscript({ text: 'Late audio after stop', isFinal: true });
  assert.equal(container.scopeService.getSession(session.id).transcriptSegments.length, 0);
});

test('Lifecycle — reconnectStream preserves monotonic segment sequence and avoids duplicate listeners', async () => {
  const clients: MockStreamingClient[] = [];
  const phrases = [
    'We need a website with five pages.',
    'And we want to launch by 18 January.',
  ];
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: emptyHfFetch,
    transcriptionClientFactory: () => {
      const c = new MockStreamingClient(phrases[clients.length] ?? phrases[1]);
      clients.push(c);
      return c;
    },
  });

  const session = container.scopeService.createSession({
    sourceType: 'live_meet',
    consentConfirmed: true,
  });

  await container.transcriptionService.startStream(session.id);
  container.transcriptionService.forwardAudioChunk(session.id, Buffer.from([1]));
  container.transcriptionService.forwardAudioChunk(session.id, Buffer.from([2]));

  await container.transcriptionService.reconnectStream(session.id);
  assert.equal(clients[0].closed, true);
  assert.equal(clients.length, 2);

  container.transcriptionService.forwardAudioChunk(session.id, Buffer.from([3]));
  container.transcriptionService.forwardAudioChunk(session.id, Buffer.from([4]));

  const segs = container.scopeService.getSession(session.id).transcriptSegments;
  assert.equal(segs.length, 2);
  assert.deepEqual(
    segs.map((s) => s.sequence),
    [0, 1]
  );

  await container.transcriptionService.stopStream(session.id);
});
