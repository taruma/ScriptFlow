import type {BundledExample} from '../../data/examples/index.ts';
import type {AiSessionRecord} from '../ai/sessionStore.ts';
import type {EvalHistoryRecord} from '../evalHistory.ts';
import type {PromptExportHistoryRecord} from '../promptExportHistory.ts';
import type {ScriptSnapshot, SnapshotTrigger} from '../scriptSnapshots.ts';

export const SCRIPT_LIBRARY_DB_NAME = 'auteur-script-library-v1';
export const SCRIPT_LIBRARY_DB_VERSION = 6;
export const SCRIPT_LIBRARY_STORE_NAME = 'scripts';
export const SCRIPT_LIBRARY_UPDATED_AT_INDEX = 'updatedAt';
export const SCRIPT_SNAPSHOTS_STORE_NAME = 'snapshots';
export const SCRIPT_SNAPSHOTS_SCRIPT_ID_INDEX = 'scriptId';
export const AI_SESSIONS_STORE_NAME = 'aiSessions';
export const AI_SESSIONS_UPDATED_AT_INDEX = 'updatedAt';
export const AI_SESSIONS_SCRIPT_KEY_INDEX = 'scriptSessionKey';
export const REFERENCE_ASSETS_STORE_NAME = 'referenceAssets';
export const REFERENCE_ASSETS_UPDATED_AT_INDEX = 'updatedAt';
export const REFERENCE_ASSETS_HASH_INDEX = 'contentHash';
export const PROMPT_EXPORT_HISTORY_STORE_NAME = 'promptExportHistory';
export const PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX = 'createdAt';
export const PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX = 'scriptSessionKey';
export const EVAL_HISTORY_STORE_NAME = 'evalHistory';
export const EVAL_HISTORY_CREATED_AT_INDEX = 'createdAt';
export const EVAL_HISTORY_SCRIPT_KEY_INDEX = 'scriptSessionKey';

export interface SaveSnapshotInput {
  scriptId: string;
  trigger: SnapshotTrigger;
  label: string;
  rawText: string;
  pinned?: boolean;
  createdAt?: number;
  id?: string;
  maxAuto?: number;
  skipIfUnchanged?: boolean;
}

export interface ScriptRecord {
  id: string;
  title: string;
  rawText: string;
  createdAt: number;
  updatedAt: number;
  forkedFromId?: string;
  branchNote?: string;
  pinned?: boolean;
  archived?: boolean;
  folder?: string;
  tags?: string[];
}

export interface ReferenceAssetRecord {
  id: string;
  contentHash: string;
  label: string;
  tags: string[];
  pinned?: boolean;
  mimeType: string;
  fileName?: string;
  width: number;
  height: number;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
  updatedAt: number;
}

export interface SaveReferenceAssetInput {
  id?: string;
  contentHash: string;
  label: string;
  tags?: readonly string[];
  pinned?: boolean;
  mimeType: string;
  fileName?: string;
  width: number;
  height: number;
  sizeBytes?: number;
  blob: Blob;
  createdAt?: number;
  updatedAt?: number;
}

export interface SaveReferenceAssetResult {
  asset: ReferenceAssetRecord;
  status: 'created' | 'duplicate';
}

export interface LegacyLocalStorageAdapter {
  readSavedScript: () => string | null;
  writeSavedScript: (rawText: string) => void;
  readSavedTitle: () => string | null;
  writeSavedTitle: (title: string) => void;
  readActiveScriptId: () => string | null;
  writeActiveScriptId: (id: string | null) => void;
  readMigratedFlag: () => boolean;
  writeMigratedFlag: (migrated: boolean) => void;
}

export interface LegacyMigrationOptions {
  /** Bundled examples checked so unmodified starter scripts point to the example rather than duplicating it. Pass [] to force migration. */
  bundledExamples?: readonly Pick<BundledExample, 'id' | 'title' | 'content'>[];
  /** Default title when legacy script has no saved title. */
  defaultTitle?: string;
  /** Injectable storage adapter (defaults to browser localStorage helpers). */
  legacyStorage?: LegacyLocalStorageAdapter;
  /** Injectable clock (defaults to Date.now). */
  now?: () => number;
  /** Injectable ID generator (defaults to createScriptId). */
  generateId?: () => string;
}

export type LegacyMigrationStatus =
  | 'already-migrated'
  | 'nothing-to-migrate'
  | 'matched-bundled'
  | 'migrated';

