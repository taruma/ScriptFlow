import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Code2, Music2} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  formatTimelineClock,
  type TimelineModel,
  type TimelinePaceLevel,
  type TimelineSubStateItem,
} from '../../ui/timeline/index.ts';

export interface TimelineCueCarouselProps {
  model: TimelineModel;
  focusedBeatIndex: number;
  activeSubStateIds: readonly string[];
  selectedSubStateId: string | null;
  heightPx: number;
  onSelectBeat: (beatIndex: number) => void;
  onSelectSubState?: (beatIndex: number, subState: TimelineSubStateItem) => void;
}

const SIDE_CARD_WIDTH_PX = 236;
type DialoguePanelFilter = 'all' | 'rushed' | {speaker: string};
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

function getPaceInlineClasses(level: TimelinePaceLevel): {
  dot: string;
  text: string;
  overhang: string;
} {
  switch (level) {
    case 'comfortable':
      return {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700 dark:text-emerald-300',
        overhang: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      };
    case 'brisk':
      return {
        dot: 'bg-amber-500',
        text: 'text-amber-700 dark:text-amber-300',
        overhang: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
      };
    case 'tight':
      return {
        dot: 'bg-red-500',
        text: 'text-red-700 dark:text-red-300',
        overhang: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
      };
  }
}

