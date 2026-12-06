import {
  parseDialogueModifiers,
  type AuteurDocument,
  type ExtractedMetadata,
  type SubStateNode,
} from '../../core/index.ts';
import {
  GRAPH_DIMENSIONS,
  mapSubStateKindToGraphDimension,
  type GraphDimension,
} from '../canvas/index.ts';
import {
  parseTimestampToSeconds,
  resolveMacroStateIntervals,
} from './timestampMath.ts';
import type {
  TimelineCursor,
  TimelineDialogueMetrics,
  TimelineGlobalPace,
  TimelineMacroStateColumn,
  TimelineModel,
  TimelinePaceLevel,
  TimelineShotChamber,
  TimelineSubStateItem,
} from './types.ts';

const COMFORTABLE_UTILIZATION_MAX = 0.85;
const BRISK_UTILIZATION_MAX = 1.1;

export function countSpokenWords(line: string): number {
  const tokens = line
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((t) => t.length > 0);
  return tokens.length;
}

export function formatTimelineClock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSecs = Math.floor(rem);
  const tenths = Math.floor((rem - wholeSecs) * 10 + 1e-6);
  const mm = String(mins).padStart(2, '0');
  const ss = String(wholeSecs).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}

function classifyPaceLevel(utilization: number): TimelinePaceLevel {
  if (utilization <= COMFORTABLE_UTILIZATION_MAX) return 'comfortable';
  if (utilization <= BRISK_UTILIZATION_MAX) return 'brisk';
  return 'tight';
}

function worsePace(
  a: TimelinePaceLevel | null,
  b: TimelinePaceLevel | null
): TimelinePaceLevel | null {
  const rank: Record<TimelinePaceLevel, number> = {
    comfortable: 1,
    brisk: 2,
    tight: 3,
  };
  if (!a) return b;
  if (!b) return a;
  return rank[a] >= rank[b] ? a : b;
}

function formatSubStateDisplay(node: SubStateNode): {
  displayLabel: string;
  previewText: string;
  fullText: string;
} {
  if (node.kind === 'camera' && node.camera) {
    const slotLabel = node.camera.slot ?? 'CAM';
    const desc = node.camera.descriptor.trim();
    return {
      displayLabel: slotLabel,
      previewText: desc || 'HOLD',
      fullText: desc || `${slotLabel} (HOLD)`,
    };
  }

  if (node.kind === 'dialogue' && node.dialogue) {
    const {speaker, verb, language, modifiers, line} = node.dialogue;
    const parsedMods = parseDialogueModifiers(modifiers);
    const metaParts: string[] = [];
    if (language) metaParts.push(language);
    if (parsedMods.extensions.length > 0) {
      metaParts.push(parsedMods.extensions.map((e) => `(${e})`).join(' '));
    }
    if (parsedMods.delivery.length > 0) {
      metaParts.push(`(${parsedMods.delivery.join(', ')})`);
    }
    const verbSuffix = verb && verb !== 'says' ? ` [${verb}]` : '';
    const prefix = metaParts.length > 0 ? `${metaParts.join(' ')} ` : '';
    return {
      displayLabel: `${speaker}${verbSuffix}`,
      previewText: `${prefix}“${line}”`,
      fullText: `${speaker}${verb && verb !== 'says' ? ` ${verb}` : ''}${
        metaParts.length > 0 ? ` ${metaParts.join(' ')}` : ''
      }: “${line}”`,
    };
  }

  if (node.kind === 'foley') {
    return {
      displayLabel: 'Foley',
      previewText: node.body,
      fullText: node.body,
    };
  }

  if (node.kind === 'score') {
    return {
      displayLabel: 'Score',
      previewText: node.body,
      fullText: node.body,
    };
  }

  if (node.kind === 'onscreen_text') {
    return {
      displayLabel: 'Title',
      previewText: node.body,
      fullText: node.body,
    };
  }

  const tag = node.tag ? node.tag.trim() : '';
  const body = node.body.trim() || node.raw;
  return {
    displayLabel: tag || 'Note',
    previewText: body,
    fullText: tag ? `[${tag}] ${body}` : body,
  };
}

