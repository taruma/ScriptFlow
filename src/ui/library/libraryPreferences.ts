import type {LibraryListDensity, LibraryRailScope, LibrarySortBy} from '../scriptLibraryView.ts';

export const LIBRARY_PREFERENCES_STORAGE_KEY = 'auteur-script-library-prefs-v1';

export interface LibraryViewPreferences {
  railScope: LibraryRailScope;
  sortBy: LibrarySortBy;
  density: LibraryListDensity;
}

export const DEFAULT_LIBRARY_PREFERENCES: LibraryViewPreferences = {
  railScope: 'all-active',
  sortBy: 'recent',
  density: 'comfortable',
};

const STATIC_SCOPES = new Set(['all-active', 'pinned', 'unfiled', 'archived', 'examples']);
const VALID_SORTS = new Set<LibrarySortBy>(['recent', 'created', 'title', 'beats']);
const VALID_DENSITIES = new Set<LibraryListDensity>(['compact', 'comfortable']);

export function isSameLibraryRailScope(a: LibraryRailScope, b: LibraryRailScope): boolean {
  if (typeof a === 'string' && typeof b === 'string') {
    return a === b;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    return a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
  }
  return false;
}

function parseRailScope(raw: unknown): LibraryRailScope {
  if (typeof raw === 'string' && STATIC_SCOPES.has(raw)) {
    return raw as Exclude<LibraryRailScope, {kind: 'folder'; name: string}>;
  }
  if (
    raw &&
    typeof raw === 'object' &&
    (raw as Record<string, unknown>).kind === 'folder' &&
    typeof (raw as Record<string, unknown>).name === 'string'
  ) {
    const clean = ((raw as Record<string, unknown>).name as string).trim();
    if (clean.length > 0) {
      return {kind: 'folder', name: clean};
    }
  }
  return DEFAULT_LIBRARY_PREFERENCES.railScope;
}

export function loadLibraryPreferences(
  storage?: Pick<Storage, 'getItem'> | null
): LibraryViewPreferences {
  const target = storage === undefined ? (typeof window !== 'undefined' ? window.localStorage : null) : storage;
  if (!target) return {...DEFAULT_LIBRARY_PREFERENCES};

  try {
    const raw = target.getItem(LIBRARY_PREFERENCES_STORAGE_KEY);
    if (!raw) return {...DEFAULT_LIBRARY_PREFERENCES};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return {...DEFAULT_LIBRARY_PREFERENCES};
    }
    const railScope = parseRailScope(parsed.railScope);
    const sortBy =
      typeof parsed.sortBy === 'string' && VALID_SORTS.has(parsed.sortBy as LibrarySortBy)
        ? (parsed.sortBy as LibrarySortBy)
        : DEFAULT_LIBRARY_PREFERENCES.sortBy;
    const density =
      typeof parsed.density === 'string' && VALID_DENSITIES.has(parsed.density as LibraryListDensity)
        ? (parsed.density as LibraryListDensity)
        : DEFAULT_LIBRARY_PREFERENCES.density;

    return {railScope, sortBy, density};
  } catch {
    return {...DEFAULT_LIBRARY_PREFERENCES};
  }
}

export function saveLibraryPreferences(
  prefs: LibraryViewPreferences,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target = storage === undefined ? (typeof window !== 'undefined' ? window.localStorage : null) : storage;
  if (!target) return;

  try {
    target.setItem(LIBRARY_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Validates a remembered rail scope against the current active folder catalog.
 * If the user previously browsed a folder that has since been renamed, merged, emptied,
 * or archived away, gracefully fall back to 'all-active' instead of stranding on an empty view.
 */
export function resolveValidLibraryScope(
  scope: LibraryRailScope,
  availableActiveFolders: readonly string[]
): LibraryRailScope {
  if (typeof scope === 'string') return scope;
  const targetLower = scope.name.trim().toLowerCase();
  const matched = availableActiveFolders.find((folder) => folder.trim().toLowerCase() === targetLower);
  if (matched) {
    return {kind: 'folder', name: matched};
  }
  return 'all-active';
}
