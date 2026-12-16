import {exportPlainText} from '../core/index.ts';
import {BUNDLED_EXAMPLES} from '../data/examples/index.ts';
import {
  compactSessionForStorage,
  hydrateSessionFromStorage,
  sanitizeAiSessionRecord,
  selectAiSessionsToPrune,
  sortAiSessions,
  type AiSessionRecord,
} from './ai/sessionStore.ts';
import {
  sanitizeEvalHistoryRecord,
  selectEvalHistoryToPrune,
  sortEvalHistory,
  type EvalHistoryRecord,
} from './evalHistory.ts';
import {
  sanitizePromptExportHistoryRecord,
  selectPromptExportHistoryToPrune,
  sortPromptExportHistory,
  type PromptExportHistoryRecord,
} from './promptExportHistory.ts';
import {
  getQuickSnapshotSkipReason,
  MAX_AUTO_SNAPSHOTS_PER_SCRIPT,
  selectSnapshotsToPrune,
  shouldSkipAutoSnapshot,
  sortScriptSnapshots,
  type ScriptSnapshot,
} from './scriptSnapshots.ts';
import {
  LIBRARY_FALLBACK_STORAGE_KEY,
  readActiveScriptId,
  readLibraryMigratedFlag,
  readSavedScript,
  readSavedTitle,
  writeActiveScriptId,
  writeLibraryMigratedFlag,
  writeSavedScript,
  writeSavedTitle,
} from './scriptStorage.ts';
import {
  AI_SESSIONS_SCRIPT_KEY_INDEX,
  AI_SESSIONS_STORE_NAME,
  AI_SESSIONS_UPDATED_AT_INDEX,
  EVAL_HISTORY_CREATED_AT_INDEX,
  EVAL_HISTORY_SCRIPT_KEY_INDEX,
  EVAL_HISTORY_STORE_NAME,
  PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX,
  PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX,
  PROMPT_EXPORT_HISTORY_STORE_NAME,
  REFERENCE_ASSETS_HASH_INDEX,
  REFERENCE_ASSETS_STORE_NAME,
  REFERENCE_ASSETS_UPDATED_AT_INDEX,
  SCRIPT_LIBRARY_DB_NAME,
  SCRIPT_LIBRARY_DB_VERSION,
  SCRIPT_LIBRARY_STORE_NAME,
  SCRIPT_LIBRARY_UPDATED_AT_INDEX,
  SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX,
  SCRIPT_SNAPSHOTS_STORE_NAME,
  type CreateScriptLibraryStoreOptions,
  type FallbackReconcileResult,
  type LegacyLocalStorageAdapter,
  type LegacyMigrationOptions,
  type LegacyMigrationResult,
  type LegacyMigrationStatus,
  type ReferenceAssetRecord,
  type SaveReferenceAssetInput,
  type SaveReferenceAssetResult,
  type SaveSnapshotInput,
  type ScriptLibraryStore,
  type ScriptRecord,
} from './library/dbTypes.ts';
import {
  clearFallbackAiSessionsStorage,
  clearFallbackEvalHistoryStorage,
  clearFallbackPromptExportHistoryStorage,
  clearFallbackStorage,
  persistFallbackAiSessionsMap,
  persistFallbackEvalHistoryMap,
  persistFallbackMap,
  persistFallbackPromptExportHistoryMap,
  persistFallbackSnapshotsMap,
  readFallbackAiSessionsMap,
  readFallbackEvalHistoryMap,
  readFallbackMap,
  readFallbackPromptExportHistoryMap,
  readFallbackSnapshotsMap,
} from './library/fallbackStorage.ts';
import {
  getDefaultIndexedDB,
  idbBulkDelete,
  idbBulkDeleteAiSessions,
  idbBulkDeleteReferenceAssets,
  idbBulkPut,
  idbBulkPutAiSessions,
  idbBulkPutEvalHistory,
  idbBulkPutPromptExportHistory,
  idbBulkPutSnapshots,
  idbClearAll,
  idbClearSnapshotsForScript,
  idbClearUnpinnedEvalHistory,
  idbClearUnpinnedPromptExportHistory,
  idbDelete,
  idbDeleteAiSession,
  idbDeleteEvalHistoryRun,
  idbDeletePromptExportHistoryRun,
  idbDeleteReferenceAsset,
  idbDeleteSnapshot,
  idbGet,
  idbGetAiSession,
  idbGetReferenceAsset,
  idbGetReferenceAssetByHash,
  idbList,
  idbListAiSessions,
  idbListAllSnapshots,
  idbListEvalHistory,
  idbListPromptExportHistory,
  idbListReferenceAssets,
  idbListSnapshots,
  idbPutAiSessionAndPrune,
  idbPutEvalHistoryAndPrune,
  idbPutPromptExportHistoryAndPrune,
  idbPutSnapshotAndPrune,
  idbSaveReferenceAssetDedup,
  idbUpdateAiSessionMeta,
  idbUpdateEvalHistoryMeta,
  idbUpdatePromptExportHistoryMeta,
  idbUpdateReferenceAssetMeta,
  idbUpdateSnapshot,
  openIndexedDb,
} from './library/idbTransactions.ts';
import {
  createScriptId,
  normalizeAssetHash,
  normalizeScriptTags,
  sanitizeReferenceAssetRecord,
  sanitizeScriptRecord,
  sanitizeSnapshot,
  sortReferenceAssets,
  sortScriptRecords,
} from './library/recordSanitizers.ts';

export {
  AI_SESSIONS_SCRIPT_KEY_INDEX,
  AI_SESSIONS_STORE_NAME,
  AI_SESSIONS_UPDATED_AT_INDEX,
  EVAL_HISTORY_CREATED_AT_INDEX,
  EVAL_HISTORY_SCRIPT_KEY_INDEX,
  EVAL_HISTORY_STORE_NAME,
  PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX,
  PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX,
  PROMPT_EXPORT_HISTORY_STORE_NAME,
  REFERENCE_ASSETS_HASH_INDEX,
  REFERENCE_ASSETS_STORE_NAME,
  REFERENCE_ASSETS_UPDATED_AT_INDEX,
  SCRIPT_LIBRARY_DB_NAME,
  SCRIPT_LIBRARY_DB_VERSION,
  SCRIPT_LIBRARY_STORE_NAME,
  SCRIPT_LIBRARY_UPDATED_AT_INDEX,
  SCRIPT_SNAPSHOTS_STORE_NAME,
  SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX,
  createScriptId,
  normalizeAssetHash,
  normalizeScriptTags,
  sanitizeReferenceAssetRecord,
  sanitizeScriptRecord,
  sortReferenceAssets,
  sortScriptRecords,
};

