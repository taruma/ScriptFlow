import {useState} from 'react';
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp} from 'lucide-react';
import type {
  DeterministicExportOptions,
  ExecutionSubsectionRule,
  ExecutionTagInfo,
  InlineTagExportRule,
  MacroBlockExportRule,
  PromptAestheticStyle,
  PromptAudioFormat,
  PromptCameraFormat,
  PromptDialogueFormat,
  PromptExecutionDimensionMode,
  PromptExecutionSubHeaderStyle,
  PromptExportLayout,
  PromptInlineTagStyle,
  PromptNumberingStyle,
  PromptOnScreenTextFormat,
  PromptReferenceMode,
  PromptSectionHeaderStyle,
  ResolvedExecutionSubsection,
  ResolvedExportBlock,
} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  BUILTIN_EXPORT_RECIPES,
  type BuiltinExportRecipeId,
  type SavedExportRecipe,
} from '../../ui/promptExportPrefs.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {
  CheckboxToggle,
  CollapsibleGroup,
  SavedCollectionDock,
  SelectField,
} from './ExportSharedControls.tsx';

export type ExportRuleSectionId =
  | 'pipeline'
  | 'executionLayout'
  | 'subStates'
  | 'continuity'
  | 'wrappers';

export interface ExportRulesSidebarProps {
  opts: DeterministicExportOptions;
  savedRecipes: readonly SavedExportRecipe[];
  activeRecipeId: string | null;
  activeBuiltinRecipeId: BuiltinExportRecipeId;
  isRecipeModified: boolean;
  resolvedBlocks: readonly ResolvedExportBlock[];
  resolvedSubsections: readonly ResolvedExecutionSubsection[];
  subStateOrderKeys: readonly string[];
  executionTags: readonly ExecutionTagInfo[];
  onSelectBuiltinRecipe: (recipeId: BuiltinExportRecipeId) => void;
  onSelectSavedRecipe: (recipeId: string) => void;
  onResetRecipe: () => void;
  onSaveNewRecipe: (name: string) => void;
  onUpdateActiveRecipe: () => void;
  onDeleteRecipe: (recipeId: string) => void;
  onUpdateOption: <K extends keyof DeterministicExportOptions>(
    key: K,
    value: DeterministicExportOptions[K]
  ) => void;
  onUpdateBlockRule: (sourceName: string, patch: Partial<MacroBlockExportRule>) => void;
  onMoveBlock: (index: number, delta: -1 | 1) => void;
  onResetBlockPipeline: () => void;
  onUpdateExecutionSectionRule: (
    sectionId: string,
    patch: Partial<ExecutionSubsectionRule>
  ) => void;
  onMoveExecutionSubsection: (index: number, delta: -1 | 1) => void;
  onResetExecutionSubsections: () => void;
  onMoveSubStateKey: (index: number, delta: -1 | 1) => void;
  onUpdateInlineTagRule: (tag: string, patch: Partial<InlineTagExportRule>) => void;
}

