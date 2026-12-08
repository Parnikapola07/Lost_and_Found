/**
 * Matching Agent
 * Runs on every new lost report or found item submission against open items of
 * the opposite type. Applies cheap pre-filters first (category compatibility,
 * time window, campus haversine distance), computes config-driven weighted scores,
 * caches embeddings, and generates concise explanations for top candidates.
 */

import crypto from 'node:crypto';
import { CONFIG, type ScoringWeights } from '../config/index.js';
import type {
  ExtractedPublicAttributes,
  FoundItem,
  ItemCategory,
  LostReport,
  MatchBreakdown,
  MatchRecord,
} from '../models/types.js';
import type { GeminiClientInterface } from '../services/geminiClient.js';
import { computeLocationProximityScore, haversineDistanceKm } from '../utils/haversine.js';
import { computeTimeProximityScore, isWithinTimeWindow } from '../utils/time.js';

/**
 * Checks whether two categories are compatible per config.
 */
export function areCategoriesCompatible(a: ItemCategory, b: ItemCategory): boolean {
  if (a === b) return true;
  const compatible = CONFIG.compatibleCategories[a] as readonly ItemCategory[] | undefined;
  return Boolean(compatible?.includes(b));
}

/**
 * Computes cosine similarity between two equal-length vectors normalized to [0, 1].
 */
export function cosineSimilarityNormalized(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecB.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  const raw = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  // Clamp to [0, 1] for positive similarity weighting
  return Math.max(0, Math.min(1, raw));
}

function tokenizeWords(input: string | null | undefined): Set<string> {
  if (!input) return new Set();
  return new Set(
    input
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2),
  );
}

function jaccardOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Computes attribute overlap [0, 1] across brand, color, visible text, and marks.
 */
export function computeAttributeOverlapScore(
  lostAttrs: ExtractedPublicAttributes,
  foundAttrs: ExtractedPublicAttributes,
  lostTitle = '',
  foundTitle = '',
): number {
  let points = 0;
  let maxPoints = 0;

  // Category exactness
  maxPoints += 0.25;
  if (lostAttrs.category === foundAttrs.category) points += 0.25;

  // Color match
  maxPoints += 0.25;
  if (lostAttrs.color && foundAttrs.color) {
    if (lostAttrs.color.toLowerCase() === foundAttrs.color.toLowerCase()) {
      points += 0.25;
    }
  } else {
    const lostColors = tokenizeWords(`${lostAttrs.public_attributes} ${lostTitle}`);
    const foundColors = tokenizeWords(`${foundAttrs.public_attributes} ${foundTitle}`);
    points += 0.25 * jaccardOverlap(lostColors, foundColors);
  }

  // Brand match
  maxPoints += 0.25;
  if (lostAttrs.brand && foundAttrs.brand) {
    if (
      lostAttrs.brand.toLowerCase().includes(foundAttrs.brand.toLowerCase()) ||
      foundAttrs.brand.toLowerCase().includes(lostAttrs.brand.toLowerCase())
    ) {
      points += 0.25;
    }
  } else {
    const overlap = jaccardOverlap(
      tokenizeWords(lostAttrs.public_attributes),
      tokenizeWords(foundAttrs.public_attributes),
    );
    points += 0.25 * overlap;
  }

  // Distinctive marks & visible text overlap
  maxPoints += 0.25;
  const lostMarks = tokenizeWords(
    `${lostAttrs.distinctive_marks ?? ''} ${lostAttrs.visible_text ?? ''} ${lostAttrs.public_attributes} ${lostTitle}`,
  );
  const foundMarks = tokenizeWords(
    `${foundAttrs.distinctive_marks ?? ''} ${foundAttrs.visible_text ?? ''} ${foundAttrs.public_attributes} ${foundTitle}`,
  );
  points += 0.25 * jaccardOverlap(lostMarks, foundMarks);

  return maxPoints === 0 ? 0 : Math.min(1, points / maxPoints);
}

/**
 * Computes weighted match score (0 to 100) and normalized breakdown (0 to 100 per component).
 */
export function computeWeightedScore(
  components: {
    semantic: number;
    attributes: number;
    time: number;
    location: number;
  },
  weights: ScoringWeights = CONFIG.scoringWeights,
): { score: number; breakdown: MatchBreakdown } {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const sem = clamp01(components.semantic);
  const attr = clamp01(components.attributes);
  const tm = clamp01(components.time);
  const loc = clamp01(components.location);

  const weighted =
    sem * weights.semantic +
    attr * weights.attributes +
    tm * weights.time +
    loc * weights.location;

  return {
    score: Math.round(weighted * 100),
    breakdown: {
      semantic: Math.round(sem * 100),
      attributes: Math.round(attr * 100),
      time: Math.round(tm * 100),
      location: Math.round(loc * 100),
    },
  };
}

/**
 * Pure pre-filter check before running vector similarity or Gemini calls.
 */
export function passesPreFilters(lost: LostReport, found: FoundItem): boolean {
  if (!['open', 'matched'].includes(lost.status) || !['open', 'matched'].includes(found.status)) {
    return false;
  }
  if (!areCategoriesCompatible(lost.category, found.category)) {
    return false;
  }
  if (
    !isWithinTimeWindow(
      lost.lostAt,
      found.foundAt,
      CONFIG.matching.maxTimeWindowDays,
      CONFIG.matching.foundBeforeLostToleranceHours,
    )
  ) {
    return false;
  }
  const distKm = haversineDistanceKm(lost.location, found.location);
  return distKm <= CONFIG.matching.maxDistanceKm;
}

