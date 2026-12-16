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
  SCRIPT_LIBRARY_DB_VERSION,
  SCRIPT_LIBRARY_STORE_NAME,
  SCRIPT_LIBRARY_UPDATED_AT_INDEX,
  SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX,
  SCRIPT_SNAPSHOTS_STORE_NAME,
  type ReferenceAssetRecord,
  type SaveReferenceAssetResult,
  type ScriptRecord,
} from './dbTypes.ts';
import {
  isValidStoredRecord,
  isValidStoredReferenceAsset,
  isValidStoredSnapshot,
  normalizeAssetHash,
  normalizeScriptTags,
  sanitizeReferenceAssetRecord,
  sanitizeScriptRecord,
  sanitizeSnapshot,
  sortReferenceAssets,
  sortScriptRecords,
} from './recordSanitizers.ts';

export function getDefaultIndexedDB(): IDBFactory | null {
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    // Restricted environments (e.g. sandboxed iframes) may throw on property access
  }
  return null;
}

export function openIndexedDb(factory: IDBFactory, dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(dbName, SCRIPT_LIBRARY_DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      let store: IDBObjectStore;
      if (!db.objectStoreNames.contains(SCRIPT_LIBRARY_STORE_NAME)) {
        store = db.createObjectStore(SCRIPT_LIBRARY_STORE_NAME, {keyPath: 'id'});
      } else {
        store = request.transaction!.objectStore(SCRIPT_LIBRARY_STORE_NAME);
      }

      if (!store.indexNames.contains(SCRIPT_LIBRARY_UPDATED_AT_INDEX)) {
        store.createIndex(
          SCRIPT_LIBRARY_UPDATED_AT_INDEX,
          SCRIPT_LIBRARY_UPDATED_AT_INDEX,
          {unique: false}
        );
      }

      let snapshotStore: IDBObjectStore;
      if (!db.objectStoreNames.contains(SCRIPT_SNAPSHOTS_STORE_NAME)) {
        snapshotStore = db.createObjectStore(SCRIPT_SNAPSHOTS_STORE_NAME, {keyPath: 'id'});
      } else {
        snapshotStore = request.transaction!.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME);
      }

      if (!snapshotStore.indexNames.contains(SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX)) {
        snapshotStore.createIndex(
          SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX,
          SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX,
          {unique: false}
        );
      }

      let aiSessionStore: IDBObjectStore;
      if (!db.objectStoreNames.contains(AI_SESSIONS_STORE_NAME)) {
        aiSessionStore = db.createObjectStore(AI_SESSIONS_STORE_NAME, {keyPath: 'id'});
      } else {
        aiSessionStore = request.transaction!.objectStore(AI_SESSIONS_STORE_NAME);
      }

      if (!aiSessionStore.indexNames.contains(AI_SESSIONS_UPDATED_AT_INDEX)) {
        aiSessionStore.createIndex(
          AI_SESSIONS_UPDATED_AT_INDEX,
          AI_SESSIONS_UPDATED_AT_INDEX,
          {unique: false}
        );
      }

      if (!aiSessionStore.indexNames.contains(AI_SESSIONS_SCRIPT_KEY_INDEX)) {
        aiSessionStore.createIndex(
          AI_SESSIONS_SCRIPT_KEY_INDEX,
          AI_SESSIONS_SCRIPT_KEY_INDEX,
          {unique: false}
        );
      }

      let assetStore: IDBObjectStore;
      if (!db.objectStoreNames.contains(REFERENCE_ASSETS_STORE_NAME)) {
        assetStore = db.createObjectStore(REFERENCE_ASSETS_STORE_NAME, {keyPath: 'id'});
      } else {
        assetStore = request.transaction!.objectStore(REFERENCE_ASSETS_STORE_NAME);
      }

      if (!assetStore.indexNames.contains(REFERENCE_ASSETS_UPDATED_AT_INDEX)) {
        assetStore.createIndex(
          REFERENCE_ASSETS_UPDATED_AT_INDEX,
          REFERENCE_ASSETS_UPDATED_AT_INDEX,
          {unique: false}
        );
      }

      if (!assetStore.indexNames.contains(REFERENCE_ASSETS_HASH_INDEX)) {
        assetStore.createIndex(REFERENCE_ASSETS_HASH_INDEX, REFERENCE_ASSETS_HASH_INDEX, {
          unique: true,
        });
      }

      let promptHistoryStore: IDBObjectStore;
      if (!db.objectStoreNames.contains(PROMPT_EXPORT_HISTORY_STORE_NAME)) {
        promptHistoryStore = db.createObjectStore(PROMPT_EXPORT_HISTORY_STORE_NAME, {
          keyPath: 'id',
        });
      } else {
        promptHistoryStore = request.transaction!.objectStore(PROMPT_EXPORT_HISTORY_STORE_NAME);
      }

      if (!promptHistoryStore.indexNames.contains(PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX)) {
        promptHistoryStore.createIndex(
          PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX,
          PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX,
          {unique: false}
        );
      }

      if (!promptHistoryStore.indexNames.contains(PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX)) {
        promptHistoryStore.createIndex(
          PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX,
          PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX,
          {unique: false}
        );
      }

      let evalHistoryStore: IDBObjectStore;
      if (!db.objectStoreNames.contains(EVAL_HISTORY_STORE_NAME)) {
        evalHistoryStore = db.createObjectStore(EVAL_HISTORY_STORE_NAME, {
          keyPath: 'id',
        });
      } else {
        evalHistoryStore = request.transaction!.objectStore(EVAL_HISTORY_STORE_NAME);
      }

      if (!evalHistoryStore.indexNames.contains(EVAL_HISTORY_CREATED_AT_INDEX)) {
        evalHistoryStore.createIndex(
          EVAL_HISTORY_CREATED_AT_INDEX,
          EVAL_HISTORY_CREATED_AT_INDEX,
          {unique: false}
        );
      }

      if (!evalHistoryStore.indexNames.contains(EVAL_HISTORY_SCRIPT_KEY_INDEX)) {
        evalHistoryStore.createIndex(
          EVAL_HISTORY_SCRIPT_KEY_INDEX,
          EVAL_HISTORY_SCRIPT_KEY_INDEX,
          {unique: false}
        );
      }
    };

    let settled = false;
    let blockedTimer: ReturnType<typeof setTimeout> | null = null;
    const clearBlockedTimer = () => {
      if (blockedTimer !== null) {
        clearTimeout(blockedTimer);
        blockedTimer = null;
      }
    };

    request.onsuccess = () => {
      if (settled) {
        request.result.close();
        return;
      }
      settled = true;
      clearBlockedTimer();
      resolve(request.result);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      clearBlockedTimer();
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
    };
    request.onblocked = () => {
      if (settled || blockedTimer !== null) return;
      // Give existing connections (e.g. Vite HMR / sibling tab onversionchange) a short window to close before falling back.
      blockedTimer = setTimeout(() => {
        blockedTimer = null;
        if (settled) return;
        settled = true;
        reject(new Error('IndexedDB open request was blocked.'));
      }, 300);
    };
  });
}

