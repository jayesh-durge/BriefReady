import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { sessionsRouter } from './routes/sessions.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT ?? 4000);
const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';

app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'briefready-backend',
    hfConfigured: Boolean(
      process.env.HF_API_TOKEN && process.env.HF_API_TOKEN !== 'your_huggingface_token_here'
    ),
  });
});

app.use('/api/sessions', sessionsRouter);

app.listen(port, () => {
  console.log(`BriefReady backend listening on http://localhost:${port}`);
});
