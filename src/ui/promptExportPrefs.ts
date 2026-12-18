import {
  DEFAULT_DETERMINISTIC_EXPORT_OPTIONS,
  cloneDeterministicExportOptions,
  type DeterministicExportOptions,
  type ExecutionSubsectionRule,
  type InlineTagExportRule,
  type MacroBlockExportRule,
  type PromptAestheticStyle,
  type PromptAudioFormat,
  type PromptCameraFormat,
  type PromptDialogueFormat,
  type PromptExecutionDimensionMode,
  type PromptExecutionSubHeaderStyle,
  type PromptExportLayout,
  type PromptInlineTagStyle,
  type PromptNumberingStyle,
  type PromptOnScreenTextFormat,
  type PromptReferenceMode,
  type PromptSectionHeaderStyle,
} from '../core/index.ts';
import {
  DEFAULT_AI_EXPORT_PRESET_ID,
  buildDefaultAiSystemContext,
  getAiExportStylePreset,
  type AiExportSourceMode,
  type AiExportStylePresetId,
} from '../services/geminiPromptExport.ts';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_REASONING_LEVEL,
  GEMINI_MODEL_OPTIONS,
  REASONING_LEVEL_OPTIONS,
  clampReasoningLevelForModel,
  type GeminiModelId,
  type ReasoningLevel,
} from './aiSettings.ts';
import {
  formatExportTimestamp,
  slugifyFilename,
  type BuiltFileExport,
} from './scriptLibraryCodec.ts';

export const PROMPT_EXPORT_PREFS_STORAGE_KEY = 'auteur-editor-prompt-export-prefs-v1';

export type PromptExportModeTab = 'deterministic' | 'ai';

export interface SavedExportRecipe {
  id: string;
  name: string;
  options: DeterministicExportOptions;
  createdAt: number;
  updatedAt: number;
}

export interface AiRewriteConfig {
  sourceMode: AiExportSourceMode;
  templateId: AiExportStylePresetId;
  rewriteInstructions: string;
  systemContext: string;
}

export interface SavedAiExportPreset {
  id: string;
  name: string;
  config: AiRewriteConfig;
  createdAt: number;
  updatedAt: number;
}

export interface PromptExportPrefs {
  activeTab: PromptExportModeTab;
  activeRecipeId: string | null;
  deterministicOptions: DeterministicExportOptions;
  savedRecipes: SavedExportRecipe[];
  activeAiPresetId: string | null;
  savedAiPresets: SavedAiExportPreset[];
  aiSourceMode: AiExportSourceMode;
  aiPresetId: AiExportStylePresetId;
  aiRewriteInstructions: string;
  aiSystemContext: string;
  aiModel: GeminiModelId;
  aiReasoningLevel: ReasoningLevel;
}

export const GEMINI_4_EXPORT_MODEL_OPTIONS = GEMINI_MODEL_OPTIONS.filter(
  (model) => model.family === 'gemini-4'
);

export const PRIMARY_EXPORT_MODEL_OPTIONS = GEMINI_4_EXPORT_MODEL_OPTIONS.filter(
  (model) => !model.isLegacy
);

export const LEGACY_EXPORT_MODEL_OPTIONS = GEMINI_4_EXPORT_MODEL_OPTIONS.filter(
  (model) => model.isLegacy === true
);

export function getBuiltinAiRewriteConfig(
  presetId: AiExportStylePresetId = DEFAULT_AI_EXPORT_PRESET_ID
): AiRewriteConfig {
  const builtin = getAiExportStylePreset(presetId);
  return {
    sourceMode: builtin.sourceMode,
    templateId: builtin.id,
    rewriteInstructions: builtin.instruction,
    systemContext: buildDefaultAiSystemContext(builtin.sourceMode),
  };
}

export const DEFAULT_AI_REWRITE_CONFIG: AiRewriteConfig =
  getBuiltinAiRewriteConfig(DEFAULT_AI_EXPORT_PRESET_ID);

export const DEFAULT_PROMPT_EXPORT_PREFS: PromptExportPrefs = {
  activeTab: 'deterministic',
  activeRecipeId: null,
  deterministicOptions: cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
  savedRecipes: [],
  activeAiPresetId: null,
  savedAiPresets: [],
  aiSourceMode: DEFAULT_AI_REWRITE_CONFIG.sourceMode,
  aiPresetId: DEFAULT_AI_REWRITE_CONFIG.templateId,
  aiRewriteInstructions: DEFAULT_AI_REWRITE_CONFIG.rewriteInstructions,
  aiSystemContext: DEFAULT_AI_REWRITE_CONFIG.systemContext,
  aiModel: DEFAULT_GEMINI_MODEL,
  aiReasoningLevel: DEFAULT_REASONING_LEVEL,
};

