import type {GraphDimension} from '../canvas/index.ts';
import type {TimelineMacroStateColumn, TimelineSubStateItem} from './types.ts';

export interface SpeakerColorPalette {
  dot: string;
  accentBorder: string;
  surface: string;
  text: string;
}

/**
 * Curated 8-color non-alert palette for distinguishing multiple characters
 * across Dialogue clips and Outline badges without clashing with amber/red Pace warnings.
 */
export const SPEAKER_COLOR_PALETTE: readonly SpeakerColorPalette[] = [
  {
    dot: 'bg-indigo-500',
    accentBorder: 'border-l-indigo-500',
    surface: 'border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/16',
    text: 'text-indigo-800 dark:text-indigo-200',
  },
  {
    dot: 'bg-teal-500',
    accentBorder: 'border-l-teal-500',
    surface: 'border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/16',
    text: 'text-teal-800 dark:text-teal-200',
  },
  {
    dot: 'bg-violet-500',
    accentBorder: 'border-l-violet-500',
    surface: 'border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/16',
    text: 'text-violet-800 dark:text-violet-200',
  },
  {
    dot: 'bg-sky-500',
    accentBorder: 'border-l-sky-500',
    surface: 'border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/16',
    text: 'text-sky-800 dark:text-sky-200',
  },
  {
    dot: 'bg-cyan-500',
    accentBorder: 'border-l-cyan-500',
    surface: 'border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/16',
    text: 'text-cyan-800 dark:text-cyan-200',
  },
  {
    dot: 'bg-fuchsia-500',
    accentBorder: 'border-l-fuchsia-500',
    surface: 'border-fuchsia-500/30 bg-fuchsia-500/10 hover:bg-fuchsia-500/16',
    text: 'text-fuchsia-800 dark:text-fuchsia-200',
  },
  {
    dot: 'bg-emerald-500',
    accentBorder: 'border-l-emerald-500',
    surface: 'border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/16',
    text: 'text-emerald-800 dark:text-emerald-200',
  },
  {
    dot: 'bg-slate-500',
    accentBorder: 'border-l-slate-500',
    surface: 'border-slate-500/30 bg-slate-500/10 hover:bg-slate-500/16',
    text: 'text-slate-700 dark:text-slate-200',
  },
] as const;

export function buildSpeakerColorMap(
  macroStates: readonly TimelineMacroStateColumn[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const col of macroStates) {
    for (const ss of col.audioSubStates) {
      const speaker = ss.dialogueDisplay?.speaker;
      if (!speaker) continue;
      const key = speaker.trim().toUpperCase();
      if (!key || map.has(key)) continue;
      map.set(key, map.size);
    }
  }
  return map;
}

export function getSpeakerPalette(
  colorMap: ReadonlyMap<string, number>,
  speaker: string
): SpeakerColorPalette {
  const idx = colorMap.get(speaker.trim().toUpperCase()) ?? 0;
  return SPEAKER_COLOR_PALETTE[idx % SPEAKER_COLOR_PALETTE.length];
}

export interface TrackClipStyle {
  surface: string;
  accentBorder: string;
  text: string;
  microFill: string;
}

