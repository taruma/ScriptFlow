import {z} from 'zod';
import {
  cloneDeterministicExportOptions,
  computeSnapshotHash,
  type DeterministicExportOptions,
} from '../core/index.ts';
import {
  aiConfigsEqual,
  deterministicOptionsEqual,
  type AiRewriteConfig,
  type PromptExportPrefs,
  type SavedAiExportPreset,
  type SavedExportRecipe,
  generateUniqueExportSlugId,
  sanitizeSavedAiPresets,
  sanitizeSavedRecipes,
} from './promptExportPrefs.ts';
import {
  formatExportTimestamp,
  type BuiltFileExport,
} from './scriptLibraryCodec.ts';
import {UI_LABELS} from './labels.ts';

export const AUTEUR_PROMPT_EXPORT_PACK_FORMAT = 'auteur-prompt-export-pack' as const;
export const AUTEUR_PROMPT_EXPORT_PACK_VERSION = 1 as const;

export const AuteurPromptExportPackSchema = z.object({
  format: z.literal(AUTEUR_PROMPT_EXPORT_PACK_FORMAT),
  packVersion: z.literal(AUTEUR_PROMPT_EXPORT_PACK_VERSION),
  exportedAt: z.string().trim().min(1).optional(),
  recipes: z.array(z.unknown()).optional().default([]),
  aiPresets: z.array(z.unknown()).optional().default([]),
});

export interface AuteurPromptExportPack {
  format: typeof AUTEUR_PROMPT_EXPORT_PACK_FORMAT;
  packVersion: typeof AUTEUR_PROMPT_EXPORT_PACK_VERSION;
  exportedAt: string;
  recipes: SavedExportRecipe[];
  aiPresets: SavedAiExportPreset[];
}

export interface BuiltPromptExportPackExport extends BuiltFileExport {
  pack: AuteurPromptExportPack;
}

export type ParsePromptExportPackResult =
  | {ok: true; pack: AuteurPromptExportPack; warnings: string[]}
  | {ok: false; error: string};

export type PromptExportPackItemStatus = 'new' | 'conflict' | 'duplicate';

export interface AnalyzedRecipeImportItem {
  recipe: SavedExportRecipe;
  status: PromptExportPackItemStatus;
  existingRecipe: SavedExportRecipe | null;
  duplicateReason?: string;
}

export interface AnalyzedAiPresetImportItem {
  preset: SavedAiExportPreset;
  status: PromptExportPackItemStatus;
  existingPreset: SavedAiExportPreset | null;
  duplicateReason?: string;
}

export interface PromptExportPackAnalysis {
  recipes: AnalyzedRecipeImportItem[];
  aiPresets: AnalyzedAiPresetImportItem[];
  counts: {
    newRecipes: number;
    conflictRecipes: number;
    duplicateRecipes: number;
    newAiPresets: number;
    conflictAiPresets: number;
    duplicateAiPresets: number;
  };
}

export interface PromptExportPackSelection {
  recipeIds: string[];
  aiPresetIds: string[];
}

export type PromptExportPackImportMode = 'merge' | 'replace';
export type PromptExportPackConflictStrategy = 'rename' | 'overwrite';

export interface PromptExportPackImportImpact {
  addedRecipes: number;
  updatedRecipes: number;
  removedRecipes: number;
  addedAiPresets: number;
  updatedAiPresets: number;
  removedAiPresets: number;
}

