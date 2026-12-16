import {useEffect, useRef, useState} from 'react';
import {Check, Download, Film, History, Pencil, Pin, Trash2, Upload, X} from 'lucide-react';
import type {EvalHistoryFilterTab, EvalHistoryRecord} from '../../ui/evalHistory.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import type {ConfirmDialogRequest} from '../ConfirmDialog.tsx';
import {getBandBadgeClasses} from './evalStyles.ts';

interface EvalHistoryModalProps {
  isOpen: boolean;
  runs: readonly EvalHistoryRecord[];
  currentScriptSessionKey: string;
  activeRunId: string | null;
  baselineRunId: string | null;
  onSelectRun: (id: string) => void;
  onSetBaselineRun: (id: string | null) => void;
  onTogglePinRun: (id: string) => Promise<void>;
  onRenameRun: (id: string, takeLabel: string) => Promise<void>;
  onDeleteRun: (id: string) => Promise<void>;
  onClearUnpinned: () => Promise<number>;
  onExportRunJson: (record: EvalHistoryRecord) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => Promise<{ok: true; importedCount: number} | {ok: false; error: string}>;
  onRequestConfirm: (req: ConfirmDialogRequest) => void;
  onToast: (message: string) => void;
  onClose: () => void;
}

export function EvalHistoryModal({
  isOpen,
  runs,
  currentScriptSessionKey,
  activeRunId,
  baselineRunId,
  onSelectRun,
  onSetBaselineRun,
  onTogglePinRun,
  onRenameRun,
  onDeleteRun,
  onClearUnpinned,
  onExportRunJson,
  onExportBackup,
  onImportBackup,
  onRequestConfirm,
  onToast,
  onClose,
}: EvalHistoryModalProps) {
  const labels = UI_LABELS.eval.historyModal;
  const [filterTab, setFilterTab] = useState<EvalHistoryFilterTab>('current_script');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentScriptCount = runs.filter(
    (r) => r.scriptSessionKey === currentScriptSessionKey
  ).length;
  const pinnedCount = runs.filter((r) => r.pinned === true).length;

  const filteredRuns = runs.filter((r) => {
    if (filterTab === 'current_script') return r.scriptSessionKey === currentScriptSessionKey;
    if (filterTab === 'pinned') return r.pinned === true;
    return true;
  });

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = await onImportBackup(text);
    if (res.ok) {
      onToast(`Imported ${res.importedCount} Eval run${res.importedCount === 1 ? '' : 's'}.`);
    } else {
      onToast(res.error);
    }
  };

  return (
    <div
      className={UI_TOKENS.modal.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={labels.title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-surface w-full max-w-4xl max-h-[88dvh] rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-border-subtle bg-surface-subtle shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/12 text-violet-500"
            >
              <History className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-[15px] font-bold tracking-tight text-text-main leading-tight">
                {labels.title}
              </h2>
              <p className="text-[11px] text-text-muted truncate">
                {labels.subtitle(runs.length, pinnedCount)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className={UI_TOKENS.button.segmentedGroup}>
              {(
                [
                  {id: 'current_script', text: labels.tabCurrent(currentScriptCount)},
                  {id: 'all', text: labels.tabAll(runs.length)},
                  {id: 'pinned', text: labels.tabPinned(pinnedCount)},
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilterTab(item.id)}
                  className={
                    filterTab === item.id
                      ? UI_TOKENS.button.segmentedItemActive
                      : UI_TOKENS.button.segmentedItem
                  }
                >
                  {item.text}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={labels.closeButton}
              className={UI_TOKENS.button.iconClose}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-4 space-y-2.5 bg-app">
          {filteredRuns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-main bg-surface p-8 text-center text-xs text-text-muted">
              {labels.empty}
            </div>
          ) : (
            filteredRuns.map((run) => {
              const isActive = run.id === activeRunId;
              const isBaseline = run.id === baselineRunId;
              const passPct =
                run.report.counts.passRate !== null
                  ? Math.round(run.report.counts.passRate * 100)
                  : null;
              const passBand =
                passPct === null
                  ? null
                  : passPct >= 70
                    ? 'pass'
                    : passPct >= 40
                      ? 'partial'
                      : 'fail';
              const overallScore = run.report.scorecards.find(
                (s) => s.key === 'score_overall_adherence'
              );
              const failureChoice = run.report.primaryFailureMode?.choice;
              const isEditing = editingId === run.id;
              const resolutionLabel =
                run.resolution === 'low'
                  ? 'Low'
                  : run.resolution === 'medium'
                    ? 'Med'
                    : 'High';

              return (
                <div
                  key={run.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isActive
                      ? 'border-violet-500/50 bg-violet-500/6 ring-1 ring-violet-500/15'
                      : 'border-border-main bg-surface hover:bg-surface-subtle/70'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Row 1: Take Name, Script Snapshot & Status Badges */}
                      <div className="flex flex-wrap items-center gap-2">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void onRenameRun(run.id, editingLabel).then(() => setEditingId(null));
                            }}
                            className="inline-flex items-center gap-1"
                          >
                            <input
                              type="text"
                              data-native-undo="true"
                              value={editingLabel}
                              onChange={(e) => setEditingLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.stopPropagation();
                                  setEditingId(null);
                                }
                              }}
                              placeholder={labels.renameTakePlaceholder}
                              autoFocus
                              className="rounded-lg border border-border-main bg-app px-2 py-0.5 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-violet-500/40"
                            />
                            <button
                              type="submit"
                              aria-label="Save take label"
                              className={UI_TOKENS.button.iconGhost}
                            >
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(run.id);
                              setEditingLabel(run.takeLabel);
                            }}
                            title={labels.renameTakeTitle}
                            className="group inline-flex items-center gap-1.5 text-xs font-bold text-text-main hover:text-violet-600 dark:hover:text-violet-300 transition-colors cursor-pointer"
                          >
                            <span>{run.takeLabel || 'Untitled Take'}</span>
                            <Pencil className="h-2.5 w-2.5 text-text-faint opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        )}

                        <span className="text-[11px] text-text-muted truncate max-w-[200px]">
                          {run.scriptTitleSnapshot}
                        </span>

                        {isActive && (
                          <span className="inline-flex items-center rounded-md border border-violet-500/35 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300 leading-none">
                            {labels.activeBadge}
                          </span>
                        )}
                        {isBaseline && (
                          <span className="inline-flex items-center rounded-md border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 leading-none">
                            {labels.activeBaselineBadge}
                          </span>
                        )}
                        {run.muteAudio && (
                          <span className="inline-flex items-center rounded-md border border-border-subtle bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-text-muted leading-none">
                            {labels.mutedAudioBadge}
                          </span>
                        )}
                      </div>

                      {/* Row 2: Scannable Scorecard Badges + Video & Time Metadata */}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        {passPct !== null && (
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-semibold leading-none ${getBandBadgeClasses(
                              passBand
                            )}`}
                          >
                            {`${passPct}% pass (${run.report.counts.passed}/${run.report.counts.totalActiveNoul})`}
                          </span>
                        )}

                        {overallScore && (
                          <span className="inline-flex items-center rounded-md border border-border-subtle bg-surface-subtle px-2 py-0.5 font-mono text-[10.5px] font-semibold text-text-main leading-none">
                            {`${overallScore.score.toFixed(2)} / 3 adherence`}
                          </span>
                        )}

                        {failureChoice && (
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] leading-none ${
                              failureChoice === 'no_major_failure'
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-border-subtle bg-surface-subtle text-text-muted'
                            }`}
                          >
                            {failureChoice}
                          </span>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-muted">
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <Film className="h-3 w-3 text-text-faint shrink-0" />
                            <span className="font-mono truncate max-w-[160px]">
                              {run.videoMeta.fileName}
                            </span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{resolutionLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{run.costText}</span>
                          <span aria-hidden="true">·</span>
                          <span title={new Date(run.createdAt).toLocaleString()}>
                            {new Date(run.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right Action Controls (Vertically Centered) */}
                    <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRun(run.id);
                          onClose();
                        }}
                        className={
                          isActive
                            ? 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-violet-500/40 bg-violet-500/12 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition-colors cursor-pointer whitespace-nowrap'
                            : UI_TOKENS.button.actionPill
                        }
                      >
                        {isActive && <Check className="h-3 w-3 shrink-0" />}
                        <span>{isActive ? labels.loadedButton : labels.loadButton}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSetBaselineRun(isBaseline ? null : run.id)}
                        className={
                          isBaseline
                            ? 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer whitespace-nowrap'
                            : UI_TOKENS.button.actionPill
                        }
                      >
                        {isBaseline ? labels.activeBaselineButton : labels.setBaselineButton}
                      </button>

                      <span className="h-4 w-px bg-border-subtle mx-0.5 shrink-0" aria-hidden="true" />

                      <button
                        type="button"
                        onClick={() => void onTogglePinRun(run.id)}
                        aria-label={run.pinned ? labels.unpinAria : labels.pinAria}
                        title={run.pinned ? labels.unpinAria : labels.pinAria}
                        className={`${UI_TOKENS.button.iconGhost} ${
                          run.pinned ? 'text-amber-500' : ''
                        }`}
                      >
                        <Pin className={`h-3.5 w-3.5 ${run.pinned ? 'fill-amber-500/25' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onExportRunJson(run)}
                        aria-label={labels.exportJsonAria}
                        title={labels.exportJsonAria}
                        className={UI_TOKENS.button.iconGhost}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: labels.confirmDeleteTitle,
                            description: labels.confirmDeleteBody,
                            tone: 'danger',
                            icon: 'warning',
                            onConfirm: () => {
                              void onDeleteRun(run.id);
                            },
                          })
                        }
                        aria-label={labels.deleteAria}
                        title={labels.deleteAria}
                        className={`${UI_TOKENS.button.iconGhost} hover:text-rose-500`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-border-subtle bg-surface-subtle flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={onExportBackup}
              disabled={runs.length === 0}
              className={`${UI_TOKENS.button.actionPill} disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{labels.exportBackupButton}</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className={UI_TOKENS.button.actionPill}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{labels.importBackupButton}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: labels.confirmClearTitle,
                  description: labels.confirmClearBody,
                  tone: 'danger',
                  icon: 'warning',
                  onConfirm: () => {
                    void onClearUnpinned();
                  },
                })
              }
              disabled={runs.every((r) => r.pinned === true)}
              className={`${UI_TOKENS.button.actionPill} disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
              <span>{labels.clearUnpinnedButton}</span>
            </button>
          </div>

          <button type="button" onClick={onClose} className={UI_TOKENS.button.secondary}>
            {labels.closeButton}
          </button>
        </div>
      </div>
    </div>
  );
}
