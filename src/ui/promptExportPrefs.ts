import {
  DEFAULT_DETERMINISTIC_EXPORT_OPTIONS,
  DETERMINISTIC_EXPORT_PRESETS,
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
import type {AiExportStylePresetId} from '../services/geminiPromptExport.ts';
import {
  formatExportTimestamp,
  slugifyFilename,
  type BuiltFileExport,
} from './scriptLibraryCodec.ts';

export const PROMPT_EXPORT_PREFS_STORAGE_KEY = 'auteur-editor-prompt-export-prefs-v1';

export type PromptExportModeTab = 'deterministic' | 'ai';

export interface PromptExportPrefs {
  activeTab: PromptExportModeTab;
  deterministicPresetId: PromptExportPresetId;
  deterministicOptions: DeterministicExportOptions;
  aiPresetId: AiExportStylePresetId;
  aiCustomInstructions: string;
}

export const DEFAULT_PROMPT_EXPORT_PREFS: PromptExportPrefs = {
  activeTab: 'deterministic',
  deterministicPresetId: 'narrative_prose',
  deterministicOptions: {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS},
  aiPresetId: 'cinematic_prose',
  aiCustomInstructions: '',
};

const VALID_TABS = new Set<PromptExportModeTab>(['deterministic', 'ai']);
const VALID_PRESETS = new Set<PromptExportPresetId>(
  DETERMINISTIC_EXPORT_PRESETS.map((p) => p.id)
);
const VALID_LAYOUTS = new Set<PromptExportLayout>([
  'prose_paragraph',
  'prose_beats',
  'shot_list',
  'timecoded',
  'tagless',
]);
const VALID_STAGING_MODES = new Set<PromptStagingMode>([
  'inline_prose',
  'labeled_header',
  'execution_only',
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
const VALID_ONSCREEN_FORMATS = new Set<PromptOnScreenTextFormat>([
  'labeled',
  'canonical',
  'omit',
]);
const VALID_REFERENCE_MODES = new Set<PromptReferenceMode>(['resolve_names', 'keep']);
const VALID_AI_PRESETS = new Set<AiExportStylePresetId>([
  'cinematic_prose',
  'multi_shot_director',
  'timecoded_av',
  'visual_only',
  'ultra_compact',
]);

function pickValid<T extends string>(value: unknown, valid: ReadonlySet<T>, fallback: T): T {
  return typeof value === 'string' && valid.has(value as T) ? (value as T) : fallback;
}

function normalizeDeterministicOptions(
  input: unknown,
  fallback: DeterministicExportOptions
): DeterministicExportOptions {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {...fallback};
  }
  const obj = input as Record<string, unknown>;
  return {
    layout: pickValid(obj.layout, VALID_LAYOUTS, fallback.layout),
    stagingMode: pickValid(obj.stagingMode, VALID_STAGING_MODES, fallback.stagingMode),
    includeIntent:
      typeof obj.includeIntent === 'boolean' ? obj.includeIntent : fallback.includeIntent,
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
  };
}

function getStorage(storage?: Pick<Storage, 'getItem' | 'setItem'>): Pick<Storage, 'getItem' | 'setItem'> | null {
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
      deterministicOptions: {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS},
    };
  }

  try {
    const raw = store.getItem(PROMPT_EXPORT_PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PROMPT_EXPORT_PREFS,
        deterministicOptions: {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS},
      };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ...DEFAULT_PROMPT_EXPORT_PREFS,
        deterministicOptions: {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS},
      };
    }

    const deterministicPresetId = pickValid(
      parsed.deterministicPresetId,
      VALID_PRESETS,
      DEFAULT_PROMPT_EXPORT_PREFS.deterministicPresetId
    );
    const presetDefaults =
      DETERMINISTIC_EXPORT_PRESETS.find((p) => p.id === deterministicPresetId)?.options ??
      DEFAULT_DETERMINISTIC_EXPORT_OPTIONS;

    return {
      activeTab: pickValid(parsed.activeTab, VALID_TABS, DEFAULT_PROMPT_EXPORT_PREFS.activeTab),
      deterministicPresetId,
      deterministicOptions: normalizeDeterministicOptions(parsed.deterministicOptions, presetDefaults),
      aiPresetId: pickValid(parsed.aiPresetId, VALID_AI_PRESETS, DEFAULT_PROMPT_EXPORT_PREFS.aiPresetId),
      aiCustomInstructions:
        typeof parsed.aiCustomInstructions === 'string'
          ? parsed.aiCustomInstructions
          : DEFAULT_PROMPT_EXPORT_PREFS.aiCustomInstructions,
    };
  } catch {
    return {
      ...DEFAULT_PROMPT_EXPORT_PREFS,
      deterministicOptions: {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS},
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
