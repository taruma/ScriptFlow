import {useEffect, useMemo, useRef, useState, type RefObject} from 'react';
import {
  AlignJustify,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronDown,
  LayoutList,
  Search,
  Tag,
  X,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  filterAndSortLibraryFacets,
  type LibraryFacets,
  type LibraryListDensity,
  type LibraryRailScope,
  type LibrarySortBy,
} from '../../ui/scriptLibraryView.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';

const SORT_OPTIONS: readonly LibrarySortBy[] = ['recent', 'created', 'title', 'beats'];
const TAG_SEARCH_THRESHOLD = 6;

export interface LibraryFilterBarProps {
  query: string;
  onQueryChange: (next: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  railScope: LibraryRailScope;
  sortBy: LibrarySortBy;
  onSortByChange: (sort: LibrarySortBy) => void;
  density: LibraryListDensity;
  onDensityChange: (density: LibraryListDensity) => void;
  isSortMenuOpen: boolean;
  onToggleSortMenu: () => void;
  onCloseSortMenu: () => void;
  sortMenuRef: RefObject<HTMLDivElement | null>;
  isFilterMenuOpen: boolean;
  onToggleFilterMenu: () => void;
  onCloseFilterMenu: () => void;
  filterTriggerRef: RefObject<HTMLButtonElement | null>;
  filterPopoverRef: RefObject<HTMLDivElement | null>;
  visibleCustomCount: number;
  readOnly?: boolean;
  isBulkMode: boolean;
  onToggleBulkMode: () => void;
  facets: LibraryFacets;
  hasAvailableTags: boolean;
  hasTagFilters: boolean;
  activeTags: readonly string[];
  onToggleTag: (tag: string) => void;
  onClearTagFilters: () => void;
}

/**
 * Center-column toolbar for ScriptLibraryModal:
 * - Full-text search input
 * - Single clean control row: Sort, Multi-Tag AND filter popover (stays open while toggling),
 *   Compact/Comfortable density switch, and Bulk Select toggle
 * - Active-only multi-tag chip strip
 */
export function LibraryFilterBar({
  query,
  onQueryChange,
  searchInputRef,
  railScope,
  sortBy,
  onSortByChange,
  density,
  onDensityChange,
  isSortMenuOpen,
  onToggleSortMenu,
  onCloseSortMenu,
  sortMenuRef,
  isFilterMenuOpen,
  onToggleFilterMenu,
  onCloseFilterMenu,
  filterTriggerRef,
  filterPopoverRef,
  visibleCustomCount,
  readOnly = false,
  isBulkMode,
  onToggleBulkMode,
  facets,
  hasAvailableTags,
  hasTagFilters,
  activeTags,
  onToggleTag,
  onClearTagFilters,
}: LibraryFilterBarProps) {
  const [tagQuery, setTagQuery] = useState<string>('');
  const tagSearchInputRef = useRef<HTMLInputElement | null>(null);

  const showTagSearch = facets.tags.length > TAG_SEARCH_THRESHOLD;
  const canBulkSelect = !readOnly && railScope !== 'examples' && visibleCustomCount > 0;

  useEffect(() => {
    if (!isFilterMenuOpen) {
      setTagQuery('');
      return;
    }
    if (showTagSearch) {
      const id = requestAnimationFrame(() => {
        tagSearchInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isFilterMenuOpen, showTagSearch]);

  const filteredFacets = useMemo(
    () => filterAndSortLibraryFacets(facets, tagQuery),
    [facets, tagQuery]
  );

  return (
    <div className="px-3.5 py-2.5 border-b border-border-subtle space-y-2 shrink-0">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-faint"
        />
        <input
          ref={searchInputRef}
          type="text"
          data-native-undo="true"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={UI_LABELS.library.searchPlaceholder}
          aria-label={UI_LABELS.library.searchAria}
          className={UI_TOKENS.input.search}
        />
        {query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              searchInputRef.current?.focus();
            }}
            aria-label={UI_LABELS.library.clearSearchAria}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-text-faint hover:bg-surface-muted hover:text-text-main transition-colors cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Utility Row: Sort + Multi-Tag Filter (left) · Density + Bulk Select (right) */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <div ref={sortMenuRef} className="relative">
            <button
              type="button"
              aria-label={UI_LABELS.library.sortAria}
              aria-haspopup="menu"
              aria-expanded={isSortMenuOpen}
              onClick={() => {
                onCloseFilterMenu();
                onToggleSortMenu();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                isSortMenuOpen
                  ? 'border-border-main bg-surface-muted text-text-main'
                  : 'border-border-main bg-surface text-text-body hover:bg-surface-subtle hover:text-text-main'
              }`}
            >
              <ArrowUpDown className="h-3 w-3 text-text-faint shrink-0" />
              <span>{UI_LABELS.library.sortOptions[sortBy]}</span>
              <ChevronDown
                className={`h-3 w-3 text-text-faint shrink-0 transition-transform duration-150 ${
                  isSortMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isSortMenuOpen && (
              <div
                role="menu"
                aria-label={UI_LABELS.library.sortAria}
                className="absolute top-full left-0 mt-1.5 w-40 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main py-1"
              >
                {SORT_OPTIONS.map((opt) => {
                  const isActiveSort = sortBy === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActiveSort}
                      onClick={() => {
                        onSortByChange(opt);
                        onCloseSortMenu();
                      }}
                      className={`w-full text-left px-3 py-1.5 text-[11.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isActiveSort
                          ? 'bg-surface-muted font-semibold text-text-main'
                          : 'font-medium text-text-body hover:bg-surface-subtle hover:text-text-main'
                      }`}
                    >
                      <span>{UI_LABELS.library.sortOptions[opt]}</span>
                      {isActiveSort && <Check className="h-3 w-3 text-text-main shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {hasAvailableTags && (
            <button
              ref={filterTriggerRef}
              type="button"
              aria-label={UI_LABELS.library.tagsFilterAria}
              aria-haspopup="dialog"
              aria-expanded={isFilterMenuOpen}
              onClick={() => {
                onCloseSortMenu();
                onToggleFilterMenu();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                isFilterMenuOpen || hasTagFilters
                  ? 'border-border-main bg-surface-muted text-text-main'
                  : 'border-border-main bg-surface text-text-body hover:bg-surface-subtle hover:text-text-main'
              }`}
            >
              <Tag
                className={`h-3 w-3 shrink-0 ${
                  isFilterMenuOpen || hasTagFilters ? 'text-text-main' : 'text-text-faint'
                }`}
              />
              <span>{UI_LABELS.library.tagsFilterButton}</span>
              {activeTags.length > 0 && (
                <span className="inline-flex items-center justify-center min-w-[15px] h-[15px] px-1 rounded-full bg-text-main text-surface font-mono text-[9.5px] font-semibold tabular-nums leading-none">
                  {activeTags.length}
                </span>
              )}
              <ChevronDown
                className={`h-3 w-3 text-text-faint shrink-0 transition-transform duration-150 ${
                  isFilterMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Compact / Comfortable Density Switch */}
          <div
            role="group"
            aria-label={UI_LABELS.library.densityAria}
            className="inline-flex items-center rounded-lg border border-border-main bg-surface-muted p-0.5"
          >
            <button
              type="button"
              aria-pressed={density === 'compact'}
              title={UI_LABELS.library.densityCompactTitle}
              aria-label={UI_LABELS.library.densityCompact}
              onClick={() => onDensityChange('compact')}
              className={`rounded-md p-1 transition-colors cursor-pointer ${
                density === 'compact'
                  ? 'bg-surface text-text-main shadow-2xs'
                  : 'text-text-faint hover:text-text-main'
              }`}
            >
              <AlignJustify className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-pressed={density === 'comfortable'}
              title={UI_LABELS.library.densityComfortableTitle}
              aria-label={UI_LABELS.library.densityComfortable}
              onClick={() => onDensityChange('comfortable')}
              className={`rounded-md p-1 transition-colors cursor-pointer ${
                density === 'comfortable'
                  ? 'bg-surface text-text-main shadow-2xs'
                  : 'text-text-faint hover:text-text-main'
              }`}
            >
              <LayoutList className="h-3 w-3" />
            </button>
          </div>

          {canBulkSelect && (
            <button
              type="button"
              onClick={onToggleBulkMode}
              aria-label={UI_LABELS.library.selectModeAria}
              aria-pressed={isBulkMode}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                isBulkMode
                  ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                  : 'border-border-main bg-surface text-text-muted hover:bg-surface-subtle hover:text-text-main'
              }`}
            >
              <CheckSquare className="h-3 w-3" />
              <span>
                {isBulkMode
                  ? UI_LABELS.library.selectModeDone
                  : UI_LABELS.library.selectModeButton}
              </span>
            </button>
          )}
        </div>

        {/* Multi-Tag AND Filter Popover (stays open while toggling multiple tags) */}
        {hasAvailableTags && isFilterMenuOpen && (
          <div
            ref={filterPopoverRef}
            role="dialog"
            aria-label={UI_LABELS.library.tagsFilterMenuAria}
            className="absolute top-full left-0 right-0 mt-1.5 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main"
          >
            {showTagSearch && (
              <div className="px-2.5 py-2 border-b border-border-subtle bg-surface-subtle">
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-text-faint"
                  />
                  <input
                    ref={tagSearchInputRef}
                    type="text"
                    data-native-undo="true"
                    value={tagQuery}
                    onChange={(e) => setTagQuery(e.target.value)}
                    placeholder={UI_LABELS.library.tagsFilterSearchPlaceholder}
                    aria-label={UI_LABELS.library.tagsFilterSearchPlaceholder}
                    className="w-full rounded-lg border border-border-main bg-surface pl-7 pr-6 py-1 text-[11px] text-text-body placeholder:text-text-faint focus:border-text-muted focus:outline-none"
                  />
                  {tagQuery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setTagQuery('');
                        tagSearchInputRef.current?.focus();
                      }}
                      aria-label={UI_LABELS.library.filterClearSearchAria}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-text-faint hover:bg-surface-muted hover:text-text-main transition-colors cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="max-h-[240px] overflow-y-auto auteur-pane-scroll p-2.5">
              {filteredFacets.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {filteredFacets.tags.map((tag) => {
                    const isOn = activeTags.includes(tag);
                    const count = facets.tagCounts[tag] ?? 0;
                    return (
                      <button
                        key={`tag:${tag}`}
                        type="button"
                        aria-label={UI_LABELS.library.tagFilterAria(tag)}
                        aria-pressed={isOn}
                        onClick={() => onToggleTag(tag)}
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer ${
                          isOn
                            ? 'border-text-main bg-text-main text-surface'
                            : 'border-border-subtle bg-surface-subtle text-text-muted hover:border-border-main hover:text-text-main'
                        }`}
                      >
                        {isOn && <Check className="h-2.5 w-2.5 shrink-0" />}
                        <span>#{tag}</span>
                        {count > 0 && (
                          <span className="text-[9.5px] opacity-65 tabular-nums">{count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="py-3 text-center text-[11px] text-text-faint">
                  {UI_LABELS.library.tagsFilterEmpty}
                </p>
              )}
            </div>

            {hasTagFilters && (
              <div className="flex items-center justify-end px-2.5 py-1.5 border-t border-border-subtle bg-surface-subtle">
                <button
                  type="button"
                  onClick={() => {
                    onClearTagFilters();
                    onCloseFilterMenu();
                  }}
                  className="text-[10.5px] font-medium text-text-muted hover:text-text-main underline underline-offset-2 cursor-pointer"
                >
                  {UI_LABELS.library.tagsFilterClearAll}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Multi-Tag Filter Chips */}
      {hasTagFilters && (
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          {activeTags.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-label={UI_LABELS.library.clearTagFilterAria(tag)}
              onClick={() => onToggleTag(tag)}
              className="inline-flex items-center gap-1 rounded-md border border-text-main bg-text-main text-surface px-1.5 py-0.5 font-mono text-[10px] font-medium transition-opacity hover:opacity-90 cursor-pointer"
            >
              <span>#{tag}</span>
              <X className="h-2.5 w-2.5 shrink-0 opacity-75" />
            </button>
          ))}

          {activeTags.length > 1 && (
            <button
              type="button"
              onClick={onClearTagFilters}
              className="text-[10.5px] text-text-faint hover:text-text-main underline underline-offset-2 cursor-pointer ml-0.5"
            >
              {UI_LABELS.library.tagsFilterClearAll}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
