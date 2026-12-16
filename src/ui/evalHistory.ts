import type {
  EvalCustomQuestion,
  EvalPresetId,
  EvalRunReport,
} from '../core/index.ts';
import type {EvalResolution, EvalTrace} from '../services/geminiEval.ts';
import {
  formatExportTimestamp,
  slugifyFilename,
  type BuiltFileExport,
} from './scriptLibraryCodec.ts';

export const EVAL_HISTORY_SCHEMA_VERSION = 1 as const;
export const MAX_AUTO_EVAL_HISTORY = 60;
export const EVAL_HISTORY_RUN_EXPORT_FORMAT = 'auteur-eval-run' as const;
export const EVAL_HISTORY_RUN_EXPORT_VERSION = 1 as const;
export const EVAL_HISTORY_BACKUP_FORMAT = 'auteur-eval-history-backup' as const;
export const EVAL_HISTORY_BACKUP_VERSION = 1 as const;

export type EvalHistoryFilterTab = 'current_script' | 'all' | 'pinned';

export interface EvalHistoryVideoMeta {
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  durationSec?: number;
  geminiFileUri?: string;
  geminiFileName?: string;
  geminiFileExpiresAtMs?: number;
  apiKeyFingerprint?: string;
}

export interface EvalHistoryRecord {
  id: string;
  schemaVersion: number;
  createdAt: number;
  scriptSessionKey: string;
  scriptTitleSnapshot: string;
  scriptHash: string;
  takeLabel: string;
  pinned?: boolean;
  presetId: EvalPresetId;
  resolution: EvalResolution;
  muteAudio: boolean;
  mutedQuestionKeys: string[];
  customQuestions: EvalCustomQuestion[];
  videoMeta: EvalHistoryVideoMeta;
  report: EvalRunReport;
  trace?: EvalTrace;
  usage?: Record<string, unknown>;
  estimatedCostUsd: number;
  costText: string;
  durationMs: number;
}

export interface EvalHistoryBackupPayload {
  format: typeof EVAL_HISTORY_BACKUP_FORMAT;
  backupVersion: typeof EVAL_HISTORY_BACKUP_VERSION;
  exportedAt: string;
  runCount: number;
  runs: EvalHistoryRecord[];
}

export interface BuiltEvalHistoryBackupExport extends BuiltFileExport {
  runCount: number;
  payload: EvalHistoryBackupPayload;
}

export function createEvalHistoryId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `evh-${Date.now()}-${rand}`;
}