export class MatchingAgent {
  constructor(private readonly gemini: GeminiClientInterface) {}

  /**
   * Matches a single lost report against open found items (or vice-versa).
   */
  async findMatchesForLost(
    lost: LostReport,
    foundPool: FoundItem[],
  ): Promise<{ matches: MatchRecord[]; candidatesEvaluated: number; usedFallback: boolean }> {
    const preFiltered = foundPool.filter((found) => passesPreFilters(lost, found));
    const scored: Array<{
      found: FoundItem;
      score: number;
      breakdown: MatchBreakdown;
      distKm: number;
    }> = [];

    for (const found of preFiltered) {
      const semantic = cosineSimilarityNormalized(lost.embedding, found.embedding);
      const attributes = computeAttributeOverlapScore(
        lost.attributes,
        found.publicAttributes,
        lost.title,
        found.title,
      );
      const time = computeTimeProximityScore(
        lost.lostAt,
        found.foundAt,
        CONFIG.matching.maxTimeWindowDays,
      );
      const distKm = haversineDistanceKm(lost.location, found.location);
      const location = computeLocationProximityScore(distKm, CONFIG.matching.maxDistanceKm);

      const { score, breakdown } = computeWeightedScore({
        semantic,
        attributes,
        time,
        location,
      });

      if (score >= CONFIG.matching.minMatchScore) {
        scored.push({ found, score, breakdown, distKm });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const topCandidates = scored.slice(0, CONFIG.matching.topNCandidates);

    let usedFallback = false;
    const matches: MatchRecord[] = await Promise.all(
      topCandidates.map(async (item, idx) => {
        let reason = `Matched on ${item.found.publicAttributes.public_attributes} within ${item.distKm.toFixed(2)} km.`;
        if (idx < CONFIG.matching.topRerankCount) {
          const explanation = await this.gemini.explainMatch({
            lostSummary: `${lost.title} — ${lost.attributes.public_attributes} (${lost.location.label})`,
            foundSummary: `${item.found.title} — ${item.found.publicAttributes.public_attributes} (${item.found.location.label})`,
            score: item.score,
          });
          reason = explanation.reason;
          if (explanation.usedFallback) usedFallback = true;
        }

        return {
          id: `match_${crypto.randomBytes(6).toString('hex')}`,
          lostId: lost.id,
          foundId: item.found.id,
          claimantUid: lost.ownerUid,
          finderUid: item.found.finderUid,
          score: item.score,
          breakdown: item.breakdown,
          reason,
          status: 'suggested',
          attempts: 0,
          createdAt: new Date().toISOString(),
        };
      }),
    );

    return {
      matches,
      candidatesEvaluated: preFiltered.length,
      usedFallback,
    };
  }

  /**
   * Matches a newly submitted found item against open lost reports.
   */
  async findMatchesForFound(
    found: FoundItem,
    lostPool: LostReport[],
  ): Promise<{ matches: MatchRecord[]; candidatesEvaluated: number; usedFallback: boolean }> {
    const preFiltered = lostPool.filter((lost) => passesPreFilters(lost, found));
    const scored: Array<{
      lost: LostReport;
      score: number;
      breakdown: MatchBreakdown;
      distKm: number;
    }> = [];

    for (const lost of preFiltered) {
      const semantic = cosineSimilarityNormalized(lost.embedding, found.embedding);
      const attributes = computeAttributeOverlapScore(
        lost.attributes,
        found.publicAttributes,
        lost.title,
        found.title,
      );
      const time = computeTimeProximityScore(
        lost.lostAt,
        found.foundAt,
        CONFIG.matching.maxTimeWindowDays,
      );
      const distKm = haversineDistanceKm(lost.location, found.location);
      const location = computeLocationProximityScore(distKm, CONFIG.matching.maxDistanceKm);

      const { score, breakdown } = computeWeightedScore({
        semantic,
        attributes,
        time,
        location,
      });

      if (score >= CONFIG.matching.minMatchScore) {
        scored.push({ lost, score, breakdown, distKm });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const topCandidates = scored.slice(0, CONFIG.matching.topNCandidates);

    let usedFallback = false;
    const matches: MatchRecord[] = await Promise.all(
      topCandidates.map(async (item, idx) => {
        let reason = `Matched on ${found.publicAttributes.public_attributes} within ${item.distKm.toFixed(2)} km.`;
        if (idx < CONFIG.matching.topRerankCount) {
          const explanation = await this.gemini.explainMatch({
            lostSummary: `${item.lost.title} — ${item.lost.attributes.public_attributes} (${item.lost.location.label})`,
            foundSummary: `${found.title} — ${found.publicAttributes.public_attributes} (${found.location.label})`,
            score: item.score,
          });
          reason = explanation.reason;
          if (explanation.usedFallback) usedFallback = true;
        }

        return {
          id: `match_${crypto.randomBytes(6).toString('hex')}`,
          lostId: item.lost.id,
          foundId: found.id,
          claimantUid: item.lost.ownerUid,
          finderUid: found.finderUid,
          score: item.score,
          breakdown: item.breakdown,
          reason,
          status: 'suggested',
          attempts: 0,
          createdAt: new Date().toISOString(),
        };
      }),
    );

    return {
      matches,
      candidatesEvaluated: preFiltered.length,
      usedFallback,
    };
  }
}