const VALID_TABS = new Set<PromptExportModeTab>(['deterministic', 'ai']);
const VALID_AI_SOURCE_MODES = new Set<AiExportSourceMode>(['rule_based', 'full_script']);
const VALID_GEMINI_4_MODELS = new Set<GeminiModelId>(
  GEMINI_4_EXPORT_MODEL_OPTIONS.map((model) => model.id)
);
const VALID_REASONING_LEVELS = new Set<ReasoningLevel>(
  REASONING_LEVEL_OPTIONS.map((level) => level.id)
);
const VALID_HEADER_STYLES = new Set<PromptSectionHeaderStyle>([
  'markdown',
  'brackets',
  'plain_colon',
  'none',
]);
const VALID_AESTHETIC_STYLES = new Set<PromptAestheticStyle>([
  'key_value',
  'markdown_bullets',
  'values_only',
]);
const VALID_LAYOUTS = new Set<PromptExportLayout>([
  'prose_paragraph',
  'prose_beats',
  'shot_list',
  'tagless',
]);
const VALID_DIMENSION_MODES = new Set<PromptExecutionDimensionMode>([
  'combined',
  'separated_subsections',
]);
const VALID_NUMBERING_STYLES = new Set<PromptNumberingStyle>([
  'none',
  'decimal',
  'state_id',
  'shot',
  'custom',
]);
const VALID_INLINE_TAG_TARGETS = new Set<'visuals' | 'own_section'>([
  'visuals',
  'own_section',
]);
const VALID_DIALOGUE_FORMATS = new Set<PromptDialogueFormat>([
  'quoted_prose',
  'colon_quoted',
  'curly_canonical',
  'omit',
]);
const VALID_CAMERA_FORMATS = new Set<PromptCameraFormat>([
  'expanded_prose',
  'compact_label',
  'keep_slot',
  'omit',
]);
const VALID_AUDIO_FORMATS = new Set<PromptAudioFormat>([
  'labeled_sfx',
  'natural_prose',
  'canonical_symbols',
  'omit',
]);
const VALID_EXECUTION_SUB_HEADER_STYLES = new Set<PromptExecutionSubHeaderStyle>([
  'inherit',
  'markdown',
  'brackets',
  'plain_colon',
  'none',
]);
const VALID_INLINE_TAG_STYLES = new Set<PromptInlineTagStyle>([
  'strip',
  'colon_label',
  'keep_brackets',
]);
const VALID_ONSCREEN_FORMATS = new Set<PromptOnScreenTextFormat>([
  'labeled',
  'canonical',
  'omit',
]);
const VALID_REFERENCE_MODES = new Set<PromptReferenceMode>(['resolve_names', 'keep']);
const VALID_AI_PRESETS = new Set<AiExportStylePresetId>([
  'refine_flow',
  'cinematic_prose',
  'creative_brief',
]);

function normalizeAiPresetId(value: unknown, fallback: AiExportStylePresetId): AiExportStylePresetId {
  if (typeof value !== 'string') return fallback;
  if (value === 'smooth_polish') return 'refine_flow';
  if (
    value === 'shot_by_shot' ||
    value === 'multi_shot_director' ||
    value === 'timecoded_av' ||
    value === 'visual_only'
  ) {
    return 'cinematic_prose';
  }
  if (value === 'ultra_compact') return 'creative_brief';
  return VALID_AI_PRESETS.has(value as AiExportStylePresetId)
    ? (value as AiExportStylePresetId)
    : fallback;
}

function pickValid<T extends string>(value: unknown, valid: ReadonlySet<T>, fallback: T): T {
  return typeof value === 'string' && valid.has(value as T) ? (value as T) : fallback;
}

function buildLegacyPresetFallback(rawPresetId: unknown): DeterministicExportOptions {
  const base = cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS);
  if (typeof rawPresetId !== 'string') return base;

  switch (rawPresetId) {
    case 'visual_only':
      base.headerStyle = 'none';
      base.aestheticStyle = 'values_only';
      base.layout = 'prose_paragraph';
      base.numberingStyle = 'none';
      base.includeTimestamps = false;
      base.dialogueFormat = 'omit';
      base.audioFormat = 'omit';
      base.onScreenTextFormat = 'omit';
      return base;
    case 'timecoded_av':
      base.layout = 'prose_beats';
      base.dialogueFormat = 'colon_quoted';
      base.cameraFormat = 'compact_label';
      base.referenceMode = 'keep';
      base.includeTimestamps = true;
      return base;
    case 'compact_tagless':
    case 'tagless_flow':
      base.headerStyle = 'brackets';
      base.aestheticStyle = 'key_value';
      base.layout = 'tagless';
      base.numberingStyle = 'none';
      base.dialogueFormat = 'curly_canonical';
      base.cameraFormat = 'compact_label';
      base.audioFormat = 'canonical_symbols';
      base.onScreenTextFormat = 'canonical';
      base.referenceMode = 'keep';
      base.expandAestheticTokens = false;
      base.includeTimestamps = true;
      return base;
    case 'narrative_prose':
    case 'single_paragraph':
      base.headerStyle = 'none';
      base.aestheticStyle = 'values_only';
      base.layout = 'prose_paragraph';
      base.numberingStyle = 'none';
      base.includeTimestamps = false;
      return base;
    default:
      return base;
  }
}

function sanitizeBlockOrder(raw: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const upper = item.trim().toUpperCase();
    if (!upper || seen.has(upper)) continue;
    seen.add(upper);
    result.push(upper);
  }
  return result;
}

function sanitizeBlockRules(
  raw: unknown,
  fallback: Record<string, Partial<MacroBlockExportRule>>
): Record<string, Partial<MacroBlockExportRule>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    const copy: Record<string, Partial<MacroBlockExportRule>> = {};
    for (const [k, v] of Object.entries(fallback)) {
      if (v) copy[k] = {...v};
    }
    return copy;
  }

  const out: Record<string, Partial<MacroBlockExportRule>> = {};
  for (const [rawKey, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    const key = rawKey.trim().toUpperCase();
    if (!key || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue;
    const rec = rawVal as Record<string, unknown>;
    const rule: Partial<MacroBlockExportRule> = {};
    if (typeof rec.included === 'boolean') rule.included = rec.included;
    if (typeof rec.renameTo === 'string') rule.renameTo = rec.renameTo;
    if (typeof rec.mergeIntoExecution === 'boolean') {
      rule.mergeIntoExecution = rec.mergeIntoExecution;
    }
    if (Object.keys(rule).length > 0) {
      out[key] = rule;
    }
  }
  return out;
}

function normalizeExecutionSectionId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase().startsWith('tag:')) {
    const tag = trimmed.slice(4).trim().toUpperCase();
    return tag ? `tag:${tag}` : '';
  }
  return trimmed.toLowerCase();
}

