import { describe, expect, it } from 'vitest';
import { HandoverAgent, toPublicHandover } from '../../src/agents/handoverAgent.js';
import { CONFIG } from '../../src/config/index.js';
import type { FoundItem, MatchRecord } from '../../src/models/types.js';

const baseMatch: MatchRecord = {
  id: 'match_hnd_1',
  lostId: 'lost_hnd_1',
  foundId: 'found_hnd_1',
  claimantUid: 'uid_claimant',
  finderUid: 'uid_finder',
  score: 94,
  breakdown: { semantic: 95, attributes: 92, time: 90, location: 95 },
  reason: 'Strong match on color and location',
  status: 'verified',
  attempts: 1,
  createdAt: '2026-11-10T10:00:00.000Z',
};

const libraryFound: FoundItem = {
  id: 'found_hnd_1',
  finderUid: 'uid_finder',
  title: 'Navy Water Bottle',
  description: 'Found on Library 2nd floor table',
  category: 'accessory',
  foundAt: '2026-11-10T11:00:00.000Z',
  location: { lat: 17.4492, lng: 78.3914, label: 'Central Library' },
  publicAttributes: {
    category: 'accessory',
    brand: 'Milton',
    color: 'navy',
    visible_text: null,
    condition: 'good',
    distinctive_marks: 'cat sticker',
    public_attributes: 'navy insulated water bottle',
    confidence: 0.92,
  },
  hiddenAttributes: ['Cat sticker on lower side'],
  embedding: [1, 0, 0],
  currentHolding: 'with_finder',
  status: 'matched',
  createdAt: '2026-11-10T11:05:00.000Z',
};

describe('HandoverAgent', () => {
  it('selects pickup points by explicit ID, security desk holding, nearest location, or default', () => {
    const agent = new HandoverAgent();

    expect(agent.selectPickupPoint(libraryFound, 'admin-block').id).toBe('admin-block');
    expect(
      agent.selectPickupPoint({ ...libraryFound, currentHolding: 'security_desk' }).id,
    ).toBe('security-desk');
    // Library Found item with finder should pick nearest point (library-help)
    expect(agent.selectPickupPoint(libraryFound).id).toBe('library-help');
    // Fallback when no found item passed
    expect(agent.selectPickupPoint(null).id).toBe(CONFIG.handover.pickupPoints[0].id);
  });

  it('creates hashed one-time pickup codes and strips pickupCodeHash in public projections', () => {
    const agent = new HandoverAgent();
    const handover = agent.createHandover(baseMatch, libraryFound);

    expect(handover.id).toMatch(/^hnd_/);
    expect(handover.pickupCodeDisplay).toHaveLength(CONFIG.handover.codeLength);
    expect(handover.pickupCodeHash).toHaveLength(64);
    expect(handover.status).toBe('scheduled');
    expect(handover.finderConfirmed).toBe(false);

    const publicWithCode = toPublicHandover(handover, true);
    expect('pickupCodeHash' in publicWithCode).toBe(false);
    expect(publicWithCode.pickupCodeDisplay).toBe(handover.pickupCodeDisplay);

    const publicHiddenCode = toPublicHandover(handover, false);
    expect('pickupCodeHash' in publicHiddenCode).toBe(false);
    expect(publicHiddenCode.pickupCodeDisplay).toBeUndefined();
  });

  it('requires finder or admin confirmation to complete handover and rejects bad or expired codes', () => {
    const agent = new HandoverAgent();
    const handover = agent.createHandover(baseMatch, libraryFound);
    const code = handover.pickupCodeDisplay!;

    // Wrong code fails
    const bad = agent.verifyAndConfirm(handover, 'BAD999', 'finder');
    expect(bad.valid).toBe(false);

    // Expired window fails
    const expiredRecord = {
      ...handover,
      windowEnd: new Date(Date.now() - 10_000).toISOString(),
    };
    const expired = agent.verifyAndConfirm(expiredRecord, code, 'finder');
    expect(expired.valid).toBe(false);
    expect(expired.reason).toContain('expired');

    // Claimant alone confirms claimant side without completing
    const claimantStep = agent.verifyAndConfirm(handover, code, 'claimant');
    expect(claimantStep.valid).toBe(true);
    expect(claimantStep.updated?.claimantConfirmed).toBe(true);
    expect(claimantStep.updated?.finderConfirmed).toBe(false);
    expect(claimantStep.updated?.status).toBe('scheduled');

    // Finder confirms matching code -> completes handover
    const finderStep = agent.verifyAndConfirm(claimantStep.updated!, code, 'finder');
    expect(finderStep.valid).toBe(true);
    expect(finderStep.updated?.finderConfirmed).toBe(true);
    expect(finderStep.updated?.status).toBe('completed');

    // Re-verifying completed handover is idempotent
    const repeat = agent.verifyAndConfirm(finderStep.updated!, 'ANY', 'admin');
    expect(repeat.valid).toBe(true);
    expect(repeat.updated?.status).toBe('completed');
  });
});
