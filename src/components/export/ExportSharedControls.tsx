import {type ReactNode} from 'react';
import {BookmarkPlus, ChevronDown, RotateCcw, Trash2} from 'lucide-react';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';

export interface CollapsibleGroupProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  trailingAction?: ReactNode;
  children: ReactNode;
}

export function CollapsibleGroup({
  title,
  isOpen,
  onToggle,
  trailingAction,
  children,
}: CollapsibleGroupProps) {
  return (
    <div className="rounded-2xl border border-border-subtle bg-surface/50">
      <div
        className={`sticky -top-2.5 z-10 w-full flex items-center justify-between gap-2 px-3 py-2 bg-surface-subtle/95 backdrop-blur-sm hover:bg-surface-subtle transition-colors ${
          isOpen ? 'rounded-t-[15px]' : 'rounded-[15px]'
        }`}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer select-none"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 text-text-faint transition-transform duration-150 shrink-0 ${
              isOpen ? '' : '-rotate-90'
            }`}
          />
          <span className={`${UI_TOKENS.input.labelMini} whitespace-nowrap truncate`}>
            {title}
          </span>
        </button>
        {trailingAction}
      </div>
      {isOpen && <div className="p-3 space-y-2.5 border-t border-border-subtle">{children}</div>}
    </div>
  );
}

export interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
}

export function SelectField({label, value, onChange, options}: SelectFieldProps) {
  return (
    <label className="block space-y-1">
      <span className="block text-[11px] font-medium text-text-body">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={UI_TOKENS.input.field}
      >
        {Object.entries(options).map(([optValue, optLabel]) => (
          <option key={optValue} value={optValue}>
            {optLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface CheckboxToggleProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export function CheckboxToggle({label, checked, disabled = false, onChange}: CheckboxToggleProps) {
  return (
    <label
      className={`flex items-center gap-2 text-xs select-none ${
        disabled ? 'opacity-45 cursor-not-allowed text-text-muted' : 'cursor-pointer text-text-body'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 rounded border-border-main accent-emerald-500 cursor-pointer disabled:cursor-not-allowed"
      />
      <span>{label}</span>
    </label>
  );
}

export interface SavedCollectionDockProps {
  accent: 'emerald' | 'violet';
  heading: string;
  defaultLabel?: string;
  defaultTitle?: string;
  builtinItems?: ReadonlyArray<{id: string; name: string; title?: string}>;
  activeBuiltinId?: string | null;
  saveButtonLabel: string;
  savePlaceholder: string;
  saveConfirmLabel: string;
  saveCancelLabel: string;
  resetButtonLabel: string;
  updateButtonLabel: string;
  deleteConfirmYes: string;
  deleteConfirmNo: string;
  deleteItemAria: (name: string) => string;
  items: ReadonlyArray<{id: string; name: string}>;
  activeId: string | null;
  isModified: boolean;
  isSaving: boolean;
  nameDraft: string;
  confirmDeleteId: string | null;
  onStartSave: () => void;
  onChangeDraft: (value: string) => void;
  onCancelSave: () => void;
  onConfirmSave: () => void;
  onSelectDefault?: () => void;
  onSelectBuiltin?: (id: string) => void;
  onSelectItem: (id: string) => void;
  onReset: () => void;
  onUpdateActive: () => void;
  onRequestDelete: (id: string | null) => void;
  onConfirmDelete: (id: string) => void;
}