export type {
  FallbackReconcileResult,
  ReferenceAssetRecord,
  SaveReferenceAssetInput,
  SaveReferenceAssetResult,
  SaveSnapshotInput,
  ScriptRecord,
  LegacyLocalStorageAdapter,
  LegacyMigrationOptions,
  LegacyMigrationStatus,
  LegacyMigrationResult,
  ScriptLibraryStore,
  CreateScriptLibraryStoreOptions,
};

function isPermanentIndexedDbOpenError(error: unknown): boolean {
  if (!error) return false;
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    return error.name === 'SecurityError' || error.name === 'NotSupportedError';
  }
  if (error instanceof Error) {
    return /SecurityError|NotSupportedError/i.test(`${error.name} ${error.message}`);
  }
  return false;
}

const DEFAULT_LEGACY_ADAPTER: LegacyLocalStorageAdapter = {
  readSavedScript,
  writeSavedScript,
  readSavedTitle,
  writeSavedTitle,
  readActiveScriptId,
  writeActiveScriptId,
  readMigratedFlag: readLibraryMigratedFlag,
  writeMigratedFlag: writeLibraryMigratedFlag,
};

/**
 * Creates a lightweight, zero-dependency IndexedDB script library store with
 * automatic graceful fallback when IndexedDB is unavailable or restricted.
 */
