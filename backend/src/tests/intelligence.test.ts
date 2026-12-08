import assert from 'node:assert/strict';
import { createServer, Server as HttpServer } from 'node:http';
import test from 'node:test';
import { createApp } from '../app.js';
import { AppEnv, loadEnv } from '../config/env.js';
import { FetchLike } from '../services/HuggingFaceService.js';
import { DeepgramStreamingClient } from '../services/TranscriptionService.js';

function makeTestEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    ...loadEnv({
      PORT: '4000',
      HF_API_TOKEN: 'hf_test_secret_intel',
      DEEPGRAM_API_KEY: 'dg_test_secret_intel',
      STT_PROVIDER: 'mock',
    }),
    ...overrides,
  };
}

test('Transcription Accuracy — Deepgram URL supports multilingual detection, diarization, punctuation, and keyterms', () => {
  const client = new DeepgramStreamingClient(makeTestEnv());
  const url = new URL(
    client.buildListenUrl({
      language: 'multi',
      vocabularyHints: ['BriefReady', 'Deepgram'],
    })
  );

  assert.equal(url.searchParams.get('language'), 'multi');
  assert.equal(url.searchParams.get('punctuate'), 'true');
  assert.equal(url.searchParams.get('diarize'), 'true');
  assert.equal(url.searchParams.get('utterance_end_ms'), '1000');
  assert.equal(url.searchParams.get('vad_events'), 'true');
  assert.deepEqual(url.searchParams.getAll('keyterm'), ['BriefReady', 'Deepgram']);
});

test('Transcription Accuracy — deduplicates consecutive identical finalized segments and preserves rawText & confidence', () => {
  const container = createApp({ env: makeTestEnv() });
  const session = container.scopeService.createSession({ sourceType: 'live_meet' });

  const first = container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'We need a five page website.',
    isFinal: true,
    confidence: 0.94,
    speaker: 'Speaker 1',
  });
  assert.equal(first.duplicate, false);
  assert.equal(first.segment?.rawText, 'We need a five page website.');
  assert.equal(first.segment?.confidence, 0.94);

  // Duplicate consecutive finalized text (e.g. reconnect boundary overlap) is suppressed
  const second = container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'we need a five page website',
    isFinal: true,
    confidence: 0.91,
  });
  assert.equal(second.duplicate, true);
  assert.equal(container.scopeService.getSession(session.id).transcriptSegments.length, 1);
});

