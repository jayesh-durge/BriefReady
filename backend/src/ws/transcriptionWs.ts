import { Server as HttpServer } from 'node:http';
import WebSocket, { WebSocketServer } from 'ws';
import { ScopeDecisionService } from '../services/ScopeDecisionService.js';
import { TranscriptionService } from '../services/TranscriptionService.js';

export function attachTranscriptionWebSocketServer(
  httpServer: HttpServer,
  deps: {
    scopeService: ScopeDecisionService;
    transcriptionService: TranscriptionService;
  }
): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/transcription' });
  const subscribers = new Map<string, Set<WebSocket>>();

  const broadcast = (sessionId: string, payload: unknown) => {
    const clients = subscribers.get(sessionId);
    if (!clients) return;
    const serialized = JSON.stringify(payload);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  const onSessionEvent = (sessionId: string, event: unknown) => {
    broadcast(sessionId, event);
  };

  deps.transcriptionService.on('sessionEvent', onSessionEvent);

  wss.on('close', () => {
    deps.transcriptionService.off('sessionEvent', onSessionEvent);
    subscribers.clear();
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const sessionId = url.searchParams.get('sessionId')?.trim() ?? '';

    if (!sessionId) {
      ws.send(JSON.stringify({ type: 'error', message: 'Missing sessionId query parameter.' }));
      ws.close(1008, 'Missing sessionId');
      return;
    }

    try {
      const session = deps.scopeService.getSession(sessionId);
      if (session.status === 'stopped') {
        ws.send(JSON.stringify({ type: 'error', message: 'Session is already stopped.' }));
        ws.close(1008, 'Session stopped');
        return;
      }
      if (!session.consentConfirmed) {
        ws.send(
          JSON.stringify({
            type: 'error',
            code: 'CONSENT_REQUIRED',
            message: 'Participant consent must be confirmed before streaming audio.',
          })
        );
        ws.close(1008, 'Consent required');
        return;
      }
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: `Session "${sessionId}" not found.` }));
      ws.close(1008, 'Session not found');
      return;
    }

    let sessionClients = subscribers.get(sessionId);
    if (!sessionClients) {
      sessionClients = new Set();
      subscribers.set(sessionId, sessionClients);
    }
    sessionClients.add(ws);

    ws.send(JSON.stringify({ type: 'ws.ready', sessionId }));

    ws.on('message', async (data, isBinary) => {
      if (isBinary) {
        try {
          const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
          deps.transcriptionService.forwardAudioChunk(sessionId, buffer);
        } catch (err) {
          ws.send(
            JSON.stringify({
              type: 'error',
              message: err instanceof Error ? err.message : 'Failed to forward audio chunk.',
            })
          );
        }
        return;
      }

      try {
        const msg = JSON.parse(data.toString('utf8')) as { type?: string };
        if (msg.type === 'start') {
          const status = await deps.transcriptionService.startStream(sessionId);
          ws.send(JSON.stringify({ type: 'stt.started', status }));
        } else if (msg.type === 'stop') {
          await deps.transcriptionService.stopStream(sessionId);
        }
      } catch (err) {
        ws.send(
          JSON.stringify({
            type: 'error',
            message: err instanceof Error ? err.message : 'Invalid WebSocket control message.',
          })
        );
      }
    });

    ws.on('close', () => {
      const clients = subscribers.get(sessionId);
      if (clients) {
        clients.delete(ws);
        if (clients.size === 0) {
          subscribers.delete(sessionId);
        }
      }
    });
  });

  return wss;
}