export function createScriptLibraryStore(
  options: CreateScriptLibraryStoreOptions = {}
): ScriptLibraryStore {
  const dbName = options.dbName ?? SCRIPT_LIBRARY_DB_NAME;
  const idbFactory = options.indexedDB !== undefined ? options.indexedDB : getDefaultIndexedDB();
  const fallbackStorageKey =
    options.fallbackStorageKey !== undefined
      ? options.fallbackStorageKey
      : LIBRARY_FALLBACK_STORAGE_KEY;

  let activeBackend: 'indexeddb' | 'fallback' = idbFactory ? 'indexeddb' : 'fallback';
  let isIndexedDbPermanentlyUnavailable = !idbFactory;
  let dbPromise: Promise<IDBDatabase> | null = null;
  let fallbackMap: Map<string, ScriptRecord> | null = null;
  let fallbackSnapshotsMap: Map<string, ScriptSnapshot> | null = null;
  let fallbackAiSessionsMap: Map<string, AiSessionRecord> | null = null;
  let fallbackPromptHistoryMap: Map<string, PromptExportHistoryRecord> | null = null;
  let fallbackEvalHistoryMap: Map<string, EvalHistoryRecord> | null = null;
  // Binary reference assets stay in memory only during fallback so localStorage quota is never exceeded
  let fallbackAssetsMap: Map<string, ReferenceAssetRecord> | null = null;
  let hasPendingFallbackData = false;
  let hasWarnedFallback = false;
  let reconcilePromise: Promise<FallbackReconcileResult> | null = null;
  const snapshotListeners = new Set<() => void>();

  const notifySnapshotsChanged = () => {
    for (const listener of snapshotListeners) {
      listener();
    }
  };

  const warnFallbackOnce = (reason: unknown): void => {
    if (hasWarnedFallback) return;
    hasWarnedFallback = true;
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        '[ScriptLibraryDb] IndexedDB operation failed; using localStorage fallback until IndexedDB recovers.',
        reason
      );
    }
  };

  const ensureFallbackMap = (): Map<string, ScriptRecord> => {
    if (!fallbackMap) {
      fallbackMap = readFallbackMap(fallbackStorageKey);
    }
    return fallbackMap;
  };

  const ensureFallbackSnapshotsMap = (): Map<string, ScriptSnapshot> => {
    if (!fallbackSnapshotsMap) {
      fallbackSnapshotsMap = readFallbackSnapshotsMap(fallbackStorageKey);
    }
    return fallbackSnapshotsMap;
  };

  const ensureFallbackAiSessionsMap = (): Map<string, AiSessionRecord> => {
    if (!fallbackAiSessionsMap) {
      fallbackAiSessionsMap = readFallbackAiSessionsMap(fallbackStorageKey);
    }
    return fallbackAiSessionsMap;
  };

  const ensureFallbackPromptHistoryMap = (): Map<string, PromptExportHistoryRecord> => {
    if (!fallbackPromptHistoryMap) {
      fallbackPromptHistoryMap = readFallbackPromptExportHistoryMap(fallbackStorageKey);
    }
    return fallbackPromptHistoryMap;
  };

  const ensureFallbackEvalHistoryMap = (): Map<string, EvalHistoryRecord> => {
    if (!fallbackEvalHistoryMap) {
      fallbackEvalHistoryMap = readFallbackEvalHistoryMap(fallbackStorageKey);
    }
    return fallbackEvalHistoryMap;
  };

  const ensureFallbackAssetsMap = (): Map<string, ReferenceAssetRecord> => {
    if (!fallbackAssetsMap) {
      fallbackAssetsMap = new Map<string, ReferenceAssetRecord>();
    }
    return fallbackAssetsMap;
  };

  const deleteFallbackSnapshotsForScripts = (scriptIds: ReadonlySet<string>): void => {
    const snapMap = ensureFallbackSnapshotsMap();
    let changed = false;
    for (const [snapId, snap] of snapMap.entries()) {
      if (scriptIds.has(snap.scriptId)) {
        snapMap.delete(snapId);
        changed = true;
      }
    }
    if (changed) {
      persistFallbackSnapshotsMap(fallbackStorageKey, snapMap);
    }
  };

  const mergeFallbackIntoDb = async (db: IDBDatabase): Promise<FallbackReconcileResult> => {
    const scriptsToInspect = new Map<string, ScriptRecord>();
    for (const [id, record] of readFallbackMap(fallbackStorageKey).entries()) {
      scriptsToInspect.set(id, record);
    }
    if (fallbackMap) {
      for (const [id, record] of fallbackMap.entries()) {
        const prev = scriptsToInspect.get(id);
        if (!prev || record.updatedAt >= prev.updatedAt) {
          scriptsToInspect.set(id, record);
        }
      }
    }

    const snapshotsToInspect = new Map<string, ScriptSnapshot>();
    for (const [id, snap] of readFallbackSnapshotsMap(fallbackStorageKey).entries()) {
      snapshotsToInspect.set(id, snap);
    }
    if (fallbackSnapshotsMap) {
      for (const [id, snap] of fallbackSnapshotsMap.entries()) {
        snapshotsToInspect.set(id, snap);
      }
    }

    const aiSessionsToInspect = new Map<string, AiSessionRecord>();
    for (const [id, sess] of readFallbackAiSessionsMap(fallbackStorageKey).entries()) {
      aiSessionsToInspect.set(id, sess);
    }
    if (fallbackAiSessionsMap) {
      for (const [id, sess] of fallbackAiSessionsMap.entries()) {
        const prev = aiSessionsToInspect.get(id);
        if (!prev || sess.updatedAt >= prev.updatedAt) {
          aiSessionsToInspect.set(id, sess);
        }
      }
    }

    const promptHistoryToInspect = new Map<string, PromptExportHistoryRecord>();
    for (const [id, run] of readFallbackPromptExportHistoryMap(fallbackStorageKey).entries()) {
      promptHistoryToInspect.set(id, run);
    }
    if (fallbackPromptHistoryMap) {
      for (const [id, run] of fallbackPromptHistoryMap.entries()) {
        promptHistoryToInspect.set(id, run);
      }
    }

    const evalHistoryToInspect = new Map<string, EvalHistoryRecord>();
    for (const [id, run] of readFallbackEvalHistoryMap(fallbackStorageKey).entries()) {
      evalHistoryToInspect.set(id, run);
    }
    if (fallbackEvalHistoryMap) {
      for (const [id, run] of fallbackEvalHistoryMap.entries()) {
        evalHistoryToInspect.set(id, run);
      }
    }

    if (
      scriptsToInspect.size === 0 &&
      snapshotsToInspect.size === 0 &&
      aiSessionsToInspect.size === 0 &&
      promptHistoryToInspect.size === 0 &&
      evalHistoryToInspect.size === 0
    ) {
      hasPendingFallbackData = false;
      return {mergedScripts: 0, mergedSnapshots: 0, mergedAiSessions: 0};
    }

    let mergedScripts = 0;
    if (scriptsToInspect.size > 0) {
      const existingRecords = await idbList(db);
      const existingById = new Map(existingRecords.map((record) => [record.id, record]));
      const recordsToPut: ScriptRecord[] = [];
      for (const candidate of scriptsToInspect.values()) {
        const existing = existingById.get(candidate.id);
        if (!existing || candidate.updatedAt > existing.updatedAt) {
          recordsToPut.push(candidate);
        }
      }
      if (recordsToPut.length > 0) {
        await idbBulkPut(db, recordsToPut);
        mergedScripts = recordsToPut.length;
      }
    }

    let mergedSnapshots = 0;
    if (snapshotsToInspect.size > 0) {
      const scriptIds = new Set(Array.from(snapshotsToInspect.values()).map((s) => s.scriptId));
      const existingSnapshotIds = new Set<string>();
      for (const scriptId of scriptIds) {
        const existingSnaps = await idbListSnapshots(db, scriptId);
        for (const snap of existingSnaps) {
          existingSnapshotIds.add(snap.id);
        }
      }
      const snapshotsToPut = Array.from(snapshotsToInspect.values()).filter(
        (snap) => !existingSnapshotIds.has(snap.id)
      );
      if (snapshotsToPut.length > 0) {
        await idbBulkPutSnapshots(db, snapshotsToPut);
        mergedSnapshots = snapshotsToPut.length;
      }
    }

    let mergedAiSessions = 0;
    if (aiSessionsToInspect.size > 0) {
      const existingSessions = await idbListAiSessions(db);
      const existingById = new Map(existingSessions.map((sess) => [sess.id, sess]));
      const sessionsToPut: AiSessionRecord[] = [];
      for (const candidate of aiSessionsToInspect.values()) {
        const existing = existingById.get(candidate.id);
        if (!existing || candidate.updatedAt > existing.updatedAt) {
          sessionsToPut.push(candidate);
        }
      }
      if (sessionsToPut.length > 0) {
        await idbBulkPutAiSessions(db, sessionsToPut);
        mergedAiSessions = sessionsToPut.length;
      }
    }

    if (promptHistoryToInspect.size > 0) {
      const existingHistory = await idbListPromptExportHistory(db);
      const existingHistoryIds = new Set(existingHistory.map((item) => item.id));
      const historyToPut = Array.from(promptHistoryToInspect.values()).filter(
        (item) => !existingHistoryIds.has(item.id)
      );
      if (historyToPut.length > 0) {
        await idbBulkPutPromptExportHistory(db, historyToPut);
      }
    }

    if (evalHistoryToInspect.size > 0) {
      const existingEvalHistory = await idbListEvalHistory(db);
      const existingEvalIds = new Set(existingEvalHistory.map((item) => item.id));
      const evalToPut = Array.from(evalHistoryToInspect.values()).filter(
        (item) => !existingEvalIds.has(item.id)
      );
      if (evalToPut.length > 0) {
        await idbBulkPutEvalHistory(db, evalToPut);
      }
    }

    fallbackMap?.clear();
    fallbackSnapshotsMap?.clear();
    fallbackAiSessionsMap?.clear();
    fallbackPromptHistoryMap?.clear();
    fallbackEvalHistoryMap?.clear();
    clearFallbackStorage(fallbackStorageKey);
    clearFallbackAiSessionsStorage(fallbackStorageKey);
    clearFallbackPromptExportHistoryStorage(fallbackStorageKey);
    clearFallbackEvalHistoryStorage(fallbackStorageKey);
    hasPendingFallbackData = false;

    return {mergedScripts, mergedSnapshots, mergedAiSessions};
  };

  const runMergeFallbackIntoDb = (db: IDBDatabase): Promise<FallbackReconcileResult> => {
    if (!reconcilePromise) {
      reconcilePromise = mergeFallbackIntoDb(db).finally(() => {
        reconcilePromise = null;
      });
    }
    return reconcilePromise;
  };

  const tryOpenDb = async (openOptions?: {
    skipPendingMerge?: boolean;
  }): Promise<IDBDatabase | null> => {
    if (!idbFactory || isIndexedDbPermanentlyUnavailable) {
      activeBackend = 'fallback';
      return null;
    }

    if (!dbPromise) {
      dbPromise = openIndexedDb(idbFactory, dbName).then((db) => {
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        return db;
      });
    }

    try {
      const db = await dbPromise;
      if (hasPendingFallbackData && !openOptions?.skipPendingMerge) {
        await runMergeFallbackIntoDb(db);
      }
      activeBackend = 'indexeddb';
      return db;
    } catch (error) {
      dbPromise = null;
      activeBackend = 'fallback';
      if (isPermanentIndexedDbOpenError(error)) {
        isIndexedDbPermanentlyUnavailable = true;
      }
      warnFallbackOnce(error);
      return null;
    }
  };

  const runWithFallback = async <T>(
    idbOp: (db: IDBDatabase) => Promise<T>,
    fallbackOp: (map: Map<string, ScriptRecord>) => T
  ): Promise<T> => {
    let db = await tryOpenDb();
    if (db) {
      try {
        return await idbOp(db);
      } catch (firstError) {
        // Stale or closed IndexedDB connection (e.g. background tab discard/sleep or dev HMR):
        // drop the cached handle, reopen once, and retry before falling back.
        dbPromise = null;
        db = await tryOpenDb();
        if (db) {
          try {
            return await idbOp(db);
          } catch (retryError) {
            dbPromise = null;
            activeBackend = 'fallback';
            warnFallbackOnce(retryError);
          }
        } else {
          warnFallbackOnce(firstError);
        }
      }
    }
    return fallbackOp(ensureFallbackMap());
  };

  const store: ScriptLibraryStore = {
    get backend() {
      return activeBackend;
    },

    async get(id: string): Promise<ScriptRecord | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      return runWithFallback(
        (db) => idbGet(db, cleanId),
        (map) => {
          const found = map.get(cleanId);
          return found ? {...found} : null;
        }
      );
    },

    async list(): Promise<ScriptRecord[]> {
      return runWithFallback(
        (db) => idbList(db),
        (map) => sortScriptRecords(Array.from(map.values()).map((record) => ({...record})))
      );
    },

    async put(record: ScriptRecord): Promise<ScriptRecord> {
      const clean = sanitizeScriptRecord(record);
      if (!clean.id) {
        throw new Error('Cannot store a ScriptRecord with an empty id.');
      }
      return runWithFallback(
        async (db) => {
          const [saved] = await idbBulkPut(db, [clean]);
          return saved;
        },
        (map) => {
          map.set(clean.id, clean);
          persistFallbackMap(fallbackStorageKey, map);
          hasPendingFallbackData = true;
          return {...clean};
        }
      );
    },

    async bulkPut(records: readonly ScriptRecord[]): Promise<ScriptRecord[]> {
      if (records.length === 0) return [];
      const sanitized = records.map(sanitizeScriptRecord);
      for (const record of sanitized) {
        if (!record.id) {
          throw new Error('Cannot store a ScriptRecord with an empty id.');
        }
      }
      return runWithFallback(
        (db) => idbBulkPut(db, sanitized),
        (map) => {
          for (const record of sanitized) {
            map.set(record.id, record);
          }
          persistFallbackMap(fallbackStorageKey, map);
          hasPendingFallbackData = true;
          return sanitized.map((record) => ({...record}));
        }
      );
    },

    async delete(id: string): Promise<void> {
      const cleanId = id.trim();
      if (!cleanId) return;
      await runWithFallback(
        (db) => idbDelete(db, cleanId),
        (map) => {
          map.delete(cleanId);
          persistFallbackMap(fallbackStorageKey, map);
          deleteFallbackSnapshotsForScripts(new Set([cleanId]));
        }
      );
      notifySnapshotsChanged();
    },

    async bulkDelete(ids: readonly string[]): Promise<void> {
      const cleanIds = Array.from(new Set(ids.map((id) => id.trim()).filter((id) => id.length > 0)));
      if (cleanIds.length === 0) return;
      await runWithFallback(
        (db) => idbBulkDelete(db, cleanIds),
        (map) => {
          for (const id of cleanIds) {
            map.delete(id);
          }
          persistFallbackMap(fallbackStorageKey, map);
          deleteFallbackSnapshotsForScripts(new Set(cleanIds));
        }
      );
      notifySnapshotsChanged();
    },

    async clearAll(): Promise<void> {
      await runWithFallback(
        (db) => idbClearAll(db),
        (map) => {
          map.clear();
          persistFallbackMap(fallbackStorageKey, map);
          const snapMap = ensureFallbackSnapshotsMap();
          snapMap.clear();
          persistFallbackSnapshotsMap(fallbackStorageKey, snapMap);
          hasPendingFallbackData = false;
        }
      );
      notifySnapshotsChanged();
    },

    async listSnapshots(scriptId: string): Promise<ScriptSnapshot[]> {
      const cleanScriptId = scriptId.trim();
      if (!cleanScriptId) return [];
      return runWithFallback(
        (db) => idbListSnapshots(db, cleanScriptId),
        () => {
          const snapMap = ensureFallbackSnapshotsMap();
          const matching: ScriptSnapshot[] = [];
          for (const snap of snapMap.values()) {
            if (snap.scriptId === cleanScriptId) {
              matching.push({...snap});
            }
          }
          return sortScriptSnapshots(matching);
        }
      );
    },

    async listAllSnapshots(): Promise<ScriptSnapshot[]> {
      return runWithFallback(
        (db) => idbListAllSnapshots(db),
        () => {
          const snapMap = ensureFallbackSnapshotsMap();
          return sortScriptSnapshots(
            Array.from(snapMap.values()).map((snap) => ({...snap}))
          );
        }
      );
    },

    async saveSnapshot(input: SaveSnapshotInput): Promise<ScriptSnapshot | null> {
      const cleanScriptId = input.scriptId.trim();
      if (!cleanScriptId) return null;

      const existing = await store.listSnapshots(cleanScriptId);
      if (shouldSkipAutoSnapshot(existing[0], input.rawText, input.trigger)) {
        return null;
      }
      if (input.skipIfUnchanged && getQuickSnapshotSkipReason(existing[0], input.rawText) !== null) {
        return null;
      }

      const latestCreatedAt = existing[0]?.createdAt ?? 0;
      const resolvedCreatedAt =
        input.createdAt !== undefined
          ? input.createdAt
          : Math.max(Date.now(), latestCreatedAt + 1);

      const candidate: ScriptSnapshot = sanitizeSnapshot({
        id: input.id?.trim() || createScriptId('snap'),
        scriptId: cleanScriptId,
        trigger: input.trigger,
        label: input.label,
        rawText: input.rawText,
        createdAt: resolvedCreatedAt,
        ...(input.pinned ? {pinned: true} : {}),
      });

      const pruneIds = selectSnapshotsToPrune(
        [candidate, ...existing],
        input.maxAuto ?? MAX_AUTO_SNAPSHOTS_PER_SCRIPT
      );

      const saved = await runWithFallback(
        (db) => idbPutSnapshotAndPrune(db, candidate, pruneIds),
        () => {
          const snapMap = ensureFallbackSnapshotsMap();
          snapMap.set(candidate.id, candidate);
          for (const pruneId of pruneIds) {
            snapMap.delete(pruneId);
          }
          persistFallbackSnapshotsMap(fallbackStorageKey, snapMap);
          hasPendingFallbackData = true;
          return {...candidate};
        }
      );
      notifySnapshotsChanged();
      return saved;
    },

    async updateSnapshot(
      id: string,
      patch: {label?: string; pinned?: boolean}
    ): Promise<ScriptSnapshot | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      const updated = await runWithFallback(
        (db) => idbUpdateSnapshot(db, cleanId, patch),
        () => {
          const snapMap = ensureFallbackSnapshotsMap();
          const existing = snapMap.get(cleanId);
          if (!existing) return null;
          const next: ScriptSnapshot = sanitizeSnapshot({
            ...existing,
            ...(patch.label !== undefined ? {label: patch.label} : {}),
            ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
          });
          if (patch.pinned === false) {
            delete next.pinned;
          }
          snapMap.set(cleanId, next);
          persistFallbackSnapshotsMap(fallbackStorageKey, snapMap);
          hasPendingFallbackData = true;
          return {...next};
        }
      );
      if (updated) {
        notifySnapshotsChanged();
      }
      return updated;
    },

    async deleteSnapshot(id: string): Promise<void> {
      const cleanId = id.trim();
      if (!cleanId) return;
      await runWithFallback(
        (db) => idbDeleteSnapshot(db, cleanId),
        () => {
          const snapMap = ensureFallbackSnapshotsMap();
          if (snapMap.delete(cleanId)) {
            persistFallbackSnapshotsMap(fallbackStorageKey, snapMap);
          }
        }
      );
      notifySnapshotsChanged();
    },

    async clearSnapshotsForScript(scriptId: string): Promise<void> {
      const cleanScriptId = scriptId.trim();
      if (!cleanScriptId) return;
      await runWithFallback(
        (db) => idbClearSnapshotsForScript(db, cleanScriptId),
        () => {
          deleteFallbackSnapshotsForScripts(new Set([cleanScriptId]));
        }
      );
      notifySnapshotsChanged();
    },

    subscribeSnapshots(listener: () => void): () => void {
      snapshotListeners.add(listener);
      return () => {
        snapshotListeners.delete(listener);
      };
    },

    async listAiSessions(): Promise<AiSessionRecord[]> {
      return runWithFallback(
        (db) => idbListAiSessions(db),
        () => {
          const sessMap = ensureFallbackAiSessionsMap();
          return sortAiSessions(
            Array.from(sessMap.values()).map((sess) => hydrateSessionFromStorage({...sess}))
          );
        }
      );
    },

    async getAiSession(id: string): Promise<AiSessionRecord | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      return runWithFallback(
        (db) => idbGetAiSession(db, cleanId),
        () => {
          const sessMap = ensureFallbackAiSessionsMap();
          const found = sessMap.get(cleanId);
          return found ? hydrateSessionFromStorage({...found}) : null;
        }
      );
    },

    async saveAiSession(
      record: AiSessionRecord,
      options?: {maxAuto?: number}
    ): Promise<AiSessionRecord> {
      const sanitized = sanitizeAiSessionRecord(record);
      if (!sanitized.id) {
        throw new Error('Cannot store an AiSessionRecord with an empty id.');
      }
      const compacted = compactSessionForStorage(sanitized);
      let pruneIds: string[] = [];
      if (typeof options?.maxAuto === 'number') {
        const existing = await store.listAiSessions();
        const withoutCurrent = existing.filter((item) => item.id !== compacted.id);
        pruneIds = selectAiSessionsToPrune(
          [compacted, ...withoutCurrent],
          options.maxAuto
        );
      }

      return runWithFallback(
        (db) => idbPutAiSessionAndPrune(db, compacted, pruneIds),
        () => {
          const sessMap = ensureFallbackAiSessionsMap();
          const hydrated = hydrateSessionFromStorage(compacted);
          sessMap.set(hydrated.id, hydrated);
          for (const pruneId of pruneIds) {
            if (pruneId !== hydrated.id) {
              sessMap.delete(pruneId);
            }
          }
          persistFallbackAiSessionsMap(fallbackStorageKey, sessMap);
          hasPendingFallbackData = true;
          return {...hydrated};
        }
      );
    },

    async bulkPutAiSessions(records: readonly AiSessionRecord[]): Promise<AiSessionRecord[]> {
      if (records.length === 0) return [];
      const sanitized = records
        .map((record) => sanitizeAiSessionRecord(record))
        .filter((record) => record.id.length > 0);
      if (sanitized.length === 0) return [];

      return runWithFallback(
        (db) => idbBulkPutAiSessions(db, sanitized),
        () => {
          const sessMap = ensureFallbackAiSessionsMap();
          const hydratedList: AiSessionRecord[] = [];
          for (const record of sanitized) {
            const compacted = compactSessionForStorage(record);
            const hydrated = hydrateSessionFromStorage(compacted);
            sessMap.set(hydrated.id, hydrated);
            hydratedList.push({...hydrated});
          }
          persistFallbackAiSessionsMap(fallbackStorageKey, sessMap);
          hasPendingFallbackData = true;
          return hydratedList;
        }
      );
    },

    async updateAiSessionMeta(
      id: string,
      patch: {title?: string; pinned?: boolean}
    ): Promise<AiSessionRecord | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      return runWithFallback(
        (db) => idbUpdateAiSessionMeta(db, cleanId, patch),
        () => {
          const sessMap = ensureFallbackAiSessionsMap();
          const existing = sessMap.get(cleanId);
          if (!existing) return null;
          const trimmedTitle = patch.title !== undefined ? patch.title.trim() : undefined;
          const next = sanitizeAiSessionRecord({
            ...existing,
            ...(trimmedTitle && trimmedTitle.length > 0
              ? {title: trimmedTitle, titleIsCustom: true}
              : {}),
            ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
          });
          if (patch.pinned === false) {
            delete next.pinned;
          }
          const hydrated = hydrateSessionFromStorage(compactSessionForStorage(next));
          sessMap.set(cleanId, hydrated);
          persistFallbackAiSessionsMap(fallbackStorageKey, sessMap);
          hasPendingFallbackData = true;
          return {...hydrated};
        }
      );
    },

    async deleteAiSession(id: string): Promise<void> {
      const cleanId = id.trim();
      if (!cleanId) return;
      return runWithFallback(
        (db) => idbDeleteAiSession(db, cleanId),
        () => {
          const sessMap = ensureFallbackAiSessionsMap();
          if (sessMap.delete(cleanId)) {
            persistFallbackAiSessionsMap(fallbackStorageKey, sessMap);
          }
        }
      );
    },

    async bulkDeleteAiSessions(ids: readonly string[]): Promise<void> {
      const cleanIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
      if (cleanIds.length === 0) return;
      return runWithFallback(
        (db) => idbBulkDeleteAiSessions(db, cleanIds),
        () => {
          const sessMap = ensureFallbackAiSessionsMap();
          let changed = false;
          for (const id of cleanIds) {
            if (sessMap.delete(id)) {
              changed = true;
            }
          }
          if (changed) {
            persistFallbackAiSessionsMap(fallbackStorageKey, sessMap);
          }
        }
      );
    },

    async listReferenceAssets(): Promise<ReferenceAssetRecord[]> {
      return runWithFallback(
        (db) => idbListReferenceAssets(db),
        () =>
          sortReferenceAssets(
            Array.from(ensureFallbackAssetsMap().values()).map((asset) => ({
              ...asset,
              tags: [...asset.tags],
            }))
          )
      );
    },

    async getReferenceAsset(id: string): Promise<ReferenceAssetRecord | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      return runWithFallback(
        (db) => idbGetReferenceAsset(db, cleanId),
        () => {
          const found = ensureFallbackAssetsMap().get(cleanId);
          return found ? {...found, tags: [...found.tags]} : null;
        }
      );
    },

    async getReferenceAssetByHash(contentHash: string): Promise<ReferenceAssetRecord | null> {
      const cleanHash = normalizeAssetHash(contentHash);
      if (!cleanHash) return null;
      return runWithFallback(
        (db) => idbGetReferenceAssetByHash(db, cleanHash),
        () => {
          for (const asset of ensureFallbackAssetsMap().values()) {
            if (asset.contentHash === cleanHash) {
              return {...asset, tags: [...asset.tags]};
            }
          }
          return null;
        }
      );
    },

    async saveReferenceAsset(input: SaveReferenceAssetInput): Promise<SaveReferenceAssetResult> {
      const cleanHash = normalizeAssetHash(input.contentHash);
      if (!cleanHash) {
        throw new Error('Cannot store a ReferenceAssetRecord with an empty contentHash.');
      }
      const now = Date.now();
      const createdAt = input.createdAt ?? now;
      const updatedAt = input.updatedAt ?? createdAt;
      const candidate: ReferenceAssetRecord = sanitizeReferenceAssetRecord({
        id: input.id?.trim() || createScriptId('asset'),
        contentHash: cleanHash,
        label: input.label,
        tags: normalizeScriptTags(input.tags),
        ...(input.pinned === true ? {pinned: true} : {}),
        mimeType: input.mimeType,
        ...(input.fileName ? {fileName: input.fileName} : {}),
        width: input.width,
        height: input.height,
        sizeBytes: input.sizeBytes ?? input.blob.size,
        blob: input.blob,
        createdAt,
        updatedAt,
      });

      return runWithFallback(
        (db) => idbSaveReferenceAssetDedup(db, candidate),
        () => {
          const assetMap = ensureFallbackAssetsMap();
          for (const existing of assetMap.values()) {
            if (existing.contentHash === candidate.contentHash) {
              return {
                asset: {...existing, tags: [...existing.tags]},
                status: 'duplicate' as const,
              };
            }
          }
          assetMap.set(candidate.id, candidate);
          return {
            asset: {...candidate, tags: [...candidate.tags]},
            status: 'created' as const,
          };
        }
      );
    },

    async updateReferenceAssetMeta(
      id: string,
      patch: {label?: string; tags?: readonly string[]; pinned?: boolean}
    ): Promise<ReferenceAssetRecord | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      return runWithFallback(
        (db) => idbUpdateReferenceAssetMeta(db, cleanId, patch),
        () => {
          const assetMap = ensureFallbackAssetsMap();
          const existing = assetMap.get(cleanId);
          if (!existing) return null;
          const nextPinned = patch.pinned !== undefined ? patch.pinned : existing.pinned;
          const hasMetaEdit = patch.label !== undefined || patch.tags !== undefined;
          const next = sanitizeReferenceAssetRecord({
            ...existing,
            label: patch.label !== undefined ? patch.label.trim() || existing.label : existing.label,
            tags: patch.tags !== undefined ? normalizeScriptTags(patch.tags) : existing.tags,
            ...(nextPinned ? {pinned: true} : {pinned: undefined}),
            updatedAt: hasMetaEdit ? Math.max(Date.now(), existing.updatedAt + 1) : existing.updatedAt,
          });
          if (!nextPinned) {
            delete next.pinned;
          }
          assetMap.set(cleanId, next);
          return {...next, tags: [...next.tags]};
        }
      );
    },

    async deleteReferenceAsset(id: string): Promise<void> {
      const cleanId = id.trim();
      if (!cleanId) return;
      return runWithFallback(
        (db) => idbDeleteReferenceAsset(db, cleanId),
        () => {
          ensureFallbackAssetsMap().delete(cleanId);
        }
      );
    },

    async bulkDeleteReferenceAssets(ids: readonly string[]): Promise<void> {
      const cleanIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
      if (cleanIds.length === 0) return;
      return runWithFallback(
        (db) => idbBulkDeleteReferenceAssets(db, cleanIds),
        () => {
          const assetMap = ensureFallbackAssetsMap();
          for (const id of cleanIds) {
            assetMap.delete(id);
          }
        }
      );
    },

    async listPromptExportHistory(): Promise<PromptExportHistoryRecord[]> {
      return runWithFallback(
        (db) => idbListPromptExportHistory(db),
        () => {
          const histMap = ensureFallbackPromptHistoryMap();
          return sortPromptExportHistory(Array.from(histMap.values()).map((r) => ({...r})));
        }
      );
    },

    async savePromptExportHistoryRun(
      record: PromptExportHistoryRecord,
      options?: {maxAuto?: number}
    ): Promise<PromptExportHistoryRecord> {
      const sanitized = sanitizePromptExportHistoryRecord(record);
      if (!sanitized.id) {
        throw new Error('Cannot store a PromptExportHistoryRecord with an empty id.');
      }
      let pruneIds: string[] = [];
      if (typeof options?.maxAuto === 'number') {
        const existing = await store.listPromptExportHistory();
        const withoutCurrent = existing.filter((item) => item.id !== sanitized.id);
        pruneIds = selectPromptExportHistoryToPrune(
          [sanitized, ...withoutCurrent],
          options.maxAuto
        );
      }
      return runWithFallback(
        (db) => idbPutPromptExportHistoryAndPrune(db, sanitized, pruneIds),
        () => {
          const histMap = ensureFallbackPromptHistoryMap();
          histMap.set(sanitized.id, sanitized);
          for (const pruneId of pruneIds) {
            if (pruneId !== sanitized.id) {
              histMap.delete(pruneId);
            }
          }
          persistFallbackPromptExportHistoryMap(fallbackStorageKey, histMap);
          hasPendingFallbackData = true;
          return {...sanitized};
        }
      );
    },

    async updatePromptExportHistoryMeta(
      id: string,
      patch: {pinned?: boolean}
    ): Promise<PromptExportHistoryRecord | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      return runWithFallback(
        (db) => idbUpdatePromptExportHistoryMeta(db, cleanId, patch),
        () => {
          const histMap = ensureFallbackPromptHistoryMap();
          const existing = histMap.get(cleanId);
          if (!existing) return null;
          const next = sanitizePromptExportHistoryRecord({
            ...existing,
            ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
          });
          if (patch.pinned === false) {
            delete next.pinned;
          }
          histMap.set(cleanId, next);
          persistFallbackPromptExportHistoryMap(fallbackStorageKey, histMap);
          hasPendingFallbackData = true;
          return {...next};
        }
      );
    },

    async deletePromptExportHistoryRun(id: string): Promise<void> {
      const cleanId = id.trim();
      if (!cleanId) return;
      return runWithFallback(
        (db) => idbDeletePromptExportHistoryRun(db, cleanId),
        () => {
          const histMap = ensureFallbackPromptHistoryMap();
          if (histMap.delete(cleanId)) {
            persistFallbackPromptExportHistoryMap(fallbackStorageKey, histMap);
          }
        }
      );
    },

    async clearUnpinnedPromptExportHistory(): Promise<number> {
      return runWithFallback(
        (db) => idbClearUnpinnedPromptExportHistory(db),
        () => {
          const histMap = ensureFallbackPromptHistoryMap();
          let deletedCount = 0;
          for (const [id, item] of histMap.entries()) {
            if (item.pinned !== true) {
              histMap.delete(id);
              deletedCount += 1;
            }
          }
          if (deletedCount > 0) {
            persistFallbackPromptExportHistoryMap(fallbackStorageKey, histMap);
          }
          return deletedCount;
        }
      );
    },

    async listEvalHistory(): Promise<EvalHistoryRecord[]> {
      return runWithFallback(
        (db) => idbListEvalHistory(db),
        () => sortEvalHistory(Array.from(ensureFallbackEvalHistoryMap().values()))
      );
    },

    async saveEvalHistoryRun(
      record: EvalHistoryRecord,
      options?: {maxAuto?: number}
    ): Promise<EvalHistoryRecord> {
      const sanitized = sanitizeEvalHistoryRecord(record);
      if (!sanitized.id) {
        throw new Error('Cannot store an EvalHistoryRecord with an empty id.');
      }
      let pruneIds: string[] = [];
      if (typeof options?.maxAuto === 'number') {
        const existing = await store.listEvalHistory();
        const withoutCurrent = existing.filter((item) => item.id !== sanitized.id);
        pruneIds = selectEvalHistoryToPrune([sanitized, ...withoutCurrent], options.maxAuto);
      }
      return runWithFallback(
        (db) => idbPutEvalHistoryAndPrune(db, sanitized, pruneIds),
        () => {
          const evalMap = ensureFallbackEvalHistoryMap();
          evalMap.set(sanitized.id, sanitized);
          for (const pruneId of pruneIds) {
            if (pruneId !== sanitized.id) {
              evalMap.delete(pruneId);
            }
          }
          persistFallbackEvalHistoryMap(fallbackStorageKey, evalMap);
          hasPendingFallbackData = true;
          return {...sanitized};
        }
      );
    },

    async bulkPutEvalHistory(records: readonly EvalHistoryRecord[]): Promise<EvalHistoryRecord[]> {
      if (records.length === 0) return [];
      const sanitized = records
        .map((r) => sanitizeEvalHistoryRecord(r))
        .filter((r) => r.id.length > 0);
      if (sanitized.length === 0) return [];
      return runWithFallback(
        (db) => idbBulkPutEvalHistory(db, sanitized),
        () => {
          const evalMap = ensureFallbackEvalHistoryMap();
          for (const item of sanitized) {
            evalMap.set(item.id, item);
          }
          persistFallbackEvalHistoryMap(fallbackStorageKey, evalMap);
          hasPendingFallbackData = true;
          return sanitized.map((item) => ({...item}));
        }
      );
    },

    async updateEvalHistoryMeta(
      id: string,
      patch: {pinned?: boolean; takeLabel?: string}
    ): Promise<EvalHistoryRecord | null> {
      const cleanId = id.trim();
      if (!cleanId) return null;
      return runWithFallback(
        (db) => idbUpdateEvalHistoryMeta(db, cleanId, patch),
        () => {
          const evalMap = ensureFallbackEvalHistoryMap();
          const existing = evalMap.get(cleanId);
          if (!existing) return null;
          const next = sanitizeEvalHistoryRecord({
            ...existing,
            ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
            ...(patch.takeLabel !== undefined ? {takeLabel: patch.takeLabel} : {}),
          });
          if (patch.pinned === false) {
            delete next.pinned;
          }
          evalMap.set(cleanId, next);
          persistFallbackEvalHistoryMap(fallbackStorageKey, evalMap);
          hasPendingFallbackData = true;
          return {...next};
        }
      );
    },

    async deleteEvalHistoryRun(id: string): Promise<void> {
      const cleanId = id.trim();
      if (!cleanId) return;
      return runWithFallback(
        (db) => idbDeleteEvalHistoryRun(db, cleanId),
        () => {
          const evalMap = ensureFallbackEvalHistoryMap();
          if (evalMap.delete(cleanId)) {
            persistFallbackEvalHistoryMap(fallbackStorageKey, evalMap);
          }
        }
      );
    },

    async clearUnpinnedEvalHistory(): Promise<number> {
      return runWithFallback(
        (db) => idbClearUnpinnedEvalHistory(db),
        () => {
          const evalMap = ensureFallbackEvalHistoryMap();
          let deletedCount = 0;
          for (const [id, item] of evalMap.entries()) {
            if (item.pinned !== true) {
              evalMap.delete(id);
              deletedCount += 1;
            }
          }
          if (deletedCount > 0) {
            persistFallbackEvalHistoryMap(fallbackStorageKey, evalMap);
          }
          return deletedCount;
        }
      );
    },

    async reconcileFallbackStorage(): Promise<FallbackReconcileResult> {
      const db = await tryOpenDb({skipPendingMerge: true});
      if (!db) {
        return {mergedScripts: 0, mergedSnapshots: 0, mergedAiSessions: 0};
      }
      try {
        const result = await runMergeFallbackIntoDb(db);
        if (result.mergedSnapshots > 0) {
          notifySnapshotsChanged();
        }
        return result;
      } catch (error) {
        warnFallbackOnce(error);
        return {mergedScripts: 0, mergedSnapshots: 0, mergedAiSessions: 0};
      }
    },

    async migrateFromLegacyLocalStorage(
      migrationOptions: LegacyMigrationOptions = {}
    ): Promise<LegacyMigrationResult> {
      const storage = migrationOptions.legacyStorage ?? DEFAULT_LEGACY_ADAPTER;
      if (storage.readMigratedFlag()) {
        return {
          status: 'already-migrated',
          migratedRecord: null,
          activeScriptId: storage.readActiveScriptId(),
        };
      }

      const legacyScript = storage.readSavedScript();
      const legacyTitle = storage.readSavedTitle();

      if (!legacyScript || legacyScript.trim().length === 0) {
        storage.writeMigratedFlag(true);
        return {
          status: 'nothing-to-migrate',
          migratedRecord: null,
          activeScriptId: storage.readActiveScriptId(),
        };
      }

      const normalizedLegacy = exportPlainText(legacyScript);
      const effectiveTitle = legacyTitle?.trim() || migrationOptions.defaultTitle || 'Untitled Scene';

      // If an identical custom record already exists in the library, reuse it without duplicating.
      const existingRecords = await store.list();
      const existingMatch = existingRecords.find(
        (record) =>
          record.title.trim() === effectiveTitle &&
          exportPlainText(record.rawText) === normalizedLegacy
      );
      if (existingMatch) {
        storage.writeActiveScriptId(existingMatch.id);
        storage.writeSavedScript(existingMatch.rawText);
        storage.writeSavedTitle(existingMatch.title);
        storage.writeMigratedFlag(true);
        return {
          status: 'already-migrated',
          migratedRecord: existingMatch,
          activeScriptId: existingMatch.id,
        };
      }

      // If the legacy script is an unmodified bundled example, point activeScriptId at it cleanly.
      const bundledExamples = migrationOptions.bundledExamples ?? BUNDLED_EXAMPLES;
      const bundledMatch = bundledExamples.find(
        (example) =>
          exportPlainText(example.content) === normalizedLegacy &&
          (!legacyTitle || legacyTitle.trim() === example.title.trim())
      );
      if (bundledMatch) {
        storage.writeActiveScriptId(bundledMatch.id);
        storage.writeSavedScript(bundledMatch.content);
        storage.writeSavedTitle(bundledMatch.title);
        storage.writeMigratedFlag(true);
        return {
          status: 'matched-bundled',
          migratedRecord: null,
          activeScriptId: bundledMatch.id,
        };
      }

      const now = (migrationOptions.now ?? Date.now)();
      const generateId = migrationOptions.generateId ?? (() => createScriptId('script'));
      const migratedRecord = await store.put({
        id: generateId(),
        title: effectiveTitle,
        rawText: legacyScript,
        createdAt: now,
        updatedAt: now,
      });

      // Keep localStorage mirrored so ErrorBoundary crash recovery stays intact.
      storage.writeActiveScriptId(migratedRecord.id);
      storage.writeSavedScript(migratedRecord.rawText);
      storage.writeSavedTitle(migratedRecord.title);
      storage.writeMigratedFlag(true);

      return {
        status: 'migrated',
        migratedRecord,
        activeScriptId: migratedRecord.id,
      };
    },
  };

  return store;
}

export const scriptLibraryDb: ScriptLibraryStore = createScriptLibraryStore();