export const TimelineCueCarousel = memo(function TimelineCueCarousel({
  model,
  focusedBeatIndex,
  activeSubStateIds,
  selectedSubStateId,
  heightPx,
  onSelectBeat,
  onSelectSubState,
}: TimelineCueCarouselProps) {
  const labels = UI_LABELS.timeline;
  const macroStates = model.macroStates;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeItemRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(820);
  const [showRawSource, setShowRawSource] = useState(false);
  const [dialogueFilter, setDialogueFilter] = useState<DialoguePanelFilter>('all');

  const activeSet = useMemo(() => {
    const set = new Set(activeSubStateIds);
    if (selectedSubStateId) set.add(selectedSubStateId);
    return set;
  }, [activeSubStateIds, selectedSubStateId]);

  const allDialogueItems = useMemo(
    () =>
      macroStates.flatMap((col) =>
        col.audioSubStates.filter((item) => Boolean(item.dialogueDisplay))
      ),
    [macroStates]
  );

  const speakerSummaries = useMemo(() => {
    const byName = new Map<string, {speaker: string; words: number}>();
    for (const item of allDialogueItems) {
      const speaker = item.dialogueDisplay!.speaker;
      const words = item.dialogueMetrics?.wordCount ?? 0;
      const existing = byName.get(speaker);
      if (existing) {
        existing.words += words;
      } else {
        byName.set(speaker, {speaker, words});
      }
    }
    return Array.from(byName.values());
  }, [allDialogueItems]);

  const rushedCount = model.globalPace.tightDialogueCount;

  useEffect(() => {
    if (dialogueFilter === 'rushed' && rushedCount === 0) {
      setDialogueFilter('all');
      return;
    }
    if (
      typeof dialogueFilter === 'object' &&
      !speakerSummaries.some((entry) => entry.speaker === dialogueFilter.speaker)
    ) {
      setDialogueFilter('all');
    }
  }, [dialogueFilter, rushedCount, speakerSummaries]);

  const filteredDialogueItems = useMemo(() => {
    if (dialogueFilter === 'all') return allDialogueItems;
    if (dialogueFilter === 'rushed') {
      return allDialogueItems.filter(
        (item) => item.dialogueMetrics?.paceLevel === 'tight'
      );
    }
    return allDialogueItems.filter(
      (item) => item.dialogueDisplay?.speaker === dialogueFilter.speaker
    );
  }, [allDialogueItems, dialogueFilter]);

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

  const scrollTargetId = selectedSubStateId ?? activeSubStateIds[0] ?? null;

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
  }, [scrollTargetId, focusedBeatIndex]);

  const focusedCardWidth = useMemo(() => {
    if (containerWidth < 680) {
      return Math.max(260, containerWidth - 84);
    }
    return Math.min(560, Math.max(380, Math.round(containerWidth * 0.52)));
  }, [containerWidth]);

  const trackOffsetPx = useMemo(() => {
    let xBeforeFocused = 0;
    for (let i = 0; i < focusedPos; i++) {
      xBeforeFocused += SIDE_CARD_WIDTH_PX + CARD_GAP_PX;
    }
    return Math.round(containerWidth / 2 - (xBeforeFocused + focusedCardWidth / 2));
  }, [containerWidth, focusedCardWidth, focusedPos]);

  if (!current) return null;

  const {globalPace} = model;

  return (
    <section
      aria-label={labels.carouselAria}
      style={{height: heightPx}}
      className="flex w-full shrink-0 border-t border-border-main bg-surface-subtle/55 overflow-hidden select-none"
    >
      {/* Left Docked Interactive Dialogue / Speaker Breakdown Panel */}
      <aside className="hidden sm:flex w-56 lg:w-64 shrink-0 border-r border-border-main bg-surface/90 flex-col overflow-hidden select-text">
        <div className="shrink-0 border-b border-border-subtle px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-black uppercase tracking-[0.14em] text-text-faint">
              {labels.dialoguePanel.heading}
            </span>
            <span className="font-mono text-[10px] tabular-nums text-text-muted">
              {labels.dialoguePanel.summaryWords(globalPace.totalWords)}
            </span>
          </div>

          {(speakerSummaries.length > 1 || rushedCount > 0) && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                aria-pressed={dialogueFilter === 'all'}
                onClick={() => setDialogueFilter('all')}
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] transition-colors cursor-pointer ${
                  dialogueFilter === 'all'
                    ? 'border-border-main bg-surface-muted font-semibold text-text-main'
                    : 'border-border-subtle bg-surface-subtle/60 text-text-muted hover:text-text-main'
                }`}
              >
                {labels.dialoguePanel.allSpeakers}
              </button>
              {rushedCount > 0 && (
                <button
                  type="button"
                  aria-pressed={dialogueFilter === 'rushed'}
                  onClick={() =>
                    setDialogueFilter((prevFilter) =>
                      prevFilter === 'rushed' ? 'all' : 'rushed'
                    )
                  }
                  className={`rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold transition-colors cursor-pointer ${
                    dialogueFilter === 'rushed'
                      ? 'border-red-500/60 bg-red-500/20 text-red-700 dark:text-red-300'
                      : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/15'
                  }`}
                >
                  {labels.dialoguePanel.rushedFilter(rushedCount)}
                </button>
              )}
              {speakerSummaries.length > 1 &&
                speakerSummaries.map((entry) => {
                  const active =
                    typeof dialogueFilter === 'object' &&
                    dialogueFilter.speaker === entry.speaker;
                  return (
                    <button
                      key={entry.speaker}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setDialogueFilter((prevFilter) =>
                          typeof prevFilter === 'object' &&
                          prevFilter.speaker === entry.speaker
                            ? 'all'
                            : {speaker: entry.speaker}
                        )
                      }
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] transition-colors cursor-pointer ${
                        active
                          ? 'border-border-main bg-surface-muted font-semibold text-text-main'
                          : 'border-border-subtle bg-surface-subtle/60 text-text-muted hover:text-text-main'
                      }`}
                    >
                      {entry.speaker} · {labels.dialoguePanel.speakerWordCount(entry.words)}
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        {allDialogueItems.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center px-3 py-2 space-y-1 text-left">
            <p className="font-mono text-[11px] font-semibold text-text-muted">
              {labels.dialoguePanel.emptyTitle}
            </p>
            <p className="font-mono text-[10px] leading-snug text-text-faint tabular-nums">
              {labels.dialoguePanel.emptyMeta(
                model.totalDurationSec,
                globalPace.shotCount,
                globalPace.cutCount,
                globalPace.visualSubStateCount,
                globalPace.audioSubStateCount
              )}
            </p>
          </div>
        ) : (
          <div className="auteur-pane-scroll flex-1 min-h-0 overflow-y-auto px-2 py-1.5 space-y-1">
            {filteredDialogueItems.map((item) => {
              const dial = item.dialogueDisplay!;
              const metrics = item.dialogueMetrics;
              const paceInline = metrics ? getPaceInlineClasses(metrics.paceLevel) : null;
              const isSelected =
                item.id === selectedSubStateId || activeSet.has(item.id);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSubState?.(item.macroStateIndex, item)}
                  title={labels.dialoguePanel.jumpToLineTitle(
                    item.macroStateIndex,
                    item.subStateIndex + 1
                  )}
                  className={`w-full rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer space-y-0.5 ${
                    isSelected
                      ? 'border-[var(--tok-continuity)]/60 bg-surface-subtle'
                      : 'border-border-subtle/60 bg-transparent hover:border-border-main hover:bg-surface-subtle/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="shrink-0 font-mono text-[9.5px] font-semibold tabular-nums text-text-faint">
                        S{item.macroStateIndex}.{item.subStateIndex + 1}
                      </span>
                      <span
                        className="truncate font-mono text-[9.5px] font-bold uppercase tracking-wide"
                        style={{color: 'var(--graph-dim-dialogue)'}}
                      >
                        {dial.speaker}
                      </span>
                    </div>

                    {metrics && paceInline && (
                      metrics.paceLevel === 'comfortable' ? (
                        <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-text-faint">
                          {labels.dialogueEstTimeBadge(metrics.estimatedSec)}
                        </span>
                      ) : (
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold tabular-nums ${paceInline.text}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${paceInline.dot}`}
                          />
                          <span>
                            {metrics.paceLevel === 'tight'
                              ? labels.dialoguePanel.rushedRowLabel(metrics.overhangSec)
                              : labels.paceLabels.brisk}
                          </span>
                        </span>
                      )
                    )}
                  </div>

                  <p className="truncate font-script text-[11.5px] leading-snug text-text-main">
                    “{dial.line}”
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right Centered Cue Card Filmstrip */}
      <div
        ref={containerRef}
        className="relative flex-1 min-w-0 h-full overflow-hidden"
      >
        <button
          type="button"
          disabled={!prev}
          onClick={() => prev && onSelectBeat(prev.beatIndex)}
          aria-label={labels.carouselPrevAria}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 flex h-9 w-8 items-center justify-center rounded-xl border border-border-main bg-surface/95 text-text-muted shadow-sm backdrop-blur hover:text-text-main disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={!next}
          onClick={() => next && onSelectBeat(next.beatIndex)}
          aria-label={labels.carouselNextAria}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex h-9 w-8 items-center justify-center rounded-xl border border-border-main bg-surface/95 text-text-muted shadow-sm backdrop-blur hover:text-text-main disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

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

              const firstVisual = col.visualSubStates[0];
              const firstAudio = col.audioSubStates[0];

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
                    {firstVisual && (
                      <div className="flex items-start gap-1.5">
                        <span
                          className="mt-0.5 shrink-0 rounded px-1 py-0.2 font-mono text-[9px] font-bold uppercase"
                          style={{
                            color: `var(--graph-dim-${firstVisual.dimension})`,
                            backgroundColor: `color-mix(in srgb, var(--graph-dim-${firstVisual.dimension}) 12%, transparent)`,
                          }}
                        >
                          {firstVisual.displayLabel}
                        </span>
                        <p className="line-clamp-2 font-script text-[11px] leading-snug text-text-muted">
                          {firstVisual.cleanBody}
                        </p>
                      </div>
                    )}
                    {firstAudio && (
                      <div className="flex items-start gap-1.5">
                        <span
                          className="mt-0.5 shrink-0 rounded px-1 py-0.2 font-mono text-[9px] font-bold uppercase"
                          style={{
                            color: `var(--graph-dim-${firstAudio.dimension})`,
                            backgroundColor: `color-mix(in srgb, var(--graph-dim-${firstAudio.dimension}) 12%, transparent)`,
                          }}
                        >
                          {firstAudio.displayLabel}
                        </span>
                        <p
                          className={`line-clamp-2 font-script text-[11px] leading-snug ${
                            firstAudio.dialogueDisplay
                              ? 'font-medium text-text-main'
                              : 'text-text-body'
                          }`}
                        >
                          {firstAudio.dialogueDisplay
                            ? `“${firstAudio.dialogueDisplay.line}”`
                            : firstAudio.cleanBody}
                        </p>
                      </div>
                    )}
                    {!firstVisual && !firstAudio && (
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
                    <button
                      type="button"
                      onClick={() => onSelectBeat(col.beatIndex)}
                      title={labels.carouselFocusInTimelineTitle(col.beatIndex)}
                      className="inline-flex items-center gap-2 rounded-md px-1 py-0.5 -ml-1 hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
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
                    </button>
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

                <div className="auteur-pane-scroll flex-1 min-h-0 overflow-y-auto space-y-2 px-1 py-1 pr-2 select-text">
                  {allSubStates.map((item) => {
                    const isActive = activeSet.has(item.id);
                    const isPinned = item.id === selectedSubStateId;
                    const isScrollTarget = item.id === scrollTargetId;
                    const dimColor = `var(--graph-dim-${item.dimension})`;
                    const metrics = item.dialogueMetrics;
                    const dial = item.dialogueDisplay;
                    const isAudio = item.trackGroup === 'audio';
                    const paceInline = metrics ? getPaceInlineClasses(metrics.paceLevel) : null;

                    return (
                      <div
                        key={item.id}
                        ref={isScrollTarget ? activeItemRef : undefined}
                        onClick={() => onSelectSubState?.(col.beatIndex, item)}
                        className={`rounded-lg border px-2.5 py-1.5 transition-colors ${
                          onSelectSubState ? 'cursor-pointer' : ''
                        } ${
                          isPinned
                            ? 'border-[var(--tok-continuity)] bg-surface-subtle/90 ring-1 ring-inset ring-[var(--tok-continuity)]/50'
                            : isActive
                              ? 'border-border-main bg-surface-subtle ring-1 ring-inset ring-[var(--tok-continuity)]/35'
                              : 'border-border-subtle/50 bg-transparent hover:bg-surface-subtle/40'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 shrink-0 font-mono text-[10px] font-semibold text-text-faint tabular-nums">
                            S{item.macroStateIndex}.{item.subStateIndex + 1}
                          </span>

                          {dial ? (
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="inline-flex items-center rounded-md border px-1.5 py-0.2 font-mono text-[10px] font-bold uppercase tracking-wide"
                                    style={{
                                      color: dimColor,
                                      borderColor: `color-mix(in srgb, ${dimColor} 35%, transparent)`,
                                      backgroundColor: `color-mix(in srgb, ${dimColor} 12%, transparent)`,
                                    }}
                                  >
                                    {dial.speaker}
                                    {dial.verb && dial.verb !== 'says' ? ` · ${dial.verb}` : ''}
                                  </span>
                                  {dial.language && (
                                    <span className="font-mono text-[10px] text-text-faint">
                                      {dial.language}
                                    </span>
                                  )}
                                  {dial.extensions.map((ext) => (
                                    <span
                                      key={ext}
                                      className="rounded border border-border-main bg-surface-subtle px-1 py-0.2 font-mono text-[9.5px] font-semibold text-text-muted"
                                    >
                                      {ext}
                                    </span>
                                  ))}
                                  {dial.delivery.length > 0 && (
                                    <span className="font-script text-[11px] italic text-text-muted">
                                      ({dial.delivery.join(', ')})
                                    </span>
                                  )}
                                </div>

                                <span className="font-mono text-[10px] tabular-nums text-text-faint shrink-0">
                                  {formatTimelineClock(item.startSec)} –{' '}
                                  {formatTimelineClock(item.endSec)}
                                </span>
                              </div>

                              <div
                                className="border-l-2 pl-2.5 py-0.5"
                                style={{
                                  borderColor:
                                    'color-mix(in srgb, var(--graph-dim-dialogue) 55%, transparent)',
                                }}
                              >
                                <p className="font-script text-[14px] font-semibold leading-snug text-text-main break-words">
                                  “{dial.line}”
                                </p>
                              </div>

                              {metrics && paceInline && (
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 font-mono text-[10px] tabular-nums">
                                  <span
                                    className={`inline-flex items-center gap-1.5 font-semibold ${paceInline.text}`}
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${paceInline.dot}`}
                                    />
                                    <span>{labels.paceLabels[metrics.paceLevel]}</span>
                                  </span>
                                  <span className="text-text-muted">
                                    {labels.carouselDialogueMetrics(
                                      metrics.wordCount,
                                      metrics.estimatedSec
                                    )}
                                  </span>
                                  {(metrics.paceLevel === 'tight' || metrics.overhangSec >= 0.2) && (
                                    <span
                                      className={`rounded border px-1.5 py-0.2 text-[9.5px] font-semibold ${paceInline.overhang}`}
                                    >
                                      {labels.overhangBadge(metrics.overhangSec)}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex items-start gap-2 min-w-0 flex-1">
                                  <span
                                    className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.2 font-mono text-[10px] font-bold uppercase tracking-wide"
                                    style={{
                                      color: dimColor,
                                      borderColor: `color-mix(in srgb, ${dimColor} 35%, transparent)`,
                                      backgroundColor: `color-mix(in srgb, ${dimColor} 12%, transparent)`,
                                    }}
                                  >
                                    {item.kind === 'score' && (
                                      <Music2 className="h-2.5 w-2.5 shrink-0" />
                                    )}
                                    <span>{item.displayLabel}</span>
                                  </span>
                                  <p
                                    className={`font-script text-[12.5px] leading-snug text-text-main break-words ${
                                      item.kind === 'foley' || item.kind === 'score' ? 'italic' : ''
                                    }`}
                                  >
                                    {item.cleanBody}
                                  </p>
                                </div>

                                {isAudio && (
                                  <span className="mt-0.5 shrink-0 font-mono text-[10px] tabular-nums text-text-faint">
                                    {formatTimelineClock(item.startSec)} –{' '}
                                    {formatTimelineClock(item.endSec)}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
});
