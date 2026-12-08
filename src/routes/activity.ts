/**
 * Notifications and live Agent Activity Log routes.
 */

import { Router } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import type { Orchestrator } from '../orchestrator/orchestrator.js';

export function createActivityRouter(orchestrator: Orchestrator) {
  const router = Router();

  router.get('/logs', async (_req, res, next) => {
    try {
      const logs = await orchestrator.repo.listAgentLogs(60);
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications', async (req, res, next) => {
    try {
      const user = req.user!;
      const notifications = await orchestrator.repo.listNotifications(user.uid, 50);
      const unreadCount = notifications.filter((n) => !n.read).length;
      res.json({ notifications, unreadCount });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/:id/read', async (req, res, next) => {
    try {
      const user = req.user!;
      const updated = await orchestrator.repo.markNotificationRead(
        String(req.params.id),
        user.uid,
      );
      if (!updated) throw new AppError(404, 'Notification not found.');
      res.json({ notification: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
