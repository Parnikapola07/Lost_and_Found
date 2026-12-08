/**
 * Matching Agent
 * Runs on every new lost report or found item submission against open items of
 * the opposite type. Applies cheap pre-filters first (exact image identity or
 * category compatibility, time window, campus haversine distance), computes
 * config-driven weighted scores + synonym-aware attribute overlap + multimodal
 * image comparison, and generates concise explanations for top candidates.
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
import { deterministicConceptEmbed, extractConceptTokens } from '../utils/semanticMatch.js';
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
  return Math.max(0, Math.min(1, raw));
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
 * Computes attribute overlap [0, 1] across brand, color, visible text, and marks
 * with canonical synonym awareness.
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

  // Color match (including synonym canonical tokens like navy <-> blue)
  maxPoints += 0.25;
  if (lostAttrs.color && foundAttrs.color) {
    const lc = extractConceptTokens(lostAttrs.color);
    const fc = extractConceptTokens(foundAttrs.color);
    if (lostAttrs.color.toLowerCase() === foundAttrs.color.toLowerCase() || jaccardOverlap(lc, fc) > 0) {
      points += 0.25;
    }
  } else {
    const lostColors = extractConceptTokens(`${lostAttrs.public_attributes} ${lostTitle}`);
    const foundColors = extractConceptTokens(`${foundAttrs.public_attributes} ${foundTitle}`);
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
      extractConceptTokens(`${lostAttrs.public_attributes} ${lostTitle}`),
      extractConceptTokens(`${foundAttrs.public_attributes} ${foundTitle}`),
    );
    points += 0.25 * overlap;
  }

  // Distinctive marks & visible text overlap (synonym/stem aware)
  maxPoints += 0.25;
  const lostMarks = extractConceptTokens(
    `${lostAttrs.distinctive_marks ?? ''} ${lostAttrs.visible_text ?? ''} ${lostAttrs.public_attributes} ${lostTitle}`,
  );
  const foundMarks = extractConceptTokens(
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

function hasIdenticalImage(lost: LostReport, found: FoundItem): boolean {
  if (lost.imageHash && found.imageHash && lost.imageHash === found.imageHash) {
    return true;
  }
  if (lost.imageThumb && found.imageThumb && lost.imageThumb === found.imageThumb) {
    return true;
  }
  return false;
}

function computeSemanticSimilarity(lost: LostReport, found: FoundItem): number {
  if (
    lost.embedding.length > 0 &&
    found.embedding.length > 0 &&
    lost.embedding.length === found.embedding.length
  ) {
    return cosineSimilarityNormalized(lost.embedding, found.embedding);
  }
  // Safe fallback when comparing live Gemini embeddings against seed/demo embeddings
  const lostText = `${lost.category} ${lost.title} ${lost.description} ${lost.attributes.public_attributes}`;
  const foundText = `${found.category} ${found.title} ${found.description} ${found.publicAttributes.public_attributes}`;
  return cosineSimilarityNormalized(
    deterministicConceptEmbed(lostText),
    deterministicConceptEmbed(foundText),
  );
}

/**
 * Pure pre-filter check before running vector similarity or Gemini calls.
 * Note: Found items in 'verifying' remain eligible for other waiting lost reports
 * until a claimant actually passes verification ('verified'/'handed_over'/'closed').
 */
