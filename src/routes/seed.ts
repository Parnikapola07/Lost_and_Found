/**
 * Seed Demo Data & Demo Mode control routes.
 */

import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validation.js';
import type { Orchestrator } from '../orchestrator/orchestrator.js';
import { loadDemoSeedData } from '../seed/demoData.js';

const toggleSchema = z.object({
  demoMode: z.boolean(),
});

export function createSeedRouter(
  orchestrator: Orchestrator,
  demoState: { isDemoMode: () => boolean; setDemoMode: (val: boolean) => void },
) {
  const router = Router();

  const buildModePayload = () => {
    const quota = orchestrator.gemini.getQuotaStatus?.();
    return {
      demoMode: demoState.isDemoMode(),
      geminiQuotaExceeded: Boolean(quota?.quotaExceeded),
      geminiQuotaMessage: quota?.message ?? null,
    };
  };

  router.get('/mode', (_req, res) => {
    res.json(buildModePayload());
  });

  router.post('/mode', validateBody(toggleSchema), (req, res) => {
    const body = req.body as z.infer<typeof toggleSchema>;
    demoState.setDemoMode(body.demoMode);
    res.json(buildModePayload());
  });

  router.post('/seed', async (req, res, next) => {
    try {
      const user = req.user!;
      const clearFirst = req.query.reset === 'true';
      if (clearFirst) {
        await orchestrator.repo.clearAll();
      }
      const summary = await loadDemoSeedData(orchestrator, user.uid);
      res.status(201).json({
        message: 'Campus demo dataset loaded and processed by multi-agent workflow.',
        ...summary,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
