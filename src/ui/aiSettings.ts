import {useCallback, useEffect, useRef, useState} from 'react';
import type {QuickScanSensitivity} from '../services/geminiDecisions.ts';

export type {QuickScanSensitivity};

export type GeminiModelId =
  | 'gemini-helium'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-4-hydrogen';
export type LegacyGeminiModelId = 'gemini-3.8-flash' | 'gemini-3.5-flash-lite';
export type KnownGeminiModelId = GeminiModelId | LegacyGeminiModelId;
export type ReasoningLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
export type MediaResolutionSetting = 'default' | 'low' | 'medium' | 'high' | 'ultra_high';
export type WireMediaResolution = 'low' | 'medium' | 'high' | 'ultra_high';

export interface SavedApiKeyEntry {
  id: string;
  label: string;
  apiKey: string;
}

export interface MediaResolutionOption {
  id: MediaResolutionSetting;
  label: string;
  description: string;
}

export interface QuickScanSensitivityOption {
  id: QuickScanSensitivity;
  label: string;
  description: string;
}

export const DEFAULT_QUICK_SCAN_SENSITIVITY: QuickScanSensitivity = 'balanced';

export const QUICK_SCAN_SENSITIVITY_OPTIONS: readonly QuickScanSensitivityOption[] = [
  {
    id: 'strict',
    label: 'Strict',
    description: 'High recall — flags >=35% and highlights borderline >=20%',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Recommended — flags >=50% and highlights borderline >=28%',
  },
  {
    id: 'lenient',
    label: 'Lenient',
    description: 'Low noise — flags >=65% and highlights borderline >=42%',
  },
] as const;

export interface KnownGeminiModelOption {
  id: KnownGeminiModelId;
  label: string;
  shortLabel: string;
  compactDesc: string;
  description: string;
  tier: 'lite' | 'flash' | 'fast' | 'balanced' | 'deep';
  family: 'gemini-4' | 'gemini-3-flash';
}

export interface GeminiModelOption extends KnownGeminiModelOption {
  id: GeminiModelId;
  tier: 'fast' | 'balanced' | 'deep';
  family: 'gemini-4';
  supportedReasoningLevels: readonly ReasoningLevel[];
  isLegacy?: boolean;
}

export interface ReasoningLevelOption {
  id: ReasoningLevel;
  label: string;
  shortLabel: string;
  description: string;
}

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-helium';
export const DEFAULT_REASONING_LEVEL: ReasoningLevel = 'high';

export const GEMINI_MODEL_OPTIONS: readonly GeminiModelOption[] = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    shortLabel: 'Helium',
    compactDesc: 'Fast everyday edits & 5 thinking levels',
    description:
      '1M context · Fast, token-efficient default for everyday agentic edits, multimodal briefs, and auto video processing',
    tier: 'fast',
    family: 'gemini-4',
    supportedReasoningLevels: ['minimal', 'low', 'medium', 'high', 'xhigh'],
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    shortLabel: 'Neon',
    compactDesc: 'Frontier intelligence with fast completion',
    description:
      '1M context · Frontier-level intelligence with fast end-to-end completion for rewrites and coverage',
    tier: 'balanced',
    family: 'gemini-4',
    supportedReasoningLevels: ['low', 'medium', 'high', 'xhigh'],
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    shortLabel: 'Carbon',
    compactDesc: 'Strongest reasoning for complex audits',
    description:
      '1M context · Strongest frontier reasoning for complex multi-lens audits and dense drafts',
    tier: 'deep',
    family: 'gemini-4',
    supportedReasoningLevels: ['low', 'medium', 'high'],
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    compactDesc: 'Legacy fast balanced Gemini 4 model',
    description:
      '1M context · Previous-generation fast, balanced performance for everyday agentic edits and multimodal briefs',
    tier: 'fast',
    family: 'gemini-4',
    supportedReasoningLevels: ['low', 'medium', 'high', 'xhigh'],
    isLegacy: true,
  },
] as const;

export const PRIMARY_GEMINI_MODEL_OPTIONS: readonly GeminiModelOption[] =
  GEMINI_MODEL_OPTIONS.filter((m) => !m.isLegacy);

export const LEGACY_SELECTABLE_GEMINI_MODEL_OPTIONS: readonly GeminiModelOption[] =
  GEMINI_MODEL_OPTIONS.filter((m) => m.isLegacy === true);

/**
 * Retired Gemini 3.x model metadata retained strictly for rendering historical
 * sessions, turn traces, export history, and Usage Analytics without fallback mislabeling.
 */