function sanitizeExecutionSectionOrder(raw: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeExecutionSectionId(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

function sanitizeExecutionSectionRules(
  raw: unknown,
  fallback: Record<string, Partial<ExecutionSubsectionRule>>
): Record<string, Partial<ExecutionSubsectionRule>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    const copy: Record<string, Partial<ExecutionSubsectionRule>> = {};
    for (const [k, v] of Object.entries(fallback)) {
      if (v) copy[k] = {...v};
    }
    return copy;
  }

  const out: Record<string, Partial<ExecutionSubsectionRule>> = {};
  for (const [rawKey, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeExecutionSectionId(rawKey);
    if (!key || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue;
    const rec = rawVal as Record<string, unknown>;
    const rule: Partial<ExecutionSubsectionRule> = {};
    if (typeof rec.included === 'boolean') rule.included = rec.included;
    if (typeof rec.renameTo === 'string') rule.renameTo = rec.renameTo;
    if (Object.keys(rule).length > 0) {
      out[key] = rule;
    }
  }
  return out;
}

function sanitizeSubStateOrder(raw: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const upper = item.trim().toUpperCase();
    if (!upper || seen.has(upper)) continue;
    seen.add(upper);
    result.push(upper);
  }
  return result;
}

function sanitizeInlineTagRules(
  raw: unknown,
  fallback: Record<string, Partial<InlineTagExportRule>>
): Record<string, Partial<InlineTagExportRule>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    const copy: Record<string, Partial<InlineTagExportRule>> = {};
    for (const [k, v] of Object.entries(fallback)) {
      if (v) copy[k] = {...v};
    }
    return copy;
  }

  const out: Record<string, Partial<InlineTagExportRule>> = {};
  for (const [rawKey, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    const key = rawKey.trim().toUpperCase();
    if (!key || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue;
    const rec = rawVal as Record<string, unknown>;
    const rule: Partial<InlineTagExportRule> = {};
    if (typeof rec.included === 'boolean') rule.included = rec.included;
    if (
      typeof rec.tagStyle === 'string' &&
      VALID_INLINE_TAG_STYLES.has(rec.tagStyle as PromptInlineTagStyle)
    ) {
      rule.tagStyle = rec.tagStyle as PromptInlineTagStyle;
    }
    if (typeof rec.customLabel === 'string') rule.customLabel = rec.customLabel;
    if (rec.subsectionTarget === 'visuals' || rec.subsectionTarget === 'own_section') {
      rule.subsectionTarget = rec.subsectionTarget;
    }
    if (Object.keys(rule).length > 0) {
      out[key] = rule;
    }
  }
  return out;
}

export function normalizeDeterministicOptions(
  input: unknown,
  fallback: DeterministicExportOptions
): DeterministicExportOptions {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return cloneDeterministicExportOptions(fallback);
  }
  const obj = input as Record<string, unknown>;

  // Migrate legacy v1 stagingMode / includeIntent / timecoded fields if new fields absent
  let headerStyle = pickValid(obj.headerStyle, VALID_HEADER_STYLES, fallback.headerStyle);
  let aestheticStyle = pickValid(
    obj.aestheticStyle,
    VALID_AESTHETIC_STYLES,
    fallback.aestheticStyle
  );
  if (obj.headerStyle === undefined && typeof obj.stagingMode === 'string') {
    if (obj.stagingMode === 'labeled_header') {
      headerStyle = 'brackets';
      aestheticStyle = 'key_value';
    } else if (obj.stagingMode === 'inline_prose') {
      headerStyle = 'none';
      aestheticStyle = 'values_only';
    }
  }

  let layout = fallback.layout;
  if (obj.layout === 'timecoded') {
    layout = 'prose_beats';
  } else {
    layout = pickValid(obj.layout, VALID_LAYOUTS, fallback.layout);
  }

  const blockRules = sanitizeBlockRules(obj.blockRules, fallback.blockRules);
  if (
    obj.blockRules === undefined &&
    obj.stagingMode === 'execution_only'
  ) {
    blockRules.INTENT = {...blockRules.INTENT, included: false};
    blockRules.LOGIC = {...blockRules.LOGIC, included: false};
    blockRules.AESTHETIC = {...blockRules.AESTHETIC, included: false};
    blockRules.OPENING = {...blockRules.OPENING, included: false, mergeIntoExecution: false};
  } else if (obj.blockRules === undefined && typeof obj.includeIntent === 'boolean') {
    blockRules.INTENT = {...blockRules.INTENT, included: obj.includeIntent};
  }

  const excludedSubStateTags = Array.isArray(obj.excludedSubStateTags)
    ? sanitizeBlockOrder(obj.excludedSubStateTags, fallback.excludedSubStateTags)
    : (() => {
        const migrated = new Set(fallback.excludedSubStateTags);
        if (obj.includeBlocking === false) migrated.add('BLOCK');
        if (obj.includeLighting === false) migrated.add('LIGHT');
        return Array.from(migrated);
      })();

  return {
    headerStyle,
    blockOrder: sanitizeBlockOrder(obj.blockOrder, fallback.blockOrder),
    blockRules,
    aestheticStyle,
    layout,
    dimensionMode: pickValid(obj.dimensionMode, VALID_DIMENSION_MODES, fallback.dimensionMode),
    executionSubHeaderStyle: pickValid(
      obj.executionSubHeaderStyle,
      VALID_EXECUTION_SUB_HEADER_STYLES,
      fallback.executionSubHeaderStyle
    ),
    executionSectionOrder: sanitizeExecutionSectionOrder(
      obj.executionSectionOrder,
      fallback.executionSectionOrder
    ),
    executionSectionRules: sanitizeExecutionSectionRules(
      obj.executionSectionRules,
      fallback.executionSectionRules
    ),
    subStateOrder: sanitizeSubStateOrder(obj.subStateOrder, fallback.subStateOrder),
    inlineTagRules: sanitizeInlineTagRules(obj.inlineTagRules, fallback.inlineTagRules),
    defaultInlineTagTarget: pickValid(
      obj.defaultInlineTagTarget,
      VALID_INLINE_TAG_TARGETS,
      fallback.defaultInlineTagTarget
    ),
    numberingStyle: pickValid(obj.numberingStyle, VALID_NUMBERING_STYLES, fallback.numberingStyle),
    customNumberingPrefix:
      typeof obj.customNumberingPrefix === 'string'
        ? obj.customNumberingPrefix
        : fallback.customNumberingPrefix,
    repeatCharacterDescriptors:
      typeof obj.repeatCharacterDescriptors === 'boolean'
        ? obj.repeatCharacterDescriptors
        : fallback.repeatCharacterDescriptors,
    excludedSubStateTags,
    dialogueFormat: pickValid(obj.dialogueFormat, VALID_DIALOGUE_FORMATS, fallback.dialogueFormat),
    noSubtitlesGuard:
      typeof obj.noSubtitlesGuard === 'boolean'
        ? obj.noSubtitlesGuard
        : fallback.noSubtitlesGuard,
    cameraFormat: pickValid(obj.cameraFormat, VALID_CAMERA_FORMATS, fallback.cameraFormat),
    audioFormat: pickValid(obj.audioFormat, VALID_AUDIO_FORMATS, fallback.audioFormat),
    onScreenTextFormat: pickValid(
      obj.onScreenTextFormat,
      VALID_ONSCREEN_FORMATS,
      fallback.onScreenTextFormat
    ),
    referenceMode: pickValid(obj.referenceMode, VALID_REFERENCE_MODES, fallback.referenceMode),
    expandAestheticTokens:
      typeof obj.expandAestheticTokens === 'boolean'
        ? obj.expandAestheticTokens
        : fallback.expandAestheticTokens,
    includeTimestamps:
      typeof obj.includeTimestamps === 'boolean'
        ? obj.includeTimestamps
        : fallback.includeTimestamps,
    prefixText: typeof obj.prefixText === 'string' ? obj.prefixText : fallback.prefixText,
    suffixText: typeof obj.suffixText === 'string' ? obj.suffixText : fallback.suffixText,
  };
}

