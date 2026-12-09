import {useEffect, useMemo, useState} from 'react';
import {
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  Copy,
  Download,
  FolderArchive,
  HardDrive,
  History,
  Pin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_REASONING_LEVEL,
  REASONING_LEVEL_OPTIONS,
  getGeminiModelOption,
} from '../ui/aiSettings.ts';
import {copyTextToClipboard} from '../ui/clipboard.ts';
import {UI_LABELS} from '../ui/labels.ts';
import {
  buildPromptExportRunJsonExport,
  buildPromptExportRunMarkdownExport,
  buildPromptExportRunTxtExport,
  computePromptExportHistoryStorageStats,
  describePromptExportRunPreset,
  filterPromptExportHistory,
  formatBackupByteSize,
  resolvePromptExportHistoryPresetMatch,
  type PromptExportHistoryFilterTab,
  type PromptExportHistoryRecord,
} from '../ui/promptExportHistory.ts';
import type {
  AiRewriteConfig,
  PromptExportPrefs,
  UpsertSavedAiPresetResult,
} from '../ui/promptExportPrefs.ts';
import {triggerTextFileDownload} from '../ui/scriptFileIO.ts';
import {scriptLibraryDb} from '../ui/scriptLibraryDb.ts';
import {formatRelativeUpdatedTime} from '../ui/scriptLibraryView.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';
import {ConfirmDialog, type ConfirmDialogRequest} from './ConfirmDialog.tsx';
import {MarkdownContent} from './MarkdownContent.tsx';
import {PromptExportHistoryBackupModal} from './PromptExportHistoryBackupModal.tsx';

export interface PromptExportHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentScriptSessionKey: string;
  prefs: PromptExportPrefs;
  refreshNonce?: number;
  onSaveOrReplacePreset: (options: {
    name: string;
    config: AiRewriteConfig;
    replacePresetId?: string;
  }) => UpsertSavedAiPresetResult | null;
  onHistoryCountChange?: (count: number) => void;
}

export function PromptExportHistoryModal(props: PromptExportHistoryModalProps) {
  if (!props.isOpen) return null;
  return <PromptExportHistoryModalContent {...props} />;
}

