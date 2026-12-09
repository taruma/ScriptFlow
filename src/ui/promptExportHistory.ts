import {getAiExportStylePreset} from '../services/geminiPromptExport.ts';
import type {ParsedTokenUsage} from './aiPricing.ts';
import {formatBackupByteSize} from './aiSessions.ts';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_REASONING_LEVEL,
  GEMINI_MODEL_OPTIONS,
  REASONING_LEVEL_OPTIONS,
  getGeminiModelOption,
  type GeminiModelId,
  type ReasoningLevel,
} from './aiSettings.ts';
import {
  aiConfigsEqual,
  sanitizeAiRewriteConfig,
  type AiRewriteConfig,
  type PromptExportPrefs,
  type SavedAiExportPreset,
} from './promptExportPrefs.ts';
import {
  formatExportTimestamp,
  slugifyFilename,
  type BuiltFileExport,
} from './scriptLibraryCodec.ts';

export const PROMPT_EXPORT_HISTORY_SCHEMA_VERSION = 1 as const;
export const MAX_AUTO_PROMPT_EXPORT_HISTORY = 100;
export const PROMPT_EXPORT_HISTORY_BACKUP_FORMAT =
  'auteur-prompt-export-history-backup' as const;
export const PROMPT_EXPORT_HISTORY_BACKUP_VERSION = 1 as const;
export const PROMPT_EXPORT_HISTORY_RUN_EXPORT_FORMAT = 'auteur-prompt-export-run' as const;
export const PROMPT_EXPORT_HISTORY_RUN_EXPORT_VERSION = 1 as const;

export type PromptExportHistoryFilterTab = 'all' | 'current_script' | 'pinned';
export type PromptExportHistoryBackupScope = 'all' | 'current_script' | 'pinned' | 'selected';

export interface PromptExportHistoryUsage {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
}

export interface PromptExportHistoryRecord {
  id: string;
  schemaVersion: number;
  createdAt: number;
  scriptSessionKey: string;
  scriptTitleSnapshot: string;
  pinned?: boolean;
  presetId?: string;
  presetName?: string;
  presetWasModified?: boolean;
  model?: GeminiModelId;
  reasoningLevel?: ReasoningLevel;
  config: AiRewriteConfig;
  inputText: string;
  outputText: string;
  thoughtSummary: string;
  durationMs: number;
  costText?: string;
  estimatedCostUsd?: number;
  usage?: PromptExportHistoryUsage;
}

export interface PromptExportHistoryStorageStats {
  runCount: number;
  pinnedCount: number;
  unpinnedCount: number;
  totalBytes: number;
  thoughtBytes: number;
  inputBytes: number;
}

export interface PromptExportHistoryBackupPayload {
  format: typeof PROMPT_EXPORT_HISTORY_BACKUP_FORMAT;
  backupVersion: typeof PROMPT_EXPORT_HISTORY_BACKUP_VERSION;
  exportedAt: string;
  includesThoughtSummary: boolean;
  includesInputText: boolean;
  runCount: number;
  runs: PromptExportHistoryRecord[];
}

export interface BuiltPromptExportHistoryBackupExport extends BuiltFileExport {
  byteSize: number;
  runCount: number;
  includesThoughtSummary: boolean;
  includesInputText: boolean;
  payload: PromptExportHistoryBackupPayload;
}

export interface PromptExportHistoryPresetMatch {
  matchedById: SavedAiExportPreset | null;
  matchedByName: SavedAiExportPreset | null;
  exactConfigMatch: SavedAiExportPreset | null;
  recommendedReplaceTarget: SavedAiExportPreset | null;
  suggestedName: string;
}

export function createPromptExportHistoryId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `pxh-${Date.now()}-${rand}`;
}

