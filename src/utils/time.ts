/**
 * Time-window filtering and temporal proximity scoring utilities.
 */

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

/**
 * Checks whether a found timestamp falls within the valid window relative to lost timestamp.
 * Allows a small tolerance where an item is logged slightly before the reported lost time
 * (e.g., clock skew or user estimating lost time), and enforces maxTimeWindowDays.
 */
export function isWithinTimeWindow(
  lostAtIso: string,
  foundAtIso: string,
  maxWindowDays: number,
  foundBeforeLostToleranceHours: number,
): boolean {
  const lostMs = Date.parse(lostAtIso);
  const foundMs = Date.parse(foundAtIso);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) return false;

  const minAllowedFoundMs = lostMs - foundBeforeLostToleranceHours * MS_PER_HOUR;
  const maxAllowedFoundMs = lostMs + maxWindowDays * MS_PER_DAY;
  return foundMs >= minAllowedFoundMs && foundMs <= maxAllowedFoundMs;
}

/**
 * Computes a normalized temporal proximity score [0, 1].
 * Closer timestamps receive higher scores, decaying linearly across maxWindowDays.
 */
export function computeTimeProximityScore(
  lostAtIso: string,
  foundAtIso: string,
  maxWindowDays: number,
): number {
  const lostMs = Date.parse(lostAtIso);
  const foundMs = Date.parse(foundAtIso);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs) || maxWindowDays <= 0) return 0;

  const diffDays = Math.abs(foundMs - lostMs) / MS_PER_DAY;
  if (diffDays >= maxWindowDays) return 0;
  return Math.max(0, 1 - diffDays / maxWindowDays);
}