export function getTrackClipStyle(dimension: GraphDimension): TrackClipStyle {
  switch (dimension) {
    case 'camera':
      return {
        surface: 'border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/16',
        accentBorder: 'border-l-sky-500',
        text: 'text-sky-900 dark:text-sky-100',
        microFill: 'bg-sky-500/20',
      };
    case 'action':
      return {
        surface: 'border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/16',
        accentBorder: 'border-l-emerald-500',
        text: 'text-emerald-950 dark:text-emerald-100',
        microFill: 'bg-emerald-500/22',
      };
    case 'block':
      return {
        surface: 'border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/16',
        accentBorder: 'border-l-cyan-500',
        text: 'text-cyan-950 dark:text-cyan-100',
        microFill: 'bg-cyan-500/22',
      };
    case 'foley':
      return {
        surface: 'border-amber-500/35 bg-amber-500/12 hover:bg-amber-500/18',
        accentBorder: 'border-l-amber-500',
        text: 'text-amber-950 dark:text-amber-100',
        microFill: 'bg-amber-500/25',
      };
    case 'score':
      return {
        surface: 'border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/16',
        accentBorder: 'border-l-purple-500',
        text: 'text-purple-950 dark:text-purple-100',
        microFill: 'bg-purple-500/22',
      };
    case 'light_vfx':
      return {
        surface: 'border-fuchsia-500/30 bg-fuchsia-500/10 hover:bg-fuchsia-500/16',
        accentBorder: 'border-l-fuchsia-500',
        text: 'text-fuchsia-950 dark:text-fuchsia-100',
        microFill: 'bg-fuchsia-500/22',
      };
    case 'onscreen_text':
      return {
        surface: 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/16',
        accentBorder: 'border-l-rose-500',
        text: 'text-rose-950 dark:text-rose-100',
        microFill: 'bg-rose-500/22',
      };
    case 'dialogue':
      return {
        surface: 'border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/16',
        accentBorder: 'border-l-indigo-500',
        text: 'text-indigo-950 dark:text-indigo-100',
        microFill: 'bg-indigo-500/22',
      };
    case 'other':
    default:
      return {
        surface: 'border-slate-500/30 bg-slate-500/10 hover:bg-slate-500/16',
        accentBorder: 'border-l-slate-500',
        text: 'text-slate-800 dark:text-slate-100',
        microFill: 'bg-slate-500/22',
      };
  }
}

export type CompactClipContent =
  | {kind: 'micro'}
  | {kind: 'text'; primary: string}
  | {kind: 'tag'; tag: string}
  | {kind: 'tag_text'; tag: string; primary: string}
  | {kind: 'speaker'; speaker: string}
  | {kind: 'speaker_line'; speaker: string; primary: string};

/**
 * Formats NLE Compact Clip text cleanly by width threshold:
 * - Dialogue distinguishes characters + shows line text when wide
 * - Multi-tag Tier-2 tracks (`light_vfx`, `other`) preserve their `[TAG]` badge
 * - Single-purpose tracks (`action`, `block`, `foley`, `score`, `onscreen_text`) drop redundant prefixes
 * - Ultra-narrow clips render as pure color-coded micro-blocks with zero stray ellipses
 */
export function formatCompactClipLabel(
  item: TimelineSubStateItem,
  widthPx: number
): CompactClipContent {
  if (item.dialogueDisplay) {
    if (widthPx < 30) return {kind: 'micro'};
    if (widthPx < 92) {
      return {kind: 'speaker', speaker: item.dialogueDisplay.speaker};
    }
    return {
      kind: 'speaker_line',
      speaker: item.dialogueDisplay.speaker,
      primary: item.dialogueDisplay.line,
    };
  }

  const body = (item.cleanBody || item.previewText).trim();
  const isTier2MultiTag = item.dimension === 'light_vfx' || item.dimension === 'other';

  if (isTier2MultiTag) {
    const tag = (item.tag || item.displayLabel || 'TAG').trim();
    if (widthPx < 32) return {kind: 'micro'};
    if (widthPx < 76 || !body) return {kind: 'tag', tag};
    return {kind: 'tag_text', tag, primary: body};
  }

  if (widthPx < 32) return {kind: 'micro'};
  return {kind: 'text', primary: body || item.displayLabel};
}

export interface MergedCameraMemberBeat {
  beatIndex: number;
  startSec: number;
  endSec: number;
  cameraItem: TimelineSubStateItem;
}

export interface MergedCameraClip {
  id: string;
  slot: string | null;
  displayLabel: string;
  descriptor: string;
  fullTooltip: string;
  startSec: number;
  endSec: number;
  startBeatIndex: number;
  endBeatIndex: number;
  isMovementChange: boolean;
  memberBeats: MergedCameraMemberBeat[];
  activeIds: string[];
}

/**
 * Merges consecutive HOLD Macro-States that share both the same Camera setup and the same
 * framing/movement (or bare HOLD), splitting on CUT, RECALL, or explicit camera movement changes.
 */