function PromptExportHistoryModalContent({
  onClose,
  currentScriptSessionKey,
  prefs,
  refreshNonce = 0,
  onSaveOrReplacePreset,
  onHistoryCountChange,
}: Omit<PromptExportHistoryModalProps, 'isOpen'>) {
  const labels = UI_LABELS.exportModal.history;

  const [runs, setRuns] = useState<PromptExportHistoryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<PromptExportHistoryFilterTab>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmDialogRequest | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedRunId, setCopiedRunId] = useState<string | null>(null);
  const [isThoughtOpen, setIsThoughtOpen] = useState(false);
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [isSavingNewPreset, setIsSavingNewPreset] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [presetFeedback, setPresetFeedback] = useState<{
    runId: string;
    action: 'added' | 'replaced';
    name: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void scriptLibraryDb
      .listPromptExportHistory()
      .then((list) => {
        if (cancelled) return;
        setRuns(list);
        setSelectedId((prev) => prev ?? list[0]?.id ?? null);
        onHistoryCountChange?.(list.length);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onHistoryCountChange, refreshNonce]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !isBackupOpen &&
        !confirmRequest
      ) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, {capture: true});
    return () => document.removeEventListener('keydown', handleKeyDown, {capture: true});
  }, [onClose, isBackupOpen, confirmRequest]);

  useEffect(() => {
    if (!copiedRunId) return;
    const timer = window.setTimeout(() => setCopiedRunId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedRunId]);

  useEffect(() => {
    if (!presetFeedback) return;
    const timer = window.setTimeout(() => setPresetFeedback(null), 2600);
    return () => window.clearTimeout(timer);
  }, [presetFeedback]);

  const storageStats = useMemo(() => computePromptExportHistoryStorageStats(runs), [runs]);

  const filteredRuns = useMemo(
    () =>
      filterPromptExportHistory(runs, {
        tab: activeFilter,
        currentScriptSessionKey,
        searchQuery,
      }),
    [runs, activeFilter, currentScriptSessionKey, searchQuery]
  );

  const effectiveSelectedId = useMemo(() => {
    if (selectedId && filteredRuns.some((r) => r.id === selectedId)) {
      return selectedId;
    }
    return filteredRuns[0]?.id ?? null;
  }, [selectedId, filteredRuns]);

  const selectedRun = useMemo(
    () => runs.find((r) => r.id === effectiveSelectedId) ?? null,
    [runs, effectiveSelectedId]
  );

  const selectedPresetMatch = useMemo(
    () =>
      selectedRun ? resolvePromptExportHistoryPresetMatch(prefs, selectedRun) : null,
    [prefs, selectedRun]
  );

  useEffect(() => {
    setIsSavingNewPreset(false);
    setPresetNameDraft('');
  }, [effectiveSelectedId]);

  const handleTogglePin = async (run: PromptExportHistoryRecord) => {
    const updated = await scriptLibraryDb.updatePromptExportHistoryMeta(run.id, {
      pinned: !(run.pinned === true),
    });
    if (!updated) return;
    setRuns((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleRequestDeleteRun = (run: PromptExportHistoryRecord) => {
    setConfirmRequest({
      title: labels.confirmDeleteTitle,
      description: labels.confirmDeleteDesc(run.scriptTitleSnapshot),
      confirmLabel: labels.confirmDeleteConfirm,
      tone: 'danger',
      onConfirm: async () => {
        await scriptLibraryDb.deletePromptExportHistoryRun(run.id);
        setRuns((prev) => {
          const next = prev.filter((item) => item.id !== run.id);
          onHistoryCountChange?.(next.length);
          return next;
        });
      },
    });
  };

  const handleRequestClearUnpinned = () => {
    if (storageStats.unpinnedCount === 0) return;
    setConfirmRequest({
      title: labels.confirmClearUnpinnedTitle(storageStats.unpinnedCount),
      description: labels.confirmClearUnpinnedDesc(
        storageStats.unpinnedCount,
        storageStats.pinnedCount
      ),
      confirmLabel: labels.confirmClearUnpinnedConfirm,
      tone: 'danger',
      onConfirm: async () => {
        const deleted = await scriptLibraryDb.clearUnpinnedPromptExportHistory();
        const refreshed = await scriptLibraryDb.listPromptExportHistory();
        setRuns(refreshed);
        onHistoryCountChange?.(refreshed.length);
        setStatusNotice(labels.clearedUnpinnedStatus(deleted));
      },
    });
  };

  const handleReplacePreset = (run: PromptExportHistoryRecord, targetId: string, targetName: string) => {
    const result = onSaveOrReplacePreset({
      name: targetName,
      config: run.config,
      replacePresetId: targetId,
    });
    if (result) {
      setPresetFeedback({
        runId: run.id,
        action: result.action,
        name: result.preset.name,
      });
    }
  };

  const handleConfirmSaveNewPreset = (run: PromptExportHistoryRecord) => {
    const cleanName = presetNameDraft.trim();
    if (!cleanName) return;
    const result = onSaveOrReplacePreset({
      name: cleanName,
      config: run.config,
    });
    if (result) {
      setPresetFeedback({
        runId: run.id,
        action: result.action,
        name: result.preset.name,
      });
      setIsSavingNewPreset(false);
      setPresetNameDraft('');
    }
  };

  const filterTabs: Array<{id: PromptExportHistoryFilterTab; label: string}> = [
    {id: 'all', label: labels.filterAll},
    {id: 'current_script', label: labels.filterCurrentScript},
    {id: 'pinned', label: labels.filterPinned},
  ];

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={labels.dialogTitle}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
        className={UI_TOKENS.modal.overlay}
      >
        <div className="bg-surface w-full max-w-5xl h-[min(86dvh,760px)] rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
          {/* Header */}
          <div className={UI_TOKENS.modal.header}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/12 text-violet-500"
              >
                <History className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-serif text-[15px] font-bold tracking-tight text-text-main truncate">
                  {labels.dialogTitle}
                </h3>
                <p className="text-[11px] text-text-muted truncate">{labels.dialogSubtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={storageStats.unpinnedCount === 0 || isLoading}
                onClick={handleRequestClearUnpinned}
                title={labels.clearUnpinnedTitle}
                className={`${UI_TOKENS.button.actionPill} disabled:opacity-45 disabled:cursor-not-allowed`}
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                <span className="hidden sm:inline">{labels.clearUnpinnedButton}</span>
              </button>
              <button
                type="button"
                disabled={runs.length === 0 || isLoading}
                onClick={() => setIsBackupOpen(true)}
                title={labels.backupButtonTitle}
                className={`${UI_TOKENS.button.actionPill} disabled:opacity-45 disabled:cursor-not-allowed`}
              >
                <FolderArchive className="h-3.5 w-3.5 text-emerald-500" />
                <span className="hidden sm:inline">{labels.backupButton}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={labels.closeAria}
                className={UI_TOKENS.button.iconClose}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Storage Strip */}
          <div className="px-4 py-1.5 border-b border-border-subtle bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted shrink-0">
            <div className="flex items-center gap-1.5">
              <HardDrive className="h-3 w-3 text-text-faint shrink-0" />
              <span className="font-medium text-text-body tabular-nums">
                {labels.storageSummary(
                  storageStats.runCount,
                  storageStats.pinnedCount,
                  formatBackupByteSize(storageStats.totalBytes)
                )}
              </span>
            </div>
            {statusNotice && (
              <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <span>{statusNotice}</span>
                <button
                  type="button"
                  onClick={() => setStatusNotice(null)}
                  className="text-text-faint hover:text-text-main cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {/* Split Body */}
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[310px_1fr] overflow-hidden">
            {/* Left List */}
            <div className="border-b md:border-b-0 md:border-r border-border-subtle bg-surface-subtle/35 flex flex-col min-h-0">
              <div className="p-3 space-y-2 border-b border-border-subtle shrink-0">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-faint" />
                  <input
                    type="text"
                    data-native-undo="true"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={labels.searchPlaceholder}
                    className={`${UI_TOKENS.input.field} pl-8 py-1.5 text-xs`}
                  />
                </div>
                <div className="grid grid-cols-3 rounded-xl border border-border-main bg-surface p-0.5 gap-0.5">
                  {filterTabs.map((tab) => {
                    const active = activeFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveFilter(tab.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer truncate ${
                          active
                            ? 'bg-btn-primary-bg text-btn-primary-text font-semibold'
                            : 'text-text-muted hover:text-text-main'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-2 space-y-1.5">
                {isLoading ? null : runs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-text-muted">{labels.emptyAll}</div>
                ) : filteredRuns.length === 0 ? (
                  <div className="p-4 text-center text-xs text-text-muted">
                    {labels.emptyFiltered}
                  </div>
                ) : (
                  filteredRuns.map((run) => {
                    const isSelected = run.id === effectiveSelectedId;
                    const isCurrentScript = run.scriptSessionKey === currentScriptSessionKey;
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
                        onClick={() => setSelectedId(run.id)}
                        className={`w-full text-left rounded-xl border p-2.5 transition-colors cursor-pointer space-y-1 ${
                          isSelected
                            ? 'border-violet-500/45 bg-violet-500/10'
                            : 'border-border-subtle bg-surface hover:bg-surface-subtle/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {run.pinned && (
                              <Pin className="h-3 w-3 shrink-0 text-amber-500 fill-amber-500/20" />
                            )}
                            <span className="truncate text-xs font-semibold text-text-main">
                              {describePromptExportRunPreset(run)}
                            </span>
                            {run.presetWasModified && (
                              <span className="rounded bg-violet-500/12 border border-violet-500/30 px-1 text-[9.5px] font-medium text-violet-600 dark:text-violet-400 shrink-0">
                                {labels.editedBadge}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-text-faint shrink-0">
                            {formatRelativeUpdatedTime(run.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10px] text-text-muted">
                          <span className="truncate">
                            {isCurrentScript ? labels.thisScriptBadge : run.scriptTitleSnapshot}
                          </span>
                          <span className="font-mono text-text-faint shrink-0">
                            {modelLabel} · {reasoningLabel}
                          </span>
                        </div>

                        <p className="text-[11px] text-text-body line-clamp-2 leading-snug">
                          {run.outputText}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Evaluation Pane */}
            <div className="flex flex-col min-h-0 overflow-hidden bg-surface">
              {!selectedRun ? (
                <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-text-muted">
                  {runs.length === 0 ? labels.emptyAll : labels.noSelectionHint}
                </div>
              ) : (
                <>
                  {/* Run Header & Actions */}
                  <div className="px-4 py-3 border-b border-border-subtle bg-surface-subtle/40 space-y-2.5 shrink-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-text-main">
                            {describePromptExportRunPreset(selectedRun)}
                          </span>
                          {selectedRun.presetWasModified && (
                            <span className="rounded-md bg-violet-500/12 border border-violet-500/30 px-1.5 py-0.5 text-[10px] font-medium text-violet-600 dark:text-violet-400">
                              {labels.editedBadge}
                            </span>
                          )}
                          <span className="rounded-md border border-border-main bg-surface px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                            {selectedRun.config.sourceMode === 'rule_based'
                              ? labels.sourceRuleBased
                              : labels.sourceFullScript}
                          </span>
                        </div>
                        <div className="text-[11px] text-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{selectedRun.scriptTitleSnapshot}</span>
                          <span aria-hidden="true">·</span>
                          <span>{new Date(selectedRun.createdAt).toLocaleString()}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            {getGeminiModelOption(selectedRun.model ?? DEFAULT_GEMINI_MODEL)
                              .shortLabel}{' '}
                            ·{' '}
                            {REASONING_LEVEL_OPTIONS.find(
                              (r) => r.id === (selectedRun.reasoningLevel ?? DEFAULT_REASONING_LEVEL)
                            )?.label ??
                              selectedRun.reasoningLevel ??
                              DEFAULT_REASONING_LEVEL}{' '}
                            · {(selectedRun.durationMs / 1000).toFixed(1)}s
                            {selectedRun.costText ? ` · ${selectedRun.costText}` : ''}
                          </span>
                        </div>
                      </div>

                      {/* Pin, Download, Delete */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(selectedRun)}
                          className={`${UI_TOKENS.button.actionPill} ${
                            selectedRun.pinned
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : ''
                          }`}
                        >
                          <Pin
                            className={`h-3 w-3 ${
                              selectedRun.pinned ? 'fill-amber-500 text-amber-500' : ''
                            }`}
                          />
                          <span>
                            {selectedRun.pinned ? labels.unpinButton : labels.pinButton}
                          </span>
                        </button>

                        <div className="inline-flex items-center rounded-lg border border-border-main bg-surface overflow-hidden">
                          <button
                            type="button"
                            title={labels.downloadTxtTitle}
                            onClick={() => {
                              const file = buildPromptExportRunTxtExport(selectedRun);
                              triggerTextFileDownload(file.filename, file.content, file.mimeType);
                            }}
                            className="px-2 py-1 text-[11px] font-mono text-text-body hover:bg-surface-subtle hover:text-text-main inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="h-3 w-3 text-text-faint" />
                            <span>{labels.downloadTxtButton}</span>
                          </button>
                          <span className="h-4 w-px bg-border-subtle" aria-hidden="true" />
                          <button
                            type="button"
                            title={labels.downloadMdTitle}
                            onClick={() => {
                              const file = buildPromptExportRunMarkdownExport(selectedRun);
                              triggerTextFileDownload(file.filename, file.content, file.mimeType);
                            }}
                            className="px-2 py-1 text-[11px] font-mono text-text-body hover:bg-surface-subtle hover:text-text-main cursor-pointer"
                          >
                            {labels.downloadMdButton}
                          </button>
                          <span className="h-4 w-px bg-border-subtle" aria-hidden="true" />
                          <button
                            type="button"
                            title={labels.downloadJsonTitle}
                            onClick={() => {
                              const file = buildPromptExportRunJsonExport(selectedRun);
                              triggerTextFileDownload(file.filename, file.content, file.mimeType);
                            }}
                            className="px-2 py-1 text-[11px] font-mono text-text-body hover:bg-surface-subtle hover:text-text-main cursor-pointer"
                          >
                            {labels.downloadJsonButton}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRequestDeleteRun(selectedRun)}
                          aria-label={labels.deleteButton}
                          title={labels.deleteButton}
                          className={`${UI_TOKENS.button.actionPill} hover:border-rose-500/40 hover:text-rose-500`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {/* Add / Replace Preset Bar */}
                    {selectedPresetMatch && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {isSavingNewPreset ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              data-native-undo="true"
                              value={presetNameDraft}
                              onChange={(e) => setPresetNameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleConfirmSaveNewPreset(selectedRun);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setIsSavingNewPreset(false);
                                }
                              }}
                              placeholder={labels.presetNamePlaceholder}
                              className={`${UI_TOKENS.input.field} w-52 py-1 text-xs`}
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={!presetNameDraft.trim()}
                              onClick={() => handleConfirmSaveNewPreset(selectedRun)}
                              className={`${UI_TOKENS.button.primary} py-1 px-2.5 text-[11px] disabled:opacity-45`}
                            >
                              {labels.presetSaveConfirm}
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsSavingNewPreset(false)}
                              className={`${UI_TOKENS.button.secondary} py-1 px-2 text-[11px]`}
                            >
                              {labels.presetSaveCancel}
                            </button>
                          </div>
                        ) : (
                          <>
                            {selectedPresetMatch.recommendedReplaceTarget ? (
                              <>
                                {selectedPresetMatch.exactConfigMatch?.id !==
                                  selectedPresetMatch.recommendedReplaceTarget.id && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleReplacePreset(
                                        selectedRun,
                                        selectedPresetMatch.recommendedReplaceTarget!.id,
                                        selectedPresetMatch.recommendedReplaceTarget!.name
                                      )
                                    }
                                    className={`${UI_TOKENS.button.actionPill} border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300`}
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    <span>
                                      {labels.replacePresetButton(
                                        selectedPresetMatch.recommendedReplaceTarget.name
                                      )}
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPresetNameDraft(selectedPresetMatch.suggestedName);
                                    setIsSavingNewPreset(true);
                                  }}
                                  className={UI_TOKENS.button.actionPill}
                                >
                                  <BookmarkPlus className="h-3 w-3 text-violet-500" />
                                  <span>{labels.saveAsNewPresetButton}</span>
                                </button>
                                {selectedPresetMatch.exactConfigMatch?.id ===
                                  selectedPresetMatch.recommendedReplaceTarget.id && (
                                  <span className="text-[11px] text-text-muted">
                                    {labels.presetMatchesExistingHint(
                                      selectedPresetMatch.exactConfigMatch.name
                                    )}
                                  </span>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setPresetNameDraft(selectedPresetMatch.suggestedName);
                                  setIsSavingNewPreset(true);
                                }}
                                className={`${UI_TOKENS.button.actionPill} border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300`}
                              >
                                <BookmarkPlus className="h-3 w-3" />
                                <span>{labels.savePresetButton}</span>
                              </button>
                            )}
                          </>
                        )}

                        {presetFeedback?.runId === selectedRun.id && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            <Check className="h-3 w-3" />
                            <span>
                              {presetFeedback.action === 'replaced'
                                ? labels.presetReplacedBadge(presetFeedback.name)
                                : labels.presetAddedBadge(presetFeedback.name)}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Read-only Evaluation Body */}
                  <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-4 space-y-3">
                    {/* Generated Output */}
                    <div className="rounded-2xl border border-border-main bg-app overflow-hidden">
                      <div className="px-3 py-2 border-b border-border-subtle bg-surface-subtle/50 flex items-center justify-between gap-2">
                        <span className={UI_TOKENS.input.labelMini}>
                          {labels.outputHeading}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(selectedRun.outputText);
                            if (ok) setCopiedRunId(selectedRun.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-text-body hover:text-text-main cursor-pointer"
                        >
                          {copiedRunId === selectedRun.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              <span>{labels.copiedOutputButton}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{labels.copyOutputButton}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-3.5 whitespace-pre-wrap break-words text-sm leading-relaxed font-sans text-text-main">
                        {selectedRun.outputText}
                      </pre>
                    </div>

                    {/* Reasoning / Thought Process */}
                    {selectedRun.thoughtSummary.trim().length > 0 && (
                      <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 overflow-hidden">
                        <button
                          type="button"
                          aria-expanded={isThoughtOpen}
                          onClick={() => setIsThoughtOpen((prev) => !prev)}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-surface-subtle/70 transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-body">
                            <Brain className="h-3.5 w-3.5 text-violet-500 shrink-0" />
                            <span>{labels.thoughtHeading}</span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 text-text-faint transition-transform duration-150 ${
                              isThoughtOpen ? '' : '-rotate-90'
                            }`}
                          />
                        </button>
                        {isThoughtOpen && (
                          <div className="px-3 py-2.5 border-t border-border-subtle text-xs text-text-muted max-h-64 overflow-y-auto auteur-pane-scroll">
                            <MarkdownContent content={selectedRun.thoughtSummary} compact />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Prompt Setup & Input Snapshot */}
                    <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={isSetupOpen}
                        onClick={() => setIsSetupOpen((prev) => !prev)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-surface-subtle/70 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-body">
                          <SlidersHorizontal className="h-3.5 w-3.5 text-text-muted shrink-0" />
                          <span>{labels.configHeading}</span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-text-faint transition-transform duration-150 ${
                            isSetupOpen ? '' : '-rotate-90'
                          }`}
                        />
                      </button>
                      {isSetupOpen && (
                        <div className="p-3 border-t border-border-subtle space-y-3 text-xs">
                          <div className="space-y-1">
                            <div className={UI_TOKENS.input.labelMini}>
                              {labels.configRewriteLabel}
                            </div>
                            <pre className="whitespace-pre-wrap break-words rounded-xl border border-border-subtle bg-surface p-2.5 text-xs font-sans text-text-body">
                              {selectedRun.config.rewriteInstructions}
                            </pre>
                          </div>
                          {selectedRun.config.systemContext.trim().length > 0 && (
                            <div className="space-y-1">
                              <div className={UI_TOKENS.input.labelMini}>
                                {labels.configSystemLabel}
                              </div>
                              <pre className="whitespace-pre-wrap break-words rounded-xl border border-border-subtle bg-surface p-2.5 text-[11px] font-mono text-text-muted max-h-44 overflow-y-auto auteur-pane-scroll">
                                {selectedRun.config.systemContext}
                              </pre>
                            </div>
                          )}
                          {selectedRun.inputText.trim().length > 0 && (
                            <div className="space-y-1">
                              <div className={UI_TOKENS.input.labelMini}>
                                {labels.configInputLabel}
                              </div>
                              <pre className="whitespace-pre-wrap break-words rounded-xl border border-border-subtle bg-surface p-2.5 text-[11px] font-mono text-text-muted max-h-44 overflow-y-auto auteur-pane-scroll">
                                {selectedRun.inputText}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <PromptExportHistoryBackupModal
        isOpen={isBackupOpen}
        onClose={() => setIsBackupOpen(false)}
        runs={runs}
        currentScriptSessionKey={currentScriptSessionKey}
        initialSelectedIds={effectiveSelectedId ? new Set([effectiveSelectedId]) : undefined}
      />

      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
    </>
  );
}
