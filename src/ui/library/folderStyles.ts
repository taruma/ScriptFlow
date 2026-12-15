export const FOLDER_STYLES_STORAGE_KEY = 'auteur-script-library-folder-styles-v1';

export const FOLDER_ICON_IDS = [
  'folder',
  'folder-heart',
  'folder-kanban',
  'folder-code',
  'folder-git',
  'film',
  'clapperboard',
  'camera',
  'video',
  'scissors',
  'sparkles',
  'wand',
  'layers',
  'image',
  'palette',
  'music',
  'mic',
  'volume',
  'book-open',
  'feather',
  'star',
  'heart',
  'bookmark',
  'flame',
  'zap',
  'compass',
  'globe',
  'ghost',
  'eye',
  'box',
] as const;

export type FolderIconId = (typeof FOLDER_ICON_IDS)[number];

export const FOLDER_COLOR_IDS = [
  'default',
  'stone',
  'red',
  'rose',
  'orange',
  'amber',
  'lime',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'purple',
] as const;

export type FolderColorId = (typeof FOLDER_COLOR_IDS)[number];

export interface FolderIconOption {
  id: FolderIconId;
  label: string;
}

export interface FolderColorOption {
  id: FolderColorId;
  label: string;
  swatchHex: string;
  textClass: string;
  badgeBgClass: string;
  badgeBorderClass: string;
}

export interface FolderStyle {
  icon: FolderIconId;
  color: FolderColorId;
}

export type FolderStyleMap = Record<string, FolderStyle>;

export const DEFAULT_FOLDER_ICON: FolderIconId = 'folder';
export const DEFAULT_FOLDER_COLOR: FolderColorId = 'default';

export const DEFAULT_FOLDER_STYLE: FolderStyle = {
  icon: DEFAULT_FOLDER_ICON,
  color: DEFAULT_FOLDER_COLOR,
};

export const FOLDER_ICON_OPTIONS: readonly FolderIconOption[] = [
  {id: 'folder', label: 'Folder'},
  {id: 'folder-heart', label: 'Favorites'},
  {id: 'folder-kanban', label: 'Board'},
  {id: 'folder-code', label: 'Specs'},
  {id: 'folder-git', label: 'Branches'},
  {id: 'film', label: 'Film'},
  {id: 'clapperboard', label: 'Slate'},
  {id: 'camera', label: 'Camera'},
  {id: 'video', label: 'Motion'},
  {id: 'scissors', label: 'Montage'},
  {id: 'sparkles', label: 'Generated'},
  {id: 'wand', label: 'Magic'},
  {id: 'layers', label: 'Layers'},
  {id: 'image', label: 'Stills'},
  {id: 'palette', label: 'Lookbook'},
  {id: 'music', label: 'Score'},
  {id: 'mic', label: 'Dialogue'},
  {id: 'volume', label: 'Sound'},
  {id: 'book-open', label: 'Story'},
  {id: 'feather', label: 'Draft'},
  {id: 'star', label: 'Star'},
  {id: 'heart', label: 'Heart'},
  {id: 'bookmark', label: 'Saved'},
  {id: 'flame', label: 'Action'},
  {id: 'zap', label: 'Fast'},
  {id: 'compass', label: 'Explore'},
  {id: 'globe', label: 'World'},
  {id: 'ghost', label: 'Mystery'},
  {id: 'eye', label: 'Visual'},
  {id: 'box', label: 'Extras'},
] as const;

