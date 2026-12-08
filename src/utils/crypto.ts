/**
 * Cryptographic helpers for one-time handover pickup codes:
 * - Random alphanumeric code generation (excluding ambiguous characters)
 * - HMAC-SHA256 hashing at rest
 * - Constant-time comparison using crypto.timingSafeEqual
 */

import crypto from 'node:crypto';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function getPepper(): string {
  if (process.env.PICKUP_CODE_PEPPER && process.env.PICKUP_CODE_PEPPER.length >= 8) {
    return process.env.PICKUP_CODE_PEPPER;
  }
  return 'lost-found-detective-ephemeral-session-pepper';
}

/**
 * Generates an uppercase alphanumeric pickup code of the requested length.
 */
export function generatePickupCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const idx = crypto.randomInt(0, CODE_ALPHABET.length);
    code += CODE_ALPHABET[idx];
  }
  return code;
}

/**
 * Hashes a pickup code for storage at rest using HMAC-SHA256.
 */
export function hashPickupCode(code: string): string {
  const normalized = code.trim().toUpperCase();
  return crypto.createHmac('sha256', getPepper()).update(normalized).digest('hex');
}

/**
 * Verifies a candidate pickup code against a stored hash in constant time
 * and enforces pickup window expiry.
 */
export function verifyPickupCode(
  candidateCode: string,
  storedHash: string,
  windowEndIso: string,
  nowMs = Date.now(),
): { valid: boolean; reason?: string } {
  const expiryMs = Date.parse(windowEndIso);
  if (Number.isNaN(expiryMs) || nowMs > expiryMs) {
    return { valid: false, reason: 'Pickup code has expired.' };
  }
  const candidateHash = hashPickupCode(candidateCode);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) {
    return { valid: false, reason: 'Invalid pickup code.' };
  }
  const match = crypto.timingSafeEqual(a, b);
  return match ? { valid: true } : { valid: false, reason: 'Invalid pickup code.' };
}

/**
 * Computes a deterministic SHA-256 hex fingerprint for a base64 image data URL.
 */
export function computeImageHash(dataUrl?: string): string | undefined {
  if (!dataUrl) return undefined;
  const match = /^data:image\/[a-z0-9+.-]+;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  const payload = match ? match[1] : dataUrl.trim();
  if (!payload) return undefined;
  return crypto.createHash('sha256').update(Buffer.from(payload, 'base64')).digest('hex');
}

