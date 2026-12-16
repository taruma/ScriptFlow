/**
 * Pure state helpers for Tracks & Moments inclusion/exclusion scope controls.
 */

export function isAudioTrackId(trackId: string): boolean {
  return (
    trackId === 'DIALOGUE' ||
    trackId === 'FOLEY' ||
    trackId === 'SCORE' ||
    trackId === 'AUDIO'
  );
}

export function toggleScopedValue<T>(excluded: readonly T[], value: T): T[] {
  return excluded.includes(value)
    ? excluded.filter((item) => item !== value)
    : [...excluded, value];
}

export function excludeAllScopedValues<T>(allValues: readonly T[]): T[] {
  return Array.from(new Set(allValues));
}

export function intersectScopedValues<T>(
  excluded: readonly T[],
  available: readonly T[]
): T[] {
  if (excluded.length === 0 || available.length === 0) return [];
  const allowed = new Set(available);
  return excluded.filter((item) => allowed.has(item));
}

/**
 * Solos `target` by excluding every other item in `allValues`.
 * If `target` is already the only active item, restores all items (`[]`).
 */
export function soloScopedValue<T>(
  excluded: readonly T[],
  allValues: readonly T[],
  target: T
): T[] {
  if (!allValues.includes(target)) return [...excluded];
  const excludedSet = new Set(excluded);
  const active = allValues.filter((item) => !excludedSet.has(item));
  if (active.length === 1 && active[0] === target) {
    return [];
  }
  return allValues.filter((item) => item !== target);
}