export function idbGet(db: IDBDatabase, id: string): Promise<ScriptRecord | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_LIBRARY_STORE_NAME, 'readonly');
    const store = tx.objectStore(SCRIPT_LIBRARY_STORE_NAME);
    const req = store.get(id);

    req.onsuccess = () => {
      resolve(isValidStoredRecord(req.result) ? sanitizeScriptRecord(req.result) : null);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read script record.'));
  });
}

export function idbList(db: IDBDatabase): Promise<ScriptRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_LIBRARY_STORE_NAME, 'readonly');
    const store = tx.objectStore(SCRIPT_LIBRARY_STORE_NAME);
    const index = store.index(SCRIPT_LIBRARY_UPDATED_AT_INDEX);
    const req = index.openCursor(null, 'prev');
    const results: ScriptRecord[] = [];

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (isValidStoredRecord(cursor.value)) {
          results.push(sanitizeScriptRecord(cursor.value));
        }
        cursor.continue();
      } else {
        resolve(sortScriptRecords(results));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list script records.'));
  });
}

export function idbBulkPut(
  db: IDBDatabase,
  records: readonly ScriptRecord[]
): Promise<ScriptRecord[]> {
  const sanitized = records.map(sanitizeScriptRecord);
  if (sanitized.length === 0) return Promise.resolve([]);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_LIBRARY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SCRIPT_LIBRARY_STORE_NAME);

    for (const record of sanitized) {
      store.put(record);
    }

    tx.oncomplete = () => resolve(sanitized);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to persist script records.'));
    tx.onabort = () => reject(tx.error ?? new Error('Script library transaction aborted.'));
  });
}

export function deleteSnapshotsForScriptInTx(
  snapshotStore: IDBObjectStore,
  scriptId: string
): void {
  const index = snapshotStore.index(SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX);
  const req = index.openCursor(IDBKeyRange.only(scriptId));
  req.onsuccess = () => {
    const cursor = req.result;
    if (cursor) {
      cursor.delete();
      cursor.continue();
    }
  };
}

