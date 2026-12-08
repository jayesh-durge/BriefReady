import cors from 'cors';
import express, { Express } from 'express';
import { AppEnv, loadEnv } from './config/env.js';
import { createSessionRouter } from './routes/sessionRoutes.js';
import { DuplicateSuppressionService } from './services/DuplicateSuppressionService.js';
import { FetchLike, HuggingFaceService } from './services/HuggingFaceService.js';
import { MeetingIntelligenceService } from './services/MeetingIntelligenceService.js';
import { QuestionGenerationService } from './services/QuestionGenerationService.js';
import { ScopeDecisionService } from './services/ScopeDecisionService.js';
import { SourceEvidenceService } from './services/SourceEvidenceService.js';
import {
  TranscriptionClientFactory,
  TranscriptionService,
} from './services/TranscriptionService.js';

export interface CreateAppOptions {
  env?: AppEnv;
  fetchFn?: FetchLike;
  transcriptionClientFactory?: TranscriptionClientFactory;
}

export interface AppContainer {
  app: Express;
  env: AppEnv;
  hfService: HuggingFaceService;
  scopeService: ScopeDecisionService;
  evidenceService: SourceEvidenceService;
  duplicateService: DuplicateSuppressionService;
  questionService: QuestionGenerationService;
  intelligenceService: MeetingIntelligenceService;
  transcriptionService: TranscriptionService;
}

export function createApp(options: CreateAppOptions = {}): AppContainer {
  const env = options.env ?? loadEnv();

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const hfService = new HuggingFaceService(env, options.fetchFn);
  const scopeService = new ScopeDecisionService();
  const evidenceService = new SourceEvidenceService();
  const duplicateService = new DuplicateSuppressionService();
  const questionService = new QuestionGenerationService({
    hfService,
    evidenceService,
    duplicateService,
    scopeService,
  });
  const intelligenceService = new MeetingIntelligenceService({
    hfService,
    evidenceService,
  });
  const transcriptionService = new TranscriptionService({
    env,
    scopeService,
    questionService,
    clientFactory: options.transcriptionClientFactory,
  });

  const app = express();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          allowedOrigins.includes('*') ||
          allowedOrigins.includes(origin) ||
          origin.startsWith('chrome-extension://')
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/api',
    createSessionRouter({
      env,
      hfService,
      scopeService,
      questionService,
      intelligenceService,
      transcriptionService,
    })
  );

  return {
    app,
    env,
    hfService,
    scopeService,
    evidenceService,
    duplicateService,
    questionService,
    intelligenceService,
    transcriptionService,
  };
}
