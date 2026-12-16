import type {EvalNoulBand, EvalTrackGroup} from '../../core/index.ts';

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

export function getBandFillClass(band: EvalNoulBand | null, muted = false): string {
  if (muted) return 'bg-border-main';
  if (band === 'pass') return 'bg-emerald-500';
  if (band === 'partial') return 'bg-amber-500';
  if (band === 'fail') return 'bg-rose-500';
  return 'bg-border-main';
}

export function getScoreBarClasses(score: number, maxScore: number): string {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio >= 0.72) return 'bg-emerald-500';
  if (ratio >= 0.45) return 'bg-amber-500';
  return 'bg-rose-500';
}

export function formatDeltaBadge(
  delta: number | undefined | null,
  decimals = 2
): {text: string; className: string} | null {
  if (delta === undefined || delta === null || !Number.isFinite(delta) || Math.abs(delta) < 0.005) {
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

export function getDeltaTileClasses(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta) || Math.abs(delta) < 0.03) {
    return 'bg-surface-subtle text-text-muted border-border-subtle';
  }
  if (delta >= 0.03) {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';
  }
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35';
}

export function getTrackAccentClasses(
  group: EvalTrackGroup,
  label: string
): {dotClass: string; badgeClass: string} {
  if (group === 'core') {
    if (label === 'CAM') {
      return {
        dotClass: 'bg-sky-500',
        badgeClass: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
      };
    }
    if (label === 'ACT') {
      return {
        dotClass: 'bg-violet-500',
        badgeClass: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
      };
    }
    if (label === 'FOLEY') {
      return {
        dotClass: 'bg-orange-500',
        badgeClass: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300',
      };
    }
    if (label === 'SCORE') {
      return {
        dotClass: 'bg-cyan-500',
        badgeClass: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
      };
    }
    return {
      dotClass: 'bg-amber-500',
      badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    };
  }
  if (group === 'link') {
    return {
      dotClass: 'bg-fuchsia-500',
      badgeClass: 'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300',
    };
  }
  const upper = label.trim().toUpperCase();
  if (upper === 'TRANS' || upper === 'EDIT' || upper === 'CUT') {
    return {
      dotClass: 'bg-indigo-500',
      badgeClass: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    };
  }
  return {
    dotClass: 'bg-teal-500',
    badgeClass: 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300',
  };
}
