import {useState} from 'react';
import {AlertCircle, ArrowUpRight, ChevronDown, RotateCcw, Sparkles, Square} from 'lucide-react';
import {
  AI_EXPORT_STYLE_PRESETS,
  type AiExportSourceMode,
} from '../../services/geminiPromptExport.ts';
import type {GeminiModelPricing} from '../../ui/aiPricing.ts';
import type {GeminiModelId, ReasoningLevel} from '../../ui/aiSettings.ts';
import {
  getSelectableGeminiModelOption,
  isReasoningLevelSupportedByModel,
  REASONING_LEVEL_OPTIONS,
} from '../../ui/aiSettings.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  LEGACY_EXPORT_MODEL_OPTIONS,
  PRIMARY_EXPORT_MODEL_OPTIONS,
  type ExportMiddleTab,
  type SavedAiExportPreset,
} from '../../ui/promptExportPrefs.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {SavedCollectionDock} from './ExportSharedControls.tsx';

export interface ExportAiSidebarProps {
  hasApiKey: boolean;
  onOpenAiSidebar?: () => void;
  savedAiPresets: readonly SavedAiExportPreset[];
  activeAiPresetId: string | null;
  activeBuiltinPresetId: string;
  isAiPresetModified: boolean;
  aiSourceMode: AiExportSourceMode;
  ruleBasedChars: number;
  isRuleBasedEdited: boolean;
  fullScriptChars: number;
  isAiSourceEmpty: boolean;
  isScriptEmpty: boolean;
  middleTab: ExportMiddleTab;
  onFocusMiddleTab: (tab: ExportMiddleTab) => void;
  aiRewriteInstructions: string;
  isAiRewriteCustomized: boolean;
  aiSystemContext: string;
  isAiSystemContextCustomized: boolean;
  aiModel: GeminiModelId;
  aiReasoningLevel: ReasoningLevel;
  isAiModelDefault: boolean;
  activeModelPricing: GeminiModelPricing;
  aiError: string | null;
  isStreamingAi: boolean;
  hasAiOutput: boolean;
  onSelectBuiltinPreset: (presetId: string) => void;
  onSelectSavedPreset: (presetId: string) => void;
  onResetAiPreset: () => void;
  onSaveNewAiPreset: (name: string) => void;
  onUpdateActiveAiPreset: () => void;
  onDeleteAiPreset: (presetId: string) => void;
  onChangeSourceMode: (mode: AiExportSourceMode) => void;
  onChangeRewriteInstructions: (value: string) => void;
  onResetRewriteInstructions: () => void;
  onChangeSystemContext: (value: string) => void;
  onResetSystemContext: () => void;
  onChangeModel: (model: GeminiModelId) => void;
  onChangeReasoningLevel: (level: ReasoningLevel) => void;
  onResetModelDefaults: () => void;
  onRunAiRewrite: () => void;
  onStopAiRewrite: () => void;
}