export function sanitizeSavedRecipes(raw: unknown): SavedExportRecipe[] {
  if (!Array.isArray(raw)) return [];
  const recipes: SavedExportRecipe[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);

    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) ? rec.createdAt : 0;
    const updatedAt =
      typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
        ? rec.updatedAt
        : createdAt;

    recipes.push({
      id,
      name,
      options: normalizeDeterministicOptions(rec.options, DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
      createdAt,
      updatedAt,
    });
  }

  return recipes;
}

export function deterministicOptionsEqual(
  a: DeterministicExportOptions,
  b: DeterministicExportOptions
): boolean {
  if (
    a.headerStyle !== b.headerStyle ||
    a.aestheticStyle !== b.aestheticStyle ||
    a.layout !== b.layout ||
    a.dimensionMode !== b.dimensionMode ||
    a.executionSubHeaderStyle !== b.executionSubHeaderStyle ||
    a.defaultInlineTagTarget !== b.defaultInlineTagTarget ||
    a.numberingStyle !== b.numberingStyle ||
    a.customNumberingPrefix !== b.customNumberingPrefix ||
    a.repeatCharacterDescriptors !== b.repeatCharacterDescriptors ||
    a.dialogueFormat !== b.dialogueFormat ||
    a.noSubtitlesGuard !== b.noSubtitlesGuard ||
    a.cameraFormat !== b.cameraFormat ||
    a.audioFormat !== b.audioFormat ||
    a.onScreenTextFormat !== b.onScreenTextFormat ||
    a.referenceMode !== b.referenceMode ||
    a.expandAestheticTokens !== b.expandAestheticTokens ||
    a.includeTimestamps !== b.includeTimestamps ||
    a.prefixText !== b.prefixText ||
    a.suffixText !== b.suffixText
  ) {
    return false;
  }

  if (a.blockOrder.length !== b.blockOrder.length) return false;
  for (let i = 0; i < a.blockOrder.length; i += 1) {
    if (a.blockOrder[i] !== b.blockOrder[i]) return false;
  }

  const keysA = Object.keys(a.blockRules).filter((k) => {
    const r = a.blockRules[k];
    return r && (r.included !== undefined || (r.renameTo ?? '') !== '' || r.mergeIntoExecution);
  });
  const keysB = Object.keys(b.blockRules).filter((k) => {
    const r = b.blockRules[k];
    return r && (r.included !== undefined || (r.renameTo ?? '') !== '' || r.mergeIntoExecution);
  });
  if (keysA.length !== keysB.length) return false;

  for (const key of keysA) {
    const ra = a.blockRules[key];
    const rb = b.blockRules[key];
    if (!ra || !rb) return false;
    if (
      ra.included !== rb.included ||
      (ra.renameTo ?? '') !== (rb.renameTo ?? '') ||
      Boolean(ra.mergeIntoExecution) !== Boolean(rb.mergeIntoExecution)
    ) {
      return false;
    }
  }

  const tagsA = [...new Set(a.excludedSubStateTags.map((t) => t.toUpperCase()))].sort();
  const tagsB = [...new Set(b.excludedSubStateTags.map((t) => t.toUpperCase()))].sort();
  if (tagsA.length !== tagsB.length) return false;
  for (let i = 0; i < tagsA.length; i += 1) {
    if (tagsA[i] !== tagsB[i]) return false;
  }

  if (a.executionSectionOrder.length !== b.executionSectionOrder.length) return false;
  for (let i = 0; i < a.executionSectionOrder.length; i += 1) {
    if (a.executionSectionOrder[i] !== b.executionSectionOrder[i]) return false;
  }

  const secKeysA = Object.keys(a.executionSectionRules).filter((k) => {
    const r = a.executionSectionRules[k];
    return r && (r.included !== undefined || (r.renameTo ?? '') !== '');
  });
  const secKeysB = Object.keys(b.executionSectionRules).filter((k) => {
    const r = b.executionSectionRules[k];
    return r && (r.included !== undefined || (r.renameTo ?? '') !== '');
  });
  if (secKeysA.length !== secKeysB.length) return false;
  for (const key of secKeysA) {
    const ra = a.executionSectionRules[key];
    const rb = b.executionSectionRules[key];
    if (!ra || !rb) return false;
    if (ra.included !== rb.included || (ra.renameTo ?? '') !== (rb.renameTo ?? '')) {
      return false;
    }
  }

  if (a.subStateOrder.length !== b.subStateOrder.length) return false;
  for (let i = 0; i < a.subStateOrder.length; i += 1) {
    if (a.subStateOrder[i] !== b.subStateOrder[i]) return false;
  }

  const allInlineKeys = new Set([
    ...Object.keys(a.inlineTagRules),
    ...Object.keys(b.inlineTagRules),
  ]);
  for (const key of allInlineKeys) {
    const ra = a.inlineTagRules[key];
    const rb = b.inlineTagRules[key];
    if (
      (ra?.included ?? true) !== (rb?.included ?? true) ||
      (ra?.tagStyle ?? 'strip') !== (rb?.tagStyle ?? 'strip') ||
      (ra?.customLabel ?? '') !== (rb?.customLabel ?? '') ||
      (ra?.subsectionTarget ?? a.defaultInlineTagTarget) !==
        (rb?.subsectionTarget ?? b.defaultInlineTagTarget)
    ) {
      return false;
    }
  }

  return true;
}

