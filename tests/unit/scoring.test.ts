import { describe, expect, it } from 'vitest';
import {
  areCategoriesCompatible,
  computeAttributeOverlapScore,
  computeWeightedScore,
  cosineSimilarityNormalized,
  passesPreFilters,
} from '../../src/agents/matchingAgent.js';
import { CONFIG } from '../../src/config/index.js';
import type { FoundItem, LostReport } from '../../src/models/types.js';
import { computeLocationProximityScore, haversineDistanceKm } from '../../src/utils/haversine.js';
import { computeTimeProximityScore, isWithinTimeWindow } from '../../src/utils/time.js';

describe('Matching Scoring & Geospatial/Time Helpers', () => {
  it('ensures config scoring weights sum exactly to 1.0', () => {
    const sum =
      CONFIG.scoringWeights.semantic +
      CONFIG.scoringWeights.attributes +
      CONFIG.scoringWeights.time +
      CONFIG.scoringWeights.location;
    expect(sum).toBeCloseTo(1.0, 6);
  });

  it('computes weighted score across boundary inputs (0, 1, and threshold)', () => {
    const maxScore = computeWeightedScore({ semantic: 1, attributes: 1, time: 1, location: 1 });
    expect(maxScore.score).toBe(100);
    expect(maxScore.breakdown).toEqual({ semantic: 100, attributes: 100, time: 100, location: 100 });

    const zeroScore = computeWeightedScore({ semantic: 0, attributes: 0, time: 0, location: 0 });
    expect(zeroScore.score).toBe(0);

    // Clamping outside [0, 1]
    const clamped = computeWeightedScore({ semantic: 1.5, attributes: -0.2, time: 0.5, location: 0.5 });
    expect(clamped.breakdown.semantic).toBe(100);
    expect(clamped.breakdown.attributes).toBe(0);
    expect(clamped.score).toBe(Math.round((0.35 + 0.075 + 0.1) * 100));
  });

  it('calculates haversine distance and location proximity score accurately', () => {
    const library = { lat: 17.4492, lng: 78.3914 };
    const canteen = { lat: 17.4483, lng: 78.3905 };
    const farAway = { lat: 17.52, lng: 78.48 };

    expect(haversineDistanceKm(library, library)).toBe(0);
    const campusDist = haversineDistanceKm(library, canteen);
    expect(campusDist).toBeGreaterThan(0.05);
    expect(campusDist).toBeLessThan(0.25);

    expect(computeLocationProximityScore(0, 2.0)).toBe(1);
    expect(computeLocationProximityScore(2.0, 2.0)).toBe(0);
    expect(computeLocationProximityScore(5.0, 2.0)).toBe(0);
    expect(computeLocationProximityScore(campusDist, 2.0)).toBeGreaterThan(0.85);
    expect(haversineDistanceKm(library, farAway)).toBeGreaterThan(10);
  });

  it('validates time window boundaries including found-before-lost tolerance', () => {
    const lostAt = '2026-11-10T12:00:00.000Z';
    const foundSameDay = '2026-11-10T16:00:00.000Z';
    const foundWithinTolerance = '2026-11-10T04:00:00.000Z'; // 8h before lost (<= 12h)
    const foundTooEarly = '2026-11-09T12:00:00.000Z'; // 24h before lost
    const foundExpired = '2026-11-30T12:00:00.000Z'; // 20 days later (> 14d)

    expect(isWithinTimeWindow(lostAt, foundSameDay, 14, 12)).toBe(true);
    expect(isWithinTimeWindow(lostAt, foundWithinTolerance, 14, 12)).toBe(true);
    expect(isWithinTimeWindow(lostAt, foundTooEarly, 14, 12)).toBe(false);
    expect(isWithinTimeWindow(lostAt, foundExpired, 14, 12)).toBe(false);

    expect(computeTimeProximityScore(lostAt, lostAt, 14)).toBe(1);
    expect(computeTimeProximityScore(lostAt, foundExpired, 14)).toBe(0);
  });

  it('enforces category compatibility and cheap pre-filters', () => {
    expect(areCategoriesCompatible('wallet', 'id_card')).toBe(true);
    expect(areCategoriesCompatible('laptop', 'wallet')).toBe(false);

    const baseLost: LostReport = {
      id: 'lost_1',
      ownerUid: 'u1',
      title: 'Black Leather Wallet',
      description: 'Black Fossil leather wallet',
      category: 'wallet',
      lostAt: '2026-11-10T10:00:00.000Z',
      location: { lat: 17.4483, lng: 78.3905, label: 'Canteen' },
      attributes: {
        category: 'wallet',
        brand: 'Fossil',
        color: 'black',
        visible_text: null,
        condition: 'worn',
        distinctive_marks: 'silver zipper',
        public_attributes: 'black Fossil wallet',
        confidence: 0.9,
      },
      embedding: [1, 0, 0],
      status: 'open',
      createdAt: '2026-11-10T10:05:00.000Z',
    };

    const compatibleFound: FoundItem = {
      id: 'found_1',
      finderUid: 'u2',
      title: 'Black Leather Wallet Found',
      description: 'Found black wallet with silver zipper',
      category: 'wallet',
      foundAt: '2026-11-10T13:00:00.000Z',
      location: { lat: 17.4485, lng: 78.3907, label: 'Canteen Steps' },
      publicAttributes: {
        category: 'wallet',
        brand: 'Fossil',
        color: 'black',
        visible_text: null,
        condition: 'worn',
        distinctive_marks: 'silver zipper',
        public_attributes: 'black Fossil wallet',
        confidence: 0.9,
      },
      hiddenAttributes: ['Metro card inside'],
      embedding: [1, 0, 0],
      currentHolding: 'security_desk',
      status: 'open',
      createdAt: '2026-11-10T13:05:00.000Z',
    };

    expect(passesPreFilters(baseLost, compatibleFound)).toBe(true);
    expect(
      passesPreFilters(baseLost, { ...compatibleFound, status: 'closed' }),
    ).toBe(false);
    expect(
      passesPreFilters(baseLost, {
        ...compatibleFound,
        location: { lat: 17.6, lng: 78.6, label: 'Far' },
      }),
    ).toBe(false);

    const attrScore = computeAttributeOverlapScore(
      baseLost.attributes,
      compatibleFound.publicAttributes,
      baseLost.title,
      compatibleFound.title,
    );
    expect(attrScore).toBeGreaterThan(0.8);
    expect(cosineSimilarityNormalized([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarityNormalized([1, 0], [0, 1])).toBe(0);
  });
});
