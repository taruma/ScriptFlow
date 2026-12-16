import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  HelpCircle,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  VolumeX,
} from 'lucide-react';
import {
  buildEvalTelemetry,
  type CompiledCinemaEval,
  type EvalCategory,
  type EvalCustomQuestion,
  type EvalDeltaSummary,
} from '../../core/index.ts';
import type {EvalHistoryRecord} from '../../ui/evalHistory.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import type {EvalRightTab} from '../../ui/useEvalSession.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {EvalChecklistPanel} from './EvalChecklistPanel.tsx';
import {EvalResultsPanel, type EvalResultsFilter} from './EvalResultsPanel.tsx';
import {getTrackAccentClasses} from './evalStyles.ts';

interface EvalRightPaneProps {
  compiled: CompiledCinemaEval;
  currentScriptHash: string;
  customQuestions: readonly EvalCustomQuestion[];
  rightTab: EvalRightTab;
  onChangeRightTab: (tab: EvalRightTab) => void;
  activeRun: EvalHistoryRecord | null;
  deltaSummary: EvalDeltaSummary | null;
  beatStartSecByMoment: ReadonlyMap<number, number>;
  hasVideoMounted: boolean;
  isLayoutModified?: boolean;
  onResetLayout?: () => void;
  onToggleMuteQuestion: (key: string) => void;
  onToggleMuteCategory: (category: EvalCategory) => void;
  onToggleMuteTrack?: (trackId: string) => void;
  onOpenResultsGuide?: () => void;
  onOpenAddCustomQuestion: () => void;
  onEditCustomQuestion: (question: EvalCustomQuestion) => void;
  onDeleteCustomQuestion: (id: string) => void;
  onSeekVideo: (seconds: number) => void;
  onJumpToTarget: (targetId: string) => void;
}