export function generateUniqueExportSlugId(
  existingIds: ReadonlySet<string>,
  prefix: string,
  rawName: string,
  fallbackSlug: string
): string {
  const baseSlug = slugifyFilename(rawName, fallbackSlug);
  let id = `${prefix}-${baseSlug}`;
  let suffix = 2;
  while (existingIds.has(id)) {
    id = `${prefix}-${baseSlug}-${suffix}`;
    suffix += 1;
  }
  return id;
}

export function getActiveAiRewriteConfig(prefs: PromptExportPrefs): AiRewriteConfig {
  return {
    sourceMode: prefs.aiSourceMode,
    templateId: prefs.aiPresetId,
    rewriteInstructions: prefs.aiRewriteInstructions,
    systemContext: prefs.aiSystemContext,
  };
}

export function applyAiRewriteConfigToPrefs(
  prefs: PromptExportPrefs,
  config: AiRewriteConfig,
  activeAiPresetId: string | null = prefs.activeAiPresetId
): PromptExportPrefs {
  return {
    ...prefs,
    activeAiPresetId,
    aiSourceMode: config.sourceMode,
    aiPresetId: config.templateId,
    aiRewriteInstructions: config.rewriteInstructions,
    aiSystemContext: config.systemContext,
  };
}

export function aiConfigsEqual(a: AiRewriteConfig, b: AiRewriteConfig): boolean {
  return (
    a.sourceMode === b.sourceMode &&
    a.templateId === b.templateId &&
    a.rewriteInstructions === b.rewriteInstructions &&
    a.systemContext === b.systemContext
  );
}

export function sanitizeAiRewriteConfig(raw: unknown): AiRewriteConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {...DEFAULT_AI_REWRITE_CONFIG};
  }
  const obj = raw as Record<string, unknown>;
  const templateId = normalizeAiPresetId(
    obj.templateId,
    DEFAULT_AI_REWRITE_CONFIG.templateId
  );
  const builtin = getAiExportStylePreset(templateId);
  const sourceMode = pickValid(
    obj.sourceMode,
    VALID_AI_SOURCE_MODES,
    builtin.sourceMode
  );
  const rewriteInstructions =
    typeof obj.rewriteInstructions === 'string' && obj.rewriteInstructions.trim().length > 0
      ? obj.rewriteInstructions
      : builtin.instruction;
  const systemContext =
    typeof obj.systemContext === 'string'
      ? obj.systemContext
      : buildDefaultAiSystemContext(sourceMode);
  return {
    sourceMode,
    templateId,
    rewriteInstructions,
    systemContext,
  };
}

