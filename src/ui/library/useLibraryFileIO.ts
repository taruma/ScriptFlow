import {
  useCallback,
  useRef,
  type ChangeEvent,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import type {HistoryCommitOptions, LintRuleOverrides} from '../../core/index.ts';
import {UI_LABELS} from '../labels.ts';
import {
  applySelectedLibraryBackup,
  downloadCanonicalTxt,
  downloadJsonEnvelope,
  downloadLibraryBackup,
  downloadTaglessTxt,
  mergeLibraryBackup,
  parseLibraryBackup,
  readAndParseBrowserFile,
  type AnalyzedBackupScriptItem,
  type AuteurLibraryBackup,
} from '../scriptFileIO.ts';
import {createScriptId, scriptLibraryDb, type ScriptRecord} from '../scriptLibraryDb.ts';
import type {ActiveScriptRef} from '../scriptLibraryView.ts';
import {
  normalizeFolderStyleKey,
  type FolderStyleMap,
} from './folderStyles.ts';
import {
  upsertSortedScript,
  type PersistCurrentCustomOverride,
} from './useLibraryPersistence.ts';

export interface SingleScriptImportCommitOptions {
  title: string;
  rawText: string;
  mode: 'new' | 'replace';
  updateTitleOnReplace?: boolean;
}

export interface UseLibraryFileIOOptions {
  sceneTitle: string;
  rawText: string;
  ruleOverrides?: LintRuleOverrides;
  activeScriptRef: RefObject<ActiveScriptRef>;
  isActiveArchivedRef?: RefObject<boolean>;
  rawTextRef: RefObject<string>;
  sceneTitleRef: RefObject<string>;
  customScriptsRef: RefObject<ScriptRecord[]>;
  setCustomScripts: Dispatch<SetStateAction<ScriptRecord[]>>;
  commitRawText: (
    updater: string | ((prev: string) => string),
    options?: Omit<HistoryCommitOptions, 'timestamp'>
  ) => void;
  onTitleChange: (nextTitle: string) => void;
  onSwitchToLive: () => void;
  persistCurrentCustomIfDirty: (
    override?: PersistCurrentCustomOverride
  ) => Promise<ScriptRecord | null>;
  flushOrPruneBeforeSwitch?: (options?: {nextTargetId?: string}) => Promise<void>;
  activateCustomScript: (record: ScriptRecord, options?: {switchToLive?: boolean}) => void;
  getFolderStyles?: () => FolderStyleMap;
  onMergeFolderStyles?: (incoming: FolderStyleMap) => void;
  onToast: (message: string) => void;
}

export interface UseLibraryFileIOResult {
  importFileInputRef: RefObject<HTMLInputElement | null>;
  restoreBackupInputRef: RefObject<HTMLInputElement | null>;
  handleExportScriptTxt: (record: ScriptRecord) => Promise<void>;
  handleBulkExportScripts: (records: readonly ScriptRecord[]) => Promise<void>;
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
}

/**
 * Manages single-script downloads (.txt, tagless, JSON envelope), single-file import,
 * full-library JSON backup export, and smart non-destructive merge restore.
 */
export function useLibraryFileIO({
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
  onTitleChange,
  onSwitchToLive,
  persistCurrentCustomIfDirty,
  flushOrPruneBeforeSwitch,
  activateCustomScript,
  getFolderStyles,
  onMergeFolderStyles,
  onToast,
}: UseLibraryFileIOOptions): UseLibraryFileIOResult {
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreBackupInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportScriptTxt = useCallback(
    async (record: ScriptRecord) => {
      if (activeScriptRef.current.kind === 'custom' && activeScriptRef.current.id === record.id) {
        downloadCanonicalTxt(sceneTitleRef.current, rawTextRef.current);
        return;
      }
      const latest = (await scriptLibraryDb.get(record.id)) ?? record;
      downloadCanonicalTxt(latest.title, latest.rawText);
    },
    [activeScriptRef, sceneTitleRef, rawTextRef]
  );

  const handleBulkExportScripts = useCallback(
    async (records: readonly ScriptRecord[]) => {
      if (records.length === 0) return;
      await persistCurrentCustomIfDirty();
      const ids = new Set(records.map((r) => r.id));
      const latestAll = await scriptLibraryDb.list();
      const toExport = latestAll.filter((r) => ids.has(r.id));
      if (toExport.length === 0) return;
      const currentStyles = getFolderStyles?.();
      let scopedFolderStyles: FolderStyleMap | undefined;
      if (currentStyles) {
        scopedFolderStyles = {};
        for (const item of toExport) {
          const key = item.folder ? normalizeFolderStyleKey(item.folder) : '';
          if (key && currentStyles[key]) {
            scopedFolderStyles[key] = currentStyles[key];
          }
        }
      }
      downloadLibraryBackup(toExport, {
        activeScriptId:
          activeScriptRef.current.kind === 'custom' && ids.has(activeScriptRef.current.id)
            ? activeScriptRef.current.id
            : null,
        folderStyles: scopedFolderStyles,
      });
      onToast(UI_LABELS.toasts.exportedSelectedScripts(toExport.length));
    },
    [persistCurrentCustomIfDirty, activeScriptRef, getFolderStyles, onToast]
  );

  const handleDownloadCanonical = useCallback(() => {
    downloadCanonicalTxt(sceneTitle, rawText);
  }, [sceneTitle, rawText]);

  const handleDownloadTagless = useCallback(() => {
    downloadTaglessTxt(sceneTitle, rawText);
  }, [sceneTitle, rawText]);

  const handleDownloadJsonEnvelope = useCallback(() => {
    downloadJsonEnvelope(sceneTitle, rawText, ruleOverrides);
  }, [sceneTitle, rawText, ruleOverrides]);

  const applyLibraryBackupRestore = useCallback(
    async (backup: AuteurLibraryBackup) => {
      await persistCurrentCustomIfDirty();
      const existing = await scriptLibraryDb.list();
      const mergeResult = mergeLibraryBackup(existing, backup.scripts);
      if (mergeResult.recordsToWrite.length > 0) {
        await scriptLibraryDb.bulkPut(mergeResult.recordsToWrite);
      }
      setCustomScripts(mergeResult.merged);
      customScriptsRef.current = mergeResult.merged;
      if (backup.folderStyles && onMergeFolderStyles) {
        onMergeFolderStyles(backup.folderStyles);
      }
      onToast(
        UI_LABELS.toasts.backupRestored(
          mergeResult.added.length,
          mergeResult.forked.length,
          mergeResult.skipped.length
        )
      );
    },
    [persistCurrentCustomIfDirty, setCustomScripts, customScriptsRef, onMergeFolderStyles, onToast]
  );

  const handleBackupAll = useCallback(async () => {
    await persistCurrentCustomIfDirty();
    const latestRecords = await scriptLibraryDb.list();
    setCustomScripts(latestRecords);
    customScriptsRef.current = latestRecords;

    if (latestRecords.length === 0) {
      onToast(UI_LABELS.toasts.backupEmpty);
      return;
    }

    downloadLibraryBackup(latestRecords, {
      activeScriptId: activeScriptRef.current.id,
      folderStyles: getFolderStyles?.(),
    });
    onToast(UI_LABELS.toasts.backupExported(latestRecords.length));
  }, [
    persistCurrentCustomIfDirty,
    setCustomScripts,
    customScriptsRef,
    activeScriptRef,
    getFolderStyles,
    onToast,
  ]);

  const handleCommitSingleScriptImport = useCallback(
    async (options: SingleScriptImportCommitOptions) => {
      const trimmedTitle = options.title.trim() || UI_LABELS.importModal.sceneTitlePlaceholder;

      if (options.mode === 'replace') {
        const current = activeScriptRef.current;
        if (current.kind !== 'custom' || isActiveArchivedRef?.current) return;

        const beforeText = rawTextRef.current;
        const beforeTitle = sceneTitleRef.current;
        const nextTitle = options.updateTitleOnReplace ? trimmedTitle : beforeTitle;

        if (beforeText.trim().length > 0 && beforeText !== options.rawText) {
          await scriptLibraryDb.saveSnapshot({
            scriptId: current.id,
            trigger: 'pre_restore',
            label: `Before import: ${trimmedTitle}`,
            rawText: beforeText,
          });
        }

        commitRawText(options.rawText, {mode: 'checkpoint'});
        if (options.updateTitleOnReplace && nextTitle !== beforeTitle) {
          onTitleChange(nextTitle);
        }
        await persistCurrentCustomIfDirty({
          rawText: options.rawText,
          title: nextTitle,
        });
        onSwitchToLive();
        onToast(UI_LABELS.toasts.replacedCurrentScriptFromImport(nextTitle));
        return;
      }

      if (flushOrPruneBeforeSwitch) {
        await flushOrPruneBeforeSwitch();
      } else {
        await persistCurrentCustomIfDirty();
      }
      const now = Date.now();
      const importedRecord: ScriptRecord = {
        id: createScriptId('script'),
        title: trimmedTitle,
        rawText: options.rawText,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await scriptLibraryDb.put(importedRecord);
      customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
      setCustomScripts((prev) => upsertSortedScript(prev, saved));
      activateCustomScript(saved, {switchToLive: true});
      onToast(UI_LABELS.toasts.importedScript(saved.title));
    },
    [
      activeScriptRef,
      isActiveArchivedRef,
      rawTextRef,
      sceneTitleRef,
      commitRawText,
      onTitleChange,
      persistCurrentCustomIfDirty,
      flushOrPruneBeforeSwitch,
      onSwitchToLive,
      customScriptsRef,
      setCustomScripts,
      activateCustomScript,
      onToast,
    ]
  );

  const handleCommitLibraryBackupImport = useCallback(
    async (
      items: readonly AnalyzedBackupScriptItem[],
      selectedIds: ReadonlySet<string>,
      backupFolderStyles?: FolderStyleMap
    ) => {
      if (selectedIds.size === 0) return;
      await persistCurrentCustomIfDirty();
      const existing = await scriptLibraryDb.list();
      const mergeResult = applySelectedLibraryBackup(existing, items, selectedIds);
      if (mergeResult.recordsToWrite.length > 0) {
        await scriptLibraryDb.bulkPut(mergeResult.recordsToWrite);
      }
      setCustomScripts(mergeResult.merged);
      customScriptsRef.current = mergeResult.merged;
      if (backupFolderStyles && onMergeFolderStyles) {
        const selectedFolderKeys = new Set(
          items
            .filter((item) => selectedIds.has(item.record.id) && item.record.folder)
            .map((item) => normalizeFolderStyleKey(item.record.folder!))
            .filter(Boolean)
        );
        const scopedIncoming: FolderStyleMap = {};
        for (const [key, style] of Object.entries(backupFolderStyles)) {
          if (selectedFolderKeys.has(normalizeFolderStyleKey(key))) {
            scopedIncoming[key] = style;
          }
        }
        if (Object.keys(scopedIncoming).length > 0) {
          onMergeFolderStyles(scopedIncoming);
        }
      }
      const skippedCount = items.length - selectedIds.size + mergeResult.skipped.length;
      onToast(
        UI_LABELS.toasts.backupRestored(
          mergeResult.added.length,
          mergeResult.forked.length,
          skippedCount
        )
      );
    },
    [persistCurrentCustomIfDirty, setCustomScripts, customScriptsRef, onMergeFolderStyles, onToast]
  );

  const handleTriggerImportFile = useCallback(() => {
    importFileInputRef.current?.click();
  }, []);

  const handleTriggerRestoreBackup = useCallback(() => {
    restoreBackupInputRef.current?.click();
  }, []);

  const handleImportFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      try {
        const result = await readAndParseBrowserFile(file);
        if (!result.ok) {
          onToast(result.error);
          return;
        }

        if (result.kind === 'library-backup') {
          await applyLibraryBackupRestore(result.backup);
          return;
        }

        if (flushOrPruneBeforeSwitch) {
          await flushOrPruneBeforeSwitch();
        } else {
          await persistCurrentCustomIfDirty();
        }
        const now = Date.now();
        const importedRecord: ScriptRecord = {
          id: createScriptId('script'),
          title: result.title,
          rawText: result.rawText,
          createdAt: now,
          updatedAt: now,
        };
        const saved = await scriptLibraryDb.put(importedRecord);
        customScriptsRef.current = upsertSortedScript(customScriptsRef.current, saved);
        setCustomScripts((prev) => upsertSortedScript(prev, saved));
        activateCustomScript(saved, {switchToLive: true});
        onToast(UI_LABELS.toasts.importedScript(saved.title));
      } catch {
        onToast(UI_LABELS.toasts.fileReadError);
      }
    },
    [
      applyLibraryBackupRestore,
      persistCurrentCustomIfDirty,
      flushOrPruneBeforeSwitch,
      setCustomScripts,
      activateCustomScript,
      onToast,
    ]
  );

  const handleRestoreBackupChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const parsed = parseLibraryBackup(text);
        if (!parsed.ok) {
          onToast(parsed.error);
          return;
        }
        await applyLibraryBackupRestore(parsed.backup);
      } catch {
        onToast(UI_LABELS.toasts.fileReadError);
      }
    },
    [applyLibraryBackupRestore, onToast]
  );

  return {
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
  };
}
