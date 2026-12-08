/**
 * Lost Reports API routes.
 */

import { Router } from 'express';
import { validateBody } from '../middleware/validation.js';
import { createLostReportSchema } from '../models/schemas.js';
import { toPublicLostReport, type Orchestrator } from '../orchestrator/orchestrator.js';

export function createReportsRouter(
  orchestrator: Orchestrator,
  strictLimiter: ReturnType<typeof import('express-rate-limit').default>,
) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const reports = await orchestrator.repo.listLostReports(
        user.role === 'admin' ? { limit: 100 } : { ownerUid: user.uid, limit: 100 },
      );
      res.json({ reports: reports.map(toPublicLostReport) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    strictLimiter,
    validateBody(createLostReportSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const body = req.body as ReturnType<typeof createLostReportSchema.parse>;

        const { report, matches } = await orchestrator.submitLostReport({
          ownerUid: user.uid,
          ownerDisplayName: user.displayName,
          title: body.title,
          description: body.description,
          category: body.category,
          lostAt: body.lostAt,
          location: body.location,
          imageThumb: body.imageThumb,
        });

        res.status(201).json({
          report: toPublicLostReport(report),
          matches,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
