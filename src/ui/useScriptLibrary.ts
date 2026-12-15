import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type RefObject,
} from 'react';
import {
  breakHistoryCoalescing,
  canRedoDocument,
  canUndoDocument,
  commitDocumentHistory,
  createDocumentHistory,
  redoDocumentHistory,
  undoDocumentHistory,
  type DocumentHistoryState,
  type HistoryCommitOptions,
  type LintRuleOverrides,
} from '../core/index.ts';
import type {ConfirmDialogRequest} from '../components/ConfirmDialog.tsx';
import {getBundledExampleById, type BundledExample} from '../data/examples/index.ts';
import {BLANK_SCRIPT_TEMPLATE, DEFAULT_PRESET} from '../data/presets.ts';
import {APP_META, UI_LABELS} from './labels.ts';
import {
  createScriptId,
  scriptLibraryDb,
  sortScriptRecords,
  type ScriptRecord,
} from './scriptLibraryDb.ts';
import {
  applyBulkArchiveUpdate,
  applyBulkFolderUpdate,
  applyBulkPinUpdate,
  applyBulkTagUpdate,
  applyFolderRename,
  buildDuplicatedScriptRecord,
  collectConnectedFamilyIds,
  createCopyTitle,
  loadFolderStyles,
  mergeFolderStyleMaps,
  planFolderRename,
  planSingleArchiveAction,
  renameFolderStyleInMap,
  repairLineageOnDelete,
  saveFolderStyles,
  setFolderStyleInMap,
  type ActiveScriptRef,
  type FolderStyle,
  type FolderStyleMap,
  type ReadOnlyReason,
} from './scriptLibraryView.ts';
import type {ScriptSnapshot, SnapshotTrigger} from './scriptSnapshots.ts';
import type {AnalyzedBackupScriptItem} from './scriptFileIO.ts';
import {mirrorActiveScriptToLocalStorage} from './scriptStorage.ts';
import {
  useLibraryFileIO,
  type SingleScriptImportCommitOptions,
} from './library/useLibraryFileIO.ts';
import {
  pruneUntouchedBlankIfUnused,
  reconcileHydratedScript,
  resolveInitialEditorState,
  upsertSortedScript,
  useLibraryPersistence,
  type HydratedScriptResolution,
  type HydrationMirrorState,
  type InitialEditorState,
  type PersistCurrentCustomOverride,
  type PruneUntouchedBlankOptions,
  type ReconcileHydratedScriptOptions,
} from './library/useLibraryPersistence.ts';
import {useLibrarySnapshots} from './library/useLibrarySnapshots.ts';

export {pruneUntouchedBlankIfUnused, reconcileHydratedScript, resolveInitialEditorState};
export type {
  HydratedScriptResolution,
  HydrationMirrorState,
  PersistCurrentCustomOverride,
  PruneUntouchedBlankOptions,
  ReconcileHydratedScriptOptions,
};

export interface UseScriptLibraryOptions {
  initialExampleId?: string | null;
  ruleOverrides?: LintRuleOverrides;
  onSwitchToLive: () => void;
  onRequestConfirm: (request: ConfirmDialogRequest) => void;
  onToast: (message: string) => void;
}

export interface UseScriptLibraryResult {
  isHydrated: boolean;
  history: DocumentHistoryState;
  rawText: string;
  canUndo: boolean;
  canRedo: boolean;
  activeScript: ActiveScriptRef;
  isActiveArchived: boolean;
  activeReadOnlyReason: Exclude<ReadOnlyReason, 'narrow'>;
  isReadOnly: boolean;
  sceneTitle: string;
  customScripts: ScriptRecord[];
  folderStyles: FolderStyleMap;
  activeSnapshotCount: number;
  importFileInputRef: RefObject<HTMLInputElement | null>;
  restoreBackupInputRef: RefObject<HTMLInputElement | null>;
  commitRawText: (
    updater: string | ((prev: string) => string),
    options?: Omit<HistoryCommitOptions, 'timestamp'>
  ) => void;
  handleTitleChange: (nextTitle: string) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  breakCoalescing: () => void;
  handleOpenCustomScript: (record: ScriptRecord) => Promise<void>;
  handleOpenExample: (example: BundledExample) => Promise<void>;
  handleOpenRemotePreview: (
    title: string,
    nextRawText: string,
    remoteId?: string
  ) => Promise<void>;
  handleForkExample: (example: BundledExample) => Promise<void>;
  handleForkCurrentExample: () => void;
  handleForkCurrentExampleWithContent: (
    nextRawText: string,
    options?: {
      title?: string;
      toastMessage?: string;
      snapshotMeta?: {
        trigger: 'ai_draft' | 'ai_patch' | 'ai_fix';
        beforeLabel: string;
        afterLabel: string;
      };
    }
  ) => Promise<boolean>;
  handleCreateSnapshot: (options: {
    trigger: SnapshotTrigger;
    label: string;
    rawText?: string;
    scriptId?: string;
  }) => Promise<ScriptSnapshot | null>;
  handleSaveQuickSnapshot: () => Promise<ScriptSnapshot | null>;
  handleRestoreSnapshot: (snapshot: ScriptSnapshot) => Promise<boolean>;
  handleForkSnapshotAsNewScript: (snapshot: ScriptSnapshot) => Promise<ScriptRecord | null>;
  handleNewBlank: () => Promise<void>;
  handleDuplicateScript: (
    record: ScriptRecord,
    options?: {title?: string; branchNote?: string; suffix?: string; activate?: boolean}
  ) => Promise<ScriptRecord>;
  handleDuplicateActiveScript: (options?: {
    title?: string;
    branchNote?: string;
    suffix?: string;
  }) => Promise<ScriptRecord | null>;
  handleRenameScript: (record: ScriptRecord, nextTitle: string) => Promise<void>;
  handleTogglePinScript: (record: ScriptRecord) => Promise<void>;
  handleToggleArchiveScript: (record: ScriptRecord) => Promise<void>;
  handleUnarchiveActiveScript: () => Promise<void>;
  handleUpdateScriptMetadata: (
    record: ScriptRecord,
    patch: {folder?: string | null; tags?: string[]; branchNote?: string | null}
  ) => Promise<void>;
  handleUpdateActiveBranchNote: (nextBranchNote: string) => Promise<void>;
  handleBulkSetFolder: (
    records: readonly ScriptRecord[],
    folder: string | null
  ) => Promise<void>;
  handleBulkUpdateTag: (
    records: readonly ScriptRecord[],
    mode: 'add' | 'remove',
    tag: string
  ) => Promise<void>;
  handleBulkSetArchived: (
    records: readonly ScriptRecord[],
    archived: boolean
  ) => Promise<void>;
  handleBulkSetPinned: (
    records: readonly ScriptRecord[],
    pinned: boolean
  ) => Promise<void>;
  handleRenameFolder: (
    sourceFolder: string,
    nextFolder: string,
    onApplied?: (targetFolder: string) => void
  ) => Promise<void>;
  handleUpdateFolderStyle: (folderName: string, patch: Partial<FolderStyle>) => void;
  handleExportScriptTxt: (record: ScriptRecord) => Promise<void>;
  handleBulkExportScripts: (records: readonly ScriptRecord[]) => Promise<void>;
  handleRequestDeleteScript: (record: ScriptRecord) => void;
  handleRequestBulkDeleteScripts: (
    records: readonly ScriptRecord[],
    onDeleted?: () => void
  ) => void;
  handleRequestClearLibrary: (onCleared?: () => void) => void;
  handleDownloadCanonical: () => void;
  handleDownloadTagless: () => void;
  handleDownloadJsonEnvelope: () => void;
  handleBackupAll: () => Promise<void>;
  handleCommitSingleScriptImport: (options: SingleScriptImportCommitOptions) => Promise<void>;
  handleCommitLibraryBackupImport: (
    items: readonly AnalyzedBackupScriptItem[],
    selectedIds: ReadonlySet<string>,
    backupFolderStyles?: FolderStyleMap
  ) => Promise<void>;
  handleTriggerImportFile: () => void;
  handleTriggerRestoreBackup: () => void;
  handleImportFileChange: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleRestoreBackupChange: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  flushPendingSave: (override?: PersistCurrentCustomOverride) => Promise<ScriptRecord | null>;
}

