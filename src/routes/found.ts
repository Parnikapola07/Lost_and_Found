/**
 * Found Items API routes.
 * Strictly strips hiddenAttributes and embeddings from all non-admin responses.
 */

import { Router } from 'express';
import { validateBody } from '../middleware/validation.js';
import { createFoundItemSchema } from '../models/schemas.js';
import { toPublicFoundItem, type Orchestrator } from '../orchestrator/orchestrator.js';

export function createFoundRouter(
  orchestrator: Orchestrator,
  strictLimiter: ReturnType<typeof import('express-rate-limit').default>,
) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const mineOnly = req.query.mine === 'true';
      const items = await orchestrator.repo.listFoundItems(
        mineOnly && user.role !== 'admin' ? { finderUid: user.uid, limit: 100 } : { limit: 100 },
      );
      res.json({ items: items.map(toPublicFoundItem) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    strictLimiter,
    validateBody(createFoundItemSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const body = req.body as ReturnType<typeof createFoundItemSchema.parse>;

        const { item, matches } = await orchestrator.submitFoundItem({
          finderUid: user.uid,
          finderDisplayName: user.displayName,
          title: body.title,
          description: body.description,
          category: body.category,
          foundAt: body.foundAt,
          location: body.location,
          imageThumb: body.imageThumb,
          currentHolding: body.currentHolding,
        });

        res.status(201).json({
          item: toPublicFoundItem(item),
          matches,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