export function idbDelete(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const storeNames = db.objectStoreNames.contains(SCRIPT_SNAPSHOTS_STORE_NAME)
      ? [SCRIPT_LIBRARY_STORE_NAME, SCRIPT_SNAPSHOTS_STORE_NAME]
      : [SCRIPT_LIBRARY_STORE_NAME];
    const tx = db.transaction(storeNames, 'readwrite');
    tx.objectStore(SCRIPT_LIBRARY_STORE_NAME).delete(id);
    if (storeNames.includes(SCRIPT_SNAPSHOTS_STORE_NAME)) {
      deleteSnapshotsForScriptInTx(tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME), id);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete script record.'));
    tx.onabort = () => reject(tx.error ?? new Error('Script delete transaction aborted.'));
  });
}

export function idbBulkDelete(db: IDBDatabase, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const storeNames = db.objectStoreNames.contains(SCRIPT_SNAPSHOTS_STORE_NAME)
      ? [SCRIPT_LIBRARY_STORE_NAME, SCRIPT_SNAPSHOTS_STORE_NAME]
      : [SCRIPT_LIBRARY_STORE_NAME];
    const tx = db.transaction(storeNames, 'readwrite');
    const store = tx.objectStore(SCRIPT_LIBRARY_STORE_NAME);
    const snapshotStore = storeNames.includes(SCRIPT_SNAPSHOTS_STORE_NAME)
      ? tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME)
      : null;
    for (const id of ids) {
      store.delete(id);
      if (snapshotStore) {
        deleteSnapshotsForScriptInTx(snapshotStore, id);
      }
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete script records.'));
    tx.onabort = () => reject(tx.error ?? new Error('Script bulk delete transaction aborted.'));
  });
}

export function idbClearAll(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const storeNames = db.objectStoreNames.contains(SCRIPT_SNAPSHOTS_STORE_NAME)
      ? [SCRIPT_LIBRARY_STORE_NAME, SCRIPT_SNAPSHOTS_STORE_NAME]
      : [SCRIPT_LIBRARY_STORE_NAME];
    const tx = db.transaction(storeNames, 'readwrite');
    tx.objectStore(SCRIPT_LIBRARY_STORE_NAME).clear();
    if (storeNames.includes(SCRIPT_SNAPSHOTS_STORE_NAME)) {
      tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME).clear();
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear script library.'));
    tx.onabort = () => reject(tx.error ?? new Error('Script library clear transaction aborted.'));
  });
}

export function idbListSnapshots(db: IDBDatabase, scriptId: string): Promise<ScriptSnapshot[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_SNAPSHOTS_STORE_NAME, 'readonly');
    const store = tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME);
    const index = store.index(SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX);
    const req = index.getAll(IDBKeyRange.only(scriptId));

    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? req.result : [];
      const valid = rows.filter(isValidStoredSnapshot).map(sanitizeSnapshot);
      resolve(sortScriptSnapshots(valid));
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list script snapshots.'));
  });
}

export function idbListAllSnapshots(db: IDBDatabase): Promise<ScriptSnapshot[]> {
  if (!db.objectStoreNames.contains(SCRIPT_SNAPSHOTS_STORE_NAME)) {
    return Promise.resolve([]);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_SNAPSHOTS_STORE_NAME, 'readonly');
    const store = tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME);
    const index = store.index(SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX);
    const req = index.openCursor(null);
    const results: ScriptSnapshot[] = [];

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (isValidStoredSnapshot(cursor.value)) {
          results.push(sanitizeSnapshot(cursor.value));
        }
        cursor.continue();
      } else {
        resolve(sortScriptSnapshots(results));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list all script snapshots.'));
  });
}

export function idbBulkPutSnapshots(
  db: IDBDatabase,
  snapshots: readonly ScriptSnapshot[]
): Promise<ScriptSnapshot[]> {
  const sanitized = snapshots.map(sanitizeSnapshot);
  if (sanitized.length === 0) return Promise.resolve([]);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_SNAPSHOTS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME);
    for (const snapshot of sanitized) {
      store.put(snapshot);
    }

    tx.oncomplete = () => resolve(sanitized);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to persist script snapshots.'));
    tx.onabort = () => reject(tx.error ?? new Error('Snapshot bulk save transaction aborted.'));
  });
}

