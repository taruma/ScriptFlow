import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Archive,
  BookOpen,
  CornerDownLeft,
  Pin,
  Search,
  X,
} from 'lucide-react';
import type {BundledExample} from '../data/examples/index.ts';
import {UI_LABELS} from '../ui/labels.ts';
import type {ScriptRecord} from '../ui/scriptLibraryDb.ts';
import {
  buildQuickSwitcherItems,
  formatRelativeUpdatedTime,
  resolveFolderStyle,
  stepLibrarySelectionIndex,
  type ActiveScriptRef,
  type FolderStyleMap,
  type QuickSwitcherItem,
} from '../ui/scriptLibraryView.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';
import {FolderIcon} from './library/FolderIcon.tsx';

export interface QuickSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  customScripts: readonly ScriptRecord[];
  folderStyles?: Readonly<FolderStyleMap>;
  examples: readonly BundledExample[];
  activeScript: ActiveScriptRef;
  onOpenCustomScript: (record: ScriptRecord) => void;
  onOpenExample: (example: BundledExample) => void;
  onOpenFullLibrary: () => void;
}

type SwitcherSectionKind = 'active' | 'archived' | 'examples';

function getItemSection(item: QuickSwitcherItem): SwitcherSectionKind {
  if (item.kind === 'example') return 'examples';
  return item.archived ? 'archived' : 'active';
}

/**
 * Spotlight-style Cmd/Ctrl+K Quick Switcher overlay.
 * Searches active custom scripts first by default with quiet inline toggles
 * for Archived scripts and Bundled Examples.
 */
export function QuickSwitcherModal(props: QuickSwitcherModalProps) {
  if (!props.isOpen) return null;
  return <QuickSwitcherModalContent {...props} />;
}

