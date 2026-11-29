import {memo, useCallback, useEffect, useRef, useState} from 'react';
import {ChevronsDownUp, ChevronsUpDown, GripVertical, Plus} from 'lucide-react';
import type {HistoryCommitMode} from '../core/history.ts';
import type {
  AestheticToken,
  BeatCameraLink,
  ExecutionBeat,
  LintDiagnostic,
} from '../core/types.ts';
import {UI_LABELS} from '../ui/labels.ts';
import type {ReadOnlyReason} from '../ui/scriptLibraryView.ts';
import type {
  LiveBeatPatchIndicator,
  LiveInsertionPatchIndicator,
} from '../ui/patchIndicators.ts';
import type {LiveBeatQuickScanIndicator} from '../ui/quickScanIndicators.ts';
import {
  EMPTY_BEAT_PATCH_INDICATORS,
  EMPTY_BEAT_QUICK_SCAN_INDICATORS,
  EMPTY_DIAGNOSTICS,
  EMPTY_INSERTION_PATCH_INDICATORS,
} from '../ui/referenceStability.ts';
import {
  areAllIndicesCollapsed,
  deleteCollapsedIndex,
  insertCollapsedIndex,
  pruneCollapsedIndices,
  reorderCollapsedIndices,
  toggleAllCollapsedIndices,
  toggleCollapsedIndex,
} from '../ui/stagingCollapse.ts';
import {AiPatchInsertionSeam} from './AiPatchIndicator.tsx';
import {ExecutionBeatRow} from './ExecutionBeatRow.tsx';
import {HoverInsertSeam} from './HoverInsertSeam.tsx';
import {SortableList, type SortableItemBinding} from './SortableList.tsx';

interface ExecutionPaneProps {
  executionLabel: string;
  beats: ExecutionBeat[];
  beatLinks: BeatCameraLink[];
  aestheticTokens: AestheticToken[];
  diagnosticsByBeatIndex: Map<number, LintDiagnostic[]>;
  patchIndicatorsByBeatIndex: Map<number, LiveBeatPatchIndicator[]>;
  patchInsertionsByAfterBeatIndex: Map<number, LiveInsertionPatchIndicator[]>;
  quickScanIndicatorsByBeatIndex: Map<number, LiveBeatQuickScanIndicator[]>;
  historyRevision: number;
  readOnly?: boolean;
  readOnlyReason?: ReadOnlyReason;
  narrowReadOnly?: boolean;
  onUpdateSubState: (
    beatIndex: number,
    subStateIndex: number,
    nextSubStateRaw: string,
    mode?: HistoryCommitMode
  ) => void;
  onInsertSubState: (
    beatIndex: number,
    afterSubStateIndex: number,
    starterText: string,
    mode?: HistoryCommitMode
  ) => void;
  onDeleteSubState: (beatIndex: number, subStateIndex: number) => void;
  onMergeSubState: (beatIndex: number, subStateIndex: number) => void;
  onReorderSubState: (
    beatIndex: number,
    fromSubStateIndex: number,
    toSubStateIndex: number
  ) => void;
  onInsertBeat: (afterBeatIndex: number, starterLine: string) => void;
  onDeleteBeat: (beatIndex: number) => void;
  onReorderBeats: (fromBeatIndex: number, toBeatIndex: number) => void;
}

const EXECUTION_GRID =
  'grid-cols-[28px_minmax(0,1fr)] sm:grid-cols-[46px_minmax(0,1fr)_24px]';

function getStarterBeatLine(beats: ExecutionBeat[]): string {
  if (beats.length === 0) {
    return '[CAM 01] MS, eye level -> [ACT] ';
  }

  for (let i = beats.length - 1; i >= 0; i--) {
    const cam = beats[i].subStates.find((s) => s.kind === 'camera')?.camera;
    if (cam) {
      if (cam.isNumbered && cam.slot) {
        return `[${cam.slot}] -> [ACT] `;
      }
      return '[CAM] -> [ACT] ';
    }
  }

  return '[CAM 01] -> [ACT] ';
}

/**
 * Right column of the Live Mode workspace (Phase 2: Execution / S1..SN).
 * Owns its sticky editorial header, camera continuity HOLD/CUT seams,
 * surgical beat insertion, and sortable Execution waterfall cards.
 */