export function idbPutSnapshotAndPrune(
  db: IDBDatabase,
  snapshot: ScriptSnapshot,
  pruneIds: readonly string[]
): Promise<ScriptSnapshot> {
  const clean = sanitizeSnapshot(snapshot);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_SNAPSHOTS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME);
    store.put(clean);
    for (const id of pruneIds) {
      store.delete(id);
    }

    tx.oncomplete = () => resolve(clean);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save script snapshot.'));
    tx.onabort = () => reject(tx.error ?? new Error('Snapshot save transaction aborted.'));
  });
}

export function idbUpdateSnapshot(
  db: IDBDatabase,
  id: string,
  patch: {label?: string; pinned?: boolean}
): Promise<ScriptSnapshot | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_SNAPSHOTS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME);
    const req = store.get(id);
    let updated: ScriptSnapshot | null = null;

    req.onsuccess = () => {
      if (!isValidStoredSnapshot(req.result)) {
        return;
      }
      const existing = sanitizeSnapshot(req.result);
      const next: ScriptSnapshot = sanitizeSnapshot({
        ...existing,
        ...(patch.label !== undefined ? {label: patch.label} : {}),
        ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
      });
      if (patch.pinned === false) {
        delete next.pinned;
      }
      updated = next;
      store.put(next);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to update script snapshot.'));
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to update script snapshot.'));
    tx.onabort = () => reject(tx.error ?? new Error('Snapshot update transaction aborted.'));
  });
}

export function idbDeleteSnapshot(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_SNAPSHOTS_STORE_NAME, 'readwrite');
    tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete script snapshot.'));
    tx.onabort = () => reject(tx.error ?? new Error('Snapshot delete transaction aborted.'));
  });
}

export function idbClearSnapshotsForScript(db: IDBDatabase, scriptId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCRIPT_SNAPSHOTS_STORE_NAME, 'readwrite');
    deleteSnapshotsForScriptInTx(tx.objectStore(SCRIPT_SNAPSHOTS_STORE_NAME), scriptId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear script snapshots.'));
    tx.onabort = () => reject(tx.error ?? new Error('Snapshot clear transaction aborted.'));
  });
}

export function idbListAiSessions(db: IDBDatabase): Promise<AiSessionRecord[]> {
  if (!db.objectStoreNames.contains(AI_SESSIONS_STORE_NAME)) {
    return Promise.resolve([]);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AI_SESSIONS_STORE_NAME, 'readonly');
    const store = tx.objectStore(AI_SESSIONS_STORE_NAME);
    const index = store.index(AI_SESSIONS_UPDATED_AT_INDEX);
    const req = index.openCursor(null, 'prev');
    const results: AiSessionRecord[] = [];

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (isValidStoredAiSession(cursor.value)) {
          results.push(hydrateSessionFromStorage(sanitizeAiSessionRecord(cursor.value)));
        }
        cursor.continue();
      } else {
        resolve(sortAiSessions(results));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list AI sessions.'));
  });
}

export function idbGetAiSession(db: IDBDatabase, id: string): Promise<AiSessionRecord | null> {
  if (!db.objectStoreNames.contains(AI_SESSIONS_STORE_NAME)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AI_SESSIONS_STORE_NAME, 'readonly');
    const store = tx.objectStore(AI_SESSIONS_STORE_NAME);
    const req = store.get(id);

    req.onsuccess = () => {
      resolve(
        isValidStoredAiSession(req.result)
          ? hydrateSessionFromStorage(sanitizeAiSessionRecord(req.result))
          : null
      );
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read AI session.'));
  });
}

export function idbBulkPutAiSessions(
  db: IDBDatabase,
  sessions: readonly AiSessionRecord[]
): Promise<AiSessionRecord[]> {
  if (sessions.length === 0) return Promise.resolve([]);
  const compacted = sessions.map((session) =>
    compactSessionForStorage(sanitizeAiSessionRecord(session))
  );
  const hydrated = compacted.map((session) => hydrateSessionFromStorage(session));

  return new Promise((resolve, reject) => {
    const tx = db.transaction(AI_SESSIONS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(AI_SESSIONS_STORE_NAME);
    for (const session of compacted) {
      store.put(session);
    }

    tx.oncomplete = () => resolve(hydrated);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to persist AI sessions.'));
    tx.onabort = () => reject(tx.error ?? new Error('AI sessions bulk save transaction aborted.'));
  });
}

export function idbPutAiSessionAndPrune(
  db: IDBDatabase,
  session: AiSessionRecord,
  pruneIds: readonly string[]
): Promise<AiSessionRecord> {
  const compacted = compactSessionForStorage(sanitizeAiSessionRecord(session));
  const hydrated = hydrateSessionFromStorage(compacted);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AI_SESSIONS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(AI_SESSIONS_STORE_NAME);
    store.put(compacted);
    for (const id of pruneIds) {
      if (id !== compacted.id) {
        store.delete(id);
      }
    }

    tx.oncomplete = () => resolve(hydrated);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save AI session.'));
    tx.onabort = () => reject(tx.error ?? new Error('AI session save transaction aborted.'));
  });
}