export interface LegacyMigrationResult {
  status: LegacyMigrationStatus;
  migratedRecord: ScriptRecord | null;
  activeScriptId: string | null;
}

export interface FallbackReconcileResult {
  mergedScripts: number;
  mergedSnapshots: number;
  mergedAiSessions: number;
}

export interface ScriptLibraryStore {
  readonly backend: 'indexeddb' | 'fallback';
  get(id: string): Promise<ScriptRecord | null>;
  list(): Promise<ScriptRecord[]>;
  put(record: ScriptRecord): Promise<ScriptRecord>;
  bulkPut(records: readonly ScriptRecord[]): Promise<ScriptRecord[]>;
  delete(id: string): Promise<void>;
  bulkDelete(ids: readonly string[]): Promise<void>;
  clearAll(): Promise<void>;
  listSnapshots(scriptId: string): Promise<ScriptSnapshot[]>;
  listAllSnapshots(): Promise<ScriptSnapshot[]>;
  saveSnapshot(input: SaveSnapshotInput): Promise<ScriptSnapshot | null>;
  updateSnapshot(
    id: string,
    patch: {label?: string; pinned?: boolean}
  ): Promise<ScriptSnapshot | null>;
  deleteSnapshot(id: string): Promise<void>;
  clearSnapshotsForScript(scriptId: string): Promise<void>;
  subscribeSnapshots(listener: () => void): () => void;
  listAiSessions(): Promise<AiSessionRecord[]>;
  getAiSession(id: string): Promise<AiSessionRecord | null>;
  saveAiSession(
    record: AiSessionRecord,
    options?: {maxAuto?: number}
  ): Promise<AiSessionRecord>;
  bulkPutAiSessions(records: readonly AiSessionRecord[]): Promise<AiSessionRecord[]>;
  updateAiSessionMeta(
    id: string,
    patch: {title?: string; pinned?: boolean}
  ): Promise<AiSessionRecord | null>;
  deleteAiSession(id: string): Promise<void>;
  bulkDeleteAiSessions(ids: readonly string[]): Promise<void>;
  listReferenceAssets(): Promise<ReferenceAssetRecord[]>;
  getReferenceAsset(id: string): Promise<ReferenceAssetRecord | null>;
  getReferenceAssetByHash(contentHash: string): Promise<ReferenceAssetRecord | null>;
  saveReferenceAsset(input: SaveReferenceAssetInput): Promise<SaveReferenceAssetResult>;
  updateReferenceAssetMeta(
    id: string,
    patch: {label?: string; tags?: readonly string[]; pinned?: boolean}
  ): Promise<ReferenceAssetRecord | null>;
  deleteReferenceAsset(id: string): Promise<void>;
  bulkDeleteReferenceAssets(ids: readonly string[]): Promise<void>;
  listPromptExportHistory(): Promise<PromptExportHistoryRecord[]>;
  savePromptExportHistoryRun(
    record: PromptExportHistoryRecord,
    options?: {maxAuto?: number}
  ): Promise<PromptExportHistoryRecord>;
  updatePromptExportHistoryMeta(
    id: string,
    patch: {pinned?: boolean}
  ): Promise<PromptExportHistoryRecord | null>;
  deletePromptExportHistoryRun(id: string): Promise<void>;
  clearUnpinnedPromptExportHistory(): Promise<number>;
  listEvalHistory(): Promise<EvalHistoryRecord[]>;
  saveEvalHistoryRun(
    record: EvalHistoryRecord,
    options?: {maxAuto?: number}
  ): Promise<EvalHistoryRecord>;
  bulkPutEvalHistory(records: readonly EvalHistoryRecord[]): Promise<EvalHistoryRecord[]>;
  updateEvalHistoryMeta(
    id: string,
    patch: {pinned?: boolean; takeLabel?: string}
  ): Promise<EvalHistoryRecord | null>;
  deleteEvalHistoryRun(id: string): Promise<void>;
  clearUnpinnedEvalHistory(): Promise<number>;
  reconcileFallbackStorage(): Promise<FallbackReconcileResult>;
  migrateFromLegacyLocalStorage(options?: LegacyMigrationOptions): Promise<LegacyMigrationResult>;
}

export interface CreateScriptLibraryStoreOptions {
  dbName?: string;
  /** Optional custom IndexedDB factory; pass null to force the graceful fallback backend. */
  indexedDB?: IDBFactory | null;
  /** Optional key for localStorage fallback persistence; pass null for pure in-memory fallback. */
  fallbackStorageKey?: string | null;
}
