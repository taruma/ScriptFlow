import {useEffect, useRef, useState} from 'react';
import {
  BookOpen,
  Download,
  FilePlus2,
  MoreHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {BundledExample} from '../data/examples/index.ts';
import {UI_LABELS} from '../ui/labels.ts';
import type {ScriptRecord} from '../ui/scriptLibraryDb.ts';
import type {
  ActiveScriptRef,
  FolderStyle,
  FolderStyleMap,
} from '../ui/scriptLibraryView.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';
import {LibraryPreviewPane} from './LibraryPreviewPane.tsx';
import {LibraryBulkBar} from './library/LibraryBulkBar.tsx';
import {LibraryFilterBar} from './library/LibraryFilterBar.tsx';
import {LibraryNavRail} from './library/LibraryNavRail.tsx';
import {LibraryRowList} from './library/LibraryRowList.tsx';
import {useLibraryModalNavigation} from './library/useLibraryModalNavigation.ts';

export type {ActiveScriptRef};

export interface ScriptLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  readOnly?: boolean;
  customScripts: readonly ScriptRecord[];
  folderStyles?: Readonly<FolderStyleMap>;
  examples: readonly BundledExample[];
  activeScript: ActiveScriptRef;
  isConfirmDialogOpen: boolean;
  onOpenCustomScript: (record: ScriptRecord) => void;
  onOpenExample: (example: BundledExample) => void;
  onForkExample: (example: BundledExample) => void;
  onNewBlank: () => void;
  onImportFile: () => void;
  onBackupAll?: () => void;
  onDuplicateScript: (record: ScriptRecord) => void;
  onRenameScript: (record: ScriptRecord, nextTitle: string) => void;
  onTogglePinScript: (record: ScriptRecord) => void;
  onToggleArchiveScript: (record: ScriptRecord) => void;
  onUpdateScriptMetadata: (
    record: ScriptRecord,
    patch: {folder?: string | null; tags?: string[]; branchNote?: string | null}
  ) => void;
  onBulkSetFolder: (records: readonly ScriptRecord[], folder: string | null) => void;
  onBulkUpdateTag: (
    records: readonly ScriptRecord[],
    mode: 'add' | 'remove',
    tag: string
  ) => void;
  onBulkSetPinned: (records: readonly ScriptRecord[], pinned: boolean) => void;
  onBulkSetArchived: (records: readonly ScriptRecord[], archived: boolean) => void;
  onRenameFolder: (
    sourceFolder: string,
    nextFolder: string,
    onApplied?: (targetFolder: string) => void
  ) => void;
  onUpdateFolderStyle?: (folderName: string, patch: Partial<FolderStyle>) => void;
  onExportScriptTxt: (record: ScriptRecord) => void;
  onBulkExportScripts: (records: readonly ScriptRecord[]) => void;
  onRequestDeleteScript: (record: ScriptRecord) => void;
  onRequestBulkDeleteScripts: (records: readonly ScriptRecord[], onDeleted?: () => void) => void;
  onRequestClearLibrary: (onCleared?: () => void) => void;
}

/**
 * Editorial three-pane Script Library modal:
 * - Slim left navigation rail: All Active, Pinned, Unfiled, dynamic Folders (inline rename/merge), Archived, Examples
 * - Center column: full-text search, natural sort, multi-tag AND filter, compact/comfortable density, paginated list, and contextual bulk organization bar
 * - Right column: live structured/source/lineage preview, archive/pin controls, folder & tag autocomplete comboboxes
 */
export function ScriptLibraryModal(props: ScriptLibraryModalProps) {
  if (!props.isOpen) return null;
  return <ScriptLibraryModalContent {...props} />;
}

