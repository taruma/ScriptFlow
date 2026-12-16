import {useState} from 'react';
import {AlertCircle, HelpCircle, Plus, RotateCcw} from 'lucide-react';
import type {
  CompiledCinemaEval,
  EvalCategory,
  EvalCustomQuestion,
  EvalDeltaSummary,
} from '../../core/index.ts';
import type {EvalHistoryRecord} from '../../ui/evalHistory.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import type {EvalRightTab} from '../../ui/useEvalSession.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {EvalChecklistPanel} from './EvalChecklistPanel.tsx';
import {EvalResultsPanel, type EvalResultsFilter} from './EvalResultsPanel.tsx';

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
  const [resetSignal, setResetSignal] = useState(0);
  const [resultsInternalModified, setResultsInternalModified] = useState(false);

  const isResultsViewModified =
    filterMode !== 'all' || resultsInternalModified || isLayoutModified;

  const handleResetView = () => {
    setFilterMode('all');
    setResetSignal((prev) => prev + 1);
    onResetLayout?.();
  };

  const hasScriptDrift =
    Boolean(activeRun && activeRun.scriptHash && activeRun.scriptHash !== currentScriptHash);

  return (
    <div className={`${UI_TOKENS.layout.rightPanelBase} flex-1 min-w-0 h-full`}>
      {/* Sticky Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-border-main bg-surface shrink-0">
        <div className="flex items-center gap-2">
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
