import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Check, RotateCcw, X} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  FOLDER_COLOR_OPTIONS,
  FOLDER_ICON_OPTIONS,
  getFolderColorOption,
  isDefaultFolderStyle,
  type FolderColorId,
  type FolderIconId,
  type FolderStyle,
} from '../../ui/scriptLibraryView.ts';
import {FolderIcon} from './FolderIcon.tsx';

export interface FolderStylePopoverProps {
  folderName: string;
  style: FolderStyle;
  anchorEl: HTMLElement | null;
  onChange: (patch: Partial<FolderStyle>) => void;
  onReset: () => void;
  onClose: () => void;
}

const POPOVER_WIDTH = 252;
const POPOVER_ESTIMATED_HEIGHT = 318;
const VIEWPORT_MARGIN = 12;

export function FolderStylePopover({
  folderName,
  style,
  anchorEl,
  onChange,
  onReset,
  onClose,
}: FolderStylePopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<{top: number; left: number}>({
    top: VIEWPORT_MARGIN,
    left: VIEWPORT_MARGIN,
  });

  useLayoutEffect(() => {
    if (!anchorEl || typeof window === 'undefined') return;
    const rect = anchorEl.getBoundingClientRect();
    const measuredHeight = popoverRef.current?.offsetHeight || POPOVER_ESTIMATED_HEIGHT;
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN);
    const preferredLeft = rect.right + 8;
    const left =
      preferredLeft <= maxLeft
        ? preferredLeft
        : Math.max(VIEWPORT_MARGIN, Math.min(rect.left, maxLeft));

    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - measuredHeight - VIEWPORT_MARGIN);
    const top = Math.max(VIEWPORT_MARGIN, Math.min(rect.top - 8, maxTop));

    setPosition({top, left});
  }, [anchorEl, folderName]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [anchorEl, onClose]);

  const colorOption = getFolderColorOption(style.color);
  const hasCustomStyle = !isDefaultFolderStyle(style);

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={UI_LABELS.library.folderStylePopoverAria(folderName)}
      style={{
        position: 'fixed',
        top: `${position.top}px`,
        left: `${position.left}px`,
        width: `${POPOVER_WIDTH}px`,
      }}
      className="z-[120] rounded-xl border border-border-main bg-surface shadow-2xl text-text-main overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border-subtle bg-surface-subtle">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded-md border ${colorOption.badgeBgClass} ${colorOption.badgeBorderClass} shrink-0`}
          >
            <FolderIcon
              iconId={style.icon}
              colorId={style.color}
              className="h-3 w-3 shrink-0"
            />
          </span>
          <span className="truncate text-[11.5px] font-semibold text-text-main">
            {folderName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasCustomStyle && (
            <button
              type="button"
              onClick={onReset}
              title={UI_LABELS.library.folderStyleReset}
              aria-label={UI_LABELS.library.folderStyleReset}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-text-muted hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>{UI_LABELS.library.folderStyleReset}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={UI_LABELS.library.folderStyleCloseAria}
            className="rounded-md p-0.5 text-text-faint hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3 space-y-3">
        {/* Color Swatches (7x2) */}
        <div className="space-y-1.5">
          <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-text-faint">
            {UI_LABELS.library.folderStyleColorHeading}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {FOLDER_COLOR_OPTIONS.map((option) => {
              const isSelected = style.color === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onChange({color: option.id as FolderColorId})}
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={isSelected}
                  style={{backgroundColor: option.swatchHex}}
                  className={`relative inline-flex h-6 w-6 items-center justify-center rounded-full transition-transform cursor-pointer hover:scale-110 ${
                    isSelected
                      ? 'ring-2 ring-text-main ring-offset-2 ring-offset-surface scale-105'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  {isSelected && (
                    <Check
                      aria-hidden="true"
                      className="h-3 w-3 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Icon Grid (6x5) */}
        <div className="space-y-1.5">
          <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-text-faint">
            {UI_LABELS.library.folderStyleIconHeading}
          </div>
          <div className="grid grid-cols-6 gap-1">
            {FOLDER_ICON_OPTIONS.map((option) => {
              const isSelected = style.icon === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onChange({icon: option.id as FolderIconId})}
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={isSelected}
                  className={`inline-flex h-7 w-full items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-text-main bg-surface-muted shadow-2xs'
                      : 'border-transparent hover:border-border-main hover:bg-surface-subtle'
                  }`}
                >
                  <FolderIcon
                    iconId={option.id}
                    colorId={style.color}
                    active={isSelected}
                    className="h-3.5 w-3.5"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