export function computeSimpleScriptHash(rawText: string): string {
  let hash = 2166136261;
  for (let i = 0; i < rawText.length; i += 1) {
    hash ^= rawText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function isValidStoredEvalHistory(value: unknown): value is EvalHistoryRecord {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.createdAt === 'number' &&
    Number.isFinite(obj.createdAt) &&
    typeof obj.scriptSessionKey === 'string' &&
    Boolean(obj.report && typeof obj.report === 'object') &&
    Boolean(obj.videoMeta && typeof obj.videoMeta === 'object')
  );
}

export function sanitizeEvalHistoryRecord(record: EvalHistoryRecord): EvalHistoryRecord {
  const resolution: EvalResolution =
    record.resolution === 'low' || record.resolution === 'high' ? record.resolution : 'medium';
  const clean: EvalHistoryRecord = {
    id: record.id.trim(),
    schemaVersion: EVAL_HISTORY_SCHEMA_VERSION,
    createdAt: Number.isFinite(record.createdAt) ? record.createdAt : Date.now(),
    scriptSessionKey: record.scriptSessionKey.trim(),
    scriptTitleSnapshot: (record.scriptTitleSnapshot || 'Untitled Scene').trim(),
    scriptHash: typeof record.scriptHash === 'string' ? record.scriptHash : '',
    takeLabel: typeof record.takeLabel === 'string' ? record.takeLabel.trim() : '',
    ...(record.pinned === true ? {pinned: true} : {}),
    presetId: record.presetId === 'cinema_v1' ? 'cinema_v1' : 'cinema_v1',
    resolution,
    muteAudio: Boolean(record.muteAudio),
    mutedQuestionKeys: Array.isArray(record.mutedQuestionKeys)
      ? record.mutedQuestionKeys.filter((k): k is string => typeof k === 'string')
      : [],
    customQuestions: Array.isArray(record.customQuestions)
      ? record.customQuestions.map((cq) => ({...cq}))
      : [],
    videoMeta: {
      fileName: record.videoMeta?.fileName || 'video.mp4',
      sizeBytes:
        typeof record.videoMeta?.sizeBytes === 'number' && Number.isFinite(record.videoMeta.sizeBytes)
          ? Math.max(0, record.videoMeta.sizeBytes)
          : 0,
      mimeType: record.videoMeta?.mimeType || 'video/mp4',
      ...(typeof record.videoMeta?.durationSec === 'number' &&
      Number.isFinite(record.videoMeta.durationSec)
        ? {durationSec: record.videoMeta.durationSec}
        : {}),
      ...(record.videoMeta?.geminiFileUri ? {geminiFileUri: record.videoMeta.geminiFileUri} : {}),
      ...(record.videoMeta?.geminiFileName ? {geminiFileName: record.videoMeta.geminiFileName} : {}),
      ...(typeof record.videoMeta?.geminiFileExpiresAtMs === 'number'
        ? {geminiFileExpiresAtMs: record.videoMeta.geminiFileExpiresAtMs}
        : {}),
      ...(record.videoMeta?.apiKeyFingerprint
        ? {apiKeyFingerprint: record.videoMeta.apiKeyFingerprint}
        : {}),
    },
    report: record.report,
    ...(record.trace ? {trace: record.trace} : {}),
    ...(record.usage ? {usage: record.usage} : {}),
    estimatedCostUsd:
      typeof record.estimatedCostUsd === 'number' && Number.isFinite(record.estimatedCostUsd)
        ? Math.max(0, record.estimatedCostUsd)
        : 0,
    costText: typeof record.costText === 'string' ? record.costText : '~$0.00',
    durationMs:
      typeof record.durationMs === 'number' && Number.isFinite(record.durationMs)
        ? Math.max(0, record.durationMs)
        : 0,
  };
  return clean;
}

export function sortEvalHistory(records: readonly EvalHistoryRecord[]): EvalHistoryRecord[] {
  return [...records].sort((a, b) => {
    const aPin = a.pinned ? 1 : 0;
    const bPin = b.pinned ? 1 : 0;
    if (aPin !== bPin) return bPin - aPin;
    if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
    return a.id.localeCompare(b.id);
  });
}

export function selectEvalHistoryToPrune(
  records: readonly EvalHistoryRecord[],
  maxAuto: number = MAX_AUTO_EVAL_HISTORY
): string[] {
  const safeMax = Math.max(0, Math.floor(maxAuto));
  const unpinned = [...records]
    .filter((r) => r.pinned !== true)
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  if (unpinned.length <= safeMax) return [];
  return unpinned.slice(safeMax).map((r) => r.id);
}

export function buildEvalRunJsonExport(record: EvalHistoryRecord): BuiltFileExport {
  const slug = slugifyFilename(record.scriptTitleSnapshot, 'scene');
  const stamp = formatExportTimestamp(new Date(record.createdAt));
  const payload = {
    format: EVAL_HISTORY_RUN_EXPORT_FORMAT,
    exportVersion: EVAL_HISTORY_RUN_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    run: sanitizeEvalHistoryRecord(record),
  };
  return {
    filename: `${slug}-eval-${stamp}.json`,
    mimeType: 'application/json;charset=utf-8',
    content: JSON.stringify(payload, null, 2),
  };
}

export function buildEvalHistoryBackupExport(
  records: readonly EvalHistoryRecord[],
  options: {now?: () => number} = {}
): BuiltEvalHistoryBackupExport {
  const ts = (options.now ?? Date.now)();
  const exportedAtDate = new Date(ts);
  const runs = sortEvalHistory(records).map(sanitizeEvalHistoryRecord);
  const payload: EvalHistoryBackupPayload = {
    format: EVAL_HISTORY_BACKUP_FORMAT,
    backupVersion: EVAL_HISTORY_BACKUP_VERSION,
    exportedAt: exportedAtDate.toISOString(),
    runCount: runs.length,
    runs,
  };
  return {
    filename: `auteur-eval-history-backup-${formatExportTimestamp(exportedAtDate)}.json`,
    mimeType: 'application/json;charset=utf-8',
    content: JSON.stringify(payload, null, 2),
    runCount: runs.length,
    payload,
  };
}

export function parseEvalHistoryImport(
  rawJson: string
): {ok: true; runs: EvalHistoryRecord[]} | {ok: false; error: string} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {ok: false, error: 'Invalid JSON file.'};
  }
  if (!parsed || typeof parsed !== 'object') {
    return {ok: false, error: 'Unrecognized Eval JSON structure.'};
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format === EVAL_HISTORY_RUN_EXPORT_FORMAT && isValidStoredEvalHistory(obj.run)) {
    return {ok: true, runs: [sanitizeEvalHistoryRecord(obj.run)]};
  }
  if (obj.format === EVAL_HISTORY_BACKUP_FORMAT && Array.isArray(obj.runs)) {
    const valid = obj.runs.filter(isValidStoredEvalHistory).map(sanitizeEvalHistoryRecord);
    if (valid.length === 0) {
      return {ok: false, error: 'Backup contains no valid Eval runs.'};
    }
    return {ok: true, runs: valid};
  }
  return {ok: false, error: 'File is not an Auteur Eval run or backup export.'};
}