function QuickSwitcherModalContent({
  onClose,
  customScripts,
  folderStyles,
  examples,
  activeScript,
  onOpenCustomScript,
  onOpenExample,
  onOpenFullLibrary,
}: Omit<QuickSwitcherModalProps, 'isOpen'>) {
  const labels = UI_LABELS.quickSwitcher;
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [includeExamples, setIncludeExamples] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [openedAt] = useState<number>(() => Date.now());

  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const archivedCount = useMemo(
    () => customScripts.filter((s) => s.archived === true).length,
    [customScripts]
  );

  const items = useMemo(
    () =>
      buildQuickSwitcherItems(customScripts, examples, query, {
        includeArchived,
        includeExamples,
        activeScriptId: activeScript.id,
        limit: 40,
      }),
    [customScripts, examples, query, includeArchived, includeExamples, activeScript.id]
  );

  const showSectionHeaders = useMemo(() => {
    const sections = new Set<SwitcherSectionKind>();
    for (const item of items) {
      sections.add(getItemSection(item));
      if (sections.size > 1) return true;
    }
    return false;
  }, [items]);

  // Auto-focus search input on open
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  // Clamp selected index whenever result count changes
  useEffect(() => {
    setSelectedIndex((prev) => {
      if (items.length === 0) return -1;
      if (prev < 0 || prev >= items.length) return 0;
      return prev;
    });
  }, [items.length]);

  // Reset highlight to top match when query or scope toggles change
  useEffect(() => {
    setSelectedIndex(items.length > 0 ? 0 : -1);
  }, [query, includeArchived, includeExamples, items.length]);

  // Scroll highlighted row smoothly into view
  useEffect(() => {
    if (selectedIndex < 0) return;
    rowRefs.current[selectedIndex]?.scrollIntoView({block: 'nearest'});
  }, [selectedIndex]);

  const activateItem = (item: QuickSwitcherItem) => {
    onClose();
    if (item.kind === 'custom') {
      onOpenCustomScript(item.record);
    } else {
      onOpenExample(item.example);
    }
  };

  // Keyboard navigation (Esc, ArrowUp, ArrowDown, Enter)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (items.length === 0) return;
        event.preventDefault();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        setSelectedIndex((prev) => stepLibrarySelectionIndex(prev, delta, items.length));
        return;
      }

      if (event.key === 'Enter') {
        const chosen = items[selectedIndex];
        if (!chosen) return;
        event.preventDefault();
        activateItem(chosen);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const sectionLabel = (section: SwitcherSectionKind): string => {
    switch (section) {
      case 'active':
        return labels.sectionActive;
      case 'archived':
        return labels.sectionArchived;
      case 'examples':
        return labels.sectionExamples;
    }
  };

  const hasAnyActiveCustom = customScripts.some((s) => s.archived !== true);

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-quick-switcher="true"
      aria-label={labels.dialogAria}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[105] flex items-start justify-center bg-black/50 backdrop-blur-[2px] px-4 pt-[min(14vh,108px)] pb-6"
    >
      <div className="w-full max-w-[580px] overflow-hidden rounded-2xl border border-border-main bg-surface text-text-main shadow-2xl flex flex-col max-h-[min(520px,74dvh)]">
        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 border-b border-border-subtle px-3.5 py-2.5 shrink-0">
          <Search className="h-4 w-4 text-text-faint shrink-0" />
          <input
            ref={inputRef}
            type="text"
            data-native-undo="true"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.inputPlaceholder}
            aria-label={labels.inputAria}
            className="min-w-0 flex-1 bg-transparent text-sm text-text-main placeholder:text-text-placeholder focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label={labels.clearSearchAria}
              className="rounded-md p-1 text-text-faint hover:bg-surface-subtle hover:text-text-main transition-colors cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.closeAria}
            className={UI_TOKENS.button.iconClose}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Quiet Inline Scope Toggles */}
        <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-subtle/60 px-3.5 py-1.5 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={includeArchived}
              aria-label={labels.includeArchivedAria}
              onClick={() => setIncludeArchived((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                includeArchived
                  ? 'border-border-main bg-surface text-text-main shadow-2xs'
                  : 'border-transparent bg-transparent text-text-muted hover:bg-surface-hover hover:text-text-main'
              }`}
            >
              <Archive className="h-3 w-3 text-text-faint shrink-0" />
              <span>{labels.includeArchivedLabel}</span>
              {archivedCount > 0 && (
                <span className="font-mono text-[10px] text-text-faint tabular-nums">
                  {archivedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={includeExamples}
              aria-label={labels.includeExamplesAria}
              onClick={() => setIncludeExamples((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                includeExamples
                  ? 'border-border-main bg-surface text-text-main shadow-2xs'
                  : 'border-transparent bg-transparent text-text-muted hover:bg-surface-hover hover:text-text-main'
              }`}
            >
              <BookOpen className="h-3 w-3 text-amber-500 shrink-0" />
              <span>{labels.includeExamplesLabel}</span>
              <span className="font-mono text-[10px] text-text-faint tabular-nums">
                {examples.length}
              </span>
            </button>
          </div>

          <span className="font-mono text-[10px] text-text-faint tabular-nums">
            {items.length}
          </span>
        </div>

        {/* Results List */}
        <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-1.5 space-y-0.5">
          {items.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-text-muted">
              {query.trim().length > 0 || hasAnyActiveCustom
                ? labels.emptyMatches
                : labels.emptyActive}
            </div>
          ) : (
            items.map((item, idx) => {
              const section = getItemSection(item);
              const prevSection = idx > 0 ? getItemSection(items[idx - 1]) : null;
              const isSelected = idx === selectedIndex;
              const isOpenNow =
                (item.kind === 'custom' &&
                  activeScript.kind === 'custom' &&
                  activeScript.id === item.id) ||
                (item.kind === 'example' &&
                  activeScript.kind === 'example' &&
                  activeScript.id === item.id);

              return (
                <div key={`${item.kind}:${item.id}`}>
                  {showSectionHeaders && section !== prevSection && (
                    <div className="px-2.5 pt-2 pb-1 text-[9.5px] font-mono font-semibold uppercase tracking-[0.14em] text-text-faint select-none">
                      {sectionLabel(section)}
                    </div>
                  )}

                  <button
                    ref={(el) => {
                      rowRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => activateItem(item)}
                    className={`w-full rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-surface-muted text-text-main'
                        : 'text-text-body hover:bg-surface-subtle'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5 min-w-0">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {item.kind === 'example' ? (
                          <BookOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        ) : item.archived ? (
                          <Archive className="h-3.5 w-3.5 text-text-faint shrink-0" />
                        ) : item.pinned ? (
                          <Pin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              isOpenNow ? 'bg-emerald-500' : 'bg-border-main'
                            }`}
                          />
                        )}

                        <span className="min-w-0 truncate font-serif text-[13px] font-bold tracking-tight text-text-main">
                          {item.title}
                        </span>

                        {isOpenNow && (
                          <span className="shrink-0 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-px font-mono text-[9.5px] font-medium text-emerald-600 dark:text-emerald-400">
                            {labels.currentBadge}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-[10.5px] text-text-faint">
                        {item.folder && (() => {
                          const folderStyle = resolveFolderStyle(folderStyles, item.folder);
                          return (
                            <span className="hidden sm:inline-flex items-center gap-1 max-w-[120px] truncate">
                              <FolderIcon
                                iconId={folderStyle.icon}
                                colorId={folderStyle.color}
                                className="h-3 w-3 shrink-0"
                              />
                              <span className="truncate">{item.folder}</span>
                            </span>
                          );
                        })()}
                        {item.kind === 'custom' ? (
                          <span className="font-mono tabular-nums">
                            {formatRelativeUpdatedTime(item.updatedAt, openedAt)}
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] truncate max-w-[130px]">
                            {item.topology}
                          </span>
                        )}
                        {isSelected && (
                          <CornerDownLeft className="h-3 w-3 text-text-muted shrink-0" />
                        )}
                      </div>
                    </div>

                    {item.matchSnippet && (
                      <p className="mt-1 pl-5.5 truncate font-mono text-[10.5px] text-text-muted">
                        {item.matchSnippet}
                      </p>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border-subtle bg-surface-subtle/60 px-3.5 py-2 shrink-0">
          <span className="hidden sm:inline font-mono text-[10px] text-text-faint">
            {labels.keyboardHint}
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullLibrary();
            }}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-text-muted hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer"
          >
            <BookOpen className="h-3 w-3 text-amber-500 shrink-0" />
            <span>{labels.openFullLibrary}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
