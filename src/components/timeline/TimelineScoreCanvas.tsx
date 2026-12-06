import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Eye, EyeOff} from 'lucide-react';
import type {GraphDimension} from '../../ui/canvas/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  formatTimelineClock,
  type TimelineModel,
  type TimelinePaceLevel,
  type TimelineSubStateItem,
  type TimelineTrackFilter,
  type TimelineZoomMode,
} from '../../ui/timeline/index.ts';

export interface TimelineScoreCanvasProps {
  model: TimelineModel;
  zoomMode: TimelineZoomMode;
  currentTimeSec: number;
  isPlaying: boolean;
  focusedBeatIndex: number;
  activeSubStateIds: readonly string[];
  focusTarget?: {
    seq: number;
    beatIndex: number;
    subStateId: string | null;
  } | null;
  trackFilter: TimelineTrackFilter;
  soloTrack: GraphDimension | null;
  mutedTracks: ReadonlySet<GraphDimension>;
  onSeek: (timeSec: number) => void;
  onSelectBeat: (beatIndex: number) => void;
  onSelectSubState: (beatIndex: number, subState: TimelineSubStateItem) => void;
  onChangeTrackFilter: (next: TimelineTrackFilter) => void;
  onToggleTrackSolo: (dimension: GraphDimension) => void;
  onToggleTrackMute: (dimension: GraphDimension) => void;
  onShowAllTracks: () => void;
}

const TRACK_LABEL_WIDTH_PX = 148;
const CAMERA_ROW_HEIGHT_PX = 58;
const TRACK_ROW_HEIGHT_PX = 76;
const DIALOGUE_ROW_HEIGHT_PX = 88;
const MUTED_ROW_HEIGHT_PX = 34;
const GROUP_BAND_HEIGHT_PX = 22;
const MAX_CANVAS_WIDTH_PX = 14000;
const PAN_DRAG_THRESHOLD_PX = 4;

function getTrackRowHeight(dim: GraphDimension): number {
  if (dim === 'camera') return CAMERA_ROW_HEIGHT_PX;
  if (dim === 'dialogue') return DIALOGUE_ROW_HEIGHT_PX;
  return TRACK_ROW_HEIGHT_PX;
}

interface PackedTrackPlacement {
  item: TimelineSubStateItem;
  left: number;
  width: number;
  laneIndex: number;
}

interface PackedTrackResult {
  placements: PackedTrackPlacement[];
  laneCount: number;
}

function packTrackLanes(
  items: readonly TimelineSubStateItem[],
  pxPerSecond: number,
  isCamera: boolean
): PackedTrackResult {
  if (items.length === 0) return {placements: [], laneCount: 1};

  const sorted = [...items].sort((a, b) =>
    a.startSec !== b.startSec
      ? a.startSec - b.startSec
      : a.macroStateIndex !== b.macroStateIndex
        ? a.macroStateIndex - b.macroStateIndex
        : a.subStateIndex - b.subStateIndex
  );

  const laneRightEdges: number[] = [];
  const placements: PackedTrackPlacement[] = [];
  const minW = isCamera ? 32 : 48;

  for (const item of sorted) {
    const left = item.startSec * pxPerSecond + 4;
    const width = Math.max(minW, (item.endSec - item.startSec) * pxPerSecond - 8);

    let assignedLane = -1;
    for (let lane = 0; lane < laneRightEdges.length; lane++) {
      if (laneRightEdges[lane] <= left - 4) {
        assignedLane = lane;
        break;
      }
    }
    if (assignedLane === -1) {
      assignedLane = laneRightEdges.length;
      laneRightEdges.push(0);
    }
    laneRightEdges[assignedLane] = left + width;

    placements.push({item, left, width, laneIndex: assignedLane});
  }

  return {placements, laneCount: Math.max(1, laneRightEdges.length)};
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
  badge: string;
  meter: string;
} {
  switch (level) {
    case 'comfortable':
      return {
        accentBorder: 'border-l-emerald-500/70',
        badge: 'text-text-faint',
        meter: 'bg-emerald-500/75',
      };
    case 'brisk':
      return {
        accentBorder: 'border-l-amber-500',
        badge: 'bg-amber-500/18 text-amber-700 dark:text-amber-300',
        meter: 'bg-amber-500',
      };
    case 'tight':
      return {
        accentBorder: 'border-l-red-500',
        badge: 'bg-red-500/18 text-red-700 dark:text-red-300',
        meter: 'bg-red-500',
      };
  }
}

