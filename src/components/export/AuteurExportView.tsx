import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  Eye,
  FileText,
  FolderArchive,
  History,
  Loader2,
  PanelLeft,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  cloneDeterministicExportOptions,
  computePromptExportStats,
  exportPromptDeterministic,
  extractExecutionSubStateTags,
  parseAuteurScript,
  resolveDocumentBlockPipeline,
  resolveExecutionSubsections,
  resolveSubStateOrderKeys,
  type AestheticToken,
  type DeterministicExportOptions,
  type ExecutionSubsectionRule,
  type InlineTagExportRule,
  type MacroBlockExportRule,
} from '../../core/index.ts';
import {
  buildDefaultAiSystemContext,
  buildPromptExportRewritePrompt,
  getAiExportStylePreset,
  type AiExportSourceMode,
  type AiExportStylePresetId,
} from '../../services/geminiPromptExport.ts';
import {isNearScrollBottom} from '../../ui/aiAssistant.ts';
import {getGeminiModelPricing} from '../../ui/aiPricing.ts';
import {
  clampReasoningLevelForModel,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_REASONING_LEVEL,
  REASONING_LEVEL_OPTIONS,
  useAiSettings,
} from '../../ui/aiSettings.ts';
import {copyTextToClipboard} from '../../ui/clipboard.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {buildPromptExportPackExport} from '../../ui/promptExportPack.ts';
import {
  GEMINI_4_EXPORT_MODEL_OPTIONS,
  aiConfigsEqual,
  applyAiRewriteConfigToPrefs,
  buildPromptExportFile,
  clearAllSavedExportPresets,
  createSavedAiExportPreset,
  createSavedExportRecipe,
  deleteSavedAiExportPreset,
  deleteSavedExportRecipe,
  deterministicOptionsEqual,
  getActiveAiRewriteConfig,
  getBuiltinAiRewriteConfig,
  getBuiltinExportRecipe,
  loadExportViewUiPrefs,
  loadPromptExportPrefs,
  saveExportViewUiPrefs,
  savePromptExportPrefs,
  updateSavedAiExportPreset,
  updateSavedExportRecipe,
  upsertSavedAiExportPresetFromHistory,
  type BuiltinExportRecipeId,
  type ExportMiddleTab,
  type ExportPreviewFormat,
} from '../../ui/promptExportPrefs.ts';
import {triggerTextFileDownload} from '../../ui/scriptFileIO.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import type {PromptExportSessionState} from '../../ui/usePromptExportSession.ts';
import {ConfirmDialog, type ConfirmDialogRequest} from '../ConfirmDialog.tsx';
import {LiveHighlightedEditor} from '../LiveHighlightedEditor.tsx';
import {MarkdownContent} from '../MarkdownContent.tsx';
import {PromptExportHistoryModal} from '../PromptExportHistoryModal.tsx';
import {PromptExportImportModal} from '../PromptExportImportModal.tsx';
import {ExportAiSidebar} from './ExportAiSidebar.tsx';
import {ExportRulesSidebar} from './ExportRulesSidebar.tsx';

const NOOP = () => {};

export interface AuteurExportViewProps {
  rawText: string;
  sceneTitle: string;
  scriptSessionKey?: string;
  aestheticTokens: AestheticToken[];
  exportSession: PromptExportSessionState;
  onSwitchToSource: () => void;
  onOpenAiSidebar?: () => void;
}

