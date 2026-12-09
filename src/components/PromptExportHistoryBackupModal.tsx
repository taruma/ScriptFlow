import {useEffect, useMemo, useState} from 'react';
import {Check, Download, FolderArchive, Pin, Search, X} from 'lucide-react';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_REASONING_LEVEL,
  REASONING_LEVEL_OPTIONS,
  getGeminiModelOption,
} from '../ui/aiSettings.ts';
import {UI_LABELS} from '../ui/labels.ts';
import {
  buildPromptExportHistoryBackupExport,
  describePromptExportRunPreset,
  formatBackupByteSize,
  selectPromptExportRunsForBackup,
  type PromptExportHistoryBackupScope,
  type PromptExportHistoryRecord,
} from '../ui/promptExportHistory.ts';
import {triggerTextFileDownload} from '../ui/scriptFileIO.ts';
import {formatRelativeUpdatedTime} from '../ui/scriptLibraryView.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';

export interface PromptExportHistoryBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  runs: readonly PromptExportHistoryRecord[];
  currentScriptSessionKey: string;
  initialSelectedIds?: ReadonlySet<string>;
}

export function PromptExportHistoryBackupModal(
  props: PromptExportHistoryBackupModalProps
) {
  if (!props.isOpen) return null;
  return <PromptExportHistoryBackupModalContent {...props} />;
}