export function toPromptExportHistoryUsage(
  usage?: ParsedTokenUsage | PromptExportHistoryUsage | null
): PromptExportHistoryUsage | undefined {
  if (!usage) return undefined;
  const inputTokens =
    typeof usage.inputTokens === 'number' && Number.isFinite(usage.inputTokens)
      ? Math.max(0, Math.round(usage.inputTokens))
      : 0;
  const cachedTokens =
    typeof usage.cachedTokens === 'number' && Number.isFinite(usage.cachedTokens)
      ? Math.max(0, Math.round(usage.cachedTokens))
      : 0;
  const outputTokens =
    typeof usage.outputTokens === 'number' && Number.isFinite(usage.outputTokens)
      ? Math.max(0, Math.round(usage.outputTokens))
      : 0;
  const thoughtTokens =
    typeof usage.thoughtTokens === 'number' && Number.isFinite(usage.thoughtTokens)
      ? Math.max(0, Math.round(usage.thoughtTokens))
      : 0;
  const totalTokens =
    typeof usage.totalTokens === 'number' && Number.isFinite(usage.totalTokens)
      ? Math.max(0, Math.round(usage.totalTokens))
      : inputTokens + outputTokens + thoughtTokens;
  if (totalTokens === 0 && inputTokens === 0 && outputTokens === 0 && thoughtTokens === 0) {
    return undefined;
  }
  return {
    inputTokens,
    cachedTokens,
    outputTokens,
    thoughtTokens,
    totalTokens,
  };
}

export function isValidStoredPromptExportHistory(
  raw: unknown
): raw is PromptExportHistoryRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    rec.id.trim().length > 0 &&
    typeof rec.outputText === 'string' &&
    typeof rec.scriptSessionKey === 'string'
  );
}

export function sanitizePromptExportHistoryRecord(raw: unknown): PromptExportHistoryRecord {
  const rec =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  const createdAt =
    typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
      ? rec.createdAt
      : Date.now();
  const scriptSessionKey =
    typeof rec.scriptSessionKey === 'string' && rec.scriptSessionKey.trim().length > 0
      ? rec.scriptSessionKey.trim()
      : 'standalone';
  const scriptTitleSnapshot =
    typeof rec.scriptTitleSnapshot === 'string' && rec.scriptTitleSnapshot.trim().length > 0
      ? rec.scriptTitleSnapshot.trim()
      : 'Untitled Scene';
  const presetId =
    typeof rec.presetId === 'string' && rec.presetId.trim().length > 0
      ? rec.presetId.trim()
      : undefined;
  const presetName =
    typeof rec.presetName === 'string' && rec.presetName.trim().length > 0
      ? rec.presetName.trim().slice(0, 64)
      : undefined;
  const durationMs =
    typeof rec.durationMs === 'number' && Number.isFinite(rec.durationMs)
      ? Math.max(0, Math.round(rec.durationMs))
      : 0;
  const costText =
    typeof rec.costText === 'string' && rec.costText.trim().length > 0
      ? rec.costText.trim()
      : undefined;
  const estimatedCostUsd =
    typeof rec.estimatedCostUsd === 'number' && Number.isFinite(rec.estimatedCostUsd)
      ? Math.max(0, rec.estimatedCostUsd)
      : undefined;
  const sanitizedUsage =
    rec.usage && typeof rec.usage === 'object' && !Array.isArray(rec.usage)
      ? toPromptExportHistoryUsage(rec.usage as PromptExportHistoryUsage)
      : undefined;
  const legacyConfigObj =
    rec.config && typeof rec.config === 'object' && !Array.isArray(rec.config)
      ? (rec.config as Record<string, unknown>)
      : {};
  const rawModel = typeof rec.model === 'string' ? rec.model : legacyConfigObj.model;
  const model: GeminiModelId =
    typeof rawModel === 'string' && GEMINI_MODEL_OPTIONS.some((m) => m.id === rawModel)
      ? (rawModel as GeminiModelId)
      : DEFAULT_GEMINI_MODEL;
  const rawReasoning =
    typeof rec.reasoningLevel === 'string'
      ? rec.reasoningLevel
      : legacyConfigObj.reasoningLevel;
  const reasoningLevel: ReasoningLevel =
    typeof rawReasoning === 'string' && REASONING_LEVEL_OPTIONS.some((r) => r.id === rawReasoning)
      ? (rawReasoning as ReasoningLevel)
      : DEFAULT_REASONING_LEVEL;

  return {
    id,
    schemaVersion: PROMPT_EXPORT_HISTORY_SCHEMA_VERSION,
    createdAt,
    scriptSessionKey,
    scriptTitleSnapshot,
    ...(rec.pinned === true ? {pinned: true} : {}),
    ...(presetId ? {presetId} : {}),
    ...(presetName ? {presetName} : {}),
    ...(rec.presetWasModified === true ? {presetWasModified: true} : {}),
    model,
    reasoningLevel,
    config: sanitizeAiRewriteConfig(rec.config),
    inputText: typeof rec.inputText === 'string' ? rec.inputText : '',
    outputText: typeof rec.outputText === 'string' ? rec.outputText : '',
    thoughtSummary: typeof rec.thoughtSummary === 'string' ? rec.thoughtSummary : '',
    durationMs,
    ...(costText ? {costText} : {}),
    ...(estimatedCostUsd !== undefined ? {estimatedCostUsd} : {}),
    ...(sanitizedUsage ? {usage: sanitizedUsage} : {}),
  };
}

