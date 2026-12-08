/**
 * Matches API routes.
 * Enriches matches with public-only report and found item summaries.
 */

import { Router } from 'express';
import type { EnrichedMatch } from '../models/types.js';
import {
  toPublicFoundItem,
  toPublicLostReport,
  type Orchestrator,
} from '../orchestrator/orchestrator.js';

export function createMatchesRouter(orchestrator: Orchestrator) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const matches = await orchestrator.repo.listMatchesForUser(
        user.uid,
        user.role === 'admin',
      );

      const enriched: EnrichedMatch[] = await Promise.all(
        matches.map(async (match) => {
          const [lost, found] = await Promise.all([
            orchestrator.repo.getLostReport(match.lostId),
            orchestrator.repo.getFoundItem(match.foundId),
          ]);
          return {
            ...match,
            lostReport: lost ? toPublicLostReport(lost) : undefined,
            foundItem: found ? toPublicFoundItem(found) : undefined,
          };
        }),
      );

      res.json({ matches: enriched });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