export const LEGACY_GEMINI_MODEL_OPTIONS: readonly KnownGeminiModelOption[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    shortLabel: '3.8 Flash',
    compactDesc: 'High-intelligence agentic Flash workhorse',
    description:
      '1M context · High-intelligence Flash workhorse for long-horizon agentic edits, tool loops, and multimodal briefs',
    tier: 'flash',
    family: 'gemini-3-flash',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: '3.5 Flash-Lite',
    compactDesc: 'Ultra-low-cost, low-latency quick iterations',
    description:
      '1M context · Latest Flash-Lite model — cost-efficient, low-latency multimodal edits and quick passes',
    tier: 'lite',
    family: 'gemini-3-flash',
  },
] as const;

export const REASONING_LEVEL_OPTIONS: readonly ReasoningLevelOption[] = [
  {
    id: 'minimal',
    label: 'Minimal',
    shortLabel: 'Min',
    description: 'Near-zero thinking, lowest latency (Helium only)',
  },
  {
    id: 'low',
    label: 'Low',
    shortLabel: 'Low',
    description: 'Lowest latency for quick iterations',
  },
  {
    id: 'medium',
    label: 'Medium',
    shortLabel: 'Med',
    description: 'Balanced reasoning depth and speed',
  },
  {
    id: 'high',
    label: 'High',
    shortLabel: 'High',
    description: 'Thorough spatial, temporal, and continuity reasoning',
  },
  {
    id: 'xhigh',
    label: 'XHigh',
    shortLabel: 'XHigh',
    description: 'Deepest reasoning for complex multi-step problems',
  },
] as const;

export const DEFAULT_MEDIA_RESOLUTION: MediaResolutionSetting = 'default';

export const MEDIA_RESOLUTION_OPTIONS: readonly MediaResolutionOption[] = [
  {
    id: 'default',
    label: 'Default',
    description: 'Gemini native default (1,120 img · 70/f vid · 560 PDF)',
  },
  {
    id: 'low',
    label: 'Low',
    description: 'Lowest token cost (280 img · 70/f vid · 280 PDF)',
  },
  {
    id: 'medium',
    label: 'Medium',
    description: 'Balanced detail & cost (560 img · 70/f vid · 560 PDF)',
  },
  {
    id: 'high',
    label: 'High',
    description: 'High visual detail (1,120 img · 280/f vid · 1,120 PDF)',
  },
  {
    id: 'ultra_high',
    label: 'Ultra',
    description: 'Max image detail (2,240 img; videos & PDFs use High)',
  },
] as const;

export const DEFAULT_SAVED_KEY_ID = 'key-1';
export const DEFAULT_SAVED_KEY_LABEL = 'Primary Key';

const VALID_MODELS = new Set<string>(GEMINI_MODEL_OPTIONS.map((m) => m.id));
const VALID_KNOWN_MODELS = new Set<string>([
  ...GEMINI_MODEL_OPTIONS.map((m) => m.id),
  ...LEGACY_GEMINI_MODEL_OPTIONS.map((m) => m.id),
]);
const VALID_REASONING_LEVELS = new Set<string>(REASONING_LEVEL_OPTIONS.map((r) => r.id));
const VALID_QUICK_SCAN_SENSITIVITIES = new Set<string>(
  QUICK_SCAN_SENSITIVITY_OPTIONS.map((s) => s.id)
);
const VALID_MEDIA_RESOLUTIONS = new Set<string>(MEDIA_RESOLUTION_OPTIONS.map((m) => m.id));

export const AI_SETTINGS_STORAGE_KEY = 'auteur-editor-ai-settings-v1';
export const AI_API_KEY_STORAGE_KEY = 'auteur-editor-ai-api-key-v1';

export interface AiSettings {
  model: GeminiModelId;
  reasoningLevel: ReasoningLevel;
  quickScanSensitivity: QuickScanSensitivity;
  mediaResolution: MediaResolutionSetting;
  /** Resolved active Primary (Chat, Export & Uploads) API key string. */
  apiKey: string;
  /** Named list of browser-local BYOK keys stored strictly in the credential store. */
  savedKeys: SavedApiKeyEntry[];
  /** Active saved key ID routed to Chat, Export, and Files API uploads. */
  primaryKeyId: string;
  /** Optional saved key ID routed exclusively to Quick Scan (null = Same as Primary). */
  quickScanKeyId: string | null;
  sessionOnly: boolean;
  showThinkingSummary: boolean;
  showEstimatedCost: boolean;
  showDebugTrace: boolean;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  model: DEFAULT_GEMINI_MODEL,
  reasoningLevel: DEFAULT_REASONING_LEVEL,
  quickScanSensitivity: DEFAULT_QUICK_SCAN_SENSITIVITY,
  mediaResolution: DEFAULT_MEDIA_RESOLUTION,
  apiKey: '',
  savedKeys: [],
  primaryKeyId: '',
  quickScanKeyId: null,
  sessionOnly: false,
  showThinkingSummary: true,
  showEstimatedCost: true,
  showDebugTrace: false,
};

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AiSettingsStorageAdapters {
  local?: KeyValueStorageLike | null;
  session?: KeyValueStorageLike | null;
}

