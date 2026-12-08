/**
 * Auth & Demo Session routes.
 */

import { Router } from 'express';
import { z } from 'zod';
import { signDemoToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validation.js';
import type { DataRepository } from '../services/repository.js';

const demoSessionSchema = z.object({
  role: z.enum(['student', 'admin']).default('student'),
  displayName: z.string().min(1).max(60).optional(),
});

export function createAuthRouter(repo: DataRepository, isDemoMode: () => boolean) {
  const router = Router();

  router.post('/demo-session', validateBody(demoSessionSchema), async (req, res) => {
    const body = req.body as z.infer<typeof demoSessionSchema>;
    const role = body.role;
    const uid = role === 'admin' ? 'demo_security_admin' : 'demo_student';
    const displayName =
      body.displayName ??
      (role === 'admin' ? 'Campus Security Desk (Demo)' : 'Aarav Sharma (Demo)');
    const email = role === 'admin' ? 'security@niat.edu.in' : 'demo.student@niat.edu.in';

    await repo.upsertUser({
      uid,
      displayName,
      email,
      role,
      createdAt: new Date().toISOString(),
    });

    const token = signDemoToken({ uid, email, displayName, role });
    res.json({
      token,
      user: { uid, email, displayName, role, isDemo: true },
      serverDemoMode: isDemoMode(),
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  return router;
}
