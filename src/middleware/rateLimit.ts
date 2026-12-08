/**
 * Rate-limiting middleware with stricter bounds on AI-backed and verification endpoints.
 */

import rateLimit from 'express-rate-limit';

export function createRateLimiters(options?: {
  generalMax?: number;
  strictMax?: number;
  windowMs?: number;
}) {
  const windowMs = options?.windowMs ?? 60_000;

  const generalLimiter = rateLimit({
    windowMs,
    max: options?.generalMax ?? 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again shortly.' },
  });

  const strictAiLimiter = rateLimit({
    windowMs,
    max: options?.strictMax ?? 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI and verification rate limit exceeded. Please wait before retrying.' },
  });

  return { generalLimiter, strictAiLimiter };
}