function getCascadeWeight(node: SubStateNode): number {
  if (node.kind === 'dialogue' && node.dialogue) {
    const words = countSpokenWords(node.dialogue.line);
    return Math.min(4.5, Math.max(1.2, words / 3));
  }
  return 1;
}

function distributeCascadeFractions(
  nodes: readonly SubStateNode[],
  colStartSec: number,
  colDurationSec: number
): Array<{startFrac: number; endFrac: number; anchoredSec?: number}> {
  if (nodes.length === 0) return [];
  const safeDur = Math.max(0.05, colDurationSec);

  // Check for explicit mid-line [AT ...] anchors inside cascade Sub-States
  const anchors: Array<{idx: number; frac: number; sec: number}> = [];
  nodes.forEach((node, idx) => {
    if (!node.timestamp) return;
    const parsed = parseTimestampToSeconds(node.timestamp);
    if (!parsed) return;
    const rawFrac = (parsed.startSec - colStartSec) / safeDur;
    const clampedFrac = Math.min(0.92, Math.max(0, rawFrac));
    anchors.push({idx, frac: clampedFrac, sec: parsed.startSec});
  });

  if (anchors.length === 0) {
    const weights = nodes.map(getCascadeWeight);
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
    let cursor = 0;
    return weights.map((w) => {
      const startFrac = cursor;
      const endFrac = cursor + w / totalWeight;
      cursor = endFrac;
      return {startFrac, endFrac};
    });
  }

  // Partition cascade nodes by anchored indices so explicit [AT] pins hold their place
  const result: Array<{startFrac: number; endFrac: number; anchoredSec?: number}> = new Array(
    nodes.length
  );

  let prevIdx = 0;
  let prevFrac = 0;

  for (const anchor of anchors) {
    const targetFrac = Math.max(prevFrac, anchor.frac);
    const beforeCount = anchor.idx - prevIdx;
    if (beforeCount > 0) {
      const segmentSpan = Math.max(0.04, targetFrac - prevFrac);
      const weights = nodes.slice(prevIdx, anchor.idx).map(getCascadeWeight);
      const sum = weights.reduce((a, b) => a + b, 0) || 1;
      let cursor = prevFrac;
      for (let k = 0; k < beforeCount; k++) {
        const end = cursor + (weights[k] / sum) * segmentSpan;
        result[prevIdx + k] = {startFrac: cursor, endFrac: end};
        cursor = end;
      }
    }
    prevIdx = anchor.idx;
    prevFrac = targetFrac;
  }

  // Remaining nodes from last anchor (or prevIdx) to end
  const tailCount = nodes.length - prevIdx;
  if (tailCount > 0) {
    const segmentSpan = Math.max(0.05, 1 - prevFrac);
    const weights = nodes.slice(prevIdx).map(getCascadeWeight);
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = prevFrac;
    for (let k = 0; k < tailCount; k++) {
      const idx = prevIdx + k;
      const end = k === tailCount - 1 ? 1 : cursor + (weights[k] / sum) * segmentSpan;
      const anchorMatch = anchors.find((a) => a.idx === idx);
      result[idx] = {
        startFrac: cursor,
        endFrac: end,
        ...(anchorMatch ? {anchoredSec: anchorMatch.sec} : {}),
      };
      cursor = end;
    }
  }

  return result;
}

