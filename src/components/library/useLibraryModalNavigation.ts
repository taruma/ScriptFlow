import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type {BundledExample} from '../../data/examples/index.ts';
import type {ScriptRecord} from '../../ui/scriptLibraryDb.ts';
import {
  buildLibraryRows,
  collectLibraryFacets,
  collectLibraryRailCounts,
  LIBRARY_PAGE_SIZE,
  loadLibraryPreferences,
  paginateLibraryRows,
  resolveExampleLineage,
  resolveScriptLineage,
  resolveValidLibraryScope,
  saveLibraryPreferences,
  scanExecutionMetricsFast,
  stepLibrarySelectionIndex,
  type ActiveScriptRef,
  type FastExecutionMetrics,
  type LibraryFacets,
  type LibraryListDensity,
  type LibraryRailCounts,
  type LibraryRailScope,
  type LibraryRowItem,
  type LibrarySortBy,
  type PaginatedLibraryRows,
} from '../../ui/scriptLibraryView.ts';

export function getLibraryRowKey(row: Pick<LibraryRowItem, 'kind' | 'id'>): string {
  return `${row.kind}:${row.id}`;
}

export interface UseLibraryModalNavigationOptions {
  customScripts: readonly ScriptRecord[];
  examples: readonly BundledExample[];
  activeScript: ActiveScriptRef;
  isConfirmDialogOpen: boolean;
  onOpenCustomScript: (record: ScriptRecord) => void;
  onOpenExample: (example: BundledExample) => void;
  onForkExample: (example: BundledExample) => void;
  onClose: () => void;
}

export interface UseLibraryModalNavigationResult {
  railScope: LibraryRailScope;
  setRailScope: (scope: LibraryRailScope) => void;
  railCounts: LibraryRailCounts;
  sortBy: LibrarySortBy;
  setSortBy: (sort: LibrarySortBy) => void;
  density: LibraryListDensity;
  setDensity: (density: LibraryListDensity) => void;
  query: string;
  setQuery: (query: string) => void;
  activeTags: readonly string[];
  toggleTagFilter: (tag: string) => void;
  clearTagFilters: () => void;
  selectedKey: string | null;
  setSelectedKey: (key: string | null) => void;
  expandedRootIds: ReadonlySet<string>;
  toggleExpandFamily: (rootId: string) => void;
  ensureFamilyExpanded: (scriptId: string) => void;
  isBulkMode: boolean;
  toggleBulkMode: () => void;
  exitBulkMode: () => void;
  checkedIds: ReadonlySet<string>;
  toggleCheckedId: (id: string, shiftKey?: boolean) => void;
  toggleSelectAllVisible: () => void;
  isSortMenuOpen: boolean;
  setIsSortMenuOpen: (next: boolean | ((prev: boolean) => boolean)) => void;
  isFilterMenuOpen: boolean;
  setIsFilterMenuOpen: (next: boolean | ((prev: boolean) => boolean)) => void;
  openedAt: number;
  searchInputRef: RefObject<HTMLInputElement | null>;
  sortMenuRef: RefObject<HTMLDivElement | null>;
  filterTriggerRef: RefObject<HTMLButtonElement | null>;
  filterPopoverRef: RefObject<HTMLDivElement | null>;
  registerRowRef: (index: number, el: HTMLDivElement | null) => void;
  facets: LibraryFacets;
  existingFolders: string[];
  existingTags: string[];
  existingTagCounts: Readonly<Record<string, number>>;
  filteredRows: LibraryRowItem[];
  paginated: PaginatedLibraryRows;
  visibleMetrics: FastExecutionMetrics[];
  selectedIndex: number;
  selectedRow: LibraryRowItem | null;
  visibleCustomRecords: ScriptRecord[];
  selectedBulkRecords: ScriptRecord[];
  hasTagFilters: boolean;
  hasAvailableTags: boolean;
  handleOpenRow: (row: LibraryRowItem) => void;
  handleForkAndClose: (example: BundledExample) => void;
  handleShowMore: () => void;
}

/**
 * Stateful navigation, slim-rail scoping, persisted preferences (railScope, sortBy, density),
 * multi-tag AND filtering, Shift+Click range selection, auto-pruned bulk selection,
 * popover outside-click, scroll-into-view, and keyboard controller for ScriptLibraryModal.
 */