function getDefaultStores(): {
  local: KeyValueStorageLike | null;
  session: KeyValueStorageLike | null;
} {
  if (typeof window === 'undefined') {
    return {local: null, session: null};
  }
  let local: KeyValueStorageLike | null = null;
  let session: KeyValueStorageLike | null = null;
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  try {
    session = window.sessionStorage;
  } catch {
    session = null;
  }
  return {local, session};
}

function resolveStores(adapters?: AiSettingsStorageAdapters): {
  local: KeyValueStorageLike | null;
  session: KeyValueStorageLike | null;
} {
  if (!adapters) {
    return getDefaultStores();
  }
  const defaults = getDefaultStores();
  return {
    local: adapters.local === undefined ? defaults.local : adapters.local,
    session: adapters.session === undefined ? defaults.session : adapters.session,
  };
}

function safeGet(storage: KeyValueStorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage: KeyValueStorageLike | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage quota or restricted-environment errors
  }
}

function safeRemove(storage: KeyValueStorageLike | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore restricted-environment errors
  }
}

export function isGeminiModelId(value: unknown): value is GeminiModelId {
  return typeof value === 'string' && VALID_MODELS.has(value);
}

export function isKnownGeminiModelId(value: unknown): value is KnownGeminiModelId {
  return typeof value === 'string' && VALID_KNOWN_MODELS.has(value);
}

export function isReasoningLevel(value: unknown): value is ReasoningLevel {
  return typeof value === 'string' && VALID_REASONING_LEVELS.has(value);
}

export function isQuickScanSensitivity(value: unknown): value is QuickScanSensitivity {
  return typeof value === 'string' && VALID_QUICK_SCAN_SENSITIVITIES.has(value);
}

export function isMediaResolutionSetting(value: unknown): value is MediaResolutionSetting {
  return typeof value === 'string' && VALID_MEDIA_RESOLUTIONS.has(value);
}

/**
 * Resolves the wire `resolution` field sent on Gemini Interactions / Decisions media blocks.
 * Returns `undefined` when set to `'default'`, on audio blocks (fixed 25 tok/s), or on
 * Decisions API document blocks (which do not accept `resolution`), and clamps `'ultra_high'`
 * to `'high'` on non-image media per Gemini API rules.
 */
export function resolveWireMediaResolution(
  setting: MediaResolutionSetting | undefined,
  kind: 'image' | 'video' | 'audio' | 'document',
  api: 'interactions' | 'decisions' = 'interactions'
): WireMediaResolution | undefined {
  if (!setting || setting === 'default') return undefined;
  if (kind === 'audio') return undefined;
  if (api === 'decisions' && kind === 'document') return undefined;
  if (setting === 'ultra_high' && kind !== 'image') return 'high';
  return setting;
}

/**
 * Computes a deterministic, non-secret key fingerprint (`key_<16hex>`) for tracking
 * server-side Files API and Interactions ID ownership without storing raw secrets.
 */
