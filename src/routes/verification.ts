/**
 * Ownership Verification API routes.
 * Never leaks expectedAnswers or hiddenAttributes to claimants.
 */

import { Router } from 'express';
import { toPublicHandover } from '../agents/handoverAgent.js';
import { toPublicVerificationSession } from '../agents/verificationAgent.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validation.js';
import { submitVerificationAnswersSchema } from '../models/schemas.js';
import type { Orchestrator } from '../orchestrator/orchestrator.js';

export function createVerificationRouter(
  orchestrator: Orchestrator,
  strictLimiter: ReturnType<typeof import('express-rate-limit').default>,
) {
  const router = Router();

  router.get('/:matchId', async (req, res, next) => {
    try {
      const user = req.user!;
      const matchId = String(req.params.matchId);
      const match = await orchestrator.repo.getMatch(matchId);
      if (!match) throw new AppError(404, 'Match not found.');

      if (match.claimantUid !== user.uid && user.role !== 'admin') {
        throw new AppError(403, 'Only the claimant or security admin can access verification.');
      }

      const session = await orchestrator.startVerification(match.id);
      res.json({ session: toPublicVerificationSession(session) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:matchId/submit',
    strictLimiter,
    validateBody(submitVerificationAnswersSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const matchId = String(req.params.matchId);
        const match = await orchestrator.repo.getMatch(matchId);
        if (!match) throw new AppError(404, 'Match not found.');

        if (match.claimantUid !== user.uid && user.role !== 'admin') {
          throw new AppError(403, 'Only the claimant may submit verification answers.');
        }

        const body = req.body as ReturnType<typeof submitVerificationAnswersSchema.parse>;
        const { session, handover } = await orchestrator.submitVerificationAnswers(
          match.id,
          body.answers,
        );

        res.json({
          session: toPublicVerificationSession(session),
          handover: handover ? toPublicHandover(handover, true) : null,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