export function buildPromptExportPackExport(
  prefs: Pick<PromptExportPrefs, 'savedRecipes' | 'savedAiPresets'>,
  options: {exportedAt?: string; now?: () => number} = {}
): BuiltPromptExportPackExport {
  const exportedAt = options.exportedAt ?? new Date((options.now ?? Date.now)()).toISOString();
  const pack: AuteurPromptExportPack = {
    format: AUTEUR_PROMPT_EXPORT_PACK_FORMAT,
    packVersion: AUTEUR_PROMPT_EXPORT_PACK_VERSION,
    exportedAt,
    recipes: prefs.savedRecipes.map((r) => ({
      ...r,
      options: cloneDeterministicExportOptions(r.options),
    })),
    aiPresets: prefs.savedAiPresets.map((p) => ({
      ...p,
      config: {...p.config},
    })),
  };

  const content = `${JSON.stringify(pack, null, 2)}\n`;
  const stamp = formatExportTimestamp(exportedAt);
  const hash8 = computeSnapshotHash(content).slice(0, 8);
  return {
    filename: `auteur-prompt-export-pack-${stamp}-${hash8}.json`,
    mimeType: 'application/json;charset=utf-8',
    content,
    pack,
  };
}

export function parsePromptExportPack(rawText: string): ParsePromptExportPackResult {
  let decoded: unknown;
  try {
    decoded = JSON.parse(rawText);
  } catch {
    return {ok: false, error: 'Selected file does not contain valid JSON.'};
  }

  const parsed = AuteurPromptExportPackSchema.safeParse(decoded);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue?.path?.length ? `${firstIssue.path.join('.')}: ` : '';
    return {
      ok: false,
      error: `Invalid Prompt Export Pack format (${path}${firstIssue?.message ?? 'schema mismatch'}).`,
    };
  }

  const rawRecipesCount = parsed.data.recipes.length;
  const rawAiPresetsCount = parsed.data.aiPresets.length;
  const recipes = sanitizeSavedRecipes(parsed.data.recipes);
  const aiPresets = sanitizeSavedAiPresets(parsed.data.aiPresets);
  const warnings: string[] = [];

  if (recipes.length < rawRecipesCount) {
    warnings.push(
      `Skipped ${rawRecipesCount - recipes.length} malformed Rule-Based recipe entry(ies).`
    );
  }
  if (aiPresets.length < rawAiPresetsCount) {
    warnings.push(
      `Skipped ${rawAiPresetsCount - aiPresets.length} malformed AI Rewrite preset entry(ies).`
    );
  }
  if (recipes.length === 0 && aiPresets.length === 0) {
    warnings.push('This pack does not contain any valid Recipes or AI Presets.');
  }

  return {
    ok: true,
    pack: {
      format: AUTEUR_PROMPT_EXPORT_PACK_FORMAT,
      packVersion: AUTEUR_PROMPT_EXPORT_PACK_VERSION,
      exportedAt: parsed.data.exportedAt || new Date().toISOString(),
      recipes,
      aiPresets,
    },
    warnings,
  };
}

