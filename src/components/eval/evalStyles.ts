import type {EvalNoulBand} from '../../core/index.ts';

export function getBandBadgeClasses(band: EvalNoulBand | null, muted = false): string {
  if (muted) {
    return 'bg-surface-muted text-text-faint border-border-subtle opacity-70';
  }
  if (band === 'pass') {
    return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
  }
  if (band === 'partial') {
    return 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30';
  }
  if (band === 'fail') {
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30';
  }
  return 'bg-surface-subtle text-text-faint border-border-subtle';
}

export function getScoreBarClasses(score: number, maxScore: number): string {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio >= 0.72) return 'bg-emerald-500';
  if (ratio >= 0.45) return 'bg-amber-500';
  return 'bg-rose-500';
}

export function formatDeltaBadge(
  delta: number | undefined,
  decimals = 2
): {text: string; className: string} | null {
  if (delta === undefined || !Number.isFinite(delta) || Math.abs(delta) < 0.005) {
    return null;
  }
  const sign = delta > 0 ? '+' : '';
  return {
    text: `${sign}${delta.toFixed(decimals)}`,
    className:
      delta > 0
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-rose-600 dark:text-rose-400',
  };
}
