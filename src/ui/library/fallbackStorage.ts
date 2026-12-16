import {
  compactSessionForStorage,
  hydrateSessionFromStorage,
  isValidStoredAiSession,
  sanitizeAiSessionRecord,
  sortAiSessions,
  type AiSessionRecord,
} from '../ai/sessionStore.ts';
import {
  isValidStoredEvalHistory,
  sanitizeEvalHistoryRecord,
  sortEvalHistory,
  type EvalHistoryRecord,
} from '../evalHistory.ts';
import {
  isValidStoredPromptExportHistory,
  sanitizePromptExportHistoryRecord,
  sortPromptExportHistory,
  type PromptExportHistoryRecord,
} from '../promptExportHistory.ts';
import {sortScriptSnapshots, type ScriptSnapshot} from '../scriptSnapshots.ts';
import type {ScriptRecord} from './dbTypes.ts';
import {
  isValidStoredRecord,
  isValidStoredSnapshot,
  sanitizeScriptRecord,
  sanitizeSnapshot,
  sortScriptRecords,
} from './recordSanitizers.ts';

export function getSnapshotsFallbackKey(storageKey: string | null): string | null {
  return storageKey ? `${storageKey}-snapshots` : null;
}

export function getAiSessionsFallbackKey(storageKey: string | null): string | null {
  return storageKey ? `${storageKey}-ai-sessions` : null;
}

export function getPromptExportHistoryFallbackKey(storageKey: string | null): string | null {
  return storageKey ? `${storageKey}-prompt-export-history` : null;
}

export function getEvalHistoryFallbackKey(storageKey: string | null): string | null {
  return storageKey ? `${storageKey}-eval-history` : null;
}

export function readFallbackMap(storageKey: string | null): Map<string, ScriptRecord> {
  const map = new Map<string, ScriptRecord>();
  if (!storageKey) return map;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return map;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const item of parsed) {
      if (isValidStoredRecord(item)) {
        const clean = sanitizeScriptRecord(item);
        map.set(clean.id, clean);
      }
    }
  } catch {
    // Ignore storage read/parse failures
  }
  return map;
}

export function persistFallbackMap(storageKey: string | null, map: Map<string, ScriptRecord>): void {
  if (!storageKey) return;
  try {
    const payload = JSON.stringify(sortScriptRecords(Array.from(map.values())));
    window.localStorage.setItem(storageKey, payload);
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

export function readFallbackSnapshotsMap(storageKey: string | null): Map<string, ScriptSnapshot> {
  const map = new Map<string, ScriptSnapshot>();
  const key = getSnapshotsFallbackKey(storageKey);
  if (!key) return map;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return map;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const item of parsed) {
      if (isValidStoredSnapshot(item)) {
        const clean = sanitizeSnapshot(item);
        map.set(clean.id, clean);
      }
    }
  } catch {
    // Ignore storage read/parse failures
  }
  return map;
}

export function persistFallbackSnapshotsMap(
  storageKey: string | null,
  map: Map<string, ScriptSnapshot>
): void {
  const key = getSnapshotsFallbackKey(storageKey);
  if (!key) return;
  try {
    const payload = JSON.stringify(sortScriptSnapshots(Array.from(map.values())));
    window.localStorage.setItem(key, payload);
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

export function clearFallbackStorage(storageKey: string | null): void {
  if (!storageKey) return;
  try {
    window.localStorage.removeItem(storageKey);
    const snapKey = getSnapshotsFallbackKey(storageKey);
    if (snapKey) {
      window.localStorage.removeItem(snapKey);
    }
  } catch {
    // Ignore storage removal failures
  }
}

export function readFallbackAiSessionsMap(storageKey: string | null): Map<string, AiSessionRecord> {
  const map = new Map<string, AiSessionRecord>();
  const key = getAiSessionsFallbackKey(storageKey);
  if (!key) return map;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return map;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const item of parsed) {
      if (isValidStoredAiSession(item)) {
        const clean = hydrateSessionFromStorage(sanitizeAiSessionRecord(item));
        map.set(clean.id, clean);
      }
    }
  } catch {
    // Ignore storage read/parse failures
  }
  return map;
}

export function persistFallbackAiSessionsMap(
  storageKey: string | null,
  map: Map<string, AiSessionRecord>
): void {
  const key = getAiSessionsFallbackKey(storageKey);
  if (!key) return;
  try {
    const compacted = sortAiSessions(Array.from(map.values())).map((session) =>
      compactSessionForStorage(sanitizeAiSessionRecord(session))
    );
    window.localStorage.setItem(key, JSON.stringify(compacted));
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

export function clearFallbackAiSessionsStorage(storageKey: string | null): void {
  const key = getAiSessionsFallbackKey(storageKey);
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal failures
  }
}

export function readFallbackPromptExportHistoryMap(
  storageKey: string | null
): Map<string, PromptExportHistoryRecord> {
  const map = new Map<string, PromptExportHistoryRecord>();
  const key = getPromptExportHistoryFallbackKey(storageKey);
  if (!key) return map;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return map;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const item of parsed) {
      if (isValidStoredPromptExportHistory(item)) {
        const clean = sanitizePromptExportHistoryRecord(item);
        map.set(clean.id, clean);
      }
    }
  } catch {
    // Ignore storage read/parse failures
  }
  return map;
}

export function persistFallbackPromptExportHistoryMap(
  storageKey: string | null,
  map: Map<string, PromptExportHistoryRecord>
): void {
  const key = getPromptExportHistoryFallbackKey(storageKey);
  if (!key) return;
  try {
    const cleanList = sortPromptExportHistory(Array.from(map.values())).map((item) =>
      sanitizePromptExportHistoryRecord(item)
    );
    window.localStorage.setItem(key, JSON.stringify(cleanList));
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

export function clearFallbackPromptExportHistoryStorage(storageKey: string | null): void {
  const key = getPromptExportHistoryFallbackKey(storageKey);
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal failures
  }
}

export function readFallbackEvalHistoryMap(
  storageKey: string | null
): Map<string, EvalHistoryRecord> {
  const map = new Map<string, EvalHistoryRecord>();
  const key = getEvalHistoryFallbackKey(storageKey);
  if (!key) return map;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return map;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    for (const item of parsed) {
      if (isValidStoredEvalHistory(item)) {
        const clean = sanitizeEvalHistoryRecord(item);
        map.set(clean.id, clean);
      }
    }
  } catch {
    // Ignore storage read/parse failures
  }
  return map;
}

export function persistFallbackEvalHistoryMap(
  storageKey: string | null,
  map: Map<string, EvalHistoryRecord>
): void {
  const key = getEvalHistoryFallbackKey(storageKey);
  if (!key) return;
  try {
    const cleanList = sortEvalHistory(Array.from(map.values())).map((item) =>
      sanitizeEvalHistoryRecord(item)
    );
    window.localStorage.setItem(key, JSON.stringify(cleanList));
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

export function clearFallbackEvalHistoryStorage(storageKey: string | null): void {
  const key = getEvalHistoryFallbackKey(storageKey);
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal failures
  }
}
