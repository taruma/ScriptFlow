import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  FileUp,
  FolderArchive,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  REASONING_LEVEL_OPTIONS,
} from '../ui/aiSettings.ts';
import {UI_LABELS} from '../ui/labels.ts';
import {
  analyzePromptExportPackImport,
  applyPromptExportPackImport,
  createDefaultPromptExportPackSelection,
  inspectRecipeDetails,
  parsePromptExportPack,
  summarizePromptExportPackImportImpact,
  type AuteurPromptExportPack,
  type PromptExportPackConflictStrategy,
  type PromptExportPackImportMode,
  type PromptExportPackItemStatus,
  type PromptExportPackSelection,
} from '../ui/promptExportPack.ts';
import {
  GEMINI_4_EXPORT_MODEL_OPTIONS,
  type PromptExportPrefs,
} from '../ui/promptExportPrefs.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';

export interface PromptExportImportModalProps {
  isOpen: boolean;
  currentPrefs: PromptExportPrefs;
  onExportCurrentBackup: () => boolean;
  onApplyImport: (nextPrefs: PromptExportPrefs) => void;
  onClose: () => void;
}

export function PromptExportImportModal(props: PromptExportImportModalProps) {
  if (!props.isOpen) return null;
  return <PromptExportImportModalContent {...props} />;
}

function toggleSelectionId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

