import {
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  GitFork,
  Pin,
  Square,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  formatRelativeUpdatedTime,
  getFolderColorOption,
  resolveFolderStyle,
  resolveTopologyTone,
  type ActiveScriptRef,
  type FastExecutionMetrics,
  type FolderStyleMap,
  type LibraryListDensity,
  type LibraryRailScope,
  type LibraryRowItem,
  type PaginatedLibraryRows,
} from '../../ui/scriptLibraryView.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {FolderIcon} from './FolderIcon.tsx';
import {getLibraryRowKey} from './useLibraryModalNavigation.ts';

export interface LibraryRowListProps {
  paginated: PaginatedLibraryRows;
  visibleMetrics: readonly FastExecutionMetrics[];
  selectedIndex: number;
  activeScript: ActiveScriptRef;
  openedAt: number;
  density: LibraryListDensity;
  isBulkMode: boolean;
  checkedIds: ReadonlySet<string>;
  query: string;
  hasTagFilters: boolean;
  railScope: LibraryRailScope;
  folderStyles?: Readonly<FolderStyleMap>;
  registerRowRef: (index: number, el: HTMLDivElement | null) => void;
  onSelectKey: (rowKey: string) => void;
  onToggleExpandFamily: (rootId: string) => void;
  onToggleCheckedId: (id: string, shiftKey?: boolean) => void;
  onOpenRow: (row: LibraryRowItem) => void;
  onShowMore: () => void;
}

function getBranchIndentClass(depth: number): string {
  if (depth <= 0) return 'pl-3';
  if (depth === 1) return 'pl-6';
  if (depth === 2) return 'pl-9';
  return 'pl-11';
}

function resolveEmptyStateMessage(
  query: string,
  hasTagFilters: boolean,
  railScope: LibraryRailScope
): string {
  if (query.trim().length > 0 || hasTagFilters) {
    return UI_LABELS.library.emptySearch;
  }
  if (typeof railScope === 'object') {
    return UI_LABELS.library.emptyFolder(railScope.name);
  }
  switch (railScope) {
    case 'archived':
      return UI_LABELS.library.emptyArchived;
    case 'pinned':
      return UI_LABELS.library.emptyPinned;
    case 'unfiled':
      return UI_LABELS.library.emptyUnfiled;
    case 'examples':
      return UI_LABELS.library.emptyAll;
    default:
      return UI_LABELS.library.emptyCustom;
  }
}

/**
 * Scrollable paginated listbox for ScriptLibraryModal:
 * - Supports Compact (~40px single-line scanning) and Comfortable editorial rows
 * - Collapsible root families with `[▾ N branches]` toggles and split-archive parent hints
 * - Shift+Click range selection in bulk mode
 */
