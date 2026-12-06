import type {ExecutionBeat} from '../../core/index.ts';
import type {
  TimelineClockMode,
  TimelineGap,
  TimelineSpacingMode,
  TimelineTimeSource,
} from './types.ts';

export type ParsedTimestamp =
  | {kind: 'range'; startSec: number; endSec: number}
  | {kind: 'anchor'; startSec: number};

export interface ResolvedMacroStateInterval {
  beatIndex: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  timeSource: TimelineTimeSource;
}

export interface ResolvedTimelineIntervals {
  clockMode: TimelineClockMode;
  scriptedDurationSec: number | null;
  autoDurationSec: number;
  isAutoDuration: boolean;
  totalDurationSec: number;
  isScaledFromScript: boolean;
  intervals: ResolvedMacroStateInterval[];
  gaps: TimelineGap[];
}

export interface ResolveIntervalsOptions {
  spacingMode?: TimelineSpacingMode;
  wpmBaseline?: number;
}

const SCALAR_SOURCE = String.raw`(?:\d{1,2}:\d{2}(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?[sS])`;
const RANGE_REGEX = new RegExp(
  String.raw`^(${SCALAR_SOURCE})\s*(?:-|–|—|:)\s*(${SCALAR_SOURCE})$`,
  'i'
);
const ANCHOR_REGEX = new RegExp(
  String.raw`^(?:(?:START\s+AT|AT)\s+)?(${SCALAR_SOURCE})$`,
  'i'
);

const MIN_BEAT_DURATION_SEC = 0.2;
const DEFAULT_UNTIMED_DURATION_SEC = 10;
const FALLBACK_TRAILING_BEAT_SEC = 2;

export function clampTimelineDuration(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_UNTIMED_DURATION_SEC;
  return Math.min(3600, Math.max(0.5, Math.round(seconds * 100) / 100));
}

function parseClockScalar(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  if (/^\d+(?:\.\d{1,2})?[sS]$/.test(trimmed)) {
    const val = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(val) && val >= 0 ? val : null;
  }

  const mmss = /^(\d{1,2}):(\d{2}(?:\.\d{1,2})?)$/.exec(trimmed);
  if (!mmss) return null;
  const mins = Number.parseInt(mmss[1], 10);
  const secs = Number.parseFloat(mmss[2]);
  if (!Number.isFinite(mins) || !Number.isFinite(secs) || secs >= 60) {
    return null;
  }
  return mins * 60 + secs;
}

function countBeatDialogueWords(line: string): number {
  const tokens = line
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((t) => t.length > 0);
  return tokens.length;
}

/**
 * Computes natural duration weights for untimed Macro-States based on spoken
 * dialogue density (word count + turn pauses) and physical action density.
 */
export function computeNaturalBeatWeights(
  beats: readonly ExecutionBeat[],
  wpmBaseline = 150
): number[] {
  const safeWpm = Math.max(60, Math.min(320, wpmBaseline || 150));
  const wordsPerSec = safeWpm / 60;

  return beats.map((beat) => {
    let words = 0;
    let dialogueTurns = 0;
    let visualCount = 0;

    for (const sub of beat.subStates) {
      if (sub.kind === 'dialogue' && sub.dialogue) {
        words += countBeatDialogueWords(sub.dialogue.line);
        dialogueTurns += 1;
      } else if (sub.kind !== 'camera') {
        visualCount += 1;
      }
    }

    const speechWeight = words / wordsPerSec + dialogueTurns * 0.25;
    const actionFloor = 1.5 + visualCount * 0.35;
    return Math.max(1.8, speechWeight, actionFloor);
  });
}

/**
 * Computes audio-only duration weights for untimed Macro-States strictly from
 * spoken dialogue, foley, and score cues, ignoring visual action density.
 */
export function computeAudioOnlyBeatWeights(
  beats: readonly ExecutionBeat[],
  wpmBaseline = 150
): number[] {
  const safeWpm = Math.max(60, Math.min(320, wpmBaseline || 150));
  const wordsPerSec = safeWpm / 60;

  return beats.map((beat) => {
    let words = 0;
    let dialogueTurns = 0;
    let foleyCount = 0;
    let scoreCount = 0;

    for (const sub of beat.subStates) {
      if (sub.kind === 'dialogue' && sub.dialogue) {
        words += countBeatDialogueWords(sub.dialogue.line);
        dialogueTurns += 1;
      } else if (sub.kind === 'foley') {
        foleyCount += 1;
      } else if (sub.kind === 'score') {
        scoreCount += 1;
      }
    }

    const audioTotal =
      words / wordsPerSec +
      dialogueTurns * 0.25 +
      foleyCount * 0.6 +
      scoreCount * 0.8;
    return Math.max(0.8, audioTotal);
  });
}