export function idbUpdateAiSessionMeta(
  db: IDBDatabase,
  id: string,
  patch: {title?: string; pinned?: boolean}
): Promise<AiSessionRecord | null> {
  if (!db.objectStoreNames.contains(AI_SESSIONS_STORE_NAME)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AI_SESSIONS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(AI_SESSIONS_STORE_NAME);
    const req = store.get(id);
    let updated: AiSessionRecord | null = null;

    req.onsuccess = () => {
      if (!isValidStoredAiSession(req.result)) {
        return;
      }
      const existing = sanitizeAiSessionRecord(req.result);
      const trimmedTitle = patch.title !== undefined ? patch.title.trim() : undefined;
      const next: AiSessionRecord = sanitizeAiSessionRecord({
        ...existing,
        ...(trimmedTitle && trimmedTitle.length > 0
          ? {title: trimmedTitle, titleIsCustom: true}
          : {}),
        ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
      });
      if (patch.pinned === false) {
        delete next.pinned;
      }
      const compacted = compactSessionForStorage(next);
      updated = hydrateSessionFromStorage(compacted);
      store.put(compacted);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to update AI session.'));
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to update AI session.'));
    tx.onabort = () => reject(tx.error ?? new Error('AI session update transaction aborted.'));
  });
}

export function idbDeleteAiSession(db: IDBDatabase, id: string): Promise<void> {
  if (!db.objectStoreNames.contains(AI_SESSIONS_STORE_NAME)) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AI_SESSIONS_STORE_NAME, 'readwrite');
    tx.objectStore(AI_SESSIONS_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete AI session.'));
    tx.onabort = () => reject(tx.error ?? new Error('AI session delete transaction aborted.'));
  });
}

export function idbBulkDeleteAiSessions(
  db: IDBDatabase,
  ids: readonly string[]
): Promise<void> {
  if (ids.length === 0 || !db.objectStoreNames.contains(AI_SESSIONS_STORE_NAME)) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AI_SESSIONS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(AI_SESSIONS_STORE_NAME);
    for (const id of ids) {
      const cleanId = id.trim();
      if (cleanId) {
        store.delete(cleanId);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete AI sessions.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('AI sessions bulk delete transaction aborted.'));
  });
}

export function idbListReferenceAssets(db: IDBDatabase): Promise<ReferenceAssetRecord[]> {
  if (!db.objectStoreNames.contains(REFERENCE_ASSETS_STORE_NAME)) {
    return Promise.resolve([]);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REFERENCE_ASSETS_STORE_NAME, 'readonly');
    const store = tx.objectStore(REFERENCE_ASSETS_STORE_NAME);
    const index = store.index(REFERENCE_ASSETS_UPDATED_AT_INDEX);
    const req = index.openCursor(null, 'prev');
    const results: ReferenceAssetRecord[] = [];

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (isValidStoredReferenceAsset(cursor.value)) {
          results.push(sanitizeReferenceAssetRecord(cursor.value));
        }
        cursor.continue();
      } else {
        resolve(sortReferenceAssets(results));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list reference assets.'));
  });
}

export function idbGetReferenceAsset(
  db: IDBDatabase,
  id: string
): Promise<ReferenceAssetRecord | null> {
  if (!db.objectStoreNames.contains(REFERENCE_ASSETS_STORE_NAME)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REFERENCE_ASSETS_STORE_NAME, 'readonly');
    const store = tx.objectStore(REFERENCE_ASSETS_STORE_NAME);
    const req = store.get(id);

    req.onsuccess = () => {
      resolve(
        isValidStoredReferenceAsset(req.result) ? sanitizeReferenceAssetRecord(req.result) : null
      );
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read reference asset.'));
  });
}

export function idbGetReferenceAssetByHash(
  db: IDBDatabase,
  contentHash: string
): Promise<ReferenceAssetRecord | null> {
  if (!db.objectStoreNames.contains(REFERENCE_ASSETS_STORE_NAME)) {
    return Promise.resolve(null);
  }
  const cleanHash = normalizeAssetHash(contentHash);
  if (!cleanHash) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(REFERENCE_ASSETS_STORE_NAME, 'readonly');
    const store = tx.objectStore(REFERENCE_ASSETS_STORE_NAME);
    const index = store.index(REFERENCE_ASSETS_HASH_INDEX);
    const req = index.get(cleanHash);

    req.onsuccess = () => {
      resolve(
        isValidStoredReferenceAsset(req.result) ? sanitizeReferenceAssetRecord(req.result) : null
      );
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to look up reference asset by hash.'));
  });
}

