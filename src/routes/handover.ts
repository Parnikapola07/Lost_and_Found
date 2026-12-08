/**
 * Handover API routes.
 * - Shares the one-time pickup code with both the verified claimant and the finder (plus Security Desk).
 * - Requires the finder (or Security Desk admin) to enter and verify the claimant's matching code
 *   to mark the item returned and close the case.
 */

import { Router } from 'express';
import { toPublicHandover } from '../agents/handoverAgent.js';
import { CONFIG } from '../config/index.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validation.js';
import { confirmHandoverSchema, createHandoverSchema } from '../models/schemas.js';
import type { Orchestrator } from '../orchestrator/orchestrator.js';
import { verifyPickupCode } from '../utils/crypto.js';

export function createHandoverRouter(orchestrator: Orchestrator) {
  const router = Router();

  router.get('/pickup-points', (_req, res) => {
    res.json({ pickupPoints: CONFIG.handover.pickupPoints });
  });

  router.get('/:matchId', async (req, res, next) => {
    try {
      const user = req.user!;
      const matchId = String(req.params.matchId);
      const match = await orchestrator.repo.getMatch(matchId);
      if (!match) throw new AppError(404, 'Match not found.');

      if (
        match.claimantUid !== user.uid &&
        match.finderUid !== user.uid &&
        user.role !== 'admin'
      ) {
        throw new AppError(403, 'Not authorized to view this handover.');
      }

      if (!['verified', 'handed_over'].includes(match.status)) {
        throw new AppError(400, 'Ownership verification must pass before handover.');
      }

      const handover = await orchestrator.initiateHandover(match.id);
      // Display one-time pickup code to both claimant (lost owner) and finder (plus admin)
      res.json({ handover: toPublicHandover(handover, true) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', validateBody(createHandoverSchema), async (req, res, next) => {
    try {
      const user = req.user!;
      const body = req.body as ReturnType<typeof createHandoverSchema.parse>;
      const match = await orchestrator.repo.getMatch(body.matchId);
      if (!match) throw new AppError(404, 'Match not found.');

      if (
        match.claimantUid !== user.uid &&
        match.finderUid !== user.uid &&
        user.role !== 'admin'
      ) {
        throw new AppError(403, 'Only the verified claimant, finder, or admin can view/schedule handover.');
      }
      if (match.status !== 'verified' && match.status !== 'handed_over') {
        throw new AppError(400, 'Match must be verified before scheduling handover.');
      }

      const handover = await orchestrator.initiateHandover(match.id, body.pickupPointId);
      res.status(201).json({ handover: toPublicHandover(handover, true) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/confirm/:handoverId',
    validateBody(confirmHandoverSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const handoverId = String(req.params.handoverId);
        const existing = await orchestrator.repo.getHandoverById(handoverId);
        if (!existing) throw new AppError(404, 'Handover record not found.');

        const match = await orchestrator.repo.getMatch(existing.matchId);
        if (!match) throw new AppError(404, 'Match not found.');

        // Prioritize admin or finder role (including single-account demo flows where finderUid === claimantUid)
        let actorRole: 'claimant' | 'finder' | 'admin' | null = null;
        if (user.role === 'admin') actorRole = 'admin';
        else if (match.finderUid === user.uid) actorRole = 'finder';
        else if (match.claimantUid === user.uid) actorRole = 'claimant';

        if (!actorRole) {
          throw new AppError(403, 'Not authorized to confirm this handover.');
        }

        const body = req.body as ReturnType<typeof confirmHandoverSchema.parse>;

        // Validate code format/match first so invalid codes return 400
        const codeCheck = verifyPickupCode(
          body.pickupCode,
          existing.pickupCodeHash,
          existing.windowEnd,
        );
        if (!codeCheck.valid) {
          throw new AppError(400, codeCheck.reason ?? 'Invalid pickup code.');
        }

        // Only the finder (or Security Desk admin) can confirm return and close the case
        if (actorRole === 'claimant') {
          throw new AppError(
            403,
            'Only the finder (or Campus Security Desk) can verify the claimant code and close the case.',
          );
        }

        try {
          const result = await orchestrator.confirmHandover(
            handoverId,
            body.pickupCode,
            actorRole,
          );
          res.json({
            handover: toPublicHandover(result.handover, true),
            closed: result.closed,
          });
        } catch (err) {
          throw new AppError(400, err instanceof Error ? err.message : 'Invalid pickup code.');
        }
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