export function ExportAiSidebar({
  hasApiKey,
  onOpenAiSidebar,
  savedAiPresets,
  activeAiPresetId,
  activeBuiltinPresetId,
  isAiPresetModified,
  aiSourceMode,
  ruleBasedChars,
  isRuleBasedEdited,
  fullScriptChars,
  isAiSourceEmpty,
  isScriptEmpty,
  middleTab,
  onFocusMiddleTab,
  aiRewriteInstructions,
  isAiRewriteCustomized,
  aiSystemContext,
  isAiSystemContextCustomized,
  aiModel,
  aiReasoningLevel,
  isAiModelDefault,
  activeModelPricing,
  aiError,
  isStreamingAi,
  hasAiOutput,
  onSelectBuiltinPreset,
  onSelectSavedPreset,
  onResetAiPreset,
  onSaveNewAiPreset,
  onUpdateActiveAiPreset,
  onDeleteAiPreset,
  onChangeSourceMode,
  onChangeRewriteInstructions,
  onResetRewriteInstructions,
  onChangeSystemContext,
  onResetSystemContext,
  onChangeModel,
  onChangeReasoningLevel,
  onResetModelDefaults,
  onRunAiRewrite,
  onStopAiRewrite,
}: ExportAiSidebarProps) {
  const labels = UI_LABELS.exportModal;
  const [showAiSystemEditor, setShowAiSystemEditor] = useState(false);
  const [isSavingAiPreset, setIsSavingAiPreset] = useState(false);
  const [aiPresetNameDraft, setAiPresetNameDraft] = useState('');
  const [confirmDeleteAiPresetId, setConfirmDeleteAiPresetId] = useState<string | null>(null);

  const mappedMiddleTab: ExportMiddleTab =
    aiSourceMode === 'rule_based' ? 'rule_based' : 'source';
  const isMappedTabActiveInMiddle = middleTab === mappedMiddleTab;

  return (
    <aside
      aria-label={labels.tabAi}
      className="w-full max-h-[40dvh] lg:max-h-none lg:w-[344px] xl:w-[376px] shrink-0 min-h-0 flex flex-col border-t lg:border-t-0 lg:border-l border-border-main bg-surface-subtle/40"
    >
      {/* Pinned Presets Dock */}
      <div className="shrink-0 border-b border-border-subtle bg-surface-subtle/90 px-3.5 py-2.5">
        <SavedCollectionDock
          accent="violet"
          heading={labels.aiPresetsHeading}
          builtinItems={AI_EXPORT_STYLE_PRESETS.map((preset) => ({
            id: preset.id,
            name: preset.label,
            title: preset.description,
          }))}
          activeBuiltinId={activeAiPresetId ? null : activeBuiltinPresetId}
          onSelectBuiltin={(id) => {
            setConfirmDeleteAiPresetId(null);
            onSelectBuiltinPreset(id);
          }}
          saveButtonLabel={labels.saveRecipeButton}
          savePlaceholder={labels.saveAiPresetPlaceholder}
          saveConfirmLabel={labels.saveRecipeConfirm}
          saveCancelLabel={labels.saveRecipeCancel}
          resetButtonLabel={labels.resetPresetButton}
          updateButtonLabel={labels.updateRecipeButton}
          deleteConfirmYes={labels.deleteRecipeYes}
          deleteConfirmNo={labels.deleteRecipeNo}
          deleteItemAria={labels.deleteAiPresetAria}
          items={savedAiPresets}
          activeId={activeAiPresetId}
          isModified={isAiPresetModified}
          isSaving={isSavingAiPreset}
          nameDraft={aiPresetNameDraft}
          confirmDeleteId={confirmDeleteAiPresetId}
          onStartSave={() => setIsSavingAiPreset(true)}
          onChangeDraft={setAiPresetNameDraft}
          onCancelSave={() => {
            setIsSavingAiPreset(false);
            setAiPresetNameDraft('');
          }}
          onConfirmSave={() => {
            if (!aiPresetNameDraft.trim()) return;
            onSaveNewAiPreset(aiPresetNameDraft);
            setAiPresetNameDraft('');
            setIsSavingAiPreset(false);
          }}
          onSelectItem={(id) => {
            setConfirmDeleteAiPresetId(null);
            onSelectSavedPreset(id);
          }}
          onReset={onResetAiPreset}
          onUpdateActive={onUpdateActiveAiPreset}
          onRequestDelete={setConfirmDeleteAiPresetId}
          onConfirmDelete={(id) => {
            onDeleteAiPreset(id);
            setConfirmDeleteAiPresetId(null);
          }}
        />
      </div>

      {/* Scrollable AI Rewrite Controls */}
      <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll px-3.5 py-2.5 space-y-2.5">
        {!hasApiKey && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 space-y-1.5">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <p className="text-[11px] font-semibold text-text-main">
                  {labels.aiMissingKeyTitle}
                </p>
                <p className="text-[10px] text-text-muted leading-snug">
                  {labels.aiMissingKeyBody}
                </p>
              </div>
            </div>
            {onOpenAiSidebar && (
              <button
                type="button"
                onClick={onOpenAiSidebar}
                className={`${UI_TOKENS.button.secondary} py-1 text-[11px]`}
              >
                {labels.aiOpenSettingsButton}
              </button>
            )}
          </div>
        )}

        {/* 1. Input Source + Stage Focus Link */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className={UI_TOKENS.input.labelMini}>{labels.aiSourceHeading}</span>
            <span className="text-[10px] font-mono text-text-muted truncate">
              {aiSourceMode === 'rule_based'
                ? labels.aiSourceStatusRuleBased(ruleBasedChars, isRuleBasedEdited)
                : labels.aiSourceStatusFullScript(fullScriptChars)}
            </span>
          </div>

          <div className="grid grid-cols-2 rounded-xl border border-border-main bg-surface p-0.5 gap-0.5">
            {(['rule_based', 'full_script'] as AiExportSourceMode[]).map((mode) => {
              const active = aiSourceMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeSourceMode(mode)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-violet-500/15 text-text-main font-semibold border border-violet-500/35'
                      : 'text-text-muted hover:text-text-main border border-transparent'
                  }`}
                >
                  {labels.aiSourceOptions[mode]}
                </button>
              );
            })}
          </div>

          {/* Middle Column Focus Sync Pill */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            {isMappedTabActiveInMiddle ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  {labels.aiSourceActiveInStage} ·{' '}
                  {aiSourceMode === 'rule_based'
                    ? labels.middleTabRuleBased
                    : labels.middleTabSource}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onFocusMiddleTab(mappedMiddleTab)}
                className="inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface px-2 py-0.5 text-[10.5px] font-medium text-violet-600 dark:text-violet-400 hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <span>
                  {aiSourceMode === 'rule_based'
                    ? labels.aiSourceFocusRuleBased
                    : labels.aiSourceFocusSource}
                </span>
                <ArrowUpRight className="h-3 w-3 shrink-0" />
              </button>
            )}
          </div>

          {aiSourceMode === 'rule_based' && isAiSourceEmpty && !isScriptEmpty && (
            <p className="text-[10px] text-amber-600 dark:text-amber-400 leading-snug">
              {labels.aiRuleBasedEmptyHint}
            </p>
          )}
        </div>

        {/* 2. Collapsible Editable System Instruction */}
        <div className="rounded-xl border border-border-subtle bg-surface/50 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-surface-subtle/90 hover:bg-surface-subtle transition-colors">
            <button
              type="button"
              aria-expanded={showAiSystemEditor}
              onClick={() => setShowAiSystemEditor((prev) => !prev)}
              className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer select-none"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 text-text-faint transition-transform duration-150 shrink-0 ${
                  showAiSystemEditor ? '' : '-rotate-90'
                }`}
              />
              <span className={`${UI_TOKENS.input.labelMini} whitespace-nowrap truncate`}>
                {labels.aiSystemInstructionLabel}
              </span>
              {isAiSystemContextCustomized && (
                <span className="rounded-md bg-violet-500/12 border border-violet-500/30 px-1.5 py-0.2 text-[10px] font-medium text-violet-600 dark:text-violet-400">
                  {labels.aiSystemEditedBadge}
                </span>
              )}
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-mono text-text-faint">
                {labels.aiSystemChars(aiSystemContext.length)}
              </span>
              {isAiSystemContextCustomized && (
                <button
                  type="button"
                  onClick={onResetSystemContext}
                  className="text-[10px] font-medium text-text-muted hover:text-text-main cursor-pointer"
                >
                  {labels.aiSystemResetButton}
                </button>
              )}
            </div>
          </div>
          {showAiSystemEditor && (
            <div className="p-2 border-t border-border-subtle space-y-1 bg-surface/70">
              <p className="text-[10px] text-text-muted">{labels.aiSystemCombinedHint}</p>
              <textarea
                rows={5}
                data-native-undo="true"
                value={aiSystemContext}
                onChange={(e) => onChangeSystemContext(e.target.value)}
                placeholder={labels.aiSystemPlaceholder}
                className={`${UI_TOKENS.input.field} font-mono text-[10px] leading-relaxed resize-y min-h-[92px]`}
              />
            </div>
          )}
        </div>

        {/* 3. Editable Rewrite Instructions */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <label className={`block ${UI_TOKENS.input.labelMini}`}>
                {labels.aiRewriteLabel}
              </label>
              {isAiRewriteCustomized && (
                <span className="rounded-md bg-violet-500/12 border border-violet-500/30 px-1.5 py-0.2 text-[10px] font-medium text-violet-600 dark:text-violet-400">
                  {labels.aiRewriteEditedBadge}
                </span>
              )}
            </div>
            {isAiRewriteCustomized && (
              <button
                type="button"
                onClick={onResetRewriteInstructions}
                className="text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer shrink-0"
              >
                {labels.aiRewriteResetButton}
              </button>
            )}
          </div>
          <textarea
            rows={5}
            data-native-undo="true"
            value={aiRewriteInstructions}
            onChange={(e) => onChangeRewriteInstructions(e.target.value)}
            placeholder={labels.aiRewritePlaceholder}
            className={`${UI_TOKENS.input.field} py-1.5 text-xs leading-snug resize-y min-h-[112px] auteur-pane-scroll`}
          />
        </div>
      </div>

      {/* Pinned Model + Thinking + Action Dock */}
      <div className="px-3.5 py-2.5 border-t border-border-subtle bg-surface-subtle/85 shrink-0 space-y-2">
        {aiError && (
          <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-2 text-[11px] text-red-600 dark:text-red-400 flex items-start gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className={UI_TOKENS.input.labelMini}>{labels.aiModelLabel}</span>
            {!isAiModelDefault && (
              <button
                type="button"
                onClick={onResetModelDefaults}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-text-muted hover:text-text-main cursor-pointer"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>{labels.aiModelResetButton}</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 rounded-xl border border-border-main bg-surface p-0.5 gap-0.5">
            {PRIMARY_EXPORT_MODEL_OPTIONS.map((modelOpt) => {
              const active = aiModel === modelOpt.id;
              return (
                <button
                  key={modelOpt.id}
                  type="button"
                  onClick={() => onChangeModel(modelOpt.id)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer truncate ${
                    active
                      ? 'bg-violet-500/15 text-text-main font-semibold border border-violet-500/35'
                      : 'text-text-muted hover:text-text-main border border-transparent'
                  }`}
                >
                  {modelOpt.shortLabel}
                </button>
              );
            })}
          </div>
          {LEGACY_EXPORT_MODEL_OPTIONS.length > 0 && (
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="text-[9.5px] font-medium uppercase tracking-wider text-text-faint shrink-0">
                {UI_LABELS.ai.settingsModal.legacyModelLabel}
              </span>
              <div className="flex flex-wrap gap-1">
                {LEGACY_EXPORT_MODEL_OPTIONS.map((modelOpt) => {
                  const active = aiModel === modelOpt.id;
                  return (
                    <button
                      key={modelOpt.id}
                      type="button"
                      onClick={() => onChangeModel(modelOpt.id)}
                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-violet-500/15 text-text-main font-semibold border border-violet-500/35'
                          : 'border border-border-subtle bg-surface-subtle/40 text-text-muted hover:text-text-main'
                      }`}
                    >
                      {modelOpt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <span className={UI_TOKENS.input.labelMini}>
            {labels.aiReasoningLabel}
          </span>
          <div className="grid grid-cols-5 rounded-xl border border-border-main bg-surface p-0.5 gap-0.5">
            {REASONING_LEVEL_OPTIONS.map((lvl) => {
              const supported = isReasoningLevelSupportedByModel(aiModel, lvl.id);
              const active = supported && aiReasoningLevel === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  disabled={!supported}
                  title={
                    supported
                      ? lvl.description
                      : UI_LABELS.ai.settingsModal.reasoningUnsupportedHint(
                          lvl.label,
                          getSelectableGeminiModelOption(aiModel).label
                        )
                  }
                  onClick={() => {
                    if (!supported) return;
                    onChangeReasoningLevel(lvl.id);
                  }}
                  className={`px-1 py-0.5 rounded-lg text-[10.5px] font-medium transition-colors truncate ${
                    active
                      ? 'bg-violet-500/15 text-text-main font-semibold border border-violet-500/35 cursor-pointer'
                      : supported
                        ? 'text-text-muted hover:text-text-main border border-transparent cursor-pointer'
                        : 'text-text-faint/50 border border-transparent opacity-40 cursor-not-allowed'
                  }`}
                >
                  {lvl.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[10px] font-mono text-text-muted">
          {labels.aiModelRateNote(
            `$${activeModelPricing.inputPer1M.toFixed(2)}`,
            `$${activeModelPricing.outputPer1M.toFixed(2)}`,
            activeModelPricing.isPromoRate
          )}
        </p>

        {isStreamingAi ? (
          <button
            type="button"
            onClick={onStopAiRewrite}
            className={`${UI_TOKENS.button.secondary} py-1.5 w-full inline-flex items-center justify-center gap-2`}
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>{labels.aiStopButton}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!hasApiKey || isAiSourceEmpty}
            onClick={onRunAiRewrite}
            className={`${UI_TOKENS.button.primary} py-1.5 w-full inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{hasAiOutput ? labels.aiRegenerateButton : labels.aiRewriteButton}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
