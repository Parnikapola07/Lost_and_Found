/**
 * Express Application factory.
 * Decoupled from port binding so supertest integration tests can test the full
 * middleware, validation, auth, rate-limiting, and multi-agent pipeline cleanly.
 */

import express from 'express';
import {
  createAuthMiddleware,
  createFirebaseTokenVerifier,
  type TokenVerifier,
} from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createCorsMiddleware, createSecurityHeaders } from './middleware/security.js';
import { Orchestrator } from './orchestrator/orchestrator.js';
import { createActivityRouter } from './routes/activity.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createFoundRouter } from './routes/found.js';
import { createHandoverRouter } from './routes/handover.js';
import { createHealthRouter } from './routes/health.js';
import { createMatchesRouter } from './routes/matches.js';
import { createReportsRouter } from './routes/reports.js';
import { createSeedRouter } from './routes/seed.js';
import { createVerificationRouter } from './routes/verification.js';
import { GeminiClient, type GeminiClientInterface } from './services/geminiClient.js';
import { InMemoryRepository, type DataRepository } from './services/repository.js';

export interface AppDependencies {
  repo?: DataRepository;
  gemini?: GeminiClientInterface;
  tokenVerifier?: TokenVerifier;
  initialDemoMode?: boolean;
  rateLimits?: {
    generalMax?: number;
    strictMax?: number;
    windowMs?: number;
  };
}

export function createApiApp(deps: AppDependencies = {}) {
  let demoModeFlag =
    deps.initialDemoMode ?? process.env.DEMO_MODE?.toLowerCase() === 'true';

  const repo = deps.repo ?? new InMemoryRepository();
  const gemini =
    deps.gemini ??
    new GeminiClient({
      isDemoMode: () => demoModeFlag,
    });
  const orchestrator = new Orchestrator(repo, gemini);
  const tokenVerifier = deps.tokenVerifier ?? createFirebaseTokenVerifier();
  const requireAuth = createAuthMiddleware(tokenVerifier);
  const { generalLimiter, strictAiLimiter } = createRateLimiters(deps.rateLimits);

  const app = express();
  app.set('trust proxy', 1);

  app.use(createSecurityHeaders());
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: '512kb' }));

  // Public health endpoint (never rate-limited aggressively)
  app.use(
    '/',
    createHealthRouter(
      () => demoModeFlag,
      () =>
        gemini.getQuotaStatus?.() ?? {
          quotaExceeded: false,
          cooldownUntil: null,
          message: null,
        },
    ),
  );

  // Rate-limit API routes
  app.use('/api', generalLimiter);

  // Public demo session issuer for incognito evaluation
  app.use(
    '/api/auth',
    createAuthRouter(repo, () => demoModeFlag),
  );

  // Protected API routes (Firebase ID token or HMAC Demo Token required)
  app.use('/api/reports', requireAuth, createReportsRouter(orchestrator, strictAiLimiter));
  app.use('/api/found', requireAuth, createFoundRouter(orchestrator, strictAiLimiter));
  app.use('/api/matches', requireAuth, createMatchesRouter(orchestrator));
  app.use(
    '/api/verification',
    requireAuth,
    createVerificationRouter(orchestrator, strictAiLimiter),
  );
  app.use('/api/handover', requireAuth, createHandoverRouter(orchestrator));
  app.use('/api/admin', requireAuth, createAdminRouter(orchestrator));
  app.use('/api/activity', requireAuth, createActivityRouter(orchestrator));
  app.use(
    '/api/demo',
    requireAuth,
    createSeedRouter(orchestrator, {
      isDemoMode: () => demoModeFlag,
      setDemoMode: (val: boolean) => {
        demoModeFlag = val;
      },
    }),
  );

  app.use(errorHandler);

  return { app, orchestrator, repo, gemini };
}