export function computeApiKeyFingerprint(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length === 0) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `key_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function getGeminiModelOption(model: KnownGeminiModelId): KnownGeminiModelOption {
  return (
    GEMINI_MODEL_OPTIONS.find((option) => option.id === model) ??
    LEGACY_GEMINI_MODEL_OPTIONS.find((option) => option.id === model) ??
    GEMINI_MODEL_OPTIONS[0]
  );
}

export function getSelectableGeminiModelOption(model: GeminiModelId): GeminiModelOption {
  return GEMINI_MODEL_OPTIONS.find((option) => option.id === model) ?? GEMINI_MODEL_OPTIONS[0];
}

export function getSupportedReasoningLevels(model: GeminiModelId): readonly ReasoningLevel[] {
  return getSelectableGeminiModelOption(model).supportedReasoningLevels;
}

export function isReasoningLevelSupportedByModel(
  model: GeminiModelId,
  level: ReasoningLevel
): boolean {
  return getSupportedReasoningLevels(model).includes(level);
}

export function clampReasoningLevelForModel(
  model: GeminiModelId,
  level: ReasoningLevel
): ReasoningLevel {
  const supported = getSupportedReasoningLevels(model);
  if (supported.includes(level)) return level;
  if (level === 'minimal' && supported.includes('low')) return 'low';
  if (level === 'xhigh' && supported.includes('high')) return 'high';
  return supported.includes('high') ? 'high' : supported[0];
}

export function getReasoningLevelOption(level: ReasoningLevel): ReasoningLevelOption {
  return (
    REASONING_LEVEL_OPTIONS.find((option) => option.id === level) ??
    REASONING_LEVEL_OPTIONS.find((option) => option.id === DEFAULT_REASONING_LEVEL) ??
    REASONING_LEVEL_OPTIONS[0]
  );
}

export function getActiveChatApiKey(settings: Pick<AiSettings, 'apiKey'>): string {
  return settings.apiKey.trim();
}

export function getActiveQuickScanApiKey(
  settings: Pick<AiSettings, 'apiKey' | 'savedKeys' | 'quickScanKeyId'>
): string {
  if (settings.quickScanKeyId) {
    const dedicated = settings.savedKeys.find((entry) => entry.id === settings.quickScanKeyId);
    if (dedicated) {
      return dedicated.apiKey.trim();
    }
  }
  return settings.apiKey.trim();
}

export function resolveSavedKeyLabelForRole(
  settings: Pick<AiSettings, 'savedKeys' | 'primaryKeyId' | 'quickScanKeyId'>,
  role: 'chat' | 'quickScan'
): string | null {
  const targetId = role === 'quickScan' && settings.quickScanKeyId ? settings.quickScanKeyId : settings.primaryKeyId;
  if (!targetId) return null;
  const entry = settings.savedKeys.find((item) => item.id === targetId);
  return entry?.label.trim() || null;
}

export function hasConfiguredApiKey(settings: Pick<AiSettings, 'apiKey'>): boolean {
  return settings.apiKey.trim().length > 0;
}

export function hasConfiguredQuickScanApiKey(
  settings: Pick<AiSettings, 'apiKey' | 'savedKeys' | 'quickScanKeyId'>
): boolean {
  return getActiveQuickScanApiKey(settings).length > 0;
}

interface PersistedAiPrefs {
  model: GeminiModelId;
  reasoningLevel: ReasoningLevel;
  quickScanSensitivity: QuickScanSensitivity;
  mediaResolution: MediaResolutionSetting;
  primaryKeyId: string;
  quickScanKeyId: string | null;
  sessionOnly: boolean;
  showThinkingSummary: boolean;
  showEstimatedCost: boolean;
  showDebugTrace: boolean;
}

function sanitizePersistedPrefs(input: unknown): PersistedAiPrefs {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      model: DEFAULT_AI_SETTINGS.model,
      reasoningLevel: DEFAULT_AI_SETTINGS.reasoningLevel,
      quickScanSensitivity: DEFAULT_AI_SETTINGS.quickScanSensitivity,
      mediaResolution: DEFAULT_AI_SETTINGS.mediaResolution,
      primaryKeyId: '',
      quickScanKeyId: null,
      sessionOnly: DEFAULT_AI_SETTINGS.sessionOnly,
      showThinkingSummary: DEFAULT_AI_SETTINGS.showThinkingSummary,
      showEstimatedCost: DEFAULT_AI_SETTINGS.showEstimatedCost,
      showDebugTrace: DEFAULT_AI_SETTINGS.showDebugTrace,
    };
  }
  const record = input as Record<string, unknown>;
  // Retired Gemini 3.x selections (gemini-3.8-flash, gemini-3.5-flash-lite) fall through to DEFAULT_AI_SETTINGS.model (gemini-helium).
  const resolvedModel: GeminiModelId = isGeminiModelId(record.model)
    ? record.model
    : record.model === 'gemini-4-argon'
      ? 'gemini-4-neon'
      : DEFAULT_AI_SETTINGS.model;
  const rawReasoningLevel: ReasoningLevel = isReasoningLevel(record.reasoningLevel)
    ? record.reasoningLevel
    : DEFAULT_AI_SETTINGS.reasoningLevel;
  const resolvedReasoningLevel = clampReasoningLevelForModel(resolvedModel, rawReasoningLevel);
  return {
    model: resolvedModel,
    reasoningLevel: resolvedReasoningLevel,
    quickScanSensitivity: isQuickScanSensitivity(record.quickScanSensitivity)
      ? record.quickScanSensitivity
      : DEFAULT_AI_SETTINGS.quickScanSensitivity,
    mediaResolution: isMediaResolutionSetting(record.mediaResolution)
      ? record.mediaResolution
      : DEFAULT_AI_SETTINGS.mediaResolution,
    primaryKeyId: typeof record.primaryKeyId === 'string' ? record.primaryKeyId.trim() : '',
    quickScanKeyId:
      typeof record.quickScanKeyId === 'string' && record.quickScanKeyId.trim().length > 0
        ? record.quickScanKeyId.trim()
        : null,
    sessionOnly:
      typeof record.sessionOnly === 'boolean'
        ? record.sessionOnly
        : DEFAULT_AI_SETTINGS.sessionOnly,
    showThinkingSummary:
      typeof record.showThinkingSummary === 'boolean'
        ? record.showThinkingSummary
        : DEFAULT_AI_SETTINGS.showThinkingSummary,
    showEstimatedCost:
      typeof record.showEstimatedCost === 'boolean'
        ? record.showEstimatedCost
        : DEFAULT_AI_SETTINGS.showEstimatedCost,
    showDebugTrace:
      typeof record.showDebugTrace === 'boolean'
        ? record.showDebugTrace
        : DEFAULT_AI_SETTINGS.showDebugTrace,
  };
}

function sanitizeSavedKeysArray(input: unknown): SavedApiKeyEntry[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: SavedApiKeyEntry[] = [];
  for (let i = 0; i < input.length; i++) {
    const raw = input[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const rec = raw as Record<string, unknown>;
    const rawId = typeof rec.id === 'string' && rec.id.trim().length > 0 ? rec.id.trim() : `key-${i + 1}`;
    let id = rawId;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${rawId}-${suffix++}`;
    }
    seen.add(id);
    const rawLabel = typeof rec.label === 'string' ? rec.label : '';
    const label = rawLabel.trim().length > 0 ? rawLabel : `Key ${result.length + 1}`;
    const apiKey = typeof rec.apiKey === 'string' ? rec.apiKey.trim() : '';
    result.push({id, label, apiKey});
  }
  return result;
}

