/**
 * Authentication & RBAC middleware.
 * - Verifies Firebase ID tokens server-side using firebase-admin/auth (requires no IAM).
 * - Also supports HMAC-signed ephemeral Demo Session tokens issued by /api/auth/demo-session
 *   so evaluators can test the live link in incognito without Google Sign-In.
 * - Rejects missing or invalid tokens with 401 Unauthorized.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { UserRole } from '../models/types.js';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  isDemo: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export type TokenVerifier = (token: string) => Promise<AuthenticatedUser>;

const EPHEMERAL_DEMO_SECRET =
  process.env.DEMO_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

function getConfiguredAdmins(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || 'parnikapola@gmail.com';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

function getFirebaseProjectId(): string | undefined {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
        projectId?: string;
      };
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        return parsed.projectId;
      }
    }
  } catch {
    // Ignore read errors
  }
  return process.env.FIREBASE_PROJECT_ID;
}

/**
 * Mints a short-lived HMAC-signed token for incognito Demo Mode.
 */
export function signDemoToken(payload: {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
}): string {
  const data = {
    ...payload,
    isDemo: true,
    exp: Date.now() + 12 * 3_600_000,
  };
  const encoded = Buffer.from(JSON.stringify(data), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', EPHEMERAL_DEMO_SECRET)
    .update(encoded)
    .digest('base64url');
  return `demo.${encoded}.${sig}`;
}

export function verifyDemoToken(token: string): AuthenticatedUser | null {
  if (!token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', EPHEMERAL_DEMO_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      uid: string;
      email: string;
      displayName: string;
      role: UserRole;
      exp: number;
    };
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    return {
      uid: decoded.uid,
      email: decoded.email,
      displayName: decoded.displayName,
      role: decoded.role,
      isDemo: true,
    };
  } catch {
    return null;
  }
}

export function createFirebaseTokenVerifier(): TokenVerifier {
  const projectId = getFirebaseProjectId();
  const app = getApps().length ? getApp() : initializeApp(projectId ? { projectId } : undefined);
  const auth = getAuth(app);
  const adminEmails = getConfiguredAdmins();

  return async (token: string): Promise<AuthenticatedUser> => {
    const demoUser = verifyDemoToken(token);
    if (demoUser) {
      return demoUser;
    }

    const decoded = await auth.verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase();
    const role: UserRole = adminEmails.has(email) ? 'admin' : 'student';

    return {
      uid: decoded.uid,
      email: decoded.email ?? '',
      displayName: (decoded.name as string | undefined) || email || 'Campus User',
      role,
      isDemo: false,
    };
  };
}

export function createAuthMiddleware(verifier: TokenVerifier) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Empty Bearer token.' });
      return;
    }

    try {
      req.user = await verifier(token);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin / Security Desk privileges required.' });
    return;
  }
  next();
}