export function EvalRightPane({
  compiled,
  currentScriptHash,
  customQuestions,
  rightTab,
  onChangeRightTab,
  activeRun,
  deltaSummary,
  beatStartSecByMoment,
  hasVideoMounted,
  isLayoutModified = false,
  onResetLayout,
  onToggleMuteQuestion,
  onToggleMuteCategory,
  onToggleMuteTrack,
  onOpenResultsGuide,
  onOpenAddCustomQuestion,
  onEditCustomQuestion,
  onDeleteCustomQuestion,
  onSeekVideo,
  onJumpToTarget,
}: EvalRightPaneProps) {
  const labels = UI_LABELS.eval.rightPane;
  const [filterMode, setFilterMode] = useState<EvalResultsFilter>('all');
  const [ignoreAudio, setIgnoreAudio] = useState(false);
  const [excludedTrackIds, setExcludedTrackIds] = useState<string[]>([]);
  const [excludedMomentNumbers, setExcludedMomentNumbers] = useState<number[]>([]);
  const [scopePopoverOpen, setScopePopoverOpen] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [resultsInternalModified, setResultsInternalModified] = useState(false);
  const scopePopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setExcludedTrackIds([]);
    setExcludedMomentNumbers([]);
    setScopePopoverOpen(false);
  }, [currentScriptHash]);

  useEffect(() => {
    if (!scopePopoverOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (scopePopoverRef.current && !scopePopoverRef.current.contains(e.target as Node)) {
        setScopePopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setScopePopoverOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [scopePopoverOpen]);

  const baseTelemetry = useMemo(
    () => (activeRun ? buildEvalTelemetry(activeRun.report) : null),
    [activeRun]
  );

  const isAudioTrackId = (trackId: string) =>
    trackId === 'DIALOGUE' ||
    trackId === 'FOLEY' ||
    trackId === 'SCORE' ||
    trackId === 'AUDIO';

  const activeExcludedTrackIds = useMemo(() => {
    if (!baseTelemetry) return [] as string[];
    const available = new Set(baseTelemetry.tracks.map((tr) => tr.trackId));
    return excludedTrackIds.filter((id) => available.has(id));
  }, [excludedTrackIds, baseTelemetry]);

  const activeExcludedMomentNumbers = useMemo(() => {
    if (!activeRun) return [] as number[];
    const available = new Set(activeRun.report.momentRows.map((m) => m.momentNumber));
    return excludedMomentNumbers.filter((num) => available.has(num));
  }, [excludedMomentNumbers, activeRun]);

  const hiddenScopeCount = useMemo(() => {
    const trackSet = new Set(activeExcludedTrackIds);
    if (ignoreAudio && baseTelemetry) {
      for (const tr of baseTelemetry.tracks) {
        if (isAudioTrackId(tr.trackId)) trackSet.add(tr.trackId);
      }
    }
    return trackSet.size + activeExcludedMomentNumbers.length;
  }, [activeExcludedTrackIds, activeExcludedMomentNumbers, ignoreAudio, baseTelemetry]);

  const isResultsViewModified =
    filterMode !== 'all' ||
    ignoreAudio ||
    activeExcludedTrackIds.length > 0 ||
    activeExcludedMomentNumbers.length > 0 ||
    resultsInternalModified ||
    isLayoutModified;

  const handleToggleExcludedTrack = (trackId: string) => {
    setExcludedTrackIds((prev) =>
      prev.includes(trackId) ? prev.filter((t) => t !== trackId) : [...prev, trackId]
    );
  };

  const handleExcludeTrack = (trackId: string) => {
    setExcludedTrackIds((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
  };

  const handleToggleExcludedMoment = (momentNumber: number) => {
    setExcludedMomentNumbers((prev) =>
      prev.includes(momentNumber)
        ? prev.filter((m) => m !== momentNumber)
        : [...prev, momentNumber]
    );
  };

  const handleExcludeMoment = (momentNumber: number) => {
    setExcludedMomentNumbers((prev) =>
      prev.includes(momentNumber) ? prev : [...prev, momentNumber]
    );
  };

  const handleRestoreAllScope = () => {
    setIgnoreAudio(false);
    setExcludedTrackIds([]);
    setExcludedMomentNumbers([]);
  };

  const handleResetView = () => {
    setFilterMode('all');
    setIgnoreAudio(false);
    setExcludedTrackIds([]);
    setExcludedMomentNumbers([]);
    setScopePopoverOpen(false);
    setResetSignal((prev) => prev + 1);
    onResetLayout?.();
  };

  const hasScriptDrift =
    Boolean(activeRun && activeRun.scriptHash && activeRun.scriptHash !== currentScriptHash);

  return (
    <div className={`${UI_TOKENS.layout.rightPanelBase} flex-1 min-w-0 h-full`}>
      {/* Sticky Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-border-main bg-surface shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className={UI_TOKENS.button.segmentedGroup}>
            <button
              type="button"
              onClick={() => onChangeRightTab('checklist')}
              className={
                rightTab === 'checklist'
                  ? UI_TOKENS.button.segmentedCompactItemActive
                  : UI_TOKENS.button.segmentedCompactItem
              }
            >
              {labels.checklistTab(compiled.activeCount, compiled.totalCompiledCount)}
            </button>
            <button
              type="button"
              onClick={() => onChangeRightTab('results')}
              className={
                rightTab === 'results'
                  ? UI_TOKENS.button.segmentedCompactItemActive
                  : UI_TOKENS.button.segmentedCompactItem
              }
            >
              {labels.resultsTab}
            </button>
          </div>

          {rightTab === 'results' && activeRun && (
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  {id: 'all', text: labels.filterAll},
                  {id: 'flagged', text: labels.filterFlagged},
                  {id: 'failed', text: labels.filterFailed},
                  ...(deltaSummary
                    ? [{id: 'regressed' as const, text: labels.filterRegressed}]
                    : []),
                  {id: 'custom', text: labels.filterCustom},
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilterMode(chip.id)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    filterMode === chip.id
                      ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                      : 'border-border-main bg-surface-subtle text-text-muted hover:text-text-main'
                  }`}
                >
                  {chip.text}
                </button>
              ))}

              <span aria-hidden="true" className="h-4 w-px bg-border-main mx-0.5" />

              <button
                type="button"
                aria-pressed={ignoreAudio}
                onClick={() => setIgnoreAudio((prev) => !prev)}
                title={labels.ignoreAudioTitle}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  ignoreAudio
                    ? 'border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                    : 'border-border-main bg-surface-subtle text-text-muted hover:text-text-main'
                }`}
              >
                <VolumeX className="h-3 w-3 shrink-0" />
                <span>{labels.ignoreAudioButton}</span>
              </button>

              {baseTelemetry && (
                <div ref={scopePopoverRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={scopePopoverOpen}
                    onClick={() => setScopePopoverOpen((prev) => !prev)}
                    title={labels.scopeFilterTitle}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      activeExcludedTrackIds.length > 0 || activeExcludedMomentNumbers.length > 0
                        ? 'border-violet-500/45 bg-violet-500/12 text-violet-700 dark:text-violet-300'
                        : 'border-border-main bg-surface-subtle text-text-muted hover:text-text-main'
                    }`}
                  >
                    <SlidersHorizontal className="h-3 w-3 shrink-0" />
                    <span>{labels.scopeFilterButton(hiddenScopeCount)}</span>
                  </button>

                  {scopePopoverOpen && (
                    <div className="absolute right-0 md:left-0 md:right-auto top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border-main bg-surface shadow-xl p-3 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                        <span className="text-[10px] font-black uppercase tracking-[0.16em] text-text-faint">
                          {labels.scopeFilterButton(0)}
                        </span>
                        {hiddenScopeCount > 0 && (
                          <button
                            type="button"
                            onClick={handleRestoreAllScope}
                            className="text-[10.5px] font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                          >
                            {labels.scopeRestoreAll}
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-text-faint">
                          {labels.scopeTracksHeading}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {baseTelemetry.tracks.map((track) => {
                            const audioMuted = ignoreAudio && isAudioTrackId(track.trackId);
                            const excluded = audioMuted || excludedTrackIds.includes(track.trackId);
                            const accent = getTrackAccentClasses(track.group, track.label);
                            return (
                              <button
                                key={track.trackId}
                                type="button"
                                disabled={audioMuted}
                                onClick={() => handleToggleExcludedTrack(track.trackId)}
                                title={audioMuted ? labels.scopeNoAudioHint : undefined}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                                  excluded
                                    ? 'border-border-subtle bg-surface-muted/50 text-text-faint line-through opacity-60'
                                    : 'border-border-main bg-surface text-text-main hover:bg-surface-subtle'
                                } ${audioMuted ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${accent.dotClass}`} />
                                <span>
                                  {track.group === 'tag' ? `[${track.label}]` : track.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {activeRun.report.momentRows.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-text-faint">
                            {labels.scopeMomentsHeading}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {activeRun.report.momentRows.map((row) => {
                              const excluded = excludedMomentNumbers.includes(row.momentNumber);
                              return (
                                <button
                                  key={row.momentNumber}
                                  type="button"
                                  onClick={() => handleToggleExcludedMoment(row.momentNumber)}
                                  className={`rounded-lg border px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                    excluded
                                      ? 'border-border-subtle bg-surface-muted/50 text-text-faint line-through opacity-60'
                                      : 'border-border-main bg-surface text-text-main hover:bg-surface-subtle'
                                  }`}
                                >
                                  {row.macroStateId}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {rightTab === 'results' && (
            <button
              type="button"
              disabled={!isResultsViewModified}
              onClick={handleResetView}
              title={labels.resetViewTitle}
              className={`${UI_TOKENS.button.compactPill} ${
                isResultsViewModified ? 'border-violet-500/45 text-text-main' : ''
              }`}
            >
              <RotateCcw className="h-3 w-3 text-violet-500" />
              <span>{labels.resetViewButton}</span>
            </button>
          )}

          {rightTab === 'results' && onOpenResultsGuide && (
            <button
              type="button"
              onClick={onOpenResultsGuide}
              title={labels.guideButtonTitle}
              className={UI_TOKENS.button.compactPill}
            >
              <HelpCircle className="h-3 w-3 text-sky-500" />
              <span>{labels.guideButton}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddCustomQuestion}
            className={UI_TOKENS.button.compactPill}
          >
            <Plus className="h-3 w-3 text-violet-500" />
            <span>{UI_LABELS.eval.controls.customQuestionButton.replace(/^\+\s*/, '')}</span>
          </button>
        </div>
      </div>

      {/* Scrollable or Split Results Body */}
      <div
        className={
          rightTab === 'results' && activeRun && filterMode !== 'custom'
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
            : 'flex-1 overflow-y-auto auteur-pane-scroll p-4 space-y-3.5'
        }
      >
        {(rightTab === 'results' &&
          ((activeRun?.report.sceneMatch && activeRun.report.sceneMatch.band !== 'pass') ||
            hasScriptDrift)) && (
          <div
            className={
              filterMode !== 'custom'
                ? 'px-4 pt-3 space-y-2 shrink-0'
                : 'space-y-3'
            }
          >
            {activeRun?.report.sceneMatch &&
              activeRun.report.sceneMatch.band !== 'pass' && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    activeRun.report.sceneMatch.band === 'fail'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      {activeRun.report.sceneMatch.band === 'fail'
                        ? UI_LABELS.eval.sceneMatch.offScriptTitle
                        : UI_LABELS.eval.sceneMatch.weakTitle}
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-90">
                      {activeRun.report.sceneMatch.band === 'fail'
                        ? UI_LABELS.eval.sceneMatch.offScriptBody(
                            Math.round(activeRun.report.sceneMatch.noul * 100)
                          )
                        : UI_LABELS.eval.sceneMatch.weakBody(
                            Math.round(activeRun.report.sceneMatch.noul * 100)
                          )}
                    </p>
                  </div>
                </div>
              )}

            {hasScriptDrift && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{labels.scriptDriftNotice}</span>
              </div>
            )}
          </div>
        )}

        {rightTab === 'checklist' ? (
          <EvalChecklistPanel
            compiled={compiled}
            customQuestions={customQuestions}
            filterMode={filterMode === 'custom' ? 'custom' : 'all'}
            onToggleMuteQuestion={onToggleMuteQuestion}
            onToggleMuteCategory={onToggleMuteCategory}
            onToggleMuteTrack={onToggleMuteTrack}
            onEditCustomQuestion={onEditCustomQuestion}
            onDeleteCustomQuestion={onDeleteCustomQuestion}
          />
        ) : !activeRun ? (
          <div className="rounded-2xl border border-dashed border-border-main bg-surface p-10 text-center space-y-2">
            <h3 className="text-sm font-bold text-text-main">{labels.noResultsTitle}</h3>
            <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
              {labels.noResultsBody}
            </p>
          </div>
        ) : (
          <EvalResultsPanel
            report={activeRun.report}
            deltaSummary={deltaSummary}
            filterMode={filterMode}
            ignoreAudio={ignoreAudio}
            excludedTrackIds={activeExcludedTrackIds}
            excludedMomentNumbers={activeExcludedMomentNumbers}
            onExcludeTrack={handleExcludeTrack}
            onExcludeMoment={handleExcludeMoment}
            beatStartSecByMoment={beatStartSecByMoment}
            hasVideoMounted={hasVideoMounted}
            resetSignal={resetSignal}
            onViewModifiedChange={setResultsInternalModified}
            onToggleMuteQuestion={onToggleMuteQuestion}
            onSeekVideo={onSeekVideo}
            onJumpToTarget={onJumpToTarget}
          />
        )}
      </div>
    </div>
  );
}