export function sortPromptExportHistory(
  records: readonly PromptExportHistoryRecord[]
): PromptExportHistoryRecord[] {
  return [...records].sort((a, b) => {
    if (b.createdAt !== a.createdAt) {
      return b.createdAt - a.createdAt;
    }
    return b.id.localeCompare(a.id);
  });
}

/**
 * Selects oldest unpinned run IDs to prune when total unpinned runs exceed `maxAuto`.
 * Pinned runs are never pruned automatically.
 */
export function selectPromptExportHistoryToPrune(
  records: readonly PromptExportHistoryRecord[],
  maxAuto: number = MAX_AUTO_PROMPT_EXPORT_HISTORY
): string[] {
  const limit = Math.max(0, Math.floor(maxAuto));
  const sortedUnpinned = sortPromptExportHistory(records.filter((r) => r.pinned !== true));
  if (sortedUnpinned.length <= limit) return [];
  return sortedUnpinned.slice(limit).map((r) => r.id);
}

export function describePromptExportRunPreset(record: PromptExportHistoryRecord): string {
  if (record.presetName) {
    return record.presetName;
  }
  return getAiExportStylePreset(record.config.templateId).label;
}

export function filterPromptExportHistory(
  records: readonly PromptExportHistoryRecord[],
  options: {
    tab: PromptExportHistoryFilterTab;
    currentScriptSessionKey: string;
    searchQuery?: string;
  }
): PromptExportHistoryRecord[] {
  const needle = (options.searchQuery ?? '').trim().toLowerCase();
  return sortPromptExportHistory(records).filter((record) => {
    if (
      options.tab === 'current_script' &&
      record.scriptSessionKey !== options.currentScriptSessionKey
    ) {
      return false;
    }
    if (options.tab === 'pinned' && record.pinned !== true) {
      return false;
    }
    if (!needle) return true;

    const modelLabel = getGeminiModelOption(record.model ?? DEFAULT_GEMINI_MODEL)
      .shortLabel.toLowerCase();
    const presetLabel = describePromptExportRunPreset(record).toLowerCase();
    return (
      record.scriptTitleSnapshot.toLowerCase().includes(needle) ||
      presetLabel.includes(needle) ||
      modelLabel.includes(needle) ||
      record.outputText.toLowerCase().includes(needle) ||
      record.config.rewriteInstructions.toLowerCase().includes(needle)
    );
  });
}

function measureUtf8Bytes(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  return text.length;
}

export function estimatePromptExportHistoryRecordBytes(
  record: PromptExportHistoryRecord
): number {
  return measureUtf8Bytes(JSON.stringify(record));
}

