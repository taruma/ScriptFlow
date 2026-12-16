import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Check,
  Code2,
  Download,
  ExternalLink,
  Eye,
  Film,
  GitFork,
  MessageSquareText,
  Pencil,
  Pin,
  PinOff,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {BundledExample} from '../data/examples/index.ts';
import {APP_META, getMacroBlockMeta, UI_LABELS} from '../ui/labels.ts';
import type {ScriptRecord} from '../ui/scriptLibraryDb.ts';
import {
  extractLibraryScriptPreview,
  formatRelativeUpdatedTime,
  getScriptFamilyTree,
  resolveFolderStyle,
  resolveTopologyTone,
  type ActiveScriptRef,
  type FolderStyleMap,
  type LibraryRowItem,
} from '../ui/scriptLibraryView.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';
import {FolderIcon} from './library/FolderIcon.tsx';
import {LibraryFolderCombobox} from './library/LibraryFolderCombobox.tsx';
import {LibraryTagCombobox} from './library/LibraryTagCombobox.tsx';
import {ScriptLineageTree} from './library/ScriptLineageTree.tsx';

export interface LibraryPreviewPaneProps {
  row: LibraryRowItem | null;
  isActive: boolean;
  readOnly?: boolean;
  openedAt: number;
  existingFolders: readonly string[];
  folderStyles?: Readonly<FolderStyleMap>;
  existingTags: readonly string[];
  existingTagCounts?: Readonly<Record<string, number>>;
  customScripts: readonly ScriptRecord[];
  examples: readonly BundledExample[];
  activeScript: ActiveScriptRef;
  activeFolder?: string | null;
  activeTags?: readonly string[];
  onToggleFolderFilter?: (folder: string) => void;
  onToggleTagFilter?: (tag: string) => void;
  onOpen: (row: LibraryRowItem) => void;
  onOpenCustomScript: (record: ScriptRecord) => void;
  onOpenExample: (example: BundledExample) => void;
  onSelectRowKey: (rowKey: string, expandCustomId?: string) => void;
  onForkExample: (example: BundledExample) => void;
  onTogglePin: (record: ScriptRecord) => void;
  onToggleArchive?: (record: ScriptRecord) => void;
  onRename: (record: ScriptRecord, nextTitle: string) => void;
  onUpdateMetadata: (
    record: ScriptRecord,
    patch: {folder?: string | null; tags?: string[]; branchNote?: string | null}
  ) => void;
  onDuplicate: (record: ScriptRecord) => void;
  onExportTxt: (record: ScriptRecord) => void;
  onRequestDelete: (record: ScriptRecord) => void;
}

type PreviewMode = 'structured' | 'source' | 'lineage';