export const AuteurExportView = memo(function AuteurExportView({
  rawText,
  sceneTitle,
  scriptSessionKey = 'standalone',
  aestheticTokens,
  exportSession,
  onSwitchToSource,
  onOpenAiSidebar,
}: AuteurExportViewProps) {
  const labels = UI_LABELS.exportModal;
  const {settings: aiSettings, hasApiKey} = useAiSettings();

  const [prefs, setPrefs] = useState(() => loadPromptExportPrefs());
  const [uiPrefs, setUiPrefs] = useState(() => loadExportViewUiPrefs());
  const [aiThoughtOpenOverride, setAiThoughtOpenOverride] = useState<boolean | null>(null);
  const [showAiInputPreview, setShowAiInputPreview] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<'prompt' | 'source' | null>(null);
  const [showPackImportModal, setShowPackImportModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [packExported, setPackExported] = useState(false);
  const [confirmResetSavedRequest, setConfirmResetSavedRequest] =
    useState<ConfirmDialogRequest | null>(null);

  const studioRootRef = useRef<HTMLDivElement | null>(null);
  const aiThoughtBodyRef = useRef<HTMLDivElement | null>(null);
  const aiThoughtStickyRef = useRef<boolean>(true);

  const {
    manualDeterministicOverride,
    setManualDeterministicOverride,
    aiOutputText,
    setAiOutputText,
    aiThoughtSummary,
    aiElapsedMs,
    isStreamingAi,
    aiError,
    aiLastRunMeta,
    historyCount,
    setHistoryCount,
    historyRefreshNonce,
    refreshHistoryCount,
    runAiRewrite,
    stopAiRewrite,
  } = exportSession;

  const isRulesPanelOpen = uiPrefs.isRulesPanelOpen;
  const isAiPanelOpen = uiPrefs.isAiPanelOpen ?? hasApiKey;
  const middleTab = uiPrefs.middleTab;
  const previewFormat = uiPrefs.previewFormat;
  const activeBuiltinRecipeId = uiPrefs.activeBuiltinRecipeId;

  useEffect(() => {
    savePromptExportPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    saveExportViewUiPrefs(uiPrefs);
  }, [uiPrefs]);

  useEffect(() => {
    void refreshHistoryCount();
  }, [refreshHistoryCount]);

  useEffect(() => {
    if (!packExported) return;
    const timer = window.setTimeout(() => setPackExported(false), 1800);
    return () => window.clearTimeout(timer);
  }, [packExported]);

  useEffect(() => {
    if (!copiedTarget) return;
    const timer = window.setTimeout(() => setCopiedTarget(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedTarget]);

  const isAiThoughtOpen = aiThoughtOpenOverride ?? isStreamingAi;

  useEffect(() => {
    if (!isAiThoughtOpen || !isStreamingAi || !aiThoughtStickyRef.current) return;
    const el = aiThoughtBodyRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [aiThoughtSummary.length, isAiThoughtOpen, isStreamingAi]);

  const setMiddleTab = useCallback((tab: ExportMiddleTab) => {
    setUiPrefs((prev) => (prev.middleTab === tab ? prev : {...prev, middleTab: tab}));
  }, []);

  const setPreviewFormat = useCallback((format: ExportPreviewFormat) => {
    setUiPrefs((prev) => (prev.previewFormat === format ? prev : {...prev, previewFormat: format}));
  }, []);

  const toggleRulesPanel = useCallback(() => {
    const availableWidth =
      studioRootRef.current?.clientWidth ??
      (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const isCompactContainer = availableWidth < 1180;
    setUiPrefs((prev) => {
      const nextRules = !prev.isRulesPanelOpen;
      const currentAi = prev.isAiPanelOpen ?? hasApiKey;
      return {
        ...prev,
        isRulesPanelOpen: nextRules,
        ...(nextRules && isCompactContainer && currentAi ? {isAiPanelOpen: false} : {}),
      };
    });
  }, [hasApiKey]);

  const setAiPanelOpen = useCallback((nextOpen: boolean) => {
    const availableWidth =
      studioRootRef.current?.clientWidth ??
      (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const isCompactContainer = availableWidth < 1180;
    setUiPrefs((prev) => ({
      ...prev,
      isAiPanelOpen: nextOpen,
      ...(nextOpen && isCompactContainer && prev.isRulesPanelOpen
        ? {isRulesPanelOpen: false}
        : {}),
    }));
  }, []);

  const parsedDoc = useMemo(() => parseAuteurScript(rawText), [rawText]);
  const executionTags = useMemo(() => extractExecutionSubStateTags(parsedDoc), [parsedDoc]);
  const resolvedBlocks = useMemo(
    () => resolveDocumentBlockPipeline(parsedDoc, prefs.deterministicOptions),
    [parsedDoc, prefs.deterministicOptions]
  );
  const resolvedSubsections = useMemo(
    () => resolveExecutionSubsections(parsedDoc, prefs.deterministicOptions),
    [parsedDoc, prefs.deterministicOptions]
  );
  const subStateOrderKeys = useMemo(
    () => resolveSubStateOrderKeys(parsedDoc, prefs.deterministicOptions),
    [parsedDoc, prefs.deterministicOptions]
  );
  const deterministicResult = useMemo(
    () => exportPromptDeterministic(rawText, prefs.deterministicOptions),
    [rawText, prefs.deterministicOptions]
  );

  const activeRecipe = useMemo(
    () => prefs.savedRecipes.find((r) => r.id === prefs.activeRecipeId) ?? null,
    [prefs.savedRecipes, prefs.activeRecipeId]
  );
  const activeBuiltinRecipe = useMemo(
    () => getBuiltinExportRecipe(activeBuiltinRecipeId),
    [activeBuiltinRecipeId]
  );
  const isRecipeModified = useMemo(
    () =>
      activeRecipe
        ? !deterministicOptionsEqual(prefs.deterministicOptions, activeRecipe.options)
        : !deterministicOptionsEqual(
            prefs.deterministicOptions,
            activeBuiltinRecipe.options
          ),
    [prefs.deterministicOptions, activeRecipe, activeBuiltinRecipe]
  );

  const activeAiPreset = useMemo(
    () => prefs.savedAiPresets.find((p) => p.id === prefs.activeAiPresetId) ?? null,
    [prefs.savedAiPresets, prefs.activeAiPresetId]
  );
  const activeBuiltinAiConfig = useMemo(
    () => getBuiltinAiRewriteConfig(prefs.aiPresetId),
    [prefs.aiPresetId]
  );
  const isAiPresetModified = useMemo(
    () =>
      activeAiPreset
        ? !aiConfigsEqual(getActiveAiRewriteConfig(prefs), activeAiPreset.config)
        : !aiConfigsEqual(getActiveAiRewriteConfig(prefs), activeBuiltinAiConfig),
    [prefs, activeAiPreset, activeBuiltinAiConfig]
  );

  const isScriptEmpty = rawText.trim().length === 0;
  const ruleBasedSourceText = manualDeterministicOverride ?? deterministicResult.text;
  const aiSourceText = prefs.aiSourceMode === 'rule_based' ? ruleBasedSourceText : rawText;
  const isAiSourceEmpty = aiSourceText.trim().length === 0;

  const defaultRewriteForPreset = activeAiPreset
    ? activeAiPreset.config.rewriteInstructions
    : getAiExportStylePreset(prefs.aiPresetId).instruction;
  const isAiRewriteCustomized =
    prefs.aiRewriteInstructions.trim() !== defaultRewriteForPreset.trim();

  const defaultSystemContext = activeAiPreset
    ? activeAiPreset.config.systemContext
    : buildDefaultAiSystemContext(prefs.aiSourceMode);
  const isAiSystemContextCustomized =
    prefs.aiSystemContext.trim() !== defaultSystemContext.trim();

  const isAiModelDefault =
    prefs.aiModel === DEFAULT_GEMINI_MODEL &&
    prefs.aiReasoningLevel === DEFAULT_REASONING_LEVEL;
  const activeModelPricing = getGeminiModelPricing(prefs.aiModel);

  const aiPromptPreview = useMemo(
    () =>
      buildPromptExportRewritePrompt(aiSourceText, {
        sourceMode: prefs.aiSourceMode,
        presetId: prefs.aiPresetId,
        systemContext: prefs.aiSystemContext,
        rewriteInstructions: prefs.aiRewriteInstructions,
        sceneTitle,
      }),
    [
      aiSourceText,
      prefs.aiSourceMode,
      prefs.aiPresetId,
      prefs.aiSystemContext,
      prefs.aiRewriteInstructions,
      sceneTitle,
    ]
  );

  const activePromptText = middleTab === 'ai_rewrite' ? aiOutputText : ruleBasedSourceText;

  const activePromptStats = useMemo(() => {
    if (middleTab === 'rule_based' && manualDeterministicOverride === null) {
      return deterministicResult.stats;
    }
    return computePromptExportStats(
      activePromptText,
      deterministicResult.stats.shotCount,
      deterministicResult.stats.hasDialogue,
      deterministicResult.stats.hasTimestamps
    );
  }, [middleTab, manualDeterministicOverride, deterministicResult, activePromptText]);

  const sourceLineCount = useMemo(
    () => (rawText.length === 0 ? 0 : rawText.split('\n').length),
    [rawText]
  );

  const selectBuiltinRecipe = (recipeId: BuiltinExportRecipeId) => {
    const builtin = getBuiltinExportRecipe(recipeId);
    setManualDeterministicOverride(null);
    setUiPrefs((prev) => ({...prev, activeBuiltinRecipeId: builtin.id}));
    setPrefs((prev) => ({
      ...prev,
      activeRecipeId: null,
      deterministicOptions: cloneDeterministicExportOptions(builtin.options),
    }));
  };

  const selectSavedRecipe = (recipeId: string) => {
    const recipe = prefs.savedRecipes.find((r) => r.id === recipeId);
    if (!recipe) return;
    setManualDeterministicOverride(null);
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

  const updateExecutionSectionRule = (
    sectionId: string,
    patch: Partial<ExecutionSubsectionRule>
  ) => {
    setManualDeterministicOverride(null);
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: {
        ...prev.deterministicOptions,
        executionSectionRules: {
          ...prev.deterministicOptions.executionSectionRules,
          [sectionId]: {
            ...prev.deterministicOptions.executionSectionRules[sectionId],
            ...patch,
          },
        },
      },
    }));
  };

  const moveExecutionSubsection = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= resolvedSubsections.length) return;
    const nextOrder = resolvedSubsections.map((s) => s.id);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    updateDeterministicOption('executionSectionOrder', nextOrder);
  };

  const resetExecutionSubsections = () => {
    setManualDeterministicOverride(null);
    const baseOptions = activeRecipe
      ? activeRecipe.options
      : activeBuiltinRecipe.options;
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: {
        ...prev.deterministicOptions,
        executionSubHeaderStyle: baseOptions.executionSubHeaderStyle,
        executionSectionOrder: [...baseOptions.executionSectionOrder],
        executionSectionRules: cloneDeterministicExportOptions(baseOptions).executionSectionRules,
      },
    }));
  };

  const moveSubStateKey = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= subStateOrderKeys.length) return;
    const nextOrder = [...subStateOrderKeys];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    updateDeterministicOption('subStateOrder', nextOrder);
  };

  const updateInlineTagRule = (tag: string, patch: Partial<InlineTagExportRule>) => {
    const upper = tag.trim().toUpperCase();
    setManualDeterministicOverride(null);
    setPrefs((prev) => {
      const nextExcluded =
        patch.included !== undefined
          ? prev.deterministicOptions.excludedSubStateTags.filter(
              (t) => t.trim().toUpperCase() !== upper
            )
          : prev.deterministicOptions.excludedSubStateTags;
      return {
        ...prev,
        deterministicOptions: {
          ...prev.deterministicOptions,
          excludedSubStateTags: nextExcluded,
          inlineTagRules: {
            ...prev.deterministicOptions.inlineTagRules,
            [upper]: {
              ...prev.deterministicOptions.inlineTagRules[upper],
              ...patch,
            },
          },
        },
      };
    });
  };

  const resetBlockPipeline = () => {
    setManualDeterministicOverride(null);
    const baseOptions = activeRecipe
      ? activeRecipe.options
      : activeBuiltinRecipe.options;
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: {
        ...prev.deterministicOptions,
        blockOrder: [...baseOptions.blockOrder],
        blockRules: cloneDeterministicExportOptions(baseOptions).blockRules,
      },
    }));
  };

  const handleResetRecipe = () => {
    setManualDeterministicOverride(null);
    const targetOptions = activeRecipe
      ? activeRecipe.options
      : activeBuiltinRecipe.options;
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: cloneDeterministicExportOptions(targetOptions),
    }));
  };

  const handleSaveNewRecipe = (name: string) => {
    setPrefs((prev) => createSavedExportRecipe(prev, name, prev.deterministicOptions));
  };

  const handleUpdateActiveRecipe = () => {
    if (!activeRecipe) return;
    setPrefs((prev) =>
      updateSavedExportRecipe(prev, activeRecipe.id, prev.deterministicOptions)
    );
  };

  const handleDeleteRecipe = (recipeId: string) => {
    setPrefs((prev) => deleteSavedExportRecipe(prev, recipeId));
  };

  const selectBuiltinAiPreset = (presetId: string) => {
    const config = getBuiltinAiRewriteConfig(presetId as AiExportStylePresetId);
    setPrefs((prev) => applyAiRewriteConfigToPrefs(prev, config, null));
  };

  const selectSavedAiPreset = (presetId: string) => {
    const preset = prefs.savedAiPresets.find((p) => p.id === presetId);
    if (!preset) return;
    setPrefs((prev) => applyAiRewriteConfigToPrefs(prev, preset.config, preset.id));
  };

  const handleResetAiPreset = () => {
    const targetConfig = activeAiPreset
      ? activeAiPreset.config
      : getBuiltinAiRewriteConfig(prefs.aiPresetId);
    setPrefs((prev) => applyAiRewriteConfigToPrefs(prev, targetConfig));
  };

  const handleSaveNewAiPreset = (name: string) => {
    setPrefs((prev) => createSavedAiExportPreset(prev, name));
  };

  const handleUpdateActiveAiPreset = () => {
    if (!activeAiPreset) return;
    setPrefs((prev) => updateSavedAiExportPreset(prev, activeAiPreset.id));
  };

  const handleDeleteAiPreset = (presetId: string) => {
    setPrefs((prev) => deleteSavedAiExportPreset(prev, presetId));
  };

  const handleChangeAiSourceMode = (mode: AiExportSourceMode) => {
    setPrefs((prev) => {
      const prevDefaultContext = buildDefaultAiSystemContext(prev.aiSourceMode);
      const isCustomContext = prev.aiSystemContext.trim() !== prevDefaultContext.trim();
      return {
        ...prev,
        aiSourceMode: mode,
        ...(!isCustomContext ? {aiSystemContext: buildDefaultAiSystemContext(mode)} : {}),
      };
    });
  };

  const handleStartAiRewrite = () => {
    if (isAiSourceEmpty || isStreamingAi) return;
    setAiThoughtOpenOverride(null);
    aiThoughtStickyRef.current = true;
    setMiddleTab('ai_rewrite');

    void runAiRewrite({
      apiKey: aiSettings.apiKey,
      model: prefs.aiModel,
      reasoningLevel: prefs.aiReasoningLevel,
      sourceText: aiSourceText,
      sceneTitle,
      sourceMode: prefs.aiSourceMode,
      presetId: prefs.aiPresetId,
      systemContext: prefs.aiSystemContext,
      rewriteInstructions: prefs.aiRewriteInstructions,
      snapshotPresetId: activeAiPreset?.id,
      snapshotPresetName:
        activeAiPreset?.name ?? getAiExportStylePreset(prefs.aiPresetId).label,
      snapshotPresetModified: activeAiPreset
        ? isAiPresetModified
        : isAiRewriteCustomized || isAiSystemContextCustomized,
      snapshotConfig: getActiveAiRewriteConfig(prefs),
      snapshotInputText: aiPromptPreview.input,
    });
  };

  const handleCopyActivePrompt = async () => {
    if (!activePromptText.trim()) return;
    const ok = await copyTextToClipboard(activePromptText);
    if (ok) {
      setCopiedTarget('prompt');
    }
  };

  const handleCopySourceText = async () => {
    if (!rawText.trim()) return;
    const ok = await copyTextToClipboard(rawText);
    if (ok) {
      setCopiedTarget('source');
    }
  };

  const handleDownloadPrompt = () => {
    if (!activePromptText.trim()) return;
    const suffix =
      middleTab === 'rule_based'
        ? (activeRecipe?.name ?? activeBuiltinRecipe.label)
        : (activeAiPreset?.name ?? `ai-${prefs.aiPresetId}`);
    const file = buildPromptExportFile(sceneTitle, activePromptText, suffix);
    triggerTextFileDownload(file.filename, file.content, file.mimeType);
  };

  const totalSavedCount = prefs.savedRecipes.length + prefs.savedAiPresets.length;

  const handleExportPack = (): boolean => {
    if (totalSavedCount === 0) return false;
    const built = buildPromptExportPackExport(prefs);
    const ok = triggerTextFileDownload(built.filename, built.content, built.mimeType);
    if (ok) {
      setPackExported(true);
    }
    return ok;
  };

  const handleRequestResetSaved = () => {
    if (totalSavedCount === 0) return;
    setConfirmResetSavedRequest({
      title: labels.confirmResetSavedTitle,
      description: labels.confirmResetSavedDesc(
        prefs.savedRecipes.length,
        prefs.savedAiPresets.length
      ),
      confirmLabel: labels.confirmResetSavedConfirm,
      tone: 'danger',
      auxiliaryAction: {
        label: labels.packImport.backupFirstButton,
        completedLabel: labels.packImport.backupDoneButton,
        onAction: () => {
          handleExportPack();
        },
      },
      onConfirm: () => {
        setManualDeterministicOverride(null);
        setUiPrefs((prev) => ({...prev, activeBuiltinRecipeId: 'default'}));
        setPrefs((prev) => clearAllSavedExportPresets(prev));
      },
    });
  };

  const isPromptActionDisabled =
    middleTab === 'source' ||
    !activePromptText.trim() ||
    (middleTab === 'ai_rewrite' && isStreamingAi);

  return (
    <div
      ref={studioRootRef}
      className="relative z-0 flex h-full w-full flex-col bg-app text-text-main overflow-hidden"
    >
      {/* Slim Studio Sub-Header */}
      <div className="h-10 shrink-0 border-b border-border-main bg-surface-subtle/80 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-pressed={isRulesPanelOpen}
            title={labels.rulesPanelToggleTitle}
            onClick={toggleRulesPanel}
            className={isRulesPanelOpen ? UI_TOKENS.button.actionPillActive : UI_TOKENS.button.actionPill}
          >
            <PanelLeft className="h-3.5 w-3.5 shrink-0" />
            <span>{labels.rulesPanelToggle}</span>
          </button>

          <span aria-hidden="true" className="hidden sm:inline-block h-3.5 w-px bg-border-main" />

          <div className="hidden sm:flex items-center gap-1.5 min-w-0 text-xs text-text-muted">
            <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span className="font-medium text-text-body truncate max-w-[180px]">
              {activeRecipe?.name ?? activeBuiltinRecipe.label}
            </span>
            {isRecipeModified && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
              />
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            title={labels.importPackTitle}
            onClick={() => setShowPackImportModal(true)}
            className={`${UI_TOKENS.button.actionPill} py-1`}
          >
            <Upload className="h-3 w-3 text-violet-500 shrink-0" />
            <span className="hidden md:inline">{labels.importPackButton}</span>
          </button>
          <button
            type="button"
            disabled={totalSavedCount === 0}
            title={
              totalSavedCount === 0 ? labels.exportPackEmptyTitle : labels.exportPackTitle
            }
            onClick={() => handleExportPack()}
            className={`${UI_TOKENS.button.actionPill} py-1 disabled:opacity-45 disabled:cursor-not-allowed`}
          >
            {packExported ? (
              <>
                <Check className="h-3 w-3 text-emerald-500 shrink-0" />
                <span className="hidden md:inline">{labels.exportedPackBadge}</span>
              </>
            ) : (
              <>
                <FolderArchive className="h-3 w-3 text-emerald-500 shrink-0" />
                <span className="hidden md:inline">{labels.exportPackButton}</span>
              </>
            )}
          </button>
          {totalSavedCount > 0 && (
            <button
              type="button"
              title={labels.resetSavedTitle}
              onClick={handleRequestResetSaved}
              className={`${UI_TOKENS.button.actionPill} py-1 hover:text-red-500`}
            >
              <Trash2 className="h-3 w-3 shrink-0" />
              <span className="hidden xl:inline">{labels.resetSavedButton}</span>
            </button>
          )}

          <span aria-hidden="true" className="h-3.5 w-px bg-border-main mx-0.5" />

          <button
            type="button"
            title={labels.historyButtonTitle}
            onClick={() => setShowHistoryModal(true)}
            className={`${UI_TOKENS.button.actionPill} py-1`}
          >
            <History className="h-3.5 w-3.5 text-violet-500 shrink-0" />
            <span>{labels.historyButton}</span>
            {historyCount > 0 && (
              <span className="font-mono text-[10px] text-text-faint tabular-nums">
                ({historyCount})
              </span>
            )}
          </button>

          <button
            type="button"
            aria-pressed={isAiPanelOpen}
            title={labels.aiPanelToggleTitle}
            onClick={() => setAiPanelOpen(!isAiPanelOpen)}
            className={isAiPanelOpen ? UI_TOKENS.button.actionPillActive : UI_TOKENS.button.actionPill}
          >
            <Sparkles
              className={`h-3.5 w-3.5 shrink-0 ${
                isAiPanelOpen ? 'text-violet-300 dark:text-violet-600' : 'text-violet-500'
              }`}
            />
            <span>{labels.aiPanelToggle}</span>
          </button>
        </div>
      </div>

      {/* 3-Column Studio Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Column: Rule-Based Controls */}
        {isRulesPanelOpen && (
          <ExportRulesSidebar
            opts={prefs.deterministicOptions}
            savedRecipes={prefs.savedRecipes}
            activeRecipeId={activeRecipe?.id ?? null}
            activeBuiltinRecipeId={activeBuiltinRecipeId}
            isRecipeModified={isRecipeModified}
            resolvedBlocks={resolvedBlocks}
            resolvedSubsections={resolvedSubsections}
            subStateOrderKeys={subStateOrderKeys}
            executionTags={executionTags}
            onSelectBuiltinRecipe={selectBuiltinRecipe}
            onSelectSavedRecipe={selectSavedRecipe}
            onResetRecipe={handleResetRecipe}
            onSaveNewRecipe={handleSaveNewRecipe}
            onUpdateActiveRecipe={handleUpdateActiveRecipe}
            onDeleteRecipe={handleDeleteRecipe}
            onUpdateOption={updateDeterministicOption}
            onUpdateBlockRule={updateBlockRule}
            onMoveBlock={moveBlock}
            onResetBlockPipeline={resetBlockPipeline}
            onUpdateExecutionSectionRule={updateExecutionSectionRule}
            onMoveExecutionSubsection={moveExecutionSubsection}
            onResetExecutionSubsections={resetExecutionSubsections}
            onMoveSubStateKey={moveSubStateKey}
            onUpdateInlineTagRule={updateInlineTagRule}
          />
        )}

        {/* Middle Column: Stage Viewer (Rule-Based | AI Rewrite | Source) */}
        <section
          aria-label={labels.previewHeading}
          className="flex-1 min-w-0 min-h-0 flex flex-col bg-surface overflow-hidden"
        >
          {/* Middle Stage Toolbar */}
          <div className="px-3.5 py-2 border-b border-border-subtle bg-surface-subtle/55 flex flex-wrap items-center justify-between gap-2 shrink-0">
            {/* Middle View Tabs */}
            <div
              role="tablist"
              aria-label={labels.middleTabsAria}
              className={UI_TOKENS.button.segmentedGroup}
            >
              <button
                type="button"
                role="tab"
                aria-selected={middleTab === 'rule_based'}
                onClick={() => setMiddleTab('rule_based')}
                className={
                  middleTab === 'rule_based'
                    ? UI_TOKENS.button.segmentedItemActive
                    : UI_TOKENS.button.segmentedItem
                }
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>{labels.middleTabRuleBased}</span>
                {manualDeterministicOverride !== null && (
                  <span className="rounded bg-amber-500/15 border border-amber-500/35 px-1 text-[9.5px] font-medium text-amber-600 dark:text-amber-400">
                    {labels.previewEditedBadge}
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={middleTab === 'ai_rewrite'}
                onClick={() => setMiddleTab('ai_rewrite')}
                className={
                  middleTab === 'ai_rewrite'
                    ? UI_TOKENS.button.segmentedItemActive
                    : UI_TOKENS.button.segmentedItem
                }
              >
                {isStreamingAi ? (
                  <Loader2 className="h-3.5 w-3.5 text-violet-500 animate-spin shrink-0" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-violet-500 shrink-0" />
                )}
                <span>{labels.middleTabAiRewrite}</span>
                {!isStreamingAi && aiOutputText.trim().length > 0 && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-violet-500 shrink-0"
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={middleTab === 'source'}
                onClick={() => setMiddleTab('source')}
                className={
                  middleTab === 'source'
                    ? UI_TOKENS.button.segmentedItemActive
                    : UI_TOKENS.button.segmentedItem
                }
              >
                <Code2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>{labels.middleTabSource}</span>
              </button>
            </div>

            {/* Right Controls for Active Middle Tab */}
            {middleTab === 'source' ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-text-muted tabular-nums">
                  {labels.sourceStatsLinesChars(sourceLineCount, rawText.length)}
                </span>
                <span className="rounded-md border border-border-main bg-surface px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                  {labels.sourceReadOnlyBadge}
                </span>
                <button
                  type="button"
                  disabled={isScriptEmpty}
                  onClick={() => void handleCopySourceText()}
                  className={`${UI_TOKENS.button.actionPill} py-1 disabled:opacity-45 disabled:cursor-not-allowed`}
                >
                  {copiedTarget === 'source' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span>{labels.copiedButton}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span>{labels.copySourceButton}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onSwitchToSource}
                  className={`${UI_TOKENS.button.primary} py-1 px-2.5 inline-flex items-center gap-1`}
                >
                  <span>{labels.editInSourceButton}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {/* Raw | Markdown Toggle */}
                <div
                  role="group"
                  aria-label={labels.formatGroupAria}
                  className={UI_TOKENS.button.segmentedGroup}
                >
                  <button
                    type="button"
                    aria-pressed={previewFormat === 'raw'}
                    onClick={() => setPreviewFormat('raw')}
                    className={
                      previewFormat === 'raw'
                        ? UI_TOKENS.button.segmentedItemActive
                        : UI_TOKENS.button.segmentedItem
                    }
                  >
                    <FileText className="h-3 w-3 shrink-0" />
                    <span>{labels.formatRaw}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={previewFormat === 'markdown'}
                    onClick={() => setPreviewFormat('markdown')}
                    className={
                      previewFormat === 'markdown'
                        ? UI_TOKENS.button.segmentedItemActive
                        : UI_TOKENS.button.segmentedItem
                    }
                  >
                    <Eye className="h-3 w-3 shrink-0" />
                    <span>{labels.formatMarkdown}</span>
                  </button>
                </div>

                {/* Live Stats */}
                <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-mono text-text-muted tabular-nums">
                  <span>{labels.statsChars(activePromptStats.chars)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{labels.statsWords(activePromptStats.words)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{labels.statsTokens(activePromptStats.approxTokens)}</span>
                  {activePromptStats.shotCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{labels.statsShots(activePromptStats.shotCount)}</span>
                    </>
                  )}
                </div>

                {middleTab === 'rule_based' && manualDeterministicOverride !== null && (
                  <button
                    type="button"
                    onClick={() => setManualDeterministicOverride(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface px-2 py-1 text-[11px] font-medium text-text-body hover:bg-surface-subtle hover:text-text-main cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{labels.resetPreviewButton}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isPromptActionDisabled}
                  onClick={handleDownloadPrompt}
                  className={`${UI_TOKENS.button.actionPill} py-1 disabled:opacity-45 disabled:cursor-not-allowed`}
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{labels.downloadButton}</span>
                </button>

                <button
                  type="button"
                  disabled={isPromptActionDisabled}
                  onClick={() => void handleCopyActivePrompt()}
                  className={`${UI_TOKENS.button.primary} py-1 px-3 inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed`}
                >
                  {copiedTarget === 'prompt' ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0" />
                      <span>{labels.copiedButton}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      <span>{labels.copyButton}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Middle Stage Body */}
          {middleTab === 'rule_based' ? (
            <div className="flex-1 min-h-0 p-4 flex flex-col overflow-hidden">
              {isScriptEmpty ? (
                <div className="flex-1 rounded-2xl border border-dashed border-border-main bg-surface-subtle/40 flex items-center justify-center p-6 text-center text-xs text-text-muted">
                  {labels.emptyScriptHint}
                </div>
              ) : previewFormat === 'raw' ? (
                <textarea
                  aria-label={labels.previewAria}
                  data-native-undo="true"
                  value={ruleBasedSourceText}
                  onChange={(e) => setManualDeterministicOverride(e.target.value)}
                  className="flex-1 min-h-0 w-full rounded-2xl border border-border-main bg-app p-4 text-sm leading-relaxed text-text-main placeholder-text-placeholder focus:outline-none focus:ring-1 focus:ring-border-main resize-none font-sans overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll"
                />
              ) : (
                <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-border-main bg-app overflow-hidden">
                  <div className="px-4 py-1.5 border-b border-border-subtle bg-surface-subtle/60 flex items-center justify-between gap-2 shrink-0">
                    <span className="text-[11px] text-text-muted">{labels.markdownPreviewHint}</span>
                    <button
                      type="button"
                      onClick={() => setPreviewFormat('raw')}
                      className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                    >
                      {labels.editRawButton}
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll p-5 text-sm leading-relaxed">
                    <MarkdownContent content={ruleBasedSourceText} />
                  </div>
                </div>
              )}
            </div>
          ) : middleTab === 'ai_rewrite' ? (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* Collapsible Input-to-Send Transparency Card */}
              <div className="px-4 pt-3 shrink-0">
                <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 overflow-hidden">
                  <div className="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-surface-subtle/70 transition-colors">
                    <button
                      type="button"
                      aria-expanded={showAiInputPreview}
                      onClick={() => setShowAiInputPreview((prev) => !prev)}
                      className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer select-none"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-text-faint shrink-0 transition-transform duration-150 ${
                          showAiInputPreview ? '' : '-rotate-90'
                        }`}
                      />
                      <span className={`${UI_TOKENS.input.labelMini} whitespace-nowrap`}>
                        {labels.aiInputDisclosureHeading}
                      </span>
                      <span className="text-[11px] font-mono text-text-muted truncate">
                        {labels.aiInputMeta(
                          labels.aiSourceOptions[prefs.aiSourceMode],
                          aiPromptPreview.input.trim().length,
                          prefs.aiSourceMode === 'rule_based' &&
                            manualDeterministicOverride !== null
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMiddleTab(prefs.aiSourceMode === 'rule_based' ? 'rule_based' : 'source')
                      }
                      className="text-[10.5px] font-medium text-violet-600 dark:text-violet-400 hover:underline shrink-0 cursor-pointer"
                    >
                      {prefs.aiSourceMode === 'rule_based'
                        ? labels.aiSourceFocusRuleBased
                        : labels.aiSourceFocusSource}
                    </button>
                  </div>
                  {showAiInputPreview && (
                    <div className="px-3 py-2 border-t border-border-subtle bg-app/60 max-h-44 overflow-y-auto auteur-pane-scroll">
                      {aiPromptPreview.input.trim().length > 0 ? (
                        <pre className="whitespace-pre-wrap break-words text-[11px] font-mono leading-relaxed text-text-body">
                          {aiPromptPreview.input}
                        </pre>
                      ) : (
                        <p className="text-[11px] italic text-text-faint">
                          {labels.aiInputEmptyPreview}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Generation Status + Thinking Disclosure */}
              {(isStreamingAi || aiLastRunMeta || aiThoughtSummary.trim().length > 0) && (
                <div className="px-4 pt-3 space-y-2 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {isStreamingAi ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-violet-500">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>
                          {aiOutputText.length === 0
                            ? labels.aiThinkingStatus(`${(aiElapsedMs / 1000).toFixed(1)}s`)
                            : labels.aiWritingStatus(`${(aiElapsedMs / 1000).toFixed(1)}s`)}
                        </span>
                      </span>
                    ) : (
                      aiLastRunMeta && (
                        <span className="font-mono text-text-muted">
                          {labels.aiRunTelemetry(
                            GEMINI_4_EXPORT_MODEL_OPTIONS.find((m) => m.id === aiLastRunMeta.model)
                              ?.shortLabel ?? aiLastRunMeta.model,
                            REASONING_LEVEL_OPTIONS.find(
                              (r) => r.id === aiLastRunMeta.reasoningLevel
                            )?.label ?? aiLastRunMeta.reasoningLevel,
                            `${(aiLastRunMeta.durationMs / 1000).toFixed(1)}s`,
                            aiLastRunMeta.costText
                          )}
                        </span>
                      )
                    )}
                  </div>

                  {(isStreamingAi || aiThoughtSummary.trim().length > 0) && (
                    <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={isAiThoughtOpen}
                        onClick={() => setAiThoughtOpenOverride(!isAiThoughtOpen)}
                        className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-surface-subtle/70 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-text-body">
                          {isStreamingAi ? (
                            <Loader2 className="h-3 w-3 shrink-0 animate-spin text-violet-500" />
                          ) : (
                            <Brain className="h-3 w-3 shrink-0 text-violet-500" />
                          )}
                          <span
                            className={`truncate ${
                              isStreamingAi ? 'animate-pulse text-text-main' : ''
                            }`}
                          >
                            {isStreamingAi
                              ? aiOutputText.length === 0
                                ? labels.aiThinkingPanelRunning(
                                    `${(aiElapsedMs / 1000).toFixed(1)}s`
                                  )
                                : labels.aiThinkingPanelWriting(
                                    `${(aiElapsedMs / 1000).toFixed(1)}s`
                                  )
                              : labels.aiThinkingPanelDone(
                                  aiLastRunMeta
                                    ? `${(aiLastRunMeta.durationMs / 1000).toFixed(1)}s`
                                    : undefined
                                )}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-text-faint shrink-0 transition-transform duration-150 ${
                            isAiThoughtOpen ? '' : '-rotate-90'
                          }`}
                        />
                      </button>
                      {isAiThoughtOpen && (
                        <div
                          ref={aiThoughtBodyRef}
                          onScroll={(event) => {
                            aiThoughtStickyRef.current = isNearScrollBottom(event.currentTarget);
                          }}
                          className="px-3 py-2 border-t border-border-subtle max-h-40 overflow-y-auto auteur-pane-scroll text-xs text-text-muted"
                        >
                          {aiThoughtSummary.trim().length > 0 ? (
                            <MarkdownContent content={aiThoughtSummary} compact />
                          ) : (
                            <p className="text-[11px] italic text-text-faint animate-pulse">
                              {labels.aiThinkingWaitingPlaceholder}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* AI Rewrite Output Canvas */}
              <div className="flex-1 min-h-0 p-4 flex flex-col overflow-hidden">
                {!isStreamingAi && aiOutputText.length === 0 ? (
                  <div className="flex-1 rounded-2xl border border-dashed border-border-main bg-surface-subtle/40 flex flex-col items-center justify-center p-6 text-center gap-3">
                    <div className="h-10 w-10 rounded-2xl bg-violet-500/12 border border-violet-500/25 flex items-center justify-center text-violet-500">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="space-y-1 max-w-md">
                      <p className="text-xs font-semibold text-text-main">
                        {labels.aiEmptyStageTitle}
                      </p>
                      <p className="text-xs text-text-muted leading-relaxed">
                        {labels.aiEmptyPreviewHint}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {!isAiPanelOpen && (
                        <button
                          type="button"
                          onClick={() => setAiPanelOpen(true)}
                          className={`${UI_TOKENS.button.primary} inline-flex items-center gap-1.5`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{labels.openAiRewriteButton}</span>
                        </button>
                      )}
                      {historyCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowHistoryModal(true)}
                          className={`${UI_TOKENS.button.secondary} inline-flex items-center gap-1.5`}
                        >
                          <History className="h-3.5 w-3.5 text-violet-500" />
                          <span>{labels.browseHistoryButton(historyCount)}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : previewFormat === 'raw' || isStreamingAi ? (
                  <textarea
                    aria-label={labels.previewAria}
                    data-native-undo="true"
                    value={aiOutputText}
                    onChange={(e) => setAiOutputText(e.target.value)}
                    placeholder={isStreamingAi ? labels.aiStreamingPlaceholder : labels.aiEmptyPreviewHint}
                    className="flex-1 min-h-0 w-full rounded-2xl border border-border-main bg-app p-4 text-sm leading-relaxed text-text-main placeholder-text-placeholder focus:outline-none focus:ring-1 focus:ring-border-main resize-none font-sans overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll"
                  />
                ) : (
                  <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-border-main bg-app overflow-hidden">
                    <div className="px-4 py-1.5 border-b border-border-subtle bg-surface-subtle/60 flex items-center justify-between gap-2 shrink-0">
                      <span className="text-[11px] text-text-muted">{labels.markdownPreviewHint}</span>
                      <button
                        type="button"
                        onClick={() => setPreviewFormat('raw')}
                        className="text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer shrink-0"
                      >
                        {labels.editRawButton}
                      </button>
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll p-5 text-sm leading-relaxed">
                      <MarkdownContent content={aiOutputText} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Read-Only Canonical Auteur Source (Same presentation as Source View) */
            <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll p-4 sm:p-6 bg-app/35">
              {isScriptEmpty ? (
                <div className="h-full min-h-[260px] rounded-2xl border border-dashed border-border-main bg-surface-subtle/40 flex items-center justify-center p-6 text-center text-xs text-text-muted">
                  {labels.sourceEmptyHint}
                </div>
              ) : (
                <div className="max-w-[820px] mx-auto w-full rounded-lg border border-border-main bg-surface p-4 shadow-2xs">
                  <LiveHighlightedEditor
                    value={rawText}
                    onChange={NOOP}
                    mode="source"
                    aestheticTokens={aestheticTokens}
                    readOnly={true}
                    minHeightClass="min-h-[420px]"
                    ariaLabel={labels.sourcePreviewAria}
                  />
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Column: Optional AI Rewrite Controls Sidebar */}
        {isAiPanelOpen && (
          <ExportAiSidebar
            hasApiKey={hasApiKey}
            onOpenAiSidebar={onOpenAiSidebar}
            savedAiPresets={prefs.savedAiPresets}
            activeAiPresetId={activeAiPreset?.id ?? null}
            activeBuiltinPresetId={prefs.aiPresetId}
            isAiPresetModified={isAiPresetModified}
            aiSourceMode={prefs.aiSourceMode}
            ruleBasedChars={ruleBasedSourceText.trim().length}
            isRuleBasedEdited={manualDeterministicOverride !== null}
            fullScriptChars={rawText.trim().length}
            isAiSourceEmpty={isAiSourceEmpty}
            isScriptEmpty={isScriptEmpty}
            middleTab={middleTab}
            onFocusMiddleTab={setMiddleTab}
            aiRewriteInstructions={prefs.aiRewriteInstructions}
            isAiRewriteCustomized={isAiRewriteCustomized}
            aiSystemContext={prefs.aiSystemContext}
            isAiSystemContextCustomized={isAiSystemContextCustomized}
            aiModel={prefs.aiModel}
            aiReasoningLevel={prefs.aiReasoningLevel}
            isAiModelDefault={isAiModelDefault}
            activeModelPricing={activeModelPricing}
            aiError={aiError}
            isStreamingAi={isStreamingAi}
            hasAiOutput={aiOutputText.length > 0}
            onSelectBuiltinPreset={selectBuiltinAiPreset}
            onSelectSavedPreset={selectSavedAiPreset}
            onResetAiPreset={handleResetAiPreset}
            onSaveNewAiPreset={handleSaveNewAiPreset}
            onUpdateActiveAiPreset={handleUpdateActiveAiPreset}
            onDeleteAiPreset={handleDeleteAiPreset}
            onChangeSourceMode={handleChangeAiSourceMode}
            onChangeRewriteInstructions={(value) =>
              setPrefs((prev) => ({...prev, aiRewriteInstructions: value}))
            }
            onResetRewriteInstructions={() =>
              setPrefs((prev) => ({
                ...prev,
                aiRewriteInstructions: defaultRewriteForPreset,
              }))
            }
            onChangeSystemContext={(value) =>
              setPrefs((prev) => ({...prev, aiSystemContext: value}))
            }
            onResetSystemContext={() =>
              setPrefs((prev) => ({
                ...prev,
                aiSystemContext: buildDefaultAiSystemContext(prev.aiSourceMode),
              }))
            }
            onChangeModel={(model) =>
              setPrefs((prev) => ({
                ...prev,
                aiModel: model,
                aiReasoningLevel: clampReasoningLevelForModel(model, prev.aiReasoningLevel),
              }))
            }
            onChangeReasoningLevel={(level) =>
              setPrefs((prev) => ({...prev, aiReasoningLevel: level}))
            }
            onResetModelDefaults={() =>
              setPrefs((prev) => ({
                ...prev,
                aiModel: DEFAULT_GEMINI_MODEL,
                aiReasoningLevel: DEFAULT_REASONING_LEVEL,
              }))
            }
            onRunAiRewrite={handleStartAiRewrite}
            onStopAiRewrite={stopAiRewrite}
          />
        )}
      </div>

      {/* Nested Modals */}
      <PromptExportImportModal
        isOpen={showPackImportModal}
        currentPrefs={prefs}
        onExportCurrentBackup={handleExportPack}
        onApplyImport={(nextPrefs) => {
          setManualDeterministicOverride(null);
          setPrefs(nextPrefs);
        }}
        onClose={() => setShowPackImportModal(false)}
      />

      <PromptExportHistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        currentScriptSessionKey={scriptSessionKey.trim() || 'standalone'}
        prefs={prefs}
        refreshNonce={historyRefreshNonce}
        onSaveOrReplacePreset={(options) => {
          const outcome = upsertSavedAiExportPresetFromHistory(prefs, options);
          if (!outcome) return null;
          setPrefs((prev) => upsertSavedAiExportPresetFromHistory(prev, options)?.prefs ?? prev);
          return outcome;
        }}
        onHistoryCountChange={setHistoryCount}
      />

      <ConfirmDialog
        request={confirmResetSavedRequest}
        onClose={() => setConfirmResetSavedRequest(null)}
      />
    </div>
  );
});
