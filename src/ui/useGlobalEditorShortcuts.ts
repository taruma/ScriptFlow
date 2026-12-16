import {useEffect} from 'react';
import {isMultiBlockAuteurScript} from '../core/index.ts';
import type {ViewMode} from '../components/TopSlateBar.tsx';
import {matchHistoryShortcut, matchSaveSnapshotShortcut} from './historyShortcuts.ts';
import {UI_LABELS} from './labels.ts';
import type {ReadOnlyReason} from './scriptLibraryView.ts';
import type {UseScriptLibraryResult} from './useScriptLibrary.ts';

export function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea') return true;
  return (el as HTMLElement).isContentEditable === true;
}

export function isWritableEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea') {
    const field = el as HTMLInputElement | HTMLTextAreaElement;
    return !field.readOnly && !field.disabled;
  }
  return (el as HTMLElement).isContentEditable === true;
}

export interface UseGlobalEditorShortcutsOptions {
  viewMode: ViewMode;
  isReadOnly: boolean;
  readOnlyReason?: ReadOnlyReason;
  isNarrowReadOnly?: boolean;
  isModalOpen: boolean;
  commitRawText: UseScriptLibraryResult['commitRawText'];
  onSwitchToLive: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveSnapshot?: () => void;
  onToggleQuickSwitcher?: () => void;
  onToast: (message: string) => void;
}

/**
 * Registers document-level clipboard and keyboard shortcuts for the editor shell:
 * - Paste-and-Hydrate (`paste`) with modal, AI sidebar, active-editor, and read-only guards
 * - Document Undo/Redo (`keydown`: Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Ctrl+Y) with modal, read-only,
 *   and `[data-native-undo="true"]` guards
 * - Global Quick Switcher (`keydown`: Cmd/Ctrl+K) with other-modal guard
 */
export function useGlobalEditorShortcuts({
  viewMode,
  isReadOnly,
  readOnlyReason,
  isNarrowReadOnly = false,
  isModalOpen,
  commitRawText,
  onSwitchToLive,
  onUndo,
  onRedo,
  onSaveSnapshot,
  onToggleQuickSwitcher,
  onToast,
}: UseGlobalEditorShortcutsOptions): void {
  // Global Paste-and-Hydrate with Active-Editor & Read-Only Guards
  useEffect(() => {
    const handleGlobalPaste = (event: ClipboardEvent) => {
      if (
        isModalOpen ||
        viewMode === 'graph' ||
        viewMode === 'timeline' ||
        viewMode === 'export' ||
        viewMode === 'eval'
      ) {
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) return;

      const pasted = event.clipboardData?.getData('text/plain');
      if (!pasted || pasted.trim().length === 0) return;

      const targetEl = event.target instanceof Element ? event.target : null;
      const active = document.activeElement;
      if (
        (active instanceof Element && active.closest('[data-ai-sidebar="true"]')) ||
        (targetEl && targetEl.closest('[data-ai-sidebar="true"]'))
      ) {
        return;
      }
      const inEditable = isEditableElement(active);
      const inWritableEditable = isWritableEditableElement(active);
      const hasMultiBlockScript = isMultiBlockAuteurScript(pasted);

      if (isReadOnly) {
        if (inWritableEditable && !hasMultiBlockScript) {
          return;
        }
        event.preventDefault();
        onToast(
          isNarrowReadOnly || readOnlyReason === 'narrow'
            ? UI_LABELS.toasts.narrowReadOnlyPasteBlocked
            : readOnlyReason === 'archived'
              ? UI_LABELS.toasts.archivedReadOnlyPasteBlocked
              : UI_LABELS.toasts.readOnlyPasteBlocked
        );
        return;
      }

      if (viewMode === 'source' && inEditable) {
        return;
      }

      if (inEditable && !hasMultiBlockScript) {
        return;
      }

      event.preventDefault();
      if (active instanceof HTMLElement) {
        active.blur();
      }
      commitRawText(pasted.replace(/\r\n?/g, '\n'), {mode: 'checkpoint'});
      onSwitchToLive();
      onToast(UI_LABELS.toasts.scriptHydrated);
    };

    document.addEventListener('paste', handleGlobalPaste);
    return () => document.removeEventListener('paste', handleGlobalPaste);
  }, [
    viewMode,
    isReadOnly,
    readOnlyReason,
    isNarrowReadOnly,
    isModalOpen,
    commitRawText,
    onSwitchToLive,
    onToast,
  ]);

  // Global Quick Switcher (Cmd/Ctrl+K)
  useEffect(() => {
    if (!onToggleQuickSwitcher) return;

    const handleQuickSwitchKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'k') return;

      const openModals = Array.from(document.querySelectorAll('[aria-modal="true"]'));
      const hasBlockingModal = openModals.some((el) => !el.hasAttribute('data-quick-switcher'));
      if (hasBlockingModal) return;

      event.preventDefault();
      onToggleQuickSwitcher();
    };

    document.addEventListener('keydown', handleQuickSwitchKeyDown);
    return () => document.removeEventListener('keydown', handleQuickSwitchKeyDown);
  }, [onToggleQuickSwitcher]);

  // Document-level Undo / Redo keyboard shortcuts (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Ctrl+Y)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const action = matchHistoryShortcut(event);
      if (!action) return;

      if (
        isReadOnly ||
        isModalOpen ||
        viewMode === 'graph' ||
        viewMode === 'timeline' ||
        viewMode === 'export' ||
        viewMode === 'eval'
      ) {
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) return;

      const active = document.activeElement;
      if (active instanceof Element && active.closest('[data-native-undo="true"]')) {
        return;
      }

      event.preventDefault();
      if (action === 'undo') {
        onUndo();
      } else {
        onRedo();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, isReadOnly, isModalOpen, onUndo, onRedo]);

  // Quick Save Snapshot shortcut (Cmd/Ctrl+S)
  useEffect(() => {
    if (!onSaveSnapshot) return;

    const handleSaveSnapshotKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (!matchSaveSnapshotShortcut(event)) return;
      if (isNarrowReadOnly || isModalOpen) return;
      if (document.querySelector('[aria-modal="true"]')) return;

      event.preventDefault();
      if (isReadOnly) {
        onToast(
          readOnlyReason === 'archived'
            ? UI_LABELS.toasts.snapshotBlockedArchived
            : UI_LABELS.toasts.snapshotBlockedReadOnly
        );
        return;
      }

      onSaveSnapshot();
    };

    document.addEventListener('keydown', handleSaveSnapshotKeyDown);
    return () => document.removeEventListener('keydown', handleSaveSnapshotKeyDown);
  }, [isReadOnly, readOnlyReason, isNarrowReadOnly, isModalOpen, onSaveSnapshot, onToast]);
}