/**
 * Atomically checks the unique `contentHash` index and either returns the existing asset
 * (`status: 'duplicate'`) or stores the new asset (`status: 'created'`) in one transaction.
 */
export function idbSaveReferenceAssetDedup(
  db: IDBDatabase,
  candidate: ReferenceAssetRecord
): Promise<SaveReferenceAssetResult> {
  const clean = sanitizeReferenceAssetRecord(candidate);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REFERENCE_ASSETS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(REFERENCE_ASSETS_STORE_NAME);
    const hashIndex = store.index(REFERENCE_ASSETS_HASH_INDEX);
    const lookupReq = hashIndex.get(clean.contentHash);
    let outcome: SaveReferenceAssetResult = {asset: clean, status: 'created'};

    lookupReq.onsuccess = () => {
      if (isValidStoredReferenceAsset(lookupReq.result)) {
        outcome = {
          asset: sanitizeReferenceAssetRecord(lookupReq.result),
          status: 'duplicate',
        };
        return;
      }
      store.put(clean);
    };
    lookupReq.onerror = () =>
      reject(lookupReq.error ?? new Error('Failed to check reference asset hash.'));

    tx.oncomplete = () => resolve(outcome);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save reference asset.'));
    tx.onabort = () => reject(tx.error ?? new Error('Reference asset save transaction aborted.'));
  });
}

export function idbUpdateReferenceAssetMeta(
  db: IDBDatabase,
  id: string,
  patch: {label?: string; tags?: readonly string[]; pinned?: boolean}
): Promise<ReferenceAssetRecord | null> {
  if (!db.objectStoreNames.contains(REFERENCE_ASSETS_STORE_NAME)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REFERENCE_ASSETS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(REFERENCE_ASSETS_STORE_NAME);
    const req = store.get(id);
    let updated: ReferenceAssetRecord | null = null;

    req.onsuccess = () => {
      if (!isValidStoredReferenceAsset(req.result)) {
        return;
      }
      const existing = sanitizeReferenceAssetRecord(req.result);
      const nextLabel = patch.label !== undefined ? patch.label.trim() || existing.label : existing.label;
      const nextTags = patch.tags !== undefined ? normalizeScriptTags(patch.tags) : existing.tags;
      const nextPinned = patch.pinned !== undefined ? patch.pinned : existing.pinned;
      const hasMetaEdit = patch.label !== undefined || patch.tags !== undefined;
      const next: ReferenceAssetRecord = sanitizeReferenceAssetRecord({
        ...existing,
        label: nextLabel,
        tags: nextTags,
        ...(nextPinned ? {pinned: true} : {pinned: undefined}),
        updatedAt: hasMetaEdit ? Math.max(Date.now(), existing.updatedAt + 1) : existing.updatedAt,
      });
      if (!nextPinned) {
        delete next.pinned;
      }
      updated = next;
      store.put(next);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to update reference asset.'));
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to update reference asset.'));
    tx.onabort = () => reject(tx.error ?? new Error('Reference asset update transaction aborted.'));
  });
}

export function idbDeleteReferenceAsset(db: IDBDatabase, id: string): Promise<void> {
  if (!db.objectStoreNames.contains(REFERENCE_ASSETS_STORE_NAME)) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REFERENCE_ASSETS_STORE_NAME, 'readwrite');
    tx.objectStore(REFERENCE_ASSETS_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete reference asset.'));
    tx.onabort = () => reject(tx.error ?? new Error('Reference asset delete transaction aborted.'));
  });
}

export function idbBulkDeleteReferenceAssets(
  db: IDBDatabase,
  ids: readonly string[]
): Promise<void> {
  if (ids.length === 0 || !db.objectStoreNames.contains(REFERENCE_ASSETS_STORE_NAME)) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REFERENCE_ASSETS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(REFERENCE_ASSETS_STORE_NAME);
    for (const id of ids) {
      const cleanId = id.trim();
      if (cleanId) {
        store.delete(cleanId);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete reference assets.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Reference assets bulk delete transaction aborted.'));
  });
}