export function analyzePromptExportPackImport(
  pack: AuteurPromptExportPack,
  currentPrefs: Pick<PromptExportPrefs, 'savedRecipes' | 'savedAiPresets'>
): PromptExportPackAnalysis {
  const existingRecipesById = new Map(currentPrefs.savedRecipes.map((r) => [r.id, r]));
  const existingRecipesByName = new Map(
    currentPrefs.savedRecipes.map((r) => [r.name.trim().toLowerCase(), r])
  );

  const recipes: AnalyzedRecipeImportItem[] = pack.recipes.map((recipe) => {
    const byId = existingRecipesById.get(recipe.id);
    const byName = existingRecipesByName.get(recipe.name.trim().toLowerCase());
    const collision = byId ?? byName ?? null;
    const exactSettingsMatch = currentPrefs.savedRecipes.find((existing) =>
      deterministicOptionsEqual(existing.options, recipe.options)
    );

    if (collision && deterministicOptionsEqual(collision.options, recipe.options)) {
      return {
        recipe,
        status: 'duplicate',
        existingRecipe: collision,
        duplicateReason: `Identical to existing "${collision.name}"`,
      };
    }
    if (collision) {
      return {
        recipe,
        status: 'conflict',
        existingRecipe: collision,
      };
    }
    if (exactSettingsMatch) {
      return {
        recipe,
        status: 'duplicate',
        existingRecipe: exactSettingsMatch,
        duplicateReason: `Same settings as "${exactSettingsMatch.name}"`,
      };
    }
    return {
      recipe,
      status: 'new',
      existingRecipe: null,
    };
  });

  const existingPresetsById = new Map(currentPrefs.savedAiPresets.map((p) => [p.id, p]));
  const existingPresetsByName = new Map(
    currentPrefs.savedAiPresets.map((p) => [p.name.trim().toLowerCase(), p])
  );

  const aiPresets: AnalyzedAiPresetImportItem[] = pack.aiPresets.map((preset) => {
    const byId = existingPresetsById.get(preset.id);
    const byName = existingPresetsByName.get(preset.name.trim().toLowerCase());
    const collision = byId ?? byName ?? null;
    const exactConfigMatch = currentPrefs.savedAiPresets.find((existing) =>
      aiConfigsEqual(existing.config, preset.config)
    );

    if (collision && aiConfigsEqual(collision.config, preset.config)) {
      return {
        preset,
        status: 'duplicate',
        existingPreset: collision,
        duplicateReason: `Identical to existing "${collision.name}"`,
      };
    }
    if (collision) {
      return {
        preset,
        status: 'conflict',
        existingPreset: collision,
      };
    }
    if (exactConfigMatch) {
      return {
        preset,
        status: 'duplicate',
        existingPreset: exactConfigMatch,
        duplicateReason: `Same configuration as "${exactConfigMatch.name}"`,
      };
    }
    return {
      preset,
      status: 'new',
      existingPreset: null,
    };
  });

  return {
    recipes,
    aiPresets,
    counts: {
      newRecipes: recipes.filter((r) => r.status === 'new').length,
      conflictRecipes: recipes.filter((r) => r.status === 'conflict').length,
      duplicateRecipes: recipes.filter((r) => r.status === 'duplicate').length,
      newAiPresets: aiPresets.filter((p) => p.status === 'new').length,
      conflictAiPresets: aiPresets.filter((p) => p.status === 'conflict').length,
      duplicateAiPresets: aiPresets.filter((p) => p.status === 'duplicate').length,
    },
  };
}

export function createDefaultPromptExportPackSelection(
  analysis: PromptExportPackAnalysis
): PromptExportPackSelection {
  return {
    recipeIds: analysis.recipes
      .filter((item) => item.status !== 'duplicate')
      .map((item) => item.recipe.id),
    aiPresetIds: analysis.aiPresets
      .filter((item) => item.status !== 'duplicate')
      .map((item) => item.preset.id),
  };
}

export function summarizePromptExportPackImportImpact(
  analysis: PromptExportPackAnalysis,
  selection: PromptExportPackSelection,
  currentPrefs: Pick<PromptExportPrefs, 'savedRecipes' | 'savedAiPresets'>,
  mode: PromptExportPackImportMode,
  conflictStrategy: PromptExportPackConflictStrategy = 'rename'
): PromptExportPackImportImpact {
  const recipeSet = new Set(selection.recipeIds);
  const presetSet = new Set(selection.aiPresetIds);
  const selectedRecipes = analysis.recipes.filter((r) => recipeSet.has(r.recipe.id));
  const selectedPresets = analysis.aiPresets.filter((p) => presetSet.has(p.preset.id));

  if (mode === 'replace') {
    return {
      addedRecipes: selectedRecipes.length,
      updatedRecipes: 0,
      removedRecipes: currentPrefs.savedRecipes.length,
      addedAiPresets: selectedPresets.length,
      updatedAiPresets: 0,
      removedAiPresets: currentPrefs.savedAiPresets.length,
    };
  }

  let updatedRecipes = 0;
  let addedRecipes = 0;
  for (const item of selectedRecipes) {
    if (item.existingRecipe && conflictStrategy === 'overwrite') {
      updatedRecipes += 1;
    } else {
      addedRecipes += 1;
    }
  }

  let updatedAiPresets = 0;
  let addedAiPresets = 0;
  for (const item of selectedPresets) {
    if (item.existingPreset && conflictStrategy === 'overwrite') {
      updatedAiPresets += 1;
    } else {
      addedAiPresets += 1;
    }
  }

  return {
    addedRecipes,
    updatedRecipes,
    removedRecipes: 0,
    addedAiPresets,
    updatedAiPresets,
    removedAiPresets: 0,
  };
}

