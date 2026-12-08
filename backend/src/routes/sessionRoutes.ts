import { NextFunction, Request, Response, Router } from 'express';
import { AppEnv, sanitizeErrorMessage } from '../config/env.js';
import {
  AnalyzeTextRequestSchema,
  ApproveDecisionRequestSchema,
  AskMeetingRequestSchema,
  ConsentUpdateRequestSchema,
  CreateSessionRequestSchema,
  IngestTranscriptRequestSchema,
  RejectDecisionRequestSchema,
  UpdateActionItemRequestSchema,
  UpdateBriefRequestSchema,
} from '../schemas/aiSchemas.js';
import { AiServiceError, HuggingFaceService } from '../services/HuggingFaceService.js';
import { MeetingIntelligenceService } from '../services/MeetingIntelligenceService.js';
import { QuestionGenerationService } from '../services/QuestionGenerationService.js';
import {
  InvalidStateTransitionError,
  ScopeDecisionService,
  SessionNotFoundError,
} from '../services/ScopeDecisionService.js';
import {
  ConsentRequiredError,
  TranscriptionService,
} from '../services/TranscriptionService.js';

export interface RouteDependencies {
  env: AppEnv;
  hfService: HuggingFaceService;
  scopeService: ScopeDecisionService;
  questionService: QuestionGenerationService;
  intelligenceService: MeetingIntelligenceService;
  transcriptionService: TranscriptionService;
}

function paramId(req: Request, name: string): string {
  const val = req.params[name];
  return Array.isArray(val) ? val[0] : val;
}

