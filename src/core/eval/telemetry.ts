import {classifyNoulProbability} from './report.ts';
import type {
  EvalCheckedNoulItem,
  EvalDeltaSummary,
  EvalDynamicTrack,
  EvalQuestionMeta,
  EvalResolvedTrackMeta,
  EvalRunReport,
  EvalStagingGroupId,
  EvalStagingGroupSummary,
  EvalTelemetryModel,
  EvalTemporalMomentPoint,
  EvalTrackMomentCell,
} from './types.ts';

const TAG_ORDER_PRIORITY: Readonly<Record<string, number>> = {
  BLOCK: 10,
  LIGHT: 11,
  FOCUS: 12,
  ENV: 13,
  VFX: 14,
  FX: 15,
  PROP: 16,
  EDIT: 17,
  CUT: 18,
  TRANS: 19,
  TEXT: 20,
  'STATE IN': 21,
  'STATE OUT': 22,
  STATE: 23,
  NOTE: 24,
};

function normalizeOtherSubtype(subtype?: string): string {
  const upper = (subtype ?? '').trim().toUpperCase();
  if (!upper) return 'OTHER';
  if (upper === 'ONSCREEN_TEXT') return 'TEXT';
  if (upper === 'STATE_BOUNDARY') return 'STATE';
  if (upper === 'PLAIN') return 'NOTE';
  return upper;
}

/**
 * Resolves any moment-scoped Eval item to its matrix track:
 * core triad (`CAM`, `ACT`, `AUDIO`), dynamic secondary `[TAG]`, or `LINK`.
 */
export function resolveEvalItemTrack(
  item: Pick<EvalCheckedNoulItem | EvalQuestionMeta, 'category' | 'subtype'>
): EvalResolvedTrackMeta {
  if (item.category === 'CAM') return {trackId: 'CAM', label: 'CAM', group: 'core'};
  if (item.category === 'ACT') return {trackId: 'ACT', label: 'ACT', group: 'core'};
  if (item.category === 'AUDIO') return {trackId: 'AUDIO', label: 'AUDIO', group: 'core'};
  if (item.category === 'LINK') return {trackId: 'LINK', label: 'LINK', group: 'link'};

  const tagKey = normalizeOtherSubtype(item.subtype);
  return {
    trackId: `TAG:${tagKey}`,
    label: tagKey,
    group: 'tag',
    tagKey,
  };
}

export function makeTrackCellKey(trackId: string, momentNumber: number): string {
  return `${trackId}::${momentNumber}`;
}

function round4(val: number): number {
  return Number(val.toFixed(4));
}

function avg(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((acc, v) => acc + v, 0);
  return round4(total / values.length);
}

function popStdDev(values: readonly number[], mean: number | null): number | null {
  if (values.length === 0 || mean === null) return null;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return round4(Math.sqrt(variance));
}

function trackSortWeight(track: EvalResolvedTrackMeta): number {
  if (track.trackId === 'CAM') return 0;
  if (track.trackId === 'ACT') return 1;
  if (track.trackId === 'AUDIO') return 2;
  if (track.group === 'link') return 90;
  if (track.tagKey && TAG_ORDER_PRIORITY[track.tagKey] !== undefined) {
    return TAG_ORDER_PRIORITY[track.tagKey];
  }
  return 50;
}

function computeAvgItemDelta(
  items: readonly EvalCheckedNoulItem[],
  deltaSummary: EvalDeltaSummary | null | undefined
): number | null {
  if (!deltaSummary) return null;
  const deltas: number[] = [];
  for (const item of items) {
    if (item.muted || item.noul === null) continue;
    const d = deltaSummary.itemDeltas[item.key];
    if (typeof d === 'number' && Number.isFinite(d)) {
      deltas.push(d);
    }
  }
  return avg(deltas);
}