export function buildTimelineModel(
  doc: AuteurDocument,
  metadata: ExtractedMetadata,
  options: {targetDurationSec: number | null; wpmBaseline: number}
): TimelineModel {
  const beats = doc.execution?.beats ?? [];
  const safeWpm = Math.max(60, Math.min(320, options.wpmBaseline || 150));
  const resolved = resolveMacroStateIntervals(beats, options.targetDurationSec);

  const linkByBeatIndex = new Map(metadata.beatLinks.map((link) => [link.beatIndex, link]));
  const presentDimensions = new Set<GraphDimension>();

  let totalWords = 0;
  let tightDialogueCount = 0;
  let briskDialogueCount = 0;
  let worstAnyDialogue: TimelinePaceLevel | null = null;

  const macroStates: TimelineMacroStateColumn[] = beats.map((beat, idx) => {
    const interval = resolved.intervals[idx];
    const link = linkByBeatIndex.get(beat.index);

    const cameraNodes: SubStateNode[] = [];
    const cascadeNodes: SubStateNode[] = [];

    for (const sub of beat.subStates) {
      const dim = mapSubStateKindToGraphDimension(sub.kind, sub.tag);
      presentDimensions.add(dim);
      if (dim === 'camera') {
        cameraNodes.push(sub);
      } else {
        cascadeNodes.push(sub);
      }
    }

    const cameraSubStates: TimelineSubStateItem[] = cameraNodes.map((sub) => {
      const formatted = formatSubStateDisplay(sub);
      return {
        id: `${beat.id}-ss-${sub.index}`,
        macroStateIndex: beat.index,
        subStateIndex: sub.index,
        dimension: 'camera',
        kind: sub.kind,
        tag: sub.tag,
        displayLabel: formatted.displayLabel,
        previewText: formatted.previewText,
        fullText: formatted.fullText,
        raw: sub.raw,
        startSec: interval.startSec,
        endSec: interval.endSec,
        startFrac: 0,
        endFrac: 1,
      };
    });

    const fracs = distributeCascadeFractions(
      cascadeNodes,
      interval.startSec,
      interval.durationSec
    );

    let worstColPace: TimelinePaceLevel | null = null;

    const cascadeSubStates: TimelineSubStateItem[] = cascadeNodes.map((sub, cIdx) => {
      const dim = mapSubStateKindToGraphDimension(sub.kind, sub.tag);
      const formatted = formatSubStateDisplay(sub);
      const frac = fracs[cIdx] ?? {startFrac: 0, endFrac: 1};
      const startSec = interval.startSec + frac.startFrac * interval.durationSec;
      const endSec = interval.startSec + frac.endFrac * interval.durationSec;

      let dialogueMetrics: TimelineDialogueMetrics | undefined;
      if (sub.kind === 'dialogue' && sub.dialogue) {
        const wordCount = countSpokenWords(sub.dialogue.line);
        totalWords += wordCount;
        const allocatedSec = Math.max(0.05, endSec - startSec);
        const estimatedSec = wordCount / (safeWpm / 60);
        const impliedWpm = Math.round((wordCount / allocatedSec) * 60);
        const utilization = estimatedSec / allocatedSec;
        const paceLevel = classifyPaceLevel(utilization);
        const overhangSec = Math.max(0, startSec + estimatedSec - interval.endSec);

        if (paceLevel === 'tight') tightDialogueCount += 1;
        if (paceLevel === 'brisk') briskDialogueCount += 1;
        worstColPace = worsePace(worstColPace, paceLevel);
        worstAnyDialogue = worsePace(worstAnyDialogue, paceLevel);

        dialogueMetrics = {
          wordCount,
          estimatedSec,
          allocatedSec,
          impliedWpm,
          utilization,
          overhangSec,
          paceLevel,
        };
      }

      return {
        id: `${beat.id}-ss-${sub.index}`,
        macroStateIndex: beat.index,
        subStateIndex: sub.index,
        dimension: dim,
        kind: sub.kind,
        tag: sub.tag,
        displayLabel: formatted.displayLabel,
        previewText: formatted.previewText,
        fullText: formatted.fullText,
        raw: sub.raw,
        startSec,
        endSec,
        startFrac: frac.startFrac,
        endFrac: frac.endFrac,
        ...(frac.anchoredSec !== undefined ? {anchoredSec: frac.anchoredSec} : {}),
        ...(dialogueMetrics ? {dialogueMetrics} : {}),
      };
    });

    return {
      id: beat.id,
      beatIndex: beat.index,
      rawLine: beat.raw,
      startSec: interval.startSec,
      endSec: interval.endSec,
      durationSec: interval.durationSec,
      timeSource: interval.timeSource,
      ...(beat.timestamp ? {timestampLabel: beat.timestamp} : {}),
      cameraSlot: link?.slot ?? null,
      cameraDescriptor: link?.descriptor ?? '',
      cameraTransition: link?.transition ?? 'NONE',
      isCutFromPrevious: link?.isCutFromPrevious ?? false,
      connectsFromPrevious: link?.connectsFromPrevious ?? false,
      cameraSubStates,
      cascadeSubStates,
      worstDialoguePace: worstColPace,
    };
  });

  // Group contiguous HOLD runs of >= 2 Macro-States into Shot Chambers
  const shotChambers: TimelineShotChamber[] = [];
  let chamberStartIdx: number | null = null;
  for (let i = 0; i < macroStates.length; i++) {
    const curr = macroStates[i];
    const next = macroStates[i + 1];
    const nextContinues =
      Boolean(next) &&
      curr.cameraSlot !== null &&
      next.cameraSlot === curr.cameraSlot &&
      next.connectsFromPrevious;

    if (chamberStartIdx === null && nextContinues) {
      chamberStartIdx = i;
    } else if (chamberStartIdx !== null && !nextContinues) {
      const startCol = macroStates[chamberStartIdx];
      shotChambers.push({
        id: `chamber-${startCol.beatIndex}-${curr.beatIndex}`,
        slot: startCol.cameraSlot!,
        startBeatIndex: startCol.beatIndex,
        endBeatIndex: curr.beatIndex,
        startSec: startCol.startSec,
        endSec: curr.endSec,
      });
      chamberStartIdx = null;
    }
  }

  const activeTracks = GRAPH_DIMENSIONS.filter((dim) => presentDimensions.has(dim));

  // Cut cadence & global pace calculation
  let shotCount = macroStates.length > 0 ? 1 : 0;
  let cutCount = 0;
  for (let i = 1; i < macroStates.length; i++) {
    if (macroStates[i].isCutFromPrevious) {
      cutCount += 1;
      shotCount += 1;
    }
  }
  const avgSecondsPerShot =
    shotCount > 0 ? resolved.totalDurationSec / shotCount : resolved.totalDurationSec;

  const overallWpm =
    resolved.totalDurationSec > 0
      ? (totalWords / resolved.totalDurationSec) * 60
      : 0;

  let globalLevel: TimelinePaceLevel = 'comfortable';
  if (tightDialogueCount > 0 || (cutCount > 0 && avgSecondsPerShot < 1.2)) {
    globalLevel = 'tight';
  } else if (
    briskDialogueCount > 0 ||
    overallWpm > safeWpm * 0.9 ||
    worstAnyDialogue === 'brisk'
  ) {
    globalLevel = 'brisk';
  }

  const globalPace: TimelineGlobalPace = {
    level: globalLevel,
    totalWords,
    avgSecondsPerShot,
    cutCount,
    tightDialogueCount,
    briskDialogueCount,
  };

  return {
    clockMode: resolved.clockMode,
    scriptedDurationSec: resolved.scriptedDurationSec,
    totalDurationSec: resolved.totalDurationSec,
    isScaledFromScript: resolved.isScaledFromScript,
    wpmBaseline: safeWpm,
    activeTracks,
    macroStates,
    shotChambers,
    gaps: resolved.gaps,
    globalPace,
  };
}