function parseStoredKeyring(rawStored: string | null): SavedApiKeyEntry[] {
  if (!rawStored) return [];
  const trimmed = rawStored.trim();
  if (trimmed.length === 0) return [];
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return sanitizeSavedKeysArray(parsed);
      }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>;
        if (Array.isArray(rec.keys)) {
          return sanitizeSavedKeysArray(rec.keys);
        }
        if (typeof rec.apiKey === 'string' && rec.apiKey.trim().length > 0) {
          return [
            {
              id: DEFAULT_SAVED_KEY_ID,
              label: DEFAULT_SAVED_KEY_LABEL,
              apiKey: rec.apiKey.trim(),
            },
          ];
        }
      }
      return [];
    } catch {
      // Fall through to legacy raw string key
    }
  }
  return [
    {
      id: DEFAULT_SAVED_KEY_ID,
      label: DEFAULT_SAVED_KEY_LABEL,
      apiKey: trimmed,
    },
  ];
}

function serializeKeyringForStore(savedKeys: readonly SavedApiKeyEntry[]): string | null {
  if (savedKeys.length === 0) return null;
  if (
    savedKeys.length === 1 &&
    savedKeys[0].id === DEFAULT_SAVED_KEY_ID &&
    savedKeys[0].label === DEFAULT_SAVED_KEY_LABEL
  ) {
    return savedKeys[0].apiKey.length > 0 ? savedKeys[0].apiKey : null;
  }
  const hasAnyKeyOrCustomSlot = savedKeys.some(
    (entry) => entry.apiKey.length > 0 || entry.label.trim().length > 0
  );
  if (!hasAnyKeyOrCustomSlot) return null;
  return JSON.stringify({v: 2, keys: savedKeys});
}

function reconcileKeyringSettings(
  prefs: PersistedAiPrefs,
  savedKeysInput: readonly SavedApiKeyEntry[],
  fallbackApiKey?: string
): {
  savedKeys: SavedApiKeyEntry[];
  primaryKeyId: string;
  quickScanKeyId: string | null;
  apiKey: string;
} {
  let savedKeys = savedKeysInput.map((entry) => ({
    id: entry.id,
    label: entry.label,
    apiKey: entry.apiKey,
  }));

  if (savedKeys.length === 0 && typeof fallbackApiKey === 'string' && fallbackApiKey.trim().length > 0) {
    savedKeys = [
      {
        id: DEFAULT_SAVED_KEY_ID,
        label: DEFAULT_SAVED_KEY_LABEL,
        apiKey: fallbackApiKey.trim(),
      },
    ];
  }

  if (savedKeys.length === 0) {
    return {
      savedKeys: [],
      primaryKeyId: '',
      quickScanKeyId: null,
      apiKey: '',
    };
  }

  const primaryEntry =
    savedKeys.find((entry) => entry.id === prefs.primaryKeyId) ?? savedKeys[0];
  const resolvedPrimaryKeyId = primaryEntry.id;

  const resolvedQuickScanKeyId =
    prefs.quickScanKeyId && savedKeys.some((entry) => entry.id === prefs.quickScanKeyId)
      ? prefs.quickScanKeyId
      : null;

  return {
    savedKeys,
    primaryKeyId: resolvedPrimaryKeyId,
    quickScanKeyId: resolvedQuickScanKeyId,
    apiKey: primaryEntry.apiKey,
  };
}