export function sanitizeSavedAiPresets(raw: unknown): SavedAiExportPreset[] {
  if (!Array.isArray(raw)) return [];
  const presets: SavedAiExportPreset[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);

    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) ? rec.createdAt : 0;
    const updatedAt =
      typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
        ? rec.updatedAt
        : createdAt;

    presets.push({
      id,
      name,
      config: sanitizeAiRewriteConfig(rec.config),
      createdAt,
      updatedAt,
    });
  }

  return presets;
}

export function createSavedExportRecipe(
  prefs: PromptExportPrefs,
  rawName: string,
  options: DeterministicExportOptions,
  now: () => number = Date.now
): PromptExportPrefs {
  const name = rawName.trim().slice(0, 48);
  if (!name) return prefs;

  const timestamp = now();
  const id = generateUniqueExportSlugId(
    new Set(prefs.savedRecipes.map((r) => r.id)),
    'recipe',
    name,
    'recipe'
  );

  const recipe: SavedExportRecipe = {
    id,
    name,
    options: cloneDeterministicExportOptions(options),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return {
    ...prefs,
    activeRecipeId: id,
    deterministicOptions: cloneDeterministicExportOptions(options),
    savedRecipes: [...prefs.savedRecipes, recipe],
  };
}

export function createSavedAiExportPreset(
  prefs: PromptExportPrefs,
  rawName: string,
  config: AiRewriteConfig = getActiveAiRewriteConfig(prefs),
  now: () => number = Date.now
): PromptExportPrefs {
  const name = rawName.trim().slice(0, 48);
  if (!name) return prefs;

  const timestamp = now();
  const id = generateUniqueExportSlugId(
    new Set(prefs.savedAiPresets.map((p) => p.id)),
    'ai-preset',
    name,
    'preset'
  );

  const preset: SavedAiExportPreset = {
    id,
    name,
    config: {...config},
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return applyAiRewriteConfigToPrefs(
    {
      ...prefs,
      savedAiPresets: [...prefs.savedAiPresets, preset],
    },
    config,
    id
  );
}

export function updateSavedAiExportPreset(
  prefs: PromptExportPrefs,
  presetId: string,
  config: AiRewriteConfig = getActiveAiRewriteConfig(prefs),
  now: () => number = Date.now
): PromptExportPrefs {
  const timestamp = now();
  return {
    ...prefs,
    savedAiPresets: prefs.savedAiPresets.map((preset) =>
      preset.id === presetId
        ? {
            ...preset,
            config: {...config},
            updatedAt: timestamp,
          }
        : preset
    ),
  };
}

export function deleteSavedAiExportPreset(
  prefs: PromptExportPrefs,
  presetId: string
): PromptExportPrefs {
  return {
    ...prefs,
    activeAiPresetId: prefs.activeAiPresetId === presetId ? null : prefs.activeAiPresetId,
    savedAiPresets: prefs.savedAiPresets.filter((preset) => preset.id !== presetId),
  };
}

export interface UpsertSavedAiPresetResult {
  prefs: PromptExportPrefs;
  preset: SavedAiExportPreset;
  action: 'added' | 'replaced';
}

/**
 * Adds a new Saved AI Preset or replaces an existing preset's config in place
 * without disturbing the user's currently active AI Rewrite editor fields.
 */
export function upsertSavedAiExportPresetFromHistory(
  prefs: PromptExportPrefs,
  options: {
    name: string;
    config: AiRewriteConfig;
    replacePresetId?: string;
  },
  now: () => number = Date.now
): UpsertSavedAiPresetResult | null {
  const name = options.name.trim().slice(0, 48);
  const configSnapshot = sanitizeAiRewriteConfig(options.config);
  const timestamp = now();

  if (options.replacePresetId) {
    const target = prefs.savedAiPresets.find((p) => p.id === options.replacePresetId);
    if (target) {
      const updatedPreset: SavedAiExportPreset = {
        ...target,
        name: name || target.name,
        config: {...configSnapshot},
        updatedAt: timestamp,
      };
      return {
        action: 'replaced',
        preset: updatedPreset,
        prefs: {
          ...prefs,
          savedAiPresets: prefs.savedAiPresets.map((p) =>
            p.id === target.id ? updatedPreset : p
          ),
        },
      };
    }
  }

  if (!name) return null;
  const id = generateUniqueExportSlugId(
    new Set(prefs.savedAiPresets.map((p) => p.id)),
    'ai-preset',
    name,
    'preset'
  );
  const createdPreset: SavedAiExportPreset = {
    id,
    name,
    config: {...configSnapshot},
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return {
    action: 'added',
    preset: createdPreset,
    prefs: {
      ...prefs,
      savedAiPresets: [...prefs.savedAiPresets, createdPreset],
    },
  };
}

export function updateSavedExportRecipe(
  prefs: PromptExportPrefs,
  recipeId: string,
  options: DeterministicExportOptions,
  now: () => number = Date.now
): PromptExportPrefs {
  const timestamp = now();
  const nextRecipes = prefs.savedRecipes.map((recipe) =>
    recipe.id === recipeId
      ? {
          ...recipe,
          options: cloneDeterministicExportOptions(options),
          updatedAt: timestamp,
        }
      : recipe
  );

  return {
    ...prefs,
    savedRecipes: nextRecipes,
  };
}

export function deleteSavedExportRecipe(
  prefs: PromptExportPrefs,
  recipeId: string
): PromptExportPrefs {
  const nextRecipes = prefs.savedRecipes.filter((recipe) => recipe.id !== recipeId);
  return {
    ...prefs,
    activeRecipeId: prefs.activeRecipeId === recipeId ? null : prefs.activeRecipeId,
    savedRecipes: nextRecipes,
  };
}

/** Clears all saved Rule-Based Recipes and Saved AI Presets, restoring built-in defaults. */
export function clearAllSavedExportPresets(prefs: PromptExportPrefs): PromptExportPrefs {
  return {
    ...DEFAULT_PROMPT_EXPORT_PREFS,
    activeTab: prefs.activeTab,
    deterministicOptions: cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
    savedRecipes: [],
    savedAiPresets: [],
  };
}

function getStorage(
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadPromptExportPrefs(
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): PromptExportPrefs {
  const store = getStorage(storage);
  if (!store) {
    return {
      ...DEFAULT_PROMPT_EXPORT_PREFS,
      deterministicOptions: cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
      savedRecipes: [],
    };
  }

  try {
    const raw = store.getItem(PROMPT_EXPORT_PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PROMPT_EXPORT_PREFS,
        deterministicOptions: cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
        savedRecipes: [],
        savedAiPresets: [],
      };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ...DEFAULT_PROMPT_EXPORT_PREFS,
        deterministicOptions: cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
        savedRecipes: [],
        savedAiPresets: [],
      };
    }

    const legacyDefaults = buildLegacyPresetFallback(parsed.deterministicPresetId);

    const savedRecipes = sanitizeSavedRecipes(parsed.savedRecipes);
    const rawActiveRecipeId =
      typeof parsed.activeRecipeId === 'string' ? parsed.activeRecipeId : null;
    const activeRecipeId =
      rawActiveRecipeId && savedRecipes.some((r) => r.id === rawActiveRecipeId)
        ? rawActiveRecipeId
        : null;

    const savedAiPresets = sanitizeSavedAiPresets(parsed.savedAiPresets);
    const rawActiveAiPresetId =
      typeof parsed.activeAiPresetId === 'string' ? parsed.activeAiPresetId : null;
    const activeAiPresetId =
      rawActiveAiPresetId && savedAiPresets.some((p) => p.id === rawActiveAiPresetId)
        ? rawActiveAiPresetId
        : null;

    const aiPresetId = normalizeAiPresetId(
      parsed.aiPresetId,
      DEFAULT_AI_REWRITE_CONFIG.templateId
    );
    const aiSourceMode = pickValid(
      parsed.aiSourceMode,
      VALID_AI_SOURCE_MODES,
      getAiExportStylePreset(aiPresetId).sourceMode
    );
    const rawRewrite =
      typeof parsed.aiRewriteInstructions === 'string'
        ? parsed.aiRewriteInstructions
        : typeof parsed.aiCustomInstructions === 'string'
          ? parsed.aiCustomInstructions
          : '';
    const aiRewriteInstructions =
      rawRewrite.trim().length > 0
        ? rawRewrite
        : getAiExportStylePreset(aiPresetId).instruction;

    const aiSystemContext =
      typeof parsed.aiSystemContext === 'string'
        ? parsed.aiSystemContext
        : typeof parsed.aiSystemInstruction === 'string' &&
            parsed.aiSystemInstruction.trim().length > 0
          ? parsed.aiSystemInstruction
          : buildDefaultAiSystemContext(aiSourceMode);

    const aiModel = pickValid(
      parsed.aiModel,
      VALID_GEMINI_4_MODELS,
      DEFAULT_PROMPT_EXPORT_PREFS.aiModel
    );
    const aiReasoningLevel = clampReasoningLevelForModel(
      aiModel,
      pickValid(
        parsed.aiReasoningLevel,
        VALID_REASONING_LEVELS,
        DEFAULT_PROMPT_EXPORT_PREFS.aiReasoningLevel
      )
    );

    return {
      activeTab: pickValid(parsed.activeTab, VALID_TABS, DEFAULT_PROMPT_EXPORT_PREFS.activeTab),
      activeRecipeId,
      deterministicOptions: normalizeDeterministicOptions(
        parsed.deterministicOptions,
        legacyDefaults
      ),
      savedRecipes,
      activeAiPresetId,
      savedAiPresets,
      aiSourceMode,
      aiPresetId,
      aiRewriteInstructions,
      aiSystemContext,
      aiModel,
      aiReasoningLevel,
    };
  } catch {
    return {
      ...DEFAULT_PROMPT_EXPORT_PREFS,
      deterministicOptions: cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
      savedRecipes: [],
      savedAiPresets: [],
    };
  }
}

export function savePromptExportPrefs(
  prefs: PromptExportPrefs,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    store.setItem(PROMPT_EXPORT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-browsing failures
  }
}

export function buildPromptExportFile(
  title: string,
  content: string,
  styleSuffix: string,
  options: {exportedAt?: Date | string} = {}
): BuiltFileExport {
  const stamp = formatExportTimestamp(options.exportedAt);
  const safeSuffix = slugifyFilename(styleSuffix, 'prompt');
  return {
    filename: `${slugifyFilename(title)}-${stamp}-${safeSuffix}.txt`,
    mimeType: 'text/plain;charset=utf-8',
    content,
  };
}

export const EXPORT_VIEW_UI_PREFS_STORAGE_KEY = 'auteur-editor-export-view-ui-v1';

export type BuiltinExportRecipeId = 'default' | 'shot_list' | 'chronological';

export interface BuiltinExportRecipe {
  id: BuiltinExportRecipeId;
  label: string;
  description: string;
  options: DeterministicExportOptions;
}

export const BUILTIN_EXPORT_RECIPES: readonly BuiltinExportRecipe[] = [
  {
    id: 'default',
    label: 'Split by Type',
    description:
      'GOAL → AESTHETIC → SEQUENCE (First Frame merged), split by type with Seq 1: prefixes, CAM slots, and Additional Notes',
    options: cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
  },
  {
    id: 'shot_list',
    label: 'Shot List',
    description:
      'Plain label headers (GOAL:, SHOT LIST:, AESTHETIC: below execution) grouped by camera cuts & holds (Shot 1:) with repeated character looks',
    options: {
      ...cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
      headerStyle: 'plain_colon',
      aestheticStyle: 'key_value',
      blockOrder: ['INTENT', 'LOGIC', 'OPENING', 'EXECUTION', 'AESTHETIC'],
      blockRules: {
        INTENT: {included: true, renameTo: 'GOAL'},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: true, renameTo: 'First Frame'},
        EXECUTION: {included: true, renameTo: 'SHOT LIST'},
      },
      layout: 'shot_list',
      dimensionMode: 'combined',
      numberingStyle: 'shot',
      repeatCharacterDescriptors: true,
      cameraFormat: 'keep_slot',
      dialogueFormat: 'colon_quoted',
      audioFormat: 'labeled_sfx',
      includeTimestamps: true,
    },
  },
  {
    id: 'chronological',
    label: 'Chronological',
    description:
      'Bracketed headers ([INTENT], [AESTHETIC], [EXECUTION]) with one numbered line per Macro-State (1., 2., 3.) keeping camera, action, dialogue, and audio together',
    options: {
      ...cloneDeterministicExportOptions(DEFAULT_DETERMINISTIC_EXPORT_OPTIONS),
      headerStyle: 'brackets',
      aestheticStyle: 'key_value',
      blockRules: {
        INTENT: {included: true, renameTo: ''},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: true, renameTo: ''},
        EXECUTION: {included: true, renameTo: ''},
      },
      layout: 'prose_beats',
      dimensionMode: 'combined',
      numberingStyle: 'decimal',
      cameraFormat: 'expanded_prose',
      dialogueFormat: 'quoted_prose',
      audioFormat: 'labeled_sfx',
      includeTimestamps: true,
      repeatCharacterDescriptors: false,
    },
  },
];

