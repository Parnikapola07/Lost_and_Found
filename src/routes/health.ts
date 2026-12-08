/**
 * Health check and API discovery routes.
 */

import { Router } from 'express';
import type { GeminiQuotaStatus } from '../services/geminiClient.js';

export function createHealthRouter(
  isDemoMode: () => boolean,
  getQuotaStatus?: () => GeminiQuotaStatus,
) {
  const router = Router();

  router.get('/health', (_req, res) => {
    const quota = getQuotaStatus?.();
    res.json({
      status: 'ok',
      service: 'lost-and-found-detective',
      demoMode: isDemoMode(),
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      geminiQuotaExceeded: Boolean(quota?.quotaExceeded),
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
