import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronDown,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  DETERMINISTIC_EXPORT_PRESETS,
  cloneDeterministicExportOptions,
  computePromptExportStats,
  exportPromptDeterministic,
  extractExecutionSubStateTags,
  getDeterministicExportPreset,
  parseAuteurScript,
  resolveDocumentBlockPipeline,
  type DeterministicExportOptions,
  type MacroBlockExportRule,
  type PromptAestheticStyle,
  type PromptAudioFormat,
  type PromptCameraFormat,
  type PromptClipSplitMode,
  type PromptDialogueFormat,
  type PromptExecutionDimensionMode,
  type PromptExportLayout,
  type PromptExportPresetId,
  type PromptNumberingStyle,
  type PromptOnScreenTextFormat,
  type PromptReferenceMode,
  type PromptSectionHeaderStyle,
} from '../core/index.ts';
import {
  AI_EXPORT_STYLE_PRESETS,
  runGeminiPromptExportRewrite,
  type AiExportStylePresetId,
} from '../services/geminiPromptExport.ts';
import {GEMINI_MODEL_OPTIONS, type GeminiModelId, useAiSettings} from '../ui/aiSettings.ts';
import {copyTextToClipboard} from '../ui/clipboard.ts';
import {UI_LABELS} from '../ui/labels.ts';
import {
  buildPromptExportFile,
  createSavedExportRecipe,
  deleteSavedExportRecipe,
  deterministicOptionsEqual,
  loadPromptExportPrefs,
  savePromptExportPrefs,
  updateSavedExportRecipe,
  type PromptExportModeTab,
} from '../ui/promptExportPrefs.ts';
import {triggerTextFileDownload} from '../ui/scriptFileIO.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';

export interface ScriptExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  rawText: string;
  sceneTitle: string;
  onOpenAiSidebar?: () => void;
}

export function ScriptExportModal(props: ScriptExportModalProps) {
  if (!props.isOpen) return null;
  return <ScriptExportModalContent {...props} />;
}