export function LibraryRowList({
  paginated,
  visibleMetrics,
  selectedIndex,
  activeScript,
  openedAt,
  density,
  isBulkMode,
  checkedIds,
  query,
  hasTagFilters,
  railScope,
  folderStyles,
  registerRowRef,
  onSelectKey,
  onToggleExpandFamily,
  onToggleCheckedId,
  onOpenRow,
  onShowMore,
}: LibraryRowListProps) {
  const emptyMessage = resolveEmptyStateMessage(query, hasTagFilters, railScope);
  const isCompact = density === 'compact';

  return (
    <div
      role="listbox"
      aria-label={UI_LABELS.library.title}
      className="auteur-pane-scroll flex-1 min-h-0 overflow-y-auto divide-y divide-border-subtle/70"
    >
      {paginated.visible.length === 0 ? (
        <div className="px-6 py-12 text-center text-xs leading-relaxed text-text-faint">
          {emptyMessage}
        </div>
      ) : (
        <>
          {paginated.visible.map((row, index) => {
            const rowKey = getLibraryRowKey(row);
            const isSelected = index === selectedIndex;
            const isActive = activeScript.kind === row.kind && activeScript.id === row.id;
            const metrics = visibleMetrics[index];
            const beatCount = metrics?.beatCount ?? 0;
            const topologyLabel =
              row.kind === 'example'
                ? row.topology
                : UI_LABELS.graph.topologyLabels[metrics?.topology ?? 'empty'];
            const topologyStyle = UI_TOKENS.topology[resolveTopologyTone(
              row.kind === 'example' ? row.topology : (metrics?.topology ?? 'empty')
            )];
            const isChecked = row.kind === 'custom' && checkedIds.has(row.id);
            const depth = row.depth ?? 0;
            const isChildBranch = depth >= 1;
            const isArchivedRow = row.kind === 'custom' && row.archived === true;
            const hasCollapsibleBranches =
              row.depth === 0 &&
              row.rootId !== undefined &&
              (row.branchCount ?? 0) > 0;
            const rowFolderStyle =
              row.folder && typeof railScope !== 'object'
                ? resolveFolderStyle(folderStyles, row.folder)
                : null;
            const rowFolderColor = rowFolderStyle
              ? getFolderColorOption(rowFolderStyle.color)
              : null;

            return (
              <div
                key={rowKey}
                ref={(el) => registerRowRef(index, el)}
                role="option"
                aria-selected={isSelected}
                onClick={(e) => {
                  if (isBulkMode && row.kind === 'custom') {
                    if (e.shiftKey) {
                      e.preventDefault();
                    }
                    onToggleCheckedId(row.id, e.shiftKey);
                    onSelectKey(rowKey);
                    return;
                  }
                  onSelectKey(rowKey);
                  if (
                    typeof window !== 'undefined' &&
                    window.matchMedia('(max-width: 767px)').matches
                  ) {
                    onOpenRow(row);
                  }
                }}
                onDoubleClick={() => {
                  if (!isBulkMode) {
                    onOpenRow(row);
                  }
                }}
                className={`relative flex ${isCompact ? 'items-center py-2' : 'items-start py-2.5'} gap-2 ${getBranchIndentClass(depth)} pr-3 border-l-2 transition-colors cursor-pointer select-none ${
                  isSelected
                    ? 'border-l-text-main bg-surface-muted/75'
                    : isChildBranch
                      ? 'border-l-transparent bg-surface-subtle/30 hover:bg-surface-subtle/80'
                      : 'border-l-transparent bg-surface hover:bg-surface-subtle/70'
                }`}
              >
                {isChildBranch && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-0 bottom-0 w-px bg-border-main/70"
                  />
                )}

                {isBulkMode && (
                  <button
                    type="button"
                    disabled={row.kind !== 'custom'}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (row.kind === 'custom') onToggleCheckedId(row.id, e.shiftKey);
                    }}
                    aria-label={UI_LABELS.library.selectRowAria(row.title)}
                    className={`${isCompact ? '' : 'mt-0.5'} shrink-0 ${
                      row.kind !== 'custom'
                        ? 'opacity-25 cursor-not-allowed'
                        : 'text-text-muted hover:text-text-main cursor-pointer'
                    }`}
                  >
                    {isChecked ? (
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                )}

                {isCompact ? (
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isChildBranch && (
                          <GitFork className="h-3 w-3 text-sky-500/80 shrink-0" />
                        )}
                        {row.kind === 'custom' && row.pinned && (
                          <Pin
                            aria-label={UI_LABELS.library.pinnedBadge}
                            className="h-3 w-3 text-text-muted shrink-0"
                          />
                        )}
                        {isArchivedRow && (
                          <Archive
                            aria-label={UI_LABELS.library.archivedBadge}
                            className="h-3 w-3 text-text-faint shrink-0"
                          />
                        )}
                        {row.folder && rowFolderStyle && rowFolderColor && typeof railScope !== 'object' && (
                          <span
                            title={UI_LABELS.library.folderIndicatorTitle(row.folder)}
                            aria-label={UI_LABELS.library.folderIndicatorTitle(row.folder)}
                            className={`inline-flex h-4 w-4 items-center justify-center rounded border ${rowFolderColor.badgeBgClass} ${rowFolderColor.badgeBorderClass} shrink-0`}
                          >
                            <FolderIcon
                              iconId={rowFolderStyle.icon}
                              colorId={rowFolderStyle.color}
                              className="h-2.5 w-2.5 shrink-0"
                            />
                          </span>
                        )}
                        <span
                          className={`truncate font-serif text-[12.5px] font-bold tracking-tight ${
                            isArchivedRow ? 'text-text-muted' : 'text-text-main'
                          }`}
                        >
                          {row.title}
                        </span>
                        {isActive && (
                          <span className="font-mono text-[9px] font-semibold uppercase tracking-wide text-text-muted shrink-0">
                            · {UI_LABELS.library.activeBadge}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] text-text-faint tabular-nums">
                        {hasCollapsibleBranches && row.rootId && row.branchCount ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleExpandFamily(row.rootId!);
                            }}
                            onDoubleClick={(e) => e.stopPropagation()}
                            aria-expanded={Boolean(row.isFamilyExpanded)}
                            aria-label={
                              row.isFamilyExpanded
                                ? UI_LABELS.library.collapseBranchesAria(row.title, row.branchCount)
                                : UI_LABELS.library.expandBranchesAria(row.title, row.branchCount)
                            }
                            className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] text-text-muted hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer"
                          >
                            {row.isFamilyExpanded ? (
                              <ChevronDown className="h-2.5 w-2.5 shrink-0" />
                            ) : (
                              <ChevronRight className="h-2.5 w-2.5 shrink-0" />
                            )}
                            <span>{row.branchCount}</span>
                          </button>
                        ) : null}

                        {row.kind === 'custom' ? (
                          <>
                            <span>{beatCount}S</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeUpdatedTime(row.updatedAt, openedAt)}</span>
                          </>
                        ) : (
                          <span>{beatCount}S</span>
                        )}
                      </div>
                    </div>

                    {row.matchSnippet && (
                      <p className="truncate font-script text-[10.5px] italic text-text-muted">
                        “{row.matchSnippet}”
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isChildBranch && (
                          <GitFork className="h-3 w-3 text-sky-500/80 shrink-0" />
                        )}
                        {row.kind === 'custom' && row.pinned && (
                          <Pin
                            aria-label={UI_LABELS.library.pinnedBadge}
                            className="h-3 w-3 text-text-muted shrink-0"
                          />
                        )}
                        {isArchivedRow && (
                          <Archive
                            aria-label={UI_LABELS.library.archivedBadge}
                            className="h-3 w-3 text-text-faint shrink-0"
                          />
                        )}
                        <span
                          className={`truncate font-serif text-[13px] font-bold tracking-tight ${
                            isArchivedRow ? 'text-text-muted' : 'text-text-main'
                          }`}
                        >
                          {row.title}
                        </span>
                        {isActive && (
                          <span className="inline-flex shrink-0 items-center rounded border border-border-main bg-surface-muted px-1.5 py-px font-mono text-[9px] font-semibold uppercase tracking-wide text-text-muted">
                            {UI_LABELS.library.activeBadge}
                          </span>
                        )}
                      </div>

                      {hasCollapsibleBranches && row.rootId && row.branchCount && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleExpandFamily(row.rootId!);
                          }}
                          onDoubleClick={(e) => e.stopPropagation()}
                          aria-expanded={Boolean(row.isFamilyExpanded)}
                          aria-label={
                            row.isFamilyExpanded
                              ? UI_LABELS.library.collapseBranchesAria(row.title, row.branchCount)
                              : UI_LABELS.library.expandBranchesAria(row.title, row.branchCount)
                          }
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-border-main bg-surface-subtle px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-text-muted hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer"
                        >
                          {row.isFamilyExpanded ? (
                            <ChevronDown className="h-2.5 w-2.5 shrink-0" />
                          ) : (
                            <ChevronRight className="h-2.5 w-2.5 shrink-0" />
                          )}
                          <span>{UI_LABELS.library.branchCountLabel(row.branchCount)}</span>
                        </button>
                      )}
                    </div>

                    {/* Zero-pill inline metadata line */}
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-text-faint tabular-nums">
                      <span
                        className="inline-flex items-center gap-1 font-medium truncate"
                        style={{color: topologyStyle.textVar}}
                      >
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{backgroundColor: topologyStyle.textVar}}
                        />
                        <span className="truncate">{topologyLabel}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      {row.kind === 'example' ? (
                        <>
                          <span>
                            {beatCount} {UI_LABELS.topBar.beatUnit(beatCount)}
                          </span>
                          {row.parentTitle && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 text-text-muted truncate max-w-[140px]">
                                <span aria-hidden="true">↳</span>
                                <span className="truncate">
                                  {UI_LABELS.library.fromParentLabel(row.parentTitle)}
                                </span>
                              </span>
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          <span>
                            {beatCount} {UI_LABELS.topBar.beatUnit(beatCount)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeUpdatedTime(row.updatedAt, openedAt)}</span>
                          {row.parentTitle && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 text-text-muted truncate max-w-[165px]">
                                <span aria-hidden="true">↳</span>
                                <span className="truncate">
                                  {UI_LABELS.library.fromParentLabel(row.parentTitle)}
                                  {row.parentArchived
                                    ? ` ${UI_LABELS.library.parentArchivedSuffix}`
                                    : ''}
                                </span>
                              </span>
                            </>
                          )}
                          {row.folder && rowFolderStyle && typeof railScope !== 'object' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                title={UI_LABELS.library.folderIndicatorTitle(row.folder)}
                                className="inline-flex items-center gap-1 text-text-muted truncate max-w-[120px]"
                              >
                                <FolderIcon
                                  iconId={rowFolderStyle.icon}
                                  colorId={rowFolderStyle.color}
                                  className="h-2.5 w-2.5 shrink-0"
                                />
                                <span className="truncate">{row.folder}</span>
                              </span>
                            </>
                          )}
                        </>
                      )}
                    </div>

                    {row.branchNote && (
                      <p className="truncate text-[11px] text-text-muted">{row.branchNote}</p>
                    )}

                    {row.tags && row.tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[9.5px] text-text-faint">
                        {row.tags.slice(0, 3).map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                        {row.tags.length > 3 && <span>+{row.tags.length - 3}</span>}
                      </div>
                    )}

                    {row.matchSnippet && (
                      <p className="truncate font-script text-[11px] italic text-text-muted">
                        “{row.matchSnippet}”
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {paginated.hasMore && (
            <div className="px-4 py-2.5 bg-surface text-center">
              <button
                type="button"
                onClick={onShowMore}
                className={UI_TOKENS.button.secondary}
              >
                {UI_LABELS.library.showMore(paginated.remainingCount)}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
