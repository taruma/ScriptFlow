import {memo, useEffect, useRef, useState} from 'react';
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
  activeSubStateId: string | null;
  onSelectBeat: (beatIndex: number) => void;
}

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

function getSubStateDotColor(item: TimelineSubStateItem): string {
  return `var(--graph-dim-${item.dimension})`;
}

export const TimelineCueCarousel = memo(function TimelineCueCarousel({
  macroStates,
  focusedBeatIndex,
  activeSubStateId,
  onSelectBeat,
}: TimelineCueCarouselProps) {
  const labels = UI_LABELS.timeline;
  const [showRawSource, setShowRawSource] = useState(false);
  const activeItemRef = useRef<HTMLDivElement | null>(null);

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
  }, [activeSubStateId]);

  if (!current) return null;

  const allSubStates: TimelineSubStateItem[] = [
    ...current.cameraSubStates,
    ...current.cascadeSubStates,
  ].sort((a, b) => a.subStateIndex - b.subStateIndex);

  const isEstimated =
    current.timeSource === 'assumed' || current.timeSource === 'interpolated';

  return (
    <section
      aria-label={labels.carouselAria}
      className="shrink-0 border-t border-border-main bg-surface-subtle/50 px-3 py-2.5"
    >
      <div className="mx-auto flex max-w-6xl items-stretch gap-2.5">
        {/* Prev Stepper + Left Peek Card */}
        <div className="hidden md:flex w-52 shrink-0 items-stretch gap-1.5">
          <button
            type="button"
            disabled={!prev}
            onClick={() => prev && onSelectBeat(prev.beatIndex)}
            aria-label={labels.carouselPrevAria}
            className="flex w-7 shrink-0 items-center justify-center rounded-lg border border-border-main bg-surface text-text-muted hover:text-text-main disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {prev ? (
            <button
              type="button"
              onClick={() => onSelectBeat(prev.beatIndex)}
              className="flex flex-1 min-w-0 flex-col justify-between rounded-xl border border-border-main bg-surface/65 p-2.5 text-left opacity-65 hover:opacity-95 transition-opacity cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-mono text-[11px] font-bold text-text-main">
                  S{prev.beatIndex}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-text-faint">
                  {prev.durationSec.toFixed(1)}s
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-text-muted font-script">
                {(prev.cascadeSubStates[0]?.fullText ?? prev.cameraDescriptor) || prev.rawLine}
              </p>
            </button>
          ) : (
            <div className="flex-1 rounded-xl border border-dashed border-border-subtle/70 bg-transparent" />
          )}
        </div>

        {/* Center Focused Cue Card */}
        <div className="flex-1 min-w-0 rounded-xl border border-border-main bg-surface shadow-xs px-3.5 py-2.5 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                disabled={!prev}
                onClick={() => prev && onSelectBeat(prev.beatIndex)}
                aria-label={labels.carouselPrevAria}
                className="md:hidden inline-flex h-6 w-6 items-center justify-center rounded-md border border-border-main text-text-muted disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex items-center rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs font-bold text-text-main">
                S{current.beatIndex}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-text-muted">
                {labels.carouselTimeWindow(
                  formatTimelineClock(current.startSec),
                  formatTimelineClock(current.endSec),
                  current.durationSec,
                  isEstimated
                )}
              </span>
              {current.cameraSlot && (
                <span
                  className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-semibold"
                  style={{color: 'var(--graph-dim-camera)'}}
                >
                  {current.cameraSlot} · {current.cameraTransition}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[10.5px] tabular-nums text-text-faint">
                {labels.carouselCounter(current.beatIndex, macroStates.length)}
              </span>
              <button
                type="button"
                onClick={() => setShowRawSource((v) => !v)}
                aria-pressed={showRawSource}
                title={labels.carouselSourceTitle(current.beatIndex)}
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
              <button
                type="button"
                disabled={!next}
                onClick={() => next && onSelectBeat(next.beatIndex)}
                aria-label={labels.carouselNextAria}
                className="md:hidden inline-flex h-6 w-6 items-center justify-center rounded-md border border-border-main text-text-muted disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {showRawSource && (
            <pre className="auteur-graph-raw-card rounded-lg px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-text-body whitespace-pre-wrap break-words">
              {current.rawLine}
            </pre>
          )}

          {/* Full Un-Truncated Sub-States with Live Highlight */}
          <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
            {allSubStates.map((item) => {
              const isActive = item.id === activeSubStateId;
              const dimColor = getSubStateDotColor(item);
              const metrics = item.dialogueMetrics;

              return (
                <div
                  key={item.id}
                  ref={isActive ? activeItemRef : undefined}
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

        {/* Right Peek Card + Next Stepper */}
        <div className="hidden md:flex w-52 shrink-0 items-stretch gap-1.5">
          {next ? (
            <button
              type="button"
              onClick={() => onSelectBeat(next.beatIndex)}
              className="flex flex-1 min-w-0 flex-col justify-between rounded-xl border border-border-main bg-surface/65 p-2.5 text-left opacity-65 hover:opacity-95 transition-opacity cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-mono text-[11px] font-bold text-text-main">
                  S{next.beatIndex}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-text-faint">
                  {next.durationSec.toFixed(1)}s
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-text-muted font-script">
                {(next.cascadeSubStates[0]?.fullText ?? next.cameraDescriptor) || next.rawLine}
              </p>
            </button>
          ) : (
            <div className="flex-1 rounded-xl border border-dashed border-border-subtle/70 bg-transparent" />
          )}
          <button
            type="button"
            disabled={!next}
            onClick={() => next && onSelectBeat(next.beatIndex)}
            aria-label={labels.carouselNextAria}
            className="flex w-7 shrink-0 items-center justify-center rounded-lg border border-border-main bg-surface text-text-muted hover:text-text-main disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
});