export function getBuiltinExportRecipe(
  id: BuiltinExportRecipeId = 'default'
): BuiltinExportRecipe {
  return BUILTIN_EXPORT_RECIPES.find((recipe) => recipe.id === id) ?? BUILTIN_EXPORT_RECIPES[0];
}

export type ExportMiddleTab = 'rule_based' | 'ai_rewrite' | 'source';
export type ExportPreviewFormat = 'raw' | 'markdown';

export interface ExportViewUiPrefs {
  isRulesPanelOpen: boolean;
  isAiPanelOpen: boolean | null;
  middleTab: ExportMiddleTab;
  previewFormat: ExportPreviewFormat;
  activeBuiltinRecipeId: BuiltinExportRecipeId;
}

export const DEFAULT_EXPORT_VIEW_UI_PREFS: ExportViewUiPrefs = {
  isRulesPanelOpen: true,
  isAiPanelOpen: null,
  middleTab: 'rule_based',
  previewFormat: 'raw',
  activeBuiltinRecipeId: 'default',
};

const VALID_EXPORT_MIDDLE_TABS = new Set<ExportMiddleTab>(['rule_based', 'ai_rewrite', 'source']);
const VALID_EXPORT_PREVIEW_FORMATS = new Set<ExportPreviewFormat>(['raw', 'markdown']);
const VALID_BUILTIN_RECIPE_IDS = new Set<BuiltinExportRecipeId>([
  'default',
  'shot_list',
  'chronological',
]);