function PromptExportHistoryBackupModalContent({
  onClose,
  runs,
  currentScriptSessionKey,
  initialSelectedIds,
}: Omit<PromptExportHistoryBackupModalProps, 'isOpen'>) {
  const labels = UI_LABELS.exportModal.history.backup;

  const [scope, setScope] = useState<PromptExportHistoryBackupScope>('all');
  const [includeThoughtSummary, setIncludeThoughtSummary] = useState(true);
  const [includeInputText, setIncludeInputText] = useState(true);
  const [pickQuery, setPickQuery] = useState('');
  const [pickedIds, setPickedIds] = useState<Set<string>>(() => {
    if (initialSelectedIds && initialSelectedIds.size > 0) {
      return new Set(initialSelectedIds);
    }
    return new Set(runs.map((r) => r.id));
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, {capture: true});
    return () => document.removeEventListener('keydown', handleKeyDown, {capture: true});
  }, [onClose]);

  const scopeCounts = useMemo(() => {
    let currentScript = 0;
    let pinned = 0;
    for (const run of runs) {
      if (run.scriptSessionKey === currentScriptSessionKey) currentScript += 1;
      if (run.pinned === true) pinned += 1;
    }
    return {
      all: runs.length,
      current_script: currentScript,
      pinned,
      selected: pickedIds.size,
    };
  }, [runs, currentScriptSessionKey, pickedIds]);

  const filteredPickList = useMemo(() => {
    const needle = pickQuery.trim().toLowerCase();
    if (!needle) return runs;
    return runs.filter((run) => {
      const preset = describePromptExportRunPreset(run).toLowerCase();
      return (
        run.scriptTitleSnapshot.toLowerCase().includes(needle) ||
        preset.includes(needle) ||
        run.outputText.toLowerCase().includes(needle)
      );
    });
  }, [runs, pickQuery]);

  const selectedRuns = useMemo(
    () => selectPromptExportRunsForBackup(runs, scope, currentScriptSessionKey, pickedIds),
    [runs, scope, currentScriptSessionKey, pickedIds]
  );

  const builtBackup = useMemo(
    () =>
      selectedRuns.length > 0
        ? buildPromptExportHistoryBackupExport(selectedRuns, {
            includeThoughtSummary,
            includeInputText,
          })
        : null,
    [selectedRuns, includeThoughtSummary, includeInputText]
  );

  const togglePickedId = (id: string) => {
    setPickedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownload = () => {
    if (!builtBackup) return;
    triggerTextFileDownload(builtBackup.filename, builtBackup.content, builtBackup.mimeType);
    onClose();
  };

  const scopeOptions: Array<{
    id: PromptExportHistoryBackupScope;
    label: string;
    count: number;
  }> = [
    {id: 'all', label: labels.scopeAll, count: scopeCounts.all},
    {
      id: 'current_script',
      label: labels.scopeCurrentScript,
      count: scopeCounts.current_script,
    },
    {id: 'pinned', label: labels.scopePinned, count: scopeCounts.pinned},
    {id: 'selected', label: labels.scopeSelected, count: scopeCounts.selected},
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={labels.dialogAria}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className={UI_TOKENS.modal.overlay}
    >
      <div className="bg-surface w-full max-w-xl max-h-[84dvh] rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
        {/* Header */}
        <div className={UI_TOKENS.modal.header}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-main bg-surface text-emerald-500"
            >
              <FolderArchive className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-serif text-[15px] font-bold tracking-tight text-text-main">
                {labels.title}
              </h3>
              <p className="text-[11px] text-text-muted truncate">{labels.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={labels.closeAria}
            className={UI_TOKENS.button.iconClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-4 space-y-4">
          <div className="space-y-2">
            <div className={UI_TOKENS.input.label}>{labels.scopeHeading}</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {scopeOptions.map((option) => {
                const active = scope === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setScope(option.id)}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-btn-primary-bg bg-btn-primary-bg/10 text-text-main font-semibold'
                        : 'border-border-main bg-surface-subtle/60 text-text-body hover:bg-surface-subtle'
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    <span className="font-mono text-[10px] text-text-faint tabular-nums shrink-0">
                      {option.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {scope === 'selected' && (
            <div className="rounded-xl border border-border-main bg-surface-subtle/40 p-2.5 space-y-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-faint" />
                  <input
                    type="text"
                    data-native-undo="true"
                    value={pickQuery}
                    onChange={(e) => setPickQuery(e.target.value)}
                    placeholder={labels.pickSearchPlaceholder}
                    className={`${UI_TOKENS.input.field} pl-8 py-1.5 text-xs`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setPickedIds(new Set(runs.map((r) => r.id)))}
                  className={UI_TOKENS.ai.pillButton}
                >
                  {labels.selectAllButton}
                </button>
                <button
                  type="button"
                  onClick={() => setPickedIds(new Set())}
                  className={UI_TOKENS.ai.pillButton}
                >
                  {labels.clearSelectionButton}
                </button>
              </div>

              <div className="max-h-48 overflow-y-auto auteur-pane-scroll divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface">
                {filteredPickList.map((run) => {
                  const checked = pickedIds.has(run.id);
                  const modelLabel = getGeminiModelOption(run.model ?? DEFAULT_GEMINI_MODEL)
                    .shortLabel;
                  const runReasoning = run.reasoningLevel ?? DEFAULT_REASONING_LEVEL;
                  const reasoningLabel =
                    REASONING_LEVEL_OPTIONS.find((r) => r.id === runReasoning)?.label ??
                    runReasoning;
                  return (
                    <button
                      key={run.id}
                      type="button"
                      onClick={() => togglePickedId(run.id)}
                      className="w-full px-2.5 py-2 flex items-center gap-2 text-left hover:bg-surface-subtle/70 transition-colors cursor-pointer"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-border-main bg-surface'
                        }`}
                      >
                        {checked && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {run.pinned && (
                            <Pin className="h-3 w-3 shrink-0 text-amber-500 fill-amber-500/20" />
                          )}
                          <span className="truncate text-xs font-semibold text-text-main">
                            {describePromptExportRunPreset(run)}
                          </span>
                          <span className="text-[10px] font-mono text-text-faint shrink-0">
                            {modelLabel} · {reasoningLabel}
                          </span>
                        </div>
                        <div className="text-[10px] text-text-muted truncate">
                          {run.scriptTitleSnapshot} · {formatRelativeUpdatedTime(run.createdAt)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className={UI_TOKENS.input.label}>{labels.optionsHeading}</div>
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 p-3 space-y-2">
              <label className="flex items-center gap-2 text-xs text-text-body cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeThoughtSummary}
                  onChange={(e) => setIncludeThoughtSummary(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border-main accent-emerald-500 cursor-pointer"
                />
                <span>{labels.includeThoughtsLabel}</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-text-body cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeInputText}
                  onChange={(e) => setIncludeInputText(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border-main accent-emerald-500 cursor-pointer"
                />
                <span>{labels.includeInputsLabel}</span>
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-3 py-2 text-[11px] font-mono text-text-muted">
            {builtBackup
              ? labels.summary(builtBackup.runCount, formatBackupByteSize(builtBackup.byteSize))
              : labels.emptySelectionHint}
          </div>
        </div>

        {/* Footer */}
        <div className={UI_TOKENS.modal.footer}>
          <button type="button" onClick={onClose} className={UI_TOKENS.button.secondary}>
            {labels.cancelButton}
          </button>
          <button
            type="button"
            disabled={!builtBackup}
            onClick={handleDownload}
            className={`${UI_TOKENS.button.primary} inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{labels.downloadButton}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