function ScriptExportModalContent({
  onClose,
  rawText,
  sceneTitle,
  onOpenAiSidebar,
}: Omit<ScriptExportModalProps, 'isOpen'>) {
  const labels = UI_LABELS.exportModal;
  const {settings: aiSettings, hasApiKey, updateSettings: updateAiSettings} = useAiSettings();

  const [prefs, setPrefs] = useState(() => loadPromptExportPrefs());
  const [manualDeterministicOverride, setManualDeterministicOverride] = useState<string | null>(
    null
  );
  const [aiOutputText, setAiOutputText] = useState('');
  const [isStreamingAi, setIsStreamingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedClipIndex, setCopiedClipIndex] = useState<number | null>(null);

  // Recipe saving / confirmation state
  const [isSavingRecipe, setIsSavingRecipe] = useState(false);
  const [recipeNameDraft, setRecipeNameDraft] = useState('');
  const [confirmDeleteRecipeId, setConfirmDeleteRecipeId] = useState<string | null>(null);

  // Collapsible left-pane sections
  const [openSection, setOpenSection] = useState<'pipeline' | 'rules' | 'wrappers' | null>(
    'pipeline'
  );

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    savePromptExportPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        abortControllerRef.current?.abort();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      abortControllerRef.current?.abort();
    };
  }, [onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (copiedClipIndex === null) return;
    const timer = window.setTimeout(() => setCopiedClipIndex(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedClipIndex]);

  const parsedDoc = useMemo(() => parseAuteurScript(rawText), [rawText]);

  const executionTags = useMemo(() => extractExecutionSubStateTags(parsedDoc), [parsedDoc]);

  const resolvedBlocks = useMemo(
    () => resolveDocumentBlockPipeline(parsedDoc, prefs.deterministicOptions),
    [parsedDoc, prefs.deterministicOptions]
  );

  const deterministicResult = useMemo(
    () => exportPromptDeterministic(rawText, prefs.deterministicOptions),
    [rawText, prefs.deterministicOptions]
  );

  const activePreset = useMemo(
    () => getDeterministicExportPreset(prefs.deterministicPresetId),
    [prefs.deterministicPresetId]
  );

  const activeRecipe = useMemo(
    () => prefs.savedRecipes.find((r) => r.id === prefs.activeRecipeId) ?? null,
    [prefs.savedRecipes, prefs.activeRecipeId]
  );

  const isPresetModified = useMemo(
    () =>
      activeRecipe
        ? !deterministicOptionsEqual(prefs.deterministicOptions, activeRecipe.options)
        : !deterministicOptionsEqual(prefs.deterministicOptions, activePreset.options),
    [prefs.deterministicOptions, activePreset, activeRecipe]
  );

  const isScriptEmpty = rawText.trim().length === 0;
  const previewText =
    prefs.activeTab === 'deterministic'
      ? (manualDeterministicOverride ?? deterministicResult.text)
      : aiOutputText;

  const previewStats = useMemo(() => {
    if (prefs.activeTab === 'deterministic' && manualDeterministicOverride === null) {
      return deterministicResult.stats;
    }
    return computePromptExportStats(
      previewText,
      deterministicResult.stats.shotCount,
      deterministicResult.stats.hasDialogue,
      deterministicResult.stats.hasTimestamps
    );
  }, [prefs.activeTab, manualDeterministicOverride, deterministicResult, previewText]);

  const setActiveTab = (tab: PromptExportModeTab) => {
    setPrefs((prev) => ({...prev, activeTab: tab}));
  };

  const selectDeterministicPreset = (presetId: PromptExportPresetId) => {
    const preset = getDeterministicExportPreset(presetId);
    setManualDeterministicOverride(null);
    setConfirmDeleteRecipeId(null);
    setPrefs((prev) => ({
      ...prev,
      deterministicPresetId: presetId,
      activeRecipeId: null,
      deterministicOptions: cloneDeterministicExportOptions(preset.options),
    }));
  };

  const selectSavedRecipe = (recipeId: string) => {
    const recipe = prefs.savedRecipes.find((r) => r.id === recipeId);
    if (!recipe) return;
    setManualDeterministicOverride(null);
    setConfirmDeleteRecipeId(null);
    setPrefs((prev) => ({
      ...prev,
      activeRecipeId: recipe.id,
      deterministicOptions: cloneDeterministicExportOptions(recipe.options),
    }));
  };

  const updateDeterministicOption = <K extends keyof DeterministicExportOptions>(
    key: K,
    value: DeterministicExportOptions[K]
  ) => {
    setManualDeterministicOverride(null);
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: {
        ...prev.deterministicOptions,
        [key]: value,
      },
    }));
  };

  const updateBlockRule = (sourceName: string, patch: Partial<MacroBlockExportRule>) => {
    setManualDeterministicOverride(null);
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: {
        ...prev.deterministicOptions,
        blockRules: {
          ...prev.deterministicOptions.blockRules,
          [sourceName]: {
            ...prev.deterministicOptions.blockRules[sourceName],
            ...patch,
          },
        },
      },
    }));
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= resolvedBlocks.length) return;
    const nextOrder = resolvedBlocks.map((b) => b.sourceName);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    updateDeterministicOption('blockOrder', nextOrder);
  };

  const toggleExecutionTag = (tag: string) => {
    const upper = tag.trim().toUpperCase();
    const current = prefs.deterministicOptions.excludedSubStateTags;
    const isExcluded = current.some((t) => t.trim().toUpperCase() === upper);
    const next = isExcluded
      ? current.filter((t) => t.trim().toUpperCase() !== upper)
      : [...current, upper];
    updateDeterministicOption('excludedSubStateTags', next);
  };

  const resetBlockPipeline = () => {
    setManualDeterministicOverride(null);
    const presetBase = activeRecipe ? activeRecipe.options : activePreset.options;
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: {
        ...prev.deterministicOptions,
        blockOrder: [...presetBase.blockOrder],
        blockRules: cloneDeterministicExportOptions(presetBase).blockRules,
      },
    }));
  };

  const handleResetPreset = () => {
    setManualDeterministicOverride(null);
    const targetOptions = activeRecipe ? activeRecipe.options : activePreset.options;
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: cloneDeterministicExportOptions(targetOptions),
    }));
  };

  const handleSaveNewRecipe = () => {
    if (!recipeNameDraft.trim()) return;
    setPrefs((prev) =>
      createSavedExportRecipe(prev, recipeNameDraft, prev.deterministicOptions)
    );
    setRecipeNameDraft('');
    setIsSavingRecipe(false);
  };

  const handleUpdateActiveRecipe = () => {
    if (!activeRecipe) return;
    setPrefs((prev) =>
      updateSavedExportRecipe(prev, activeRecipe.id, prev.deterministicOptions)
    );
  };

  const handleConfirmDeleteRecipe = (recipeId: string) => {
    setPrefs((prev) => deleteSavedExportRecipe(prev, recipeId));
    setConfirmDeleteRecipeId(null);
  };

  const handleRunAiRewrite = async () => {
    if (isScriptEmpty || isStreamingAi) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setAiError(null);
    setAiOutputText('');
    setIsStreamingAi(true);

    try {
      const result = await runGeminiPromptExportRewrite({
        apiKey: aiSettings.apiKey,
        model: aiSettings.model,
        reasoningLevel: aiSettings.reasoningLevel,
        rawText,
        sceneTitle,
        presetId: prefs.aiPresetId,
        customInstructions: prefs.aiCustomInstructions,
        signal: controller.signal,
        onTextDelta: (delta) => {
          setAiOutputText((prev) => prev + delta);
        },
      });
      setAiOutputText(result.text);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to rewrite prompt.';
      if (!controller.signal.aborted) {
        setAiError(message);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsStreamingAi(false);
    }
  };

  const handleStopAiRewrite = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreamingAi(false);
  };

  const handleCopyPrompt = async () => {
    if (!previewText.trim()) return;
    const ok = await copyTextToClipboard(previewText);
    if (ok) {
      setCopied(true);
    }
  };

  const handleCopyClip = async (clipIndex: number, clipText: string) => {
    if (!clipText.trim()) return;
    const ok = await copyTextToClipboard(clipText);
    if (ok) {
      setCopiedClipIndex(clipIndex);
    }
  };

  const handleDownloadPrompt = () => {
    if (!previewText.trim()) return;
    const suffix =
      prefs.activeTab === 'deterministic'
        ? (activeRecipe?.name ?? prefs.deterministicPresetId)
        : `ai-${prefs.aiPresetId}`;
    const file = buildPromptExportFile(sceneTitle, previewText, suffix);
    triggerTextFileDownload(file.filename, file.content, file.mimeType);
  };

  const opts = prefs.deterministicOptions;
  const showClipPills =
    prefs.activeTab === 'deterministic' &&
    manualDeterministicOverride === null &&
    opts.splitMode !== 'single_document' &&
    deterministicResult.clips.length > 1;

  return (
    <div
      className={UI_TOKENS.modal.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labels.titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleStopAiRewrite();
          onClose();
        }
      }}
    >
      <div className="bg-surface w-full max-w-5xl h-[min(88vh,780px)] rounded-[2rem] shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
        {/* Header */}
        <div className={UI_TOKENS.modal.header}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500 shrink-0">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 id={labels.titleId} className="text-base font-bold text-text-main truncate">
                {labels.title}
              </h2>
              <p className="text-xs text-text-muted truncate">{labels.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              handleStopAiRewrite();
              onClose();
            }}
            aria-label={labels.closeAria}
            className={UI_TOKENS.button.iconClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[390px_1fr] divide-y md:divide-y-0 md:divide-x divide-border-subtle">
          {/* Left Pane: Pinned Top Dock + Sticky-Section Scrollable Body */}
          <div className="min-h-0 max-h-[48vh] md:max-h-none flex flex-col bg-surface-subtle/40">
            {/* Pinned Top Dock */}
            <div className="shrink-0 border-b border-border-subtle bg-surface-subtle/90 p-3.5 space-y-2.5">
              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label={labels.modeGroupAria}
                className={`${UI_TOKENS.button.segmentedGroup} w-full grid grid-cols-2`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={prefs.activeTab === 'deterministic'}
                  onClick={() => setActiveTab('deterministic')}
                  className={`${
                    prefs.activeTab === 'deterministic'
                      ? UI_TOKENS.button.segmentedItemActive
                      : UI_TOKENS.button.segmentedItem
                  } justify-center`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                  <span>{labels.tabDeterministic}</span>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-emerald-500">
                    {labels.tabDeterministicBadge}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={prefs.activeTab === 'ai'}
                  onClick={() => setActiveTab('ai')}
                  className={`${
                    prefs.activeTab === 'ai'
                      ? UI_TOKENS.button.segmentedItemActive
                      : UI_TOKENS.button.segmentedItem
                  } justify-center`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-500 shrink-0" />
                  <span>{labels.tabAi}</span>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-violet-500">
                    {labels.tabAiBadge}
                  </span>
                </button>
              </div>

              {prefs.activeTab === 'deterministic' && (
                <div className="space-y-2">
                  {/* Structure Presets Header */}
                  <div className="flex items-center justify-between gap-2">
                    <span className={`${UI_TOKENS.input.labelMini} whitespace-nowrap`}>
                      {labels.presetsHeading}
                    </span>
                    {isPresetModified && (
                      <button
                        type="button"
                        onClick={handleResetPreset}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted hover:text-text-main whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3 shrink-0" />
                        <span>{labels.resetPresetButton}</span>
                      </button>
                    )}
                  </div>

                  {/* 3 Structural Preset Pills */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {DETERMINISTIC_EXPORT_PRESETS.map((preset) => {
                      const isActive =
                        !activeRecipe && prefs.deterministicPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.description}
                          onClick={() => selectDeterministicPreset(preset.id)}
                          className={`px-2 py-1.5 rounded-xl border text-center transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-surface border-emerald-500/50 shadow-2xs text-text-main'
                              : 'bg-surface/60 border-border-subtle text-text-body hover:bg-surface hover:border-border-main'
                          }`}
                        >
                          <span className="block text-[11px] font-semibold leading-tight">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Saved Recipes Header + Compact Pills */}
                  <div className="pt-0.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`${UI_TOKENS.input.labelMini} whitespace-nowrap`}>
                        {labels.savedRecipesHeading}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {activeRecipe && isPresetModified && (
                          <button
                            type="button"
                            onClick={handleUpdateActiveRecipe}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>{labels.updateRecipeButton}</span>
                          </button>
                        )}
                        {!isSavingRecipe && (
                          <button
                            type="button"
                            onClick={() => setIsSavingRecipe(true)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-text-body hover:text-text-main whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <BookmarkPlus className="h-3 w-3 text-emerald-500 shrink-0" />
                            <span>{labels.saveRecipeButton}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isSavingRecipe && (
                      <div className="rounded-xl border border-border-main bg-surface p-2 space-y-2">
                        <input
                          type="text"
                          data-native-undo="true"
                          value={recipeNameDraft}
                          onChange={(e) => setRecipeNameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNewRecipe();
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setIsSavingRecipe(false);
                            }
                          }}
                          placeholder={labels.saveRecipePlaceholder}
                          className={UI_TOKENS.input.field}
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsSavingRecipe(false);
                              setRecipeNameDraft('');
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-text-muted hover:text-text-main hover:bg-surface-subtle cursor-pointer"
                          >
                            {labels.saveRecipeCancel}
                          </button>
                          <button
                            type="button"
                            disabled={!recipeNameDraft.trim()}
                            onClick={handleSaveNewRecipe}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-btn-primary-bg text-btn-primary-text disabled:opacity-45 cursor-pointer"
                          >
                            {labels.saveRecipeConfirm}
                          </button>
                        </div>
                      </div>
                    )}

                    {prefs.savedRecipes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto auteur-pane-scroll pr-0.5">
                        {prefs.savedRecipes.map((recipe) => {
                          const isActive = activeRecipe?.id === recipe.id;
                          const isConfirming = confirmDeleteRecipeId === recipe.id;
                          return (
                            <div
                              key={recipe.id}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs transition-colors max-w-full ${
                                isActive
                                  ? 'bg-surface border-emerald-500/45 shadow-2xs text-text-main font-semibold'
                                  : 'bg-surface/60 border-border-subtle hover:bg-surface text-text-body font-medium'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => selectSavedRecipe(recipe.id)}
                                className="truncate max-w-[170px] text-left cursor-pointer"
                              >
                                {recipe.name}
                              </button>
                              {isConfirming ? (
                                <div className="flex items-center gap-1 shrink-0 text-[10px]">
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDeleteRecipe(recipe.id)}
                                    className="px-1.5 py-0.5 rounded bg-red-500 text-white font-semibold cursor-pointer"
                                  >
                                    {labels.deleteRecipeYes}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteRecipeId(null)}
                                    className="px-1.5 py-0.5 rounded bg-surface-muted text-text-body cursor-pointer"
                                  >
                                    {labels.deleteRecipeNo}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={labels.deleteRecipeAria(recipe.name)}
                                  onClick={() => setConfirmDeleteRecipeId(recipe.id)}
                                  className="p-0.5 text-text-faint hover:text-red-500 rounded cursor-pointer shrink-0"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll px-3.5 py-2.5 space-y-2.5">
            {prefs.activeTab === 'deterministic' ? (
              <div className="space-y-2.5">
                <CollapsibleGroup
                  title={labels.pipelineSectionHeading}
                  isOpen={openSection === 'pipeline'}
                  onToggle={() =>
                    setOpenSection((prev) => (prev === 'pipeline' ? null : 'pipeline'))
                  }
                  trailingAction={
                    <button
                      type="button"
                      onClick={resetBlockPipeline}
                      className="text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer shrink-0"
                    >
                      {labels.pipelineResetButton}
                    </button>
                  }
                >
                  <SelectField
                    label={labels.headerStyleLabel}
                    value={opts.headerStyle}
                    onChange={(v) =>
                      updateDeterministicOption('headerStyle', v as PromptSectionHeaderStyle)
                    }
                    options={labels.headerStyleOptions}
                  />

                  {resolvedBlocks.length === 0 ? (
                    <p className="text-[11px] text-text-muted">{labels.noBlocksHint}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {resolvedBlocks.map((block, idx) => {
                        const renameVal = opts.blockRules[block.sourceName]?.renameTo ?? '';
                        return (
                          <div
                            key={block.sourceName}
                            className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
                              block.included
                                ? 'bg-surface border-border-main'
                                : 'bg-surface/40 border-border-subtle opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={block.included}
                                  aria-label={labels.blockIncludeAria(block.sourceName)}
                                  onChange={(e) =>
                                    updateBlockRule(block.sourceName, {
                                      included: e.target.checked,
                                    })
                                  }
                                  className="h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer shrink-0"
                                />
                                <span className="text-[11px] font-mono font-semibold text-text-main truncate">
                                  {block.sourceName}
                                </span>
                              </label>

                              <div className="flex items-center gap-1 shrink-0">
                                {!block.isExecution && (
                                  <button
                                    type="button"
                                    title={labels.blockMergeTitle}
                                    disabled={!block.included}
                                    onClick={() =>
                                      updateBlockRule(block.sourceName, {
                                        mergeIntoExecution: !block.mergeIntoExecution,
                                      })
                                    }
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
                                      block.mergeIntoExecution
                                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-surface-subtle border-border-subtle text-text-muted hover:text-text-main'
                                    }`}
                                  >
                                    {block.mergeIntoExecution
                                      ? labels.blockMergedBadge
                                      : labels.blockMergeButton}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  aria-label={labels.blockMoveUpAria(block.sourceName)}
                                  onClick={() => moveBlock(idx, -1)}
                                  className="p-1 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === resolvedBlocks.length - 1}
                                  aria-label={labels.blockMoveDownAria(block.sourceName)}
                                  onClick={() => moveBlock(idx, 1)}
                                  className="p-1 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {block.included && !block.mergeIntoExecution && (
                              <input
                                type="text"
                                data-native-undo="true"
                                aria-label={labels.blockRenameAria(block.sourceName)}
                                value={renameVal}
                                onChange={(e) =>
                                  updateBlockRule(block.sourceName, {renameTo: e.target.value})
                                }
                                placeholder={`${labels.blockRenamePlaceholder} (${block.sourceName})`}
                                className="w-full bg-surface-subtle border border-border-subtle rounded-lg px-2 py-1 text-[11px] font-mono text-text-main placeholder-text-placeholder focus:outline-none focus:border-border-main"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CollapsibleGroup>

                {/* 3. Execution, Clips & Element Rules */}
                <CollapsibleGroup
                  title={labels.executionSectionHeading}
                  isOpen={openSection === 'rules'}
                  onToggle={() =>
                    setOpenSection((prev) => (prev === 'rules' ? null : 'rules'))
                  }
                >
                  <SelectField
                    label={labels.layoutLabel}
                    value={opts.layout}
                    onChange={(v) =>
                      updateDeterministicOption('layout', v as PromptExportLayout)
                    }
                    options={labels.layoutOptions}
                  />
                  <SelectField
                    label={labels.dimensionModeLabel}
                    value={opts.dimensionMode}
                    onChange={(v) =>
                      updateDeterministicOption(
                        'dimensionMode',
                        v as PromptExecutionDimensionMode
                      )
                    }
                    options={labels.dimensionModeOptions}
                  />
                  <SelectField
                    label={labels.numberingLabel}
                    value={opts.numberingStyle}
                    onChange={(v) =>
                      updateDeterministicOption('numberingStyle', v as PromptNumberingStyle)
                    }
                    options={labels.numberingOptions}
                  />
                  <SelectField
                    label={labels.splitModeLabel}
                    value={opts.splitMode}
                    onChange={(v) =>
                      updateDeterministicOption('splitMode', v as PromptClipSplitMode)
                    }
                    options={labels.splitModeOptions}
                  />
                  <SelectField
                    label={labels.aestheticStyleLabel}
                    value={opts.aestheticStyle}
                    onChange={(v) =>
                      updateDeterministicOption('aestheticStyle', v as PromptAestheticStyle)
                    }
                    options={labels.aestheticStyleOptions}
                  />

                  <div className="pt-1 border-t border-border-subtle space-y-2.5">
                    <SelectField
                      label={labels.dialogueLabel}
                      value={opts.dialogueFormat}
                      onChange={(v) =>
                        updateDeterministicOption('dialogueFormat', v as PromptDialogueFormat)
                      }
                      options={labels.dialogueOptions}
                    />
                    <SelectField
                      label={labels.cameraLabel}
                      value={opts.cameraFormat}
                      onChange={(v) =>
                        updateDeterministicOption('cameraFormat', v as PromptCameraFormat)
                      }
                      options={labels.cameraOptions}
                    />
                    <SelectField
                      label={labels.audioLabel}
                      value={opts.audioFormat}
                      onChange={(v) =>
                        updateDeterministicOption('audioFormat', v as PromptAudioFormat)
                      }
                      options={labels.audioOptions}
                    />
                    <SelectField
                      label={labels.onScreenTextLabel}
                      value={opts.onScreenTextFormat}
                      onChange={(v) =>
                        updateDeterministicOption(
                          'onScreenTextFormat',
                          v as PromptOnScreenTextFormat
                        )
                      }
                      options={labels.onScreenTextOptions}
                    />
                    <SelectField
                      label={labels.referenceLabel}
                      value={opts.referenceMode}
                      onChange={(v) =>
                        updateDeterministicOption('referenceMode', v as PromptReferenceMode)
                      }
                      options={labels.referenceOptions}
                    />
                  </div>

                  {/* Dynamic [TAG] Dimension Filter (adapts to tags present in [EXECUTION]) */}
                  {executionTags.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-border-subtle">
                      <span className={`block ${UI_TOKENS.input.labelMini}`}>
                        {labels.includedTagsLabel}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {executionTags.map(({tag, count}) => {
                          const isExcluded = opts.excludedSubStateTags.some(
                            (t) => t.trim().toUpperCase() === tag
                          );
                          const isIncluded = !isExcluded;
                          return (
                            <button
                              key={tag}
                              type="button"
                              aria-pressed={isIncluded}
                              aria-label={labels.includedTagAria(tag)}
                              onClick={() => toggleExecutionTag(tag)}
                              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-mono transition-colors cursor-pointer ${
                                isIncluded
                                  ? 'bg-emerald-500/12 border-emerald-500/40 text-text-main font-semibold'
                                  : 'bg-surface/40 border-border-subtle text-text-muted opacity-60 line-through'
                              }`}
                            >
                              <span>[{tag}]</span>
                              <span className="text-[10px] text-text-faint">{count}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 pt-1 border-t border-border-subtle">
                    <CheckboxToggle
                      label={labels.toggleExpandTokens}
                      checked={opts.expandAestheticTokens}
                      onChange={(checked) =>
                        updateDeterministicOption('expandAestheticTokens', checked)
                      }
                    />
                    <CheckboxToggle
                      label={labels.toggleIncludeTimestamps}
                      checked={opts.includeTimestamps}
                      onChange={(checked) =>
                        updateDeterministicOption('includeTimestamps', checked)
                      }
                    />
                    <CheckboxToggle
                      label={labels.toggleRepeatCharacterDescriptors}
                      checked={opts.repeatCharacterDescriptors}
                      onChange={(checked) =>
                        updateDeterministicOption('repeatCharacterDescriptors', checked)
                      }
                    />
                    {opts.splitMode !== 'single_document' && (
                      <CheckboxToggle
                        label={labels.toggleRepeatStagingPerClip}
                        checked={opts.repeatStagingPerClip}
                        onChange={(checked) =>
                          updateDeterministicOption('repeatStagingPerClip', checked)
                        }
                      />
                    )}
                    <CheckboxToggle
                      label={labels.toggleNoSubtitlesGuard}
                      checked={opts.noSubtitlesGuard}
                      disabled={opts.dialogueFormat === 'omit'}
                      onChange={(checked) =>
                        updateDeterministicOption('noSubtitlesGuard', checked)
                      }
                    />
                  </div>
                </CollapsibleGroup>

                {/* 4. Prefix & Suffix Wrappers */}
                <CollapsibleGroup
                  title={labels.wrappersHeading}
                  isOpen={openSection === 'wrappers'}
                  onToggle={() =>
                    setOpenSection((prev) => (prev === 'wrappers' ? null : 'wrappers'))
                  }
                >
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-medium text-text-body">
                      {labels.prefixLabel}
                    </span>
                    <textarea
                      rows={2}
                      data-native-undo="true"
                      value={opts.prefixText}
                      onChange={(e) => updateDeterministicOption('prefixText', e.target.value)}
                      placeholder={labels.prefixPlaceholder}
                      className={`${UI_TOKENS.input.field} resize-none`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-medium text-text-body">
                      {labels.suffixLabel}
                    </span>
                    <textarea
                      rows={2}
                      data-native-undo="true"
                      value={opts.suffixText}
                      onChange={(e) => updateDeterministicOption('suffixText', e.target.value)}
                      placeholder={labels.suffixPlaceholder}
                      className={`${UI_TOKENS.input.field} resize-none`}
                    />
                  </label>
                </CollapsibleGroup>
              </div>
            ) : (
              /* AI Rewrite Controls */
              <div className="space-y-4">
                {!hasApiKey && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-semibold text-text-main">
                          {labels.aiMissingKeyTitle}
                        </p>
                        <p className="text-[11px] text-text-muted leading-relaxed">
                          {labels.aiMissingKeyBody}
                        </p>
                      </div>
                    </div>
                    {onOpenAiSidebar && (
                      <button
                        type="button"
                        onClick={onOpenAiSidebar}
                        className={UI_TOKENS.button.secondary}
                      >
                        {labels.aiOpenSettingsButton}
                      </button>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <span className={`block ${UI_TOKENS.input.labelMini}`}>
                    {labels.aiStyleHeading}
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {AI_EXPORT_STYLE_PRESETS.map((preset) => {
                      const isActive = prefs.aiPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setPrefs((prev) => ({
                              ...prev,
                              aiPresetId: preset.id as AiExportStylePresetId,
                            }))
                          }
                          className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-surface border-violet-500/45 shadow-2xs'
                              : 'bg-surface/60 border-border-subtle hover:bg-surface hover:border-border-main'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-text-main">
                              {preset.label}
                            </span>
                            {isActive && (
                              <span className="h-2 w-2 rounded-full bg-violet-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-text-muted mt-0.5 leading-snug">
                            {preset.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className={`block ${UI_TOKENS.input.labelMini}`}>
                    {labels.aiCustomLabel}
                  </label>
                  <textarea
                    rows={3}
                    data-native-undo="true"
                    value={prefs.aiCustomInstructions}
                    onChange={(e) =>
                      setPrefs((prev) => ({...prev, aiCustomInstructions: e.target.value}))
                    }
                    placeholder={labels.aiCustomPlaceholder}
                    className={`${UI_TOKENS.input.field} resize-none`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className={`block ${UI_TOKENS.input.labelMini}`}>
                    {labels.aiModelLabel}
                  </label>
                  <select
                    value={aiSettings.model}
                    onChange={(e) =>
                      updateAiSettings({model: e.target.value as GeminiModelId})
                    }
                    className={UI_TOKENS.input.field}
                  >
                    {GEMINI_MODEL_OPTIONS.map((modelOpt) => (
                      <option key={modelOpt.id} value={modelOpt.id}>
                        {modelOpt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {aiError && (
                  <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{aiError}</span>
                  </div>
                )}

                <div className="pt-1">
                  {isStreamingAi ? (
                    <button
                      type="button"
                      onClick={handleStopAiRewrite}
                      className={`${UI_TOKENS.button.secondary} w-full inline-flex items-center justify-center gap-2`}
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>{labels.aiStopButton}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!hasApiKey || isScriptEmpty}
                      onClick={() => void handleRunAiRewrite()}
                      className={`${UI_TOKENS.button.primary} w-full inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {aiOutputText.length > 0
                          ? labels.aiRegenerateButton
                          : labels.aiRewriteButton}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Right Pane: Live Preview & Actions */}
          <div className="min-h-0 flex flex-col bg-surface">
            {/* Preview Toolbar */}
            <div className="px-4 py-2.5 border-b border-border-subtle bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={UI_TOKENS.input.labelMini}>{labels.previewHeading}</span>
                {prefs.activeTab === 'deterministic' && manualDeterministicOverride !== null && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                    {labels.previewEditedBadge}
                  </span>
                )}
                {isStreamingAi && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-violet-500">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>{labels.aiStreamingStatus}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono text-text-muted">
                <span>{labels.statsChars(previewStats.chars)}</span>
                <span aria-hidden="true">·</span>
                <span>{labels.statsWords(previewStats.words)}</span>
                <span aria-hidden="true">·</span>
                <span>{labels.statsTokens(previewStats.approxTokens)}</span>
                {previewStats.shotCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{labels.statsShots(previewStats.shotCount)}</span>
                  </>
                )}
                {prefs.activeTab === 'deterministic' && manualDeterministicOverride !== null && (
                  <button
                    type="button"
                    onClick={() => setManualDeterministicOverride(null)}
                    className="ml-2 inline-flex items-center gap-1 text-[11px] font-sans font-medium text-text-body hover:text-text-main cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{labels.resetPreviewButton}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Per-Clip Quick Copy Bar (Case 4) */}
            {showClipPills && (
              <div className="px-4 py-2 border-b border-border-subtle bg-surface-subtle/30 flex items-center gap-1.5 overflow-x-auto">
                {deterministicResult.clips.map((clip) => {
                  const isClipCopied = copiedClipIndex === clip.index;
                  return (
                    <button
                      key={clip.index}
                      type="button"
                      onClick={() => void handleCopyClip(clip.index, clip.text)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        isClipCopied
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                          : 'bg-surface border-border-main text-text-body hover:text-text-main hover:bg-surface-subtle'
                      }`}
                    >
                      {isClipCopied ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>{labels.copiedClipLabel}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-emerald-500" />
                          <span>
                            {labels.copyClipPrefix} {clip.label}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Editable Output Textarea */}
            <div className="flex-1 min-h-0 p-4 flex flex-col">
              {isScriptEmpty ? (
                <div className="flex-1 rounded-2xl border border-dashed border-border-main bg-surface-subtle/40 flex items-center justify-center p-6 text-center text-xs text-text-muted">
                  {labels.emptyScriptHint}
                </div>
              ) : (
                <textarea
                  aria-label={labels.previewAria}
                  data-native-undo="true"
                  value={previewText}
                  onChange={(e) => {
                    if (prefs.activeTab === 'deterministic') {
                      setManualDeterministicOverride(e.target.value);
                    } else {
                      setAiOutputText(e.target.value);
                    }
                  }}
                  placeholder={
                    prefs.activeTab === 'ai' && !isStreamingAi ? labels.aiEmptyPreviewHint : ''
                  }
                  className="flex-1 min-h-0 w-full rounded-2xl border border-border-main bg-app p-4 text-sm leading-relaxed text-text-main placeholder-text-placeholder focus:outline-none focus:ring-1 focus:ring-border-main resize-none font-sans overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll"
                />
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-border-subtle bg-surface-subtle flex items-center justify-between gap-3 shrink-0">
              <button type="button" onClick={onClose} className={UI_TOKENS.button.secondary}>
                {labels.closeButton}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!previewText.trim() || isStreamingAi}
                  onClick={handleDownloadPrompt}
                  className={`${UI_TOKENS.button.secondary} inline-flex items-center gap-1.5`}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{labels.downloadButton}</span>
                </button>
                <button
                  type="button"
                  disabled={!previewText.trim() || isStreamingAi}
                  onClick={() => void handleCopyPrompt()}
                  className={`${UI_TOKENS.button.primary} inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed`}
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{labels.copiedButton}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{labels.copyButton}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CollapsibleGroupProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  trailingAction?: ReactNode;
  children: ReactNode;
}

function CollapsibleGroup({
  title,
  isOpen,
  onToggle,
  trailingAction,
  children,
}: CollapsibleGroupProps) {
  return (
    <div className="rounded-2xl border border-border-subtle bg-surface/50">
      <div
        className={`sticky -top-2.5 z-10 w-full flex items-center justify-between gap-2 px-3 py-2 bg-surface-subtle/95 backdrop-blur-sm hover:bg-surface-subtle transition-colors ${
          isOpen ? 'rounded-t-[15px]' : 'rounded-[15px]'
        }`}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer select-none"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 text-text-faint transition-transform duration-150 shrink-0 ${
              isOpen ? '' : '-rotate-90'
            }`}
          />
          <span className={`${UI_TOKENS.input.labelMini} whitespace-nowrap truncate`}>
            {title}
          </span>
        </button>
        {trailingAction}
      </div>
      {isOpen && <div className="p-3 space-y-2.5 border-t border-border-subtle">{children}</div>}
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
}

function SelectField({label, value, onChange, options}: SelectFieldProps) {
  return (
    <label className="block space-y-1">
      <span className="block text-[11px] font-medium text-text-body">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={UI_TOKENS.input.field}
      >
        {Object.entries(options).map(([optValue, optLabel]) => (
          <option key={optValue} value={optValue}>
            {optLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

interface CheckboxToggleProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

function CheckboxToggle({label, checked, disabled = false, onChange}: CheckboxToggleProps) {
  return (
    <label
      className={`flex items-center gap-2 text-xs select-none ${
        disabled ? 'opacity-45 cursor-not-allowed text-text-muted' : 'cursor-pointer text-text-body'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 rounded border-border-main accent-emerald-500 cursor-pointer disabled:cursor-not-allowed"
      />
      <span>{label}</span>
    </label>
  );
}
