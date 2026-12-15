import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Archive,
  ArchiveRestore,
  Download,
  Folder,
  FolderMinus,
  Pin,
  PinOff,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import type {ScriptRecord} from '../../ui/scriptLibraryDb.ts';
import {
  buildTagPickerOptions,
  compareNaturalText,
  resolveFolderStyle,
  type FolderStyleMap,
  type LibraryRailScope,
} from '../../ui/scriptLibraryView.ts';
import {FolderIcon} from './FolderIcon.tsx';

export interface LibraryBulkBarProps {
  isBulkMode: boolean;
  railScope: LibraryRailScope;
  selectedBulkRecords: readonly ScriptRecord[];
  visibleCustomCount: number;
  visibleCount: number;
  totalFilteredCount: number;
  existingFolders: readonly string[];
  folderStyles?: Readonly<FolderStyleMap>;
  existingTags: readonly string[];
  tagCounts: Readonly<Record<string, number>>;
  onToggleSelectAllVisible: () => void;
  onBulkSetFolder: (records: readonly ScriptRecord[], folder: string | null) => void;
  onBulkUpdateTag: (
    records: readonly ScriptRecord[],
    mode: 'add' | 'remove',
    tag: string
  ) => void;
  onBulkSetPinned: (records: readonly ScriptRecord[], pinned: boolean) => void;
  onBulkSetArchived: (records: readonly ScriptRecord[], archived: boolean) => void;
  onBulkExportScripts: (records: readonly ScriptRecord[]) => void;
  onRequestBulkDelete: () => void;
}

type BulkPopoverKind = 'folder' | 'tag' | null;

/**
 * Center-column footer for ScriptLibraryModal:
 * - Default mode: quiet results count + keyboard shortcut hint
 * - Bulk selection mode: contextual Move to Folder, Add/Remove Tag, Pin/Unpin,
 *   Archive/Unarchive, Export JSON, and Delete actions.
 */