export function passesPreFilters(
  lost: LostReport,
  found: FoundItem,
  options?: {
    excludedPairKeys?: Set<string>;
    lockedLostIds?: Set<string>;
    lockedFoundIds?: Set<string>;
  },
): boolean {
  if (!['open', 'matched'].includes(lost.status)) {
    return false;
  }
  if (!['open', 'matched', 'verifying'].includes(found.status)) {
    return false;
  }
  if (options?.lockedLostIds?.has(lost.id) || options?.lockedFoundIds?.has(found.id)) {
    return false;
  }
  if (options?.excludedPairKeys?.has(`${lost.id}::${found.id}`)) {
    return false;
  }
  // Identical uploaded photos bypass category hint mismatches cleanly
  if (!hasIdenticalImage(lost, found) && !areCategoriesCompatible(lost.category, found.category)) {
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

function buildMatchFilterSets(existingMatches: MatchRecord[]) {
  const excludedPairKeys = new Set<string>();
  const lockedLostIds = new Set<string>();
  const lockedFoundIds = new Set<string>();

  for (const m of existingMatches) {
    excludedPairKeys.add(`${m.lostId}::${m.foundId}`);
    if (m.status === 'verified' || m.status === 'handed_over') {
      lockedLostIds.add(m.lostId);
      lockedFoundIds.add(m.foundId);
    }
  }

  return { excludedPairKeys, lockedLostIds, lockedFoundIds };
}

export class MatchingAgent {
  constructor(private readonly gemini: GeminiClientInterface) {}

  private scoreCandidatePair(lost: LostReport, found: FoundItem): {
    score: number;
    breakdown: MatchBreakdown;
    distKm: number;
    exactImageMatch: boolean;
  } {
    const exactImageMatch = hasIdenticalImage(lost, found);
    const time = computeTimeProximityScore(
      lost.lostAt,
      found.foundAt,
      CONFIG.matching.maxTimeWindowDays,
    );
    const distKm = haversineDistanceKm(lost.location, found.location);
    const location = computeLocationProximityScore(distKm, CONFIG.matching.maxDistanceKm);

    if (exactImageMatch) {
      return {
        score: 100,
        breakdown: {
          semantic: 100,
          attributes: 100,
          time: Math.round(time * 100),
          location: Math.round(location * 100),
        },
        distKm,
        exactImageMatch: true,
      };
    }

    const semantic = computeSemanticSimilarity(lost, found);
    const attributes = computeAttributeOverlapScore(
      lost.attributes,
      found.publicAttributes,
      lost.title,
      found.title,
    );

    const { score, breakdown } = computeWeightedScore({
      semantic,
      attributes,
      time,
      location,
    });

    return { score, breakdown, distKm, exactImageMatch: false };
  }

  private async enrichCandidateReasonAndVision(
    lost: LostReport,
    found: FoundItem,
    candidate: {
      score: number;
      breakdown: MatchBreakdown;
      distKm: number;
      exactImageMatch: boolean;
    },
    useAiRerank: boolean,
  ): Promise<{ score: number; breakdown: MatchBreakdown; reason: string; usedFallback: boolean }> {
    if (candidate.exactImageMatch) {
      return {
        score: 100,
        breakdown: candidate.breakdown,
        reason: `100% match: identical item image verified across both lost and found submissions within ${candidate.distKm.toFixed(2)} km.`,
        usedFallback: false,
      };
    }

    let finalScore = candidate.score;
    let finalBreakdown = candidate.breakdown;
    let usedFallback = false;

    // When both or either side has an image and multimodal comparison is available, compare visually + textually
    if (
      useAiRerank &&
      (lost.imageThumb || found.imageThumb) &&
      typeof this.gemini.compareItemsMultimodal === 'function'
    ) {
      const mm = await this.gemini.compareItemsMultimodal({
        lostTitle: lost.title,
        lostDescription: lost.description,
        lostPublicAttributes: lost.attributes.public_attributes,
        lostImageBase64DataUrl: lost.imageThumb,
        foundTitle: found.title,
        foundDescription: found.description,
        foundPublicAttributes: found.publicAttributes.public_attributes,
        foundImageBase64DataUrl: found.imageThumb,
      });

      if (!mm.usedFallback) {
        const sem = Math.max(candidate.breakdown.semantic / 100, mm.visualSimilarity, mm.detailMatchScore);
        const attr = Math.max(candidate.breakdown.attributes / 100, mm.detailMatchScore);
        const reranked = computeWeightedScore({
          semantic: sem,
          attributes: attr,
          time: candidate.breakdown.time / 100,
          location: candidate.breakdown.location / 100,
        });
        finalScore = reranked.score;
        finalBreakdown = reranked.breakdown;

        if (mm.sameItem && mm.visualSimilarity >= 0.96) {
          finalScore = 100;
          finalBreakdown = {
            ...finalBreakdown,
            semantic: 100,
            attributes: Math.max(finalBreakdown.attributes, Math.round(mm.detailMatchScore * 100)),
          };
        } else if (mm.sameItem && mm.visualSimilarity >= 0.88) {
          finalScore = Math.max(finalScore, 92);
        }

        return {
          score: finalScore,
          breakdown: finalBreakdown,
          reason: mm.reason,
          usedFallback: false,
        };
      }
      usedFallback = true;
    }

    let reason = `Matched on ${found.publicAttributes.public_attributes} within ${candidate.distKm.toFixed(2)} km.`;
    if (useAiRerank) {
      const explanation = await this.gemini.explainMatch({
        lostSummary: `${lost.title} — ${lost.attributes.public_attributes} (${lost.location.label})`,
        foundSummary: `${found.title} — ${found.publicAttributes.public_attributes} (${found.location.label})`,
        score: finalScore,
      });
      reason = explanation.reason;
      if (explanation.usedFallback) usedFallback = true;
    }

    return { score: finalScore, breakdown: finalBreakdown, reason, usedFallback };
  }

  /**
   * Matches a single lost report against open found items (excluding already matched/rejected pairs).
   */
  async findMatchesForLost(
    lost: LostReport,
    foundPool: FoundItem[],
    existingMatches: MatchRecord[] = [],
    options?: { skipAiRerank?: boolean },
  ): Promise<{ matches: MatchRecord[]; candidatesEvaluated: number; usedFallback: boolean }> {
    const filterOpts = buildMatchFilterSets(existingMatches);
    const preFiltered = foundPool.filter((found) => passesPreFilters(lost, found, filterOpts));
    const scored: Array<{
      found: FoundItem;
      score: number;
      breakdown: MatchBreakdown;
      distKm: number;
      exactImageMatch: boolean;
    }> = [];

    for (const found of preFiltered) {
      const res = this.scoreCandidatePair(lost, found);
      // Always include pairs that share images so multimodal vision can evaluate even terse descriptions
      if (
        res.score >= CONFIG.matching.minMatchScore ||
        (Boolean(lost.imageThumb) && Boolean(found.imageThumb))
      ) {
        scored.push({ found, ...res });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const topCandidates = scored.slice(0, CONFIG.matching.topNCandidates);

    let usedFallback = Boolean(options?.skipAiRerank);
    const enriched = await Promise.all(
      topCandidates.map(async (item, idx) => {
        const res = await this.enrichCandidateReasonAndVision(
          lost,
          item.found,
          item,
          !options?.skipAiRerank && idx < CONFIG.matching.topRerankCount,
        );
        if (res.usedFallback) usedFallback = true;
        return {
          found: item.found,
          score: res.score,
          breakdown: res.breakdown,
          reason: res.reason,
        };
      }),
    );

    const qualified = enriched
      .filter((item) => item.score >= CONFIG.matching.minMatchScore)
      .sort((a, b) => b.score - a.score);

    const matches: MatchRecord[] = qualified.map((item) => ({
      id: `match_${crypto.randomBytes(6).toString('hex')}`,
      lostId: lost.id,
      foundId: item.found.id,
      claimantUid: lost.ownerUid,
      finderUid: item.found.finderUid,
      score: item.score,
      breakdown: item.breakdown,
      reason: item.reason,
      status: 'suggested',
      attempts: 0,
      createdAt: new Date().toISOString(),
    }));

    return {
      matches,
      candidatesEvaluated: preFiltered.length,
      usedFallback,
    };
  }

  /**
   * Matches a newly submitted found item against open lost reports (excluding already matched/rejected pairs).
   */
  async findMatchesForFound(
    found: FoundItem,
    lostPool: LostReport[],
    existingMatches: MatchRecord[] = [],
    options?: { skipAiRerank?: boolean },
  ): Promise<{ matches: MatchRecord[]; candidatesEvaluated: number; usedFallback: boolean }> {
    const filterOpts = buildMatchFilterSets(existingMatches);
    const preFiltered = lostPool.filter((lost) => passesPreFilters(lost, found, filterOpts));
    const scored: Array<{
      lost: LostReport;
      score: number;
      breakdown: MatchBreakdown;
      distKm: number;
      exactImageMatch: boolean;
    }> = [];

    for (const lost of preFiltered) {
      const res = this.scoreCandidatePair(lost, found);
      if (
        res.score >= CONFIG.matching.minMatchScore ||
        (Boolean(lost.imageThumb) && Boolean(found.imageThumb))
      ) {
        scored.push({ lost, ...res });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const topCandidates = scored.slice(0, CONFIG.matching.topNCandidates);

    let usedFallback = Boolean(options?.skipAiRerank);
    const enriched = await Promise.all(
      topCandidates.map(async (item, idx) => {
        const res = await this.enrichCandidateReasonAndVision(
          item.lost,
          found,
          item,
          !options?.skipAiRerank && idx < CONFIG.matching.topRerankCount,
        );
        if (res.usedFallback) usedFallback = true;
        return {
          lost: item.lost,
          score: res.score,
          breakdown: res.breakdown,
          reason: res.reason,
        };
      }),
    );

    const qualified = enriched
      .filter((item) => item.score >= CONFIG.matching.minMatchScore)
      .sort((a, b) => b.score - a.score);

    const matches: MatchRecord[] = qualified.map((item) => ({
      id: `match_${crypto.randomBytes(6).toString('hex')}`,
      lostId: item.lost.id,
      foundId: found.id,
      claimantUid: item.lost.ownerUid,
      finderUid: found.finderUid,
      score: item.score,
      breakdown: item.breakdown,
      reason: item.reason,
      status: 'suggested',
      attempts: 0,
      createdAt: new Date().toISOString(),
    }));

    return {
      matches,
      candidatesEvaluated: preFiltered.length,
      usedFallback,
    };
  }
}
