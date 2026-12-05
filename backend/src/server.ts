import { createServer } from 'node:http';
import { createApp } from './app.js';
import { attachTranscriptionWebSocketServer } from './ws/transcriptionWs.js';

const container = createApp();
const httpServer = createServer(container.app);

const wss = attachTranscriptionWebSocketServer(httpServer, {
  scopeService: container.scopeService,
  transcriptionService: container.transcriptionService,
});

httpServer.listen(container.env.PORT, () => {
  console.log(
    `[BriefReady Backend] Listening on http://localhost:${container.env.PORT} ` +
      `(HF model: ${container.env.HF_MODEL}, STT provider: ${container.env.STT_PROVIDER})`
  );
});

const shutdown = async () => {
  wss.close();
  httpServer.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