/**
 * Parses any recognized Auteur Script timestamp cue (`00:00.0 - 00:02.0`,
 * `0.0s:4.0s`, `START AT 00:06`, `AT 00:04`, `00:06`) into seconds.
 */
export function parseTimestampToSeconds(raw: string): ParsedTimestamp | null {
  const inner = raw.trim().replace(/^\[+/, '').replace(/\]+$/, '').trim();
  if (!inner) return null;

  const rangeMatch = RANGE_REGEX.exec(inner);
  if (rangeMatch) {
    const startSec = parseClockScalar(rangeMatch[1]);
    const endSec = parseClockScalar(rangeMatch[2]);
    if (startSec !== null && endSec !== null && endSec >= startSec) {
      return {kind: 'range', startSec, endSec};
    }
  }

  const anchorMatch = ANCHOR_REGEX.exec(inner);
  if (anchorMatch) {
    const startSec = parseClockScalar(anchorMatch[1]);
    if (startSec !== null) {
      return {kind: 'anchor', startSec};
    }
  }

  return null;
}

function computeGaps(intervals: readonly ResolvedMacroStateInterval[]): TimelineGap[] {
  const gaps: TimelineGap[] = [];
  for (let i = 1; i < intervals.length; i++) {
    const prev = intervals[i - 1];
    const curr = intervals[i];
    const delta = curr.startSec - prev.endSec;
    if (delta > 0.02) {
      gaps.push({
        afterBeatIndex: prev.beatIndex,
        startSec: prev.endSec,
        endSec: curr.startSec,
        durationSec: delta,
        isOverlap: false,
      });
    } else if (delta < -0.02) {
      gaps.push({
        afterBeatIndex: prev.beatIndex,
        startSec: curr.startSec,
        endSec: prev.endSec,
        durationSec: Math.abs(delta),
        isOverlap: true,
      });
    }
  }
  return gaps;
}

/**
 * Resolves start/end seconds for every `[EXECUTION]` Macro-State across untimed,
 * sparse `[START AT ...]` anchored, and explicit `[00:00 - 00:04]` scripts.
 */