function makeUniqueCopiedName(baseName: string, usedLowerNames: ReadonlySet<string>): string {
  const trimmed = baseName.trim().slice(0, 36);
  let candidate = `${trimmed} (Imported)`.slice(0, 48);
  let suffix = 2;
  while (usedLowerNames.has(candidate.toLowerCase())) {
    const suffixText = ` (Imported ${suffix})`;
    candidate = `${trimmed.slice(0, Math.max(1, 48 - suffixText.length))}${suffixText}`;
    suffix += 1;
  }
  return candidate;
}

export function applyPromptExportPackImport(
  currentPrefs: PromptExportPrefs,
  analysis: PromptExportPackAnalysis,
  selection: PromptExportPackSelection,
  options: {
    mode: PromptExportPackImportMode;
    conflictStrategy?: PromptExportPackConflictStrategy;
    now?: () => number;
  }
): PromptExportPrefs {
  const mode = options.mode;
  const conflictStrategy = options.conflictStrategy ?? 'rename';
  const timestamp = (options.now ?? Date.now)();

  const recipeSet = new Set(selection.recipeIds);
  const presetSet = new Set(selection.aiPresetIds);
  const selectedRecipes = analysis.recipes.filter((r) => recipeSet.has(r.recipe.id));
  const selectedPresets = analysis.aiPresets.filter((p) => presetSet.has(p.preset.id));

  if (mode === 'replace') {
    const nextRecipes: SavedExportRecipe[] = selectedRecipes.map((item) => ({
      ...item.recipe,
      options: cloneDeterministicExportOptions(item.recipe.options),
      updatedAt: timestamp,
    }));
    const nextPresets: SavedAiExportPreset[] = selectedPresets.map((item) => ({
      ...item.preset,
      config: {...item.preset.config},
      updatedAt: timestamp,
    }));
    const activeRecipe =
      nextRecipes.find((r) => r.id === currentPrefs.activeRecipeId) ?? nextRecipes[0] ?? null;
    const activePreset =
      nextPresets.find((p) => p.id === currentPrefs.activeAiPresetId) ?? nextPresets[0] ?? null;

    return {
      ...currentPrefs,
      savedRecipes: nextRecipes,
      activeRecipeId: activeRecipe?.id ?? null,
      ...(activeRecipe
        ? {deterministicOptions: cloneDeterministicExportOptions(activeRecipe.options)}
        : {}),
      savedAiPresets: nextPresets,
      activeAiPresetId: activePreset?.id ?? null,
      ...(activePreset
        ? {
            aiSourceMode: activePreset.config.sourceMode,
            aiPresetId: activePreset.config.templateId,
            aiRewriteInstructions: activePreset.config.rewriteInstructions,
            aiSystemContext: activePreset.config.systemContext,
            aiModel: activePreset.config.model,
            aiReasoningLevel: activePreset.config.reasoningLevel,
          }
        : {}),
    };
  }

  // Merge mode
  const nextRecipes = currentPrefs.savedRecipes.map((r) => ({
    ...r,
    options: cloneDeterministicExportOptions(r.options),
  }));
  const recipeIds = new Set(nextRecipes.map((r) => r.id));
  const recipeNames = new Set(nextRecipes.map((r) => r.name.trim().toLowerCase()));
  let nextDeterministicOptions = currentPrefs.deterministicOptions;

  for (const item of selectedRecipes) {
    const imported = item.recipe;
    if (item.existingRecipe && conflictStrategy === 'overwrite') {
      const idx = nextRecipes.findIndex((r) => r.id === item.existingRecipe!.id);
      if (idx >= 0) {
        const updated: SavedExportRecipe = {
          ...nextRecipes[idx],
          options: cloneDeterministicExportOptions(imported.options),
          updatedAt: timestamp,
        };
        nextRecipes[idx] = updated;
        if (currentPrefs.activeRecipeId === updated.id) {
          nextDeterministicOptions = cloneDeterministicExportOptions(updated.options);
        }
        continue;
      }
    }

    const needsRename = recipeNames.has(imported.name.trim().toLowerCase());
    const finalName = needsRename ? makeUniqueCopiedName(imported.name, recipeNames) : imported.name;
    const finalId = recipeIds.has(imported.id)
      ? generateUniqueExportSlugId(recipeIds, 'recipe', finalName, 'recipe')
      : imported.id;
    recipeIds.add(finalId);
    recipeNames.add(finalName.trim().toLowerCase());
    nextRecipes.push({
      id: finalId,
      name: finalName,
      options: cloneDeterministicExportOptions(imported.options),
      createdAt: imported.createdAt || timestamp,
      updatedAt: timestamp,
    });
  }

  const nextPresets = currentPrefs.savedAiPresets.map((p) => ({
    ...p,
    config: {...p.config},
  }));
  const presetIds = new Set(nextPresets.map((p) => p.id));
  const presetNames = new Set(nextPresets.map((p) => p.name.trim().toLowerCase()));
  let nextAiConfig: AiRewriteConfig | null = null;

  for (const item of selectedPresets) {
    const imported = item.preset;
    if (item.existingPreset && conflictStrategy === 'overwrite') {
      const idx = nextPresets.findIndex((p) => p.id === item.existingPreset!.id);
      if (idx >= 0) {
        const updated: SavedAiExportPreset = {
          ...nextPresets[idx],
          config: {...imported.config},
          updatedAt: timestamp,
        };
        nextPresets[idx] = updated;
        if (currentPrefs.activeAiPresetId === updated.id) {
          nextAiConfig = {...updated.config};
        }
        continue;
      }
    }

    const needsRename = presetNames.has(imported.name.trim().toLowerCase());
    const finalName = needsRename ? makeUniqueCopiedName(imported.name, presetNames) : imported.name;
    const finalId = presetIds.has(imported.id)
      ? generateUniqueExportSlugId(presetIds, 'ai-preset', finalName, 'preset')
      : imported.id;
    presetIds.add(finalId);
    presetNames.add(finalName.trim().toLowerCase());
    nextPresets.push({
      id: finalId,
      name: finalName,
      config: {...imported.config},
      createdAt: imported.createdAt || timestamp,
      updatedAt: timestamp,
    });
  }

  return {
    ...currentPrefs,
    savedRecipes: nextRecipes,
    deterministicOptions: nextDeterministicOptions,
    savedAiPresets: nextPresets,
    ...(nextAiConfig
      ? {
          aiSourceMode: nextAiConfig.sourceMode,
          aiPresetId: nextAiConfig.templateId,
          aiRewriteInstructions: nextAiConfig.rewriteInstructions,
          aiSystemContext: nextAiConfig.systemContext,
          aiModel: nextAiConfig.model,
          aiReasoningLevel: nextAiConfig.reasoningLevel,
        }
      : {}),
  };
}

