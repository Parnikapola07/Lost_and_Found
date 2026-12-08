/**
 * Security headers (Helmet) and strict origin-checked CORS middleware.
 */

import cors from 'cors';
import helmet from 'helmet';

export function createSecurityHeaders() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://maps.googleapis.com',
          'https://apis.google.com',
        ],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.googleapis.com', 'https://*.gstatic.com'],
        connectSrc: [
          "'self'",
          'https://*.googleapis.com',
          'https://*.firebaseio.com',
          'https://identitytoolkit.googleapis.com',
          'https://securetoken.googleapis.com',
        ],
        frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
        // Allow AI Studio preview iframe embedding without blocking preview frame
        frameAncestors: ["'self'", 'https://aistudio.google.com', 'https://*.google.com'],
      },
    },
    frameguard: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginEmbedderPolicy: false,
  });
}

export function createCorsMiddleware() {
  const allowedOrigins = new Set(
    [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      process.env.APP_URL,
    ].filter((v): v is string => Boolean(v)),
  );

  return cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server / supertest requests without Origin header
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.has(origin) || origin.endsWith('.run.app')) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Demo-Mode'],
  });
}
