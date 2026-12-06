import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Eye, EyeOff} from 'lucide-react';
import type {GraphDimension} from '../../ui/canvas/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  formatTimelineClock,
  type TimelineMacroStateColumn,
  type TimelineModel,
  type TimelinePaceLevel,
  type TimelineSubStateItem,
  type TimelineZoomMode,
} from '../../ui/timeline/index.ts';

export interface TimelineScoreCanvasProps {
  model: TimelineModel;
  zoomMode: TimelineZoomMode;
  currentTimeSec: number;
  isPlaying: boolean;
  focusedBeatIndex: number;
  activeSubStateId: string | null;
  soloTrack: GraphDimension | null;
  mutedTracks: ReadonlySet<GraphDimension>;
  onSeek: (timeSec: number) => void;
  onSelectBeat: (beatIndex: number) => void;
  onToggleTrackSolo: (dimension: GraphDimension) => void;
  onToggleTrackMute: (dimension: GraphDimension) => void;
  onShowAllTracks: () => void;
}

const TRACK_LABEL_WIDTH_PX = 124;
const CAMERA_ROW_HEIGHT_PX = 58;
const CASCADE_ROW_HEIGHT_PX = 76;
const MUTED_ROW_HEIGHT_PX = 34;
const MAX_CANVAS_WIDTH_PX = 14000;