export function sanitizeAiSettings(input: unknown): AiSettings {
  const prefs = sanitizePersistedPrefs(input);
  const record =
    input && typeof input === 'object' && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const rawKey = typeof record.apiKey === 'string' ? record.apiKey.trim() : '';
  const hasExplicitSavedKeys = Array.isArray(record.savedKeys);
  const parsedSavedKeys = hasExplicitSavedKeys ? sanitizeSavedKeysArray(record.savedKeys) : [];

  const reconciled = reconcileKeyringSettings(
    prefs,
    parsedSavedKeys,
    parsedSavedKeys.length > 0 ? undefined : rawKey
  );

  return {
    ...prefs,
    ...reconciled,
  };
}

export function createNextSavedKeyEntry(
  existing: readonly SavedApiKeyEntry[],
  overrides?: Partial<Pick<SavedApiKeyEntry, 'label' | 'apiKey'>>
): SavedApiKeyEntry {
  const existingIds = new Set(existing.map((entry) => entry.id));
  let idx = existing.length + 1;
  while (existingIds.has(`key-${idx}`)) {
    idx += 1;
  }
  const id = `key-${idx}`;
  const defaultLabel = existing.length === 0 ? DEFAULT_SAVED_KEY_LABEL : `Key ${idx}`;
  return {
    id,
    label: overrides?.label?.trim() || defaultLabel,
    apiKey: overrides?.apiKey?.trim() ?? '',
  };
}

/**
 * Loads persisted AI preferences from localStorage and reads the BYOK keyring from
 * either sessionStorage (`sessionOnly: true`) or localStorage (`sessionOnly: false`).
 */
export function loadStoredAiSettings(adapters?: AiSettingsStorageAdapters): AiSettings {
  const {local, session} = resolveStores(adapters);
  let prefs = sanitizePersistedPrefs(null);

  const rawPrefs = safeGet(local, AI_SETTINGS_STORAGE_KEY);
  if (rawPrefs) {
    try {
      prefs = sanitizePersistedPrefs(JSON.parse(rawPrefs));
    } catch {
      // Fallback cleanly to defaults on corrupt JSON
    }
  }

  const keyStore = prefs.sessionOnly ? session : local;
  const storedKeyPayload = safeGet(keyStore, AI_API_KEY_STORAGE_KEY);
  const loadedKeys = parseStoredKeyring(storedKeyPayload);
  const reconciled = reconcileKeyringSettings(prefs, loadedKeys);

  return {
    ...prefs,
    ...reconciled,
  };
}

/**
 * Persists non-secret AI preferences in localStorage and stores the BYOK keyring
 * strictly in the selected store (`sessionStorage` when `sessionOnly` is true,
 * `localStorage` when false), purging any stale copy from the inactive store.
 */
export function saveStoredAiSettings(
  settings: AiSettings,
  adapters?: AiSettingsStorageAdapters
): AiSettings {
  const {local, session} = resolveStores(adapters);
  const normalized = sanitizeAiSettings(settings);

  const prefs: PersistedAiPrefs = {
    model: normalized.model,
    reasoningLevel: normalized.reasoningLevel,
    quickScanSensitivity: normalized.quickScanSensitivity,
    mediaResolution: normalized.mediaResolution,
    primaryKeyId: normalized.primaryKeyId,
    quickScanKeyId: normalized.quickScanKeyId,
    sessionOnly: normalized.sessionOnly,
    showThinkingSummary: normalized.showThinkingSummary,
    showEstimatedCost: normalized.showEstimatedCost,
    showDebugTrace: normalized.showDebugTrace,
  };

  safeSet(local, AI_SETTINGS_STORAGE_KEY, JSON.stringify(prefs));

  const targetKeyStore = normalized.sessionOnly ? session : local;
  const inactiveKeyStore = normalized.sessionOnly ? local : session;

  // Always remove from the inactive store so switching sessionOnly moves keys cleanly
  safeRemove(inactiveKeyStore, AI_API_KEY_STORAGE_KEY);

  const serializedKeys = serializeKeyringForStore(normalized.savedKeys);
  if (serializedKeys !== null) {
    safeSet(targetKeyStore, AI_API_KEY_STORAGE_KEY, serializedKeys);
  } else {
    safeRemove(targetKeyStore, AI_API_KEY_STORAGE_KEY);
  }

  return normalized;
}

/**
 * Clears all stored BYOK API keys from both localStorage and sessionStorage.
 */
export function clearApiKey(adapters?: AiSettingsStorageAdapters): void {
  const {local, session} = resolveStores(adapters);
  safeRemove(local, AI_API_KEY_STORAGE_KEY);
  safeRemove(session, AI_API_KEY_STORAGE_KEY);
}

/**
 * Switches between persistent localStorage and tab-scoped sessionStorage,
 * migrating all existing keys cleanly between stores.
 */