export function buildMergedCameraClips(
  macroStates: readonly TimelineMacroStateColumn[]
): MergedCameraClip[] {
  const clips: MergedCameraClip[] = [];

  for (const col of macroStates) {
    if (col.cameraSubStates.length === 0) continue;
    const leadCam = col.cameraSubStates[0];
    const colIds = col.cameraSubStates.map((s) => s.id);
    const prev = clips[clips.length - 1];

    const rawDesc = col.cameraDescriptor.trim();
    const isHold = rawDesc.length === 0 || rawDesc.toUpperCase() === 'HOLD';
    const isSameSlotContinuous =
      prev !== undefined &&
      !col.isCutFromPrevious &&
      col.cameraSlot !== null &&
      prev.slot === col.cameraSlot;

    const isSameMovement =
      isHold ||
      (prev !== undefined &&
        rawDesc.toUpperCase() === prev.descriptor.trim().toUpperCase());

    if (isSameSlotContinuous && isSameMovement) {
      prev.endSec = col.endSec;
      prev.endBeatIndex = col.beatIndex;
      prev.memberBeats.push({
        beatIndex: col.beatIndex,
        startSec: col.startSec,
        endSec: col.endSec,
        cameraItem: leadCam,
      });
      prev.activeIds.push(...colIds);
      prev.fullTooltip = `S${prev.startBeatIndex}–S${prev.endBeatIndex} · ${leadCam.displayLabel}${
        prev.descriptor ? ` — ${prev.descriptor}` : ''
      }`;
      continue;
    }

    const descriptor = col.cameraDescriptor || leadCam.cleanBody || leadCam.previewText;
    clips.push({
      id: `merged-cam-${col.beatIndex}-${leadCam.id}`,
      slot: col.cameraSlot,
      displayLabel: leadCam.displayLabel,
      descriptor,
      fullTooltip: `S${col.beatIndex} · ${leadCam.displayLabel}${
        descriptor && descriptor !== leadCam.displayLabel ? ` — ${descriptor}` : ''
      }`,
      startSec: col.startSec,
      endSec: col.endSec,
      startBeatIndex: col.beatIndex,
      endBeatIndex: col.beatIndex,
      isMovementChange: isSameSlotContinuous && !isSameMovement,
      memberBeats: [
        {
          beatIndex: col.beatIndex,
          startSec: col.startSec,
          endSec: col.endSec,
          cameraItem: leadCam,
        },
      ],
      activeIds: [...colIds],
    });
  }

  return clips;
}

/**
 * Resolves the human-readable track rail label from actual Sub-State tags in the script so a
 * combined dimension like `light_vfx` renders as `VFX` when only `[VFX]` is present.
 */
export function resolveTrackDisplayLabel(
  dimension: GraphDimension,
  macroStates: readonly TimelineMacroStateColumn[],
  defaultLabel: string
): string {
  if (dimension !== 'light_vfx') return defaultLabel;

  const tags = new Set<string>();
  for (const col of macroStates) {
    for (const ss of col.visualSubStates) {
      if (ss.dimension !== 'light_vfx') continue;
      const tag = (ss.tag || ss.displayLabel || '').trim().toUpperCase();
      if (tag) tags.add(tag);
    }
  }

  const hasVfx = tags.has('VFX');
  const hasLight = tags.has('LIGHT');
  if (hasVfx && !hasLight) return 'VFX';
  if (hasLight && !hasVfx) return 'Light';
  return defaultLabel;
}

/**
 * Resolves the highest-priority visible row ID in the Timeline Outline sidebar that should
 * be scrolled into view: explicit selection -> active playhead Sub-State -> focused Macro-State.
 */
export function resolveOutlineScrollTargetId(
  visibleItems: readonly TimelineSubStateItem[],
  activeSubStateIds: readonly string[],
  selectedSubStateId: string | null,
  focusedBeatIndex: number
): string | null {
  if (visibleItems.length === 0) return null;

  const visibleIdSet = new Set(visibleItems.map((item) => item.id));
  if (selectedSubStateId && visibleIdSet.has(selectedSubStateId)) {
    return selectedSubStateId;
  }

  for (const id of activeSubStateIds) {
    if (visibleIdSet.has(id)) {
      return id;
    }
  }

  const beatFallback = visibleItems.find(
    (item) => item.macroStateIndex === focusedBeatIndex
  );
  return beatFallback?.id ?? null;
}