function getZoomBasePxPerSec(zoomMode: TimelineZoomMode): number {
  switch (zoomMode) {
    case '1x':
      return 140;
    case '1.5x':
      return 210;
    case '2x':
      return 280;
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
  card: string;
  badge: string;
} {
  switch (level) {
    case 'comfortable':
      return {
        card: 'border-emerald-500/45 bg-emerald-500/8',
        badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      };
    case 'brisk':
      return {
        card: 'border-amber-500/55 bg-amber-500/10',
        badge: 'bg-amber-500/18 text-amber-700 dark:text-amber-300',
      };
    case 'tight':
      return {
        card: 'border-red-500/60 bg-red-500/10',
        badge: 'bg-red-500/18 text-red-700 dark:text-red-300',
      };
  }
}

export const TimelineScoreCanvas = memo(function TimelineScoreCanvas({
  model,
  zoomMode,
  currentTimeSec,
  isPlaying,
  focusedBeatIndex,
  activeSubStateId,
  soloTrack,
  mutedTracks,
  onSeek,
  onSelectBeat,
  onToggleTrackSolo,
  onToggleTrackMute,
  onShowAllTracks,
}: TimelineScoreCanvasProps) {
  const labels = UI_LABELS.timeline;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(800);
  const [isScrubbing, setIsScrubbing] = useState(false);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      setViewportWidth(Math.max(320, el.clientWidth - TRACK_LABEL_WIDTH_PX));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pxPerSecond = useMemo(() => {
    const dur = Math.max(0.5, model.totalDurationSec);
    if (zoomMode === 'fit') {
      const fitPx = Math.max(42, (viewportWidth - 16) / dur);
      return Math.min(360, fitPx);
    }
    const base = getZoomBasePxPerSec(zoomMode);
    if (dur * base > MAX_CANVAS_WIDTH_PX) {
      return Math.max(24, MAX_CANVAS_WIDTH_PX / dur);
    }
    return base;
  }, [model.totalDurationSec, viewportWidth, zoomMode]);

  const totalWidthPx = useMemo(
    () => Math.max(viewportWidth, Math.ceil(model.totalDurationSec * pxPerSecond)),
    [model.totalDurationSec, pxPerSecond, viewportWidth]
  );

  // Keep playhead in view during playback when zoomed horizontally
  useEffect(() => {
    if (!isPlaying) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const playheadX = currentTimeSec * pxPerSecond;
    const visibleStart = el.scrollLeft;
    const visibleEnd = visibleStart + (el.clientWidth - TRACK_LABEL_WIDTH_PX);
    if (playheadX > visibleEnd - 48 || playheadX < visibleStart) {
      el.scrollLeft = Math.max(0, playheadX - 80);
    }
  }, [currentTimeSec, isPlaying, pxPerSecond]);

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

  const hasCameraTrack = model.activeTracks[0] === 'camera';
  const cascadeTracks = useMemo(
    () => model.activeTracks.filter((dim) => dim !== 'camera'),
    [model.activeTracks]
  );

  // Compute Y centers for each cascade track row so SVG `->` wires align even if rows collapse
  const cascadeLayout = useMemo(() => {
    const centerYByDim = new Map<GraphDimension, number>();
    let yCursor = 0;
    for (const dim of cascadeTracks) {
      const visible = isTrackVisible(dim);
      const height = visible ? CASCADE_ROW_HEIGHT_PX : MUTED_ROW_HEIGHT_PX;
      centerYByDim.set(dim, yCursor + height / 2);
      yCursor += height;
    }
    return {centerYByDim, totalHeight: Math.max(0, yCursor)};
  }, [cascadeTracks, isTrackVisible]);

  // Build inline SVG `->` staircase elbow paths inside each Macro-State
  const cascadeArrowPaths = useMemo(() => {
    const paths: Array<{
      id: string;
      d: string;
      isFocused: boolean;
    }> = [];

    for (const col of model.macroStates) {
      const visibleItems = col.cascadeSubStates.filter((ss) =>
        isTrackVisible(ss.dimension)
      );
      if (visibleItems.length < 2) continue;

      const isFocused = col.beatIndex === focusedBeatIndex;

      for (let i = 1; i < visibleItems.length; i++) {
        const prev = visibleItems[i - 1];
        const curr = visibleItems[i];
        const y1 = cascadeLayout.centerYByDim.get(prev.dimension);
        const y2 = cascadeLayout.centerYByDim.get(curr.dimension);
        if (y1 === undefined || y2 === undefined) continue;

        const prevLeft = prev.startSec * pxPerSecond + 4;
        const prevWidth = Math.max(44, (prev.endSec - prev.startSec) * pxPerSecond - 8);
        const currLeft = curr.startSec * pxPerSecond + 4;

        const x1 = prevLeft + prevWidth;
        const x2 = currLeft;

        let d: string;
        if (Math.abs(y1 - y2) < 1) {
          d = `M ${x1} ${y1} L ${Math.max(x1 + 4, x2)} ${y2}`;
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
          // Compressed columns: drop vertically from prev center toward curr left edge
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
    }

    return paths;
  }, [
    cascadeLayout.centerYByDim,
    focusedBeatIndex,
    isTrackVisible,
    model.macroStates,
    pxPerSecond,
  ]);

  return (
    <div
      ref={scrollContainerRef}
      className="relative flex-1 min-h-0 overflow-auto bg-app select-none"
    >
      <div
        className="relative min-w-full flex flex-col"
        style={{width: TRACK_LABEL_WIDTH_PX + totalWidthPx}}
      >
        {/* Sticky Top Header: Time Ruler + Macro-State / Shot Chamber Row */}
        <div className="sticky top-0 z-20 flex border-b border-border-main bg-surface/95 backdrop-blur">
          {/* Top-Left Corner Cell */}
          <div
            className="sticky left-0 z-30 shrink-0 border-r border-border-main bg-surface px-2.5 py-1.5 flex flex-col justify-between"
            style={{width: TRACK_LABEL_WIDTH_PX}}
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-faint">
              {labels.wpmLabel} · {model.wpmBaseline}
            </span>
            {hasAnyTrackFiltered && (
              <button
                type="button"
                onClick={onShowAllTracks}
                className="text-left text-[10.5px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {labels.trackShowAll}
              </button>
            )}
          </div>

          {/* Right Header Stack (Ruler + Shot Chambers + S# Columns) */}
          <div className="relative flex-1" style={{width: totalWidthPx}}>
            {/* 1. Time Ruler (Click/Drag to Scrub) */}
            <div
              ref={rulerRef}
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
              className="relative h-7 border-b border-border-subtle bg-surface-subtle/50 cursor-ew-resize touch-none"
            >
              {ticks.map((sec) => {
                const leftPx = sec * pxPerSecond;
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

              {/* Playhead Cap on Ruler */}
              <div
                aria-hidden="true"
                className="auteur-timeline-playhead pointer-events-none absolute top-0 bottom-0 z-30 -ml-[5px] flex flex-col items-center"
                style={{transform: `translate3d(${currentTimeSec * pxPerSecond}px, 0, 0)`}}
              >
                <div className="h-2.5 w-2.5 rotate-45 bg-rose-500 shadow-xs mt-0.5 rounded-[1px]" />
              </div>
            </div>

            {/* 2. Shot Chambers + S1..SN Column Headers */}
            <div className="relative h-11 bg-surface">
              {/* Shot Chamber HOLD Bridges */}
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

              {/* Macro-State Column Headers */}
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
                    onClick={() => onSelectBeat(col.beatIndex)}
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
                    {width >= 72 && (
                      <span className="font-mono text-[10px] tabular-nums text-text-muted truncate">
                        {isEstimated ? '~' : ''}
                        {col.durationSec.toFixed(1)}s
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Body: Track Rows + Column Hairlines + SVG `->` Cascade + Playhead */}
        <div className="relative flex-1">
          {/* Background Column Highlights, Gaps & Cut Dividers */}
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
                      <span className="sticky top-18 ml-1 inline-block rounded bg-surface/90 px-1 py-0.2 font-mono text-[9px] font-bold tracking-wider text-rose-500">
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

          {/* Camera Row (Full Macro-State Optical Track) */}
          {hasCameraTrack && (
            <TimelineTrackRow
              dimension="camera"
              label={labels.trackLabels.camera}
              heightPx={isTrackVisible('camera') ? CAMERA_ROW_HEIGHT_PX : MUTED_ROW_HEIGHT_PX}
              isVisible={isTrackVisible('camera')}
              isSolo={soloTrack === 'camera'}
              totalWidthPx={totalWidthPx}
              onToggleSolo={() => onToggleTrackSolo('camera')}
              onToggleMute={() => onToggleTrackMute('camera')}
            >
              {isTrackVisible('camera') &&
                model.macroStates.map((col) =>
                  col.cameraSubStates.map((ss) => (
                    <SubStateScoreCard
                      key={ss.id}
                      item={ss}
                      col={col}
                      pxPerSecond={pxPerSecond}
                      isActive={ss.id === activeSubStateId}
                      isCamera
                      onSelect={() => onSelectBeat(col.beatIndex)}
                    />
                  ))
                )}
            </TimelineTrackRow>
          )}

          {/* Cascade Rows + Inline SVG `->` Elbow Connectors */}
          <div className="relative">
            {cascadeTracks.length > 0 && cascadeArrowPaths.length > 0 && (
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute top-0 z-10 overflow-visible"
                style={{
                  left: TRACK_LABEL_WIDTH_PX,
                  width: totalWidthPx,
                  height: cascadeLayout.totalHeight,
                }}
              >
                <defs>
                  <marker
                    id="timeline-arrow-head"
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
                {cascadeArrowPaths.map((edge) => (
                  <path
                    key={edge.id}
                    d={edge.d}
                    fill="none"
                    strokeWidth={edge.isFocused ? 1.6 : 1.2}
                    markerEnd="url(#timeline-arrow-head)"
                    className={
                      edge.isFocused
                        ? 'text-[var(--tok-continuity)] opacity-85'
                        : 'text-text-faint opacity-55'
                    }
                    stroke="currentColor"
                  />
                ))}
              </svg>
            )}

            {cascadeTracks.map((dim) => {
              const visible = isTrackVisible(dim);
              const heightPx = visible ? CASCADE_ROW_HEIGHT_PX : MUTED_ROW_HEIGHT_PX;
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
                    model.macroStates.map((col) =>
                      col.cascadeSubStates
                        .filter((ss) => ss.dimension === dim)
                        .map((ss) => (
                          <SubStateScoreCard
                            key={ss.id}
                            item={ss}
                            col={col}
                            pxPerSecond={pxPerSecond}
                            isActive={ss.id === activeSubStateId}
                            onSelect={() => onSelectBeat(col.beatIndex)}
                          />
                        ))
                    )}
                </TimelineTrackRow>
              );
            })}
          </div>

          {/* Vertical 60fps Playhead Hairline */}
          <div
            aria-hidden="true"
            className="auteur-timeline-playhead pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.45)]"
            style={{
              left: TRACK_LABEL_WIDTH_PX,
              transform: `translate3d(${currentTimeSec * pxPerSecond}px, 0, 0)`,
            }}
          />
        </div>
      </div>
    </div>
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
      {/* Sticky Left Track Header */}
      <div
        className={`group sticky left-0 z-20 shrink-0 border-r border-border-main bg-surface px-2.5 flex items-center justify-between gap-1.5 ${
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

      {/* Horizontal Track Lane */}
      <div className="relative z-10 flex-1" style={{width: totalWidthPx}}>
        {children}
      </div>
    </div>
  );
});

interface SubStateScoreCardProps {
  item: TimelineSubStateItem;
  col: TimelineMacroStateColumn;
  pxPerSecond: number;
  isActive: boolean;
  isCamera?: boolean;
  onSelect: () => void;
}

const SubStateScoreCard = memo(function SubStateScoreCard({
  item,
  col,
  pxPerSecond,
  isActive,
  isCamera = false,
  onSelect,
}: SubStateScoreCardProps) {
  const labels = UI_LABELS.timeline;
  const left = item.startSec * pxPerSecond + 4;
  const rawWidth = (item.endSec - item.startSec) * pxPerSecond - 8;
  const width = Math.max(isCamera ? 32 : 44, rawWidth);

  const metrics = item.dialogueMetrics;
  const paceStyle = metrics ? getDialoguePaceColors(metrics.paceLevel) : null;
  const overhangPx =
    metrics && metrics.overhangSec > 0 ? metrics.overhangSec * pxPerSecond : 0;

  return (
    <div
      className="absolute top-1.5 bottom-1.5 z-10"
      style={{left, width}}
    >
      <button
        type="button"
        onClick={onSelect}
        title={item.fullText}
        className={`relative h-full w-full rounded-lg border px-2 py-1 text-left transition-all cursor-pointer overflow-hidden flex flex-col justify-between ${
          paceStyle
            ? paceStyle.card
            : 'border-border-main bg-surface hover:bg-surface-subtle/80'
        } ${
          isActive
            ? 'ring-2 ring-[var(--tok-continuity)] shadow-sm'
            : 'shadow-2xs'
        }`}
      >
        <div className="flex items-center justify-between gap-1 min-w-0">
          <span
            className="truncate font-mono text-[10px] font-bold uppercase tracking-wide"
            style={{color: `var(--graph-dim-${item.dimension})`}}
          >
            {item.displayLabel}
          </span>
          {metrics && paceStyle && width >= 88 && (
            <span
              className={`shrink-0 rounded px-1 py-0.2 font-mono text-[9.5px] font-semibold tabular-nums ${paceStyle.badge}`}
            >
              {width >= 132
                ? labels.impliedWpmBadge(metrics.wordCount, metrics.impliedWpm)
                : labels.wordCountBadge(metrics.wordCount)}
            </span>
          )}
        </div>

        <p
          className={`font-script text-[11.5px] leading-tight text-text-main ${
            isCamera ? 'truncate' : 'line-clamp-2'
          }`}
        >
          {item.previewText}
        </p>
      </button>

      {/* Ghost Overhang Bar extending past Macro-State right boundary */}
      {overhangPx > 4 && (
        <div
          aria-hidden="true"
          title={labels.overhangBadge(metrics!.overhangSec)}
          className="auteur-timeline-overhang pointer-events-none absolute top-2 bottom-2 rounded-r-md flex items-center justify-end pr-1"
          style={{
            left: Math.max(width, col.endSec * pxPerSecond - left),
            width: overhangPx,
          }}
        >
          {overhangPx >= 46 && (
            <span className="font-mono text-[9px] font-bold text-red-600 dark:text-red-300 whitespace-nowrap">
              {labels.overhangBadge(metrics!.overhangSec)}
            </span>
          )}
        </div>
      )}
    </div>
  );
});
