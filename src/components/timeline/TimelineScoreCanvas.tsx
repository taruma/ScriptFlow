import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Eye, EyeOff} from 'lucide-react';
import type {GraphDimension} from '../../ui/canvas/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  buildMergedCameraClips,
  buildSpeakerColorMap,
  formatCompactClipLabel,
  formatTimelineClock,
  getSpeakerPalette,
  getTrackClipStyle,
  packTrackLanes,
  resolveTrackDisplayLabel,
  type MergedCameraClip,
  type PackedTrackPlacement,
  type PackedTrackResult,
  type SpeakerColorPalette,
  type TimelineCardDensity,
  type TimelineModel,
  type TimelinePaceLevel,
  type TimelineSubStateItem,
  type TimelineZoomMode,
} from '../../ui/timeline/index.ts';

export interface TimelineScoreCanvasProps {
  model: TimelineModel;
  zoomMode: TimelineZoomMode;
  cardDensity: TimelineCardDensity;
  currentTimeSec: number;
  isPlaying: boolean;
  focusedBeatIndex: number;
  activeSubStateIds: readonly string[];
  focusTarget?: {
    seq: number;
    beatIndex: number;
    subStateId: string | null;
  } | null;
  soloTrack: GraphDimension | null;
  mutedTracks: ReadonlySet<GraphDimension>;
  onSeek: (timeSec: number) => void;
  onSelectBeat: (beatIndex: number) => void;
  onSelectSubState: (beatIndex: number, subState: TimelineSubStateItem) => void;
  onToggleTrackSolo: (dimension: GraphDimension) => void;
  onToggleTrackMute: (dimension: GraphDimension) => void;
  onShowAllTracks: () => void;
}

const TRACK_LABEL_WIDTH_PX = 132;
const CAMERA_ROW_HEIGHT_PX = 58;
const TRACK_ROW_HEIGHT_PX = 76;
const DIALOGUE_ROW_HEIGHT_PX = 88;
const PILL_ROW_HEIGHT_PX = 36;
const MUTED_ROW_HEIGHT_PX = 32;
const GROUP_BAND_HEIGHT_PX = 22;
const MAX_CANVAS_WIDTH_PX = 14000;
const PAN_DRAG_THRESHOLD_PX = 4;

function getTrackRowHeight(
  dim: GraphDimension,
  cardDensity: TimelineCardDensity
): number {
  if (cardDensity === 'pills') return PILL_ROW_HEIGHT_PX;
  if (dim === 'camera') return CAMERA_ROW_HEIGHT_PX;
  if (dim === 'dialogue') return DIALOGUE_ROW_HEIGHT_PX;
  return TRACK_ROW_HEIGHT_PX;
}

function getZoomBasePxPerSec(zoomMode: TimelineZoomMode): number {
  switch (zoomMode) {
    case 'normal':
      return 140;
    case 'detail':
      return 240;
    case 'fit':
    default:
      return 120;
  }
}

function getTickStepSeconds(pxPerSecond: number): number {
  const minTickPx = 64;
  const candidates = [0.5, 1, 2, 5, 10, 15, 30, 60, 120];
  for (const step of candidates) {
    if (step * pxPerSecond >= minTickPx) return step;
  }
  return 120;
}

function getDialoguePaceColors(level: TimelinePaceLevel): {
  accentBorder: string;
  pillSurface: string;
  badge: string;
  meter: string;
} {
  switch (level) {
    case 'comfortable':
      return {
        accentBorder: 'border-l-emerald-500/70',
        pillSurface: 'border-border-main bg-surface hover:bg-surface-subtle/80',
        badge: 'text-text-faint',
        meter: 'bg-emerald-500/75',
      };
    case 'brisk':
      return {
        accentBorder: 'border-l-amber-500',
        pillSurface: 'border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/15',
        badge: 'bg-amber-500/18 text-amber-700 dark:text-amber-300',
        meter: 'bg-amber-500',
      };
    case 'tight':
      return {
        accentBorder: 'border-l-red-500',
        pillSurface: 'border-red-500/55 bg-red-500/10 hover:bg-red-500/15',
        badge: 'bg-red-500/18 text-red-700 dark:text-red-300',
        meter: 'bg-red-500',
      };
  }
}

function buildTrackSvgPaths(
  itemsList: readonly TimelineSubStateItem[][],
  rowTopYByDim: ReadonlyMap<GraphDimension, number>,
  placementBySubStateId: ReadonlyMap<string, PackedTrackPlacement>,
  pxPerSecond: number,
  focusedBeatIndex: number,
  isTrackVisible: (dim: GraphDimension) => boolean,
  beatIndices: readonly number[],
  cardDensity: TimelineCardDensity
): Array<{id: string; d: string; isFocused: boolean}> {
  const paths: Array<{id: string; d: string; isFocused: boolean}> = [];

  itemsList.forEach((items, colIdx) => {
    const visibleItems = items.filter((ss) => isTrackVisible(ss.dimension));
    if (visibleItems.length < 2) return;

    const isFocused = beatIndices[colIdx] === focusedBeatIndex;

    for (let i = 1; i < visibleItems.length; i++) {
      const prev = visibleItems[i - 1];
      const curr = visibleItems[i];
      const top1 = rowTopYByDim.get(prev.dimension);
      const top2 = rowTopYByDim.get(curr.dimension);
      if (top1 === undefined || top2 === undefined) continue;

      const p1 = placementBySubStateId.get(prev.id);
      const p2 = placementBySubStateId.get(curr.id);
      const lane1 = p1?.laneIndex ?? 0;
      const lane2 = p2?.laneIndex ?? 0;
      const rowH1 = getTrackRowHeight(prev.dimension, cardDensity);
      const rowH2 = getTrackRowHeight(curr.dimension, cardDensity);
      const y1 = top1 + lane1 * rowH1 + rowH1 / 2;
      const y2 = top2 + lane2 * rowH2 + rowH2 / 2;

      const prevLeft = p1?.left ?? prev.startSec * pxPerSecond + 3;
      const prevWidth = p1?.width ?? Math.max(28, (prev.endSec - prev.startSec) * pxPerSecond - 6);
      const currLeft = p2?.left ?? curr.startSec * pxPerSecond + 3;

      const x1 = prevLeft + prevWidth;
      const x2 = currLeft;

      let d: string;
      if (Math.abs(y1 - y2) < 1) {
        if (x2 >= x1 + 4) {
          d = `M ${x1} ${y1} L ${x2} ${y2}`;
        } else {
          continue;
        }
      } else if (x2 >= x1 + 4) {
        const midX = (x1 + x2) / 2;
        const dirY = y2 > y1 ? 1 : -1;
        const r = Math.min(6, Math.abs(y2 - y1) / 2, (x2 - x1) / 2);
        d = [
          `M ${x1} ${y1}`,
          `L ${midX - r} ${y1}`,
          `Q ${midX} ${y1} ${midX} ${y1 + dirY * r}`,
          `L ${midX} ${y2 - dirY * r}`,
          `Q ${midX} ${y2} ${midX + r} ${y2}`,
          `L ${x2} ${y2}`,
        ].join(' ');
      } else {
        const startX = prevLeft + Math.min(prevWidth * 0.65, prevWidth - 6);
        const midY = (y1 + y2) / 2;
        const offset = cardDensity === 'pills' ? 10 : 18;
        d = `M ${startX} ${y1 + (y2 > y1 ? offset : -offset)} L ${startX} ${midY} L ${Math.max(
          4,
          x2 - 4
        )} ${midY} L ${x2} ${y2}`;
      }

      paths.push({
        id: `${prev.id}-to-${curr.id}`,
        d,
        isFocused,
      });
    }
  });

  return paths;
}