function formatDateBadge(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusBadge({status}: {status: PromptExportPackItemStatus}) {
  const labels = UI_LABELS.exportModal.packImport;
  if (status === 'new') {
    return (
      <span className="rounded-md bg-emerald-500/12 border border-emerald-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
        {labels.statusNew}
      </span>
    );
  }
  if (status === 'conflict') {
    return (
      <span className="rounded-md bg-amber-500/12 border border-amber-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
        {labels.statusConflict}
      </span>
    );
  }
  return (
    <span className="rounded-md bg-surface-subtle border border-border-subtle px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
      {labels.statusDuplicate}
    </span>
  );
}

function PromptExportImportModalContent({
  currentPrefs,
  onExportCurrentBackup,
  onApplyImport,
  onClose,
}: Omit<PromptExportImportModalProps, 'isOpen'>) {
  const labels = UI_LABELS.exportModal.packImport;
  const exportLabels = UI_LABELS.exportModal;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pack, setPack] = useState<AuteurPromptExportPack | null>(null);
  const [sourceFilename, setSourceFilename] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  const [mode, setMode] = useState<PromptExportPackImportMode>('merge');
  const [conflictStrategy, setConflictStrategy] =
    useState<PromptExportPackConflictStrategy>('rename');
  const [selection, setSelection] = useState<PromptExportPackSelection>({
    recipeIds: [],
    aiPresetIds: [],
  });
  const [expandedDetailKeys, setExpandedDetailKeys] = useState<Set<string>>(() => new Set());
  const [backupDone, setBackupDone] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const analysis = useMemo(
    () => (pack ? analyzePromptExportPackImport(pack, currentPrefs) : null),
    [pack, currentPrefs]
  );

  const loadRawPackText = (rawText: string, filename: string) => {
    const result = parsePromptExportPack(rawText);
    if (!result.ok) {
      setParseError(result.error);
      setPack(null);
      setWarnings([]);
      return;
    }

    const nextAnalysis = analyzePromptExportPackImport(result.pack, currentPrefs);
    setParseError(null);
    setPack(result.pack);
    setSourceFilename(filename);
    setWarnings(result.warnings);
    setSelection(createDefaultPromptExportPackSelection(nextAnalysis));
    setExpandedDetailKeys(new Set());
    setShowPasteBox(false);
  };

  const handleFileSelected = async (file: File) => {
    try {
      const text = await file.text();
      loadRawPackText(text, file.name);
    } catch {
      setParseError(labels.readFileError);
    }
  };

  const toggleDetail = (key: string) => {
    setExpandedDetailKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const impact = useMemo(() => {
    if (!analysis) return null;
    return summarizePromptExportPackImportImpact(
      analysis,
      selection,
      currentPrefs,
      mode,
      conflictStrategy
    );
  }, [analysis, selection, currentPrefs, mode, conflictStrategy]);

  const selectedCount = selection.recipeIds.length + selection.aiPresetIds.length;
  const totalSavedCurrently =
    currentPrefs.savedRecipes.length + currentPrefs.savedAiPresets.length;
  const hasSelectedConflicts = Boolean(
    analysis &&
      (analysis.recipes.some(
        (item) => item.status === 'conflict' && selection.recipeIds.includes(item.recipe.id)
      ) ||
        analysis.aiPresets.some(
          (item) => item.status === 'conflict' && selection.aiPresetIds.includes(item.preset.id)
        ))
  );

  const handleSelectAll = () => {
    if (!analysis) return;
    setSelection({
      recipeIds: analysis.recipes.map((r) => r.recipe.id),
      aiPresetIds: analysis.aiPresets.map((p) => p.preset.id),
    });
  };

  const handleSelectNewOnly = () => {
    if (!analysis) return;
    setSelection({
      recipeIds: analysis.recipes.filter((r) => r.status === 'new').map((r) => r.recipe.id),
      aiPresetIds: analysis.aiPresets.filter((p) => p.status === 'new').map((p) => p.preset.id),
    });
  };

  const handleConfirmImport = () => {
    if (!analysis || selectedCount === 0) return;
    const nextPrefs = applyPromptExportPackImport(currentPrefs, analysis, selection, {
      mode,
      conflictStrategy,
    });
    onApplyImport(nextPrefs);
    onClose();
  };

  return (
    <div
      className={UI_TOKENS.modal.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={labels.dialogTitle}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDragActive(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleFileSelected(file);
      }}
    >
      <div className="bg-surface w-full max-w-3xl h-[min(86vh,720px)] rounded-[2rem] shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col relative">
        {isDragActive && (
          <div className="absolute inset-0 z-30 bg-surface/92 backdrop-blur-xs border-2 border-dashed border-emerald-500 rounded-[2rem] flex flex-col items-center justify-center gap-2 pointer-events-none">
            <FileUp className="h-8 w-8 text-emerald-500" />
            <p className="text-sm font-semibold text-text-main">{labels.dropzoneTitle}</p>
          </div>
        )}

        {/* Header */}
        <div className={UI_TOKENS.modal.header}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-violet-500/12 border border-violet-500/25 flex items-center justify-center text-violet-500 shrink-0">
              <FileUp className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-text-main truncate">{labels.dialogTitle}</h3>
              <p className="text-xs text-text-muted truncate">{labels.dialogSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {totalSavedCurrently > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (onExportCurrentBackup()) setBackupDone(true);
                }}
                className={`${UI_TOKENS.button.secondary} text-[11px] py-1 px-2.5 inline-flex items-center gap-1.5`}
              >
                {backupDone ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    <span>{labels.backupDoneButton}</span>
                  </>
                ) : (
                  <>
                    <FolderArchive className="h-3 w-3 text-emerald-500" />
                    <span>{labels.backupFirstButton}</span>
                  </>
                )}
              </button>
            )}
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

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFileSelected(file);
            e.target.value = '';
          }}
        />

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll p-4 space-y-4">
          {!pack || !analysis ? (
            <div className="space-y-3">
              <div className="rounded-2xl border-2 border-dashed border-border-main bg-surface-subtle/40 p-6 text-center space-y-3">
                <div className="h-10 w-10 rounded-2xl bg-violet-500/12 border border-violet-500/25 flex items-center justify-center text-violet-500 mx-auto">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="text-xs font-medium text-text-body max-w-md mx-auto">
                  {labels.dropzoneTitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`${UI_TOKENS.button.primary} inline-flex items-center gap-1.5`}
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    <span>{labels.dropzoneButton}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPasteBox((prev) => !prev)}
                    className={UI_TOKENS.button.secondary}
                  >
                    {showPasteBox ? labels.pasteToggleHide : labels.pasteToggleShow}
                  </button>
                </div>
              </div>

              {parseError && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}

              {showPasteBox && (
                <div className="rounded-2xl border border-border-main bg-surface-subtle/40 p-3 space-y-2">
                  <textarea
                    rows={6}
                    data-native-undo="true"
                    value={pasteDraft}
                    onChange={(e) => setPasteDraft(e.target.value)}
                    placeholder={labels.pastePlaceholder}
                    className={`${UI_TOKENS.input.field} font-mono text-[11px] resize-y`}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!pasteDraft.trim()}
                      onClick={() => loadRawPackText(pasteDraft, 'pasted-pack.json')}
                      className={`${UI_TOKENS.button.primary} py-1.5 text-xs disabled:opacity-45`}
                    >
                      {labels.pasteParseButton}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Pack Summary Bar */}
              <div className="rounded-2xl border border-border-main bg-surface-subtle/50 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-semibold text-text-main truncate">
                      {sourceFilename}
                    </span>
                    <span className="text-[11px] text-text-muted">
                      · {labels.metaExportedAt(formatDateBadge(pack.exportedAt))}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    {labels.metaCounts(pack.recipes.length, pack.aiPresets.length)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`${UI_TOKENS.button.secondary} text-[11px] py-1 px-2.5`}
                  >
                    {labels.loadAnotherButton}
                  </button>
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 space-y-1 text-[11px] text-amber-700 dark:text-amber-300">
                  <span className="font-semibold block">{labels.warningsTitle}</span>
                  {warnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              )}

              {/* Import Mode + Selection Controls */}
              <div className="rounded-2xl border border-border-subtle bg-surface-subtle/30 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={UI_TOKENS.input.labelMini}>{labels.modeHeading}</span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="font-medium text-text-body hover:text-text-main cursor-pointer"
                    >
                      {labels.selectAllButton}
                    </button>
                    <span className="text-border-main">·</span>
                    <button
                      type="button"
                      onClick={handleSelectNewOnly}
                      className="font-medium text-text-body hover:text-text-main cursor-pointer"
                    >
                      {labels.selectNewButton}
                    </button>
                    <span className="text-border-main">·</span>
                    <button
                      type="button"
                      onClick={() => setSelection({recipeIds: [], aiPresetIds: []})}
                      className="font-medium text-text-muted hover:text-text-main cursor-pointer"
                    >
                      {labels.clearSelectionButton}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      ['merge', labels.modeMergeLabel, labels.modeMergeDesc],
                      ['replace', labels.modeReplaceLabel, labels.modeReplaceDesc],
                    ] as const
                  ).map(([val, title, desc]) => {
                    const active = mode === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setMode(val)}
                        className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                          active
                            ? val === 'replace'
                              ? 'bg-red-500/8 border-red-500/45'
                              : 'bg-surface border-violet-500/45 shadow-2xs'
                            : 'bg-surface/60 border-border-subtle hover:bg-surface'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-text-main">{title}</span>
                          {active && (
                            <span
                              className={`h-2 w-2 rounded-full ${
                                val === 'replace' ? 'bg-red-500' : 'bg-violet-500'
                              }`}
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-text-muted mt-0.5 leading-snug">{desc}</p>
                      </button>
                    );
                  })}
                </div>

                {mode === 'merge' && hasSelectedConflicts && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border-subtle text-[11px]">
                    <span className="text-text-muted font-medium">
                      {labels.conflictStrategyLabel}
                    </span>
                    <div className="inline-flex rounded-lg border border-border-main bg-surface p-0.5 gap-0.5">
                      {(
                        [
                          ['rename', labels.conflictRename],
                          ['overwrite', labels.conflictOverwrite],
                        ] as const
                      ).map(([strat, stratLabel]) => (
                        <button
                          key={strat}
                          type="button"
                          onClick={() => setConflictStrategy(strat)}
                          className={`px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors ${
                            conflictStrategy === strat
                              ? 'bg-amber-500/15 text-text-main font-semibold border border-amber-500/35'
                              : 'text-text-muted hover:text-text-main border border-transparent'
                          }`}
                        >
                          {stratLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Rule-Based Recipes Checklist + Full Contents Inspection */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-500" />
                  <h4 className="text-xs font-semibold text-text-main">
                    {labels.recipesSectionHeading} ({pack.recipes.length})
                  </h4>
                </div>
                {analysis.recipes.length === 0 ? (
                  <p className="text-xs text-text-muted pl-1">{labels.noRecipesInPack}</p>
                ) : (
                  <div className="space-y-2">
                    {analysis.recipes.map((item) => {
                      const isChecked = selection.recipeIds.includes(item.recipe.id);
                      const detailKey = `recipe:${item.recipe.id}`;
                      const isExpanded = expandedDetailKeys.has(detailKey);
                      const details = inspectRecipeDetails(item.recipe.options);

                      return (
                        <div
                          key={item.recipe.id}
                          className={`rounded-xl border transition-colors ${
                            isChecked
                              ? 'bg-surface border-border-main'
                              : 'bg-surface/40 border-border-subtle opacity-75'
                          }`}
                        >
                          <div className="p-2.5 flex items-start justify-between gap-2">
                            <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() =>
                                  setSelection((prev) => ({
                                    ...prev,
                                    recipeIds: toggleSelectionId(prev.recipeIds, item.recipe.id),
                                  }))
                                }
                                className="mt-0.5 h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-semibold text-text-main truncate">
                                    {item.recipe.name}
                                  </span>
                                  <StatusBadge status={item.status} />
                                </div>
                                <p className="text-[11px] text-text-muted truncate">
                                  {item.duplicateReason ?? details.executionSummary}
                                </p>
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() => toggleDetail(detailKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border-subtle bg-surface-subtle/60 hover:bg-surface-subtle text-[11px] font-medium text-text-body shrink-0 cursor-pointer"
                            >
                              <span>
                                {isExpanded ? labels.inspectDetailsHide : labels.inspectDetailsShow}
                              </span>
                              <ChevronDown
                                className={`h-3 w-3 transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="px-3 pb-3 pt-2 border-t border-border-subtle space-y-1.5 text-[11px] bg-surface-subtle/30 rounded-b-xl">
                              <div>
                                <span className="font-semibold text-text-body">
                                  {labels.detailHeaderStyle}:{' '}
                                </span>
                                <span className="text-text-muted">{details.headerStyle}</span>
                              </div>
                              <div>
                                <span className="font-semibold text-text-body">
                                  {labels.detailExecution}:{' '}
                                </span>
                                <span className="text-text-muted">{details.executionSummary}</span>
                              </div>
                              <div>
                                <span className="font-semibold text-text-body">
                                  {labels.detailSubStates}:{' '}
                                </span>
                                <span className="text-text-muted">{details.subStateSummary}</span>
                              </div>
                              {details.blockRulesSummary.length > 0 && (
                                <div>
                                  <span className="font-semibold text-text-body">
                                    {labels.detailBlocks}:{' '}
                                  </span>
                                  <span className="font-mono text-[10px] text-text-muted">
                                    {details.blockRulesSummary.join(' · ')}
                                  </span>
                                </div>
                              )}
                              {details.inlineTagRulesSummary.length > 0 && (
                                <div>
                                  <span className="font-semibold text-text-body">
                                    {labels.detailInlineTags}:{' '}
                                  </span>
                                  <span className="font-mono text-[10px] text-text-muted">
                                    {details.inlineTagRulesSummary.join(' · ')}
                                  </span>
                                </div>
                              )}
                              <div>
                                <span className="font-semibold text-text-body">
                                  {labels.detailFlags}:{' '}
                                </span>
                                <span className="text-text-muted">
                                  {details.flagsSummary.join(' · ')}
                                </span>
                              </div>
                              {(details.prefixText.trim() || details.suffixText.trim()) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                  <div className="rounded-lg bg-surface p-2 border border-border-subtle">
                                    <span className="block text-[10px] font-semibold text-text-muted">
                                      {labels.detailPrefix}
                                    </span>
                                    <p className="text-[10px] font-mono text-text-body whitespace-pre-wrap break-words mt-0.5">
                                      {details.prefixText.trim() || labels.emptyValue}
                                    </p>
                                  </div>
                                  <div className="rounded-lg bg-surface p-2 border border-border-subtle">
                                    <span className="block text-[10px] font-semibold text-text-muted">
                                      {labels.detailSuffix}
                                    </span>
                                    <p className="text-[10px] font-mono text-text-body whitespace-pre-wrap break-words mt-0.5">
                                      {details.suffixText.trim() || labels.emptyValue}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Saved AI Presets Checklist + Full Contents Inspection */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                  <h4 className="text-xs font-semibold text-text-main">
                    {labels.aiPresetsSectionHeading} ({pack.aiPresets.length})
                  </h4>
                </div>
                {analysis.aiPresets.length === 0 ? (
                  <p className="text-xs text-text-muted pl-1">{labels.noAiPresetsInPack}</p>
                ) : (
                  <div className="space-y-2">
                    {analysis.aiPresets.map((item) => {
                      const isChecked = selection.aiPresetIds.includes(item.preset.id);
                      const detailKey = `ai:${item.preset.id}`;
                      const isExpanded = expandedDetailKeys.has(detailKey);
                      const modelLabel =
                        GEMINI_4_EXPORT_MODEL_OPTIONS.find((m) => m.id === item.preset.config.model)
                          ?.shortLabel ?? item.preset.config.model;
                      const thinkingLabel =
                        REASONING_LEVEL_OPTIONS.find(
                          (r) => r.id === item.preset.config.reasoningLevel
                        )?.label ?? item.preset.config.reasoningLevel;
                      const sourceLabel = exportLabels.aiSourceOptions[item.preset.config.sourceMode];

                      return (
                        <div
                          key={item.preset.id}
                          className={`rounded-xl border transition-colors ${
                            isChecked
                              ? 'bg-surface border-border-main'
                              : 'bg-surface/40 border-border-subtle opacity-75'
                          }`}
                        >
                          <div className="p-2.5 flex items-start justify-between gap-2">
                            <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() =>
                                  setSelection((prev) => ({
                                    ...prev,
                                    aiPresetIds: toggleSelectionId(
                                      prev.aiPresetIds,
                                      item.preset.id
                                    ),
                                  }))
                                }
                                className="mt-0.5 h-3.5 w-3.5 rounded accent-violet-500 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-semibold text-text-main truncate">
                                    {item.preset.name}
                                  </span>
                                  <StatusBadge status={item.status} />
                                </div>
                                <p className="text-[11px] text-text-muted truncate">
                                  {item.duplicateReason ??
                                    `${sourceLabel} · ${modelLabel} · ${thinkingLabel}`}
                                </p>
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() => toggleDetail(detailKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border-subtle bg-surface-subtle/60 hover:bg-surface-subtle text-[11px] font-medium text-text-body shrink-0 cursor-pointer"
                            >
                              <span>
                                {isExpanded ? labels.inspectDetailsHide : labels.inspectDetailsShow}
                              </span>
                              <ChevronDown
                                className={`h-3 w-3 transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="px-3 pb-3 pt-2 border-t border-border-subtle space-y-2 text-[11px] bg-surface-subtle/30 rounded-b-xl">
                              <div className="flex flex-wrap gap-x-4 gap-y-1">
                                <span>
                                  <strong className="text-text-body">{labels.detailSourceMode}: </strong>
                                  <span className="text-text-muted">{sourceLabel}</span>
                                </span>
                                <span>
                                  <strong className="text-text-body">
                                    {labels.detailModelThinking}:{' '}
                                  </strong>
                                  <span className="text-text-muted">
                                    {modelLabel} · {thinkingLabel}
                                  </span>
                                </span>
                              </div>
                              <div className="rounded-lg bg-surface p-2 border border-border-subtle space-y-0.5">
                                <span className="block text-[10px] font-semibold text-text-muted">
                                  {labels.detailRewriteInstructions}
                                </span>
                                <p className="text-[11px] text-text-body whitespace-pre-wrap break-words leading-snug">
                                  {item.preset.config.rewriteInstructions.trim() ||
                                    labels.emptyValue}
                                </p>
                              </div>
                              <div className="rounded-lg bg-surface p-2 border border-border-subtle space-y-0.5">
                                <span className="block text-[10px] font-semibold text-text-muted">
                                  {labels.detailSystemInstruction}
                                </span>
                                <pre className="max-h-32 overflow-y-auto text-[10px] font-mono text-text-muted whitespace-pre-wrap break-words">
                                  {item.preset.config.systemContext.trim() || labels.emptyValue}
                                </pre>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border-subtle bg-surface-subtle flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-text-muted min-w-0">
            {impact && (
              <span>
                <strong className="text-text-body">{labels.impactSummaryLabel} </strong>
                {mode === 'replace'
                  ? labels.impactReplaceText(
                      impact.removedRecipes,
                      impact.removedAiPresets,
                      impact.addedRecipes,
                      impact.addedAiPresets
                    )
                  : labels.impactMergeText(
                      impact.addedRecipes,
                      impact.updatedRecipes,
                      impact.addedAiPresets,
                      impact.updatedAiPresets
                    )}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className={UI_TOKENS.button.secondary}>
              {labels.cancelButton}
            </button>
            {pack && analysis && (
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={handleConfirmImport}
                className={`${UI_TOKENS.button.primary} disabled:opacity-45 disabled:cursor-not-allowed`}
              >
                {labels.importButton(selectedCount)}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