export function switchApiKeyStorageMode(
  current: AiSettings,
  sessionOnly: boolean,
  adapters?: AiSettingsStorageAdapters
): AiSettings {
  const next: AiSettings = {
    ...current,
    sessionOnly,
  };
  return saveStoredAiSettings(next, adapters);
}

/**
 * Returns true when non-credential AI preferences (model, reasoning level,
 * quick scan sensitivity, media quality, and display toggles) already match `DEFAULT_AI_SETTINGS`.
 */
export function isDefaultAiPreferences(
  settings: Pick<
    AiSettings,
    | 'model'
    | 'reasoningLevel'
    | 'quickScanSensitivity'
    | 'mediaResolution'
    | 'showThinkingSummary'
    | 'showEstimatedCost'
    | 'showDebugTrace'
  >
): boolean {
  return (
    settings.model === DEFAULT_AI_SETTINGS.model &&
    settings.reasoningLevel === DEFAULT_AI_SETTINGS.reasoningLevel &&
    settings.quickScanSensitivity === DEFAULT_AI_SETTINGS.quickScanSensitivity &&
    settings.mediaResolution === DEFAULT_AI_SETTINGS.mediaResolution &&
    settings.showThinkingSummary === DEFAULT_AI_SETTINGS.showThinkingSummary &&
    settings.showEstimatedCost === DEFAULT_AI_SETTINGS.showEstimatedCost &&
    settings.showDebugTrace === DEFAULT_AI_SETTINGS.showDebugTrace
  );
}

/**
 * Restores default model, reasoning level, media quality, and display toggles while preserving
 * the user's BYOK saved keys, role routing, and `sessionOnly` storage preference intact.
 */
export function resetAiPreferencesToDefault(
  current: AiSettings,
  adapters?: AiSettingsStorageAdapters
): AiSettings {
  const next: AiSettings = {
    ...DEFAULT_AI_SETTINGS,
    apiKey: current.apiKey,
    savedKeys: current.savedKeys,
    primaryKeyId: current.primaryKeyId,
    quickScanKeyId: current.quickScanKeyId,
    sessionOnly: current.sessionOnly,
  };
  return saveStoredAiSettings(next, adapters);
}

/**
 * Pure helper to update the active primary API key while preserving existing saved keys.
 */
export function applySinglePrimaryApiKey(current: AiSettings, rawApiKey: string): AiSettings {
  const trimmed = rawApiKey.trim();
  if (current.savedKeys.length === 0) {
    if (trimmed.length === 0) {
      return {...current, savedKeys: [], primaryKeyId: '', quickScanKeyId: null, apiKey: ''};
    }
    const created: SavedApiKeyEntry = {
      id: DEFAULT_SAVED_KEY_ID,
      label: DEFAULT_SAVED_KEY_LABEL,
      apiKey: trimmed,
    };
    return {
      ...current,
      savedKeys: [created],
      primaryKeyId: created.id,
      apiKey: trimmed,
    };
  }

  const targetId = current.primaryKeyId || current.savedKeys[0].id;
  // If single default key is emptied to '', drop it cleanly unless user has custom named slots
  if (
    trimmed.length === 0 &&
    current.savedKeys.length === 1 &&
    current.savedKeys[0].id === DEFAULT_SAVED_KEY_ID &&
    current.savedKeys[0].label === DEFAULT_SAVED_KEY_LABEL
  ) {
    return {...current, savedKeys: [], primaryKeyId: '', quickScanKeyId: null, apiKey: ''};
  }

  const nextKeys = current.savedKeys.map((entry) =>
    entry.id === targetId ? {...entry, apiKey: trimmed} : entry
  );
  return {
    ...current,
    savedKeys: nextKeys,
    primaryKeyId: targetId,
    apiKey: trimmed,
  };
}