export function resolveMacroStateIntervals(
  beats: readonly ExecutionBeat[],
  targetDurationOverrideSec: number | null,
  options: ResolveIntervalsOptions = {}
): ResolvedTimelineIntervals {
  const overrideSec =
    targetDurationOverrideSec !== null ? clampTimelineDuration(targetDurationOverrideSec) : null;
  const spacingMode: TimelineSpacingMode = options.spacingMode ?? 'natural';

  if (beats.length === 0) {
    return {
      clockMode: 'unscripted',
      scriptedDurationSec: null,
      autoDurationSec: DEFAULT_UNTIMED_DURATION_SEC,
      isAutoDuration: overrideSec === null,
      totalDurationSec: overrideSec ?? DEFAULT_UNTIMED_DURATION_SEC,
      isScaledFromScript: false,
      intervals: [],
      gaps: [],
    };
  }

  const parsed = beats.map((beat) =>
    beat.timestamp ? parseTimestampToSeconds(beat.timestamp) : null
  );
  const hasAnyTimestamp = parsed.some((entry) => entry !== null);

  if (!hasAnyTimestamp) {
    const naturalWeights = computeNaturalBeatWeights(beats, options.wpmBaseline);
    const audioWeights = computeAudioOnlyBeatWeights(beats, options.wpmBaseline);
    const activeWeights = spacingMode === 'audio' ? audioWeights : naturalWeights;
    const autoDurationSec = clampTimelineDuration(
      Math.round(activeWeights.reduce((acc, w) => acc + w, 0) * 10) / 10
    );
    const totalDurationSec = overrideSec ?? autoDurationSec;
    const isAutoDuration = overrideSec === null;

    if (spacingMode === 'natural' || spacingMode === 'audio') {
      const totalWeight = activeWeights.reduce((acc, w) => acc + w, 0) || 1;
      let cursor = 0;
      const intervals: ResolvedMacroStateInterval[] = beats.map((beat, idx) => {
        const durationSec = (activeWeights[idx] / totalWeight) * totalDurationSec;
        const startSec = cursor;
        const endSec = idx === beats.length - 1 ? totalDurationSec : cursor + durationSec;
        cursor = endSec;
        return {
          beatIndex: beat.index,
          startSec,
          endSec,
          durationSec: endSec - startSec,
          timeSource: 'assumed',
        };
      });

      return {
        clockMode: 'unscripted',
        scriptedDurationSec: null,
        autoDurationSec,
        isAutoDuration,
        totalDurationSec,
        isScaledFromScript: false,
        intervals,
        gaps: [],
      };
    }

    const step = totalDurationSec / beats.length;
    const intervals: ResolvedMacroStateInterval[] = beats.map((beat, idx) => ({
      beatIndex: beat.index,
      startSec: idx * step,
      endSec: (idx + 1) * step,
      durationSec: step,
      timeSource: 'assumed',
    }));

    return {
      clockMode: 'unscripted',
      scriptedDurationSec: null,
      autoDurationSec,
      isAutoDuration,
      totalDurationSec,
      isScaledFromScript: false,
      intervals,
      gaps: [],
    };
  }

  const allExplicitRanges = parsed.every((entry) => entry?.kind === 'range');
  const clockMode: TimelineClockMode = allExplicitRanges ? 'timecoded' : 'anchored';

  const resolved: ResolvedMacroStateInterval[] = new Array(beats.length);
  const firstKnownIdx = parsed.findIndex((entry) => entry !== null);

  // Leading untimed Macro-States before the first timestamp anchor/range
  if (firstKnownIdx > 0) {
    const firstStart = parsed[firstKnownIdx]!.startSec;
    const span = firstStart > 0 ? firstStart : firstKnownIdx * FALLBACK_TRAILING_BEAT_SEC;
    const step = Math.max(MIN_BEAT_DURATION_SEC, span / firstKnownIdx);
    for (let i = 0; i < firstKnownIdx; i++) {
      resolved[i] = {
        beatIndex: beats[i].index,
        startSec: i * step,
        endSec: (i + 1) * step,
        durationSec: step,
        timeSource: 'interpolated',
      };
    }
  }

  let trailingStartIdx: number | null = null;
  let trailingStartTime = 0;

  let i = firstKnownIdx;
  while (i < beats.length) {
    const entry = parsed[i]!;
    let nextKnownIdx = -1;
    for (let j = i + 1; j < beats.length; j++) {
      if (parsed[j] !== null) {
        nextKnownIdx = j;
        break;
      }
    }

    if (entry.kind === 'range') {
      const endSec = Math.max(entry.startSec + MIN_BEAT_DURATION_SEC, entry.endSec);
      resolved[i] = {
        beatIndex: beats[i].index,
        startSec: entry.startSec,
        endSec,
        durationSec: endSec - entry.startSec,
        timeSource: 'explicit',
      };

      const untimedCount = (nextKnownIdx === -1 ? beats.length : nextKnownIdx) - (i + 1);
      if (untimedCount > 0) {
        if (nextKnownIdx !== -1) {
          const nextStart = parsed[nextKnownIdx]!.startSec;
          const span = nextStart - endSec;
          const step =
            span > MIN_BEAT_DURATION_SEC * untimedCount
              ? span / untimedCount
              : getUpstreamAverageDuration(resolved, i + 1);
          for (let k = 0; k < untimedCount; k++) {
            const idx = i + 1 + k;
            const start = endSec + k * step;
            resolved[idx] = {
              beatIndex: beats[idx].index,
              startSec: start,
              endSec: start + step,
              durationSec: step,
              timeSource: span > 0 ? 'interpolated' : 'assumed',
            };
          }
        } else {
          trailingStartIdx = i + 1;
          trailingStartTime = endSec;
          break;
        }
      }
    } else {
      // Open-ended anchor (`START AT` / `AT`)
      if (nextKnownIdx !== -1) {
        const groupCount = nextKnownIdx - i;
        const nextStart = parsed[nextKnownIdx]!.startSec;
        const span = nextStart - entry.startSec;
        const step =
          span > MIN_BEAT_DURATION_SEC * groupCount
            ? span / groupCount
            : getUpstreamAverageDuration(resolved, i);
        for (let k = 0; k < groupCount; k++) {
          const idx = i + k;
          const start = entry.startSec + k * step;
          resolved[idx] = {
            beatIndex: beats[idx].index,
            startSec: start,
            endSec: start + step,
            durationSec: step,
            timeSource: 'interpolated',
          };
        }
      } else {
        trailingStartIdx = i;
        trailingStartTime = entry.startSec;
        break;
      }
    }

    if (nextKnownIdx === -1) break;
    i = nextKnownIdx;
  }

  // Resolve any open-ended trailing Macro-States using upstream average
  if (trailingStartIdx !== null) {
    const trailingCount = beats.length - trailingStartIdx;
    const upstreamAvg = getUpstreamAverageDuration(resolved, trailingStartIdx);
    for (let k = 0; k < trailingCount; k++) {
      const idx = trailingStartIdx + k;
      const start = trailingStartTime + k * upstreamAvg;
      resolved[idx] = {
        beatIndex: beats[idx].index,
        startSec: start,
        endSec: start + upstreamAvg,
        durationSec: upstreamAvg,
        timeSource: 'interpolated',
      };
    }
  }

  const scriptedDurationSec = Math.max(
    0.5,
    ...resolved.map((interval) => interval.endSec)
  );

  // If anchored script has an open-ended tail and user picks a duration past the last anchor,
  // expand/contract only the trailing open-ended tail so pinned earlier anchors stay exact.
  if (
    overrideSec !== null &&
    trailingStartIdx !== null &&
    overrideSec > trailingStartTime + MIN_BEAT_DURATION_SEC * (beats.length - trailingStartIdx)
  ) {
    const tailCount = beats.length - trailingStartIdx;
    const tailStep = (overrideSec - trailingStartTime) / tailCount;
    const adjusted = resolved.map((interval, idx) => {
      if (idx < trailingStartIdx!) return interval;
      const offset = idx - trailingStartIdx!;
      const start = trailingStartTime + offset * tailStep;
      return {
        ...interval,
        startSec: start,
        endSec: start + tailStep,
        durationSec: tailStep,
        timeSource: 'scaled' as const,
      };
    });

    const isDifferent = Math.abs(overrideSec - scriptedDurationSec) > 0.02;
    return {
      clockMode,
      scriptedDurationSec,
      autoDurationSec: scriptedDurationSec,
      isAutoDuration: false,
      totalDurationSec: overrideSec,
      isScaledFromScript: isDifferent,
      intervals: adjusted,
      gaps: computeGaps(adjusted),
    };
  }

  if (overrideSec !== null && Math.abs(overrideSec - scriptedDurationSec) > 0.02) {
    const scale = overrideSec / scriptedDurationSec;
    const scaled = resolved.map((interval) => ({
      ...interval,
      startSec: interval.startSec * scale,
      endSec: interval.endSec * scale,
      durationSec: Math.max(0.1, interval.durationSec * scale),
      timeSource: 'scaled' as const,
    }));

    return {
      clockMode,
      scriptedDurationSec,
      autoDurationSec: scriptedDurationSec,
      isAutoDuration: false,
      totalDurationSec: overrideSec,
      isScaledFromScript: true,
      intervals: scaled,
      gaps: computeGaps(scaled),
    };
  }

  return {
    clockMode,
    scriptedDurationSec,
    autoDurationSec: scriptedDurationSec,
    isAutoDuration: false,
    totalDurationSec: scriptedDurationSec,
    isScaledFromScript: false,
    intervals: resolved,
    gaps: computeGaps(resolved),
  };
}

function getUpstreamAverageDuration(
  resolved: readonly ResolvedMacroStateInterval[],
  count: number
): number {
  let sum = 0;
  let valid = 0;
  for (let i = 0; i < count; i++) {
    const item = resolved[i];
    if (item && item.durationSec > 0) {
      sum += item.durationSec;
      valid += 1;
    }
  }
  return valid > 0 ? Math.max(MIN_BEAT_DURATION_SEC, sum / valid) : FALLBACK_TRAILING_BEAT_SEC;
}
