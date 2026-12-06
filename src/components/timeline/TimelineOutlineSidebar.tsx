import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {PanelLeftClose} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  buildSpeakerColorMap,
  formatTimelineClock,
  getSpeakerPalette,
  resolveOutlineScrollTargetId,
  type TimelineModel,
  type TimelinePaceLevel,
  type TimelineSubStateItem,
} from '../../ui/timeline/index.ts';

export interface TimelineOutlineSidebarProps {
  model: TimelineModel;
  activeSubStateIds: readonly string[];
  selectedSubStateId: string | null;
  focusedBeatIndex: number;
  isPlaying: boolean;
  onSelectSubState: (beatIndex: number, subState: TimelineSubStateItem) => void;
  onClose: () => void;
}

type OutlineTab = 'dialogue' | 'action';
type DialoguePanelFilter = 'all' | 'rushed' | {speaker: string};

function getPaceInlineClasses(level: TimelinePaceLevel): {
  dot: string;
  text: string;
} {
  switch (level) {
    case 'comfortable':
      return {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700 dark:text-emerald-300',
      };
    case 'brisk':
      return {
        dot: 'bg-amber-500',
        text: 'text-amber-700 dark:text-amber-300',
      };
    case 'tight':
      return {
        dot: 'bg-red-500',
        text: 'text-red-700 dark:text-red-300',
      };
  }
}