export function LibraryBulkBar({
  isBulkMode,
  railScope,
  selectedBulkRecords,
  visibleCustomCount,
  visibleCount,
  totalFilteredCount,
  existingFolders,
  folderStyles,
  existingTags,
  tagCounts,
  onToggleSelectAllVisible,
  onBulkSetFolder,
  onBulkUpdateTag,
  onBulkSetPinned,
  onBulkSetArchived,
  onBulkExportScripts,
  onRequestBulkDelete,
}: LibraryBulkBarProps) {
  const [openPopover, setOpenPopover] = useState<BulkPopoverKind>(null);
  const [folderDraft, setFolderDraft] = useState<string>('');
  const [tagMode, setTagMode] = useState<'add' | 'remove'>('add');
  const [tagDraft, setTagDraft] = useState<string>('');

  const barRef = useRef<HTMLDivElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const tagInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isBulkMode || selectedBulkRecords.length === 0) {
      setOpenPopover(null);
    }
  }, [isBulkMode, selectedBulkRecords.length]);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (event: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc, true);
    };
  }, [openPopover]);

  useEffect(() => {
    if (openPopover === 'folder') {
      setFolderDraft('');
      requestAnimationFrame(() => folderInputRef.current?.focus());
    } else if (openPopover === 'tag') {
      setTagDraft('');
      setTagMode('add');
      requestAnimationFrame(() => tagInputRef.current?.focus());
    }
  }, [openPopover]);

  const hasSelection = selectedBulkRecords.length > 0;
  const allSelectedPinned =
    hasSelection && selectedBulkRecords.every((record) => record.pinned === true);
  const allSelectedArchived =
    railScope === 'archived' ||
    (hasSelection && selectedBulkRecords.every((record) => record.archived === true));
  const anySelectedHasFolder = selectedBulkRecords.some(
    (record) => (record.folder?.trim().length ?? 0) > 0
  );

  const matchingFolders = useMemo(() => {
    const clean = folderDraft.trim().toLowerCase();
    return clean.length > 0
      ? existingFolders.filter((f) => f.toLowerCase().includes(clean))
      : [...existingFolders];
  }, [existingFolders, folderDraft]);

  const normalizedFolderDraft = folderDraft.trim().replace(/\s+/g, ' ');
  const canCreateFolder =
    normalizedFolderDraft.length > 0 &&
    !existingFolders.some((f) => f.toLowerCase() === normalizedFolderDraft.toLowerCase());

  const removableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const record of selectedBulkRecords) {
      for (const tag of record.tags ?? []) {
        tagSet.add(tag);
      }
    }
    return Array.from(tagSet).sort(compareNaturalText);
  }, [selectedBulkRecords]);

  const addTagOptions = useMemo(
    () => buildTagPickerOptions(existingTags, [], tagDraft, tagCounts),
    [existingTags, tagDraft, tagCounts]
  );

  if (!isBulkMode) {
    return (
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-t border-border-subtle bg-surface-subtle text-[10.5px] font-mono text-text-faint shrink-0">
        <span className="tabular-nums">
          {UI_LABELS.library.resultsCount(visibleCount, totalFilteredCount)}
        </span>
        <span className="hidden sm:inline truncate">{UI_LABELS.library.keyboardHint}</span>
      </div>
    );
  }

  return (
    <div
      ref={barRef}
      className="relative px-3.5 py-2 border-t border-border-main bg-surface-subtle text-[11px] shrink-0 space-y-2"
    >
      {/* Row 1: Selection counter + Select All / Clear */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono font-semibold text-text-main tabular-nums">
            {UI_LABELS.library.selectedCount(selectedBulkRecords.length)}
          </span>
          {visibleCustomCount > 0 && (
            <button
              type="button"
              onClick={onToggleSelectAllVisible}
              className="text-text-muted hover:text-text-main underline underline-offset-2 cursor-pointer"
            >
              {selectedBulkRecords.length === visibleCustomCount
                ? UI_LABELS.library.clearSelection
                : UI_LABELS.library.selectAllVisible}
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={!hasSelection}
          onClick={onRequestBulkDelete}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-red-500 hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <Trash2 className="h-3 w-3" />
          <span>{UI_LABELS.library.bulkDeleteButton}</span>
        </button>
      </div>

      {/* Row 2: Organization & Export actions */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={!hasSelection}
          aria-label={UI_LABELS.library.bulkMoveFolderAria}
          aria-expanded={openPopover === 'folder'}
          onClick={() => setOpenPopover((prev) => (prev === 'folder' ? null : 'folder'))}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
            openPopover === 'folder'
              ? 'border-text-main bg-text-main text-surface'
              : 'border-border-main bg-surface text-text-body hover:bg-surface-hover hover:text-text-main'
          }`}
        >
          <Folder className="h-3 w-3" />
          <span>{UI_LABELS.library.bulkMoveFolderButton}</span>
        </button>

        <button
          type="button"
          disabled={!hasSelection}
          aria-label={UI_LABELS.library.bulkTagAria}
          aria-expanded={openPopover === 'tag'}
          onClick={() => setOpenPopover((prev) => (prev === 'tag' ? null : 'tag'))}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
            openPopover === 'tag'
              ? 'border-text-main bg-text-main text-surface'
              : 'border-border-main bg-surface text-text-body hover:bg-surface-hover hover:text-text-main'
          }`}
        >
          <Tag className="h-3 w-3" />
          <span>{UI_LABELS.library.bulkTagButton}</span>
        </button>

        <button
          type="button"
          disabled={!hasSelection}
          onClick={() => onBulkSetPinned(selectedBulkRecords, !allSelectedPinned)}
          className="inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface px-2 py-1 text-[11px] font-medium text-text-body hover:bg-surface-hover hover:text-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          {allSelectedPinned ? (
            <PinOff className="h-3 w-3" />
          ) : (
            <Pin className="h-3 w-3" />
          )}
          <span>
            {allSelectedPinned
              ? UI_LABELS.library.bulkUnpinButton
              : UI_LABELS.library.bulkPinButton}
          </span>
        </button>

        <button
          type="button"
          disabled={!hasSelection}
          onClick={() => onBulkSetArchived(selectedBulkRecords, !allSelectedArchived)}
          className="inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface px-2 py-1 text-[11px] font-medium text-text-body hover:bg-surface-hover hover:text-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          {allSelectedArchived ? (
            <ArchiveRestore className="h-3 w-3" />
          ) : (
            <Archive className="h-3 w-3" />
          )}
          <span>
            {allSelectedArchived
              ? UI_LABELS.library.bulkUnarchiveButton
              : UI_LABELS.library.bulkArchiveButton}
          </span>
        </button>

        <button
          type="button"
          disabled={!hasSelection}
          onClick={() => onBulkExportScripts(selectedBulkRecords)}
          className="inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface px-2 py-1 text-[11px] font-medium text-text-body hover:bg-surface-hover hover:text-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors ml-auto"
        >
          <Download className="h-3 w-3" />
          <span>{UI_LABELS.library.bulkExportButton}</span>
        </button>
      </div>

      {/* Move to Folder Upward Popover */}
      {openPopover === 'folder' && hasSelection && (
        <div className="absolute left-3.5 right-3.5 bottom-full mb-1.5 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main">
          <div className="flex items-center gap-1.5 px-2.5 py-2 border-b border-border-subtle bg-surface-subtle">
            <Folder className="h-3 w-3 text-text-faint shrink-0" />
            <input
              ref={folderInputRef}
              type="text"
              data-native-undo="true"
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && normalizedFolderDraft.length > 0) {
                  e.preventDefault();
                  onBulkSetFolder(selectedBulkRecords, normalizedFolderDraft);
                  setOpenPopover(null);
                }
              }}
              placeholder={UI_LABELS.library.bulkMoveFolderPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-[11.5px] text-text-main placeholder:text-text-faint focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              className="rounded p-0.5 text-text-faint hover:text-text-main cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <div className="max-h-44 overflow-y-auto auteur-pane-scroll py-1">
            {matchingFolders.map((folder) => {
              const folderStyle = resolveFolderStyle(folderStyles, folder);
              return (
                <button
                  key={folder}
                  type="button"
                  onClick={() => {
                    onBulkSetFolder(selectedBulkRecords, folder);
                    setOpenPopover(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-text-body hover:bg-surface-subtle hover:text-text-main cursor-pointer"
                >
                  <FolderIcon
                    iconId={folderStyle.icon}
                    colorId={folderStyle.color}
                    className="h-3 w-3 shrink-0"
                  />
                  <span className="truncate">{folder}</span>
                </button>
              );
            })}

            {canCreateFolder && (
              <button
                type="button"
                onClick={() => {
                  onBulkSetFolder(selectedBulkRecords, normalizedFolderDraft);
                  setOpenPopover(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[11.5px] font-medium text-text-main hover:bg-surface-subtle cursor-pointer"
              >
                <Plus className="h-3 w-3 text-text-faint shrink-0" />
                <span className="truncate">
                  {UI_LABELS.library.bulkMoveFolderCreate(normalizedFolderDraft)}
                </span>
              </button>
            )}

            {anySelectedHasFolder && (
              <button
                type="button"
                onClick={() => {
                  onBulkSetFolder(selectedBulkRecords, null);
                  setOpenPopover(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-text-muted hover:bg-surface-subtle hover:text-text-main border-t border-border-subtle mt-1 pt-2 cursor-pointer"
              >
                <FolderMinus className="h-3 w-3 shrink-0" />
                <span>{UI_LABELS.library.bulkMoveFolderUnfile}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Add / Remove Tag Upward Popover */}
      {openPopover === 'tag' && hasSelection && (
        <div className="absolute left-3.5 right-3.5 bottom-full mb-1.5 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main">
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-border-subtle bg-surface-subtle">
            <div className="inline-flex items-center rounded-lg bg-surface-muted p-0.5 border border-border-main">
              <button
                type="button"
                onClick={() => setTagMode('add')}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                  tagMode === 'add'
                    ? 'bg-surface text-text-main font-semibold shadow-2xs'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                {UI_LABELS.library.bulkTagAddTab}
              </button>
              <button
                type="button"
                onClick={() => setTagMode('remove')}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                  tagMode === 'remove'
                    ? 'bg-surface text-text-main font-semibold shadow-2xs'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                {UI_LABELS.library.bulkTagRemoveTab}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              className="rounded p-0.5 text-text-faint hover:text-text-main cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          {tagMode === 'add' ? (
            <>
              <div className="px-2.5 py-1.5 border-b border-border-subtle">
                <input
                  ref={tagInputRef}
                  type="text"
                  data-native-undo="true"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && tagDraft.trim().length > 0) {
                      e.preventDefault();
                      onBulkUpdateTag(selectedBulkRecords, 'add', tagDraft);
                      setTagDraft('');
                      setOpenPopover(null);
                    }
                  }}
                  placeholder={UI_LABELS.library.bulkTagPlaceholder}
                  className="w-full bg-transparent font-mono text-[11px] text-text-main placeholder:text-text-faint focus:outline-none"
                />
              </div>
              <div className="max-h-40 overflow-y-auto auteur-pane-scroll py-1">
                {addTagOptions.items.slice(0, 12).map((opt) => (
                  <button
                    key={`${opt.kind}:${opt.tag}`}
                    type="button"
                    onClick={() => {
                      onBulkUpdateTag(selectedBulkRecords, 'add', opt.tag);
                      setOpenPopover(null);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left font-mono text-[11px] text-text-body hover:bg-surface-subtle hover:text-text-main cursor-pointer"
                  >
                    <span className="truncate">
                      {opt.kind === 'create'
                        ? UI_LABELS.library.tagCreateAction(opt.tag)
                        : `#${opt.tag}`}
                    </span>
                    {opt.kind === 'existing' && opt.count > 0 && (
                      <span className="text-[10px] text-text-faint tabular-nums">{opt.count}</span>
                    )}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="max-h-40 overflow-y-auto auteur-pane-scroll p-2">
              {removableTags.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-text-faint">
                  {UI_LABELS.library.bulkTagNoRemovable}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {removableTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        onBulkUpdateTag(selectedBulkRecords, 'remove', tag);
                        setOpenPopover(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-border-main bg-surface-subtle px-2 py-0.5 font-mono text-[10.5px] text-text-body hover:border-red-500/50 hover:text-red-500 cursor-pointer transition-colors"
                    >
                      <span>#{tag}</span>
                      <X className="h-2.5 w-2.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
