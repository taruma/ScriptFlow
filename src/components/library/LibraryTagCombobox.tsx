import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {Plus} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {buildTagPickerOptions, type TagPickerOption} from '../../ui/scriptLibraryView.ts';

export interface LibraryTagComboboxProps {
  rowKey: string;
  existingTags: readonly string[];
  tagCounts?: Readonly<Record<string, number>>;
  currentTags: readonly string[];
  onAddTag: (tag: string) => void;
}

/**
 * Keyboard-navigable tag autocomplete combobox for LibraryPreviewPane.
 * Prevents typo-fragmentation ("noir" vs "noire") by surfacing existing library tags
 * ranked by prefix match & frequency while allowing instant new tag creation.
 */
export function LibraryTagCombobox({
  rowKey,
  existingTags,
  tagCounts,
  currentTags,
  onAddTag,
}: LibraryTagComboboxProps) {
  const [draft, setDraft] = useState<string>('');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft('');
    setIsOpen(false);
    setHighlightedIndex(0);
  }, [rowKey]);

  const picker = useMemo(
    () => buildTagPickerOptions(existingTags, currentTags, draft, tagCounts),
    [existingTags, currentTags, draft, tagCounts]
  );

  useEffect(() => {
    if (!isOpen) return;
    setHighlightedIndex((prev) => {
      if (picker.items.length === 0) return -1;
      if (prev < 0 || prev >= picker.items.length) return 0;
      return prev;
    });
  }, [isOpen, picker.items.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const commitTagValue = (raw: string) => {
    const clean = raw
      .trim()
      .replace(/^#+/, '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
    setDraft('');
    if (!clean) return;
    if (!currentTags.includes(clean)) {
      onAddTag(clean);
    }
  };

  const selectOption = (option: TagPickerOption) => {
    commitTagValue(option.tag);
    setHighlightedIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(picker.items.length > 0 ? 0 : -1);
        return;
      }
      if (picker.items.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % picker.items.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(picker.items.length - 1);
        return;
      }
      if (picker.items.length > 0) {
        setHighlightedIndex((prev) => (prev <= 0 ? picker.items.length - 1 : prev - 1));
      }
      return;
    }

    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      event.stopPropagation();
      if (
        isOpen &&
        highlightedIndex >= 0 &&
        highlightedIndex < picker.items.length &&
        (draft.trim().length > 0 || event.key === 'Enter')
      ) {
        selectOption(picker.items[highlightedIndex]);
        return;
      }
      if (draft.trim().length > 0) {
        commitTagValue(draft);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      setDraft('');
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={isOpen && picker.items.length > 0}
        aria-autocomplete="list"
        data-native-undo="true"
        value={draft}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          setDraft(e.target.value);
          setIsOpen(true);
          setHighlightedIndex(0);
        }}
        onKeyDown={handleKeyDown}
        placeholder={UI_LABELS.library.tagPlaceholder}
        aria-label={UI_LABELS.library.tagInputAria}
        className="w-24 min-w-[84px] rounded-md bg-transparent px-1.5 py-0.5 font-mono text-[10.5px] text-text-body placeholder:text-text-faint/80 hover:bg-surface-subtle focus:bg-surface-subtle focus:w-36 focus:outline-none focus:ring-1 focus:ring-border-main transition-all"
      />

      {isOpen && picker.items.length > 0 && (
        <div
          role="listbox"
          aria-label={UI_LABELS.library.tagListAria}
          className="absolute left-0 top-full mt-1 w-48 max-h-44 overflow-y-auto auteur-pane-scroll bg-surface rounded-xl shadow-xl border border-border-main py-1 z-50 text-text-main"
        >
          {picker.items.slice(0, 12).map((option, index) => {
            const isHighlighted = index === highlightedIndex;
            if (option.kind === 'create') {
              return (
                <button
                  key={`create:${option.tag}`}
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(option);
                  }}
                  className={`w-full flex items-center gap-1.5 px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                    isHighlighted
                      ? 'bg-surface-muted text-text-main font-semibold'
                      : 'text-text-body hover:bg-surface-subtle'
                  }`}
                >
                  <Plus className="h-3 w-3 text-text-faint shrink-0" />
                  <span className="truncate">{UI_LABELS.library.tagCreateAction(option.tag)}</span>
                </button>
              );
            }

            return (
              <button
                key={`existing:${option.tag}`}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseEnter={() => setHighlightedIndex(index)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectOption(option);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                  isHighlighted
                    ? 'bg-surface-muted text-text-main font-semibold'
                    : 'text-text-body hover:bg-surface-subtle'
                }`}
              >
                <span className="truncate">#{option.tag}</span>
                {option.count > 0 && (
                  <span className="text-[10px] text-text-faint tabular-nums shrink-0">
                    {option.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