export function useLibraryModalNavigation({
  customScripts,
  examples,
  activeScript,
  isConfirmDialogOpen,
  onOpenCustomScript,
  onOpenExample,
  onForkExample,
  onClose,
}: UseLibraryModalNavigationOptions): UseLibraryModalNavigationResult {
  const railCounts = useMemo(
    () => collectLibraryRailCounts(customScripts, examples),
    [customScripts, examples]
  );

  const initialPrefsRef = useRef<ReturnType<typeof loadLibraryPreferences> | null>(null);
  if (!initialPrefsRef.current) {
    const loaded = loadLibraryPreferences();
    initialPrefsRef.current = {
      ...loaded,
      railScope: resolveValidLibraryScope(
        loaded.railScope,
        railCounts.folders.map((f) => f.name)
      ),
    };
  }
  const initialPrefs = initialPrefsRef.current;

  const [railScope, setRailScopeState] = useState<LibraryRailScope>(initialPrefs.railScope);
  const [sortBy, setSortBy] = useState<LibrarySortBy>(initialPrefs.sortBy);
  const [density, setDensity] = useState<LibraryListDensity>(initialPrefs.density);
  const [query, setQuery] = useState<string>('');
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [visibleLimit, setVisibleLimit] = useState<number>(LIBRARY_PAGE_SIZE);
  const [selectedKey, setSelectedKey] = useState<string | null>(
    () => `${activeScript.kind}:${activeScript.id}`
  );
  const [isBulkMode, setIsBulkMode] = useState<boolean>(false);
  const [checkedIds, setCheckedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [isSortMenuOpen, setIsSortMenuOpen] = useState<boolean>(false);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState<boolean>(false);
  const [openedAt] = useState<number>(() => Date.now());

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const filterTriggerRef = useRef<HTMLButtonElement | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const shouldScrollSelectedIntoViewRef = useRef<boolean>(false);
  const lastCheckedIdRef = useRef<string | null>(null);

  // Persist remembered browsing preferences (railScope, sortBy, density) — never query or tags
  useEffect(() => {
    saveLibraryPreferences({railScope, sortBy, density});
  }, [railScope, sortBy, density]);

  // If browsing a specific folder that becomes empty (renamed, merged, archived, deleted), fall back to All Active
  useEffect(() => {
    if (typeof railScope !== 'object') return;
    const valid = resolveValidLibraryScope(
      railScope,
      railCounts.folders.map((f) => f.name)
    );
    if (typeof valid === 'string') {
      setRailScopeState(valid);
    } else if (valid.name !== railScope.name) {
      setRailScopeState(valid);
    }
  }, [railScope, railCounts.folders]);

  // Exit bulk mode when switching to read-only Examples rail scope
  useEffect(() => {
    if (railScope === 'examples' && isBulkMode) {
      setIsBulkMode(false);
      setCheckedIds(new Set());
      lastCheckedIdRef.current = null;
    }
  }, [railScope, isBulkMode]);

  const setRailScope = useCallback((nextScope: LibraryRailScope) => {
    setRailScopeState(nextScope);
    lastCheckedIdRef.current = null;
  }, []);

  const lineageIndex = useMemo(
    () => resolveScriptLineage(customScripts, examples),
    [customScripts, examples]
  );

  const exampleLineageIndex = useMemo(
    () => resolveExampleLineage(examples),
    [examples]
  );

  const [expandedRootIds, setExpandedRootIds] = useState<ReadonlySet<string>>(() => {
    const rootId =
      activeScript.kind === 'custom'
        ? lineageIndex.nodeById.get(activeScript.id)?.rootId
        : exampleLineageIndex.nodeById.get(activeScript.id)?.rootId;
    return rootId ? new Set([rootId]) : new Set();
  });

  // Auto-expand the family containing the currently active custom script or branched example
  useEffect(() => {
    const rootId =
      activeScript.kind === 'custom'
        ? lineageIndex.nodeById.get(activeScript.id)?.rootId
        : exampleLineageIndex.nodeById.get(activeScript.id)?.rootId;
    if (!rootId) return;
    setExpandedRootIds((prev) => {
      if (prev.has(rootId)) return prev;
      const next = new Set(prev);
      next.add(rootId);
      return next;
    });
  }, [activeScript.kind, activeScript.id, lineageIndex, exampleLineageIndex]);

  // Global custom facets (across active + archived custom scripts) for folder/tag autocompletes
  const allCustomFacets = useMemo(() => {
    const active = collectLibraryFacets(customScripts, [], 'custom', 'all-active');
    const archived = collectLibraryFacets(customScripts, [], 'custom', 'archived');
    const folderSet = new Map<string, string>();
    for (const f of [...active.folders, ...archived.folders]) {
      const key = f.toLowerCase();
      if (!folderSet.has(key)) folderSet.set(key, f);
    }
    const tagCounts: Record<string, number> = {...active.tagCounts};
    for (const [tag, count] of Object.entries(archived.tagCounts)) {
      tagCounts[tag] = (tagCounts[tag] ?? 0) + count;
    }
    return {
      folders: Array.from(folderSet.values()).sort((a, b) =>
        a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'})
      ),
      tags: Object.keys(tagCounts).sort((a, b) =>
        a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'})
      ),
      tagCounts,
    };
  }, [customScripts]);

  // Scope-local facets for the center-pane Multi-Tag Filter popover
  const facets = useMemo(
    () => collectLibraryFacets(customScripts, examples, 'all', railScope),
    [customScripts, examples, railScope]
  );

  // Prune any active tag filters no longer present in the active rail scope
  useEffect(() => {
    if (activeTags.length === 0) return;
    const valid = new Set(facets.tags);
    const next = activeTags.filter((t) => valid.has(t));
    if (next.length !== activeTags.length) {
      setActiveTags(next);
    }
  }, [facets.tags, activeTags]);

  const filteredRows = useMemo(
    () =>
      buildLibraryRows(customScripts, examples, 'all', query, {
        railScope,
        sortBy,
        tags: activeTags,
        expandedRootIds,
        activeScriptId: activeScript.id,
      }),
    [
      customScripts,
      examples,
      railScope,
      query,
      sortBy,
      activeTags,
      expandedRootIds,
      activeScript.id,
    ]
  );

  const paginated = useMemo(
    () => paginateLibraryRows(filteredRows, visibleLimit),
    [filteredRows, visibleLimit]
  );

  const visibleMetrics = useMemo(
    () => paginated.visible.map((row) => scanExecutionMetricsFast(row.rawText)),
    [paginated.visible]
  );

  const selectedIndex = useMemo(() => {
    if (filteredRows.length === 0) return -1;
    if (selectedKey) {
      const idx = filteredRows.findIndex((row) => getLibraryRowKey(row) === selectedKey);
      if (idx !== -1) return idx;
    }
    return 0;
  }, [filteredRows, selectedKey]);

  const selectedRow = selectedIndex >= 0 ? (filteredRows[selectedIndex] ?? null) : null;

  // Focus search input on open
  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  // Reset pagination when scope/search/sort/tags change
  useEffect(() => {
    setVisibleLimit(LIBRARY_PAGE_SIZE);
  }, [railScope, query, sortBy, activeTags]);

  // Keep keyboard-selected row visible inside the scroll container (never on mount or hover)
  useEffect(() => {
    if (selectedIndex < 0) return;
    if (selectedIndex >= visibleLimit) {
      setVisibleLimit(Math.ceil((selectedIndex + 1) / LIBRARY_PAGE_SIZE) * LIBRARY_PAGE_SIZE);
      return;
    }
    if (!shouldScrollSelectedIntoViewRef.current) return;
    shouldScrollSelectedIntoViewRef.current = false;
    const rowEl = rowRefs.current.get(selectedIndex);
    rowEl?.scrollIntoView({block: 'nearest'});
  }, [selectedIndex, visibleLimit]);

  const visibleCustomRecords = useMemo(
    () =>
      filteredRows
        .filter((r): r is Extract<LibraryRowItem, {kind: 'custom'}> => r.kind === 'custom')
        .map((r) => r.record),
    [filteredRows]
  );

  // Always prune checkedIds strictly to currently visible custom rows so switching rail/search
  // can never leave invisible scripts queued for bulk delete or archive.
  useEffect(() => {
    if (checkedIds.size === 0) return;
    const visibleIds = new Set(visibleCustomRecords.map((s) => s.id));
    let changed = false;
    const next = new Set<string>();
    for (const id of checkedIds) {
      if (visibleIds.has(id)) next.add(id);
      else changed = true;
    }
    if (changed) setCheckedIds(next);
  }, [visibleCustomRecords, checkedIds]);

  const handleOpenRow = useCallback(
    (row: LibraryRowItem) => {
      if (row.kind === 'custom') {
        onOpenCustomScript(row.record);
      } else {
        onOpenExample(row.example);
      }
      onClose();
    },
    [onOpenCustomScript, onOpenExample, onClose]
  );

  const handleForkAndClose = useCallback(
    (example: BundledExample) => {
      onForkExample(example);
      onClose();
    },
    [onForkExample, onClose]
  );

  const toggleCheckedId = useCallback(
    (id: string, shiftKey = false) => {
      if (shiftKey && lastCheckedIdRef.current && lastCheckedIdRef.current !== id) {
        const anchorIdx = visibleCustomRecords.findIndex((r) => r.id === lastCheckedIdRef.current);
        const targetIdx = visibleCustomRecords.findIndex((r) => r.id === id);
        if (anchorIdx !== -1 && targetIdx !== -1) {
          const [start, end] =
            anchorIdx < targetIdx ? [anchorIdx, targetIdx] : [targetIdx, anchorIdx];
          setCheckedIds((prev) => {
            const next = new Set(prev);
            for (let i = start; i <= end; i += 1) {
              next.add(visibleCustomRecords[i].id);
            }
            return next;
          });
          lastCheckedIdRef.current = id;
          return;
        }
      }

      setCheckedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      lastCheckedIdRef.current = id;
    },
    [visibleCustomRecords]
  );

  const toggleBulkMode = useCallback(() => {
    setIsBulkMode((prev) => {
      if (prev) {
        setCheckedIds(new Set());
        lastCheckedIdRef.current = null;
      }
      return !prev;
    });
  }, []);

  const exitBulkMode = useCallback(() => {
    setIsBulkMode(false);
    setCheckedIds(new Set());
    lastCheckedIdRef.current = null;
  }, []);

  const toggleTagFilter = useCallback((tag: string) => {
    const clean = tag.trim().toLowerCase();
    if (!clean) return;
    setActiveTags((prev) =>
      prev.includes(clean) ? prev.filter((item) => item !== clean) : [...prev, clean]
    );
  }, []);

  const clearTagFilters = useCallback(() => {
    setActiveTags([]);
  }, []);

  const handleShowMore = useCallback(() => {
    setVisibleLimit((prev) => prev + LIBRARY_PAGE_SIZE);
  }, []);

  const toggleExpandFamily = useCallback((rootId: string) => {
    setExpandedRootIds((prev) => {
      const next = new Set(prev);
      if (next.has(rootId)) next.delete(rootId);
      else next.add(rootId);
      return next;
    });
  }, []);

  const ensureFamilyExpanded = useCallback(
    (scriptId: string) => {
      const rootId =
        lineageIndex.nodeById.get(scriptId)?.rootId ??
        exampleLineageIndex.nodeById.get(scriptId)?.rootId;
      if (!rootId) return;
      setExpandedRootIds((prev) => {
        if (prev.has(rootId)) return prev;
        const next = new Set(prev);
        next.add(rootId);
        return next;
      });
    },
    [lineageIndex, exampleLineageIndex]
  );

  const registerRowRef = useCallback((index: number, el: HTMLDivElement | null) => {
    if (el) rowRefs.current.set(index, el);
    else rowRefs.current.delete(index);
  }, []);

  const selectedBulkRecords = useMemo(
    () => visibleCustomRecords.filter((record) => checkedIds.has(record.id)),
    [visibleCustomRecords, checkedIds]
  );

  const toggleSelectAllVisible = useCallback(() => {
    if (selectedBulkRecords.length === visibleCustomRecords.length) {
      setCheckedIds(new Set());
      lastCheckedIdRef.current = null;
    } else {
      setCheckedIds(new Set(visibleCustomRecords.map((r) => r.id)));
    }
  }, [selectedBulkRecords.length, visibleCustomRecords]);

  const hasTagFilters = activeTags.length > 0;
  const hasAvailableTags = facets.tags.length > 0;

  useEffect(() => {
    if (!hasAvailableTags && isFilterMenuOpen) {
      setIsFilterMenuOpen(false);
    }
  }, [hasAvailableTags, isFilterMenuOpen]);

  // Close custom sort popover on outside pointer down
  useEffect(() => {
    if (!isSortMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setIsSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isSortMenuOpen]);

  // Close tag filter popover on outside pointer down
  useEffect(() => {
    if (!isFilterMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inTrigger = filterTriggerRef.current?.contains(target) ?? false;
      const inPopover = filterPopoverRef.current?.contains(target) ?? false;
      if (!inTrigger && !inPopover) {
        setIsFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isFilterMenuOpen]);

  // Keyboard navigation (↑ / ↓ / Enter / Esc) while modal is active and ConfirmDialog is closed
  useEffect(() => {
    if (isConfirmDialogOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      const activeEl = document.activeElement;
      const isInSearch = activeEl === searchInputRef.current;
      const isInOtherInput =
        !isInSearch &&
        activeEl instanceof HTMLElement &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT');

      if (event.key === 'Escape') {
        if (isSortMenuOpen) {
          event.preventDefault();
          setIsSortMenuOpen(false);
          return;
        }
        if (isFilterMenuOpen) {
          event.preventDefault();
          setIsFilterMenuOpen(false);
          filterTriggerRef.current?.focus();
          return;
        }
        if (isInOtherInput) return;
        event.preventDefault();
        if (isBulkMode) {
          setIsBulkMode(false);
          setCheckedIds(new Set());
          lastCheckedIdRef.current = null;
          return;
        }
        onClose();
        return;
      }

      if (isInOtherInput || isSortMenuOpen || isFilterMenuOpen) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        shouldScrollSelectedIntoViewRef.current = true;
        const nextIdx = stepLibrarySelectionIndex(selectedIndex, 1, filteredRows.length);
        const nextRow = nextIdx >= 0 ? filteredRows[nextIdx] : null;
        if (nextRow) setSelectedKey(getLibraryRowKey(nextRow));
        return;
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        shouldScrollSelectedIntoViewRef.current = true;
        const nextIdx = stepLibrarySelectionIndex(selectedIndex, -1, filteredRows.length);
        const nextRow = nextIdx >= 0 ? filteredRows[nextIdx] : null;
        if (nextRow) setSelectedKey(getLibraryRowKey(nextRow));
        return;
      }

      if (event.key === 'Enter') {
        const activeTag = activeEl?.tagName.toLowerCase();
        if (activeTag === 'button') return;

        if (selectedRow && !isBulkMode) {
          event.preventDefault();
          handleOpenRow(selectedRow);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    isConfirmDialogOpen,
    isBulkMode,
    isSortMenuOpen,
    isFilterMenuOpen,
    filteredRows,
    selectedIndex,
    selectedRow,
    handleOpenRow,
    onClose,
  ]);

  return {
    railScope,
    setRailScope,
    railCounts,
    sortBy,
    setSortBy,
    density,
    setDensity,
    query,
    setQuery,
    activeTags,
    toggleTagFilter,
    clearTagFilters,
    selectedKey,
    setSelectedKey,
    expandedRootIds,
    toggleExpandFamily,
    ensureFamilyExpanded,
    isBulkMode,
    toggleBulkMode,
    exitBulkMode,
    checkedIds,
    toggleCheckedId,
    toggleSelectAllVisible,
    isSortMenuOpen,
    setIsSortMenuOpen,
    isFilterMenuOpen,
    setIsFilterMenuOpen,
    openedAt,
    searchInputRef,
    sortMenuRef,
    filterTriggerRef,
    filterPopoverRef,
    registerRowRef,
    facets,
    existingFolders: allCustomFacets.folders,
    existingTags: allCustomFacets.tags,
    existingTagCounts: allCustomFacets.tagCounts,
    filteredRows,
    paginated,
    visibleMetrics,
    selectedIndex,
    selectedRow,
    visibleCustomRecords,
    selectedBulkRecords,
    hasTagFilters,
    hasAvailableTags,
    handleOpenRow,
    handleForkAndClose,
    handleShowMore,
  };
}