export const TimelineScoreCanvas = memo(function TimelineScoreCanvas({
  model,
  zoomMode,
  cardDensity,
  currentTimeSec,
  isPlaying,
  focusedBeatIndex,
  activeSubStateIds,
  focusTarget = null,
  soloTrack,
  mutedTracks,
  onSeek,
  onSelectBeat,
  onSelectSubState,
  onToggleTrackSolo,
  onToggleTrackMute,
  onShowAllTracks,
}: TimelineScoreCanvasProps) {
  const labels = UI_LABELS.timeline;
  const verticalScrollRef = useRef<HTMLDivElement | null>(null);
  const horizontalScrollRef = useRef<HTMLDivElement | null>(null);
  const headerScrollRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(800);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const [isPanning, setIsPanning] = useState(false);
  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    didDrag: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const activeSet = useMemo(() => new Set(activeSubStateIds), [activeSubStateIds]);

  useEffect(() => {
    const el = horizontalScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      setViewportWidth(Math.max(240, el.clientWidth));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleHorizontalScroll = useCallback(() => {
    const bodyEl = horizontalScrollRef.current;
    const hdrEl = headerScrollRef.current;
    if (bodyEl && hdrEl) {
      hdrEl.scrollLeft = bodyEl.scrollLeft;
    }
  }, []);

  const pxPerSecond = useMemo(() => {
    const dur = Math.max(0.5, model.totalDurationSec);
    if (zoomMode === 'fit') {
      return Math.max(4, viewportWidth / dur);
    }
    const base = getZoomBasePxPerSec(zoomMode);
    if (dur * base > MAX_CANVAS_WIDTH_PX) {
      return Math.max(24, MAX_CANVAS_WIDTH_PX / dur);
    }
    return base;
  }, [model.totalDurationSec, viewportWidth, zoomMode]);

  const totalWidthPx = useMemo(
    () =>
      zoomMode === 'fit'
        ? viewportWidth
        : Math.max(viewportWidth, Math.ceil(model.totalDurationSec * pxPerSecond)),
    [model.totalDurationSec, pxPerSecond, viewportWidth, zoomMode]
  );

  // Keep playhead in view during playback when zoomed horizontally
  useEffect(() => {
    if (!isPlaying || zoomMode === 'fit') return;
    const el = horizontalScrollRef.current;
    if (!el) return;
    const playheadX = currentTimeSec * pxPerSecond;
    const visibleStart = el.scrollLeft;
    const visibleEnd = visibleStart + el.clientWidth;
    if (playheadX > visibleEnd - 48 || playheadX < visibleStart) {
      const nextLeft = Math.max(0, playheadX - 80);
      el.scrollLeft = nextLeft;
      if (headerScrollRef.current) {
        headerScrollRef.current.scrollLeft = nextLeft;
      }
    }
  }, [currentTimeSec, isPlaying, pxPerSecond, zoomMode]);

  // Center targeted Macro-State or Sub-State card when clicked from Outline or Cue Cards
  useEffect(() => {
    if (!focusTarget) return;
    const horizEl = horizontalScrollRef.current;
    const vertEl = verticalScrollRef.current;
    if (!horizEl || !vertEl) return;
    const col = model.macroStates.find((c) => c.beatIndex === focusTarget.beatIndex);
    if (!col) return;

    const targetItem = focusTarget.subStateId
      ? [...col.cameraSubStates, ...col.cascadeSubStates].find(
          (item) => item.id === focusTarget.subStateId
        )
      : undefined;

    const startSec = targetItem?.startSec ?? col.startSec;
    const endSec = targetItem?.endSec ?? col.endSec;
    const centerX = ((startSec + endSec) / 2) * pxPerSecond;
    const visibleWidth = Math.max(120, horizEl.clientWidth);
    const nextLeft =
      zoomMode === 'fit' ? horizEl.scrollLeft : Math.max(0, centerX - visibleWidth / 2);

    if (zoomMode !== 'fit') {
      if (isPlayingRef.current) {
        horizEl.scrollLeft = nextLeft;
        if (headerScrollRef.current) headerScrollRef.current.scrollLeft = nextLeft;
      } else if (typeof horizEl.scrollTo === 'function') {
        horizEl.scrollTo({left: nextLeft, behavior: 'smooth'});
      } else {
        horizEl.scrollLeft = nextLeft;
        if (headerScrollRef.current) headerScrollRef.current.scrollLeft = nextLeft;
      }
    }

    if (focusTarget.subStateId) {
      const escapedId = focusTarget.subStateId.replace(/"/g, '\\"');
      const cardEl = vertEl.querySelector<HTMLElement>(
        `[data-substate-id="${escapedId}"], [data-substate-ids~="${escapedId}"]`
      );
      if (cardEl) {
        const containerRect = vertEl.getBoundingClientRect();
        const cardRect = cardEl.getBoundingClientRect();
        if (
          cardRect.top < containerRect.top + 8 ||
          cardRect.bottom > containerRect.bottom - 8
        ) {
          const nextTop = Math.max(
            0,
            vertEl.scrollTop +
              (cardRect.top - containerRect.top) -
              (containerRect.height / 2 - cardRect.height / 2)
          );
          if (typeof vertEl.scrollTo === 'function') {
            vertEl.scrollTo({top: nextTop, behavior: 'smooth'});
          } else {
            vertEl.scrollTop = nextTop;
          }
        }
      }
    }
  }, [focusTarget, model.macroStates, pxPerSecond, zoomMode]);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const rulerEl = rulerRef.current;
      if (!rulerEl) return;
      const rect = rulerEl.getBoundingClientRect();
      const localX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const sec = Math.max(0, Math.min(model.totalDurationSec, localX / pxPerSecond));
      onSeek(sec);
    },
    [model.totalDurationSec, onSeek, pxPerSecond]
  );

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    seekFromClientX(e.clientX);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    seekFromClientX(e.clientX);
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    setIsScrubbing(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('[data-timeline-ruler="true"]') ||
      target?.closest('[data-track-rail="true"]')
    ) {
      return;
    }
    const horizEl = horizontalScrollRef.current;
    const vertEl = verticalScrollRef.current;
    if (!horizEl || !vertEl) return;
    panStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: horizEl.scrollLeft,
      startScrollTop: vertEl.scrollTop,
      didDrag: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const horizEl = horizontalScrollRef.current;
    const vertEl = verticalScrollRef.current;
    if (!pan || !horizEl || !vertEl || pan.pointerId !== e.pointerId) return;

    const dx = e.clientX - pan.startX;
    const dy = e.clientY - pan.startY;
    if (!pan.didDrag && Math.hypot(dx, dy) >= PAN_DRAG_THRESHOLD_PX) {
      pan.didDrag = true;
      setIsPanning(true);
      vertEl.setPointerCapture(e.pointerId);
    }
    if (pan.didDrag) {
      horizEl.scrollLeft = pan.startScrollLeft - dx;
      if (headerScrollRef.current) {
        headerScrollRef.current.scrollLeft = horizEl.scrollLeft;
      }
      vertEl.scrollTop = pan.startScrollTop - dy;
    }
  };

  const handleCanvasPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const vertEl = verticalScrollRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;

    if (pan.didDrag) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
    panStateRef.current = null;
    setIsPanning(false);
    if (vertEl && vertEl.hasPointerCapture(e.pointerId)) {
      vertEl.releasePointerCapture(e.pointerId);
    }
  };

  const handleSafeSelectBeat = useCallback(
    (beatIndex: number) => {
      if (suppressNextClickRef.current) return;
      onSelectBeat(beatIndex);
    },
    [onSelectBeat]
  );

  const handleSafeSelectSubState = useCallback(
    (beatIndex: number, item: TimelineSubStateItem) => {
      if (suppressNextClickRef.current) return;
      onSelectSubState(beatIndex, item);
    },
    [onSelectSubState]
  );

  const isTrackVisible = useCallback(
    (dim: GraphDimension) => {
      if (soloTrack !== null) return dim === soloTrack;
      return !mutedTracks.has(dim);
    },
    [mutedTracks, soloTrack]
  );

  const hasAnyTrackFiltered = soloTrack !== null || mutedTracks.size > 0;

  const tickStep = useMemo(() => getTickStepSeconds(pxPerSecond), [pxPerSecond]);
  const ticks = useMemo(() => {
    const list: number[] = [];
    const maxSec = model.totalDurationSec;
    for (let t = 0; t <= maxSec + 1e-4; t += tickStep) {
      list.push(Math.round(t * 100) / 100);
    }
    return list;
  }, [model.totalDurationSec, tickStep]);

  const hasCameraTrack = model.visualTracks[0] === 'camera';
  const nonCameraVisualTracks = useMemo(
    () => model.visualTracks.filter((dim) => dim !== 'camera'),
    [model.visualTracks]
  );

  const speakerColorMap = useMemo(
    () => buildSpeakerColorMap(model.macroStates),
    [model.macroStates]
  );

  const mergedCameraClips = useMemo(
    () => buildMergedCameraClips(model.macroStates),
    [model.macroStates]
  );

  const movementChangeBeatSet = useMemo(
    () =>
      new Set(
        mergedCameraClips
          .filter((clip) => clip.isMovementChange)
          .map((clip) => clip.startBeatIndex)
      ),
    [mergedCameraClips]
  );

  const macroBoundsByBeat = useMemo(() => {
    const bounds = new Map<number, {startSec: number; endSec: number}>();
    for (const col of model.macroStates) {
      bounds.set(col.beatIndex, {startSec: col.startSec, endSec: col.endSec});
    }
    return bounds;
  }, [model.macroStates]);

  // Pack overlapping cards/pills into clean sub-rows within the same track section
  const packedByDimension = useMemo(() => {
    const map = new Map<GraphDimension, PackedTrackResult>();
    const placementBySubStateId = new Map<string, PackedTrackPlacement>();

    if (hasCameraTrack) {
      const camItems = model.macroStates.flatMap((c) => c.cameraSubStates);
      const packed = packTrackLanes(camItems, pxPerSecond, {
        isCamera: true,
        cardDensity,
        macroBoundsByBeat,
      });
      map.set('camera', packed);
      packed.placements.forEach((p) => placementBySubStateId.set(p.item.id, p));
    }

    for (const dim of nonCameraVisualTracks) {
      const items = model.macroStates.flatMap((c) =>
        c.visualSubStates.filter((ss) => ss.dimension === dim)
      );
      const packed = packTrackLanes(items, pxPerSecond, {
        isCamera: false,
        cardDensity,
        macroBoundsByBeat,
      });
      map.set(dim, packed);
      packed.placements.forEach((p) => placementBySubStateId.set(p.item.id, p));
    }

    for (const dim of model.audioTracks) {
      const items = model.macroStates.flatMap((c) =>
        c.audioSubStates.filter((ss) => ss.dimension === dim)
      );
      const packed = packTrackLanes(items, pxPerSecond, {
        isCamera: false,
        cardDensity,
        macroBoundsByBeat,
      });
      map.set(dim, packed);
      packed.placements.forEach((p) => placementBySubStateId.set(p.item.id, p));
    }

    return {map, placementBySubStateId};
  }, [
    cardDensity,
    hasCameraTrack,
    macroBoundsByBeat,
    model.audioTracks,
    model.macroStates,
    nonCameraVisualTracks,
    pxPerSecond,
  ]);

  const visualLayout = useMemo(() => {
    const rowTopYByDim = new Map<GraphDimension, number>();
    let yCursor = 0;
    for (const dim of nonCameraVisualTracks) {
      const visible = isTrackVisible(dim);
      const laneCount = packedByDimension.map.get(dim)?.laneCount ?? 1;
      const height = visible
        ? laneCount * getTrackRowHeight(dim, cardDensity)
        : MUTED_ROW_HEIGHT_PX;
      rowTopYByDim.set(dim, yCursor);
      yCursor += height;
    }
    return {rowTopYByDim, totalHeight: Math.max(0, yCursor)};
  }, [cardDensity, isTrackVisible, nonCameraVisualTracks, packedByDimension.map]);

  const audioLayout = useMemo(() => {
    const rowTopYByDim = new Map<GraphDimension, number>();
    let yCursor = 0;
    for (const dim of model.audioTracks) {
      const visible = isTrackVisible(dim);
      const laneCount = packedByDimension.map.get(dim)?.laneCount ?? 1;
      const height = visible
        ? laneCount * getTrackRowHeight(dim, cardDensity)
        : MUTED_ROW_HEIGHT_PX;
      rowTopYByDim.set(dim, yCursor);
      yCursor += height;
    }
    return {rowTopYByDim, totalHeight: Math.max(0, yCursor)};
  }, [cardDensity, isTrackVisible, model.audioTracks, packedByDimension.map]);

  const beatIndices = useMemo(
    () => model.macroStates.map((c) => c.beatIndex),
    [model.macroStates]
  );

  const visualArrowPaths = useMemo(
    () =>
      buildTrackSvgPaths(
        model.macroStates.map((c) => c.visualSubStates),
        visualLayout.rowTopYByDim,
        packedByDimension.placementBySubStateId,
        pxPerSecond,
        focusedBeatIndex,
        isTrackVisible,
        beatIndices,
        cardDensity
      ),
    [
      beatIndices,
      cardDensity,
      focusedBeatIndex,
      isTrackVisible,
      model.macroStates,
      packedByDimension.placementBySubStateId,
      pxPerSecond,
      visualLayout.rowTopYByDim,
    ]
  );

  const audioArrowPaths = useMemo(
    () =>
      buildTrackSvgPaths(
        model.macroStates.map((c) => c.audioSubStates),
        audioLayout.rowTopYByDim,
        packedByDimension.placementBySubStateId,
        pxPerSecond,
        focusedBeatIndex,
        isTrackVisible,
        beatIndices,
        cardDensity
      ),
    [
      audioLayout.rowTopYByDim,
      beatIndices,
      cardDensity,
      focusedBeatIndex,
      isTrackVisible,
      model.macroStates,
      packedByDimension.placementBySubStateId,
      pxPerSecond,
    ]
  );

  const playheadXPx = Math.min(
    Math.max(0, totalWidthPx - 2),
    Math.max(0, currentTimeSec * pxPerSecond)
  );

  return (
    <div className="relative z-0 flex flex-1 min-h-0 flex-col bg-app select-none overflow-hidden">
      {/* 1. Fixed Top Header Row: Left Track Rail Header + Right Horizontal-Synced Ruler & S1..SN */}
      <div className="shrink-0 flex border-b border-border-main bg-surface/95 backdrop-blur z-20">
        <div
          data-track-rail="true"
          className="shrink-0 border-r border-border-main bg-surface px-2.5 py-2 flex flex-col justify-between cursor-default"
          style={{width: TRACK_LABEL_WIDTH_PX}}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-faint truncate">
            {labels.tracksRailHeading}
          </span>
          {hasAnyTrackFiltered && (
            <button
              type="button"
              onClick={onShowAllTracks}
              className="text-left text-[10px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {labels.trackShowAll}
            </button>
          )}
        </div>

        <div ref={headerScrollRef} className="relative flex-1 min-w-0 overflow-hidden">
          <div className="relative" style={{width: totalWidthPx}}>
            {/* Time Ruler */}
            <div
              ref={rulerRef}
              data-timeline-ruler="true"
              role="slider"
              aria-label={labels.rulerAria}
              aria-valuemin={0}
              aria-valuemax={model.totalDurationSec}
              aria-valuenow={Math.round(currentTimeSec * 10) / 10}
              tabIndex={0}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              onPointerCancel={handleRulerPointerUp}
              className={`relative h-7 border-b border-border-subtle bg-surface-subtle/50 touch-none ${
                isScrubbing ? 'cursor-grabbing' : 'cursor-pointer'
              }`}
            >
              {ticks.map((sec) => {
                const leftPx = sec * pxPerSecond;
                if (leftPx > totalWidthPx - 28 && sec > 0) return null;
                return (
                  <div
                    key={sec}
                    className="pointer-events-none absolute top-0 bottom-0 border-l border-border-main/70 pl-1 flex items-center"
                    style={{left: leftPx}}
                  >
                    <span className="font-mono text-[10px] tabular-nums text-text-faint">
                      {formatTimelineClock(sec)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Shot Chambers + S1..SN Column Headers */}
            <div className="relative h-11 bg-surface">
              {model.shotChambers.map((chamber) => {
                const left = chamber.startSec * pxPerSecond + 2;
                const width = Math.max(
                  20,
                  (chamber.endSec - chamber.startSec) * pxPerSecond - 4
                );
                return (
                  <div
                    key={chamber.id}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 h-3 rounded-t-md border-t border-x"
                    style={{
                      left,
                      width,
                      backgroundColor: 'var(--graph-chamber-bg)',
                      borderColor: 'var(--graph-chamber-border)',
                    }}
                  />
                );
              })}

              {model.macroStates.map((col) => {
                const left = col.startSec * pxPerSecond;
                const width = Math.max(24, col.durationSec * pxPerSecond);
                const isFocused = col.beatIndex === focusedBeatIndex;
                const isEstimated =
                  col.timeSource === 'assumed' || col.timeSource === 'interpolated';

                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => handleSafeSelectBeat(col.beatIndex)}
                    className={`absolute top-1.5 bottom-1 rounded-md border px-1.5 text-left transition-colors cursor-pointer overflow-hidden flex items-center justify-between gap-1 ${
                      isFocused
                        ? 'border-[var(--tok-continuity)] bg-surface-muted shadow-2xs'
                        : 'border-border-subtle bg-surface-subtle/60 hover:bg-surface-subtle'
                    }`}
                    style={{left: left + 2, width: Math.max(20, width - 4)}}
                  >
                    <span className="font-mono text-[11px] font-bold text-text-main shrink-0">
                      S{col.beatIndex}
                    </span>
                    {width >= 68 && (
                      <span className="font-mono text-[10px] tabular-nums text-text-muted truncate">
                        {isEstimated ? '~' : ''}
                        {col.durationSec.toFixed(1)}s
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Continuous Header Playhead across Ruler + S1..SN Column Row */}
            <div
              aria-hidden="true"
              className="auteur-timeline-playhead pointer-events-none absolute top-0 bottom-0 left-0 z-30 w-0.5 flex flex-col items-center"
              style={{transform: `translate3d(${playheadXPx}px, 0, 0)`}}
            >
              <div className="mt-0.5 h-2.5 w-2.5 shrink-0 rotate-45 rounded-[1px] bg-rose-500 shadow-xs" />
              <div className="w-0.5 flex-1 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.45)]" />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Decoupled Vertical-Scroll Body: Fixed-Width Track Rail Column + Horizontal-Scroll Score Canvas */}
      <div
        ref={verticalScrollRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerEnd}
        onPointerCancel={handleCanvasPointerEnd}
        className="auteur-pane-scroll flex-1 min-h-0 overflow-y-auto flex items-start"
      >
        {/* Left Track Rail Column (never scrolls horizontally) */}
        <div
          data-track-rail="true"
          className="shrink-0 border-r border-border-main bg-surface z-20 flex flex-col cursor-default"
          style={{width: TRACK_LABEL_WIDTH_PX}}
        >
          {model.visualTracks.length > 0 && (
            <>
              <TrackRailGroupHeader label={labels.trackGroupVisual} />
              {hasCameraTrack && (() => {
                const packedCam = packedByDimension.map.get('camera');
                const visible = isTrackVisible('camera');
                const rowHeight = getTrackRowHeight('camera', cardDensity);
                const heightPx = visible
                  ? (cardDensity === 'pills' ? 1 : (packedCam?.laneCount ?? 1)) * rowHeight
                  : MUTED_ROW_HEIGHT_PX;
                return (
                  <TrackRailRow
                    dimension="camera"
                    label={labels.trackLabels.camera}
                    heightPx={heightPx}
                    isVisible={visible}
                    isSolo={soloTrack === 'camera'}
                    onToggleSolo={() => onToggleTrackSolo('camera')}
                    onToggleMute={() => onToggleTrackMute('camera')}
                  />
                );
              })()}
              {nonCameraVisualTracks.map((dim) => {
                const visible = isTrackVisible(dim);
                const packed = packedByDimension.map.get(dim);
                const rowHeight = getTrackRowHeight(dim, cardDensity);
                const heightPx = visible
                  ? (packed?.laneCount ?? 1) * rowHeight
                  : MUTED_ROW_HEIGHT_PX;
                return (
                  <TrackRailRow
                    key={dim}
                    dimension={dim}
                    label={resolveTrackDisplayLabel(
                      dim,
                      model.macroStates,
                      labels.trackLabels[dim]
                    )}
                    heightPx={heightPx}
                    isVisible={visible}
                    isSolo={soloTrack === dim}
                    onToggleSolo={() => onToggleTrackSolo(dim)}
                    onToggleMute={() => onToggleTrackMute(dim)}
                  />
                );
              })}
            </>
          )}

          {model.audioTracks.length > 0 && (
            <>
              <TrackRailGroupHeader label={labels.trackGroupAudio} />
              {model.audioTracks.map((dim) => {
                const visible = isTrackVisible(dim);
                const packed = packedByDimension.map.get(dim);
                const rowHeight = getTrackRowHeight(dim, cardDensity);
                const heightPx = visible
                  ? (packed?.laneCount ?? 1) * rowHeight
                  : MUTED_ROW_HEIGHT_PX;
                return (
                  <TrackRailRow
                    key={dim}
                    dimension={dim}
                    label={resolveTrackDisplayLabel(
                      dim,
                      model.macroStates,
                      labels.trackLabels[dim]
                    )}
                    heightPx={heightPx}
                    isVisible={visible}
                    isSolo={soloTrack === dim}
                    onToggleSolo={() => onToggleTrackSolo(dim)}
                    onToggleMute={() => onToggleTrackMute(dim)}
                  />
                );
              })}
            </>
          )}
        </div>

        {/* Right Horizontal Score Viewport */}
        <div
          ref={scrollContainerRefProxy(horizontalScrollRef)}
          onScroll={handleHorizontalScroll}
          className={`flex-1 min-w-0 ${
            zoomMode === 'fit' ? 'overflow-x-hidden' : 'overflow-x-auto auteur-pane-scroll'
          } ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
          <div className="relative" style={{width: totalWidthPx}}>
            {/* Background: Dashed Time Gridlines + Macro-State Dividers + Cut/Recall + Gaps */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-0 z-0"
              style={{width: totalWidthPx}}
            >
              {ticks.map((sec) => {
                if (sec <= 0) return null;
                const leftPx = sec * pxPerSecond;
                if (leftPx > totalWidthPx - 4) return null;
                return (
                  <div
                    key={`grid-${sec}`}
                    className="absolute top-0 bottom-0 border-l border-dashed border-border-subtle/85"
                    style={{left: leftPx}}
                  />
                );
              })}

              {model.macroStates.map((col, idx) => {
                const left = col.startSec * pxPerSecond;
                const width = col.durationSec * pxPerSecond;
                const isFocused = col.beatIndex === focusedBeatIndex;

                return (
                  <div key={col.id}>
                    <div
                      className={`absolute top-0 bottom-0 border-r border-border-subtle/70 transition-colors ${
                        isFocused ? 'bg-surface-subtle/45' : ''
                      }`}
                      style={{left, width}}
                    />
                    {idx > 0 && col.isCutFromPrevious && (
                      <div
                        className="absolute top-0 bottom-0 border-l-2 border-dashed border-rose-500/45"
                        style={{left}}
                      >
                        <span className="sticky top-2 ml-1 inline-block rounded bg-surface/90 px-1 font-mono text-[9px] font-bold tracking-wider text-rose-500">
                          {col.cameraTransition === 'RECALL'
                            ? labels.recallDividerLabel
                            : labels.cutDividerLabel}
                        </span>
                      </div>
                    )}
                    {idx > 0 && !col.isCutFromPrevious && movementChangeBeatSet.has(col.beatIndex) && (
                      <div
                        className="absolute top-0 bottom-0 border-l border-dashed border-sky-500/45"
                        style={{left}}
                      >
                        <span className="sticky top-2 ml-1 inline-block rounded bg-surface/90 px-1 font-mono text-[9px] font-bold tracking-wider text-sky-600 dark:text-sky-400">
                          {labels.moveDividerLabel}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

              {model.gaps.map((gap) => (
                <div
                  key={`gap-${gap.afterBeatIndex}`}
                  className={`absolute top-0 bottom-0 border-x border-dashed flex items-start justify-center pt-2 ${
                    gap.isOverlap
                      ? 'border-red-500/50 bg-red-500/8'
                      : 'border-border-main bg-surface-muted/35'
                  }`}
                  style={{
                    left: gap.startSec * pxPerSecond,
                    width: Math.max(8, gap.durationSec * pxPerSecond),
                  }}
                >
                  <span className="rounded bg-surface/90 px-1 font-mono text-[9px] text-text-faint">
                    {gap.isOverlap
                      ? labels.overlapLabel(gap.durationSec)
                      : labels.gapLabel(gap.durationSec)}
                  </span>
                </div>
              ))}
            </div>

            {/* SECTION 1: VISUAL TRACK BANDS */}
            {model.visualTracks.length > 0 && (
              <div>
                <TrackCanvasGroupBand totalWidthPx={totalWidthPx} />

                {hasCameraTrack && (() => {
                  const packedCam = packedByDimension.map.get('camera');
                  const visible = isTrackVisible('camera');
                  const rowHeight = getTrackRowHeight('camera', cardDensity);
                  const heightPx = visible
                    ? (cardDensity === 'pills' ? 1 : (packedCam?.laneCount ?? 1)) * rowHeight
                    : MUTED_ROW_HEIGHT_PX;
                  return (
                    <TrackCanvasRow heightPx={heightPx} totalWidthPx={totalWidthPx}>
                      {visible && cardDensity === 'pills'
                        ? mergedCameraClips.map((clip) => (
                            <MergedCameraClipBar
                              key={clip.id}
                              clip={clip}
                              pxPerSecond={pxPerSecond}
                              rowHeight={rowHeight}
                              isActive={clip.activeIds.some((id) => activeSet.has(id))}
                              onSelectBeatAndCamera={(beatIdx, camItem) =>
                                handleSafeSelectSubState(beatIdx, camItem)
                              }
                            />
                          ))
                        : visible &&
                          packedCam?.placements.map((p) => (
                            <SubStateScoreCard
                              key={p.item.id}
                              item={p.item}
                              left={p.left}
                              width={p.width}
                              laneIndex={p.laneIndex}
                              rowHeight={rowHeight}
                              cardDensity={cardDensity}
                              isActive={activeSet.has(p.item.id)}
                              isCamera
                              onSelect={() =>
                                handleSafeSelectSubState(p.item.macroStateIndex, p.item)
                              }
                            />
                          ))}
                    </TrackCanvasRow>
                  );
                })()}

                {nonCameraVisualTracks.length > 0 && (
                  <div className="relative">
                    {visualArrowPaths.length > 0 && (
                      <TrackGroupSvgOverlay
                        paths={visualArrowPaths}
                        totalWidthPx={totalWidthPx}
                        totalHeight={visualLayout.totalHeight}
                        markerId="timeline-arrow-visual"
                      />
                    )}
                    {nonCameraVisualTracks.map((dim) => {
                      const visible = isTrackVisible(dim);
                      const packed = packedByDimension.map.get(dim);
                      const rowHeight = getTrackRowHeight(dim, cardDensity);
                      const heightPx = visible
                        ? (packed?.laneCount ?? 1) * rowHeight
                        : MUTED_ROW_HEIGHT_PX;
                      return (
                        <TrackCanvasRow
                          key={dim}
                          heightPx={heightPx}
                          totalWidthPx={totalWidthPx}
                        >
                          {visible &&
                            packed?.placements.map((p) => (
                              <SubStateScoreCard
                                key={p.item.id}
                                item={p.item}
                                left={p.left}
                                width={p.width}
                                laneIndex={p.laneIndex}
                                rowHeight={rowHeight}
                                cardDensity={cardDensity}
                                isActive={activeSet.has(p.item.id)}
                                onSelect={() =>
                                  handleSafeSelectSubState(p.item.macroStateIndex, p.item)
                                }
                              />
                            ))}
                        </TrackCanvasRow>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 2: AUDIO TRACK BANDS */}
            {model.audioTracks.length > 0 && (
              <div>
                <TrackCanvasGroupBand totalWidthPx={totalWidthPx} />

                <div className="relative">
                  {audioArrowPaths.length > 0 && (
                    <TrackGroupSvgOverlay
                      paths={audioArrowPaths}
                      totalWidthPx={totalWidthPx}
                      totalHeight={audioLayout.totalHeight}
                      markerId="timeline-arrow-audio"
                    />
                  )}
                  {model.audioTracks.map((dim) => {
                    const visible = isTrackVisible(dim);
                    const packed = packedByDimension.map.get(dim);
                    const rowHeight = getTrackRowHeight(dim, cardDensity);
                    const heightPx = visible
                      ? (packed?.laneCount ?? 1) * rowHeight
                      : MUTED_ROW_HEIGHT_PX;
                    return (
                      <TrackCanvasRow
                        key={dim}
                        heightPx={heightPx}
                        totalWidthPx={totalWidthPx}
                      >
                        {visible &&
                          packed?.placements.map((p) => (
                            <SubStateScoreCard
                              key={p.item.id}
                              item={p.item}
                              left={p.left}
                              width={p.width}
                              laneIndex={p.laneIndex}
                              rowHeight={rowHeight}
                              cardDensity={cardDensity}
                              isActive={activeSet.has(p.item.id)}
                              speakerPalette={
                                p.item.dialogueDisplay
                                  ? getSpeakerPalette(
                                      speakerColorMap,
                                      p.item.dialogueDisplay.speaker
                                    )
                                  : undefined
                              }
                              showAudioTimestamp
                              onSelect={() =>
                                handleSafeSelectSubState(p.item.macroStateIndex, p.item)
                              }
                            />
                          ))}
                      </TrackCanvasRow>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Vertical 60fps Playhead Hairline */}
            <div
              aria-hidden="true"
              className="auteur-timeline-playhead pointer-events-none absolute top-0 bottom-0 left-0 z-30 w-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.45)]"
              style={{
                transform: `translate3d(${playheadXPx}px, 0, 0)`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
});

function scrollContainerRefProxy(ref: React.RefObject<HTMLDivElement | null>) {
  return ref;
}

const TrackRailGroupHeader = memo(function TrackRailGroupHeader({
  label,
}: {
  label: string;
}) {
  return (
    <div
      className="border-b border-border-main/80 bg-surface-subtle px-2.5 flex items-center"
      style={{height: GROUP_BAND_HEIGHT_PX}}
    >
      <span className="font-mono text-[9px] font-black uppercase tracking-[0.14em] text-text-faint truncate">
        {label}
      </span>
    </div>
  );
});

const TrackCanvasGroupBand = memo(function TrackCanvasGroupBand({
  totalWidthPx,
}: {
  totalWidthPx: number;
}) {
  return (
    <div
      className="border-b border-border-main/80 bg-surface-subtle/60"
      style={{height: GROUP_BAND_HEIGHT_PX, width: totalWidthPx}}
    />
  );
});

const TrackGroupSvgOverlay = memo(function TrackGroupSvgOverlay({
  paths,
  totalWidthPx,
  totalHeight,
  markerId,
}: {
  paths: ReadonlyArray<{id: string; d: string; isFocused: boolean}>;
  totalWidthPx: number;
  totalHeight: number;
  markerId: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-10 overflow-visible"
      style={{
        width: totalWidthPx,
        height: totalHeight,
      }}
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 8 8"
          refX="4"
          refY="4"
          markerWidth="5"
          markerHeight="5"
        >
          <circle cx="4" cy="4" r="2.2" fill="currentColor" />
        </marker>
      </defs>
      {paths.map((edge) => (
        <path
          key={edge.id}
          d={edge.d}
          fill="none"
          strokeWidth={edge.isFocused ? 1.5 : 1.15}
          markerEnd={`url(#${markerId})`}
          className={
            edge.isFocused
              ? 'text-[var(--tok-continuity)] opacity-80'
              : 'text-text-faint opacity-45'
          }
          stroke="currentColor"
        />
      ))}
    </svg>
  );
});

interface TrackRailRowProps {
  dimension: GraphDimension;
  label: string;
  heightPx: number;
  isVisible: boolean;
  isSolo: boolean;
  onToggleSolo: () => void;
  onToggleMute: () => void;
}

const TrackRailRow = memo(function TrackRailRow({
  dimension,
  label,
  heightPx,
  isVisible,
  isSolo,
  onToggleSolo,
  onToggleMute,
}: TrackRailRowProps) {
  const labels = UI_LABELS.timeline;

  return (
    <div
      className={`group border-b border-border-subtle/80 bg-surface px-2.5 flex items-center justify-between gap-1.5 ${
        isVisible ? '' : 'opacity-45'
      }`}
      style={{height: heightPx}}
    >
      <button
        type="button"
        onClick={onToggleSolo}
        title={labels.trackSoloTitle(label, isSolo)}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full"
          style={{backgroundColor: `var(--graph-dim-${dimension})`}}
        />
        <span
          className={`truncate text-[11.5px] font-medium ${
            isSolo ? 'font-bold text-text-main underline' : 'text-text-body'
          }`}
        >
          {label}
        </span>
      </button>

      <button
        type="button"
        onClick={onToggleMute}
        aria-label={labels.trackMuteAria(label, !isVisible)}
        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded text-text-faint hover:text-text-main transition-opacity cursor-pointer"
      >
        {isVisible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
      </button>
    </div>
  );
});

const TrackCanvasRow = memo(function TrackCanvasRow({
  heightPx,
  totalWidthPx,
  children,
}: {
  heightPx: number;
  totalWidthPx: number;
  children?: React.ReactNode;
}) {
  return (
    <div
      className="relative z-10 border-b border-border-subtle/80"
      style={{height: heightPx, width: totalWidthPx}}
    >
      {children}
    </div>
  );
});

interface SubStateScoreCardProps {
  item: TimelineSubStateItem;
  left: number;
  width: number;
  laneIndex: number;
  rowHeight: number;
  cardDensity: TimelineCardDensity;
  isActive: boolean;
  isCamera?: boolean;
  showAudioTimestamp?: boolean;
  speakerPalette?: SpeakerColorPalette;
  onSelect: () => void;
}

const MergedCameraClipBar = memo(function MergedCameraClipBar({
  clip,
  pxPerSecond,
  rowHeight,
  isActive,
  onSelectBeatAndCamera,
}: {
  clip: MergedCameraClip;
  pxPerSecond: number;
  rowHeight: number;
  isActive: boolean;
  onSelectBeatAndCamera: (beatIndex: number, cameraItem: TimelineSubStateItem) => void;
}) {
  const camStyle = getTrackClipStyle('camera');
  const left = clip.startSec * pxPerSecond + 3;
  const width = Math.max(14, (clip.endSec - clip.startSec) * pxPerSecond - 6);
  const clipDuration = Math.max(0.05, clip.endSec - clip.startSec);
  const showDescriptor = width >= 112 && Boolean(clip.descriptor);
  const showSlot = width >= 38;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
    const clickSec = clip.startSec + Math.max(0, Math.min(1, frac)) * clipDuration;
    const matched =
      clip.memberBeats.find(
        (m) => clickSec >= m.startSec - 1e-3 && clickSec <= m.endSec + 1e-3
      ) ?? clip.memberBeats[0];
    if (matched) {
      onSelectBeatAndCamera(matched.beatIndex, matched.cameraItem);
    }
  };

  return (
    <div
      data-substate-ids={clip.activeIds.join(' ')}
      className="absolute z-10"
      style={{
        left,
        width,
        top: 5,
        height: rowHeight - 10,
      }}
    >
      <button
        type="button"
        onClick={handleClick}
        title={clip.fullTooltip}
        className={`relative h-full w-full rounded-md border border-l-[3px] text-left transition-colors cursor-pointer overflow-hidden flex items-center gap-1.5 ${
          showSlot ? 'px-2' : 'px-0'
        } ${camStyle.surface} ${camStyle.accentBorder} ${
          isActive
            ? 'ring-2 ring-inset ring-[var(--tok-continuity)] shadow-sm'
            : 'shadow-2xs'
        }`}
      >
        {/* Subtle internal hairline ticks marking held Macro-State segments inside this shot */}
        {clip.memberBeats.length > 1 &&
          clip.memberBeats.slice(1).map((member) => {
            const pct = ((member.startSec - clip.startSec) / clipDuration) * 100;
            return (
              <span
                key={`hold-tick-${member.beatIndex}`}
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 w-px bg-sky-500/25"
                style={{left: `${pct}%`}}
              />
            );
          })}

        {showSlot && (
          <>
            <span
              className={`shrink-0 font-mono text-[10px] font-bold uppercase tracking-wide ${camStyle.text}`}
            >
              {clip.displayLabel}
            </span>
            {showDescriptor && (
              <span className="truncate font-script text-[11px] text-text-muted">
                {clip.descriptor}
              </span>
            )}
          </>
        )}
      </button>
    </div>
  );
});

const SubStateScoreCard = memo(function SubStateScoreCard({
  item,
  left,
  width,
  laneIndex,
  rowHeight,
  cardDensity,
  isActive,
  isCamera = false,
  showAudioTimestamp = false,
  speakerPalette,
  onSelect,
}: SubStateScoreCardProps) {
  const labels = UI_LABELS.timeline;
  const metrics = item.dialogueMetrics;
  const dial = item.dialogueDisplay;
  const paceStyle = metrics ? getDialoguePaceColors(metrics.paceLevel) : null;
  const trackStyle = getTrackClipStyle(item.dimension);
  const utilizationPct = metrics
    ? Math.min(100, Math.max(10, Math.round(metrics.utilization * 100)))
    : 0;
  const dimColor = `var(--graph-dim-${item.dimension})`;

  if (cardDensity === 'pills') {
    const content = formatCompactClipLabel(item, width);
    const clipSurface = dial && speakerPalette ? speakerPalette.surface : trackStyle.surface;
    const clipAccent =
      dial && speakerPalette ? speakerPalette.accentBorder : trackStyle.accentBorder;
    const clipText = dial && speakerPalette ? speakerPalette.text : trackStyle.text;
    const paceHeatClass =
      dial && metrics?.paceLevel === 'tight'
        ? 'bg-red-500'
        : dial && metrics?.paceLevel === 'brisk'
          ? 'bg-amber-500'
          : null;

    return (
      <div
        data-substate-id={item.id}
        className="absolute z-10"
        style={{
          left,
          width,
          top: laneIndex * rowHeight + 5,
          height: rowHeight - 10,
        }}
      >
        <button
          type="button"
          onClick={onSelect}
          title={item.fullText}
          className={`relative h-full w-full rounded-md border border-l-[3px] text-left transition-colors cursor-pointer overflow-hidden flex items-center justify-between gap-1.5 ${
            content.kind === 'micro' ? 'px-0' : 'px-2'
          } ${clipSurface} ${clipAccent} ${
            isActive
              ? 'ring-2 ring-inset ring-[var(--tok-continuity)] shadow-sm'
              : 'shadow-2xs'
          }`}
        >
          {content.kind === 'speaker' && (
            <span
              className={`truncate font-mono text-[10px] font-bold uppercase tracking-wide ${clipText}`}
            >
              {content.speaker}
            </span>
          )}

          {content.kind === 'speaker_line' && (
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`shrink-0 font-mono text-[10px] font-bold uppercase tracking-wide ${clipText}`}
              >
                {content.speaker}
              </span>
              <span className="truncate font-script text-[11px] text-text-main">
                “{content.primary}”
              </span>
            </div>
          )}

          {content.kind === 'tag' && (
            <span
              className={`truncate font-mono text-[9.5px] font-bold uppercase tracking-wide ${clipText}`}
            >
              {content.tag}
            </span>
          )}

          {content.kind === 'tag_text' && (
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`shrink-0 font-mono text-[9.5px] font-bold uppercase tracking-wide ${clipText}`}
              >
                {content.tag}
              </span>
              <span className="truncate font-script text-[11px] text-text-main">
                {content.primary}
              </span>
            </div>
          )}

          {content.kind === 'text' && (
            <span className={`truncate font-script text-[11px] ${clipText}`}>
              {content.primary}
            </span>
          )}

          {dial && metrics && width >= 88 && metrics.paceLevel === 'tight' && (
            <span className="shrink-0 rounded bg-red-500/18 px-1 font-mono text-[9px] font-semibold tabular-nums text-red-700 dark:text-red-300">
              {labels.dialogueRushedShortBadge(metrics.overhangSec)}
            </span>
          )}

          {paceHeatClass && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] ${paceHeatClass}`}
            />
          )}
        </button>
      </div>
    );
  }

  if (dial) {
    return (
      <div
        data-substate-id={item.id}
        className="absolute z-10"
        style={{
          left,
          width,
          top: laneIndex * rowHeight + 6,
          height: rowHeight - 12,
        }}
      >
        <button
          type="button"
          onClick={onSelect}
          title={item.fullText}
          className={`relative h-full w-full rounded-lg border border-border-main border-l-[3px] ${
            paceStyle?.accentBorder ?? 'border-l-[var(--graph-dim-dialogue)]'
          } bg-surface hover:bg-surface-subtle/60 px-2 pt-1 pb-2 text-left transition-colors cursor-pointer overflow-hidden flex flex-col justify-between ${
            isActive
              ? 'ring-2 ring-inset ring-[var(--tok-continuity)] shadow-sm'
              : 'shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between gap-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {speakerPalette && (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${speakerPalette.dot}`}
                />
              )}
              <span
                className={`truncate font-mono text-[10px] font-bold uppercase tracking-wide ${
                  speakerPalette?.text ?? ''
                }`}
                style={speakerPalette ? undefined : {color: 'var(--graph-dim-dialogue)'}}
              >
                {dial.speaker}
                {dial.verb && dial.verb !== 'says' ? ` · ${dial.verb}` : ''}
              </span>
              {width >= 190 && dial.delivery.length > 0 && (
                <span className="truncate font-script text-[10px] italic text-text-muted">
                  ({dial.delivery.join(', ')})
                </span>
              )}
              {showAudioTimestamp && width >= 150 && dial.delivery.length === 0 && (
                <span className="shrink-0 font-mono text-[9px] tabular-nums text-text-faint">
                  {formatTimelineClock(item.startSec)}
                </span>
              )}
            </div>
            {metrics && paceStyle && width >= 88 && (
              <span
                className={`shrink-0 rounded px-1 font-mono text-[9.5px] tabular-nums ${
                  metrics.paceLevel === 'comfortable'
                    ? 'font-medium text-text-faint'
                    : `font-semibold ${paceStyle.badge}`
                }`}
              >
                {metrics.paceLevel === 'tight'
                  ? width >= 150
                    ? labels.dialogueRushedBadge(metrics.overhangSec)
                    : labels.dialogueRushedShortBadge(metrics.overhangSec)
                  : metrics.paceLevel === 'brisk'
                    ? width >= 150
                      ? `${labels.paceLabels.brisk} · ${labels.dialogueEstTimeBadge(metrics.estimatedSec)}`
                      : labels.paceLabels.brisk
                    : labels.dialogueEstTimeBadge(metrics.estimatedSec)}
              </span>
            )}
          </div>

          <p className="font-script text-[12.5px] font-semibold leading-snug text-text-main line-clamp-2">
            “{dial.line}”
          </p>

          {metrics && paceStyle && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-border-subtle/70 overflow-hidden">
              <div
                className={`h-full transition-all ${paceStyle.meter}`}
                style={{width: `${utilizationPct}%`}}
              />
            </div>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      data-substate-id={item.id}
      className="absolute z-10"
      style={{
        left,
        width,
        top: laneIndex * rowHeight + 6,
        height: rowHeight - 12,
      }}
    >
      <button
        type="button"
        onClick={onSelect}
        title={item.fullText}
        className={`relative h-full w-full rounded-lg border border-border-main bg-surface hover:bg-surface-subtle/80 px-2 py-1 text-left transition-colors cursor-pointer overflow-hidden flex flex-col justify-between ${
          isActive
            ? 'ring-2 ring-inset ring-[var(--tok-continuity)] shadow-sm'
            : 'shadow-2xs'
        }`}
      >
        <div className="flex items-center justify-between gap-1 min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <span
              className="truncate font-mono text-[10px] font-bold uppercase tracking-wide"
              style={{color: dimColor}}
            >
              {item.displayLabel}
            </span>
            {showAudioTimestamp && width >= 104 && (
              <span className="shrink-0 font-mono text-[9px] tabular-nums text-text-faint">
                {formatTimelineClock(item.startSec)}
              </span>
            )}
          </div>
        </div>

        <p
          className={`font-script text-[11.5px] leading-tight text-text-main ${
            isCamera ? 'truncate' : 'line-clamp-2'
          }`}
        >
          {item.previewText}
        </p>
      </button>
    </div>
  );
});