/**
 * Cohesive Script Library & File I/O lifecycle hook:
 * - One-time legacy localStorage migration & IndexedDB hydration
 * - Debounced autosave with synchronous flush on visibilitychange (hidden), pagehide, switch, backup, and unmount
 * - Immediate localStorage mirroring so ErrorBoundary crash recovery stays intact
 * - Document-level Undo/Redo history with clean reset on script switch, fork, import, or blank creation
 * - Read-only guard for bundled reference examples + explicit Fork to Edit
 * - Single-script downloads, smart import (.txt/.md/.json), and non-destructive full-library backup/restore
 */
export function useScriptLibrary({
  initialExampleId,
  ruleOverrides,
  onSwitchToLive,
  onRequestConfirm,
  onToast,
}: UseScriptLibraryOptions): UseScriptLibraryResult {
  const initialStateRef = useRef<InitialEditorState | null>(null);
  if (!initialStateRef.current) {
    initialStateRef.current = resolveInitialEditorState(initialExampleId);
  }
  const initial = initialStateRef.current;

  const [history, setHistory] = useState<DocumentHistoryState>(() =>
    createDocumentHistory(initial.rawText)
  );
  const rawText = history.present;
  const canUndo = canUndoDocument(history);
  const canRedo = canRedoDocument(history);

  const [activeScript, setActiveScript] = useState<ActiveScriptRef>(initial.activeScript);
  const [sceneTitle, setSceneTitle] = useState<string>(initial.title);
  const [customScripts, setCustomScripts] = useState<ScriptRecord[]>([]);
  const [folderStyles, setFolderStyles] = useState<FolderStyleMap>(() => loadFolderStyles());
  const [activeSnapshotCount, setActiveSnapshotCount] = useState<number>(0);

  const activeCustomRecord =
    activeScript.kind === 'custom'
      ? customScripts.find((record) => record.id === activeScript.id)
      : undefined;
  const isActiveArchived = activeCustomRecord?.archived === true;
  const activeReadOnlyReason: Exclude<ReadOnlyReason, 'narrow'> =
    activeScript.kind === 'example'
      ? 'example'
      : activeScript.kind === 'remote'
        ? 'remote'
        : isActiveArchived
          ? 'archived'
          : 'none';
  const isReadOnly = activeReadOnlyReason !== 'none';

  // Refs for synchronous access inside debounced autosave, flush events, and read-only guards
  const activeScriptRef = useRef<ActiveScriptRef>(activeScript);
  const isActiveArchivedRef = useRef<boolean>(isActiveArchived);
  const rawTextRef = useRef<string>(rawText);
  const sceneTitleRef = useRef<string>(sceneTitle);
  const customScriptsRef = useRef<ScriptRecord[]>(customScripts);
  const folderStylesRef = useRef<FolderStyleMap>(folderStyles);

  activeScriptRef.current = activeScript;
  isActiveArchivedRef.current = isActiveArchived;
  rawTextRef.current = rawText;
  sceneTitleRef.current = sceneTitle;
  customScriptsRef.current = customScripts;
  folderStylesRef.current = folderStyles;

  const getFolderStyles = useCallback(() => folderStylesRef.current, []);

  const handleUpdateFolderStyle = useCallback(
    (folderName: string, patch: Partial<FolderStyle>) => {
      setFolderStyles((prev) => {
        const next = setFolderStyleInMap(prev, folderName, patch);
        folderStylesRef.current = next;
        saveFolderStyles(next);
        return next;
      });
    },
    []
  );

  const handleMergeFolderStyles = useCallback((incoming: FolderStyleMap) => {
    setFolderStyles((prev) => {
      const next = mergeFolderStyleMaps(prev, incoming);
      folderStylesRef.current = next;
      saveFolderStyles(next);
      return next;
    });
  }, []);

  const {
    isHydrated,
    activateCustomScript,
    activateExample,
    activateRemotePreview,
    persistCurrentCustomIfDirty,
    flushOrPruneBeforeSwitch,
    cancelPendingSave,
    markSavedSnapshot,
  } = useLibraryPersistence({
    initial,
    initialExampleId,
    activeScript,
    rawText,
    sceneTitle,
    activeScriptRef,
    rawTextRef,
    sceneTitleRef,
    customScriptsRef,
    setActiveScript,
    setHistory,
    setSceneTitle,
    setCustomScripts,
    onSwitchToLive,
  });

  // History & Title Mutations (read-only guarded for examples, remote previews, and archived scripts)
  const commitRawText = useCallback(
    (
      updater: string | ((prev: string) => string),
      options: Omit<HistoryCommitOptions, 'timestamp'> = {mode: 'checkpoint'}
    ) => {
      if (activeScriptRef.current.kind !== 'custom' || isActiveArchivedRef.current) return;
      setHistory((prev) => {
        const nextText = typeof updater === 'function' ? updater(prev.present) : updater;
        return commitDocumentHistory(prev, nextText, {
          ...options,
          timestamp: options.mode === 'coalesce' ? Date.now() : null,
        });
      });
    },
    []
  );

  const handleTitleChange = useCallback((nextTitle: string) => {
    if (activeScriptRef.current.kind !== 'custom' || isActiveArchivedRef.current) return;
    setSceneTitle(nextTitle);
  }, []);

  const handleUndo = useCallback(() => {
    if (activeScriptRef.current.kind !== 'custom' || isActiveArchivedRef.current) return;
    setHistory((prev) => undoDocumentHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    if (activeScriptRef.current.kind !== 'custom' || isActiveArchivedRef.current) return;
    setHistory((prev) => redoDocumentHistory(prev));
  }, []);

  const breakCoalescing = useCallback(() => {
    setHistory((prev) => breakHistoryCoalescing(prev));
  }, []);

  const {
    handleCreateSnapshot,
    handleSaveQuickSnapshot,
    handleRestoreSnapshot,
    handleForkSnapshotAsNewScript,
  } = useLibrarySnapshots({
    activeScriptRef,
    isActiveArchivedRef,
    rawTextRef,
    sceneTitleRef,
    customScriptsRef,
    setCustomScripts,
    commitRawText,
    persistCurrentCustomIfDirty,
    activateCustomScript,
    onToast,
  });

  useEffect(() => {
    if (!isHydrated || activeScript.kind !== 'custom') {
      setActiveSnapshotCount(0);
      return;
    }

    let cancelled = false;
    const refreshCount = () => {
      void scriptLibraryDb.listSnapshots(activeScript.id).then((items) => {
        if (!cancelled) {
          setActiveSnapshotCount(items.length);
        }
      });
    };

    refreshCount();
    const unsubscribe = scriptLibraryDb.subscribeSnapshots(refreshCount);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isHydrated, activeScript.kind, activeScript.id]);

  const {
    importFileInputRef,
    restoreBackupInputRef,
    handleExportScriptTxt,
    handleBulkExportScripts,
    handleDownloadCanonical,
    handleDownloadTagless,
    handleDownloadJsonEnvelope,
    handleBackupAll,
    handleCommitSingleScriptImport,
    handleCommitLibraryBackupImport,
    handleTriggerImportFile,
    handleTriggerRestoreBackup,
    handleImportFileChange,
    handleRestoreBackupChange,
  } = useLibraryFileIO({
    sceneTitle,
    rawText,
    ruleOverrides,
    activeScriptRef,
    isActiveArchivedRef,
    rawTextRef,
    sceneTitleRef,
    customScriptsRef,
    setCustomScripts,
    commitRawText,
    onTitleChange: handleTitleChange,
    onSwitchToLive,
    persistCurrentCustomIfDirty,
    flushOrPruneBeforeSwitch,
    activateCustomScript,
    getFolderStyles,
    onMergeFolderStyles: handleMergeFolderStyles,
    onToast,
  });

  // Script Library CRUD Actions
  const handleOpenCustomScript = useCallback(
    async (record: ScriptRecord) => {
      await flushOrPruneBeforeSwitch({nextTargetId: record.id});
      const latest = (await scriptLibraryDb.get(record.id)) ?? record;
      activateCustomScript(latest);
    },
    [flushOrPruneBeforeSwitch, activateCustomScript]
  );

  const handleOpenExample = useCallback(
    async (example: BundledExample) => {
      await flushOrPruneBeforeSwitch();
      activateExample(example);
    },
    [flushOrPruneBeforeSwitch, activateExample]
  );

  const handleOpenRemotePreview = useCallback(
    async (title: string, nextRawText: string, remoteId = 'remote-preview') => {
      await flushOrPruneBeforeSwitch();
      activateRemotePreview(title, nextRawText, remoteId, {switchToLive: true});
    },
    [flushOrPruneBeforeSwitch, activateRemotePreview]
  );

  const handleForkExample = useCallback(
    async (example: BundledExample) => {
      await flushOrPruneBeforeSwitch();
      const existingTitles = new Set(customScriptsRef.current.map((s) => s.title));
      const forked = buildDuplicatedScriptRecord({
        id: createScriptId('script'),
        sourceId: example.id,
        sourceTitle: example.title,
        rawText: example.content,
        existingTitles,
        now: Date.now(),
        folder: example.folder,
        tags: example.tags,
        suffix: 'Fork',
      });
      const saved = await scriptLibraryDb.put(forked);
      customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
      setCustomScripts((prev) => upsertSortedScript(prev, saved));
      activateCustomScript(saved);
      onToast(UI_LABELS.toasts.forkedExample(saved.title));
    },
    [flushOrPruneBeforeSwitch, activateCustomScript, onToast]
  );

  const handleForkCurrentExample = useCallback(() => {
    const current = activeScriptRef.current;
    if (current.kind === 'example') {
      const example = getBundledExampleById(current.id) ?? DEFAULT_PRESET;
      void handleForkExample(example);
      return;
    }
    if (current.kind === 'remote') {
      void (async () => {
        await persistCurrentCustomIfDirty();
        const existingTitles = new Set(customScriptsRef.current.map((s) => s.title));
        const forked = buildDuplicatedScriptRecord({
          id: createScriptId('script'),
          sourceId: current.id,
          sourceTitle: sceneTitleRef.current.trim() || APP_META.untitledScene,
          rawText: rawTextRef.current,
          existingTitles,
          now: Date.now(),
          suffix: 'Fork',
        });
        const saved = await scriptLibraryDb.put(forked);
        customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
        setCustomScripts((prev) => upsertSortedScript(prev, saved));
        activateCustomScript(saved);
        onToast(UI_LABELS.toasts.forkedExample(saved.title));
      })();
    }
  }, [handleForkExample, persistCurrentCustomIfDirty, activateCustomScript, onToast]);

  const handleForkCurrentExampleWithContent = useCallback(
    async (
      nextRawText: string,
      options?: {
        title?: string;
        toastMessage?: string;
        snapshotMeta?: {
          trigger: 'ai_draft' | 'ai_patch' | 'ai_fix';
          beforeLabel: string;
          afterLabel: string;
        };
      }
    ): Promise<boolean> => {
      const current = activeScriptRef.current;
      if (current.kind === 'custom') return false;
      await persistCurrentCustomIfDirty();

      const example =
        current.kind === 'example' ? (getBundledExampleById(current.id) ?? DEFAULT_PRESET) : null;
      const sourceId = example ? example.id : current.id;
      const sourceTitle = example
        ? example.title
        : sceneTitleRef.current.trim() || APP_META.untitledScene;
      const beforeContent = example ? example.content : rawTextRef.current;

      const existingTitles = new Set(customScriptsRef.current.map((s) => s.title));
      const requestedTitle = options?.title?.trim();

      const now = Date.now();
      const forked = buildDuplicatedScriptRecord({
        id: createScriptId('script'),
        sourceId,
        sourceTitle,
        rawText: nextRawText,
        existingTitles,
        now,
        folder: example?.folder,
        tags: example?.tags,
        explicitTitle: requestedTitle || undefined,
        suffix: requestedTitle ? 'Copy' : 'Fork',
      });
      const saved = await scriptLibraryDb.put(forked);
      customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
      setCustomScripts((prev) => upsertSortedScript(prev, saved));

      if (options?.snapshotMeta) {
        if (beforeContent.trim().length > 0 && beforeContent !== nextRawText) {
          await scriptLibraryDb.saveSnapshot({
            scriptId: saved.id,
            trigger: options.snapshotMeta.trigger,
            label: options.snapshotMeta.beforeLabel,
            rawText: beforeContent,
            createdAt: now,
          });
        }
        await scriptLibraryDb.saveSnapshot({
          scriptId: saved.id,
          trigger: options.snapshotMeta.trigger,
          label: options.snapshotMeta.afterLabel,
          rawText: nextRawText,
          createdAt: now + 1,
        });
      }

      cancelPendingSave();

      const nextRef: ActiveScriptRef = {kind: 'custom', id: saved.id};
      activeScriptRef.current = nextRef;
      rawTextRef.current = saved.rawText;
      sceneTitleRef.current = saved.title;
      markSavedSnapshot({
        id: saved.id,
        rawText: saved.rawText,
        title: saved.title,
      });

      setActiveScript(nextRef);
      setSceneTitle(saved.title);
      setHistory(() =>
        commitDocumentHistory(createDocumentHistory(beforeContent), saved.rawText, {
          mode: 'checkpoint',
          timestamp: null,
        })
      );
      mirrorActiveScriptToLocalStorage(saved.id, saved.rawText, saved.title, saved.updatedAt);
      onToast(options?.toastMessage ?? UI_LABELS.toasts.aiForkedAndApplied(saved.title));
      return true;
    },
    [persistCurrentCustomIfDirty, cancelPendingSave, markSavedSnapshot, onToast]
  );

  const handleNewBlank = useCallback(async () => {
    await flushOrPruneBeforeSwitch();
    const existingTitles = new Set(customScriptsRef.current.map((s) => s.title));
    const title = createCopyTitle(APP_META.untitledScene, existingTitles, 'Copy');
    const now = Date.now();
    const fresh: ScriptRecord = {
      id: createScriptId('script'),
      title,
      rawText: BLANK_SCRIPT_TEMPLATE,
      createdAt: now,
      updatedAt: now,
    };
    const saved = await scriptLibraryDb.put(fresh);
    customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
    setCustomScripts((prev) => upsertSortedScript(prev, saved));
    activateCustomScript(saved, {switchToLive: true});
    onToast(UI_LABELS.toasts.createdBlankScript);
  }, [flushOrPruneBeforeSwitch, activateCustomScript, onToast]);

  const handleDuplicateScript = useCallback(
    async (
      record: ScriptRecord,
      options?: {title?: string; branchNote?: string; suffix?: string; activate?: boolean}
    ): Promise<ScriptRecord> => {
      if (options?.activate) {
        await flushOrPruneBeforeSwitch({nextTargetId: record.id});
      } else {
        await persistCurrentCustomIfDirty();
      }
      const source = (await scriptLibraryDb.get(record.id)) ?? record;
      const existingTitles = new Set(customScriptsRef.current.map((s) => s.title));
      const duplicated = buildDuplicatedScriptRecord({
        id: createScriptId('script'),
        sourceId: source.id,
        sourceTitle: source.title,
        rawText: source.rawText,
        existingTitles,
        now: Date.now(),
        folder: source.folder,
        tags: source.tags,
        branchNote: options?.branchNote,
        explicitTitle: options?.title,
        suffix: options?.suffix ?? 'Branch',
      });
      const saved = await scriptLibraryDb.put(duplicated);
      customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
      setCustomScripts((prev) => upsertSortedScript(prev, saved));
      if (options?.activate) {
        activateCustomScript(saved);
      }
      onToast(UI_LABELS.toasts.branchedScript(saved.title));
      return saved;
    },
    [flushOrPruneBeforeSwitch, persistCurrentCustomIfDirty, activateCustomScript, onToast]
  );

  const handleDuplicateActiveScript = useCallback(
    async (options?: {
      title?: string;
      branchNote?: string;
      suffix?: string;
    }): Promise<ScriptRecord | null> => {
      await persistCurrentCustomIfDirty();
      const current = activeScriptRef.current;
      const existingTitles = new Set(customScriptsRef.current.map((s) => s.title));
      const currentCustom =
        current.kind === 'custom'
          ? customScriptsRef.current.find((item) => item.id === current.id)
          : undefined;
      const currentExample =
        current.kind === 'example'
          ? (getBundledExampleById(current.id) ?? DEFAULT_PRESET)
          : undefined;

      const duplicated = buildDuplicatedScriptRecord({
        id: createScriptId('script'),
        sourceId: current.id,
        sourceTitle:
          currentCustom?.title ??
          (sceneTitleRef.current.trim() || currentExample?.title || APP_META.untitledScene),
        rawText:
          current.kind === 'example' ? (currentExample?.content ?? rawTextRef.current) : rawTextRef.current,
        existingTitles,
        now: Date.now(),
        folder: currentCustom?.folder ?? currentExample?.folder,
        tags: currentCustom?.tags ?? currentExample?.tags,
        branchNote: options?.branchNote,
        explicitTitle: options?.title,
        suffix: options?.suffix ?? 'Branch',
      });
      const saved = await scriptLibraryDb.put(duplicated);
      customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
      setCustomScripts((prev) => upsertSortedScript(prev, saved));
      activateCustomScript(saved);
      onToast(UI_LABELS.toasts.branchedScript(saved.title));
      return saved;
    },
    [persistCurrentCustomIfDirty, activateCustomScript, onToast]
  );

  const handleRenameScript = useCallback(
    async (record: ScriptRecord, nextTitle: string) => {
      const cleaned = nextTitle.trim();
      if (!cleaned || cleaned === record.title) return;

      const isRenamingActive =
        activeScriptRef.current.kind === 'custom' && activeScriptRef.current.id === record.id;

      if (isRenamingActive) {
        cancelPendingSave();
      }

      const currentRaw = isRenamingActive
        ? rawTextRef.current
        : ((await scriptLibraryDb.get(record.id))?.rawText ?? record.rawText);

      const updated: ScriptRecord = {
        ...record,
        title: cleaned,
        rawText: currentRaw,
        updatedAt: Date.now(),
      };
      const saved = await scriptLibraryDb.put(updated);
      customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
      setCustomScripts((prev) => upsertSortedScript(prev, saved));

      if (isRenamingActive) {
        sceneTitleRef.current = saved.title;
        markSavedSnapshot({
          id: saved.id,
          rawText: saved.rawText,
          title: saved.title,
        });
        setSceneTitle(saved.title);
        mirrorActiveScriptToLocalStorage(saved.id, saved.rawText, saved.title, saved.updatedAt);
      }

      onToast(UI_LABELS.toasts.renamedScript(saved.title));
    },
    [cancelPendingSave, markSavedSnapshot, onToast]
  );

  const commitBulkRecordUpdates = useCallback(
    async (changedRecords: readonly ScriptRecord[]): Promise<ScriptRecord[]> => {
      if (changedRecords.length === 0) return [];
      const savedRecords = await scriptLibraryDb.bulkPut(changedRecords);
      const savedById = new Map(savedRecords.map((item) => [item.id, item]));
      const nextList = sortScriptRecords(
        customScriptsRef.current.map((item) => savedById.get(item.id) ?? item)
      );
      customScriptsRef.current = nextList;
      setCustomScripts(nextList);

      const current = activeScriptRef.current;
      if (current.kind === 'custom') {
        const savedActive = savedById.get(current.id);
        if (savedActive) {
          isActiveArchivedRef.current = savedActive.archived === true;
        }
      }
      return savedRecords;
    },
    []
  );

  const handleTogglePinScript = useCallback(
    async (record: ScriptRecord) => {
      await persistCurrentCustomIfDirty();
      const latest = customScriptsRef.current.find((item) => item.id === record.id) ?? record;
      const changed = applyBulkPinUpdate(
        customScriptsRef.current,
        new Set([latest.id]),
        !latest.pinned
      );
      await commitBulkRecordUpdates(changed);
    },
    [persistCurrentCustomIfDirty, commitBulkRecordUpdates]
  );

  const executeArchiveIds = useCallback(
    async (ids: readonly string[], nextArchived: boolean, singleTitle?: string) => {
      if (ids.length === 0) return;
      await persistCurrentCustomIfDirty();
      const changed = applyBulkArchiveUpdate(
        customScriptsRef.current,
        new Set(ids),
        nextArchived
      );
      if (changed.length === 0) return;
      const saved = await commitBulkRecordUpdates(changed);
      if (saved.length === 0) return;
      if (saved.length === 1 && singleTitle) {
        onToast(
          nextArchived
            ? UI_LABELS.toasts.archivedScript(singleTitle)
            : UI_LABELS.toasts.unarchivedScript(singleTitle)
        );
      } else {
        onToast(
          nextArchived
            ? UI_LABELS.toasts.bulkArchivedScripts(saved.length)
            : UI_LABELS.toasts.bulkUnarchivedScripts(saved.length)
        );
      }
    },
    [persistCurrentCustomIfDirty, commitBulkRecordUpdates, onToast]
  );

  const handleToggleArchiveScript = useCallback(
    async (record: ScriptRecord) => {
      await persistCurrentCustomIfDirty();
      const latest = customScriptsRef.current.find((item) => item.id === record.id) ?? record;
      const nextArchived = latest.archived !== true;
      const plan = planSingleArchiveAction(customScriptsRef.current, latest.id, nextArchived);

      if (plan.otherAffectedCount === 0) {
        await executeArchiveIds([latest.id], nextArchived, latest.title);
        return;
      }

      onRequestConfirm({
        title: nextArchived
          ? UI_LABELS.confirm.archiveFamilyTitle
          : UI_LABELS.confirm.unarchiveFamilyTitle,
        description: nextArchived
          ? UI_LABELS.confirm.archiveFamilyDesc(latest.title, plan.otherAffectedCount)
          : UI_LABELS.confirm.unarchiveFamilyDesc(latest.title, plan.otherAffectedCount),
        cancelLabel: UI_LABELS.confirm.cancel,
        tone: 'primary',
        icon: 'archive',
        secondaryAction: {
          label: nextArchived
            ? UI_LABELS.confirm.archiveScriptOnly
            : UI_LABELS.confirm.unarchiveScriptOnly,
          onConfirm: () => {
            void executeArchiveIds([latest.id], nextArchived, latest.title);
          },
        },
        confirmLabel: nextArchived
          ? UI_LABELS.confirm.archiveEntireFamily(plan.familyAffectedIds.length)
          : UI_LABELS.confirm.unarchiveEntireFamily(plan.familyAffectedIds.length),
        onConfirm: () => {
          void executeArchiveIds(plan.familyAffectedIds, nextArchived);
        },
      });
    },
    [persistCurrentCustomIfDirty, executeArchiveIds, onRequestConfirm]
  );

  const handleUnarchiveActiveScript = useCallback(async () => {
    const current = activeScriptRef.current;
    if (current.kind !== 'custom') return;
    const latest =
      customScriptsRef.current.find((item) => item.id === current.id) ??
      (await scriptLibraryDb.get(current.id));
    if (!latest || latest.archived !== true) return;

    const changed = applyBulkArchiveUpdate(customScriptsRef.current, new Set([latest.id]), false);
    const saved = await commitBulkRecordUpdates(changed);
    if (saved.length > 0) {
      onToast(UI_LABELS.toasts.unarchivedScript(latest.title));
    }
  }, [commitBulkRecordUpdates, onToast]);

  const handleBulkSetFolder = useCallback(
    async (records: readonly ScriptRecord[], folder: string | null) => {
      if (records.length === 0) return;
      await persistCurrentCustomIfDirty();
      const targetIds = new Set(records.map((r) => r.id));
      const changed = applyBulkFolderUpdate(customScriptsRef.current, targetIds, folder);
      if (changed.length === 0) return;
      await commitBulkRecordUpdates(changed);
      const cleanFolder = folder ? folder.trim().replace(/\s+/g, ' ') : null;
      onToast(UI_LABELS.toasts.bulkMovedToFolder(changed.length, cleanFolder || null));
    },
    [persistCurrentCustomIfDirty, commitBulkRecordUpdates, onToast]
  );

  const handleBulkUpdateTag = useCallback(
    async (records: readonly ScriptRecord[], mode: 'add' | 'remove', tag: string) => {
      if (records.length === 0) return;
      const cleanTag = tag
        .trim()
        .replace(/^#+/, '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
      if (!cleanTag) return;
      await persistCurrentCustomIfDirty();
      const targetIds = new Set(records.map((r) => r.id));
      const changed = applyBulkTagUpdate(customScriptsRef.current, targetIds, mode, cleanTag);
      if (changed.length === 0) return;
      await commitBulkRecordUpdates(changed);
      onToast(
        mode === 'add'
          ? UI_LABELS.toasts.bulkAddedTag(changed.length, cleanTag)
          : UI_LABELS.toasts.bulkRemovedTag(changed.length, cleanTag)
      );
    },
    [persistCurrentCustomIfDirty, commitBulkRecordUpdates, onToast]
  );

  const handleBulkSetArchived = useCallback(
    async (records: readonly ScriptRecord[], archived: boolean) => {
      if (records.length === 0) return;
      await persistCurrentCustomIfDirty();
      const targetIds = collectConnectedFamilyIds(
        customScriptsRef.current,
        new Set(records.map((r) => r.id))
      );
      const changed = applyBulkArchiveUpdate(customScriptsRef.current, targetIds, archived);
      if (changed.length === 0) return;
      await commitBulkRecordUpdates(changed);
      onToast(
        archived
          ? UI_LABELS.toasts.bulkArchivedScripts(changed.length)
          : UI_LABELS.toasts.bulkUnarchivedScripts(changed.length)
      );
    },
    [persistCurrentCustomIfDirty, commitBulkRecordUpdates, onToast]
  );

  const handleBulkSetPinned = useCallback(
    async (records: readonly ScriptRecord[], pinned: boolean) => {
      if (records.length === 0) return;
      await persistCurrentCustomIfDirty();
      const targetIds = new Set(records.map((r) => r.id));
      const changed = applyBulkPinUpdate(customScriptsRef.current, targetIds, pinned);
      if (changed.length === 0) return;
      await commitBulkRecordUpdates(changed);
      onToast(UI_LABELS.toasts.bulkPinnedScripts(changed.length, pinned));
    },
    [persistCurrentCustomIfDirty, commitBulkRecordUpdates, onToast]
  );

  const handleRenameFolder = useCallback(
    async (
      sourceFolder: string,
      nextFolder: string,
      onApplied?: (targetFolder: string) => void
    ) => {
      await persistCurrentCustomIfDirty();
      const plan = planFolderRename(customScriptsRef.current, sourceFolder, nextFolder);
      if (plan.kind === 'noop') return;

      const executeRename = async (isMerge: boolean) => {
        await persistCurrentCustomIfDirty();
        const changed = applyFolderRename(
          customScriptsRef.current,
          plan.sourceFolder,
          plan.targetFolder
        );
        if (changed.length === 0) return;
        await commitBulkRecordUpdates(changed);
        setFolderStyles((prev) => {
          const next = renameFolderStyleInMap(prev, plan.sourceFolder, plan.targetFolder);
          folderStylesRef.current = next;
          saveFolderStyles(next);
          return next;
        });
        onApplied?.(plan.targetFolder);
        onToast(
          isMerge
            ? UI_LABELS.toasts.mergedFolder(plan.sourceFolder, plan.targetFolder, changed.length)
            : UI_LABELS.toasts.renamedFolder(plan.sourceFolder, plan.targetFolder, changed.length)
        );
      };

      if (plan.kind === 'merge') {
        onRequestConfirm({
          title: UI_LABELS.confirm.mergeFolderTitle(plan.sourceFolder, plan.targetFolder),
          description: UI_LABELS.confirm.mergeFolderDesc(
            plan.affectedScriptIds.length,
            plan.targetFolder,
            plan.targetExistingCount
          ),
          confirmLabel: UI_LABELS.confirm.mergeFolderConfirm,
          cancelLabel: UI_LABELS.confirm.cancel,
          tone: 'primary',
          onConfirm: () => {
            void executeRename(true);
          },
        });
        return;
      }

      await executeRename(false);
    },
    [persistCurrentCustomIfDirty, commitBulkRecordUpdates, onRequestConfirm, onToast]
  );

  const handleUpdateScriptMetadata = useCallback(
    async (
      record: ScriptRecord,
      patch: {folder?: string | null; tags?: string[]; branchNote?: string | null}
    ) => {
      const isUpdatingActive =
        activeScriptRef.current.kind === 'custom' && activeScriptRef.current.id === record.id;

      if (isUpdatingActive) {
        cancelPendingSave();
      }

      const latest = customScriptsRef.current.find((item) => item.id === record.id) ?? record;
      const nextFolder =
        patch.folder !== undefined ? (patch.folder?.trim() || undefined) : latest.folder;
      const nextTags = patch.tags !== undefined ? patch.tags : latest.tags;
      const nextBranchNote =
        patch.branchNote !== undefined
          ? (patch.branchNote?.trim().replace(/\s+/g, ' ').slice(0, 160) || undefined)
          : latest.branchNote;
      const nextTitle = isUpdatingActive
        ? sceneTitleRef.current.trim() || latest.title
        : latest.title;
      const nextRawText = isUpdatingActive ? rawTextRef.current : latest.rawText;
      const hasPendingContentChange =
        isUpdatingActive && (nextTitle !== latest.title || nextRawText !== latest.rawText);

      const updated: ScriptRecord = {
        ...latest,
        title: nextTitle,
        rawText: nextRawText,
        folder: nextFolder,
        tags: nextTags,
        branchNote: nextBranchNote,
        ...(hasPendingContentChange ? {updatedAt: Date.now()} : {}),
      };
      const saved = await scriptLibraryDb.put(updated);
      customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
      setCustomScripts((prev) => upsertSortedScript(prev, saved));

      if (isUpdatingActive) {
        markSavedSnapshot({
          id: saved.id,
          rawText: saved.rawText,
          title: saved.title,
        });
        mirrorActiveScriptToLocalStorage(saved.id, saved.rawText, saved.title, saved.updatedAt);
      }
    },
    [cancelPendingSave, markSavedSnapshot]
  );

  const handleUpdateActiveBranchNote = useCallback(
    async (nextBranchNote: string) => {
      const current = activeScriptRef.current;
      if (current.kind !== 'custom' || isActiveArchivedRef.current) return;
      const latest =
        customScriptsRef.current.find((item) => item.id === current.id) ??
        (await scriptLibraryDb.get(current.id));
      if (!latest) return;
      await handleUpdateScriptMetadata(latest, {branchNote: nextBranchNote});
    },
    [handleUpdateScriptMetadata]
  );

  const handleRequestBulkDeleteScripts = useCallback(
    (records: readonly ScriptRecord[], onDeleted?: () => void) => {
      if (records.length === 0) return;
      const ids = records.map((r) => r.id);
      const idSet = new Set(ids);

      onRequestConfirm({
        title: UI_LABELS.confirm.deleteMultipleScriptsTitle(ids.length),
        description: UI_LABELS.confirm.deleteMultipleScriptsDesc,
        confirmLabel: UI_LABELS.confirm.delete,
        cancelLabel: UI_LABELS.confirm.cancel,
        tone: 'danger',
        onConfirm: () => {
          void (async () => {
            const wasActiveDeleted =
              activeScriptRef.current.kind === 'custom' && idSet.has(activeScriptRef.current.id);

            if (wasActiveDeleted) {
              cancelPendingSave();
            }

            const previousScripts = customScriptsRef.current;
            await scriptLibraryDb.bulkDelete(ids);
            let remaining = previousScripts.filter((item) => !idSet.has(item.id));
            const repaired = repairLineageOnDelete(remaining, idSet, previousScripts);
            if (repaired.length > 0) {
              const savedRepaired = await scriptLibraryDb.bulkPut(repaired);
              const repairedById = new Map(savedRepaired.map((item) => [item.id, item]));
              remaining = remaining.map((item) => repairedById.get(item.id) ?? item);
            }

            setCustomScripts(remaining);
            customScriptsRef.current = remaining;

            if (wasActiveDeleted) {
              if (remaining.length > 0) {
                activateCustomScript(remaining[0]);
              } else {
                activateExample(DEFAULT_PRESET);
              }
            }

            onDeleted?.();
            onToast(UI_LABELS.toasts.deletedMultipleScripts(ids.length));
          })();
        },
      });
    },
    [onRequestConfirm, cancelPendingSave, activateCustomScript, activateExample, onToast]
  );

  const handleRequestDeleteScript = useCallback(
    (record: ScriptRecord) => {
      onRequestConfirm({
        title: UI_LABELS.confirm.deleteScriptTitle(record.title),
        description: UI_LABELS.confirm.deleteScriptDesc,
        confirmLabel: UI_LABELS.confirm.delete,
        cancelLabel: UI_LABELS.confirm.cancel,
        tone: 'danger',
        onConfirm: () => {
          void (async () => {
            const wasActive =
              activeScriptRef.current.kind === 'custom' &&
              activeScriptRef.current.id === record.id;

            if (wasActive) {
              cancelPendingSave();
            }

            const previousScripts = customScriptsRef.current;
            const deletedIdSet = new Set([record.id]);
            await scriptLibraryDb.delete(record.id);
            let remaining = previousScripts.filter((item) => item.id !== record.id);
            const repaired = repairLineageOnDelete(remaining, deletedIdSet, previousScripts);
            if (repaired.length > 0) {
              const savedRepaired = await scriptLibraryDb.bulkPut(repaired);
              const repairedById = new Map(savedRepaired.map((item) => [item.id, item]));
              remaining = remaining.map((item) => repairedById.get(item.id) ?? item);
            }

            setCustomScripts(remaining);
            customScriptsRef.current = remaining;

            if (wasActive) {
              if (remaining.length > 0) {
                activateCustomScript(remaining[0]);
              } else {
                activateExample(DEFAULT_PRESET);
              }
            }

            onToast(UI_LABELS.toasts.deletedScript(record.title));
          })();
        },
      });
    },
    [onRequestConfirm, cancelPendingSave, activateCustomScript, activateExample, onToast]
  );

  const handleRequestClearLibrary = useCallback(
    (onCleared?: () => void) => {
      const count = customScriptsRef.current.length;
      if (count === 0) return;

      onRequestConfirm({
        title: UI_LABELS.confirm.clearLibraryTitle(count),
        description: UI_LABELS.confirm.clearLibraryDesc,
        confirmLabel: UI_LABELS.confirm.clearLibraryConfirm,
        cancelLabel: UI_LABELS.confirm.cancel,
        tone: 'danger',
        auxiliaryAction: {
          label: UI_LABELS.confirm.clearLibraryBackupAction,
          completedLabel: UI_LABELS.confirm.clearLibraryBackupDone,
          onAction: () => handleBackupAll(),
        },
        onConfirm: () => {
          void (async () => {
            cancelPendingSave();

            await scriptLibraryDb.clearAll();
            setCustomScripts([]);
            customScriptsRef.current = [];
            setFolderStyles({});
            folderStylesRef.current = {};
            saveFolderStyles({});

            if (activeScriptRef.current.kind === 'custom') {
              activateExample(DEFAULT_PRESET);
            }

            onCleared?.();
            onToast(UI_LABELS.toasts.clearedLibrary(count));
          })();
        },
      });
    },
    [onRequestConfirm, handleBackupAll, cancelPendingSave, activateExample, onToast]
  );

  return {
    isHydrated,
    history,
    rawText,
    canUndo,
    canRedo,
    activeScript,
    isActiveArchived,
    activeReadOnlyReason,
    isReadOnly,
    sceneTitle,
    customScripts,
    folderStyles,
    activeSnapshotCount,
    importFileInputRef,
    restoreBackupInputRef,
    commitRawText,
    handleTitleChange,
    handleUndo,
    handleRedo,
    breakCoalescing,
    handleOpenCustomScript,
    handleOpenExample,
    handleOpenRemotePreview,
    handleForkExample,
    handleForkCurrentExample,
    handleForkCurrentExampleWithContent,
    handleCreateSnapshot,
    handleSaveQuickSnapshot,
    handleRestoreSnapshot,
    handleForkSnapshotAsNewScript,
    handleNewBlank,
    handleDuplicateScript,
    handleDuplicateActiveScript,
    handleRenameScript,
    handleTogglePinScript,
    handleToggleArchiveScript,
    handleUnarchiveActiveScript,
    handleUpdateScriptMetadata,
    handleUpdateActiveBranchNote,
    handleBulkSetFolder,
    handleBulkUpdateTag,
    handleBulkSetArchived,
    handleBulkSetPinned,
    handleRenameFolder,
    handleUpdateFolderStyle,
    handleExportScriptTxt,
    handleBulkExportScripts,
    handleRequestDeleteScript,
    handleRequestBulkDeleteScripts,
    handleRequestClearLibrary,
    handleDownloadCanonical,
    handleDownloadTagless,
    handleDownloadJsonEnvelope,
    handleBackupAll,
    handleCommitSingleScriptImport,
    handleCommitLibraryBackupImport,
    handleTriggerImportFile,
    handleTriggerRestoreBackup,
    handleImportFileChange,
    handleRestoreBackupChange,
    flushPendingSave: persistCurrentCustomIfDirty,
  };
}