export function loadExportViewUiPrefs(
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): ExportViewUiPrefs {
  const store = getStorage(storage);
  if (!store) return {...DEFAULT_EXPORT_VIEW_UI_PREFS};
  try {
    const raw = store.getItem(EXPORT_VIEW_UI_PREFS_STORAGE_KEY);
    if (!raw) return {...DEFAULT_EXPORT_VIEW_UI_PREFS};
    const parsed = JSON.parse(raw) as Partial<ExportViewUiPrefs>;
    if (!parsed || typeof parsed !== 'object') {
      return {...DEFAULT_EXPORT_VIEW_UI_PREFS};
    }
    return {
      isRulesPanelOpen:
        typeof parsed.isRulesPanelOpen === 'boolean'
          ? parsed.isRulesPanelOpen
          : DEFAULT_EXPORT_VIEW_UI_PREFS.isRulesPanelOpen,
      isAiPanelOpen:
        typeof parsed.isAiPanelOpen === 'boolean' || parsed.isAiPanelOpen === null
          ? parsed.isAiPanelOpen
          : DEFAULT_EXPORT_VIEW_UI_PREFS.isAiPanelOpen,
      middleTab: pickValid(
        parsed.middleTab,
        VALID_EXPORT_MIDDLE_TABS,
        DEFAULT_EXPORT_VIEW_UI_PREFS.middleTab
      ),
      previewFormat: pickValid(
        parsed.previewFormat,
        VALID_EXPORT_PREVIEW_FORMATS,
        DEFAULT_EXPORT_VIEW_UI_PREFS.previewFormat
      ),
      activeBuiltinRecipeId: pickValid(
        parsed.activeBuiltinRecipeId,
        VALID_BUILTIN_RECIPE_IDS,
        DEFAULT_EXPORT_VIEW_UI_PREFS.activeBuiltinRecipeId
      ),
    };
  } catch {
    return {...DEFAULT_EXPORT_VIEW_UI_PREFS};
  }
}

export function saveExportViewUiPrefs(
  prefs: ExportViewUiPrefs,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    store.setItem(EXPORT_VIEW_UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-browsing failures
  }
}