function buildTrackSvgPaths(
  itemsList: readonly TimelineSubStateItem[][],
  rowTopYByDim: ReadonlyMap<GraphDimension, number>,
  laneBySubStateId: ReadonlyMap<string, number>,
  pxPerSecond: number,
  focusedBeatIndex: number,
  isTrackVisible: (dim: GraphDimension) => boolean,
  beatIndices: readonly number[]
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

      const lane1 = laneBySubStateId.get(prev.id) ?? 0;
      const lane2 = laneBySubStateId.get(curr.id) ?? 0;
      const rowH1 = getTrackRowHeight(prev.dimension);
      const rowH2 = getTrackRowHeight(curr.dimension);
      const y1 = top1 + lane1 * rowH1 + rowH1 / 2;
      const y2 = top2 + lane2 * rowH2 + rowH2 / 2;

      const prevLeft = prev.startSec * pxPerSecond + 4;
      const prevWidth = Math.max(48, (prev.endSec - prev.startSec) * pxPerSecond - 8);
      const currLeft = curr.startSec * pxPerSecond + 4;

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
        d = `M ${startX} ${y1 + (y2 > y1 ? 18 : -18)} L ${startX} ${midY} L ${Math.max(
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
  currentTimeSec,
  isPlaying,
  focusedBeatIndex,
  activeSubStateIds,
  focusTarget = null,
  trackFilter,
  soloTrack,
  mutedTracks,
  onSeek,
  onSelectBeat,
  onSelectSubState,
  onChangeTrackFilter,
  onToggleTrackSolo,
  onToggleTrackMute,
  onShowAllTracks,
}: TimelineScoreCanvasProps) {
  const labels = UI_LABELS.timeline;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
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

  const activeSet = useMemo(() => new Set(activeSubStateIds), [activeSubStateIds]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      setViewportWidth(Math.max(240, el.clientWidth - TRACK_LABEL_WIDTH_PX));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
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
    const el = scrollContainerRef.current;
    if (!el) return;
    const playheadX = currentTimeSec * pxPerSecond;
    const visibleStart = el.scrollLeft;
    const visibleEnd = visibleStart + (el.clientWidth - TRACK_LABEL_WIDTH_PX);
    if (playheadX > visibleEnd - 48 || playheadX < visibleStart) {
      el.scrollLeft = Math.max(0, playheadX - 80);
    }
  }, [currentTimeSec, isPlaying, pxPerSecond, zoomMode]);

  // Center the targeted Macro-State or Sub-State card when clicked from Cue Cards or stepped with Arrow keys
  useEffect(() => {
    if (!focusTarget) return;
    const el = scrollContainerRef.current;
    if (!el) return;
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
    const visibleWidth = Math.max(120, el.clientWidth - TRACK_LABEL_WIDTH_PX);
    const nextLeft =
      zoomMode === 'fit' ? el.scrollLeft : Math.max(0, centerX - visibleWidth / 2);

    let nextTop = el.scrollTop;
    if (focusTarget.subStateId) {
      const escapedId = focusTarget.subStateId.replace(/"/g, '\\"');
      const cardEl = el.querySelector<HTMLElement>(`[data-substate-id="${escapedId}"]`);
      if (cardEl) {
        const containerRect = el.getBoundingClientRect();
        const cardRect = cardEl.getBoundingClientRect();
        if (
          cardRect.top < containerRect.top + 80 ||
          cardRect.bottom > containerRect.bottom - 12
        ) {
          nextTop = Math.max(
            0,
            el.scrollTop +
              (cardRect.top - containerRect.top) -
              (containerRect.height / 2 - cardRect.height / 2)
          );
        }
      }
    }

    if (typeof el.scrollTo === 'function') {
      el.scrollTo({left: nextLeft, top: nextTop, behavior: 'smooth'});
    } else {
      el.scrollLeft = nextLeft;
      el.scrollTop = nextTop;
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
    const el = scrollContainerRef.current;
    if (!el) return;
    panStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startScrollTop: el.scrollTop,
      didDrag: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const el = scrollContainerRef.current;
    if (!pan || !el || pan.pointerId !== e.pointerId) return;

    const dx = e.clientX - pan.startX;
    const dy = e.clientY - pan.startY;
    if (!pan.didDrag && Math.hypot(dx, dy) >= PAN_DRAG_THRESHOLD_PX) {
      pan.didDrag = true;
      setIsPanning(true);
      el.setPointerCapture(e.pointerId);
    }
    if (pan.didDrag) {
      el.scrollLeft = pan.startScrollLeft - dx;
      el.scrollTop = pan.startScrollTop - dy;
    }
  };

  const handleCanvasPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const el = scrollContainerRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;

    if (pan.didDrag) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
    panStateRef.current = null;
    setIsPanning(false);
    if (el && el.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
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

  const hasAnyTrackFiltered =
    trackFilter !== 'all' || soloTrack !== null || mutedTracks.size > 0;

  const showVisualSection = trackFilter === 'all' && model.visualTracks.length > 0;
  const visibleAudioTracks = useMemo(
    () =>
      trackFilter === 'dialogue'
        ? model.audioTracks.filter((dim) => dim === 'dialogue')
        : model.audioTracks,
    [model.audioTracks, trackFilter]
  );

  const isAudioTrackVisible = useCallback(
    (dim: GraphDimension) =>
      isTrackVisible(dim) && (trackFilter !== 'dialogue' || dim === 'dialogue'),
    [isTrackVisible, trackFilter]
  );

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

  // Pack overlapping cards into clean sub-rows within the same track section
  const packedByDimension = useMemo(() => {
    const map = new Map<GraphDimension, PackedTrackResult>();
    const laneBySubStateId = new Map<string, number>();

    if (hasCameraTrack) {
      const camItems = model.macroStates.flatMap((c) => c.cameraSubStates);
      const packed = packTrackLanes(camItems, pxPerSecond, true);
      map.set('camera', packed);
      packed.placements.forEach((p) => laneBySubStateId.set(p.item.id, p.laneIndex));
    }

    for (const dim of nonCameraVisualTracks) {
      const items = model.macroStates.flatMap((c) =>
        c.visualSubStates.filter((ss) => ss.dimension === dim)
      );
      const packed = packTrackLanes(items, pxPerSecond, false);
      map.set(dim, packed);
      packed.placements.forEach((p) => laneBySubStateId.set(p.item.id, p.laneIndex));
    }

    for (const dim of model.audioTracks) {
      const items = model.macroStates.flatMap((c) =>
        c.audioSubStates.filter((ss) => ss.dimension === dim)
      );
      const packed = packTrackLanes(items, pxPerSecond, false);
      map.set(dim, packed);
      packed.placements.forEach((p) => laneBySubStateId.set(p.item.id, p.laneIndex));
    }

    return {map, laneBySubStateId};
  }, [hasCameraTrack, model.audioTracks, model.macroStates, nonCameraVisualTracks, pxPerSecond]);

  const visualLayout = useMemo(() => {
    const rowTopYByDim = new Map<GraphDimension, number>();
    let yCursor = 0;
    for (const dim of nonCameraVisualTracks) {
      const visible = isTrackVisible(dim);
      const laneCount = packedByDimension.map.get(dim)?.laneCount ?? 1;
      const height = visible ? laneCount * getTrackRowHeight(dim) : MUTED_ROW_HEIGHT_PX;
      rowTopYByDim.set(dim, yCursor);
      yCursor += height;
    }
    return {rowTopYByDim, totalHeight: Math.max(0, yCursor)};
  }, [isTrackVisible, nonCameraVisualTracks, packedByDimension.map]);

  const audioLayout = useMemo(() => {
    const rowTopYByDim = new Map<GraphDimension, number>();
    let yCursor = 0;
    for (const dim of visibleAudioTracks) {
      const visible = isTrackVisible(dim);
      const laneCount = packedByDimension.map.get(dim)?.laneCount ?? 1;
      const height = visible ? laneCount * getTrackRowHeight(dim) : MUTED_ROW_HEIGHT_PX;
      rowTopYByDim.set(dim, yCursor);
      yCursor += height;
    }
    return {rowTopYByDim, totalHeight: Math.max(0, yCursor)};
  }, [isTrackVisible, packedByDimension.map, visibleAudioTracks]);

  const beatIndices = useMemo(
    () => model.macroStates.map((c) => c.beatIndex),
    [model.macroStates]
  );

  const visualArrowPaths = useMemo(
    () =>
      buildTrackSvgPaths(
        model.macroStates.map((c) => c.visualSubStates),
        visualLayout.rowTopYByDim,
        packedByDimension.laneBySubStateId,
        pxPerSecond,
        focusedBeatIndex,
        isTrackVisible,
        beatIndices
      ),
    [
      beatIndices,
      focusedBeatIndex,
      isTrackVisible,
      model.macroStates,
      packedByDimension.laneBySubStateId,
      pxPerSecond,
      visualLayout.rowTopYByDim,
    ]
  );

  const audioArrowPaths = useMemo(
    () =>
      buildTrackSvgPaths(
        model.macroStates.map((c) => c.audioSubStates),
        audioLayout.rowTopYByDim,
        packedByDimension.laneBySubStateId,
        pxPerSecond,
        focusedBeatIndex,
        isAudioTrackVisible,
        beatIndices
      ),
    [
      audioLayout.rowTopYByDim,
      beatIndices,
      focusedBeatIndex,
      isAudioTrackVisible,
      model.macroStates,
      packedByDimension.laneBySubStateId,
      pxPerSecond,
    ]
  );

  const playheadXPx = Math.min(
    Math.max(0, totalWidthPx - 2),
    Math.max(0, currentTimeSec * pxPerSecond)
  );

  return (
    <div
      ref={scrollContainerRef}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerEnd}
      onPointerCancel={handleCanvasPointerEnd}
      className={`auteur-pane-scroll relative flex-1 min-h-0 overflow-y-auto bg-app select-none ${
        zoomMode === 'fit' ? 'overflow-x-hidden' : 'overflow-x-auto'
      } ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
    >
      <div
        className="relative flex flex-col"
        style={{width: TRACK_LABEL_WIDTH_PX + totalWidthPx}}
      >
        {/* Sticky Top Header: Time Ruler + Macro-State / Shot Chamber Row */}
        <div className="sticky top-0 z-20 flex border-b border-border-main bg-surface/95 backdrop-blur">
          <div
            data-track-rail="true"
            className="sticky left-0 z-30 shrink-0 border-r border-border-main bg-surface px-2 py-1.5 flex flex-col justify-between gap-1 cursor-default"
            style={{width: TRACK_LABEL_WIDTH_PX}}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-text-faint truncate">
                {labels.tracksRailHeading}
              </span>
              {hasAnyTrackFiltered && (
                <button
                  type="button"
                  onClick={onShowAllTracks}
                  className="text-[9.5px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer shrink-0"
                >
                  {labels.trackShowAll}
                </button>
              )}
            </div>
            <div
              role="group"
              aria-label={labels.trackFilterGroupAria}
              className="grid grid-cols-3 rounded-md border border-border-main bg-surface-subtle/70 p-0.5 gap-0.5"
            >
              {(['all', 'audio', 'dialogue'] as const).map((filterKey) => {
                const active = trackFilter === filterKey;
                return (
                  <button
                    key={filterKey}
                    type="button"
                    aria-pressed={active}
                    title={labels.trackFilterTitles[filterKey]}
                    onClick={() => onChangeTrackFilter(filterKey)}
                    className={`rounded px-1 py-0.5 font-mono text-[9.5px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-surface font-semibold text-text-main shadow-2xs ring-1 ring-border-main'
                        : 'font-medium text-text-muted hover:text-text-main'
                    }`}
                  >
                    {labels.trackFilterLabels[filterKey]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative flex-1 overflow-hidden" style={{width: totalWidthPx}}>
            {/* 1. Time Ruler (Click/Drag to Scrub) */}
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

            {/* 2. Shot Chambers + S1..SN Column Headers */}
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

        {/* Body: Decoupled Visual & Audio Track Groups + Playhead */}
        <div className="relative flex-1 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 z-0"
            style={{left: TRACK_LABEL_WIDTH_PX, width: totalWidthPx}}
          >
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
                      <span className="sticky top-18 ml-1 inline-block rounded bg-surface/90 px-1 font-mono text-[9px] font-bold tracking-wider text-rose-500">
                        {col.cameraTransition === 'RECALL'
                          ? labels.recallDividerLabel
                          : labels.cutDividerLabel}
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

          {/* SECTION 1: VISUAL TRACKS */}
          {showVisualSection && (
            <div>
              <TrackGroupDivider label={labels.trackGroupVisual} totalWidthPx={totalWidthPx} />

              {hasCameraTrack && (() => {
                const packedCam = packedByDimension.map.get('camera');
                const visible = isTrackVisible('camera');
                const heightPx = visible
                  ? (packedCam?.laneCount ?? 1) * CAMERA_ROW_HEIGHT_PX
                  : MUTED_ROW_HEIGHT_PX;
                return (
                  <TimelineTrackRow
                    dimension="camera"
                    label={labels.trackLabels.camera}
                    heightPx={heightPx}
                    isVisible={visible}
                    isSolo={soloTrack === 'camera'}
                    totalWidthPx={totalWidthPx}
                    onToggleSolo={() => onToggleTrackSolo('camera')}
                    onToggleMute={() => onToggleTrackMute('camera')}
                  >
                    {visible &&
                      packedCam?.placements.map((p) => (
                        <SubStateScoreCard
                          key={p.item.id}
                          item={p.item}
                          left={p.left}
                          width={p.width}
                          laneIndex={p.laneIndex}
                          rowHeight={CAMERA_ROW_HEIGHT_PX}
                          isActive={activeSet.has(p.item.id)}
                          isCamera
                          onSelect={() =>
                            handleSafeSelectSubState(p.item.macroStateIndex, p.item)
                          }
                        />
                      ))}
                  </TimelineTrackRow>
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
                    const rowHeight = getTrackRowHeight(dim);
                    const heightPx = visible
                      ? (packed?.laneCount ?? 1) * rowHeight
                      : MUTED_ROW_HEIGHT_PX;
                    return (
                      <TimelineTrackRow
                        key={dim}
                        dimension={dim}
                        label={labels.trackLabels[dim]}
                        heightPx={heightPx}
                        isVisible={visible}
                        isSolo={soloTrack === dim}
                        totalWidthPx={totalWidthPx}
                        onToggleSolo={() => onToggleTrackSolo(dim)}
                        onToggleMute={() => onToggleTrackMute(dim)}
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
                              isActive={activeSet.has(p.item.id)}
                              onSelect={() =>
                                handleSafeSelectSubState(p.item.macroStateIndex, p.item)
                              }
                            />
                          ))}
                      </TimelineTrackRow>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: AUDIO TRACKS */}
          {visibleAudioTracks.length > 0 ? (
            <div>
              <TrackGroupDivider label={labels.trackGroupAudio} totalWidthPx={totalWidthPx} />

              <div className="relative">
                {audioArrowPaths.length > 0 && (
                  <TrackGroupSvgOverlay
                    paths={audioArrowPaths}
                    totalWidthPx={totalWidthPx}
                    totalHeight={audioLayout.totalHeight}
                    markerId="timeline-arrow-audio"
                  />
                )}
                {visibleAudioTracks.map((dim) => {
                  const visible = isTrackVisible(dim);
                  const packed = packedByDimension.map.get(dim);
                  const rowHeight = getTrackRowHeight(dim);
                  const heightPx = visible
                    ? (packed?.laneCount ?? 1) * rowHeight
                    : MUTED_ROW_HEIGHT_PX;
                  return (
                    <TimelineTrackRow
                      key={dim}
                      dimension={dim}
                      label={labels.trackLabels[dim]}
                      heightPx={heightPx}
                      isVisible={visible}
                      isSolo={soloTrack === dim}
                      totalWidthPx={totalWidthPx}
                      onToggleSolo={() => onToggleTrackSolo(dim)}
                      onToggleMute={() => onToggleTrackMute(dim)}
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
                            isActive={activeSet.has(p.item.id)}
                            showAudioTimestamp
                            onSelect={() =>
                              handleSafeSelectSubState(p.item.macroStateIndex, p.item)
                            }
                          />
                        ))}
                    </TimelineTrackRow>
                  );
                })}
              </div>
            </div>
          ) : (
            trackFilter === 'dialogue' && (
              <div className="flex items-center justify-center py-10 px-4 text-xs font-mono text-text-faint">
                {labels.trackFilterEmptyDialogue}
              </div>
            )
          )}

          {/* Vertical 60fps Playhead Hairline */}
          <div
            aria-hidden="true"
            className="auteur-timeline-playhead pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.45)]"
            style={{
              left: TRACK_LABEL_WIDTH_PX,
              transform: `translate3d(${playheadXPx}px, 0, 0)`,
            }}
          />
        </div>
      </div>
    </div>
  );
});

const TrackGroupDivider = memo(function TrackGroupDivider({
  label,
  totalWidthPx,
}: {
  label: string;
  totalWidthPx: number;
}) {
  return (
    <div
      className="flex border-b border-border-main/80 bg-surface-subtle/75"
      style={{height: GROUP_BAND_HEIGHT_PX}}
    >
      <div
        data-track-rail="true"
        className="sticky left-0 z-20 shrink-0 border-r border-border-main bg-surface-subtle px-2.5 flex items-center cursor-default"
        style={{width: TRACK_LABEL_WIDTH_PX}}
      >
        <span className="font-mono text-[9px] font-black uppercase tracking-[0.14em] text-text-faint">
          {label}
        </span>
      </div>
      <div className="flex-1" style={{width: totalWidthPx}} />
    </div>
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
      className="pointer-events-none absolute top-0 z-10 overflow-visible"
      style={{
        left: TRACK_LABEL_WIDTH_PX,
        width: totalWidthPx,
        height: totalHeight,
      }}
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 8 8"
          refX="6.5"
          refY="4"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 7 4 L 1 6.5 z" fill="currentColor" />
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

interface TimelineTrackRowProps {
  dimension: GraphDimension;
  label: string;
  heightPx: number;
  isVisible: boolean;
  isSolo: boolean;
  totalWidthPx: number;
  onToggleSolo: () => void;
  onToggleMute: () => void;
  children?: React.ReactNode;
}

const TimelineTrackRow = memo(function TimelineTrackRow({
  dimension,
  label,
  heightPx,
  isVisible,
  isSolo,
  totalWidthPx,
  onToggleSolo,
  onToggleMute,
  children,
}: TimelineTrackRowProps) {
  const labels = UI_LABELS.timeline;

  return (
    <div
      className="relative flex border-b border-border-subtle/80 transition-[height] duration-150"
      style={{height: heightPx}}
    >
      <div
        data-track-rail="true"
        className={`group sticky left-0 z-20 shrink-0 border-r border-border-main bg-surface px-2.5 flex items-center justify-between gap-1.5 cursor-default ${
          isVisible ? '' : 'opacity-45'
        }`}
        style={{width: TRACK_LABEL_WIDTH_PX}}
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

      <div className="relative z-10 flex-1" style={{width: totalWidthPx}}>
        {children}
      </div>
    </div>
  );
});

interface SubStateScoreCardProps {
  item: TimelineSubStateItem;
  left: number;
  width: number;
  laneIndex: number;
  rowHeight: number;
  isActive: boolean;
  isCamera?: boolean;
  showAudioTimestamp?: boolean;
  onSelect: () => void;
}

const SubStateScoreCard = memo(function SubStateScoreCard({
  item,
  left,
  width,
  laneIndex,
  rowHeight,
  isActive,
  isCamera = false,
  showAudioTimestamp = false,
  onSelect,
}: SubStateScoreCardProps) {
  const labels = UI_LABELS.timeline;
  const metrics = item.dialogueMetrics;
  const dial = item.dialogueDisplay;
  const paceStyle = metrics ? getDialoguePaceColors(metrics.paceLevel) : null;
  const utilizationPct = metrics
    ? Math.min(100, Math.max(10, Math.round(metrics.utilization * 100)))
    : 0;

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
          } bg-surface hover:bg-surface-subtle/60 px-2 pt-1 pb-2 text-left transition-all cursor-pointer overflow-hidden flex flex-col justify-between ${
            isActive
              ? 'ring-2 ring-inset ring-[var(--tok-continuity)] shadow-sm'
              : 'shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between gap-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="truncate font-mono text-[10px] font-bold uppercase tracking-wide"
                style={{color: 'var(--graph-dim-dialogue)'}}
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
        className={`relative h-full w-full rounded-lg border border-border-main bg-surface hover:bg-surface-subtle/80 px-2 py-1 text-left transition-all cursor-pointer overflow-hidden flex flex-col justify-between ${
          isActive
            ? 'ring-2 ring-inset ring-[var(--tok-continuity)] shadow-sm'
            : 'shadow-2xs'
        }`}
      >
        <div className="flex items-center justify-between gap-1 min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <span
              className="truncate font-mono text-[10px] font-bold uppercase tracking-wide"
              style={{color: `var(--graph-dim-${item.dimension})`}}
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
