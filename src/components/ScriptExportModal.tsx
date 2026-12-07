import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  DETERMINISTIC_EXPORT_PRESETS,
  computePromptExportStats,
  exportPromptDeterministic,
  getDeterministicExportPreset,
  type DeterministicExportOptions,
  type PromptAudioFormat,
  type PromptCameraFormat,
  type PromptDialogueFormat,
  type PromptExportLayout,
  type PromptExportPresetId,
  type PromptOnScreenTextFormat,
  type PromptReferenceMode,
  type PromptStagingMode,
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
  loadPromptExportPrefs,
  savePromptExportPrefs,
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

function optionsEqual(a: DeterministicExportOptions, b: DeterministicExportOptions): boolean {
  return (
    a.layout === b.layout &&
    a.stagingMode === b.stagingMode &&
    a.includeIntent === b.includeIntent &&
    a.dialogueFormat === b.dialogueFormat &&
    a.noSubtitlesGuard === b.noSubtitlesGuard &&
    a.cameraFormat === b.cameraFormat &&
    a.audioFormat === b.audioFormat &&
    a.onScreenTextFormat === b.onScreenTextFormat &&
    a.referenceMode === b.referenceMode &&
    a.expandAestheticTokens === b.expandAestheticTokens &&
    a.includeTimestamps === b.includeTimestamps
  );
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

  const deterministicResult = useMemo(
    () => exportPromptDeterministic(rawText, prefs.deterministicOptions),
    [rawText, prefs.deterministicOptions]
  );

  const activePreset = useMemo(
    () => getDeterministicExportPreset(prefs.deterministicPresetId),
    [prefs.deterministicPresetId]
  );

  const isPresetModified = useMemo(
    () => !optionsEqual(prefs.deterministicOptions, activePreset.options),
    [prefs.deterministicOptions, activePreset]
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
    setPrefs((prev) => ({
      ...prev,
      deterministicPresetId: presetId,
      deterministicOptions: {...preset.options},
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

  const handleResetPreset = () => {
    setManualDeterministicOverride(null);
    setPrefs((prev) => ({
      ...prev,
      deterministicOptions: {...activePreset.options},
    }));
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

  const handleDownloadPrompt = () => {
    if (!previewText.trim()) return;
    const suffix =
      prefs.activeTab === 'deterministic' ? prefs.deterministicPresetId : `ai-${prefs.aiPresetId}`;
    const file = buildPromptExportFile(sceneTitle, previewText, suffix);
    triggerTextFileDownload(file.filename, file.content, file.mimeType);
  };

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
      <div className="bg-surface w-full max-w-5xl h-[min(86vh,760px)] rounded-[2rem] shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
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

        {/* Body: Left Options / Right Live Preview */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[360px_1fr] divide-y md:divide-y-0 md:divide-x divide-border-subtle">
          {/* Left Pane: Mode & Controls */}
          <div className="min-h-0 overflow-y-auto auteur-pane-scroll p-4 space-y-4 bg-surface-subtle/40">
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

            {prefs.activeTab === 'deterministic' ? (
              <>
                {/* Presets */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={UI_TOKENS.input.labelMini}>{labels.presetsHeading}</span>
                    {isPresetModified && (
                      <button
                        type="button"
                        onClick={handleResetPreset}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{labels.resetPresetButton}</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {DETERMINISTIC_EXPORT_PRESETS.map((preset) => {
                      const isActive = prefs.deterministicPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => selectDeterministicPreset(preset.id)}
                          className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-surface border-emerald-500/45 shadow-2xs'
                              : 'bg-surface/60 border-border-subtle hover:bg-surface hover:border-border-main'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-text-main">
                              {preset.label}
                            </span>
                            {isActive && (
                              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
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

                {/* Modular Granular Controls */}
                <div className="space-y-3 pt-1 border-t border-border-subtle">
                  <span className={`block ${UI_TOKENS.input.labelMini}`}>
                    {labels.customOptionsHeading}
                  </span>

                  <SelectField
                    label={labels.layoutLabel}
                    value={prefs.deterministicOptions.layout}
                    onChange={(v) => updateDeterministicOption('layout', v as PromptExportLayout)}
                    options={labels.layoutOptions}
                  />
                  <SelectField
                    label={labels.stagingLabel}
                    value={prefs.deterministicOptions.stagingMode}
                    onChange={(v) =>
                      updateDeterministicOption('stagingMode', v as PromptStagingMode)
                    }
                    options={labels.stagingOptions}
                  />
                  <SelectField
                    label={labels.dialogueLabel}
                    value={prefs.deterministicOptions.dialogueFormat}
                    onChange={(v) =>
                      updateDeterministicOption('dialogueFormat', v as PromptDialogueFormat)
                    }
                    options={labels.dialogueOptions}
                  />
                  <SelectField
                    label={labels.cameraLabel}
                    value={prefs.deterministicOptions.cameraFormat}
                    onChange={(v) =>
                      updateDeterministicOption('cameraFormat', v as PromptCameraFormat)
                    }
                    options={labels.cameraOptions}
                  />
                  <SelectField
                    label={labels.audioLabel}
                    value={prefs.deterministicOptions.audioFormat}
                    onChange={(v) =>
                      updateDeterministicOption('audioFormat', v as PromptAudioFormat)
                    }
                    options={labels.audioOptions}
                  />
                  <SelectField
                    label={labels.onScreenTextLabel}
                    value={prefs.deterministicOptions.onScreenTextFormat}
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
                    value={prefs.deterministicOptions.referenceMode}
                    onChange={(v) =>
                      updateDeterministicOption('referenceMode', v as PromptReferenceMode)
                    }
                    options={labels.referenceOptions}
                  />

                  <div className="space-y-2 pt-1">
                    <CheckboxToggle
                      label={labels.toggleExpandTokens}
                      checked={prefs.deterministicOptions.expandAestheticTokens}
                      onChange={(checked) =>
                        updateDeterministicOption('expandAestheticTokens', checked)
                      }
                    />
                    <CheckboxToggle
                      label={labels.toggleIncludeTimestamps}
                      checked={prefs.deterministicOptions.includeTimestamps}
                      onChange={(checked) =>
                        updateDeterministicOption('includeTimestamps', checked)
                      }
                    />
                    <CheckboxToggle
                      label={labels.toggleNoSubtitlesGuard}
                      checked={prefs.deterministicOptions.noSubtitlesGuard}
                      disabled={prefs.deterministicOptions.dialogueFormat === 'omit'}
                      onChange={(checked) =>
                        updateDeterministicOption('noSubtitlesGuard', checked)
                      }
                    />
                    <CheckboxToggle
                      label={labels.toggleIncludeIntent}
                      checked={prefs.deterministicOptions.includeIntent}
                      disabled={prefs.deterministicOptions.stagingMode === 'execution_only'}
                      onChange={(checked) => updateDeterministicOption('includeIntent', checked)}
                    />
                  </div>
                </div>
              </>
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

          {/* Right Pane: Live Preview & Export Actions */}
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
                  className="flex-1 min-h-0 w-full rounded-2xl border border-border-main bg-app p-4 text-sm leading-relaxed text-text-main placeholder-text-placeholder focus:outline-none focus:ring-1 focus:ring-border-main resize-none font-sans"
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