export function computePromptExportHistoryStorageStats(
  records: readonly PromptExportHistoryRecord[]
): PromptExportHistoryStorageStats {
  let pinnedCount = 0;
  let totalBytes = 0;
  let thoughtBytes = 0;
  let inputBytes = 0;
  for (const record of records) {
    if (record.pinned === true) pinnedCount += 1;
    totalBytes += estimatePromptExportHistoryRecordBytes(record);
    thoughtBytes += measureUtf8Bytes(record.thoughtSummary);
    inputBytes += measureUtf8Bytes(record.inputText);
  }
  return {
    runCount: records.length,
    pinnedCount,
    unpinnedCount: Math.max(0, records.length - pinnedCount),
    totalBytes,
    thoughtBytes,
    inputBytes,
  };
}

export function resolvePromptExportHistoryPresetMatch(
  prefs: Pick<PromptExportPrefs, 'savedAiPresets'>,
  record: PromptExportHistoryRecord
): PromptExportHistoryPresetMatch {
  const matchedById = record.presetId
    ? prefs.savedAiPresets.find((p) => p.id === record.presetId) ?? null
    : null;
  const candidateName = record.presetName?.trim() ?? '';
  const matchedByName =
    candidateName.length > 0
      ? prefs.savedAiPresets.find(
          (p) => p.name.trim().toLowerCase() === candidateName.toLowerCase()
        ) ?? null
      : null;
  const exactConfigMatch =
    prefs.savedAiPresets.find((p) => aiConfigsEqual(p.config, record.config)) ?? null;
  const recommendedReplaceTarget = matchedById ?? matchedByName ?? null;
  const modelLabel = getGeminiModelOption(record.model ?? DEFAULT_GEMINI_MODEL).shortLabel;
  const templateLabel = getAiExportStylePreset(record.config.templateId).label;
  const fallbackName = `${templateLabel} (${modelLabel})`;
  const baseName = record.presetId
    ? candidateName || fallbackName
    : record.presetName && record.presetName !== templateLabel
      ? record.presetName
      : fallbackName;

  return {
    matchedById,
    matchedByName,
    exactConfigMatch,
    recommendedReplaceTarget,
    suggestedName: baseName.slice(0, 48),
  };
}

export function selectPromptExportRunsForBackup(
  records: readonly PromptExportHistoryRecord[],
  scope: PromptExportHistoryBackupScope,
  currentScriptSessionKey: string,
  selectedIds?: ReadonlySet<string>
): PromptExportHistoryRecord[] {
  const sorted = sortPromptExportHistory(records);
  if (scope === 'current_script') {
    return sorted.filter((r) => r.scriptSessionKey === currentScriptSessionKey);
  }
  if (scope === 'pinned') {
    return sorted.filter((r) => r.pinned === true);
  }
  if (scope === 'selected') {
    if (!selectedIds || selectedIds.size === 0) return [];
    return sorted.filter((r) => selectedIds.has(r.id));
  }
  return sorted;
}

export function buildPromptExportRunTxtExport(
  record: PromptExportHistoryRecord
): BuiltFileExport {
  const slug = slugifyFilename(record.scriptTitleSnapshot, 'prompt');
  const stamp = formatExportTimestamp(new Date(record.createdAt));
  return {
    filename: `${slug}-ai-rewrite-${stamp}.txt`,
    mimeType: 'text/plain;charset=utf-8',
    content: record.outputText,
  };
}