export const TimelineOutlineSidebar = memo(function TimelineOutlineSidebar({
  model,
  activeSubStateIds,
  selectedSubStateId,
  focusedBeatIndex,
  isPlaying,
  onSelectSubState,
  onClose,
}: TimelineOutlineSidebarProps) {
  const labels = UI_LABELS.timeline;
  const {macroStates, globalPace} = model;

  const allDialogueItems = useMemo(
    () =>
      macroStates.flatMap((col) =>
        col.audioSubStates.filter((item) => Boolean(item.dialogueDisplay))
      ),
    [macroStates]
  );

  const allActionItems = useMemo(
    () =>
      macroStates.flatMap((col) =>
        col.visualSubStates.filter((item) => item.dimension !== 'camera')
      ),
    [macroStates]
  );

  const [activeTab, setActiveTab] = useState<OutlineTab>(() =>
    allDialogueItems.length === 0 && allActionItems.length > 0 ? 'action' : 'dialogue'
  );
  const [dialogueFilter, setDialogueFilter] = useState<DialoguePanelFilter>('all');

  const activeSet = useMemo(() => {
    const set = new Set(activeSubStateIds);
    if (selectedSubStateId) set.add(selectedSubStateId);
    return set;
  }, [activeSubStateIds, selectedSubStateId]);

  const speakerColorMap = useMemo(
    () => buildSpeakerColorMap(macroStates),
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

  const rushedCount = globalPace.tightDialogueCount;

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

  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const isHoveredRef = useRef(false);
  const lastScrolledKeyRef = useRef<string | null>(null);

  const visibleItems =
    activeTab === 'dialogue' ? filteredDialogueItems : allActionItems;

  const scrollTargetId = useMemo(
    () =>
      resolveOutlineScrollTargetId(
        visibleItems,
        activeSubStateIds,
        selectedSubStateId,
        focusedBeatIndex
      ),
    [activeSubStateIds, focusedBeatIndex, selectedSubStateId, visibleItems]
  );

  const filterKey =
    typeof dialogueFilter === 'object'
      ? `speaker:${dialogueFilter.speaker}`
      : dialogueFilter;
  const scrollKey = scrollTargetId
    ? `${activeTab}:${filterKey}:${scrollTargetId}`
    : null;

  useEffect(() => {
    if (!scrollKey || !scrollTargetId || scrollKey === lastScrolledKeyRef.current) {
      return;
    }
    if (isPlaying && isHoveredRef.current) {
      return;
    }

    const container = listScrollRef.current;
    const itemEl = itemRefs.current.get(scrollTargetId);
    if (!container || !itemEl) return;

    lastScrolledKeyRef.current = scrollKey;

    const containerRect = container.getBoundingClientRect();
    const itemRect = itemEl.getBoundingClientRect();
    if (
      itemRect.top >= containerRect.top + 8 &&
      itemRect.bottom <= containerRect.bottom - 8
    ) {
      return;
    }

    const nextTop = Math.max(
      0,
      container.scrollTop +
        (itemRect.top - containerRect.top) -
        (containerRect.height / 2 - itemRect.height / 2)
    );
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({top: nextTop, behavior: 'smooth'});
    } else {
      container.scrollTop = nextTop;
    }
  }, [isPlaying, scrollKey, scrollTargetId]);

  return (
    <aside
      aria-label={labels.sidebarToggle}
      className="hidden sm:flex w-56 lg:w-64 shrink-0 border-r border-border-main bg-surface/95 flex-col overflow-hidden select-text"
    >
      {/* Top Tab Switcher + Collapse Button */}
      <div className="shrink-0 border-b border-border-subtle px-2.5 py-2 space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div
            role="tablist"
            aria-label={labels.sidebarToggle}
            className="inline-flex h-7 items-center rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
          >
            {(['dialogue', 'action'] as const).map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab)}
                  className={
                    active
                      ? 'h-6 rounded-md bg-surface px-2 text-[11px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                      : 'h-6 rounded-md px-2 text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                  }
                >
                  {labels.dialoguePanel.outlineTabs[tab]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono text-[10px] tabular-nums text-text-muted truncate">
              {activeTab === 'dialogue'
                ? labels.dialoguePanel.summaryWords(globalPace.totalWords)
                : labels.dialoguePanel.outlineActionCount(allActionItems.length)}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={labels.sidebarToggleAria}
              title={labels.sidebarToggleTitle}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-text-faint hover:text-text-main hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {activeTab === 'dialogue' &&
          (speakerSummaries.length > 1 || rushedCount > 0) && (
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
                  const palette = getSpeakerPalette(speakerColorMap, entry.speaker);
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
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] transition-colors cursor-pointer ${
                        active
                          ? 'border-border-main bg-surface-muted font-semibold text-text-main'
                          : 'border-border-subtle bg-surface-subtle/60 text-text-muted hover:text-text-main'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${palette.dot}`}
                      />
                      <span>
                        {entry.speaker} · {labels.dialoguePanel.speakerWordCount(entry.words)}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
      </div>

      {/* Scrollable Content List */}
      {activeTab === 'dialogue' ? (
        allDialogueItems.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center px-3 py-4 space-y-1 text-left">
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
          <div
            ref={listScrollRef}
            onPointerEnter={() => {
              isHoveredRef.current = true;
            }}
            onPointerLeave={() => {
              isHoveredRef.current = false;
            }}
            className="auteur-pane-scroll flex-1 min-h-0 overflow-y-auto px-2 py-1.5 space-y-1"
          >
            {filteredDialogueItems.map((item) => {
              const dial = item.dialogueDisplay!;
              const metrics = item.dialogueMetrics;
              const paceInline = metrics ? getPaceInlineClasses(metrics.paceLevel) : null;
              const speakerPalette = getSpeakerPalette(speakerColorMap, dial.speaker);
              const isSelected =
                item.id === selectedSubStateId || activeSet.has(item.id);

              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    if (el) {
                      itemRefs.current.set(item.id, el);
                    } else {
                      itemRefs.current.delete(item.id);
                    }
                  }}
                  type="button"
                  onClick={() => onSelectSubState(item.macroStateIndex, item)}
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
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${speakerPalette.dot}`}
                      />
                      <span
                        className={`truncate font-mono text-[9.5px] font-bold uppercase tracking-wide ${speakerPalette.text}`}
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
        )
      ) : allActionItems.length === 0 ? (
        <div className="flex-1 flex flex-col justify-center px-3 py-4 text-left">
          <p className="font-mono text-[11px] text-text-faint">
            {labels.dialoguePanel.outlineActionEmpty}
          </p>
        </div>
      ) : (
        <div
          ref={listScrollRef}
          onPointerEnter={() => {
            isHoveredRef.current = true;
          }}
          onPointerLeave={() => {
            isHoveredRef.current = false;
          }}
          className="auteur-pane-scroll flex-1 min-h-0 overflow-y-auto px-2 py-1.5 space-y-1"
        >
          {allActionItems.map((item) => {
            const isSelected =
              item.id === selectedSubStateId || activeSet.has(item.id);
            const dimColor = `var(--graph-dim-${item.dimension})`;

            return (
              <button
                key={item.id}
                ref={(el) => {
                  if (el) {
                    itemRefs.current.set(item.id, el);
                  } else {
                    itemRefs.current.delete(item.id);
                  }
                }}
                type="button"
                onClick={() => onSelectSubState(item.macroStateIndex, item)}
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
                      className="truncate rounded px-1 py-0.2 font-mono text-[9px] font-bold uppercase"
                      style={{
                        color: dimColor,
                        backgroundColor: `color-mix(in srgb, ${dimColor} 12%, transparent)`,
                      }}
                    >
                      {item.displayLabel}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-text-faint">
                    {formatTimelineClock(item.startSec)}
                  </span>
                </div>

                <p className="line-clamp-2 font-script text-[11.5px] leading-snug text-text-main">
                  {item.cleanBody}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </aside>
  );
});