export function SavedCollectionDock({
  accent,
  heading,
  defaultLabel,
  defaultTitle,
  builtinItems,
  activeBuiltinId,
  saveButtonLabel,
  savePlaceholder,
  saveConfirmLabel,
  saveCancelLabel,
  resetButtonLabel,
  updateButtonLabel,
  deleteConfirmYes,
  deleteConfirmNo,
  deleteItemAria,
  items,
  activeId,
  isModified,
  isSaving,
  nameDraft,
  confirmDeleteId,
  onStartSave,
  onChangeDraft,
  onCancelSave,
  onConfirmSave,
  onSelectDefault,
  onSelectBuiltin,
  onSelectItem,
  onReset,
  onUpdateActive,
  onRequestDelete,
  onConfirmDelete,
}: SavedCollectionDockProps) {
  const activeBorder =
    accent === 'emerald'
      ? 'bg-surface border-emerald-500/45 shadow-2xs text-text-main font-semibold'
      : 'bg-surface border-violet-500/45 shadow-2xs text-text-main font-semibold';
  const updateColor =
    accent === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-violet-600 dark:text-violet-400';
  const iconColor = accent === 'emerald' ? 'text-emerald-500' : 'text-violet-500';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={`${UI_TOKENS.input.labelMini} whitespace-nowrap`}>{heading}</span>
        <div className="flex items-center gap-2.5 shrink-0">
          {isModified && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted hover:text-text-main whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3 shrink-0" />
              <span>{resetButtonLabel}</span>
            </button>
          )}
          {activeId && isModified && (
            <button
              type="button"
              onClick={onUpdateActive}
              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${updateColor} hover:underline whitespace-nowrap shrink-0 cursor-pointer`}
            >
              <span>{updateButtonLabel}</span>
            </button>
          )}
          {!isSaving && (
            <button
              type="button"
              onClick={onStartSave}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-text-body hover:text-text-main whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookmarkPlus className={`h-3 w-3 ${iconColor} shrink-0`} />
              <span>{saveButtonLabel}</span>
            </button>
          )}
        </div>
      </div>

      {isSaving && (
        <div className="rounded-xl border border-border-main bg-surface p-2 space-y-2">
          <input
            type="text"
            data-native-undo="true"
            value={nameDraft}
            onChange={(e) => onChangeDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onConfirmSave();
              if (e.key === 'Escape') {
                e.stopPropagation();
                onCancelSave();
              }
            }}
            placeholder={savePlaceholder}
            className={UI_TOKENS.input.field}
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onCancelSave}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-text-muted hover:text-text-main hover:bg-surface-subtle cursor-pointer"
            >
              {saveCancelLabel}
            </button>
            <button
              type="button"
              disabled={!nameDraft.trim()}
              onClick={onConfirmSave}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-btn-primary-bg text-btn-primary-text disabled:opacity-45 cursor-pointer"
            >
              {saveConfirmLabel}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto auteur-pane-scroll pr-0.5">
        {builtinItems && onSelectBuiltin ? (
          builtinItems.map((builtin) => {
            const isActive = !activeId && activeBuiltinId === builtin.id;
            return (
              <button
                key={builtin.id}
                type="button"
                title={builtin.title}
                onClick={() => onSelectBuiltin(builtin.id)}
                className={`px-2.5 py-1 rounded-xl border text-xs transition-colors cursor-pointer ${
                  isActive
                    ? activeBorder
                    : 'bg-surface/60 border-border-subtle hover:bg-surface text-text-body font-medium'
                }`}
              >
                {builtin.name}
              </button>
            );
          })
        ) : (
          <button
            type="button"
            title={defaultTitle}
            onClick={onSelectDefault}
            className={`px-2.5 py-1 rounded-xl border text-xs transition-colors cursor-pointer ${
              !activeId
                ? activeBorder
                : 'bg-surface/60 border-border-subtle hover:bg-surface text-text-body font-medium'
            }`}
          >
            {defaultLabel}
          </button>
        )}

        {items.map((item) => {
          const isActive = activeId === item.id;
          const isConfirming = confirmDeleteId === item.id;
          return (
            <div
              key={item.id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs transition-colors max-w-full ${
                isActive
                  ? activeBorder
                  : 'bg-surface/60 border-border-subtle hover:bg-surface text-text-body font-medium'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectItem(item.id)}
                className="truncate max-w-[170px] text-left cursor-pointer"
              >
                {item.name}
              </button>
              {isConfirming ? (
                <div className="flex items-center gap-1 shrink-0 text-[10px]">
                  <button
                    type="button"
                    onClick={() => onConfirmDelete(item.id)}
                    className="px-1.5 py-0.5 rounded bg-red-500 text-white font-semibold cursor-pointer"
                  >
                    {deleteConfirmYes}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(null)}
                    className="px-1.5 py-0.5 rounded bg-surface-muted text-text-body cursor-pointer"
                  >
                    {deleteConfirmNo}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={deleteItemAria(item.name)}
                  onClick={() => onRequestDelete(item.id)}
                  className="p-0.5 text-text-faint hover:text-red-500 rounded cursor-pointer shrink-0"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