export function buildPromptExportRunMarkdownExport(
  record: PromptExportHistoryRecord
): BuiltFileExport {
  const slug = slugifyFilename(record.scriptTitleSnapshot, 'prompt');
  const stamp = formatExportTimestamp(new Date(record.createdAt));
  const modelLabel = getGeminiModelOption(record.model ?? DEFAULT_GEMINI_MODEL).shortLabel;
  const reasoningLevel = record.reasoningLevel ?? DEFAULT_REASONING_LEVEL;
  const reasoningLabel =
    REASONING_LEVEL_OPTIONS.find((r) => r.id === reasoningLevel)?.label ?? reasoningLevel;
  const presetLabel = describePromptExportRunPreset(record);
  const sourceLabel = record.config.sourceMode === 'rule_based' ? 'From Rules' : 'Full Script';
  const durationLabel = `${(record.durationMs / 1000).toFixed(1)}s`;

  const lines: string[] = [
    `# AI Rewrite Evaluation — ${record.scriptTitleSnapshot}`,
    '',
    `- **Captured:** ${new Date(record.createdAt).toISOString()}`,
    `- **Preset / Template:** ${presetLabel}${record.presetWasModified ? ' (Edited)' : ''}`,
    `- **Model & Thinking:** ${modelLabel} · ${reasoningLabel}`,
    `- **Input Source:** ${sourceLabel}`,
    `- **Duration:** ${durationLabel}${record.costText ? ` · **Est. Cost:** ${record.costText}` : ''}`,
    '',
    '## Generated Output',
    '',
    record.outputText,
    '',
    '## Rewrite Instructions',
    '',
    record.config.rewriteInstructions,
    '',
  ];

  if (record.thoughtSummary.trim().length > 0) {
    lines.push('## Thinking / Reasoning Process', '', record.thoughtSummary.trim(), '');
  }

  if (record.config.systemContext.trim().length > 0) {
    lines.push('## System Instruction', '', record.config.systemContext.trim(), '');
  }

  if (record.inputText.trim().length > 0) {
    lines.push('## Input Source Snapshot', '', '```text', record.inputText.trim(), '```', '');
  }

  return {
    filename: `${slug}-ai-rewrite-${stamp}.md`,
    mimeType: 'text/markdown;charset=utf-8',
    content: lines.join('\n'),
  };
}

export function buildPromptExportRunJsonExport(
  record: PromptExportHistoryRecord
): BuiltFileExport {
  const slug = slugifyFilename(record.scriptTitleSnapshot, 'prompt');
  const stamp = formatExportTimestamp(new Date(record.createdAt));
  const payload = {
    format: PROMPT_EXPORT_HISTORY_RUN_EXPORT_FORMAT,
    exportVersion: PROMPT_EXPORT_HISTORY_RUN_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    run: sanitizePromptExportHistoryRecord(record),
  };
  return {
    filename: `${slug}-ai-rewrite-${stamp}.json`,
    mimeType: 'application/json;charset=utf-8',
    content: JSON.stringify(payload, null, 2),
  };
}

export function buildPromptExportHistoryBackupExport(
  records: readonly PromptExportHistoryRecord[],
  options: {
    includeThoughtSummary?: boolean;
    includeInputText?: boolean;
    now?: () => number;
  } = {}
): BuiltPromptExportHistoryBackupExport {
  const includeThoughtSummary = options.includeThoughtSummary ?? true;
  const includeInputText = options.includeInputText ?? true;
  const timestamp = (options.now ?? Date.now)();
  const exportedAtDate = new Date(timestamp);

  const normalizedRuns = sortPromptExportHistory(records).map((run) => {
    const clean = sanitizePromptExportHistoryRecord(run);
    return {
      ...clean,
      ...(includeThoughtSummary ? {} : {thoughtSummary: ''}),
      ...(includeInputText ? {} : {inputText: ''}),
    };
  });

  const payload: PromptExportHistoryBackupPayload = {
    format: PROMPT_EXPORT_HISTORY_BACKUP_FORMAT,
    backupVersion: PROMPT_EXPORT_HISTORY_BACKUP_VERSION,
    exportedAt: exportedAtDate.toISOString(),
    includesThoughtSummary: includeThoughtSummary,
    includesInputText: includeInputText,
    runCount: normalizedRuns.length,
    runs: normalizedRuns,
  };
  const content = JSON.stringify(payload, null, 2);
  const byteSize = measureUtf8Bytes(content);
  return {
    filename: `auteur-ai-rewrite-history-backup-${formatExportTimestamp(exportedAtDate)}.json`,
    mimeType: 'application/json;charset=utf-8',
    content,
    byteSize,
    runCount: normalizedRuns.length,
    includesThoughtSummary: includeThoughtSummary,
    includesInputText: includeInputText,
    payload,
  };
}

export {formatBackupByteSize};
