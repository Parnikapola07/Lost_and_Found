/**
 * Health check and API discovery routes.
 */

import { Router } from 'express';

export function createHealthRouter(isDemoMode: () => boolean) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'lost-and-found-detective',
      demoMode: isDemoMode(),
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