export function idbListPromptExportHistory(
  db: IDBDatabase
): Promise<PromptExportHistoryRecord[]> {
  if (!db.objectStoreNames.contains(PROMPT_EXPORT_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing promptExportHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROMPT_EXPORT_HISTORY_STORE_NAME, 'readonly');
    const store = tx.objectStore(PROMPT_EXPORT_HISTORY_STORE_NAME);
    const index = store.index(PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX);
    const req = index.openCursor(null, 'prev');
    const results: PromptExportHistoryRecord[] = [];

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (isValidStoredPromptExportHistory(cursor.value)) {
          results.push(sanitizePromptExportHistoryRecord(cursor.value));
        }
        cursor.continue();
      } else {
        resolve(sortPromptExportHistory(results));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list prompt export history.'));
  });
}

export function idbPutPromptExportHistoryAndPrune(
  db: IDBDatabase,
  record: PromptExportHistoryRecord,
  pruneIds: readonly string[]
): Promise<PromptExportHistoryRecord> {
  if (!db.objectStoreNames.contains(PROMPT_EXPORT_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing promptExportHistory object store.'));
  }
  const clean = sanitizePromptExportHistoryRecord(record);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROMPT_EXPORT_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(PROMPT_EXPORT_HISTORY_STORE_NAME);
    store.put(clean);
    for (const pruneId of pruneIds) {
      if (pruneId !== clean.id) {
        store.delete(pruneId);
      }
    }
    tx.oncomplete = () => resolve(clean);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save prompt export run.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Prompt export run save transaction aborted.'));
  });
}

export function idbBulkPutPromptExportHistory(
  db: IDBDatabase,
  records: readonly PromptExportHistoryRecord[]
): Promise<PromptExportHistoryRecord[]> {
  if (records.length === 0) {
    return Promise.resolve([]);
  }
  if (!db.objectStoreNames.contains(PROMPT_EXPORT_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing promptExportHistory object store.'));
  }
  const cleanList = records.map(sanitizePromptExportHistoryRecord);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROMPT_EXPORT_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(PROMPT_EXPORT_HISTORY_STORE_NAME);
    for (const item of cleanList) {
      store.put(item);
    }
    tx.oncomplete = () => resolve(cleanList);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save prompt export runs.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Prompt export history bulk save transaction aborted.'));
  });
}

export function idbUpdatePromptExportHistoryMeta(
  db: IDBDatabase,
  id: string,
  patch: {pinned?: boolean}
): Promise<PromptExportHistoryRecord | null> {
  if (!db.objectStoreNames.contains(PROMPT_EXPORT_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing promptExportHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROMPT_EXPORT_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(PROMPT_EXPORT_HISTORY_STORE_NAME);
    const req = store.get(id);
    let updated: PromptExportHistoryRecord | null = null;

    req.onsuccess = () => {
      if (!isValidStoredPromptExportHistory(req.result)) {
        return;
      }
      const existing = sanitizePromptExportHistoryRecord(req.result);
      const next = sanitizePromptExportHistoryRecord({
        ...existing,
        ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
      });
      if (patch.pinned === false) {
        delete next.pinned;
      }
      updated = next;
      store.put(next);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to update prompt export run.'));
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to update prompt export run.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Prompt export run update transaction aborted.'));
  });
}

export function idbDeletePromptExportHistoryRun(db: IDBDatabase, id: string): Promise<void> {
  if (!db.objectStoreNames.contains(PROMPT_EXPORT_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing promptExportHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROMPT_EXPORT_HISTORY_STORE_NAME, 'readwrite');
    tx.objectStore(PROMPT_EXPORT_HISTORY_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete prompt export run.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Prompt export run delete transaction aborted.'));
  });
}

export function idbClearUnpinnedPromptExportHistory(db: IDBDatabase): Promise<number> {
  if (!db.objectStoreNames.contains(PROMPT_EXPORT_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing promptExportHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROMPT_EXPORT_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(PROMPT_EXPORT_HISTORY_STORE_NAME);
    const req = store.openCursor();
    let deletedCount = 0;

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const val = cursor.value as {pinned?: unknown} | undefined;
        if (val?.pinned !== true) {
          cursor.delete();
          deletedCount += 1;
        }
        cursor.continue();
      }
    };
    req.onerror = () =>
      reject(req.error ?? new Error('Failed to clear unpinned prompt export history.'));
    tx.oncomplete = () => resolve(deletedCount);
    tx.onerror = () =>
      reject(tx.error ?? new Error('Failed to clear unpinned prompt export history.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Clear unpinned prompt export history transaction aborted.'));
  });
}

