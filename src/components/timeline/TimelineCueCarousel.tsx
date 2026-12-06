import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Code2, Volume2} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  formatTimelineClock,
  type TimelineMacroStateColumn,
  type TimelinePaceLevel,
  type TimelineSubStateItem,
} from '../../ui/timeline/index.ts';

export interface TimelineCueCarouselProps {
  macroStates: readonly TimelineMacroStateColumn[];
  focusedBeatIndex: number;
  activeSubStateIds: readonly string[];
  heightPx: number;
  onSelectBeat: (beatIndex: number) => void;
}

const SIDE_CARD_WIDTH_PX = 248;
const CARD_GAP_PX = 14;

function getPaceToneClass(level: TimelinePaceLevel): string {
  switch (level) {
    case 'comfortable':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30';
    case 'brisk':
      return 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30';
    case 'tight':
      return 'text-red-700 dark:text-red-300 bg-red-500/10 border-red-500/30';
  }
}

export const TimelineCueCarousel = memo(function TimelineCueCarousel({
  macroStates,
  focusedBeatIndex,
  activeSubStateIds,
  heightPx,
  onSelectBeat,
}: TimelineCueCarouselProps) {
  const labels = UI_LABELS.timeline;
  const containerRef = useRef<HTMLElement | null>(null);
  const activeItemRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(1024);
  const [showRawSource, setShowRawSource] = useState(false);

  const activeSet = useMemo(() => new Set(activeSubStateIds), [activeSubStateIds]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const focusedPos = Math.max(
    0,
    macroStates.findIndex((col) => col.beatIndex === focusedBeatIndex)
  );
  const current = macroStates[focusedPos] ?? null;
  const prev = focusedPos > 0 ? macroStates[focusedPos - 1] : null;
  const next =
    focusedPos < macroStates.length - 1 ? macroStates[focusedPos + 1] : null;

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
  }, [activeSubStateIds]);

  const focusedCardWidth = useMemo(() => {
    if (containerWidth < 720) {
      return Math.max(280, containerWidth - 88);
    }
    return Math.min(580, Math.max(400, Math.round(containerWidth * 0.44)));
  }, [containerWidth]);

  // Compute exact translateX so the focused card sits dead-center while prev/next cards fill both sides
  const trackOffsetPx = useMemo(() => {
    let xBeforeFocused = 0;
    for (let i = 0; i < focusedPos; i++) {
      xBeforeFocused += SIDE_CARD_WIDTH_PX + CARD_GAP_PX;
    }
    return Math.round(containerWidth / 2 - (xBeforeFocused + focusedCardWidth / 2));
  }, [containerWidth, focusedCardWidth, focusedPos]);

  if (!current) return null;

  const firstActiveId = activeSubStateIds[0] ?? null;

  return (
    <section
      ref={containerRef}
      aria-label={labels.carouselAria}
      style={{height: heightPx}}
      className="relative w-full shrink-0 border-t border-border-main bg-surface-subtle/55 overflow-hidden select-none"
    >
      {/* Left Floating Stepper */}
      <button
        type="button"
        disabled={!prev}
        onClick={() => prev && onSelectBeat(prev.beatIndex)}
        aria-label={labels.carouselPrevAria}
        className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 flex h-9 w-8 items-center justify-center rounded-xl border border-border-main bg-surface/95 text-text-muted shadow-sm backdrop-blur hover:text-text-main disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      {/* Right Floating Stepper */}
      <button
        type="button"
        disabled={!next}
        onClick={() => next && onSelectBeat(next.beatIndex)}
        aria-label={labels.carouselNextAria}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex h-9 w-8 items-center justify-center rounded-xl border border-border-main bg-surface/95 text-text-muted shadow-sm backdrop-blur hover:text-text-main disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
      >
        <ChevronRight className="h-4 w-4" />
      </button>

      {/* Full-Width Centered Filmstrip Track */}
      <div
        className="flex h-full items-stretch py-2.5 transition-transform duration-200 ease-out"
        style={{
          gap: CARD_GAP_PX,
          transform: `translate3d(${trackOffsetPx}px, 0, 0)`,
        }}
      >
        {macroStates.map((col, idx) => {
          const distance = Math.abs(idx - focusedPos);
          const isFocused = distance === 0;
          const isEstimated =
            col.timeSource === 'assumed' || col.timeSource === 'interpolated';

          if (!isFocused) {
            const opacityClass =
              distance === 1
                ? 'opacity-75 hover:opacity-100'
                : distance === 2
                  ? 'opacity-45 hover:opacity-80'
                  : 'opacity-25 hover:opacity-65';

            const visualPreview = col.visualSubStates[0]?.fullText;
            const audioPreview = col.audioSubStates[0]?.fullText;

            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onSelectBeat(col.beatIndex)}
                style={{width: SIDE_CARD_WIDTH_PX}}
                className={`shrink-0 h-full rounded-xl border border-border-main bg-surface/80 p-3 text-left flex flex-col justify-between transition-all cursor-pointer ${opacityClass}`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-xs font-bold text-text-main">
                      S{col.beatIndex}
                    </span>
                    {col.cameraSlot && (
                      <span
                        className="truncate font-mono text-[10px] font-semibold"
                        style={{color: 'var(--graph-dim-camera)'}}
                      >
                        {col.cameraSlot}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-text-faint shrink-0">
                    {isEstimated ? '~' : ''}
                    {col.durationSec.toFixed(1)}s
                  </span>
                </div>

                <div className="my-auto space-y-1.5 py-1">
                  {visualPreview && (
                    <p className="line-clamp-2 font-script text-[11.5px] leading-snug text-text-muted">
                      {visualPreview}
                    </p>
                  )}
                  {audioPreview && (
                    <p className="line-clamp-2 font-script text-[11.5px] leading-snug text-text-body">
                      {audioPreview}
                    </p>
                  )}
                  {!visualPreview && !audioPreview && (
                    <p className="line-clamp-2 font-script text-[11.5px] leading-snug text-text-muted">
                      {col.cameraDescriptor || col.rawLine}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-text-faint">
                  <span>
                    {formatTimelineClock(col.startSec)} – {formatTimelineClock(col.endSec)}
                  </span>
                  {col.worstDialoguePace && (
                    <span
                      className={`rounded-full border px-1.5 py-0.2 font-semibold ${getPaceToneClass(
                        col.worstDialoguePace
                      )}`}
                    >
                      {labels.paceLabels[col.worstDialoguePace]}
                    </span>
                  )}
                </div>
              </button>
            );
          }

          const allSubStates: TimelineSubStateItem[] = [
            ...col.cameraSubStates,
            ...col.cascadeSubStates,
          ].sort((a, b) => a.subStateIndex - b.subStateIndex);

          return (
            <div
              key={col.id}
              style={{width: focusedCardWidth}}
              className="shrink-0 h-full rounded-xl border-2 border-[var(--tok-continuity)]/70 bg-surface shadow-md px-3.5 py-2.5 flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-1.5 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs font-bold text-text-main">
                    S{col.beatIndex}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-text-muted">
                    {labels.carouselTimeWindow(
                      formatTimelineClock(col.startSec),
                      formatTimelineClock(col.endSec),
                      col.durationSec,
                      isEstimated
                    )}
                  </span>
                  {col.cameraSlot && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-semibold"
                      style={{color: 'var(--graph-dim-camera)'}}
                    >
                      {col.cameraSlot} · {col.cameraTransition}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10.5px] tabular-nums text-text-faint">
                    {labels.carouselCounter(col.beatIndex, macroStates.length)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRawSource((v) => !v)}
                    aria-pressed={showRawSource}
                    title={labels.carouselSourceTitle(col.beatIndex)}
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-medium transition-colors cursor-pointer ${
                      showRawSource
                        ? 'border-border-main bg-surface-muted text-text-main'
                        : 'border-border-subtle bg-surface-subtle text-text-muted hover:text-text-main'
                    }`}
                  >
                    <Code2 className="h-3 w-3" />
                    <span>
                      {showRawSource ? labels.carouselSourceHide : labels.carouselSourceToggle}
                    </span>
                  </button>
                </div>
              </div>

              {showRawSource && (
                <pre className="auteur-graph-raw-card shrink-0 rounded-lg px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-text-body whitespace-pre-wrap break-words select-text">
                  {col.rawLine}
                </pre>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1 select-text">
                {allSubStates.map((item) => {
                  const isActive = activeSet.has(item.id);
                  const isScrollTarget = item.id === firstActiveId;
                  const dimColor = `var(--graph-dim-${item.dimension})`;
                  const metrics = item.dialogueMetrics;

                  return (
                    <div
                      key={item.id}
                      ref={isScrollTarget ? activeItemRef : undefined}
                      className={`rounded-lg border px-2.5 py-1.5 transition-colors ${
                        isActive
                          ? 'border-border-main bg-surface-subtle ring-1 ring-[var(--tok-continuity)]/45'
                          : 'border-transparent bg-transparent'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                          style={{backgroundColor: dimColor}}
                        />
                        <span className="mt-0.5 shrink-0 font-mono text-[10.5px] font-semibold text-text-faint tabular-nums">
                          S{item.macroStateIndex}.{item.subStateIndex}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-script text-[12.5px] leading-snug text-text-main break-words">
                            {item.fullText}
                          </p>
                          {metrics && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${getPaceToneClass(
                                  metrics.paceLevel
                                )}`}
                              >
                                <Volume2 className="h-2.5 w-2.5 shrink-0" />
                                <span>
                                  {labels.carouselDialogueSummary(
                                    metrics.wordCount,
                                    metrics.estimatedSec,
                                    metrics.impliedWpm,
                                    labels.paceLabels[metrics.paceLevel],
                                    metrics.overhangSec
                                  )}
                                </span>
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});