export const LibraryPreviewPane = memo(function LibraryPreviewPane({
  row,
  isActive,
  readOnly = false,
  openedAt,
  existingFolders,
  folderStyles,
  existingTags,
  existingTagCounts,
  customScripts,
  examples,
  activeScript,
  activeFolder = null,
  activeTags = [],
  onToggleFolderFilter,
  onToggleTagFilter,
  onOpen,
  onOpenCustomScript,
  onOpenExample,
  onSelectRowKey,
  onForkExample,
  onTogglePin,
  onToggleArchive,
  onRename,
  onUpdateMetadata,
  onDuplicate,
  onExportTxt,
  onRequestDelete,
}: LibraryPreviewPaneProps) {
  const [previewMode, setPreviewMode] = useState<PreviewMode>('structured');
  const [isRenaming, setIsRenaming] = useState<boolean>(false);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [branchNoteDraft, setBranchNoteDraft] = useState<string>('');

  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const rowKey = row ? `${row.kind}:${row.id}` : null;
  const rowFolder = row?.kind === 'custom' ? (row.folder ?? '') : '';
  const rowBranchNote = row?.kind === 'custom' ? (row.branchNote ?? '') : '';

  const familyTree = useMemo(
    () => (row ? getScriptFamilyTree(row.id, customScripts, examples) : null),
    [row, customScripts, examples]
  );

  const hasLineageTab = Boolean(
    familyTree &&
      ((familyTree.kind === 'custom' &&
        (familyTree.totalMembers > 1 || familyTree.originExample !== null)) ||
        (familyTree.kind === 'example' &&
          (familyTree.exampleFamilyNodes.length > 1 || familyTree.nodes.length > 0)))
  );

  // Reset transient drafts and scroll position whenever the selected script changes
  useEffect(() => {
    setIsRenaming(false);
    if (previewScrollRef.current) {
      previewScrollRef.current.scrollTop = 0;
    }
  }, [rowKey]);

  useEffect(() => {
    if (previewMode === 'lineage' && !hasLineageTab) {
      setPreviewMode('structured');
    }
  }, [previewMode, hasLineageTab]);

  useEffect(() => {
    setBranchNoteDraft(rowBranchNote);
  }, [rowKey, rowBranchNote]);

  useEffect(() => {
    if (!isRenaming) return;
    renameInputRef.current?.focus();
    renameInputRef.current?.select();
  }, [isRenaming]);

  const preview = useMemo(
    () => (row ? extractLibraryScriptPreview(row.rawText, 6) : null),
    [row]
  );

  if (!row || !preview) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-8 py-12 text-center bg-app/40">
        <BookOpen className="h-6 w-6 text-text-faint/60 mb-3" />
        <p className="font-serif text-sm font-bold text-text-main">
          {UI_LABELS.library.previewEmptyTitle}
        </p>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-text-faint">
          {UI_LABELS.library.previewEmptyDesc}
        </p>
      </div>
    );
  }

  const isCustom = row.kind === 'custom';
  const currentTags = isCustom ? (row.tags ?? []) : [];
  const topologyLabel = isCustom
    ? UI_LABELS.graph.topologyLabels[preview.sceneTopology]
    : row.topology;
  const topologyStyle = UI_TOKENS.topology[
    resolveTopologyTone(isCustom ? preview.sceneTopology : row.topology)
  ];

  const commitRename = () => {
    if (!isCustom) return;
    const cleaned = renameDraft.trim();
    setIsRenaming(false);
    if (cleaned.length > 0 && cleaned !== row.title) {
      onRename(row.record, cleaned);
    }
  };

  const handleRenameKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commitRename();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setIsRenaming(false);
    }
  };

  const commitBranchNote = () => {
    if (!isCustom) return;
    const cleaned = branchNoteDraft.trim().replace(/\s+/g, ' ').slice(0, 160);
    const current = row.branchNote ?? '';
    setBranchNoteDraft(cleaned);
    if (cleaned !== current) {
      onUpdateMetadata(row.record, {branchNote: cleaned || null});
    }
  };

  const handleBranchNoteKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commitBranchNote();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setBranchNoteDraft(rowBranchNote);
      event.currentTarget.blur();
    }
  };

  const handleAddTag = (cleaned: string) => {
    if (!isCustom || !cleaned || currentTags.includes(cleaned)) return;
    onUpdateMetadata(row.record, {tags: [...currentTags, cleaned]});
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (!isCustom) return;
    onUpdateMetadata(row.record, {
      tags: currentTags.filter((t) => t !== tagToRemove),
    });
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-app/35">
      {/* Editorial Header */}
      <div className="px-5 py-4 border-b border-border-subtle bg-surface shrink-0 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {isCustom && !readOnly && isRenaming ? (
              <div className="flex items-center gap-1.5">
                <input
                  ref={renameInputRef}
                  type="text"
                  data-native-undo="true"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={handleRenameKeyDown}
                  onBlur={commitRename}
                  aria-label={UI_LABELS.library.renameInputAria}
                  placeholder={APP_META.untitledScene}
                  className="min-w-0 flex-1 rounded-lg border border-border-main bg-surface-subtle px-2.5 py-1 font-serif text-base font-bold text-text-main focus:bg-surface focus:outline-none focus:ring-1 focus:ring-text-muted"
                />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitRename();
                  }}
                  aria-label={UI_LABELS.library.saveRenameAria}
                  className={UI_TOKENS.button.iconGhost}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setIsRenaming(false);
                  }}
                  aria-label={UI_LABELS.library.cancelRenameAria}
                  className={UI_TOKENS.button.iconGhost}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="truncate font-serif text-base font-bold tracking-tight text-text-main">
                  {row.title}
                </h3>
                {isCustom && !readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenameDraft(row.title);
                      setIsRenaming(true);
                    }}
                    title={UI_LABELS.library.renameAction}
                    aria-label={UI_LABELS.library.renameAria(row.title)}
                    className="rounded-md p-1 text-text-faint hover:bg-surface-muted hover:text-text-main transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-text-faint tabular-nums">
              {row.kind === 'example' ? (
                <>
                  {isActive && (
                    <span className="inline-flex items-center rounded border border-border-main bg-surface-muted px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-text-muted">
                      {UI_LABELS.library.activeBadge}
                    </span>
                  )}
                  <span className="auteur-phase-logic inline-flex items-center rounded border px-1.5 py-px text-[9.5px] font-semibold">
                    {UI_LABELS.library.exampleBadge}
                  </span>
                  <span
                    className={`${topologyStyle.badge} inline-flex items-center gap-1 rounded border px-1.5 py-px text-[9.5px] font-semibold`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{backgroundColor: topologyStyle.textVar}}
                    />
                    <span>{topologyLabel}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {preview.beatCount} {UI_LABELS.topBar.beatUnit(preview.beatCount)}
                  </span>
                  {familyTree?.parentExample && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectRowKey(
                            `example:${familyTree.parentExample!.id}`,
                            familyTree.root?.id
                          )
                        }
                        title={UI_LABELS.library.jumpToParentTitle(familyTree.parentExample.title)}
                        className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-subtle px-1.5 py-px text-[10px] font-sans text-text-muted hover:text-text-main hover:border-border-main transition-colors cursor-pointer max-w-[190px]"
                      >
                        <GitFork className="h-2.5 w-2.5 text-sky-500 shrink-0" />
                        <span className="truncate">
                          {UI_LABELS.library.parentBreadcrumbPrefix} {familyTree.parentExample.title}
                        </span>
                      </button>
                    </>
                  )}
                </>
              ) : (
                <>
                  {isActive && (
                    <span className="inline-flex items-center rounded border border-border-main bg-surface-muted px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-text-muted">
                      {UI_LABELS.library.activeBadge}
                    </span>
                  )}
                  {row.archived === true && (
                    <span className="inline-flex items-center rounded border border-border-main bg-surface-subtle px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-text-muted">
                      {UI_LABELS.library.archivedBadge}
                    </span>
                  )}
                  <span
                    className={`${topologyStyle.badge} inline-flex items-center gap-1 rounded border px-1.5 py-px text-[9.5px] font-semibold`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{backgroundColor: topologyStyle.textVar}}
                    />
                    <span>{topologyLabel}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {preview.beatCount} {UI_LABELS.topBar.beatUnit(preview.beatCount)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRelativeUpdatedTime(row.updatedAt, openedAt)}</span>
                  {familyTree?.parentRecord && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectRowKey(
                            `custom:${familyTree.parentRecord!.id}`,
                            familyTree.parentRecord!.id
                          )
                        }
                        title={UI_LABELS.library.jumpToParentTitle(familyTree.parentRecord.title)}
                        className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-subtle px-1.5 py-px text-[10px] font-sans text-text-muted hover:text-text-main hover:border-border-main transition-colors cursor-pointer max-w-[190px]"
                      >
                        <GitFork className="h-2.5 w-2.5 text-sky-500 shrink-0" />
                        <span className="truncate">
                          {UI_LABELS.library.parentBreadcrumbPrefix} {familyTree.parentRecord.title}
                        </span>
                      </button>
                    </>
                  )}
                  {!familyTree?.parentRecord && familyTree?.originExample && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onSelectRowKey(`example:${familyTree.originExample!.id}`)}
                        title={UI_LABELS.library.jumpToParentTitle(familyTree.originExample.title)}
                        className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-subtle px-1.5 py-px text-[10px] font-sans text-text-muted hover:text-text-main hover:border-border-main transition-colors cursor-pointer max-w-[190px]"
                      >
                        <BookOpen className="h-2.5 w-2.5 text-text-faint shrink-0" />
                        <span className="truncate">
                          {UI_LABELS.library.fromExampleLabel(familyTree.originExample.title)}
                        </span>
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isCustom && !readOnly && (
              <>
                <button
                  type="button"
                  onClick={() => onTogglePin(row.record)}
                  title={row.pinned ? UI_LABELS.library.unpinAction : UI_LABELS.library.pinAction}
                  aria-label={
                    row.pinned
                      ? UI_LABELS.library.unpinAria(row.title)
                      : UI_LABELS.library.pinAria(row.title)
                  }
                  className={
                    row.pinned
                      ? 'inline-flex items-center justify-center p-1.5 rounded-lg border border-border-main bg-surface-muted text-text-main hover:bg-surface-hover transition-colors cursor-pointer shrink-0'
                      : UI_TOKENS.button.iconGhost
                  }
                >
                  {row.pinned ? (
                    <PinOff className="h-3.5 w-3.5" />
                  ) : (
                    <Pin className="h-3.5 w-3.5" />
                  )}
                </button>
                {onToggleArchive && (
                  <button
                    type="button"
                    onClick={() => onToggleArchive(row.record)}
                    title={
                      row.archived
                        ? UI_LABELS.library.unarchiveAction
                        : UI_LABELS.library.archiveAction
                    }
                    aria-label={
                      row.archived
                        ? UI_LABELS.library.unarchiveAria(row.title)
                        : UI_LABELS.library.archiveAria(row.title)
                    }
                    className={
                      row.archived
                        ? 'inline-flex items-center justify-center p-1.5 rounded-lg border border-border-main bg-surface-muted text-text-main hover:bg-surface-hover transition-colors cursor-pointer shrink-0'
                        : UI_TOKENS.button.iconGhost
                    }
                  >
                    {row.archived ? (
                      <ArchiveRestore className="h-3.5 w-3.5" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </>
            )}

            {row.kind === 'example' ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpen(row)}
                  className={
                    readOnly
                      ? isActive
                        ? UI_TOKENS.button.secondary
                        : UI_TOKENS.button.primary
                      : UI_TOKENS.button.actionPill
                  }
                >
                  <span>
                    {isActive ? UI_LABELS.library.alreadyOpenAction : UI_LABELS.library.openAction}
                  </span>
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onForkExample(row.example)}
                    className={UI_TOKENS.button.primary}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <GitFork className="h-3.5 w-3.5" />
                      <span>{UI_LABELS.library.forkAction}</span>
                    </span>
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => onOpen(row)}
                className={isActive ? UI_TOKENS.button.secondary : UI_TOKENS.button.primary}
              >
                {isActive ? UI_LABELS.library.alreadyOpenAction : UI_LABELS.library.openAction}
              </button>
            )}
          </div>
        </div>

        {/* Quiet Branch Note, Folder & Tags Organizer (Custom Scripts Only) */}
        {isCustom ? (
          readOnly ? (
            (row.branchNote || row.folder || currentTags.length > 0) && (
              <div className="space-y-1.5 pt-2 border-t border-border-subtle/80 text-xs">
                {row.branchNote && (
                  <p className="text-[11.5px] text-text-muted">{row.branchNote}</p>
                )}
                <PreviewMetadataPills
                  folder={row.folder}
                  folderStyles={folderStyles}
                  tags={currentTags}
                  activeFolder={activeFolder}
                  activeTags={activeTags}
                  onToggleFolderFilter={onToggleFolderFilter}
                  onToggleTagFilter={onToggleTagFilter}
                />
              </div>
            )
          ) : (
            <div className="space-y-1.5 pt-2 border-t border-border-subtle/80 text-xs">
              {/* Branch Intention / Note 1-Line Editor */}
              <div className="flex items-center gap-1.5">
                <MessageSquareText className="h-3 w-3 text-text-faint shrink-0" />
                <input
                  type="text"
                  data-native-undo="true"
                  value={branchNoteDraft}
                  onChange={(e) => setBranchNoteDraft(e.target.value)}
                  onBlur={commitBranchNote}
                  onKeyDown={handleBranchNoteKeyDown}
                  placeholder={UI_LABELS.library.branchNotePlaceholder}
                  aria-label={UI_LABELS.library.branchNoteInputAria}
                  className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-0.5 text-[11.5px] text-text-body placeholder:text-text-faint/80 hover:bg-surface-subtle focus:bg-surface-subtle focus:outline-none focus:ring-1 focus:ring-border-main"
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <LibraryFolderCombobox
                  rowKey={rowKey ?? row.id}
                  currentFolder={rowFolder}
                  existingFolders={existingFolders}
                  folderStyles={folderStyles}
                  onCommitFolder={(nextFolder) =>
                    onUpdateMetadata(row.record, {folder: nextFolder})
                  }
                />

                <span
                  aria-hidden="true"
                  className="h-3.5 w-px bg-border-main/80 hidden sm:inline-block"
                />

                <div className="flex flex-1 flex-wrap items-center gap-1.5 min-w-[160px]">
                  <Tag className="h-3 w-3 text-text-faint shrink-0" />
                  {currentTags.map((tag) => {
                    const isTagOn = activeTags.includes(tag);
                    return (
                      <span
                        key={tag}
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                          isTagOn
                            ? 'border-text-main bg-text-main text-surface'
                            : 'border-border-main bg-surface-subtle text-text-muted'
                        }`}
                      >
                        {onToggleTagFilter ? (
                          <button
                            type="button"
                            onClick={() => onToggleTagFilter(tag)}
                            aria-label={UI_LABELS.library.tagFilterAria(tag)}
                            aria-pressed={isTagOn}
                            title={UI_LABELS.library.tagFilterAria(tag)}
                            className="hover:underline underline-offset-2 cursor-pointer"
                          >
                            #{tag}
                          </button>
                        ) : (
                          <span>#{tag}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          aria-label={UI_LABELS.library.removeTagAria(tag)}
                          className={`cursor-pointer ${
                            isTagOn
                              ? 'text-surface/80 hover:text-surface'
                              : 'text-text-faint hover:text-text-main'
                          }`}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    );
                  })}
                  <LibraryTagCombobox
                    rowKey={rowKey ?? row.id}
                    existingTags={existingTags}
                    tagCounts={existingTagCounts}
                    currentTags={currentTags}
                    onAddTag={handleAddTag}
                  />
                </div>
              </div>
            </div>
          )
        ) : (
          <div className="space-y-1.5 pt-2 border-t border-border-subtle/80 text-xs">
            <p className="leading-relaxed text-text-muted">{row.summary}</p>
            {(row.branchNote || row.folder || row.clipUrl || (row.tags && row.tags.length > 0)) && (
              <div className="space-y-1.5 pt-1">
                {row.branchNote && (
                  <p className="text-[11.5px] text-text-body">{row.branchNote}</p>
                )}
                {row.clipUrl && (
                  <div className="flex items-center">
                    <a
                      href={row.clipUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={UI_LABELS.library.previewWatchClipTitle(row.title)}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-border-main bg-surface-subtle hover:bg-surface-muted text-[11px] font-medium text-text-main transition-colors"
                    >
                      <Film className="h-3 w-3 text-text-muted" />
                      <span>{UI_LABELS.library.previewWatchClipAction}</span>
                      <ExternalLink className="h-2.5 w-2.5 text-text-faint" />
                    </a>
                  </div>
                )}
                <PreviewMetadataPills
                  folder={row.folder}
                  folderStyles={folderStyles}
                  tags={row.tags}
                  activeFolder={activeFolder}
                  activeTags={activeTags}
                  onToggleFolderFilter={onToggleFolderFilter}
                  onToggleTagFilter={onToggleTagFilter}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Preview Mode Switcher Strip: [ Preview | Source | Lineage ] */}
      <div className="flex items-center justify-between gap-2 px-5 py-2 border-b border-border-main/80 bg-surface-subtle shrink-0">
        <div className="inline-flex items-center bg-surface-muted p-0.5 rounded-lg border border-border-main">
          <button
            type="button"
            onClick={() => setPreviewMode('structured')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              previewMode === 'structured'
                ? 'bg-surface text-text-main shadow-2xs'
                : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Eye className="h-3 w-3" />
            <span>{UI_LABELS.library.previewModeStructured}</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('source')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              previewMode === 'source'
                ? 'bg-surface text-text-main shadow-2xs'
                : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Code2 className="h-3 w-3" />
            <span>{UI_LABELS.library.previewModeSource}</span>
          </button>
          {hasLineageTab && (
            <button
              type="button"
              onClick={() => setPreviewMode('lineage')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                previewMode === 'lineage'
                  ? 'bg-surface text-text-main shadow-2xs'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              <GitFork className="h-3 w-3 text-sky-500" />
              <span>{UI_LABELS.library.previewModeLineage}</span>
            </button>
          )}
        </div>

        {!isCustom ? (
          <span className="text-[10.5px] text-text-faint truncate">
            {UI_LABELS.library.previewReadOnlyNote}
          </span>
        ) : row.archived === true ? (
          <span className="text-[10.5px] text-text-faint truncate">
            {UI_LABELS.library.previewArchivedNote}
          </span>
        ) : null}
      </div>

      {/* Scrollable Preview Content */}
      <div
        ref={previewScrollRef}
        className="auteur-pane-scroll flex-1 min-h-0 overflow-y-auto px-5 py-4"
      >
        {previewMode === 'lineage' && familyTree ? (
          <div className="space-y-4">
            {familyTree.kind === 'example' && familyTree.exampleFamilyNodes.length > 1 && (
              <div className="space-y-2.5">
                <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-text-faint">
                  {UI_LABELS.library.lineageExampleSeriesHeading}
                </h4>
                <ScriptLineageTree
                  nodes={familyTree.exampleFamilyNodes}
                  activeScriptId={activeScript.id}
                  selectedNodeId={row.kind === 'example' ? row.id : null}
                  nowMs={openedAt}
                  compact
                  onSelectNode={(record) => onSelectRowKey(`example:${record.id}`, familyTree.root?.id)}
                  onActivateNode={(record) => {
                    const matched = examples.find((ex) => ex.id === record.id);
                    if (matched) onOpenExample(matched);
                  }}
                />
              </div>
            )}

            <div className="space-y-2.5">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-text-faint">
                {familyTree.kind === 'example'
                  ? UI_LABELS.library.lineageExampleForksHeading
                  : UI_LABELS.library.lineageHeading}
              </h4>
              {familyTree.nodes.length > 0 ? (
                <ScriptLineageTree
                  nodes={familyTree.nodes}
                  activeScriptId={activeScript.id}
                  selectedNodeId={row.kind === 'custom' ? row.id : null}
                  originExample={familyTree.kind === 'custom' ? familyTree.originExample : null}
                  nowMs={openedAt}
                  compact
                  onSelectNode={(record) => onSelectRowKey(`custom:${record.id}`, record.id)}
                  onActivateNode={(record) => onOpenCustomScript(record)}
                  onSelectOriginExample={(exampleId) => {
                    const matched = examples.find((ex) => ex.id === exampleId);
                    if (matched) onOpenExample(matched);
                  }}
                />
              ) : (
                <p className="text-xs italic text-text-faint">
                  {familyTree.kind === 'example'
                    ? UI_LABELS.library.lineageExampleEmptyNote
                    : UI_LABELS.library.lineageEmptyNote}
                </p>
              )}
            </div>
          </div>
        ) : previewMode === 'source' ? (
          <pre className="whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-text-body bg-surface rounded-xl border border-border-subtle p-4">
            {row.rawText}
          </pre>
        ) : (
          <div className="space-y-5">
            {/* Phase 1 — Staging Overview */}
            <section className="space-y-2">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-text-faint">
                {UI_LABELS.library.previewStagingHeading}
              </h4>
              {preview.stagingBlocks.length === 0 ? (
                <p className="text-xs italic text-text-faint">
                  {UI_LABELS.library.previewNoStaging}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {preview.stagingBlocks.map((block, idx) => {
                    const meta = getMacroBlockMeta(block.kind);
                    return (
                      <div
                        key={`${block.name}-${idx}`}
                        className="rounded-xl border border-border-subtle bg-surface px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`${meta.badgeClass} inline-flex items-center rounded border px-1.5 py-px font-mono text-[9.5px] font-semibold uppercase tracking-wide`}
                          >
                            [{block.name}]
                          </span>
                          <span className="font-mono text-[10px] text-text-faint tabular-nums">
                            {UI_LABELS.source.linesCount(block.lineCount)}
                          </span>
                        </div>
                        {block.excerpt && (
                          <p className="mt-1.5 font-script text-[12.5px] leading-relaxed text-text-body line-clamp-2">
                            {block.excerpt}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Phase 2 — Execution Beats */}
            <section className="space-y-2">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-text-faint">
                {UI_LABELS.library.previewExecutionHeading}
              </h4>
              {preview.previewBeats.length === 0 ? (
                <p className="text-xs italic text-text-faint">
                  {UI_LABELS.library.previewNoBeats}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {preview.previewBeats.map((beat) => (
                    <div
                      key={beat.index}
                      className="flex items-baseline gap-2.5 rounded-xl border border-border-subtle bg-surface px-3 py-2"
                    >
                      <span className="font-mono text-[10.5px] font-semibold text-text-faint tabular-nums shrink-0">
                        S{beat.index}
                      </span>
                      <p className="min-w-0 flex-1 font-script text-[12.5px] leading-relaxed text-text-body line-clamp-2">
                        {beat.raw}
                      </p>
                    </div>
                  ))}
                  {preview.remainingBeatCount > 0 && (
                    <p className="pt-1 text-center font-mono text-[10.5px] text-text-faint">
                      {UI_LABELS.library.previewMoreBeats(preview.remainingBeatCount)}
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Quiet Footer Utility Bar (Custom Scripts Only, Hidden in Read-Only Mode) */}
      {isCustom && !readOnly && (
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-t border-border-subtle bg-surface shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDuplicate(row.record)}
              className={UI_TOKENS.button.actionPill}
            >
              <GitFork className="h-3.5 w-3.5 text-sky-500" />
              <span>{UI_LABELS.library.duplicateAction}</span>
            </button>
            <button
              type="button"
              onClick={() => onExportTxt(row.record)}
              className={UI_TOKENS.button.actionPill}
            >
              <Download className="h-3.5 w-3.5 text-text-muted" />
              <span>{UI_LABELS.library.exportTxtAction}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onRequestDelete(row.record)}
            aria-label={UI_LABELS.library.deleteAria(row.title)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-text-muted hover:bg-red-500/10 hover:text-red-500 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{UI_LABELS.library.deleteAction}</span>
          </button>
        </div>
      )}
    </div>
  );
});

interface PreviewMetadataPillsProps {
  folder?: string;
  folderStyles?: Readonly<FolderStyleMap>;
  tags?: readonly string[];
  activeFolder: string | null;
  activeTags: readonly string[];
  onToggleFolderFilter?: (folder: string) => void;
  onToggleTagFilter?: (tag: string) => void;
}

function PreviewMetadataPills({
  folder,
  folderStyles,
  tags,
  activeFolder,
  activeTags,
  onToggleFolderFilter,
  onToggleTagFilter,
}: PreviewMetadataPillsProps) {
  if (!folder && (!tags || tags.length === 0)) return null;

  const isFolderOn =
    folder !== undefined && activeFolder?.toLowerCase() === folder.toLowerCase();
  const folderStyle = folder ? resolveFolderStyle(folderStyles, folder) : null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {folder &&
        folderStyle &&
        (onToggleFolderFilter ? (
          <button
            type="button"
            onClick={() => onToggleFolderFilter(folder)}
            aria-label={UI_LABELS.library.folderFilterAria(folder)}
            aria-pressed={isFolderOn}
            title={UI_LABELS.library.folderFilterAria(folder)}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] transition-colors cursor-pointer ${
              isFolderOn
                ? 'border-text-main bg-text-main text-surface font-medium'
                : 'border-border-main bg-surface-subtle text-text-muted hover:border-text-muted/60 hover:text-text-main'
            }`}
          >
            <FolderIcon
              iconId={folderStyle.icon}
              colorId={folderStyle.color}
              inheritColor={isFolderOn}
              className="h-2.5 w-2.5 shrink-0"
            />
            <span>{folder}</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md border border-border-main bg-surface-subtle px-1.5 py-0.5 text-[10.5px] text-text-muted">
            <FolderIcon
              iconId={folderStyle.icon}
              colorId={folderStyle.color}
              className="h-2.5 w-2.5 shrink-0"
            />
            <span>{folder}</span>
          </span>
        ))}
      {tags?.map((tag) => {
        const isTagOn = activeTags.includes(tag);
        return onToggleTagFilter ? (
          <button
            key={tag}
            type="button"
            onClick={() => onToggleTagFilter(tag)}
            aria-label={UI_LABELS.library.tagFilterAria(tag)}
            aria-pressed={isTagOn}
            title={UI_LABELS.library.tagFilterAria(tag)}
            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer ${
              isTagOn
                ? 'border-text-main bg-text-main text-surface'
                : 'border-border-main bg-surface-subtle text-text-muted hover:border-text-muted/60 hover:text-text-main'
            }`}
          >
            #{tag}
          </button>
        ) : (
          <span
            key={tag}
            className="inline-flex items-center rounded-md border border-border-main bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
          >
            #{tag}
          </span>
        );
      })}
    </div>
  );
}