function ScriptLibraryModalContent({
  onClose,
  readOnly = false,
  customScripts,
  folderStyles,
  examples,
  activeScript,
  isConfirmDialogOpen,
  onOpenCustomScript,
  onOpenExample,
  onForkExample,
  onNewBlank,
  onImportFile,
  onBackupAll,
  onDuplicateScript,
  onRenameScript,
  onTogglePinScript,
  onToggleArchiveScript,
  onUpdateScriptMetadata,
  onBulkSetFolder,
  onBulkUpdateTag,
  onBulkSetPinned,
  onBulkSetArchived,
  onRenameFolder,
  onUpdateFolderStyle,
  onExportScriptTxt,
  onBulkExportScripts,
  onRequestDeleteScript,
  onRequestBulkDeleteScripts,
  onRequestClearLibrary,
}: Omit<ScriptLibraryModalProps, 'isOpen'>) {
  const nav = useLibraryModalNavigation({
    customScripts,
    examples,
    activeScript,
    isConfirmDialogOpen,
    onOpenCustomScript,
    onOpenExample,
    onForkExample,
    onClose,
  });

  const [isOverflowOpen, setIsOverflowOpen] = useState<boolean>(false);
  const overflowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (readOnly && nav.isBulkMode) {
      nav.exitBulkMode();
    }
  }, [readOnly, nav.isBulkMode, nav.exitBulkMode]);

  useEffect(() => {
    if (!isOverflowOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(event.target as Node)) {
        setIsOverflowOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOverflowOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEsc, true);
    };
  }, [isOverflowOpen]);

  const effectiveBulkMode = !readOnly && nav.isBulkMode;
  const activeFolderName =
    typeof nav.railScope === 'object' ? nav.railScope.name : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={UI_LABELS.library.dialogAria}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isConfirmDialogOpen) {
          onClose();
        }
      }}
      className={UI_TOKENS.modal.overlayHeavy}
    >
      <div className="bg-surface w-[94vw] max-w-[1140px] h-[84vh] max-h-[780px] flex flex-col rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border-subtle bg-surface-subtle shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="h-4 w-4 text-text-muted shrink-0" />
            <h2 className="font-serif text-[15px] font-bold tracking-tight text-text-main truncate">
              {UI_LABELS.library.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!readOnly && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNewBlank();
                  }}
                  className={UI_TOKENS.button.actionPill}
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-text-muted" />
                  <span>{UI_LABELS.library.newBlankButton}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onImportFile();
                  }}
                  className={UI_TOKENS.button.actionPill}
                >
                  <Upload className="h-3.5 w-3.5 text-text-muted" />
                  <span>{UI_LABELS.library.importButton}</span>
                </button>

                {customScripts.length > 0 && (
                  <div ref={overflowRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setIsOverflowOpen((prev) => !prev)}
                      title={UI_LABELS.library.moreMenuTitle}
                      aria-label={UI_LABELS.library.moreMenuAria}
                      aria-haspopup="menu"
                      aria-expanded={isOverflowOpen}
                      className={UI_TOKENS.button.iconGhost}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {isOverflowOpen && (
                      <div
                        role="menu"
                        aria-label={UI_LABELS.library.moreMenuAria}
                        className="absolute right-0 top-full mt-1.5 w-48 bg-surface rounded-xl shadow-xl border border-border-main py-1 z-50 text-text-main"
                      >
                        {onBackupAll && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsOverflowOpen(false);
                              onBackupAll();
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-text-body hover:bg-surface-subtle hover:text-text-main cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5 text-text-faint shrink-0" />
                            <span>{UI_LABELS.library.backupAllButton}</span>
                          </button>
                        )}
                        <div className="my-1 border-t border-border-subtle" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsOverflowOpen(false);
                            onRequestClearLibrary(nav.exitBulkMode);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{UI_LABELS.library.clearLibraryButton}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={UI_LABELS.library.closeAria}
              className={UI_TOKENS.button.iconClose}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Three-Pane Body */}
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
          {/* Left Pane: Slim Navigation Rail (lg+) / Compact Scope Bar (< lg) */}
          <LibraryNavRail
            railScope={nav.railScope}
            onSelectScope={nav.setRailScope}
            counts={nav.railCounts}
            readOnly={readOnly}
            folderStyles={folderStyles}
            onUpdateFolderStyle={onUpdateFolderStyle}
            onRenameFolder={(source, next) =>
              onRenameFolder(source, next, (targetFolder) => {
                if (
                  typeof nav.railScope === 'object' &&
                  nav.railScope.name.toLowerCase() === source.toLowerCase()
                ) {
                  nav.setRailScope({kind: 'folder', name: targetFolder});
                }
              })
            }
          />

          {/* Center + Right Split */}
          <div className="flex flex-1 min-w-0 min-h-0 flex-col md:flex-row">
            {/* Center Pane: Search, Sort/Tag/Density Toolbar, Paginated List & Bulk Bar */}
            <div className="flex flex-col w-full md:w-[44%] md:min-w-[330px] md:max-w-[430px] min-h-0 flex-1 md:flex-none border-b md:border-b-0 md:border-r border-border-main bg-surface">
              <LibraryFilterBar
                query={nav.query}
                onQueryChange={nav.setQuery}
                searchInputRef={nav.searchInputRef}
                railScope={nav.railScope}
                sortBy={nav.sortBy}
                onSortByChange={nav.setSortBy}
                density={nav.density}
                onDensityChange={nav.setDensity}
                isSortMenuOpen={nav.isSortMenuOpen}
                onToggleSortMenu={() => nav.setIsSortMenuOpen((prev) => !prev)}
                onCloseSortMenu={() => nav.setIsSortMenuOpen(false)}
                sortMenuRef={nav.sortMenuRef}
                isFilterMenuOpen={nav.isFilterMenuOpen}
                onToggleFilterMenu={() => nav.setIsFilterMenuOpen((prev) => !prev)}
                onCloseFilterMenu={() => nav.setIsFilterMenuOpen(false)}
                filterTriggerRef={nav.filterTriggerRef}
                filterPopoverRef={nav.filterPopoverRef}
                visibleCustomCount={nav.visibleCustomRecords.length}
                readOnly={readOnly}
                isBulkMode={effectiveBulkMode}
                onToggleBulkMode={nav.toggleBulkMode}
                facets={nav.facets}
                hasAvailableTags={nav.hasAvailableTags}
                hasTagFilters={nav.hasTagFilters}
                activeTags={nav.activeTags}
                onToggleTag={nav.toggleTagFilter}
                onClearTagFilters={nav.clearTagFilters}
              />

              <LibraryRowList
                paginated={nav.paginated}
                visibleMetrics={nav.visibleMetrics}
                selectedIndex={nav.selectedIndex}
                activeScript={activeScript}
                openedAt={nav.openedAt}
                density={nav.density}
                isBulkMode={effectiveBulkMode}
                checkedIds={nav.checkedIds}
                query={nav.query}
                hasTagFilters={nav.hasTagFilters}
                railScope={nav.railScope}
                folderStyles={folderStyles}
                registerRowRef={nav.registerRowRef}
                onSelectKey={nav.setSelectedKey}
                onToggleExpandFamily={nav.toggleExpandFamily}
                onToggleCheckedId={nav.toggleCheckedId}
                onOpenRow={nav.handleOpenRow}
                onShowMore={nav.handleShowMore}
              />

              <LibraryBulkBar
                isBulkMode={effectiveBulkMode}
                railScope={nav.railScope}
                selectedBulkRecords={nav.selectedBulkRecords}
                visibleCustomCount={nav.visibleCustomRecords.length}
                visibleCount={nav.paginated.visible.length}
                totalFilteredCount={nav.filteredRows.length}
                existingFolders={nav.existingFolders}
                folderStyles={folderStyles}
                existingTags={nav.existingTags}
                tagCounts={nav.existingTagCounts}
                onToggleSelectAllVisible={nav.toggleSelectAllVisible}
                onBulkSetFolder={onBulkSetFolder}
                onBulkUpdateTag={onBulkUpdateTag}
                onBulkSetPinned={onBulkSetPinned}
                onBulkSetArchived={onBulkSetArchived}
                onBulkExportScripts={onBulkExportScripts}
                onRequestBulkDelete={() =>
                  onRequestBulkDeleteScripts(nav.selectedBulkRecords, nav.exitBulkMode)
                }
              />
            </div>

            {/* Right Pane: Editorial Preview & Organization */}
            <div className="hidden md:flex flex-1 min-w-0 min-h-0 flex-col">
              <LibraryPreviewPane
                row={nav.selectedRow}
                isActive={
                  nav.selectedRow !== null &&
                  activeScript.kind === nav.selectedRow.kind &&
                  activeScript.id === nav.selectedRow.id
                }
                readOnly={readOnly}
                openedAt={nav.openedAt}
                existingFolders={nav.existingFolders}
                folderStyles={folderStyles}
                existingTags={nav.existingTags}
                existingTagCounts={nav.existingTagCounts}
                customScripts={customScripts}
                examples={examples}
                activeScript={activeScript}
                activeFolder={activeFolderName}
                activeTags={nav.activeTags}
                onToggleFolderFilter={(folder) =>
                  nav.setRailScope(
                    activeFolderName?.toLowerCase() === folder.toLowerCase()
                      ? 'all-active'
                      : {kind: 'folder', name: folder}
                  )
                }
                onToggleTagFilter={nav.toggleTagFilter}
                onOpen={nav.handleOpenRow}
                onOpenCustomScript={(record) => {
                  onOpenCustomScript(record);
                  onClose();
                }}
                onOpenExample={(example) => {
                  onOpenExample(example);
                  onClose();
                }}
                onSelectRowKey={(rowKey, expandCustomId) => {
                  if (expandCustomId) {
                    nav.ensureFamilyExpanded(expandCustomId);
                  }
                  nav.setSelectedKey(rowKey);
                }}
                onForkExample={nav.handleForkAndClose}
                onTogglePin={onTogglePinScript}
                onToggleArchive={onToggleArchiveScript}
                onRename={onRenameScript}
                onUpdateMetadata={onUpdateScriptMetadata}
                onDuplicate={onDuplicateScript}
                onExportTxt={onExportScriptTxt}
                onRequestDelete={onRequestDeleteScript}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