export function idbListEvalHistory(db: IDBDatabase): Promise<EvalHistoryRecord[]> {
  if (!db.objectStoreNames.contains(EVAL_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing evalHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVAL_HISTORY_STORE_NAME, 'readonly');
    const store = tx.objectStore(EVAL_HISTORY_STORE_NAME);
    const index = store.index(EVAL_HISTORY_CREATED_AT_INDEX);
    const req = index.openCursor(null, 'prev');
    const results: EvalHistoryRecord[] = [];

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (isValidStoredEvalHistory(cursor.value)) {
          results.push(sanitizeEvalHistoryRecord(cursor.value));
        }
        cursor.continue();
      } else {
        resolve(sortEvalHistory(results));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list eval history.'));
  });
}

export function idbPutEvalHistoryAndPrune(
  db: IDBDatabase,
  record: EvalHistoryRecord,
  pruneIds: readonly string[]
): Promise<EvalHistoryRecord> {
  if (!db.objectStoreNames.contains(EVAL_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing evalHistory object store.'));
  }
  const clean = sanitizeEvalHistoryRecord(record);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVAL_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(EVAL_HISTORY_STORE_NAME);
    store.put(clean);
    for (const pruneId of pruneIds) {
      if (pruneId !== clean.id) {
        store.delete(pruneId);
      }
    }
    tx.oncomplete = () => resolve(clean);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save eval run.'));
    tx.onabort = () => reject(tx.error ?? new Error('Eval run save transaction aborted.'));
  });
}

export function idbBulkPutEvalHistory(
  db: IDBDatabase,
  records: readonly EvalHistoryRecord[]
): Promise<EvalHistoryRecord[]> {
  if (records.length === 0) {
    return Promise.resolve([]);
  }
  if (!db.objectStoreNames.contains(EVAL_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing evalHistory object store.'));
  }
  const cleanList = records.map(sanitizeEvalHistoryRecord);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVAL_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(EVAL_HISTORY_STORE_NAME);
    for (const item of cleanList) {
      store.put(item);
    }
    tx.oncomplete = () => resolve(cleanList);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save eval history runs.'));
    tx.onabort = () => reject(tx.error ?? new Error('Eval history bulk save transaction aborted.'));
  });
}

export function idbUpdateEvalHistoryMeta(
  db: IDBDatabase,
  id: string,
  patch: {pinned?: boolean; takeLabel?: string}
): Promise<EvalHistoryRecord | null> {
  if (!db.objectStoreNames.contains(EVAL_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing evalHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVAL_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(EVAL_HISTORY_STORE_NAME);
    const req = store.get(id);
    let updated: EvalHistoryRecord | null = null;

    req.onsuccess = () => {
      if (!isValidStoredEvalHistory(req.result)) {
        return;
      }
      const existing = sanitizeEvalHistoryRecord(req.result);
      const next = sanitizeEvalHistoryRecord({
        ...existing,
        ...(patch.pinned !== undefined ? {pinned: patch.pinned} : {}),
        ...(patch.takeLabel !== undefined ? {takeLabel: patch.takeLabel} : {}),
      });
      if (patch.pinned === false) {
        delete next.pinned;
      }
      updated = next;
      store.put(next);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to update eval run.'));
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to update eval run.'));
    tx.onabort = () => reject(tx.error ?? new Error('Eval run update transaction aborted.'));
  });
}

export function idbDeleteEvalHistoryRun(db: IDBDatabase, id: string): Promise<void> {
  if (!db.objectStoreNames.contains(EVAL_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing evalHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVAL_HISTORY_STORE_NAME, 'readwrite');
    tx.objectStore(EVAL_HISTORY_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete eval run.'));
    tx.onabort = () => reject(tx.error ?? new Error('Eval run delete transaction aborted.'));
  });
}

export function idbClearUnpinnedEvalHistory(db: IDBDatabase): Promise<number> {
  if (!db.objectStoreNames.contains(EVAL_HISTORY_STORE_NAME)) {
    return Promise.reject(new Error('Missing evalHistory object store.'));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVAL_HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(EVAL_HISTORY_STORE_NAME);
    const req = store.openCursor();
    let deletedCount = 0;

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const val = cursor.value as {pinned?: unknown} | undefined;
        if (val?.pinned !== true) {
          cursor.delete();
          deletedCount += 1;
        }
        cursor.continue();
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to clear unpinned eval history.'));
    tx.oncomplete = () => resolve(deletedCount);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear unpinned eval history.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Clear unpinned eval history transaction aborted.'));
  });
}
