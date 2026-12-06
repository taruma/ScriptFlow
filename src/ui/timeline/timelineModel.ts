import {
  parseDialogueModifiers,
  type AuteurDocument,
  type ExtractedMetadata,
  type SubStateNode,
} from '../../core/index.ts';
import {
  mapSubStateKindToGraphDimension,
  type GraphDimension,
} from '../canvas/index.ts';
import {
  parseTimestampToSeconds,
  resolveMacroStateIntervals,
} from './timestampMath.ts';
import type {
  TimelineCursor,
  TimelineDialogueDisplay,
  TimelineDialogueMetrics,
  TimelineGlobalPace,
  TimelineMacroStateColumn,
  TimelineModel,
  TimelinePaceLevel,
  TimelineShotChamber,
  TimelineSpacingMode,
  TimelineSubStateItem,
  TimelineTrackGroup,
} from './types.ts';

const VISUAL_DIMENSION_ORDER: readonly GraphDimension[] = [
  'camera',
  'block',
  'action',
  'light_vfx',
  'onscreen_text',
  'other',
];

const AUDIO_DIMENSION_ORDER: readonly GraphDimension[] = ['dialogue', 'foley', 'score'];

const AUDIO_DIMENSION_SET = new Set<GraphDimension>(AUDIO_DIMENSION_ORDER);

// Conversational film dialogue comfortably spans up to ~158 WPM on a 150 WPM baseline
const COMFORTABLE_UTILIZATION_MAX = 1.05;
const BRISK_UTILIZATION_MAX = 1.3;