function computeOrdinaryLeastSquaresSlope(points: readonly {x: number; y: number}[]): number | null {
  if (points.length < 2) return null;
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (const pt of points) {
    sumX += pt.x;
    sumY += pt.y;
    sumXY += pt.x * pt.y;
    sumXX += pt.x * pt.x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return 0;
  return round4((n * sumXY - sumX * sumY) / denom);
}

/**
 * Derives dynamic per-tag tracks, sub-state cell clusters, probability distribution,
 * and temporal drift telemetry directly from any EvalRunReport (including legacy saved runs).
 */
export function buildEvalTelemetry(
  report: EvalRunReport,
  deltaSummary?: EvalDeltaSummary | null
): EvalTelemetryModel {
  const trackMetaMap = new Map<string, EvalResolvedTrackMeta>();
  const trackItemsMap = new Map<string, EvalCheckedNoulItem[]>();
  const cellsByKey: Record<string, EvalTrackMomentCell> = {};

  for (const row of report.momentRows) {
    const cellGroups = new Map<string, EvalCheckedNoulItem[]>();
    for (const item of row.items) {
      const resolved = resolveEvalItemTrack(item);
      if (!trackMetaMap.has(resolved.trackId)) {
        trackMetaMap.set(resolved.trackId, resolved);
      }
      const trackList = trackItemsMap.get(resolved.trackId) ?? [];
      trackList.push(item);
      trackItemsMap.set(resolved.trackId, trackList);

      const cellList = cellGroups.get(resolved.trackId) ?? [];
      cellList.push(item);
      cellGroups.set(resolved.trackId, cellList);
    }

    for (const [trackId, cellItems] of cellGroups.entries()) {
      const activeProbs = cellItems
        .filter((it) => !it.muted && it.noul !== null)
        .map((it) => it.noul as number);
      const cellAvg = avg(activeProbs);
      const hasPass = activeProbs.some((v) => v >= 0.7);
      const hasFail = activeProbs.some((v) => v < 0.4);
      cellsByKey[makeTrackCellKey(trackId, row.momentNumber)] = {
        trackId,
        momentNumber: row.momentNumber,
        items: cellItems,
        totalCount: cellItems.length,
        activeCount: activeProbs.length,
        mutedCount: cellItems.filter((it) => it.muted).length,
        avgNoul: cellAvg,
        minNoul: activeProbs.length > 0 ? Math.min(...activeProbs) : null,
        maxNoul: activeProbs.length > 0 ? Math.max(...activeProbs) : null,
        band: cellAvg !== null ? classifyNoulProbability(cellAvg) : null,
        deltaAvgNoul: computeAvgItemDelta(cellItems, deltaSummary),
        hasBimodalSplit: hasPass && hasFail,
      };
    }
  }

  const sortedTrackMetas = Array.from(trackMetaMap.values()).sort((a, b) => {
    const diff = trackSortWeight(a) - trackSortWeight(b);
    if (diff !== 0) return diff;
    return a.label.localeCompare(b.label);
  });

  const tracks: EvalDynamicTrack[] = sortedTrackMetas.map((meta) => {
    const items = trackItemsMap.get(meta.trackId) ?? [];
    const activeItems = items.filter((it) => !it.muted && it.noul !== null);
    const activeProbs = activeItems.map((it) => it.noul as number);
    const trackAvg = avg(activeProbs);
    const passed = activeItems.filter((it) => it.band === 'pass').length;
    const partial = activeItems.filter((it) => it.band === 'partial').length;
    const failed = activeItems.filter((it) => it.band === 'fail').length;
    return {
      ...meta,
      totalCount: items.length,
      activeCount: activeItems.length,
      mutedCount: items.filter((it) => it.muted).length,
      passed,
      partial,
      failed,
      avgNoul: trackAvg,
      minNoul: activeProbs.length > 0 ? Math.min(...activeProbs) : null,
      maxNoul: activeProbs.length > 0 ? Math.max(...activeProbs) : null,
      stdDev: popStdDev(activeProbs, trackAvg),
      passRate: activeItems.length > 0 ? round4(passed / activeItems.length) : null,
      deltaAvgNoul: computeAvgItemDelta(items, deltaSummary),
    };
  });

  const stagingByGroup: Record<EvalStagingGroupId, EvalCheckedNoulItem[]> = {
    aesthetic: report.stagingItems.filter((it) => it.category === 'aesthetic'),
    logic: report.stagingItems.filter((it) => it.category === 'logic'),
    consistency: report.consistencyItems,
  };

  const stagingGroups: EvalStagingGroupSummary[] = (
    ['aesthetic', 'logic', 'consistency'] as const
  )
    .map((groupId) => {
      const items = stagingByGroup[groupId];
      const activeItems = items.filter((it) => !it.muted && it.noul !== null);
      const activeProbs = activeItems.map((it) => it.noul as number);
      return {
        id: groupId,
        items,
        totalCount: items.length,
        activeCount: activeItems.length,
        mutedCount: items.filter((it) => it.muted).length,
        passed: activeItems.filter((it) => it.band === 'pass').length,
        partial: activeItems.filter((it) => it.band === 'partial').length,
        failed: activeItems.filter((it) => it.band === 'fail').length,
        avgNoul: avg(activeProbs),
        minNoul: activeProbs.length > 0 ? Math.min(...activeProbs) : null,
        deltaAvgNoul: computeAvgItemDelta(items, deltaSummary),
      };
    })
    .filter((g) => g.totalCount > 0);

  const moments: EvalTemporalMomentPoint[] = report.momentRows.map((row) => {
    const activeItems = row.items.filter((it) => !it.muted && it.noul !== null);
    const activeProbs = activeItems.map((it) => it.noul as number);
    const baselineVals: number[] = [];
    if (deltaSummary) {
      for (const it of activeItems) {
        const d = deltaSummary.itemDeltas[it.key];
        if (typeof d === 'number' && Number.isFinite(d) && it.noul !== null) {
          baselineVals.push(Math.max(0, Math.min(1, it.noul - d)));
        }
      }
    }
    const rowAvg = avg(activeProbs);
    return {
      momentNumber: row.momentNumber,
      macroStateId: row.macroStateId,
      cameraLabel: row.cameraLabel,
      transition: row.transition,
      activeCount: activeItems.length,
      passed: activeItems.filter((it) => it.band === 'pass').length,
      partial: activeItems.filter((it) => it.band === 'partial').length,
      failed: activeItems.filter((it) => it.band === 'fail').length,
      avgNoul: rowAvg,
      minNoul: activeProbs.length > 0 ? Math.min(...activeProbs) : null,
      band: rowAvg !== null ? classifyNoulProbability(rowAvg) : null,
      deltaAvgNoul: computeAvgItemDelta(row.items, deltaSummary),
      baselineAvgNoul: avg(baselineVals),
    };
  });

  const activeMoments = moments.filter((m) => m.avgNoul !== null);
  let earlyAvg: number | null = null;
  let lateAvg: number | null = null;
  let driftDelta: number | null = null;
  if (activeMoments.length >= 2) {
    const splitIdx = Math.ceil(activeMoments.length / 2);
    earlyAvg = avg(activeMoments.slice(0, splitIdx).map((m) => m.avgNoul as number));
    lateAvg = avg(activeMoments.slice(splitIdx).map((m) => m.avgNoul as number));
    if (earlyAvg !== null && lateAvg !== null) {
      driftDelta = round4(lateAvg - earlyAvg);
    }
  }

  const slopePerMoment = computeOrdinaryLeastSquaresSlope(
    activeMoments.map((m, idx) => ({x: idx, y: m.avgNoul as number}))
  );

  const allItems = Object.values(report.allItemsByKey);
  const allActive = allItems.filter((it) => !it.muted && it.noul !== null);
  const allProbs = allActive.map((it) => it.noul as number);
  const allConfs = allActive
    .map((it) => it.confidence)
    .filter((c): c is number => c !== null && Number.isFinite(c));
  const meanNoul = avg(allProbs);
  const histogramBins = Array.from({length: 10}, () => 0);
  for (const p of allProbs) {
    const clamped = Math.max(0, Math.min(1, p));
    const binIdx = Math.min(9, Math.floor(clamped * 10));
    histogramBins[binIdx] += 1;
  }

  return {
    tracks,
    cellsByKey,
    stagingGroups,
    temporal: {
      moments,
      earlyAvg,
      lateAvg,
      driftDelta,
      slopePerMoment,
    },
    distribution: {
      totalActive: report.counts.totalActiveNoul,
      passed: report.counts.passed,
      partial: report.counts.partial,
      failed: report.counts.failed,
      muted: report.counts.muted,
      meanNoul,
      stdDevNoul: popStdDev(allProbs, meanNoul),
      meanModelConfidence: avg(allConfs),
      bimodalCellCount: Object.values(cellsByKey).filter((c) => c.hasBimodalSplit).length,
      histogramBins,
    },
  };
}