/**
 * Resolves which Macro-State column and Sub-State card is active under `timeSec`.
 */
export function findActiveTimelineCursor(
  model: TimelineModel,
  timeSec: number
): TimelineCursor {
  if (model.macroStates.length === 0) {
    return {beatIndex: null, activeSubStateId: null};
  }

  const t = Math.max(0, Math.min(timeSec, model.totalDurationSec));
  let activeCol =
    model.macroStates.find((col) => t >= col.startSec - 1e-4 && t <= col.endSec + 1e-4) ?? null;

  // If playhead sits inside an unscripted gap, snap focus to the closest preceding state (or first)
  if (!activeCol) {
    for (let i = model.macroStates.length - 1; i >= 0; i--) {
      if (t >= model.macroStates[i].startSec) {
        activeCol = model.macroStates[i];
        break;
      }
    }
    if (!activeCol) activeCol = model.macroStates[0];
  }

  const activeCascade =
    activeCol.cascadeSubStates.find(
      (ss) => t >= ss.startSec - 1e-4 && t <= ss.endSec + 1e-4
    ) ??
    activeCol.cascadeSubStates[activeCol.cascadeSubStates.length - 1] ??
    activeCol.cameraSubStates[0] ??
    null;

  return {
    beatIndex: activeCol.beatIndex,
    activeSubStateId: activeCascade?.id ?? null,
  };
}
