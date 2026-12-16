import {useEffect, useRef, useState} from 'react';
import {Check, Download, Pin, Trash2, Upload, X} from 'lucide-react';
import type {EvalHistoryFilterTab, EvalHistoryRecord} from '../../ui/evalHistory.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import type {ConfirmDialogRequest} from '../ConfirmDialog.tsx';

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
    >
      <div className={`${UI_TOKENS.modal.containerLg} flex max-h-[88dvh] flex-col`}>
        <div className={UI_TOKENS.modal.header}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-bold text-text-main">{labels.title}</h2>
            <div className={UI_TOKENS.button.segmentedGroup}>
              {(
                [
                  {id: 'current_script', text: labels.tabCurrent},
                  {id: 'all', text: labels.tabAll},
                  {id: 'pinned', text: labels.tabPinned},
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilterTab(item.id)}
                  className={
                    filterTab === item.id
                      ? UI_TOKENS.button.segmentedCompactItemActive
                      : UI_TOKENS.button.segmentedCompactItem
                  }
                >
                  {item.text}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.closeButton}
            className={UI_TOKENS.button.iconGhost}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto auteur-pane-scroll p-4 space-y-2.5 bg-app">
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
              const overallScore = run.report.scorecards.find(
                (s) => s.key === 'score_overall_adherence'
              );
              const isEditing = editingId === run.id;

              return (
                <div
                  key={run.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isActive
                      ? 'border-btn-primary-bg bg-surface shadow-xs'
                      : 'border-border-main bg-surface hover:bg-surface-subtle'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void onRenameRun(run.id, editingLabel).then(() => setEditingId(null));
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="text"
                              data-native-undo="true"
                              value={editingLabel}
                              onChange={(e) => setEditingLabel(e.target.value)}
                              placeholder={labels.renameTakePlaceholder}
                              autoFocus
                              className="rounded-lg border border-border-main bg-app px-2 py-0.5 text-xs font-semibold text-text-main focus:outline-none"
                            />
                            <button
                              type="submit"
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
                            className="text-xs font-bold text-text-main hover:underline cursor-pointer"
                          >
                            {run.takeLabel || 'Untitled Take'}
                          </button>
                        )}
                        <span className="text-[11px] text-text-muted truncate max-w-[200px]">
                          {run.scriptTitleSnapshot}
                        </span>
                        {isBaseline && (
                          <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300">
                            {labels.activeBaselineBadge}
                          </span>
                        )}
                        {run.muteAudio && (
                          <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                            Muted Audio
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted font-mono">
                        <span>{new Date(run.createdAt).toLocaleString()}</span>
                        <span>{run.videoMeta.fileName}</span>
                        <span>{run.resolution}</span>
                        {passPct !== null && <span>{`${passPct}% pass`}</span>}
                        {overallScore && (
                          <span>{`${overallScore.score.toFixed(2)}/3 adherence`}</span>
                        )}
                        <span>{run.costText}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRun(run.id);
                          onClose();
                        }}
                        className={
                          isActive ? UI_TOKENS.button.actionPillActive : UI_TOKENS.button.actionPill
                        }
                      >
                        {labels.loadButton}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetBaselineRun(isBaseline ? null : run.id)}
                        className={UI_TOKENS.button.actionPill}
                      >
                        {labels.setBaselineButton}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onTogglePinRun(run.id)}
                        aria-label={run.pinned ? labels.unpinAria : labels.pinAria}
                        className={`${UI_TOKENS.button.iconGhost} ${
                          run.pinned ? 'text-amber-500' : ''
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportRunJson(run)}
                        aria-label={labels.exportJsonAria}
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

        <div className={`${UI_TOKENS.modal.footer} justify-between items-center gap-2`}>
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
              className={`${UI_TOKENS.button.actionPill} disabled:opacity-50`}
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
              className={`${UI_TOKENS.button.actionPill} disabled:opacity-50`}
            >
              <Trash2 className="h-3.5 w-3.5" />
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