export function createSessionRouter(deps: RouteDependencies): Router {
  const router = Router();
  const {
    env,
    hfService,
    scopeService,
    questionService,
    intelligenceService,
    transcriptionService,
  } = deps;

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'briefready-backend',
      hfConfigured: hfService.isConfigured(),
      hfModel: hfService.getModelName(),
      sttProvider: env.STT_PROVIDER,
      sttConfigured: env.STT_PROVIDER === 'mock' || Boolean(env.DEEPGRAM_API_KEY),
    });
  });

  router.get('/sessions', (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const sessions = scopeService.listSessions(q);
      res.json({ sessions });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sessions', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = CreateSessionRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Invalid session creation payload.',
          issues: parsed.error.issues,
        });
        return;
      }

      const session = scopeService.createSession(parsed.data);
      res.status(201).json({ session });
    } catch (err) {
      next(err);
    }
  });

  router.get('/sessions/:sessionId', (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = scopeService.getSession(paramId(req, 'sessionId'));
      res.json({ session });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/sessions/:sessionId/consent',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = ConsentUpdateRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Invalid consent payload.',
            issues: parsed.error.issues,
          });
          return;
        }

        const session = scopeService.setConsent(
          paramId(req, 'sessionId'),
          parsed.data.consentConfirmed
        );
        res.json({ session });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/transcription/start',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = paramId(req, 'sessionId');
        const sttStatus = await transcriptionService.startStream(sessionId);
        const session = scopeService.getSession(sessionId);
        res.json({ sttStatus, session });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/transcription/reconnect',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = paramId(req, 'sessionId');
        const sttStatus = await transcriptionService.reconnectStream(sessionId);
        const session = scopeService.getSession(sessionId);
        res.json({ sttStatus, session });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/transcript',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = IngestTranscriptRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Invalid transcript segment payload.',
            issues: parsed.error.issues,
          });
          return;
        }

        const sessionId = paramId(req, 'sessionId');
        const { segment, duplicate } = scopeService.ingestTranscriptSegment(sessionId, {
          segmentId: parsed.data.segmentId,
          sequence: parsed.data.sequence,
          speaker: parsed.data.speaker,
          text: parsed.data.text,
          rawText: parsed.data.text,
          isFinal: parsed.data.isFinal,
          confidence: parsed.data.confidence,
          language: parsed.data.language,
        });

        let aiReport = null;
        if (parsed.data.isFinal && parsed.data.autoAnalyze && !duplicate) {
          aiReport = await questionService.processFinalizedSegments(sessionId);
        }

        const session = scopeService.getSession(sessionId);
        res.status(200).json({
          segment,
          duplicate,
          aiReport,
          session,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/analyze-text',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = AnalyzeTextRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Invalid text analysis payload.',
            issues: parsed.error.issues,
          });
          return;
        }

        const sessionId = paramId(req, 'sessionId');
        const { segment } = scopeService.ingestTranscriptSegment(sessionId, {
          speaker: parsed.data.speaker,
          text: parsed.data.text,
          rawText: parsed.data.text,
          isFinal: true,
        });

        const aiReport = await questionService.processFinalizedSegments(sessionId);
        const session = scopeService.getSession(sessionId);

        res.json({ segment, aiReport, session });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/questions/generate',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = paramId(req, 'sessionId');
        const aiReport = await questionService.processFinalizedSegments(sessionId);
        const session = scopeService.getSession(sessionId);
        res.json({ aiReport, session });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/sessions/:sessionId/decisions',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const view = scopeService.getOpenDecisionsView(paramId(req, 'sessionId'));
        res.json(view);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/decisions/:decisionId/approve',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = ApproveDecisionRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Invalid decision approval payload.',
            issues: parsed.error.issues,
          });
          return;
        }

        const result = scopeService.approveDecision(
          paramId(req, 'sessionId'),
          paramId(req, 'decisionId'),
          parsed.data.resolvedValue
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/decisions/:decisionId/reject',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = RejectDecisionRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Invalid decision rejection payload.',
            issues: parsed.error.issues,
          });
          return;
        }

        const result = scopeService.rejectDecision(
          paramId(req, 'sessionId'),
          paramId(req, 'decisionId'),
          parsed.data.reason
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/sessions/:sessionId/action-items/:actionItemId',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = UpdateActionItemRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Invalid action item update payload.',
            issues: parsed.error.issues,
          });
          return;
        }

        const result = scopeService.updateActionItem(
          paramId(req, 'sessionId'),
          paramId(req, 'actionItemId'),
          parsed.data
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/sessions/:sessionId/intelligence',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const session = scopeService.getSession(paramId(req, 'sessionId'));
        const scorecard = intelligenceService.computeScorecard(session);
        res.json({
          scorecard,
          timeline: session.timeline,
          intelligence: session.intelligence,
          actionItems: session.actionItems,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/ask',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = AskMeetingRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Please provide a question (at least 2 characters).',
            issues: parsed.error.issues,
          });
          return;
        }
        const session = scopeService.getSession(paramId(req, 'sessionId'));
        const result = await intelligenceService.askMeeting(
          session,
          parsed.data.question
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/follow-up',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const session = scopeService.getSession(paramId(req, 'sessionId'));
        const draft = intelligenceService.generateFollowUp(session);
        res.json(draft);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/sessions/:sessionId/export/markdown',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const session = scopeService.getSession(paramId(req, 'sessionId'));
        const markdown = intelligenceService.exportMarkdown(session);
        res.json({ markdown });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/sessions/:sessionId/brief',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = UpdateBriefRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: 'Invalid brief update payload.',
            issues: parsed.error.issues,
          });
          return;
        }

        const session = scopeService.updateBrief(paramId(req, 'sessionId'), parsed.data);
        res.json({ brief: session.brief, session });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sessions/:sessionId/stop',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sessionId = paramId(req, 'sessionId');
        await transcriptionService.stopStream(sessionId);
        const session = scopeService.getSession(sessionId);
        res.json({ session });
      } catch (err) {
        next(err);
      }
    }
  );

  // Centralized error handler — strips secret tokens before returning responses.
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SessionNotFoundError) {
      res.status(404).json({ error: 'SESSION_NOT_FOUND', message: err.message });
      return;
    }
    if (err instanceof ConsentRequiredError) {
      res.status(403).json({ error: 'CONSENT_REQUIRED', message: err.message });
      return;
    }
    if (err instanceof InvalidStateTransitionError) {
      res.status(409).json({ error: 'INVALID_STATE_TRANSITION', message: err.message });
      return;
    }
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({
        error: err.code,
        message: sanitizeErrorMessage(err.message, [env.HF_API_TOKEN, env.DEEPGRAM_API_KEY]),
        retryable: err.retryable,
      });
      return;
    }

    const rawMessage = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: sanitizeErrorMessage(rawMessage, [env.HF_API_TOKEN, env.DEEPGRAM_API_KEY]),
    });
  });

  return router;
}
