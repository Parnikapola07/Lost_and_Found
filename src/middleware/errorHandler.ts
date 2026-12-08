/**
 * Centralized Express error handler.
 * Never returns stack traces or internal implementation details to clients.
 */

import type { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly publicMessage: string,
  ) {
    super(publicMessage);
    this.name = 'AppError';
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.publicMessage });
    return;
  }

  if (err instanceof Error && err.message === 'Origin not allowed by CORS') {
    res.status(403).json({ error: 'Cross-origin request denied.' });
    return;
  }

  // Log detailed error only on server
  console.error('Server error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
}