export function useAiSettings(): {
  settings: AiSettings;
  hasApiKey: boolean;
  hasQuickScanApiKey: boolean;
  updateSettings: (patch: Partial<AiSettings>) => void;
  setApiKey: (apiKey: string) => void;
  addSavedKey: (initial?: Partial<Pick<SavedApiKeyEntry, 'label' | 'apiKey'>>) => string;
  updateSavedKey: (id: string, patch: Partial<Pick<SavedApiKeyEntry, 'label' | 'apiKey'>>) => void;
  removeSavedKey: (id: string) => void;
  setPrimaryKey: (id: string) => void;
  setQuickScanKey: (id: string | null) => void;
  setSessionOnly: (sessionOnly: boolean) => void;
  clearStoredApiKey: () => void;
  resetPreferencesToDefault: () => void;
} {
  const [settings, setSettings] = useState<AiSettings>(() => loadStoredAiSettings());
  const settingsJsonRef = useRef<string>('');
  settingsJsonRef.current = JSON.stringify(settings);
  const skipNextBroadcastRef = useRef<boolean>(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = () => {
      const reloaded = loadStoredAiSettings();
      const reloadedJson = JSON.stringify(reloaded);
      if (reloadedJson !== settingsJsonRef.current) {
        skipNextBroadcastRef.current = true;
        setSettings(reloaded);
      }
    };
    window.addEventListener('auteur-ai-settings-changed', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('auteur-ai-settings-changed', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  useEffect(() => {
    if (skipNextBroadcastRef.current) {
      skipNextBroadcastRef.current = false;
      return;
    }
    if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
    window.dispatchEvent(new CustomEvent('auteur-ai-settings-changed'));
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AiSettings>) => {
    setSettings((prev) => saveStoredAiSettings({...prev, ...patch}));
  }, []);

  const setApiKey = useCallback((apiKey: string) => {
    setSettings((prev) => saveStoredAiSettings(applySinglePrimaryApiKey(prev, apiKey)));
  }, []);

  const addSavedKey = useCallback(
    (initial?: Partial<Pick<SavedApiKeyEntry, 'label' | 'apiKey'>>) => {
      let createdId = '';
      setSettings((prev) => {
        const entry = createNextSavedKeyEntry(prev.savedKeys, initial);
        createdId = entry.id;
        const nextKeys = [...prev.savedKeys, entry];
        return saveStoredAiSettings({
          ...prev,
          savedKeys: nextKeys,
          primaryKeyId: prev.primaryKeyId || entry.id,
        });
      });
      return createdId;
    },
    []
  );

  const updateSavedKey = useCallback(
    (id: string, patch: Partial<Pick<SavedApiKeyEntry, 'label' | 'apiKey'>>) => {
      setSettings((prev) => {
        const nextKeys = prev.savedKeys.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                ...(patch.label !== undefined ? {label: patch.label} : {}),
                ...(patch.apiKey !== undefined ? {apiKey: patch.apiKey.trim()} : {}),
              }
            : entry
        );
        const primary = nextKeys.find((entry) => entry.id === prev.primaryKeyId) ?? nextKeys[0];
        return saveStoredAiSettings({
          ...prev,
          savedKeys: nextKeys,
          apiKey: primary?.apiKey ?? '',
        });
      });
    },
    []
  );

  const removeSavedKey = useCallback((id: string) => {
    setSettings((prev) => {
      const nextKeys = prev.savedKeys.filter((entry) => entry.id !== id);
      const nextPrimary =
        prev.primaryKeyId === id ? (nextKeys[0]?.id ?? '') : prev.primaryKeyId;
      const nextQuickScan = prev.quickScanKeyId === id ? null : prev.quickScanKeyId;
      const nextPrimaryKey = nextKeys.find((entry) => entry.id === nextPrimary)?.apiKey ?? '';
      return saveStoredAiSettings({
        ...prev,
        savedKeys: nextKeys,
        primaryKeyId: nextPrimary,
        quickScanKeyId: nextQuickScan,
        apiKey: nextPrimaryKey,
      });
    });
  }, []);

  const setPrimaryKey = useCallback((id: string) => {
    setSettings((prev) => saveStoredAiSettings({...prev, primaryKeyId: id}));
  }, []);

  const setQuickScanKey = useCallback((id: string | null) => {
    setSettings((prev) => saveStoredAiSettings({...prev, quickScanKeyId: id}));
  }, []);

  const setSessionOnly = useCallback((sessionOnly: boolean) => {
    setSettings((prev) => switchApiKeyStorageMode(prev, sessionOnly));
  }, []);

  const clearStoredApiKey = useCallback(() => {
    clearApiKey();
    setSettings((prev) =>
      saveStoredAiSettings({
        ...prev,
        savedKeys: [],
        primaryKeyId: '',
        quickScanKeyId: null,
        apiKey: '',
      })
    );
  }, []);

  const resetPreferencesToDefault = useCallback(() => {
    setSettings((prev) => resetAiPreferencesToDefault(prev));
  }, []);

  return {
    settings,
    hasApiKey: hasConfiguredApiKey(settings),
    hasQuickScanApiKey: hasConfiguredQuickScanApiKey(settings),
    updateSettings,
    setApiKey,
    addSavedKey,
    updateSavedKey,
    removeSavedKey,
    setPrimaryKey,
    setQuickScanKey,
    setSessionOnly,
    clearStoredApiKey,
    resetPreferencesToDefault,
  };
}

/**
 * Pure two-click confirmation state transition for inline destructive buttons
 * (first click arms the target ID; second click on the same target confirms).
 */
export function resolveTwoClickConfirm(
  armedId: string | null,
  targetId: string
): {nextArmedId: string | null; confirmed: boolean} {
  if (armedId === targetId) {
    return {nextArmedId: null, confirmed: true};
  }
  return {nextArmedId: targetId, confirmed: false};
}
