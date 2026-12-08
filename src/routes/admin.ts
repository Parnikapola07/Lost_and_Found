/**
 * Admin / Security Desk API routes (protected by requireAdmin).
 */

import { Router } from 'express';
import { toPublicHandover } from '../agents/handoverAgent.js';
import { AppError } from '../middleware/errorHandler.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateBody } from '../middleware/validation.js';
import { adminResolveSchema } from '../models/schemas.js';
import {
  toPublicFoundItem,
  toPublicLostReport,
  type Orchestrator,
} from '../orchestrator/orchestrator.js';

export function createAdminRouter(orchestrator: Orchestrator) {
  const router = Router();
  router.use(requireAdmin);

  router.get('/overview', async (_req, res, next) => {
    try {
      const [lostReports, foundItems, matches] = await Promise.all([
        orchestrator.repo.listLostReports({ limit: 100 }),
        orchestrator.repo.listFoundItems({ limit: 100 }),
        orchestrator.repo.listAllMatches(),
      ]);

      const handovers = await Promise.all(
        matches.map((m) => orchestrator.repo.getHandoverByMatchId(m.id)),
      );

      res.json({
        lostReports: lostReports.map(toPublicLostReport),
        foundItems: foundItems.map(toPublicFoundItem),
        matches,
        handovers: handovers
          .filter((h): h is NonNullable<typeof h> => Boolean(h))
          .map((h) => toPublicHandover(h, true)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/resolve', validateBody(adminResolveSchema), async (req, res, next) => {
    try {
      const body = req.body as ReturnType<typeof adminResolveSchema.parse>;
      const match = await orchestrator.repo.getMatch(body.matchId);
      if (!match) throw new AppError(404, 'Match not found.');

      if (body.decision === 'approve') {
        await orchestrator.repo.updateMatch(match.id, { status: 'verified' });
        const handover = await orchestrator.initiateHandover(match.id);
        await orchestrator.repo.appendAgentLog({
          id: `log_admin_${Date.now()}`,
          timestamp: new Date().toISOString(),
          agent: 'Orchestrator',
          action: 'admin_override_approve',
          summary: `Security Desk approved disputed match ${match.id} and scheduled pickup.`,
          status: 'success',
          relatedIds: [match.id, handover.id],
          durationMs: 12,
        });
        res.json({ status: 'approved', handover: toPublicHandover(handover, true) });
        return;
      }

      if (body.decision === 'reject') {
        await orchestrator.repo.updateMatch(match.id, { status: 'rejected' });
        await orchestrator.repo.updateLostReportStatus(match.lostId, 'open');
        await orchestrator.repo.updateFoundItemStatus(match.foundId, 'open');
        res.json({ status: 'rejected' });
        return;
      }

      await orchestrator.repo.updateMatch(match.id, { status: 'handed_over' });
      await orchestrator.repo.updateLostReportStatus(match.lostId, 'closed');
      await orchestrator.repo.updateFoundItemStatus(match.foundId, 'closed');
      res.json({ status: 'closed' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