export const FOLDER_COLOR_OPTIONS: readonly FolderColorOption[] = [
  {
    id: 'default',
    label: 'Default',
    swatchHex: '#a8a29e',
    textClass: 'text-text-faint',
    badgeBgClass: 'bg-surface-muted',
    badgeBorderClass: 'border-border-main',
  },
  {
    id: 'stone',
    label: 'Stone',
    swatchHex: '#78716c',
    textClass: 'text-stone-600 dark:text-stone-300',
    badgeBgClass: 'bg-stone-500/12',
    badgeBorderClass: 'border-stone-500/25',
  },
  {
    id: 'red',
    label: 'Red',
    swatchHex: '#ef4444',
    textClass: 'text-red-600 dark:text-red-400',
    badgeBgClass: 'bg-red-500/12',
    badgeBorderClass: 'border-red-500/25',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatchHex: '#f43f5e',
    textClass: 'text-rose-600 dark:text-rose-400',
    badgeBgClass: 'bg-rose-500/12',
    badgeBorderClass: 'border-rose-500/25',
  },
  {
    id: 'orange',
    label: 'Orange',
    swatchHex: '#f97316',
    textClass: 'text-orange-600 dark:text-orange-400',
    badgeBgClass: 'bg-orange-500/12',
    badgeBorderClass: 'border-orange-500/25',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatchHex: '#f59e0b',
    textClass: 'text-amber-600 dark:text-amber-400',
    badgeBgClass: 'bg-amber-500/12',
    badgeBorderClass: 'border-amber-500/25',
  },
  {
    id: 'lime',
    label: 'Lime',
    swatchHex: '#84cc16',
    textClass: 'text-lime-600 dark:text-lime-400',
    badgeBgClass: 'bg-lime-500/12',
    badgeBorderClass: 'border-lime-500/25',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatchHex: '#10b981',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    badgeBgClass: 'bg-emerald-500/12',
    badgeBorderClass: 'border-emerald-500/25',
  },
  {
    id: 'teal',
    label: 'Teal',
    swatchHex: '#14b8a6',
    textClass: 'text-teal-600 dark:text-teal-400',
    badgeBgClass: 'bg-teal-500/12',
    badgeBorderClass: 'border-teal-500/25',
  },
  {
    id: 'cyan',
    label: 'Cyan',
    swatchHex: '#06b6d4',
    textClass: 'text-cyan-600 dark:text-cyan-400',
    badgeBgClass: 'bg-cyan-500/12',
    badgeBorderClass: 'border-cyan-500/25',
  },
  {
    id: 'sky',
    label: 'Sky',
    swatchHex: '#0ea5e9',
    textClass: 'text-sky-600 dark:text-sky-400',
    badgeBgClass: 'bg-sky-500/12',
    badgeBorderClass: 'border-sky-500/25',
  },
  {
    id: 'blue',
    label: 'Blue',
    swatchHex: '#3b82f6',
    textClass: 'text-blue-600 dark:text-blue-400',
    badgeBgClass: 'bg-blue-500/12',
    badgeBorderClass: 'border-blue-500/25',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatchHex: '#6366f1',
    textClass: 'text-indigo-600 dark:text-indigo-400',
    badgeBgClass: 'bg-indigo-500/12',
    badgeBorderClass: 'border-indigo-500/25',
  },
  {
    id: 'purple',
    label: 'Purple',
    swatchHex: '#a855f7',
    textClass: 'text-purple-600 dark:text-purple-400',
    badgeBgClass: 'bg-purple-500/12',
    badgeBorderClass: 'border-purple-500/25',
  },
] as const;

const VALID_ICON_SET = new Set<string>(FOLDER_ICON_IDS);
const VALID_COLOR_SET = new Set<string>(FOLDER_COLOR_IDS);
const COLOR_OPTION_BY_ID = new Map<FolderColorId, FolderColorOption>(
  FOLDER_COLOR_OPTIONS.map((option) => [option.id, option])
);

export function normalizeFolderStyleKey(folderName: string): string {
  return folderName.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isDefaultFolderStyle(style: FolderStyle): boolean {
  return style.icon === DEFAULT_FOLDER_ICON && style.color === DEFAULT_FOLDER_COLOR;
}

export function getFolderColorOption(colorId: FolderColorId): FolderColorOption {
  return COLOR_OPTION_BY_ID.get(colorId) ?? FOLDER_COLOR_OPTIONS[0];
}

export function sanitizeFolderStyle(raw: unknown): FolderStyle | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const icon =
    typeof candidate.icon === 'string' && VALID_ICON_SET.has(candidate.icon)
      ? (candidate.icon as FolderIconId)
      : DEFAULT_FOLDER_ICON;
  const color =
    typeof candidate.color === 'string' && VALID_COLOR_SET.has(candidate.color)
      ? (candidate.color as FolderColorId)
      : DEFAULT_FOLDER_COLOR;
  const style: FolderStyle = {icon, color};
  return isDefaultFolderStyle(style) ? null : style;
}

