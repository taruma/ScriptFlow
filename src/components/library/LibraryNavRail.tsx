import {useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {
  Archive,
  BookOpen,
  Check,
  Folder,
  FolderOpen,
  Inbox,
  Layers,
  Pencil,
  Pin,
  X,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  isSameLibraryRailScope,
  type LibraryRailCounts,
  type LibraryRailScope,
} from '../../ui/scriptLibraryView.ts';

export interface LibraryNavRailProps {
  railScope: LibraryRailScope;
  onSelectScope: (scope: LibraryRailScope) => void;
  counts: LibraryRailCounts;
  readOnly?: boolean;
  onRenameFolder?: (sourceFolder: string, nextFolder: string) => void;
}

interface StaticRailItem {
  scope: Exclude<LibraryRailScope, {kind: 'folder'; name: string}>;
  label: string;
  count: number;
  icon: typeof Layers;
}

/**
 * Slim left navigation rail (desktop `lg+`) + compact responsive scope strip (`< lg`)
 * for ScriptLibraryModal:
 * - All Active, Pinned, Unfiled
 * - Dynamic active Folders with natural sorting and inline hover Rename/Merge
 * - Hairline divider -> Archived, Examples
 */
export function LibraryNavRail({
  railScope,
  onSelectScope,
  counts,
  readOnly = false,
  onRenameFolder,
}: LibraryNavRailProps) {
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!renamingFolder) return;
    renameInputRef.current?.focus();
    renameInputRef.current?.select();
  }, [renamingFolder]);

  // Cancel rename if the folder disappears from counts
  useEffect(() => {
    if (
      renamingFolder &&
      !counts.folders.some((f) => f.name.toLowerCase() === renamingFolder.toLowerCase())
    ) {
      setRenamingFolder(null);
    }
  }, [counts.folders, renamingFolder]);

  const primaryItems: StaticRailItem[] = [
    {
      scope: 'all-active',
      label: UI_LABELS.library.railScopes.allActive,
      count: counts.allActive,
      icon: Layers,
    },
    {
      scope: 'pinned',
      label: UI_LABELS.library.railScopes.pinned,
      count: counts.pinned,
      icon: Pin,
    },
    {
      scope: 'unfiled',
      label: UI_LABELS.library.railScopes.unfiled,
      count: counts.unfiled,
      icon: Inbox,
    },
  ];

  const secondaryItems: StaticRailItem[] = [
    {
      scope: 'archived',
      label: UI_LABELS.library.railScopes.archived,
      count: counts.archived,
      icon: Archive,
    },
    {
      scope: 'examples',
      label: UI_LABELS.library.railScopes.examples,
      count: counts.examples,
      icon: BookOpen,
    },
  ];

  const commitFolderRename = () => {
    if (!renamingFolder) return;
    const source = renamingFolder;
    const next = renameDraft.trim().replace(/\s+/g, ' ');
    setRenamingFolder(null);
    if (next.length > 0 && next !== source && onRenameFolder) {
      onRenameFolder(source, next);
    }
  };

  const handleRenameKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commitFolderRename();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setRenamingFolder(null);
    }
  };

  const scopeValueKey =
    typeof railScope === 'string' ? railScope : `folder:${railScope.name}`;

  const handleResponsiveSelect = (value: string) => {
    if (value.startsWith('folder:')) {
      onSelectScope({kind: 'folder', name: value.slice('folder:'.length)});
      return;
    }
    onSelectScope(value as Exclude<LibraryRailScope, {kind: 'folder'; name: string}>);
  };

  return (
    <>
      {/* Responsive compact scope strip below lg */}
      <div className="lg:hidden flex items-center gap-2 px-3.5 py-2 border-b border-border-subtle bg-surface-subtle shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0">
          {primaryItems.map((item) => {
            const active = isSameLibraryRailScope(railScope, item.scope);
            return (
              <button
                key={item.scope}
                type="button"
                onClick={() => onSelectScope(item.scope)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-surface text-text-main font-semibold border border-border-main'
                    : 'text-text-muted hover:text-text-main hover:bg-surface/60 border border-transparent'
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono text-[10px] text-text-faint tabular-nums">
                  {item.count}
                </span>
              </button>
            );
          })}
          {secondaryItems.map((item) => {
            const active = isSameLibraryRailScope(railScope, item.scope);
            return (
              <button
                key={item.scope}
                type="button"
                onClick={() => onSelectScope(item.scope)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-surface text-text-main font-semibold border border-border-main'
                    : 'text-text-muted hover:text-text-main hover:bg-surface/60 border border-transparent'
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono text-[10px] text-text-faint tabular-nums">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {counts.folders.length > 0 && (
          <select
            aria-label={UI_LABELS.library.railScopePickerAria}
            value={scopeValueKey.startsWith('folder:') ? scopeValueKey : ''}
            onChange={(e) => {
              if (e.target.value) handleResponsiveSelect(e.target.value);
            }}
            className="rounded-md border border-border-main bg-surface px-2 py-1 text-[11px] text-text-body max-w-[140px] shrink-0 focus:outline-none"
          >
            <option value="">{UI_LABELS.library.railFoldersHeading}…</option>
            {counts.folders.map((folder) => (
              <option key={folder.name} value={`folder:${folder.name}`}>
                {folder.name} ({folder.count})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Desktop Slim Navigation Rail (lg+) */}
      <nav
        aria-label={UI_LABELS.library.railAria}
        className="hidden lg:flex w-[188px] shrink-0 flex-col border-r border-border-main bg-surface-subtle/60 min-h-0"
      >
        <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll px-2 py-2.5 space-y-4">
          {/* Primary Active Scopes */}
          <div className="space-y-0.5">
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const isSelected = isSameLibraryRailScope(railScope, item.scope);
              return (
                <button
                  key={item.scope}
                  type="button"
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => onSelectScope(item.scope)}
                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-surface text-text-main font-semibold border border-border-main shadow-2xs'
                      : 'text-text-body hover:bg-surface/70 hover:text-text-main border border-transparent font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? 'text-text-main' : 'text-text-faint'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-[10.5px] text-text-faint tabular-nums shrink-0">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dynamic Active Folders */}
          <div className="space-y-1">
            <div className="px-2.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-text-faint">
              {UI_LABELS.library.railFoldersHeading}
            </div>
            {counts.folders.length === 0 ? (
              <p className="px-2.5 py-1 text-[11px] text-text-faint/80">
                {UI_LABELS.library.railNoFolders}
              </p>
            ) : (
              <div className="space-y-0.5">
                {counts.folders.map((folder) => {
                  const scope: LibraryRailScope = {kind: 'folder', name: folder.name};
                  const isSelected = isSameLibraryRailScope(railScope, scope);
                  const isRenaming = renamingFolder === folder.name;

                  if (isRenaming) {
                    return (
                      <div
                        key={folder.name}
                        className="flex items-center gap-1 rounded-lg border border-border-main bg-surface px-1.5 py-1"
                      >
                        <input
                          ref={renameInputRef}
                          type="text"
                          data-native-undo="true"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={handleRenameKeyDown}
                          onBlur={commitFolderRename}
                          aria-label={UI_LABELS.library.folderRenameInputAria}
                          className="min-w-0 flex-1 bg-transparent text-[11.5px] text-text-main focus:outline-none"
                        />
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            commitFolderRename();
                          }}
                          aria-label={UI_LABELS.library.folderRenameSaveAria}
                          className="rounded p-0.5 text-text-muted hover:text-text-main cursor-pointer shrink-0"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setRenamingFolder(null);
                          }}
                          aria-label={UI_LABELS.library.folderRenameCancelAria}
                          className="rounded p-0.5 text-text-faint hover:text-text-main cursor-pointer shrink-0"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={folder.name}
                      className={`group relative flex items-center rounded-lg border transition-colors ${
                        isSelected
                          ? 'bg-surface text-text-main border-border-main shadow-2xs'
                          : 'border-transparent text-text-body hover:bg-surface/70 hover:text-text-main'
                      }`}
                    >
                      <button
                        type="button"
                        aria-current={isSelected ? 'page' : undefined}
                        onClick={() => onSelectScope(scope)}
                        className="flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-[12px] cursor-pointer text-left"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {isSelected ? (
                            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-text-main" />
                          ) : (
                            <Folder className="h-3.5 w-3.5 shrink-0 text-text-faint" />
                          )}
                          <span
                            className={`truncate ${isSelected ? 'font-semibold' : 'font-medium'}`}
                          >
                            {folder.name}
                          </span>
                        </span>
                        <span className="font-mono text-[10.5px] text-text-faint tabular-nums shrink-0 group-hover:opacity-0 transition-opacity">
                          {folder.count}
                        </span>
                      </button>
                      {!readOnly && onRenameFolder && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenameDraft(folder.name);
                            setRenamingFolder(folder.name);
                          }}
                          title={UI_LABELS.library.folderRenameTitle}
                          aria-label={UI_LABELS.library.folderRenameAria(folder.name)}
                          className="absolute right-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-text-faint hover:bg-surface-muted hover:text-text-main transition-opacity cursor-pointer"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Hairline Divider & Secondary Scopes: Archived + Examples */}
        <div className="px-2 py-2.5 border-t border-border-subtle space-y-0.5 shrink-0">
          {secondaryItems.map((item) => {
            const Icon = item.icon;
            const isSelected = isSameLibraryRailScope(railScope, item.scope);
            return (
              <button
                key={item.scope}
                type="button"
                aria-current={isSelected ? 'page' : undefined}
                onClick={() => onSelectScope(item.scope)}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-surface text-text-main font-semibold border border-border-main shadow-2xs'
                    : 'text-text-muted hover:bg-surface/70 hover:text-text-main border border-transparent font-medium'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? 'text-text-main' : 'text-text-faint'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="font-mono text-[10.5px] text-text-faint tabular-nums shrink-0">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