export interface RecipeInspectionDetails {
  headerStyle: string;
  executionSummary: string;
  subStateSummary: string;
  blockRulesSummary: string[];
  inlineTagRulesSummary: string[];
  flagsSummary: string[];
  prefixText: string;
  suffixText: string;
}

/** Formats human-readable inspection details so users can see everything inside an imported Recipe. */
export function inspectRecipeDetails(options: DeterministicExportOptions): RecipeInspectionDetails {
  const labels = UI_LABELS.exportModal;
  const headerStyle = labels.headerStyleOptions[options.headerStyle];
  const flowLabel = labels.layoutOptions[options.layout];
  const dimLabel = labels.dimensionModeOptions[options.dimensionMode];
  const prefixLabel =
    options.numberingStyle === 'custom'
      ? `Custom (${options.customNumberingPrefix.trim() ? `${options.customNumberingPrefix.trim()} 1:` : '1:'})`
      : labels.numberingOptions[options.numberingStyle];

  const executionParts = [flowLabel, dimLabel, `Prefix: ${prefixLabel}`];
  if (
    options.dimensionMode === 'separated_subsections' &&
    options.executionSubHeaderStyle !== 'inherit'
  ) {
    executionParts.push(
      `Subheaders: ${labels.executionSubHeaderStyleOptions[options.executionSubHeaderStyle]}`
    );
  }
  if (options.dimensionMode === 'combined' && options.subStateOrder.length > 0) {
    executionParts.push(`Sub-State order: ${options.subStateOrder.join(' → ')}`);
  }

  const subStateSummary = [
    `[CAM]: ${labels.cameraOptions[options.cameraFormat]}`,
    `{dialogue}: ${labels.dialogueOptions[options.dialogueFormat]}`,
    `Audio: ${labels.audioOptions[options.audioFormat]}`,
    `【text】: ${labels.onScreenTextOptions[options.onScreenTextFormat]}`,
  ].join(' · ');

  const blockRulesSummary: string[] = [];
  if (options.blockOrder.length > 0) {
    blockRulesSummary.push(`Order: ${options.blockOrder.join(' → ')}`);
  }
  for (const [blockName, rule] of Object.entries(options.blockRules)) {
    if (!rule) continue;
    const notes: string[] = [];
    if (rule.included === false) notes.push('Excluded');
    if (rule.mergeIntoExecution) notes.push('Merged into Execution');
    if (rule.renameTo?.trim()) notes.push(`Renamed → "${rule.renameTo.trim()}"`);
    if (notes.length > 0) {
      blockRulesSummary.push(`[${blockName}]: ${notes.join(', ')}`);
    }
  }

  const inlineTagRulesSummary: string[] = [];
  if (options.defaultInlineTagTarget === 'own_section') {
    inlineTagRulesSummary.push('Default: Own subsection');
  }
  for (const tag of options.excludedSubStateTags) {
    if (!options.inlineTagRules[tag]) {
      inlineTagRulesSummary.push(`[${tag}]: Excluded`);
    }
  }
  for (const [tag, rule] of Object.entries(options.inlineTagRules)) {
    if (!rule) continue;
    const parts: string[] = [];
    if (rule.included === false) {
      parts.push('Excluded');
    } else {
      if (rule.tagStyle && rule.tagStyle !== 'strip') {
        parts.push(
          rule.tagStyle === 'colon_label' && rule.customLabel?.trim()
            ? `Label: "${rule.customLabel.trim()}:"`
            : labels.inlineTagStyleOptions[rule.tagStyle]
        );
      }
      if (rule.subsectionTarget && rule.subsectionTarget !== options.defaultInlineTagTarget) {
        parts.push(labels.inlineTagTargetOptions[rule.subsectionTarget]);
      }
    }
    if (parts.length > 0) {
      inlineTagRulesSummary.push(`[${tag}]: ${parts.join(', ')}`);
    }
  }

  const flagsSummary: string[] = [];
  flagsSummary.push(`Lookbook: ${labels.aestheticStyleOptions[options.aestheticStyle]}`);
  flagsSummary.push(`@ref: ${labels.referenceOptions[options.referenceMode]}`);
  if (options.expandAestheticTokens) flagsSummary.push('Expand tokens');
  if (options.includeTimestamps) flagsSummary.push('Keep timestamps');
  if (options.repeatCharacterDescriptors) flagsSummary.push('Repeat character looks');
  if (options.noSubtitlesGuard) flagsSummary.push('(no subtitles)');

  return {
    headerStyle,
    executionSummary: executionParts.join(' · '),
    subStateSummary,
    blockRulesSummary,
    inlineTagRulesSummary,
    flagsSummary,
    prefixText: options.prefixText,
    suffixText: options.suffixText,
  };
}