export function ExportRulesSidebar({
  opts,
  savedRecipes,
  activeRecipeId,
  activeBuiltinRecipeId,
  isRecipeModified,
  resolvedBlocks,
  resolvedSubsections,
  subStateOrderKeys,
  executionTags,
  onSelectBuiltinRecipe,
  onSelectSavedRecipe,
  onResetRecipe,
  onSaveNewRecipe,
  onUpdateActiveRecipe,
  onDeleteRecipe,
  onUpdateOption,
  onUpdateBlockRule,
  onMoveBlock,
  onResetBlockPipeline,
  onUpdateExecutionSectionRule,
  onMoveExecutionSubsection,
  onResetExecutionSubsections,
  onMoveSubStateKey,
  onUpdateInlineTagRule,
}: ExportRulesSidebarProps) {
  const labels = UI_LABELS.exportModal;
  const [openSection, setOpenSection] = useState<ExportRuleSectionId | null>('pipeline');
  const [isSavingRecipe, setIsSavingRecipe] = useState(false);
  const [recipeNameDraft, setRecipeNameDraft] = useState('');
  const [confirmDeleteRecipeId, setConfirmDeleteRecipeId] = useState<string | null>(null);

  return (
    <aside
      aria-label={labels.tabDeterministic}
      className="w-full max-h-[40dvh] lg:max-h-none lg:w-[336px] xl:w-[356px] shrink-0 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-border-main bg-surface-subtle/40"
    >
      {/* Pinned Recipes Dock */}
      <div className="shrink-0 border-b border-border-subtle bg-surface-subtle/90 px-3.5 py-2.5">
        <SavedCollectionDock
          accent="emerald"
          heading={labels.recipesHeading}
          builtinItems={BUILTIN_EXPORT_RECIPES.map((recipe) => ({
            id: recipe.id,
            name: recipe.label,
            title: recipe.description,
          }))}
          activeBuiltinId={activeRecipeId ? null : activeBuiltinRecipeId}
          onSelectBuiltin={(id) => {
            setConfirmDeleteRecipeId(null);
            onSelectBuiltinRecipe(id as BuiltinExportRecipeId);
          }}
          saveButtonLabel={labels.saveRecipeButton}
          savePlaceholder={labels.saveRecipePlaceholder}
          saveConfirmLabel={labels.saveRecipeConfirm}
          saveCancelLabel={labels.saveRecipeCancel}
          resetButtonLabel={labels.resetPresetButton}
          updateButtonLabel={labels.updateRecipeButton}
          deleteConfirmYes={labels.deleteRecipeYes}
          deleteConfirmNo={labels.deleteRecipeNo}
          deleteItemAria={labels.deleteRecipeAria}
          items={savedRecipes}
          activeId={activeRecipeId}
          isModified={isRecipeModified}
          isSaving={isSavingRecipe}
          nameDraft={recipeNameDraft}
          confirmDeleteId={confirmDeleteRecipeId}
          onStartSave={() => setIsSavingRecipe(true)}
          onChangeDraft={setRecipeNameDraft}
          onCancelSave={() => {
            setIsSavingRecipe(false);
            setRecipeNameDraft('');
          }}
          onConfirmSave={() => {
            if (!recipeNameDraft.trim()) return;
            onSaveNewRecipe(recipeNameDraft);
            setRecipeNameDraft('');
            setIsSavingRecipe(false);
          }}
          onSelectItem={(id) => {
            setConfirmDeleteRecipeId(null);
            onSelectSavedRecipe(id);
          }}
          onReset={onResetRecipe}
          onUpdateActive={onUpdateActiveRecipe}
          onRequestDelete={setConfirmDeleteRecipeId}
          onConfirmDelete={(id) => {
            onDeleteRecipe(id);
            setConfirmDeleteRecipeId(null);
          }}
        />
      </div>

      {/* Scrollable Rule Sections */}
      <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] auteur-pane-scroll px-3.5 py-2.5 space-y-2.5">
        {/* 1. Sections & Order */}
        <CollapsibleGroup
          title={labels.pipelineSectionHeading}
          isOpen={openSection === 'pipeline'}
          onToggle={() =>
            setOpenSection((prev) => (prev === 'pipeline' ? null : 'pipeline'))
          }
          trailingAction={
            <button
              type="button"
              onClick={onResetBlockPipeline}
              className="text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer shrink-0"
            >
              {labels.pipelineResetButton}
            </button>
          }
        >
          <SelectField
            label={labels.headerStyleLabel}
            value={opts.headerStyle}
            onChange={(v) => onUpdateOption('headerStyle', v as PromptSectionHeaderStyle)}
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
                            onUpdateBlockRule(block.sourceName, {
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
                              onUpdateBlockRule(block.sourceName, {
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
                          onClick={() => onMoveBlock(idx, -1)}
                          className="p-1 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === resolvedBlocks.length - 1}
                          aria-label={labels.blockMoveDownAria(block.sourceName)}
                          onClick={() => onMoveBlock(idx, 1)}
                          className="p-1 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {block.included && (
                      <input
                        type="text"
                        data-native-undo="true"
                        aria-label={labels.blockRenameAria(block.sourceName)}
                        value={renameVal}
                        onChange={(e) =>
                          onUpdateBlockRule(block.sourceName, {renameTo: e.target.value})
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

        {/* 2. Execution Layout & Order */}
        <CollapsibleGroup
          title={labels.executionLayoutSectionHeading}
          isOpen={openSection === 'executionLayout'}
          onToggle={() =>
            setOpenSection((prev) => (prev === 'executionLayout' ? null : 'executionLayout'))
          }
        >
          <SelectField
            label={labels.layoutLabel}
            value={opts.layout}
            onChange={(v) => onUpdateOption('layout', v as PromptExportLayout)}
            options={labels.layoutOptions}
          />
          <SelectField
            label={labels.dimensionModeLabel}
            value={opts.dimensionMode}
            onChange={(v) => onUpdateOption('dimensionMode', v as PromptExecutionDimensionMode)}
            options={labels.dimensionModeOptions}
          />

          {opts.dimensionMode === 'separated_subsections' ? (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 p-2.5 space-y-2">
              <SelectField
                label={labels.executionSubHeaderStyleLabel}
                value={opts.executionSubHeaderStyle}
                onChange={(v) =>
                  onUpdateOption('executionSubHeaderStyle', v as PromptExecutionSubHeaderStyle)
                }
                options={labels.executionSubHeaderStyleOptions}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className={UI_TOKENS.input.labelMini}>
                  {labels.executionSubsectionsLabel}
                </span>
                <button
                  type="button"
                  onClick={onResetExecutionSubsections}
                  className="text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer shrink-0"
                >
                  {labels.executionSubsectionsReset}
                </button>
              </div>
              <div className="space-y-1.5">
                {resolvedSubsections.map((sub, idx) => {
                  const renameVal = opts.executionSectionRules[sub.id]?.renameTo ?? '';
                  return (
                    <div
                      key={sub.id}
                      className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
                        sub.included
                          ? 'bg-surface border-border-main'
                          : 'bg-surface/40 border-border-subtle opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sub.included}
                            aria-label={labels.subsectionIncludeAria(sub.defaultTitle)}
                            onChange={(e) =>
                              onUpdateExecutionSectionRule(sub.id, {
                                included: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer shrink-0"
                          />
                          <span className="text-[11px] font-medium text-text-main truncate">
                            {sub.defaultTitle}
                          </span>
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={labels.subsectionMoveUpAria(sub.defaultTitle)}
                            onClick={() => onMoveExecutionSubsection(idx, -1)}
                            className="p-1 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === resolvedSubsections.length - 1}
                            aria-label={labels.subsectionMoveDownAria(sub.defaultTitle)}
                            onClick={() => onMoveExecutionSubsection(idx, 1)}
                            className="p-1 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      {sub.included && (
                        <input
                          type="text"
                          data-native-undo="true"
                          aria-label={labels.subsectionRenameAria(sub.defaultTitle)}
                          value={renameVal}
                          onChange={(e) =>
                            onUpdateExecutionSectionRule(sub.id, {renameTo: e.target.value})
                          }
                          placeholder={`${labels.subsectionRenamePlaceholder} (${sub.defaultTitle})`}
                          className="w-full bg-surface-subtle border border-border-subtle rounded-lg px-2 py-1 text-[11px] text-text-main placeholder-text-placeholder focus:outline-none focus:border-border-main"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            subStateOrderKeys.length > 0 && (
              <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={UI_TOKENS.input.labelMini}>{labels.subStateOrderLabel}</span>
                  <button
                    type="button"
                    onClick={() => onUpdateOption('subStateOrder', [])}
                    className="text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer shrink-0"
                  >
                    {labels.subStateOrderReset}
                  </button>
                </div>
                <p className="text-[10px] text-text-muted">{labels.subStateOrderHint}</p>
                <div className="flex flex-wrap gap-1.5">
                  {subStateOrderKeys.map((key, idx) => (
                    <div
                      key={key}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-border-main bg-surface px-1.5 py-0.5 text-[10px] font-mono text-text-main"
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={labels.subStateMoveLeftAria(key)}
                        onClick={() => onMoveSubStateKey(idx, -1)}
                        className="p-0.5 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="h-2.5 w-2.5" />
                      </button>
                      <span className="px-1 font-semibold">{key}</span>
                      <button
                        type="button"
                        disabled={idx === subStateOrderKeys.length - 1}
                        aria-label={labels.subStateMoveRightAria(key)}
                        onClick={() => onMoveSubStateKey(idx, 1)}
                        className="p-0.5 rounded hover:bg-surface-subtle text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}

          <SelectField
            label={labels.numberingLabel}
            value={opts.numberingStyle}
            onChange={(v) => onUpdateOption('numberingStyle', v as PromptNumberingStyle)}
            options={labels.numberingOptions}
          />
          {opts.numberingStyle === 'custom' && (
            <label className="block space-y-1">
              <span className="block text-[11px] font-medium text-text-body">
                {labels.customNumberingPrefixLabel}
              </span>
              <input
                type="text"
                data-native-undo="true"
                aria-label={labels.customNumberingPrefixAria}
                value={opts.customNumberingPrefix}
                onChange={(e) => onUpdateOption('customNumberingPrefix', e.target.value)}
                placeholder={labels.customNumberingPrefixPlaceholder}
                className={`${UI_TOKENS.input.field} py-1 text-[11px] font-mono`}
              />
            </label>
          )}
        </CollapsibleGroup>

        {/* 3. Sub-State Groups */}
        <CollapsibleGroup
          title={labels.subStateGroupsSectionHeading}
          isOpen={openSection === 'subStates'}
          onToggle={() =>
            setOpenSection((prev) => (prev === 'subStates' ? null : 'subStates'))
          }
        >
          <div className="rounded-xl border border-border-main bg-surface p-2.5 space-y-1.5">
            <span className="block text-[11px] font-mono font-semibold text-text-main">
              {labels.cameraGroupLabel}
            </span>
            <SelectField
              label={labels.cameraLabel}
              value={opts.cameraFormat}
              onChange={(v) => onUpdateOption('cameraFormat', v as PromptCameraFormat)}
              options={labels.cameraOptions}
            />
          </div>

          <div className="rounded-xl border border-border-main bg-surface p-2.5 space-y-2">
            <span className="block text-[11px] font-mono font-semibold text-text-main">
              {labels.inlineTagsGroupLabel}
            </span>
            {opts.dimensionMode === 'separated_subsections' && (
              <SelectField
                label={labels.inlineTagDefaultTargetLabel}
                value={opts.defaultInlineTagTarget}
                onChange={(v) =>
                  onUpdateOption('defaultInlineTagTarget', v as 'visuals' | 'own_section')
                }
                options={labels.inlineTagTargetOptions}
              />
            )}
            {executionTags.length === 0 ? (
              <p className="text-[11px] text-text-muted">{labels.inlineTagsEmptyHint}</p>
            ) : (
              <div className="space-y-2">
                {executionTags.map(({tag, count}) => {
                  const rule = opts.inlineTagRules[tag];
                  const isExcludedByLegacy = opts.excludedSubStateTags.some(
                    (t) => t.trim().toUpperCase() === tag
                  );
                  const isIncluded =
                    rule?.included !== undefined ? rule.included : !isExcludedByLegacy;
                  const tagStyle = rule?.tagStyle ?? 'strip';
                  const customLabel = rule?.customLabel ?? '';
                  const subsectionTarget =
                    rule?.subsectionTarget ?? opts.defaultInlineTagTarget;

                  return (
                    <div
                      key={tag}
                      className={`rounded-lg border p-2 space-y-1.5 transition-colors ${
                        isIncluded
                          ? 'bg-surface-subtle/50 border-border-main'
                          : 'bg-surface/40 border-border-subtle opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isIncluded}
                            aria-label={labels.includedTagAria(tag)}
                            onChange={(e) =>
                              onUpdateInlineTagRule(tag, {included: e.target.checked})
                            }
                            className="h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer shrink-0"
                          />
                          <span className="text-[11px] font-mono font-semibold text-text-main">
                            [{tag}]
                          </span>
                        </label>
                        <span className="text-[10px] font-mono text-text-faint">{count}</span>
                      </div>

                      {isIncluded && (
                        <div className="space-y-1.5">
                          <div
                            className={`grid gap-1.5 ${
                              opts.dimensionMode === 'separated_subsections'
                                ? 'grid-cols-2'
                                : 'grid-cols-1'
                            }`}
                          >
                            <select
                              aria-label={labels.inlineTagStyleAria(tag)}
                              value={tagStyle}
                              onChange={(e) =>
                                onUpdateInlineTagRule(tag, {
                                  tagStyle: e.target.value as PromptInlineTagStyle,
                                })
                              }
                              className={`${UI_TOKENS.input.field} text-[11px] py-1`}
                            >
                              {Object.entries(labels.inlineTagStyleOptions).map(([val, text]) => (
                                <option key={val} value={val}>
                                  {text}
                                </option>
                              ))}
                            </select>

                            {opts.dimensionMode === 'separated_subsections' && (
                              <select
                                aria-label={labels.inlineTagTargetAria(tag)}
                                value={subsectionTarget}
                                onChange={(e) =>
                                  onUpdateInlineTagRule(tag, {
                                    subsectionTarget: e.target.value as
                                      | 'visuals'
                                      | 'own_section',
                                  })
                                }
                                className={`${UI_TOKENS.input.field} text-[11px] py-1`}
                              >
                                {Object.entries(labels.inlineTagTargetOptions).map(
                                  ([val, text]) => (
                                    <option key={val} value={val}>
                                      {text}
                                    </option>
                                  )
                                )}
                              </select>
                            )}
                          </div>

                          {tagStyle === 'colon_label' && (
                            <input
                              type="text"
                              data-native-undo="true"
                              aria-label={labels.inlineTagCustomLabelAria(tag)}
                              value={customLabel}
                              onChange={(e) =>
                                onUpdateInlineTagRule(tag, {customLabel: e.target.value})
                              }
                              placeholder={`${labels.inlineTagCustomLabelPlaceholder} (${tag}:)`}
                              className="w-full bg-surface border border-border-subtle rounded-lg px-2 py-1 text-[11px] text-text-main placeholder-text-placeholder focus:outline-none focus:border-border-main"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border-main bg-surface p-2.5 space-y-1.5">
            <span className="block text-[11px] font-mono font-semibold text-text-main">
              {labels.dialogueGroupLabel}
            </span>
            <SelectField
              label={labels.dialogueLabel}
              value={opts.dialogueFormat}
              onChange={(v) => onUpdateOption('dialogueFormat', v as PromptDialogueFormat)}
              options={labels.dialogueOptions}
            />
          </div>

          <div className="rounded-xl border border-border-main bg-surface p-2.5 space-y-1.5">
            <span className="block text-[11px] font-mono font-semibold text-text-main">
              {labels.audioGroupLabel}
            </span>
            <SelectField
              label={labels.audioLabel}
              value={opts.audioFormat}
              onChange={(v) => onUpdateOption('audioFormat', v as PromptAudioFormat)}
              options={labels.audioOptions}
            />
          </div>

          <div className="rounded-xl border border-border-main bg-surface p-2.5 space-y-1.5">
            <span className="block text-[11px] font-mono font-semibold text-text-main">
              {labels.onScreenTextGroupLabel}
            </span>
            <SelectField
              label={labels.onScreenTextLabel}
              value={opts.onScreenTextFormat}
              onChange={(v) => onUpdateOption('onScreenTextFormat', v as PromptOnScreenTextFormat)}
              options={labels.onScreenTextOptions}
            />
          </div>
        </CollapsibleGroup>

        {/* 4. Staging, Continuity & Guards */}
        <CollapsibleGroup
          title={labels.continuitySectionHeading}
          isOpen={openSection === 'continuity'}
          onToggle={() =>
            setOpenSection((prev) => (prev === 'continuity' ? null : 'continuity'))
          }
        >
          <SelectField
            label={labels.aestheticStyleLabel}
            value={opts.aestheticStyle}
            onChange={(v) => onUpdateOption('aestheticStyle', v as PromptAestheticStyle)}
            options={labels.aestheticStyleOptions}
          />
          <SelectField
            label={labels.referenceLabel}
            value={opts.referenceMode}
            onChange={(v) => onUpdateOption('referenceMode', v as PromptReferenceMode)}
            options={labels.referenceOptions}
          />

          <div className="space-y-2 pt-1 border-t border-border-subtle">
            <CheckboxToggle
              label={labels.toggleExpandTokens}
              checked={opts.expandAestheticTokens}
              onChange={(checked) => onUpdateOption('expandAestheticTokens', checked)}
            />
            <CheckboxToggle
              label={labels.toggleIncludeTimestamps}
              checked={opts.includeTimestamps}
              onChange={(checked) => onUpdateOption('includeTimestamps', checked)}
            />
            <CheckboxToggle
              label={labels.toggleRepeatCharacterDescriptors}
              checked={opts.repeatCharacterDescriptors}
              onChange={(checked) => onUpdateOption('repeatCharacterDescriptors', checked)}
            />
            <CheckboxToggle
              label={labels.toggleNoSubtitlesGuard}
              checked={opts.noSubtitlesGuard}
              disabled={opts.dialogueFormat === 'omit'}
              onChange={(checked) => onUpdateOption('noSubtitlesGuard', checked)}
            />
          </div>
        </CollapsibleGroup>

        {/* 5. Prefix & Suffix Wrappers */}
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
              rows={4}
              data-native-undo="true"
              value={opts.prefixText}
              onChange={(e) => onUpdateOption('prefixText', e.target.value)}
              placeholder={labels.prefixPlaceholder}
              className={`${UI_TOKENS.input.field} py-1.5 text-xs leading-relaxed resize-y min-h-[96px] auteur-pane-scroll`}
            />
          </label>
          <label className="block space-y-1">
            <span className="block text-[11px] font-medium text-text-body">
              {labels.suffixLabel}
            </span>
            <textarea
              rows={7}
              data-native-undo="true"
              value={opts.suffixText}
              onChange={(e) => onUpdateOption('suffixText', e.target.value)}
              placeholder={labels.suffixPlaceholder}
              className={`${UI_TOKENS.input.field} py-1.5 text-xs leading-relaxed resize-y min-h-[140px] auteur-pane-scroll`}
            />
          </label>
        </CollapsibleGroup>
      </div>
    </aside>
  );
}