export function getTrackGroupForDimension(dim: GraphDimension): TimelineTrackGroup {
  return AUDIO_DIMENSION_SET.has(dim) ? 'audio' : 'visual';
}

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
  cleanBody: string;
  dialogueDisplay?: TimelineDialogueDisplay;
} {
  if (node.kind === 'camera' && node.camera) {
    const slotLabel = node.camera.slot ?? 'CAM';
    const desc = node.camera.descriptor.trim();
    return {
      displayLabel: slotLabel,
      previewText: desc || 'HOLD',
      fullText: desc || `${slotLabel} (HOLD)`,
      cleanBody: desc || 'HOLD',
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
    return {
      displayLabel: `${speaker}${verbSuffix}`,
      previewText: `“${line}”`,
      fullText: `${speaker}${verb && verb !== 'says' ? ` ${verb}` : ''}${
        metaParts.length > 0 ? ` ${metaParts.join(' ')}` : ''
      }: “${line}”`,
      cleanBody: line,
      dialogueDisplay: {
        speaker,
        ...(verb ? {verb} : {}),
        ...(language ? {language} : {}),
        extensions: parsedMods.extensions,
        delivery: parsedMods.delivery,
        line,
      },
    };
  }

  if (node.kind === 'foley') {
    return {
      displayLabel: 'Foley',
      previewText: node.body,
      fullText: node.body,
      cleanBody: node.body,
    };
  }

  if (node.kind === 'score') {
    return {
      displayLabel: 'Score',
      previewText: node.body,
      fullText: node.body,
      cleanBody: node.body,
    };
  }

  if (node.kind === 'onscreen_text') {
    return {
      displayLabel: 'Title',
      previewText: node.body,
      fullText: node.body,
      cleanBody: node.body,
    };
  }

  const tag = node.tag ? node.tag.trim() : '';
  const body = node.body.trim() || node.raw;
  return {
    displayLabel: tag || 'Note',
    previewText: body,
    fullText: tag ? `[${tag}] ${body}` : body,
    cleanBody: body,
  };
}

interface FractionSlot {
  startFrac: number;
  endFrac: number;
  anchoredSec?: number;
}

function distributeWeightedFractions(
  nodes: readonly SubStateNode[],
  weights: readonly number[],
  colStartSec: number,
  colDurationSec: number
): FractionSlot[] {
  if (nodes.length === 0) return [];
  const safeDur = Math.max(0.05, colDurationSec);

  const anchors: Array<{idx: number; frac: number; sec: number}> = [];
  nodes.forEach((node, idx) => {
    if (!node.timestamp) return;
    const parsed = parseTimestampToSeconds(node.timestamp);
    if (!parsed) return;
    const rawFrac = (parsed.startSec - colStartSec) / safeDur;
    anchors.push({
      idx,
      frac: Math.min(0.92, Math.max(0, rawFrac)),
      sec: parsed.startSec,
    });
  });

  if (anchors.length === 0) {
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
    let cursor = 0;
    return weights.map((w, i) => {
      const startFrac = cursor;
      const endFrac = i === weights.length - 1 ? 1 : cursor + w / totalWeight;
      cursor = endFrac;
      return {startFrac, endFrac};
    });
  }

  const result: FractionSlot[] = new Array(nodes.length);
  let prevIdx = 0;
  let prevFrac = 0;

  for (const anchor of anchors) {
    const targetFrac = Math.max(prevFrac, anchor.frac);
    const beforeCount = anchor.idx - prevIdx;
    if (beforeCount > 0) {
      const span = Math.max(0.04, targetFrac - prevFrac);
      const sliceWeights = weights.slice(prevIdx, anchor.idx);
      const sum = sliceWeights.reduce((a, b) => a + b, 0) || 1;
      let cursor = prevFrac;
      for (let k = 0; k < beforeCount; k++) {
        const end = cursor + (sliceWeights[k] / sum) * span;
        result[prevIdx + k] = {startFrac: cursor, endFrac: end};
        cursor = end;
      }
    }
    prevIdx = anchor.idx;
    prevFrac = targetFrac;
  }

  const tailCount = nodes.length - prevIdx;
  if (tailCount > 0) {
    const span = Math.max(0.05, 1 - prevFrac);
    const sliceWeights = weights.slice(prevIdx);
    const sum = sliceWeights.reduce((a, b) => a + b, 0) || 1;
    let cursor = prevFrac;
    for (let k = 0; k < tailCount; k++) {
      const idx = prevIdx + k;
      const end = k === tailCount - 1 ? 1 : cursor + (sliceWeights[k] / sum) * span;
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

/**
 * Computes parallel Visual track fractions aligned with paired `{Dialogue}` turns
 * when `[ACT]`/`[BLOCK]`/`[LIGHT]` precede speech, or evenly when no dialogue exists.
 */
function allocateParallelVisualFractions(
  allNonCamNodes: readonly SubStateNode[],
  dialogueSlotBySubIndex: ReadonlyMap<number, FractionSlot>,
  colStartSec: number,
  colDurationSec: number
): Map<number, FractionSlot> {
  const visualNodes = allNonCamNodes.filter(
    (node) => getTrackGroupForDimension(mapSubStateKindToGraphDimension(node.kind, node.tag)) === 'visual'
  );
  const slotBySubIndex = new Map<number, FractionSlot>();
  if (visualNodes.length === 0) return slotBySubIndex;

  if (dialogueSlotBySubIndex.size === 0) {
    const fracs = distributeWeightedFractions(
      visualNodes,
      visualNodes.map(() => 1),
      colStartSec,
      colDurationSec
    );
    visualNodes.forEach((node, idx) => {
      slotBySubIndex.set(node.index, fracs[idx]);
    });
    return slotBySubIndex;
  }

  // Pair each visual node with the next dialogue node in sequence (or trailing tail)
  const totalNonCam = allNonCamNodes.length;
  const pairedGroups = new Map<string, SubStateNode[]>();
  const groupWindows = new Map<string, {startFrac: number; endFrac: number}>();

  let lastDialogueEnd = 0;
  for (let i = 0; i < totalNonCam; i++) {
    const node = allNonCamNodes[i];
    const dim = mapSubStateKindToGraphDimension(node.kind, node.tag);
    if (getTrackGroupForDimension(dim) !== 'visual') {
      const dSlot = dialogueSlotBySubIndex.get(node.index);
      if (dSlot) {
        lastDialogueEnd = Math.max(lastDialogueEnd, dSlot.endFrac);
      }
      continue;
    }

    // Look forward for the next dialogue node before any trailing end
    let nextDialogue: SubStateNode | null = null;
    for (let j = i + 1; j < totalNonCam; j++) {
      if (dialogueSlotBySubIndex.has(allNonCamNodes[j].index)) {
        nextDialogue = allNonCamNodes[j];
        break;
      }
    }

    const groupKey = nextDialogue ? `dial-${nextDialogue.index}` : 'tail';
    const list = pairedGroups.get(groupKey) ?? [];
    list.push(node);
    pairedGroups.set(groupKey, list);

    if (!groupWindows.has(groupKey)) {
      if (nextDialogue) {
        const dSlot = dialogueSlotBySubIndex.get(nextDialogue.index)!;
        groupWindows.set(groupKey, {startFrac: dSlot.startFrac, endFrac: dSlot.endFrac});
      } else {
        const tailStart = Math.min(0.84, Math.max(0.6, lastDialogueEnd - 0.14));
        groupWindows.set(groupKey, {startFrac: tailStart, endFrac: 1});
      }
    }
  }

  // If a trailing visual group shares the end of the last dialogue, pull the last dialogue's
  // visual end slightly inward so visual cards sit side-by-side without overlapping.
  if (pairedGroups.has('tail')) {
    const tailWin = groupWindows.get('tail')!;
    for (const [key, win] of groupWindows.entries()) {
      if (key !== 'tail' && win.endFrac > tailWin.startFrac) {
        win.endFrac = Math.max(win.startFrac + 0.08, tailWin.startFrac);
      }
    }
  }

  const safeDur = Math.max(0.05, colDurationSec);
  for (const [key, groupNodes] of pairedGroups.entries()) {
    const win = groupWindows.get(key)!;
    const span = Math.max(0.08, win.endFrac - win.startFrac);
    const step = span / groupNodes.length;
    groupNodes.forEach((node, idx) => {
      if (node.timestamp) {
        const parsed = parseTimestampToSeconds(node.timestamp);
        if (parsed) {
          const anchorFrac = Math.min(0.92, Math.max(0, (parsed.startSec - colStartSec) / safeDur));
          slotBySubIndex.set(node.index, {
            startFrac: anchorFrac,
            endFrac: Math.min(1, anchorFrac + Math.max(0.12, step)),
            anchoredSec: parsed.startSec,
          });
          return;
        }
      }
      const startFrac = win.startFrac + idx * step;
      const endFrac = idx === groupNodes.length - 1 ? win.endFrac : startFrac + step;
      slotBySubIndex.set(node.index, {startFrac, endFrac});
    });
  }

  return slotBySubIndex;
}

export function buildTimelineModel(
  doc: AuteurDocument,
  metadata: ExtractedMetadata,
  options: {
    targetDurationSec: number | null;
    wpmBaseline: number;
    spacingMode?: TimelineSpacingMode;
  }
): TimelineModel {
  const beats = doc.execution?.beats ?? [];
  const safeWpm = Math.max(60, Math.min(320, options.wpmBaseline || 150));
  const spacingMode: TimelineSpacingMode = options.spacingMode ?? 'natural';
  const resolved = resolveMacroStateIntervals(beats, options.targetDurationSec, {
    spacingMode,
    wpmBaseline: safeWpm,
  });

  const linkByBeatIndex = new Map(metadata.beatLinks.map((link) => [link.beatIndex, link]));
  const presentDimensions = new Set<GraphDimension>();

  let totalWords = 0;
  let comfortableDialogueCount = 0;
  let tightDialogueCount = 0;
  let briskDialogueCount = 0;
  let visualSubStateCount = 0;
  let audioSubStateCount = 0;
  let worstAnyDialogue: TimelinePaceLevel | null = null;

  const macroStates: TimelineMacroStateColumn[] = beats.map((beat, idx) => {
    const interval = resolved.intervals[idx];
    const link = linkByBeatIndex.get(beat.index);

    const cameraNodes: SubStateNode[] = [];
    const nonCamNodes: SubStateNode[] = [];

    for (const sub of beat.subStates) {
      const dim = mapSubStateKindToGraphDimension(sub.kind, sub.tag);
      presentDimensions.add(dim);
      if (dim === 'camera') {
        cameraNodes.push(sub);
      } else {
        nonCamNodes.push(sub);
      }
    }

    const cameraSubStates: TimelineSubStateItem[] = cameraNodes.map((sub) => {
      const formatted = formatSubStateDisplay(sub);
      return {
        id: `${beat.id}-ss-${sub.index}`,
        macroStateIndex: beat.index,
        subStateIndex: sub.index,
        dimension: 'camera',
        trackGroup: 'visual',
        kind: sub.kind,
        tag: sub.tag,
        displayLabel: formatted.displayLabel,
        previewText: formatted.previewText,
        fullText: formatted.fullText,
        cleanBody: formatted.cleanBody,
        raw: sub.raw,
        startSec: interval.startSec,
        endSec: interval.endSec,
        startFrac: 0,
        endFrac: 1,
      };
    });

    // 1. Allocate Audio Sub-States independently of Visual Sub-States
    const dialogueNodes = nonCamNodes.filter((n) => n.kind === 'dialogue');
    const foleyNodes = nonCamNodes.filter((n) => n.kind === 'foley');
    const scoreNodes = nonCamNodes.filter((n) => n.kind === 'score');

    const dialogueFracs = distributeWeightedFractions(
      dialogueNodes,
      dialogueNodes.map((n) => (n.dialogue ? Math.max(1, countSpokenWords(n.dialogue.line)) + 1.5 : 1)),
      interval.startSec,
      interval.durationSec
    );
    const dialogueSlotBySubIndex = new Map<number, FractionSlot>();
    dialogueNodes.forEach((n, i) => {
      dialogueSlotBySubIndex.set(n.index, dialogueFracs[i]);
    });

    const foleySlotBySubIndex = new Map<number, FractionSlot>();
    if (foleyNodes.length > 0) {
      const safeDur = Math.max(0.05, interval.durationSec);
      const totalNonCam = Math.max(1, nonCamNodes.length);
      foleyNodes.forEach((n, fIdx) => {
        if (n.timestamp) {
          const parsed = parseTimestampToSeconds(n.timestamp);
          if (parsed) {
            const frac = Math.min(0.92, Math.max(0, (parsed.startSec - interval.startSec) / safeDur));
            foleySlotBySubIndex.set(n.index, {
              startFrac: frac,
              endFrac: Math.min(1, frac + Math.max(0.18, 1 / foleyNodes.length)),
              anchoredSec: parsed.startSec,
            });
            return;
          }
        }
        const pos = nonCamNodes.findIndex((entry) => entry.index === n.index);
        const startFrac = Math.min(0.75, Math.max(0, pos / totalNonCam));
        const endFrac =
          fIdx === foleyNodes.length - 1
            ? Math.min(1, Math.max(startFrac + 0.24, (pos + 1) / totalNonCam))
            : Math.min(1, startFrac + 1 / Math.max(2, foleyNodes.length));
        foleySlotBySubIndex.set(n.index, {startFrac, endFrac});
      });
    }

    const scoreSlotBySubIndex = new Map<number, FractionSlot>();
    if (scoreNodes.length > 0) {
      const scoreFracs = distributeWeightedFractions(
        scoreNodes,
        scoreNodes.map(() => 1),
        interval.startSec,
        interval.durationSec
      );
      scoreNodes.forEach((n, i) => {
        scoreSlotBySubIndex.set(n.index, scoreFracs[i]);
      });
    }

    // 2. Allocate Visual Sub-States in parallel with Audio
    const visualSlotBySubIndex = allocateParallelVisualFractions(
      nonCamNodes,
      dialogueSlotBySubIndex,
      interval.startSec,
      interval.durationSec
    );

    let worstColPace: TimelinePaceLevel | null = null;
    const visualSubStates: TimelineSubStateItem[] = [];
    const audioSubStates: TimelineSubStateItem[] = [];

    const cascadeSubStates: TimelineSubStateItem[] = nonCamNodes.map((sub) => {
      const dim = mapSubStateKindToGraphDimension(sub.kind, sub.tag);
      const trackGroup = getTrackGroupForDimension(dim);
      const formatted = formatSubStateDisplay(sub);

      const slot =
        dialogueSlotBySubIndex.get(sub.index) ??
        foleySlotBySubIndex.get(sub.index) ??
        scoreSlotBySubIndex.get(sub.index) ??
        visualSlotBySubIndex.get(sub.index) ?? {startFrac: 0, endFrac: 1};

      const startSec = interval.startSec + slot.startFrac * interval.durationSec;
      const endSec = interval.startSec + slot.endFrac * interval.durationSec;

      let dialogueMetrics: TimelineDialogueMetrics | undefined;
      if (sub.kind === 'dialogue' && sub.dialogue) {
        const wordCount = countSpokenWords(sub.dialogue.line);
        totalWords += wordCount;
        const allocatedSec = Math.max(0.05, endSec - startSec);
        const estimatedSec = wordCount / (safeWpm / 60);
        const impliedWpm = Math.round((wordCount / allocatedSec) * 60);
        const utilization = estimatedSec / allocatedSec;
        const paceLevel = classifyPaceLevel(utilization);
        const overhangSec = Math.max(0, estimatedSec - allocatedSec);

        if (paceLevel === 'comfortable') comfortableDialogueCount += 1;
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

      const item: TimelineSubStateItem = {
        id: `${beat.id}-ss-${sub.index}`,
        macroStateIndex: beat.index,
        subStateIndex: sub.index,
        dimension: dim,
        trackGroup,
        kind: sub.kind,
        tag: sub.tag,
        displayLabel: formatted.displayLabel,
        previewText: formatted.previewText,
        fullText: formatted.fullText,
        cleanBody: formatted.cleanBody,
        ...(formatted.dialogueDisplay ? {dialogueDisplay: formatted.dialogueDisplay} : {}),
        raw: sub.raw,
        startSec,
        endSec,
        startFrac: slot.startFrac,
        endFrac: slot.endFrac,
        ...(slot.anchoredSec !== undefined ? {anchoredSec: slot.anchoredSec} : {}),
        ...(dialogueMetrics ? {dialogueMetrics} : {}),
      };

      if (trackGroup === 'audio') {
        audioSubStates.push(item);
        audioSubStateCount += 1;
      } else {
        visualSubStates.push(item);
        visualSubStateCount += 1;
      }

      return item;
    });

    visualSubStateCount += cameraSubStates.length;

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
      visualSubStates,
      audioSubStates,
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

  const visualTracks = VISUAL_DIMENSION_ORDER.filter((dim) => presentDimensions.has(dim));
  const audioTracks = AUDIO_DIMENSION_ORDER.filter((dim) => presentDimensions.has(dim));
  const activeTracks = [...visualTracks, ...audioTracks];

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
    resolved.totalDurationSec > 0 ? (totalWords / resolved.totalDurationSec) * 60 : 0;

  let globalLevel: TimelinePaceLevel = 'comfortable';
  if (tightDialogueCount > 0 || (cutCount > 0 && avgSecondsPerShot < 1.2)) {
    globalLevel = 'tight';
  } else if (
    briskDialogueCount > 0 ||
    overallWpm > safeWpm * 1.05 ||
    worstAnyDialogue === 'brisk'
  ) {
    globalLevel = 'brisk';
  }

  const globalPace: TimelineGlobalPace = {
    level: globalLevel,
    totalWords,
    overallWpm: Math.round(overallWpm),
    avgSecondsPerShot,
    shotCount,
    cutCount,
    comfortableDialogueCount,
    briskDialogueCount,
    tightDialogueCount,
    visualSubStateCount,
    audioSubStateCount,
  };

  return {
    clockMode: resolved.clockMode,
    spacingMode,
    scriptedDurationSec: resolved.scriptedDurationSec,
    autoDurationSec: resolved.autoDurationSec,
    isAutoDuration: resolved.isAutoDuration,
    totalDurationSec: resolved.totalDurationSec,
    isScaledFromScript: resolved.isScaledFromScript,
    wpmBaseline: safeWpm,
    visualTracks,
    audioTracks,
    activeTracks,
    macroStates,
    shotChambers,
    gaps: resolved.gaps,
    globalPace,
  };
}

/**
 * Resolves the active Macro-State and ALL simultaneously active Sub-States across
 * parallel Visual and Audio tracks under `timeSec`.
 */
export function findActiveTimelineCursor(
  model: TimelineModel,
  timeSec: number
): TimelineCursor {
  if (model.macroStates.length === 0) {
    return {beatIndex: null, activeSubStateIds: [], activeSubStateId: null};
  }

  const t = Math.max(0, Math.min(timeSec, model.totalDurationSec));
  let activeCol =
    model.macroStates.find((col, idx) => {
      const isLast = idx === model.macroStates.length - 1;
      return (
        t >= col.startSec - 1e-4 &&
        (isLast ? t <= col.endSec + 1e-4 : t < col.endSec - 1e-4)
      );
    }) ?? null;

  if (!activeCol) {
    for (let i = model.macroStates.length - 1; i >= 0; i--) {
      if (t >= model.macroStates[i].startSec - 1e-4) {
        activeCol = model.macroStates[i];
        break;
      }
    }
    if (!activeCol) activeCol = model.macroStates[0];
  }

  const matchesHalfOpen = (ss: TimelineSubStateItem) => {
    const isAtColEnd = Math.abs(ss.endSec - activeCol!.endSec) < 1e-4;
    return (
      t >= ss.startSec - 1e-4 &&
      (isAtColEnd ? t <= ss.endSec + 1e-4 : t < ss.endSec - 1e-4)
    );
  };

  const activeAudio = activeCol.audioSubStates.filter(matchesHalfOpen);
  const activeVisual = activeCol.visualSubStates.filter(matchesHalfOpen);

  const activeSubStateIds = [
    ...activeAudio.map((s) => s.id),
    ...activeVisual.map((s) => s.id),
  ];

  if (activeSubStateIds.length === 0 && activeCol.cameraSubStates[0]) {
    activeSubStateIds.push(activeCol.cameraSubStates[0].id);
  }

  return {
    beatIndex: activeCol.beatIndex,
    activeSubStateIds,
    activeSubStateId: activeSubStateIds[0] ?? null,
  };
}