export function sanitizeFolderStyleMap(raw: unknown): FolderStyleMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: FolderStyleMap = {};
  for (const [rawKey, rawValue] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeFolderStyleKey(rawKey);
    if (!key) continue;
    const sanitized = sanitizeFolderStyle(rawValue);
    if (sanitized) {
      result[key] = sanitized;
    }
  }
  return result;
}

export function resolveFolderStyle(
  styles: Readonly<FolderStyleMap> | undefined,
  folderName?: string | null
): FolderStyle {
  if (!styles || !folderName) return DEFAULT_FOLDER_STYLE;
  const key = normalizeFolderStyleKey(folderName);
  if (!key) return DEFAULT_FOLDER_STYLE;
  return styles[key] ?? DEFAULT_FOLDER_STYLE;
}

export function setFolderStyleInMap(
  styles: Readonly<FolderStyleMap>,
  folderName: string,
  patch: Partial<FolderStyle>
): FolderStyleMap {
  const key = normalizeFolderStyleKey(folderName);
  if (!key) return {...styles};
  const prev = styles[key] ?? DEFAULT_FOLDER_STYLE;
  const next: FolderStyle = {
    icon: patch.icon && VALID_ICON_SET.has(patch.icon) ? patch.icon : prev.icon,
    color: patch.color && VALID_COLOR_SET.has(patch.color) ? patch.color : prev.color,
  };
  const updated: FolderStyleMap = {...styles};
  if (isDefaultFolderStyle(next)) {
    delete updated[key];
  } else {
    updated[key] = next;
  }
  return updated;
}

export function renameFolderStyleInMap(
  styles: Readonly<FolderStyleMap>,
  sourceFolder: string,
  targetFolder: string
): FolderStyleMap {
  const sourceKey = normalizeFolderStyleKey(sourceFolder);
  const targetKey = normalizeFolderStyleKey(targetFolder);
  if (!sourceKey || !targetKey || sourceKey === targetKey) {
    return {...styles};
  }
  const sourceStyle = styles[sourceKey];
  if (!sourceStyle) return {...styles};
  const updated: FolderStyleMap = {...styles};
  delete updated[sourceKey];
  if (!updated[targetKey]) {
    updated[targetKey] = sourceStyle;
  }
  return updated;
}

export function mergeFolderStyleMaps(
  existing: Readonly<FolderStyleMap>,
  incoming?: Readonly<FolderStyleMap> | null
): FolderStyleMap {
  if (!incoming) return {...existing};
  const merged: FolderStyleMap = {...existing};
  for (const [rawKey, rawStyle] of Object.entries(incoming)) {
    const key = normalizeFolderStyleKey(rawKey);
    if (!key || merged[key]) continue;
    const sanitized = sanitizeFolderStyle(rawStyle);
    if (sanitized) {
      merged[key] = sanitized;
    }
  }
  return merged;
}

export function loadFolderStyles(
  storage?: Pick<Storage, 'getItem'> | null
): FolderStyleMap {
  const target =
    storage === undefined
      ? typeof window !== 'undefined'
        ? window.localStorage
        : null
      : storage;
  if (!target) return {};

  try {
    const raw = target.getItem(FOLDER_STYLES_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeFolderStyleMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveFolderStyles(
  styles: Readonly<FolderStyleMap>,
  storage?: (Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null
): void {
  const target =
    storage === undefined
      ? typeof window !== 'undefined'
        ? window.localStorage
        : null
      : storage;
  if (!target) return;

  try {
    const clean = sanitizeFolderStyleMap(styles);
    if (Object.keys(clean).length === 0) {
      if (typeof target.removeItem === 'function') {
        target.removeItem(FOLDER_STYLES_STORAGE_KEY);
      } else {
        target.setItem(FOLDER_STYLES_STORAGE_KEY, JSON.stringify({}));
      }
      return;
    }
    target.setItem(FOLDER_STYLES_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