export const ExecutionPane = memo(function ExecutionPane({
  executionLabel,
  beats,
  beatLinks,
  aestheticTokens,
  diagnosticsByBeatIndex,
  patchIndicatorsByBeatIndex,
  patchInsertionsByAfterBeatIndex,
  quickScanIndicatorsByBeatIndex,
  historyRevision,
  readOnly = false,
  readOnlyReason,
  narrowReadOnly = false,
  onUpdateSubState,
  onInsertSubState,
  onDeleteSubState,
  onMergeSubState,
  onReorderSubState,
  onInsertBeat,
  onDeleteBeat,
  onReorderBeats,
}: ExecutionPaneProps) {
  const [collapsedIndices, setCollapsedIndices] = useState<Set<number>>(() => new Set());
  const [autoFocusBeatIndex, setAutoFocusBeatIndex] = useState<number | null>(null);
  const [executionScrolled, setExecutionScrolled] = useState<boolean>(false);
  const [isDraggingAny, setIsDraggingAny] = useState<boolean>(false);
  const pendingDeleteRef = useRef<{index: number; count: number} | null>(null);
  const beatsRef = useRef<ExecutionBeat[]>(beats);

  useEffect(() => {
    beatsRef.current = beats;
  }, [beats]);

  // Reconcile index-based collapse flags after confirmed deletions or external script changes
  useEffect(() => {
    const pending = pendingDeleteRef.current;
    if (pending && beats.length === pending.count - 1) {
      pendingDeleteRef.current = null;
      setCollapsedIndices((prev) => deleteCollapsedIndex(prev, pending.index));
      return;
    }
    if (pending && beats.length !== pending.count) {
      pendingDeleteRef.current = null;
    }
    setCollapsedIndices((prev) => pruneCollapsedIndices(prev, beats.length));
  }, [beats.length]);

  const allBeatsCollapsed = areAllIndicesCollapsed(collapsedIndices, beats.length);

  const toggleAllBeats = useCallback(() => {
    setCollapsedIndices((prev) => toggleAllCollapsedIndices(prev, beatsRef.current.length));
  }, []);

  const toggleSingleBeat = useCallback((beatIndex: number) => {
    setCollapsedIndices((prev) => toggleCollapsedIndex(prev, beatIndex - 1));
  }, []);

  const handleClearAutoFocus = useCallback(() => {
    setAutoFocusBeatIndex(null);
  }, []);

  const handleInsertBeatAt = useCallback(
    (afterBeatIndex: number) => {
      pendingDeleteRef.current = null;
      const insertedIndex = Math.max(0, Math.min(afterBeatIndex, beatsRef.current.length));
      setCollapsedIndices((prev) => insertCollapsedIndex(prev, insertedIndex));
      const starter = getStarterBeatLine(beatsRef.current);
      onInsertBeat(afterBeatIndex, starter);
      setAutoFocusBeatIndex(afterBeatIndex + 1);
    },
    [onInsertBeat]
  );

  const handleDeleteBeat = useCallback(
    (beatIndex: number) => {
      pendingDeleteRef.current = {index: beatIndex - 1, count: beatsRef.current.length};
      onDeleteBeat(beatIndex);
    },
    [onDeleteBeat]
  );

  const handleReorder = useCallback(
    (fromIdx: number, toIdx: number) => {
      pendingDeleteRef.current = null;
      setCollapsedIndices((prev) =>
        reorderCollapsedIndices(prev, fromIdx, toIdx, beatsRef.current.length)
      );
      onReorderBeats(fromIdx + 1, toIdx + 1);
    },
    [onReorderBeats]
  );

  const handleDragStart = useCallback(() => {
    setIsDraggingAny(true);
  }, []);

  const handleDragEnd = useCallback(() => {
    setIsDraggingAny(false);
  }, []);

  const renderOverlay = useCallback((beat: ExecutionBeat) => {
    const leadSummary = beat.subStates[0]?.raw || beat.raw;
    const stepCount = beat.subStates.length;
    return (
      <div className={`grid ${EXECUTION_GRID} items-center gap-1.5 cursor-grabbing select-none`}>
        <div className="flex items-center justify-end gap-0.5 pr-0.5">
          <GripVertical className="h-3 w-3 text-text-muted" />
          <span className="inline-flex min-w-[22px] justify-center rounded bg-surface px-1 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-text-main shadow-xs border border-border-main">
            S{beat.index}
          </span>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border border-text-muted/50 bg-surface px-3 py-2 shadow-lg ring-1 ring-border-main/60">
          <span className="truncate font-script auteur-script-size leading-[1.35] text-text-main">
            {leadSummary}
          </span>
          {stepCount > 1 && (
            <span className="font-mono text-[10.5px] text-text-faint tabular-nums whitespace-nowrap shrink-0">
              {UI_LABELS.execution.stepsCount(stepCount)}
            </span>
          )}
        </div>
        <div className="hidden sm:block" />
      </div>
    );
  }, []);

  const renderItem = useCallback(
    (beat: ExecutionBeat, idx: number, binding: SortableItemBinding) => {
      const link = beatLinks[idx];
      const nextLink = beatLinks[idx + 1];
      const connectsToNext = Boolean(nextLink?.connectsFromPrevious);
      const isCutBefore = idx > 0 && Boolean(link?.isCutFromPrevious);

      return (
        <>
          {idx > 0 && (
            <>
              <AiPatchInsertionSeam
                gridClass={EXECUTION_GRID}
                hasLeftGutter
                insertions={
                  patchInsertionsByAfterBeatIndex.get(beat.index - 1) ??
                  EMPTY_INSERTION_PATCH_INDICATORS
                }
              />

              <HoverInsertSeam
                gridClass={EXECUTION_GRID}
                heightClass={isCutBefore ? 'h-5' : 'h-2'}
                subtleHairline
                quiet={binding.isAnyDragging}
                readOnly={readOnly}
                cutLabel={
                  isCutBefore
                    ? link?.transition === 'RECALL'
                      ? UI_LABELS.document.cutRecallMarker
                      : UI_LABELS.document.cutMarker
                    : undefined
                }
                leftGutter={
                  link?.connectsFromPrevious && !binding.isAnyDragging ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute right-[12px] inset-y-0 w-[2px] opacity-45"
                      style={{backgroundColor: 'var(--tok-continuity)'}}
                    />
                  ) : null
                }
                buttonLabel={UI_LABELS.document.insertBeatBetween(beat.index - 1, beat.index)}
                onClick={() => handleInsertBeatAt(beat.index - 1)}
              />
            </>
          )}

          <ExecutionBeatRow
            beat={beat}
            cameraLink={link}
            connectsToNext={connectsToNext}
            aestheticTokens={aestheticTokens}
            diagnostics={diagnosticsByBeatIndex.get(beat.index) ?? EMPTY_DIAGNOSTICS}
            patchIndicators={
              patchIndicatorsByBeatIndex.get(beat.index) ?? EMPTY_BEAT_PATCH_INDICATORS
            }
            quickScanIndicators={
              quickScanIndicatorsByBeatIndex.get(beat.index) ?? EMPTY_BEAT_QUICK_SCAN_INDICATORS
            }
            historyRevision={historyRevision}
            readOnly={readOnly}
            collapsed={collapsedIndices.has(idx)}
            onToggleCollapse={toggleSingleBeat}
            autoFocusEdit={autoFocusBeatIndex === beat.index}
            onClearAutoFocus={handleClearAutoFocus}
            onUpdateSubState={onUpdateSubState}
            onInsertSubState={onInsertSubState}
            onDeleteSubState={onDeleteSubState}
            onMergeSubState={onMergeSubState}
            onReorderSubState={onReorderSubState}
            onDeleteBeat={handleDeleteBeat}
            drag={readOnly ? undefined : binding}
          />
        </>
      );
    },
    [
      beatLinks,
      aestheticTokens,
      diagnosticsByBeatIndex,
      patchIndicatorsByBeatIndex,
      patchInsertionsByAfterBeatIndex,
      quickScanIndicatorsByBeatIndex,
      historyRevision,
      readOnly,
      collapsedIndices,
      toggleSingleBeat,
      autoFocusBeatIndex,
      handleClearAutoFocus,
      handleInsertBeatAt,
      onUpdateSubState,
      onInsertSubState,
      onDeleteSubState,
      onMergeSubState,
      onReorderSubState,
      handleDeleteBeat,
    ]
  );

  return (
    <section
      aria-label={UI_LABELS.document.executionPaneAria}
      onScroll={(e) => {
        const next = e.currentTarget.scrollTop > 8;
        if (next !== executionScrolled) setExecutionScrolled(next);
      }}
      className="auteur-pane-scroll flex flex-col lg:h-full lg:overflow-y-auto"
    >
      {/* Sticky Editorial Folio Header — Execution (Compact on < 640px) */}
      <div
        className={`relative pt-1 sm:pt-0 transition-colors duration-200 lg:sticky lg:top-0 lg:z-20 ${
          executionScrolled
            ? 'bg-app/88 backdrop-blur-md border-b border-border-main'
            : 'bg-app border-b border-transparent'
        }`}
      >
        <div className="mx-auto w-full max-w-[920px] px-3 sm:px-5 lg:ml-0 lg:mr-auto lg:pl-3 lg:pr-5">
          <div className={`grid ${EXECUTION_GRID} items-center gap-1.5`}>
            <div className="hidden sm:block" />
            <div
              className={`col-span-2 sm:col-span-1 flex h-8 sm:h-10 min-w-0 items-center justify-between gap-2.5 px-0.5 transition-colors duration-200 ${
                executionScrolled
                  ? 'border-b border-transparent'
                  : 'border-b border-border-main/70'
              }`}
            >
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="hidden sm:inline whitespace-nowrap shrink-0 font-mono text-[10.5px] font-medium tracking-wide text-text-faint">
                  {UI_LABELS.document.phase2Kicker}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden sm:block h-2.5 w-px self-center bg-border-main shrink-0"
                />
                <h2 className="truncate font-serif text-[12.5px] sm:text-[13.5px] font-bold tracking-tight text-text-main">
                  {UI_LABELS.document.phase2Name}
                </h2>
                <span className="auteur-phase-execution hidden sm:inline-flex shrink-0 self-center items-center rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-tight whitespace-nowrap">
                  [{executionLabel}]
                </span>
                <span
                  aria-hidden="true"
                  className="hidden sm:inline text-text-placeholder shrink-0"
                >
                  ·
                </span>
                <span className="hidden sm:inline whitespace-nowrap shrink-0 font-mono text-[10.5px] text-text-faint tabular-nums">
                  {UI_LABELS.document.beatRange(beats.length)}
                </span>
              </div>

              {beats.length > 0 && (
                <button
                  type="button"
                  onClick={toggleAllBeats}
                  className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-1.5 py-0.5 text-[11px] sm:text-[11.5px] font-medium text-text-muted hover:bg-surface-muted hover:text-text-main transition-colors cursor-pointer"
                >
                  {allBeatsCollapsed ? (
                    <ChevronsUpDown className="h-3 w-3 text-text-faint" />
                  ) : (
                    <ChevronsDownUp className="h-3 w-3 text-text-faint" />
                  )}
                  <span>
                    {allBeatsCollapsed
                      ? UI_LABELS.document.expandAll
                      : UI_LABELS.document.collapseAll}
                  </span>
                </button>
              )}
            </div>
            <div className="hidden sm:block" />
          </div>
        </div>

        {/* Soft scroll veil so beats melt smoothly beneath the sticky header */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-full h-4 bg-gradient-to-b from-app/90 via-app/40 to-transparent transition-opacity duration-200 ${
            executionScrolled ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>

      <div
        className={`mx-auto w-full max-w-[920px] px-3 pb-16 sm:px-5 sm:pb-20 lg:ml-0 lg:mr-auto lg:pl-3 lg:pr-5 lg:pb-24 ${
          beats.length > 0 ? 'pt-2 sm:pt-1' : 'pt-2.5'
        }`}
      >
        <AiPatchInsertionSeam
          gridClass={EXECUTION_GRID}
          hasLeftGutter
          insertions={
            patchInsertionsByAfterBeatIndex.get(0) ?? EMPTY_INSERTION_PATCH_INDICATORS
          }
        />

        {/* Surgical insert before Beat 1 */}
        {beats.length > 0 && !readOnly && (
          <HoverInsertSeam
            gridClass={EXECUTION_GRID}
            leftGutter={null}
            buttonLabel={UI_LABELS.document.insertBeatBeforeFirst}
            quiet={isDraggingAny}
            onClick={() => handleInsertBeatAt(0)}
          />
        )}

        {/* Waterfall Execution Stack */}
        <SortableList
          items={beats}
          scopeId="execution"
          disabled={readOnly}
          onReorder={handleReorder}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          renderOverlay={renderOverlay}
          renderItem={renderItem}
        />

        {beats.length > 0 && (
          <AiPatchInsertionSeam
            gridClass={EXECUTION_GRID}
            hasLeftGutter
            insertions={
              patchInsertionsByAfterBeatIndex.get(beats.length) ??
              EMPTY_INSERTION_PATCH_INDICATORS
            }
          />
        )}

        {/* Quiet bottom Add Beat action */}
        {!readOnly && (
          <div className={`mt-2.5 grid ${EXECUTION_GRID} items-center gap-1.5`}>
            <div />
            <button
              type="button"
              onClick={() => handleInsertBeatAt(beats.length)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-main py-2 text-xs font-medium text-text-muted hover:border-text-faint hover:bg-surface hover:text-text-main transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{UI_LABELS.document.addBeat}</span>
            </button>
            <div className="hidden sm:block" />
          </div>
        )}

        {/* Subtle Paste-and-Hydrate / Read-Only hint */}
        <footer className={`mt-8 grid ${EXECUTION_GRID} items-center gap-1.5`}>
          <div className="hidden sm:block" />
          <p className="col-span-2 sm:col-span-1 text-center text-[11px] text-text-faint">
            {narrowReadOnly || readOnlyReason === 'narrow'
              ? UI_LABELS.document.footerHintNarrowReadOnly
              : readOnlyReason === 'archived'
                ? UI_LABELS.document.footerHintArchivedReadOnly
                : readOnly
                  ? UI_LABELS.document.footerHintReadOnly
                  : UI_LABELS.document.footerHint}
          </p>
          <div className="hidden sm:block" />
        </footer>
      </div>
    </section>
  );
});
