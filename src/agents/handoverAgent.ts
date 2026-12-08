/**
 * Handover Agent
 * Coordinates secure recovery after ownership verification passes:
 * - Proposes a campus pickup point (configurable list)
 * - Generates a one-time pickup code (hashed at rest with HMAC-SHA256)
 * - Sets a bounded pickup window
 * - Confirms handover via constant-time code check and closes both reports
 */

import crypto from 'node:crypto';
import { CONFIG } from '../config/index.js';
import type {
  FoundItem,
  HandoverRecord,
  MatchRecord,
  PublicHandover,
} from '../models/types.js';
import { generatePickupCode, hashPickupCode, verifyPickupCode } from '../utils/crypto.js';

export function toPublicHandover(
  handover: HandoverRecord,
  includeDisplayCode = true,
): PublicHandover {
  const { pickupCodeHash: _omitHash, pickupCodeDisplay, ...rest } = handover;
  return includeDisplayCode ? { ...rest, pickupCodeDisplay } : rest;
}

export class HandoverAgent {
  /**
   * Selects a pickup point based on holding status or requested pickupPointId.
   */
  selectPickupPoint(foundItem?: FoundItem | null, requestedPointId?: string) {
    if (requestedPointId) {
      const explicit = CONFIG.handover.pickupPoints.find((p) => p.id === requestedPointId);
      if (explicit) return explicit;
    }
    if (foundItem?.currentHolding === 'security_desk') {
      return CONFIG.handover.pickupPoints[0];
    }
    // Pick nearest pickup point to found item location
    if (foundItem) {
      let best = CONFIG.handover.pickupPoints[0];
      let bestDist = Number.POSITIVE_INFINITY;
      for (const point of CONFIG.handover.pickupPoints) {
        const d = Math.hypot(foundItem.location.lat - point.lat, foundItem.location.lng - point.lng);
        if (d < bestDist) {
          bestDist = d;
          best = point;
        }
      }
      return best;
    }
    return CONFIG.handover.pickupPoints[0];
  }

  /**
   * Initiates a handover record with a hashed one-time pickup code and expiry window.
   */
  createHandover(match: MatchRecord, foundItem?: FoundItem | null, requestedPointId?: string): HandoverRecord {
    const point = this.selectPickupPoint(foundItem, requestedPointId);
    const plainCode = generatePickupCode(CONFIG.handover.codeLength);
    const now = Date.now();
    const windowStart = new Date(now).toISOString();
    const windowEnd = new Date(now + CONFIG.handover.codeExpiryHours * 3_600_000).toISOString();

    return {
      id: `hnd_${crypto.randomBytes(6).toString('hex')}`,
      matchId: match.id,
      pickupPoint: `${point.name} (${point.locationLabel})`,
      pickupPointId: point.id,
      pickupCodeHash: hashPickupCode(plainCode),
      pickupCodeDisplay: plainCode,
      windowStart,
      windowEnd,
      claimantConfirmed: false,
      finderConfirmed: false,
      status: 'scheduled',
      createdAt: new Date(now).toISOString(),
    };
  }

  /**
   * Validates the one-time pickup code in constant time and advances handover confirmation.
   */
  verifyAndConfirm(
    handover: HandoverRecord,
    submittedCode: string,
    actorRole: 'claimant' | 'finder' | 'admin',
  ): { valid: boolean; reason?: string; updated?: HandoverRecord } {
    if (handover.status === 'completed') {
      return { valid: true, updated: handover };
    }

    const check = verifyPickupCode(submittedCode, handover.pickupCodeHash, handover.windowEnd);
    if (!check.valid) {
      return { valid: false, reason: check.reason };
    }

    const claimantConfirmed =
      handover.claimantConfirmed || actorRole === 'claimant' || actorRole === 'finder' || actorRole === 'admin';
    const finderConfirmed =
      handover.finderConfirmed || actorRole === 'finder' || actorRole === 'admin';
    const completed = finderConfirmed;

    const updated: HandoverRecord = {
      ...handover,
      claimantConfirmed,
      finderConfirmed,
      status: completed ? 'completed' : 'scheduled',
    };

    return { valid: true, updated };
  }
}