test('AI Brief Accuracy — controlled retry recovers from invalid JSON and defaults missing owner/deadline safely', async () => {
  let attempts = 0;
  const container = createApp({
    env: makeTestEnv(),
    fetchFn: (async (_url, init) => {
      attempts += 1;
      const parsedBody =
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as { messages: Array<{ content: string }> })
          : { messages: [{ content: '{}' }, { content: '{}' }] };

      if (attempts === 1) {
        // First response is invalid JSON
        return new Response(
          JSON.stringify({ choices: [{ message: { content: 'not valid json {' } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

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
                      question: 'Who will provide the copy and images?',
                      relatedField: 'content_owner',
                      priority: 'high',
                      evidence: {
                        quote: 'Send over the sitemap draft after this call.',
                        transcriptSegmentId: segId,
                      },
                      proposedDecision: null,
                      status: 'unresolved',
                    },
                  ],
                  executiveSummary: 'Client requested a sitemap draft following the discovery call.',
                  topics: ['Sitemap'],
                  discussionPoints: [
                    {
                      topic: 'Sitemap',
                      summary: 'Team will share a sitemap draft.',
                      evidence: {
                        quote: 'Send over the sitemap draft after this call.',
                        transcriptSegmentId: segId,
                      },
                    },
                  ],
                  actionItems: [
                    {
                      description: 'Send over the sitemap draft',
                      owner: null,
                      deadline: 'Next Friday', // Not in transcript -> must fall back to No deadline mentioned
                      priority: 'high',
                      evidence: {
                        quote: 'Send over the sitemap draft after this call.',
                        transcriptSegmentId: segId,
                      },
                    },
                    {
                      description: 'Fabricated task',
                      owner: 'Alice',
                      deadline: '10 March',
                      priority: 'low',
                      evidence: {
                        quote: 'This quote does not exist in transcript.',
                        transcriptSegmentId: segId,
                      },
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

  const session = container.scopeService.createSession({ sourceType: 'pasted_request' });
  container.scopeService.ingestTranscriptSegment(session.id, {
    text: 'Send over the sitemap draft after this call.',
    isFinal: true,
  });

  const report = await container.questionService.processFinalizedSegments(session.id);

  assert.equal(attempts, 2);
  assert.equal(report.addedActionItems.length, 1);
  assert.equal(report.addedActionItems[0].owner, 'Unassigned');
  assert.equal(report.addedActionItems[0].deadline, 'No deadline mentioned');
  assert.equal(report.addedActionItems[0].evidenceStatus, 'verified');

  const updated = container.scopeService.getSession(session.id);
  assert.equal(
    updated.intelligence.executiveSummary,
    'Client requested a sitemap draft following the discovery call.'
  );
  assert.equal(updated.intelligence.discussionPoints.length, 1);
  assert(updated.timeline.length >= 3);
});

test('Intelligence API — Scorecard, Ask Your Meeting, Follow-up, Export & Meeting Memory work end-to-end', async () => {
  const container = createApp({
    env: makeTestEnv({ HF_API_TOKEN: '' }), // Test grounded deterministic fallback & API routes
  });

  const httpServer: HttpServer = createServer(container.app);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
  const addr = httpServer.address();
  assert(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;

  try {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceType: 'pasted_request',
        projectName: 'Northstar Wellness Studio',
      }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    // Ingest finalized transcript without needing live HF call
    await fetch(`${baseUrl}/sessions/${session.id}/transcript`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        speaker: 'Client',
        text: 'We need a booking page and deployment handled by Jayesh.',
        isFinal: true,
        autoAnalyze: false,
      }),
    });

    // Ask Your Meeting — grounded answer
    const askHit = await fetch(`${baseUrl}/sessions/${session.id}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Who is responsible for deployment?' }),
    });
    assert.equal(askHit.status, 200);
    const askHitBody = (await askHit.json()) as {
      grounded: boolean;
      answer: string;
      evidence: Array<{ quote: string }>;
    };
    assert.equal(askHitBody.grounded, true);
    assert(askHitBody.evidence.length > 0);

    // Ask Your Meeting — unanswerable question
    const askMiss = await fetch(`${baseUrl}/sessions/${session.id}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'What database password was chosen?' }),
    });
    const askMissBody = (await askMiss.json()) as { grounded: boolean; answer: string };
    assert.equal(askMissBody.grounded, false);
    assert.match(askMissBody.answer, /does not contain/i);

    // Scorecard & Timeline
    const intelRes = await fetch(`${baseUrl}/sessions/${session.id}/intelligence`);
    assert.equal(intelRes.status, 200);
    const intelBody = (await intelRes.json()) as {
      scorecard: { speakerDistribution: Array<{ speaker: string; sharePct: number }>; formulas: Record<string, string> };
      timeline: unknown[];
    };
    assert.equal(intelBody.scorecard.speakerDistribution[0].sharePct, 100);
    assert(intelBody.scorecard.formulas.actionItemCompletionPct);

    // Follow-up & Markdown export
    const followRes = await fetch(`${baseUrl}/sessions/${session.id}/follow-up`, {
      method: 'POST',
    });
    assert.equal(followRes.status, 200);
    const followBody = (await followRes.json()) as { followUpEmail: string; meetingRecap: string };
    assert(followBody.followUpEmail.includes('Northstar Wellness Studio'));

    const exportRes = await fetch(`${baseUrl}/sessions/${session.id}/export/markdown`);
    assert.equal(exportRes.status, 200);
    const exportBody = (await exportRes.json()) as { markdown: string };
    assert(exportBody.markdown.includes('# Northstar Wellness Studio'));

    // Meeting Memory search
    const searchRes = await fetch(`${baseUrl}/sessions?q=Northstar`);
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as { sessions: Array<{ id: string }> };
    assert.equal(searchBody.sessions.length, 1);
    assert.equal(searchBody.sessions[0].id, session.id);
  } finally {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  }
});
