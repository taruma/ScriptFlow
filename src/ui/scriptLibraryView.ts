import {
  CHAIN_SPLIT_REGEX,
  extractLeadingTimestamp,
  inferSceneTopologyFromDocument,
  parseAuteurScript,
  parseCameraTag,
  SUBSTATE_TAG_REGEX,
  type MacroBlockKind,
  type SceneTopology,
} from '../core/index.ts';
import type {BundledExample} from '../data/examples/index.ts';
import {
  normalizeScriptTags,
  sanitizeScriptRecord,
  type ScriptRecord,
} from './scriptLibraryDb.ts';
import {
  getScriptFamilyTree,
  repairLineageOnDelete,
  resolveExampleLineage,
  resolveScriptLineage,
  type ScriptFamilyTree,
  type ScriptLineageFamily,
  type ScriptLineageIndex,
  type ScriptLineageNode,
  type ScriptOriginExample,
} from './library/scriptLineage.ts';

import {
  DEFAULT_LIBRARY_PREFERENCES,
  LIBRARY_PREFERENCES_STORAGE_KEY,
  isSameLibraryRailScope,
  loadLibraryPreferences,
  resolveValidLibraryScope,
  saveLibraryPreferences,
  type LibraryViewPreferences,
} from './library/libraryPreferences.ts';

import {
  DEFAULT_FOLDER_COLOR,
  DEFAULT_FOLDER_ICON,
  DEFAULT_FOLDER_STYLE,
  FOLDER_COLOR_IDS,
  FOLDER_COLOR_OPTIONS,
  FOLDER_ICON_IDS,
  FOLDER_ICON_OPTIONS,
  FOLDER_STYLES_STORAGE_KEY,
  getFolderColorOption,
  isDefaultFolderStyle,
  loadFolderStyles,
  mergeFolderStyleMaps,
  normalizeFolderStyleKey,
  renameFolderStyleInMap,
  resolveFolderStyle,
  sanitizeFolderStyle,
  sanitizeFolderStyleMap,
  saveFolderStyles,
  setFolderStyleInMap,
  type FolderColorId,
  type FolderColorOption,
  type FolderIconId,
  type FolderIconOption,
  type FolderStyle,
  type FolderStyleMap,
} from './library/folderStyles.ts';

export {
  DEFAULT_FOLDER_COLOR,
  DEFAULT_FOLDER_ICON,
  DEFAULT_FOLDER_STYLE,
  DEFAULT_LIBRARY_PREFERENCES,
  FOLDER_COLOR_IDS,
  FOLDER_COLOR_OPTIONS,
  FOLDER_ICON_IDS,
  FOLDER_ICON_OPTIONS,
  FOLDER_STYLES_STORAGE_KEY,
  LIBRARY_PREFERENCES_STORAGE_KEY,
  getFolderColorOption,
  getScriptFamilyTree,
  isDefaultFolderStyle,
  isSameLibraryRailScope,
  loadFolderStyles,
  loadLibraryPreferences,
  mergeFolderStyleMaps,
  normalizeFolderStyleKey,
  renameFolderStyleInMap,
  repairLineageOnDelete,
  resolveExampleLineage,
  resolveFolderStyle,
  resolveScriptLineage,
  resolveValidLibraryScope,
  sanitizeFolderStyle,
  sanitizeFolderStyleMap,
  saveFolderStyles,
  saveLibraryPreferences,
  setFolderStyleInMap,
  type FolderColorId,
  type FolderColorOption,
  type FolderIconId,
  type FolderIconOption,
  type FolderStyle,
  type FolderStyleMap,
  type LibraryViewPreferences,
  type ScriptFamilyTree,
  type ScriptLineageFamily,
  type ScriptLineageIndex,
  type ScriptLineageNode,
  type ScriptOriginExample,
};

export interface ActiveScriptRef {
  kind: 'custom' | 'example' | 'remote';
  id: string;
}

export type ReadOnlyReason = 'none' | 'example' | 'remote' | 'archived' | 'narrow';

export type LibraryFilterTab = 'all' | 'custom' | 'examples';

export type LibraryRailScope =
  | 'all-active'
  | 'pinned'
  | 'unfiled'
  | 'archived'
  | 'examples'
  | {kind: 'folder'; name: string};

export type LibraryListDensity = 'compact' | 'comfortable';

export type LibrarySortBy = 'recent' | 'created' | 'title' | 'beats';

export type TopologyTone = 'oner' | 'multicam' | 'montage' | 'mixed' | 'empty';

export interface LibraryQueryOptions {
  sortBy?: LibrarySortBy;
  folder?: string | null;
  tag?: string | null;
  /** Optional multi-tag AND filter (combined with legacy `tag` if both are supplied). */
  tags?: readonly string[];
  /** Optional slim-rail navigation scope. When provided, supersedes `filter`. */
  railScope?: LibraryRailScope;
  expandedRootIds?: ReadonlySet<string>;
  activeScriptId?: string | null;
}

export type LibraryRowItem =
  | {
      kind: 'custom';
      id: string;
      title: string;
      rawText: string;
      createdAt: number;
      updatedAt: number;
      forkedFromId?: string;
      branchNote?: string;
      rootId?: string;
      parentTitle?: string;
      parentArchived?: boolean;
      originExampleTitle?: string;
      depth?: number;
      branchCount?: number;
      isFamilyExpanded?: boolean;
      pinned?: boolean;
      archived?: boolean;
      folder?: string;
      tags?: string[];
      matchSnippet?: string;
      record: ScriptRecord;
    }
  | {
      kind: 'example';
      id: string;
      title: string;
      topology: string;
      summary: string;
      category?: string;
      rawText: string;
      forkedFromId?: string;
      branchNote?: string;
      rootId?: string;
      parentTitle?: string;
      depth?: number;
      branchCount?: number;
      isFamilyExpanded?: boolean;
      folder?: string;
      tags?: string[];
      clipUrl?: string;
      matchSnippet?: string;
      example: BundledExample;
    };

export interface LibraryFacets {
  folders: string[];
  tags: string[];
  folderCounts: Record<string, number>;
  tagCounts: Record<string, number>;
  pinnedCount: number;
}

export interface LibraryRailFolderItem {
  name: string;
  count: number;
}

export interface LibraryRailCounts {
  allActive: number;
  pinned: number;
  unfiled: number;
  archived: number;
  examples: number;
  folders: LibraryRailFolderItem[];
}

export interface LibraryPreviewStagingBlock {
  name: string;
  kind: MacroBlockKind;
  excerpt: string;
  lineCount: number;
}

export interface LibraryPreviewBeat {
  index: number;
  raw: string;
}

export interface LibraryScriptPreview {
  stagingBlocks: LibraryPreviewStagingBlock[];
  leadSummary: string;
  beatCount: number;
  sceneTopology: SceneTopology;
  previewBeats: LibraryPreviewBeat[];
  remainingBeatCount: number;
}

export interface FastExecutionMetrics {
  beatCount: number;
  topology: SceneTopology;
}

export const LIBRARY_PAGE_SIZE = 50;

const EXECUTION_HEADER_LINE_REGEX = /^\s*\[(?:EXECUTION|TIMELINE|BEATS|SHOTLIST)\]\s*$/i;
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NATURAL_TEXT_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

/**
 * Natural numeric comparator so "Scene 2" sorts before "Scene 10" and "Ep 1" before "Ep 12".
 */
export function compareNaturalText(a: string, b: string): number {
  return NATURAL_TEXT_COLLATOR.compare(a, b) || a.localeCompare(b);
}

/**
 * Maps either a canonical SceneTopology or a bundled example topology label
 * to a normalized semantic tone for consistent 4-theme color coding.
 */
export function resolveTopologyTone(topology: SceneTopology | string): TopologyTone {
  switch (topology) {
    case 'continuous_oner':
      return 'oner';
    case 'multi_camera_coverage':
      return 'multicam';
    case 'discontinuous_montage':
      return 'montage';
    case 'mixed':
      return 'mixed';
    case 'empty':
      return 'empty';
    default: {
      const lower = topology.trim().toLowerCase();
      if (lower.includes('oner')) return 'oner';
      if (lower.includes('multi')) return 'multicam';
      if (lower.includes('montage')) return 'montage';
      if (lower.includes('mixed')) return 'mixed';
      return 'empty';
    }
  }
}

function extractCamerasFromExecutionLine(line: string) {
  const cameras: NonNullable<ReturnType<typeof parseCameraTag>>[] = [];
  const segments = line.split(CHAIN_SPLIT_REGEX);
  for (const rawSeg of segments) {
    const seg = rawSeg.trim();
    if (!seg) continue;

    let candidate = seg;
    const leadingTs = extractLeadingTimestamp(seg);
    if (leadingTs) {
      if (leadingTs.rest.length === 0) continue;
      candidate = leadingTs.rest;
    }

    const tagMatch = SUBSTATE_TAG_REGEX.exec(candidate);
    const tag = tagMatch ? tagMatch[1].trim() : '';
    if (!tag) continue;

    const camera = parseCameraTag(tag, (tagMatch?.[2] ?? '').trim());
    if (camera) cameras.push(camera);
  }
  return cameras;
}

/**
 * Lightweight single-pass O(n) execution scanner that avoids full AST construction.
 * Computes both non-empty Macro-State count and inferred SceneTopology.
 */
export function scanExecutionMetricsFast(rawText: string): FastExecutionMetrics {
  if (!rawText) {
    return {beatCount: 0, topology: 'empty'};
  }

  let inExecution = false;
  let beatCount = 0;
  let hasMontage = false;
  const numberedSlots = new Set<string>();
  let start = 0;
  const len = rawText.length;

  while (start <= len) {
    let end = rawText.indexOf('\n', start);
    if (end === -1) end = len;
    const line = rawText.slice(start, end);

    if (!inExecution) {
      if (EXECUTION_HEADER_LINE_REGEX.test(line)) {
        inExecution = true;
      }
    } else if (line.trim().length > 0) {
      beatCount += 1;
      const cameras = extractCamerasFromExecutionLine(line);
      if (cameras.length > 0 && (!cameras[0].isNumbered || !cameras[0].slot)) {
        hasMontage = true;
      }
      for (const cam of cameras) {
        if (cam.isNumbered && cam.slot) {
          numberedSlots.add(cam.slot.toUpperCase());
        }
      }
    }

    if (end === len) break;
    start = end + 1;
  }

  if (beatCount === 0) {
    return {beatCount: 0, topology: 'empty'};
  }

  let topology: SceneTopology = 'mixed';
  if (hasMontage && numberedSlots.size > 0) topology = 'mixed';
  else if (hasMontage) topology = 'discontinuous_montage';
  else if (numberedSlots.size === 1) topology = 'continuous_oner';
  else if (numberedSlots.size > 1) topology = 'multi_camera_coverage';

  return {beatCount, topology};
}

/**
 * Lightweight O(n) execution beat counter that avoids full AST construction.
 * Scans directly for the Phase 2 Execution header and counts non-empty beat lines beneath it.
 */
export function countExecutionBeatsFast(rawText: string): number {
  return scanExecutionMetricsFast(rawText).beatCount;
}

/**
 * Formats a compact human-readable relative updated timestamp (pure & clock-injectable).
 */
export function formatRelativeUpdatedTime(timestampMs: number, nowMs = Date.now()): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const diffMs = Math.max(0, nowMs - timestampMs);
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  const date = new Date(timestampMs);
  const nowDate = new Date(nowMs);
  const month = MONTH_SHORT[date.getMonth()] ?? '';
  const day = date.getDate();

  if (date.getFullYear() === nowDate.getFullYear()) {
    return `${month} ${day}`;
  }
  return `${month} ${day}, ${date.getFullYear()}`;
}

/**
 * Extracts a compact single-line excerpt centered around the first body match of normalizedQuery.
 */
export function extractBodyMatchSnippet(rawText: string, normalizedQuery: string): string | undefined {
  if (!rawText || !normalizedQuery) return undefined;
  const lower = rawText.toLowerCase();
  const matchIdx = lower.indexOf(normalizedQuery);
  if (matchIdx === -1) return undefined;

  const lineStart = rawText.lastIndexOf('\n', matchIdx);
  const lineEnd = rawText.indexOf('\n', matchIdx + normalizedQuery.length);
  const rawLine = rawText
    .slice(lineStart === -1 ? 0 : lineStart + 1, lineEnd === -1 ? rawText.length : lineEnd)
    .replace(/\s+/g, ' ')
    .trim();

  if (rawLine.length <= 96) {
    return rawLine;
  }

  const lineLower = rawLine.toLowerCase();
  const localIdx = Math.max(0, lineLower.indexOf(normalizedQuery));
  const windowStart = Math.max(0, localIdx - 32);
  const windowEnd = Math.min(rawLine.length, windowStart + 92);
  const prefix = windowStart > 0 ? '…' : '';
  const suffix = windowEnd < rawLine.length ? '…' : '';
  return `${prefix}${rawLine.slice(windowStart, windowEnd).trim()}${suffix}`;
}

/**
 * Computes slim-rail navigation counters across active custom scripts, archived scripts,
 * dynamic active folders (naturally sorted), and bundled examples.
 */
export function collectLibraryRailCounts(
  customScripts: readonly ScriptRecord[],
  examples: readonly BundledExample[] = []
): LibraryRailCounts {
  let allActive = 0;
  let pinned = 0;
  let unfiled = 0;
  let archived = 0;
  const folderMap = new Map<string, {name: string; count: number}>();

  for (const record of customScripts) {
    if (record.archived === true) {
      archived += 1;
      continue;
    }
    allActive += 1;
    if (record.pinned) pinned += 1;
    const cleanFolder = record.folder?.trim() ?? '';
    if (cleanFolder.length === 0) {
      unfiled += 1;
    } else {
      const key = cleanFolder.toLowerCase();
      const existing = folderMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        folderMap.set(key, {name: cleanFolder, count: 1});
      }
    }
  }

  const folders = Array.from(folderMap.values()).sort((a, b) =>
    compareNaturalText(a.name, b.name)
  );

  return {
    allActive,
    pinned,
    unfiled,
    archived,
    examples: examples.length,
    folders,
  };
}

/**
 * Collects unique folders, tags, item counts, and pinned count across custom scripts
 * and/or bundled examples (optionally scoped to the active LibraryFilterTab or LibraryRailScope).
 */
export function collectLibraryFacets(
  customScripts: readonly ScriptRecord[],
  examples: readonly BundledExample[] = [],
  filterTab: LibraryFilterTab = 'all',
  railScope?: LibraryRailScope
): LibraryFacets {
  const folderMap = new Map<string, string>();
  const folderCounts: Record<string, number> = {};
  const tagSet = new Set<string>();
  const tagCounts: Record<string, number> = {};
  let pinnedCount = 0;

  const collectFromItem = (item: {folder?: string; tags?: readonly string[]; pinned?: boolean}) => {
    if (item.pinned) pinnedCount += 1;
    if (item.folder) {
      const clean = item.folder.trim();
      const key = clean.toLowerCase();
      if (clean.length > 0) {
        let canonical = folderMap.get(key);
        if (!canonical) {
          canonical = clean;
          folderMap.set(key, canonical);
        }
        folderCounts[canonical] = (folderCounts[canonical] ?? 0) + 1;
      }
    }
    if (item.tags) {
      const seenTags = new Set<string>();
      for (const tag of item.tags) {
        const clean = tag.trim().toLowerCase();
        if (clean.length > 0 && !seenTags.has(clean)) {
          seenTags.add(clean);
          tagSet.add(clean);
          tagCounts[clean] = (tagCounts[clean] ?? 0) + 1;
        }
      }
    }
  };

  if (railScope !== undefined) {
    if (railScope === 'examples') {
      for (const example of examples) {
        collectFromItem(example);
      }
    } else {
      for (const record of customScripts) {
        if (railScope === 'archived') {
          if (record.archived === true) collectFromItem(record);
        } else {
          if (record.archived === true) continue;
          if (railScope === 'pinned' && !record.pinned) continue;
          if (railScope === 'unfiled' && (record.folder?.trim().length ?? 0) > 0) continue;
          if (
            typeof railScope === 'object' &&
            (record.folder?.trim().toLowerCase() ?? '') !== railScope.name.trim().toLowerCase()
          ) {
            continue;
          }
          collectFromItem(record);
        }
      }
    }
  } else {
    if (filterTab === 'all' || filterTab === 'custom') {
      for (const record of customScripts) {
        if (record.archived === true) continue;
        collectFromItem(record);
      }
    }
    if (filterTab === 'all' || filterTab === 'examples') {
      for (const example of examples) {
        collectFromItem(example);
      }
    }
  }

  return {
    folders: Array.from(folderMap.values()).sort(compareNaturalText),
    tags: Array.from(tagSet).sort(compareNaturalText),
    folderCounts,
    tagCounts,
    pinnedCount,
  };
}

/**
 * Pure filter & sort projection for the Script Library Filter popover:
 * - Filters folders and `#tags` by optional search query (stripping leading `#` for tag matching)
 * - Keeps folders alphabetical and sorts tags by frequency descending (tie-breaking alphabetically)
 */
export function filterAndSortLibraryFacets(
  facets: LibraryFacets,
  facetQuery: string
): {folders: string[]; tags: string[]} {
  const rawQuery = facetQuery.trim().toLowerCase();
  const tagQuery = rawQuery.startsWith('#') ? rawQuery.slice(1) : rawQuery;

  const folders =
    rawQuery.length > 0
      ? facets.folders.filter((folder) => folder.toLowerCase().includes(rawQuery))
      : [...facets.folders];

  const matchingTags =
    tagQuery.length > 0
      ? facets.tags.filter((tag) => tag.includes(tagQuery))
      : [...facets.tags];

  const tags = matchingTags.sort(
    (a, b) => (facets.tagCounts[b] ?? 0) - (facets.tagCounts[a] ?? 0) || a.localeCompare(b)
  );

  return {folders, tags};
}

function buildExampleRowFromNode(
  example: BundledExample,
  node?: ScriptLineageNode,
  options: {
    branchCount?: number;
    isFamilyExpanded?: boolean;
    matchSnippet?: string;
    includeDepth?: boolean;
  } = {}
): Extract<LibraryRowItem, {kind: 'example'}> {
  return {
    kind: 'example',
    id: example.id,
    title: example.title,
    topology: example.topology,
    summary: example.summary,
    ...(example.category ? {category: example.category} : {}),
    rawText: example.content,
    ...(example.forkedFromId ? {forkedFromId: example.forkedFromId} : {}),
    ...(example.branchNote ? {branchNote: example.branchNote} : {}),
    ...(node ? {rootId: node.rootId} : {}),
    ...(node?.parentTitle ? {parentTitle: node.parentTitle} : {}),
    ...(node && options.includeDepth !== false ? {depth: node.depth} : {}),
    ...(options.branchCount !== undefined && options.branchCount > 0
      ? {branchCount: options.branchCount}
      : {}),
    ...(options.isFamilyExpanded !== undefined ? {isFamilyExpanded: options.isFamilyExpanded} : {}),
    ...(example.folder ? {folder: example.folder} : {}),
    ...(example.tags && example.tags.length > 0 ? {tags: example.tags} : {}),
    ...(example.clipUrl ? {clipUrl: example.clipUrl} : {}),
    ...(options.matchSnippet ? {matchSnippet: options.matchSnippet} : {}),
    example,
  };
}

function buildCustomRowFromNode(
  node: ScriptLineageNode,
  options: {
    rootIdOverride?: string;
    depthOverride?: number;
    parentArchived?: boolean;
    branchCount?: number;
    isFamilyExpanded?: boolean;
    matchSnippet?: string;
    includeDepth?: boolean;
  } = {}
): Extract<LibraryRowItem, {kind: 'custom'}> {
  const {record} = node;
  const resolvedDepth = options.depthOverride !== undefined ? options.depthOverride : node.depth;
  return {
    kind: 'custom',
    id: record.id,
    title: record.title,
    rawText: record.rawText,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(record.forkedFromId ? {forkedFromId: record.forkedFromId} : {}),
    ...(record.branchNote ? {branchNote: record.branchNote} : {}),
    rootId: options.rootIdOverride ?? node.rootId,
    ...(node.parentTitle ? {parentTitle: node.parentTitle} : {}),
    ...(options.parentArchived ? {parentArchived: true} : {}),
    ...(node.originExample ? {originExampleTitle: node.originExample.title} : {}),
    ...(options.includeDepth !== false ? {depth: resolvedDepth} : {}),
    ...(options.branchCount !== undefined && options.branchCount > 0
      ? {branchCount: options.branchCount}
      : {}),
    ...(options.isFamilyExpanded !== undefined ? {isFamilyExpanded: options.isFamilyExpanded} : {}),
    ...(record.pinned ? {pinned: true} : {}),
    ...(record.archived ? {archived: true} : {}),
    ...(record.folder ? {folder: record.folder} : {}),
    ...(record.tags && record.tags.length > 0 ? {tags: record.tags} : {}),
    ...(options.matchSnippet ? {matchSnippet: options.matchSnippet} : {}),
    record,
  };
}

interface ActiveSubFamily {
  rootId: string;
  rootNode: ScriptLineageNode;
  rootParentArchived: boolean;
  nodes: Array<{node: ScriptLineageNode; depth: number; parentArchived: boolean}>;
  familyMaxUpdatedAt: number;
  branchCount: number;
}

/**
 * Projects full custom lineage into scoped active families (e.g. All Active, Unfiled, or a Folder).
 * If a parent is outside the scope (e.g. archived or in another folder) while descendants match,
 * promotes each top-most matching descendant into its own visible family root while preserving
 * `parentTitle` and `parentArchived` so matching branches never vanish.
 */
function buildScopedSubFamilies(
  lineage: ScriptLineageIndex,
  includeRecord: (record: ScriptRecord) => boolean
): ActiveSubFamily[] {
  const result: ActiveSubFamily[] = [];

  for (const family of lineage.families) {
    const scopedSet = new Set<string>();
    for (const node of family.nodes) {
      if (includeRecord(node.record)) {
        scopedSet.add(node.id);
      }
    }
    if (scopedSet.size === 0) continue;

    // Identify top-most matching roots in this family (matching nodes whose direct parent is absent or excluded)
    const promotedRoots: ScriptLineageNode[] = [];
    for (const node of family.nodes) {
      if (!scopedSet.has(node.id)) continue;
      if (!node.parentId || !scopedSet.has(node.parentId)) {
        promotedRoots.push(node);
      }
    }

    const scopedChildrenByParent = new Map<string, ScriptLineageNode[]>();
    for (const node of family.nodes) {
      if (!scopedSet.has(node.id)) continue;
      if (node.parentId && scopedSet.has(node.parentId)) {
        const list = scopedChildrenByParent.get(node.parentId) ?? [];
        list.push(node);
        scopedChildrenByParent.set(node.parentId, list);
      }
    }

    for (const subRoot of promotedRoots) {
      const parentNode = subRoot.parentId ? lineage.nodeById.get(subRoot.parentId) : undefined;
      const rootParentArchived = parentNode?.record.archived === true;
      const collected: Array<{node: ScriptLineageNode; depth: number; parentArchived: boolean}> = [];
      let maxUpdated = subRoot.record.updatedAt;

      const visit = (current: ScriptLineageNode, relDepth: number, isParentArchived: boolean) => {
        if (current.record.updatedAt > maxUpdated) {
          maxUpdated = current.record.updatedAt;
        }
        collected.push({node: current, depth: relDepth, parentArchived: isParentArchived});
        const children = scopedChildrenByParent.get(current.id) ?? [];
        for (const child of children) {
          visit(child, relDepth + 1, false);
        }
      };

      visit(subRoot, 0, rootParentArchived);
      result.push({
        rootId: subRoot.id,
        rootNode: subRoot,
        rootParentArchived,
        nodes: collected,
        familyMaxUpdatedAt: maxUpdated,
        branchCount: Math.max(0, collected.length - 1),
      });
    }
  }

  return result;
}

function collectRequiredTags(options: LibraryQueryOptions): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  if (options.tag) {
    const clean = options.tag.trim().toLowerCase();
    if (clean.length > 0 && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  if (options.tags) {
    for (const raw of options.tags) {
      const clean = raw.trim().toLowerCase();
      if (clean.length > 0 && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
  }
  return result;
}

function matchesAllRequiredTags(
  itemTags: readonly string[] | undefined,
  requiredTags: readonly string[]
): boolean {
  if (requiredTags.length === 0) return true;
  if (!itemTags || itemTags.length === 0) return false;
  const itemTagSet = new Set(itemTags.map((t) => t.trim().toLowerCase()));
  for (const required of requiredTags) {
    if (!itemTagSet.has(required)) return false;
  }
  return true;
}

/**
 * Filters and orders library rows across titles, branch notes, folders, tags, example metadata, and full script bodies.
 * - Unfiltered browsing in All Active, Unfiled, and Folder views groups matching custom script families under their root
 *   with collapsible branch rows, bubbling recently edited families by `familyMaxUpdatedAt` and promoting matching
 *   children whose parent is archived or outside the active scope.
 * - Active search, multi-tag filters, Pinned, or Archived views flatten and surface every matching script with its parent breadcrumb.
 */
export function buildLibraryRows(
  customScripts: readonly ScriptRecord[],
  examples: readonly BundledExample[],
  filter: LibraryFilterTab,
  query: string,
  options: LibraryQueryOptions = {}
): LibraryRowItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  const sortBy: LibrarySortBy = options.sortBy ?? 'recent';
  const railScope = options.railScope;
  const requiredTags = collectRequiredTags(options);

  const effectiveFolderFilter =
    railScope && typeof railScope === 'object'
      ? railScope.name.trim().toLowerCase()
      : options.folder
        ? options.folder.trim().toLowerCase()
        : null;

  const includeCustom =
    railScope !== undefined ? railScope !== 'examples' : filter === 'all' || filter === 'custom';
  const includeExamples =
    railScope !== undefined ? railScope === 'examples' : filter === 'all' || filter === 'examples';

  const isFamilyGroupedScope =
    railScope === undefined ||
    railScope === 'all-active' ||
    railScope === 'unfiled' ||
    (typeof railScope === 'object' && railScope.kind === 'folder');
  const useFamilyGrouping =
    normalizedQuery.length === 0 &&
    requiredTags.length === 0 &&
    (railScope !== undefined ? isFamilyGroupedScope : effectiveFolderFilter === null);
  const isUnfilteredExamplesBrowse =
    normalizedQuery.length === 0 && effectiveFolderFilter === null && requiredTags.length === 0;

  const beatCountCache = sortBy === 'beats' ? new Map<string, number>() : null;
  const getBeatsById = (key: string, rawText: string): number => {
    if (!beatCountCache) return 0;
    const cached = beatCountCache.get(key);
    if (cached !== undefined) return cached;
    const count = countExecutionBeatsFast(rawText);
    beatCountCache.set(key, count);
    return count;
  };

  const customRows: Extract<LibraryRowItem, {kind: 'custom'}>[] = [];
  const exampleRows: Extract<LibraryRowItem, {kind: 'example'}>[] = [];

  if (includeCustom) {
    const lineage = resolveScriptLineage(customScripts, examples);

    if (useFamilyGrouping) {
      const includeRecord = (record: ScriptRecord): boolean => {
        if (record.archived === true) return false;
        if (railScope === 'unfiled') {
          return (record.folder?.trim().length ?? 0) === 0;
        }
        if (effectiveFolderFilter !== null) {
          return (record.folder?.trim().toLowerCase() ?? '') === effectiveFolderFilter;
        }
        return true;
      };
      const activeFamilies = buildScopedSubFamilies(lineage, includeRecord);
      const activeFamilyRootByScriptId = new Map<string, string>();
      for (const fam of activeFamilies) {
        for (const entry of fam.nodes) {
          activeFamilyRootByScriptId.set(entry.node.id, fam.rootId);
        }
      }
      const activeNodeRootId =
        options.expandedRootIds === undefined && options.activeScriptId
          ? (activeFamilyRootByScriptId.get(options.activeScriptId) ?? null)
          : null;

      const sortedFamilies = [...activeFamilies].sort((a, b) => {
        const pinDiff = (b.rootNode.record.pinned ? 1 : 0) - (a.rootNode.record.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;

        if (sortBy === 'created') {
          return (
            b.rootNode.record.createdAt - a.rootNode.record.createdAt ||
            b.familyMaxUpdatedAt - a.familyMaxUpdatedAt ||
            b.rootNode.record.updatedAt - a.rootNode.record.updatedAt ||
            a.rootId.localeCompare(b.rootId)
          );
        }
        if (sortBy === 'title') {
          return (
            compareNaturalText(a.rootNode.record.title, b.rootNode.record.title) ||
            b.familyMaxUpdatedAt - a.familyMaxUpdatedAt
          );
        }
        if (sortBy === 'beats') {
          const beatsA = getBeatsById(`custom:${a.rootId}`, a.rootNode.record.rawText);
          const beatsB = getBeatsById(`custom:${b.rootId}`, b.rootNode.record.rawText);
          return beatsB - beatsA || b.familyMaxUpdatedAt - a.familyMaxUpdatedAt;
        }
        return (
          b.familyMaxUpdatedAt - a.familyMaxUpdatedAt ||
          b.rootNode.record.updatedAt - a.rootNode.record.updatedAt ||
          b.rootNode.record.createdAt - a.rootNode.record.createdAt ||
          a.rootId.localeCompare(b.rootId)
        );
      });

      for (const family of sortedFamilies) {
        const isExpanded =
          family.branchCount > 0 &&
          (options.expandedRootIds !== undefined
            ? options.expandedRootIds.has(family.rootId)
            : activeNodeRootId === family.rootId);

        customRows.push(
          buildCustomRowFromNode(family.rootNode, {
            rootIdOverride: family.rootId,
            depthOverride: 0,
            parentArchived: family.rootParentArchived,
            branchCount: family.branchCount,
            isFamilyExpanded: isExpanded,
          })
        );

        if (isExpanded) {
          for (let i = 1; i < family.nodes.length; i += 1) {
            const entry = family.nodes[i];
            customRows.push(
              buildCustomRowFromNode(entry.node, {
                rootIdOverride: family.rootId,
                depthOverride: entry.depth,
                parentArchived: entry.parentArchived,
              })
            );
          }
        }
      }
    } else {
      const wantArchived = railScope === 'archived';
      for (const record of customScripts) {
        const isArchived = record.archived === true;
        if (wantArchived ? !isArchived : isArchived) {
          continue;
        }
        if (railScope === 'pinned' && !record.pinned) {
          continue;
        }
        if (railScope === 'unfiled' && (record.folder?.trim().length ?? 0) > 0) {
          continue;
        }
        if (
          effectiveFolderFilter !== null &&
          (record.folder?.trim().toLowerCase() ?? '') !== effectiveFolderFilter
        ) {
          continue;
        }
        if (!matchesAllRequiredTags(record.tags, requiredTags)) {
          continue;
        }

        let matchSnippet: string | undefined;
        if (normalizedQuery.length > 0) {
          const titleMatch = record.title.toLowerCase().includes(normalizedQuery);
          const branchNoteMatch = record.branchNote?.toLowerCase().includes(normalizedQuery) ?? false;
          const folderMatch = record.folder?.toLowerCase().includes(normalizedQuery) ?? false;
          const tagMatch = record.tags?.some((t) => t.toLowerCase().includes(normalizedQuery)) ?? false;

          if (!titleMatch && !branchNoteMatch && !folderMatch && !tagMatch) {
            matchSnippet = extractBodyMatchSnippet(record.rawText, normalizedQuery);
            if (!matchSnippet) continue;
          }
        }

        const node = lineage.nodeById.get(record.id);
        if (node) {
          const family = lineage.familyByRootId.get(node.rootId);
          const parentNode = node.parentId ? lineage.nodeById.get(node.parentId) : undefined;
          customRows.push(
            buildCustomRowFromNode(node, {
              parentArchived: parentNode?.record.archived === true,
              branchCount: node.depth === 0 ? family?.branchCount : undefined,
              matchSnippet,
              includeDepth: false,
            })
          );
        } else {
          customRows.push({
            kind: 'custom',
            id: record.id,
            title: record.title,
            rawText: record.rawText,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
            ...(record.forkedFromId ? {forkedFromId: record.forkedFromId} : {}),
            ...(record.branchNote ? {branchNote: record.branchNote} : {}),
            ...(record.pinned ? {pinned: true} : {}),
            ...(record.archived ? {archived: true} : {}),
            ...(record.folder ? {folder: record.folder} : {}),
            ...(record.tags && record.tags.length > 0 ? {tags: record.tags} : {}),
            ...(matchSnippet ? {matchSnippet} : {}),
            record,
          });
        }
      }

      customRows.sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;

        if (sortBy === 'created') {
          return b.createdAt - a.createdAt || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id);
        }
        if (sortBy === 'title') {
          return compareNaturalText(a.title, b.title) || b.updatedAt - a.updatedAt;
        }
        if (sortBy === 'beats') {
          return (
            getBeatsById(`custom:${b.id}`, b.rawText) - getBeatsById(`custom:${a.id}`, a.rawText) ||
            b.updatedAt - a.updatedAt
          );
        }
        return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.id.localeCompare(b.id);
      });
    }
  }

  if (includeExamples) {
    const exampleLineage = resolveExampleLineage(examples);
    const exampleById = new Map(examples.map((ex) => [ex.id, ex]));

    if (isUnfilteredExamplesBrowse) {
      const activeExampleRootId =
        options.expandedRootIds === undefined && options.activeScriptId
          ? (exampleLineage.nodeById.get(options.activeScriptId)?.rootId ?? null)
          : null;

      const sortedExampleFamilies =
        sortBy === 'recent'
          ? exampleLineage.families
          : [...exampleLineage.families].sort((a, b) => {
              if (sortBy === 'created') {
                return (
                  b.rootRecord.createdAt - a.rootRecord.createdAt ||
                  compareNaturalText(a.rootRecord.title, b.rootRecord.title)
                );
              }
              if (sortBy === 'title') {
                return compareNaturalText(a.rootRecord.title, b.rootRecord.title);
              }
              return (
                getBeatsById(`example:${b.rootId}`, b.rootRecord.rawText) -
                  getBeatsById(`example:${a.rootId}`, a.rootRecord.rawText) ||
                compareNaturalText(a.rootRecord.title, b.rootRecord.title)
              );
            });

      for (const family of sortedExampleFamilies) {
        const rootNode = family.nodes[0];
        if (!rootNode) continue;
        const rootExample = exampleById.get(rootNode.id);
        if (!rootExample) continue;

        const isExpanded =
          family.branchCount > 0 &&
          (options.expandedRootIds !== undefined
            ? options.expandedRootIds.has(family.rootId)
            : activeExampleRootId === family.rootId);

        exampleRows.push(
          buildExampleRowFromNode(rootExample, rootNode, {
            branchCount: family.branchCount,
            isFamilyExpanded: isExpanded,
          })
        );

        if (isExpanded) {
          for (let i = 1; i < family.nodes.length; i += 1) {
            const childNode = family.nodes[i];
            const childExample = exampleById.get(childNode.id);
            if (childExample) {
              exampleRows.push(buildExampleRowFromNode(childExample, childNode));
            }
          }
        }
      }
    } else {
      for (const example of examples) {
        if (
          effectiveFolderFilter !== null &&
          (example.folder?.trim().toLowerCase() ?? '') !== effectiveFolderFilter
        ) {
          continue;
        }
        if (!matchesAllRequiredTags(example.tags, requiredTags)) {
          continue;
        }

        let matchSnippet: string | undefined;
        if (normalizedQuery.length > 0) {
          const metaMatch =
            example.title.toLowerCase().includes(normalizedQuery) ||
            example.topology.toLowerCase().includes(normalizedQuery) ||
            (example.category?.toLowerCase().includes(normalizedQuery) ?? false) ||
            example.summary.toLowerCase().includes(normalizedQuery) ||
            (example.branchNote?.toLowerCase().includes(normalizedQuery) ?? false) ||
            (example.folder?.toLowerCase().includes(normalizedQuery) ?? false) ||
            (example.tags?.some((t) => t.toLowerCase().includes(normalizedQuery)) ?? false);
          if (!metaMatch) {
            matchSnippet = extractBodyMatchSnippet(example.content, normalizedQuery);
            if (!matchSnippet) continue;
          }
        }

        const node = exampleLineage.nodeById.get(example.id);
        const family = node ? exampleLineage.familyByRootId.get(node.rootId) : undefined;
        exampleRows.push(
          buildExampleRowFromNode(example, node, {
            branchCount: node?.depth === 0 ? family?.branchCount : undefined,
            matchSnippet,
            includeDepth: false,
          })
        );
      }

      if (sortBy === 'created') {
        exampleRows.sort(
          (a, b) =>
            b.example.createdAt - a.example.createdAt || compareNaturalText(a.title, b.title)
        );
      } else if (sortBy === 'title') {
        exampleRows.sort((a, b) => compareNaturalText(a.title, b.title));
      } else if (sortBy === 'beats') {
        exampleRows.sort(
          (a, b) =>
            getBeatsById(`example:${b.id}`, b.rawText) - getBeatsById(`example:${a.id}`, a.rawText) ||
            compareNaturalText(a.title, b.title)
        );
      }
    }
  }

  return [...customRows, ...exampleRows];
}

/**
 * Extracts a structured editorial preview for a single selected script.
 * Intended strictly for the active preview pane (never called across the full list).
 */
export function extractLibraryScriptPreview(rawText: string, maxBeats = 6): LibraryScriptPreview {
  const doc = parseAuteurScript(rawText);
  const sceneTopology = inferSceneTopologyFromDocument(doc);

  const stagingBlocks: LibraryPreviewStagingBlock[] = doc.stagingBlocks.map((block) => {
    const nonEmptyLines = block.lines.map((line) => line.trim()).filter((line) => line.length > 0);
    const joined = nonEmptyLines.slice(0, 2).join(' · ');
    const excerpt = joined.length > 180 ? `${joined.slice(0, 177).trimEnd()}…` : joined;
    return {
      name: block.name,
      kind: block.kind,
      excerpt,
      lineCount: nonEmptyLines.length,
    };
  });

  const leadBlock =
    stagingBlocks.find((b) => b.kind === 'INTENT' && b.excerpt.length > 0) ??
    stagingBlocks.find((b) => b.kind === 'OPENING' && b.excerpt.length > 0) ??
    stagingBlocks.find((b) => b.excerpt.length > 0);

  const allBeats = doc.execution?.beats ?? [];
  const safeMax = Math.max(1, maxBeats);
  const previewBeats: LibraryPreviewBeat[] = allBeats.slice(0, safeMax).map((beat) => ({
    index: beat.index,
    raw: beat.raw,
  }));

  return {
    stagingBlocks,
    leadSummary: leadBlock?.excerpt ?? '',
    beatCount: allBeats.length,
    sceneTopology,
    previewBeats,
    remainingBeatCount: Math.max(0, allBeats.length - previewBeats.length),
  };
}

export interface PaginatedLibraryRows {
  visible: LibraryRowItem[];
  remainingCount: number;
  hasMore: boolean;
}

export function paginateLibraryRows(
  rows: readonly LibraryRowItem[],
  visibleLimit: number
): PaginatedLibraryRows {
  const safeLimit = Math.max(1, visibleLimit);
  if (rows.length <= safeLimit) {
    return {
      visible: rows as LibraryRowItem[],
      remainingCount: 0,
      hasMore: false,
    };
  }
  return {
    visible: rows.slice(0, safeLimit),
    remainingCount: rows.length - safeLimit,
    hasMore: true,
  };
}

/**
 * Produces a clean, non-colliding copy/fork/branch title (e.g. "Scene (Branch)", "Scene (Branch 2)").
 */
export function createCopyTitle(
  baseTitle: string,
  existingTitles: ReadonlySet<string>,
  suffix = 'Copy'
): string {
  const trimmed = baseTitle.trim() || 'Untitled Scene';
  const normalizedSet = new Set<string>();
  for (const title of existingTitles) {
    normalizedSet.add(title.trim().toLowerCase());
  }

  if (!normalizedSet.has(trimmed.toLowerCase())) {
    return trimmed;
  }

  const firstCandidate = `${trimmed} (${suffix})`;
  if (!normalizedSet.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }

  let index = 2;
  while (normalizedSet.has(`${trimmed} (${suffix} ${index})`.toLowerCase())) {
    index += 1;
  }
  return `${trimmed} (${suffix} ${index})`;
}

export interface DuplicatedScriptBuildInput {
  id: string;
  sourceId: string;
  sourceTitle: string;
  rawText: string;
  existingTitles: ReadonlySet<string>;
  now: number;
  folder?: string;
  tags?: readonly string[];
  branchNote?: string;
  suffix?: string;
  explicitTitle?: string;
}

/**
 * Pure builder for duplicating or branching either a custom script or read-only example into My Scripts,
 * preserving folder/tags, attaching optional branchNote, and generating a collision-free title.
 */
export function buildDuplicatedScriptRecord({
  id,
  sourceId,
  sourceTitle,
  rawText,
  existingTitles,
  now,
  folder,
  tags,
  branchNote,
  suffix = 'Copy',
  explicitTitle,
}: DuplicatedScriptBuildInput): ScriptRecord {
  const cleanedExplicit = explicitTitle?.trim();
  const title = cleanedExplicit
    ? createCopyTitle(cleanedExplicit, existingTitles, suffix)
    : createCopyTitle(sourceTitle, existingTitles, suffix);
  const cleanBranchNote = branchNote?.trim().replace(/\s+/g, ' ').slice(0, 160);

  return {
    id,
    title,
    rawText,
    createdAt: now,
    updatedAt: now,
    forkedFromId: sourceId,
    ...(cleanBranchNote ? {branchNote: cleanBranchNote} : {}),
    ...(folder ? {folder} : {}),
    ...(tags && tags.length > 0 ? {tags: [...tags]} : {}),
  };
}

/**
 * Returns true when `title` is empty or matches the default untitled scene name
 * (including auto-generated `(Copy)` / `(Copy N)` suffixes, case-insensitively).
 */
export function isDefaultUntitledSceneTitle(
  title: string,
  defaultTitle = 'Untitled Scene'
): boolean {
  const cleanTitle = title.trim().toLowerCase();
  const cleanDefault = (defaultTitle.trim() || 'Untitled Scene').toLowerCase();
  if (!cleanTitle || cleanTitle === cleanDefault) return true;
  if (!cleanTitle.startsWith(`${cleanDefault} (copy`)) return false;
  const suffix = cleanTitle.slice(cleanDefault.length);
  return /^\s*\(copy(?:\s+\d+)?\)$/.test(suffix);
}

export interface UntouchedBlankCheckOptions {
  currentRawText?: string;
  currentTitle?: string;
  defaultTitle?: string;
  allScripts?: readonly ScriptRecord[];
}

/**
 * Pure structural check for whether a custom script is an untouched blank draft
 * (empty body, default untitled title, no library metadata, and no lineage links).
 * Callers must also verify zero snapshots/AI sessions/prompt exports before deleting.
 */
export function isUntouchedBlankScriptRecord(
  record: ScriptRecord,
  options?: UntouchedBlankCheckOptions
): boolean {
  const effectiveRaw = options?.currentRawText ?? record.rawText;
  if (effectiveRaw.trim().length > 0) return false;

  const effectiveTitle = options?.currentTitle ?? record.title;
  if (!isDefaultUntitledSceneTitle(effectiveTitle, options?.defaultTitle)) {
    return false;
  }

  if (record.forkedFromId) return false;
  if (record.branchNote && record.branchNote.trim().length > 0) return false;
  if (record.pinned === true) return false;
  if (record.archived === true) return false;
  if (record.folder && record.folder.trim().length > 0) return false;
  if (record.tags && record.tags.length > 0) return false;

  if (options?.allScripts?.some((item) => item.id !== record.id && item.forkedFromId === record.id)) {
    return false;
  }

  return true;
}

export type FolderPickerOption =
  | {kind: 'existing'; folder: string; isCurrent: boolean}
  | {kind: 'create'; folder: string}
  | {kind: 'clear'};

export interface FolderPickerOptionsResult {
  items: FolderPickerOption[];
  hasExistingMatches: boolean;
}

/**
 * Pure option builder for the LibraryPreviewPane custom folder combobox.
 * Shows all existing folders on initial focus/toggle (`filterByDraft = false`),
 * filters by substring while typing (`filterByDraft = true`), offers a `create`
 * row when the trimmed draft is new, and offers `clear` when assigned to a folder.
 */
export function buildFolderPickerOptions(
  existingFolders: readonly string[],
  draft: string,
  currentFolder: string,
  filterByDraft: boolean
): FolderPickerOptionsResult {
  const normalizedDraft = draft.trim().replace(/\s+/g, ' ');
  const normalizedCurrent = currentFolder.trim().replace(/\s+/g, ' ');
  const draftLower = normalizedDraft.toLowerCase();
  const currentLower = normalizedCurrent.toLowerCase();

  const matchingFolders =
    filterByDraft && draftLower.length > 0
      ? existingFolders.filter((folder) => folder.toLowerCase().includes(draftLower))
      : existingFolders;

  const items: FolderPickerOption[] = matchingFolders.map((folder) => ({
    kind: 'existing',
    folder,
    isCurrent: currentLower.length > 0 && folder.toLowerCase() === currentLower,
  }));

  const hasExactMatch =
    draftLower.length > 0 &&
    existingFolders.some((folder) => folder.toLowerCase() === draftLower);

  if (normalizedDraft.length > 0 && !hasExactMatch) {
    items.push({kind: 'create', folder: normalizedDraft});
  }

  if (normalizedCurrent.length > 0 && (!filterByDraft || draftLower.length === 0)) {
    items.push({kind: 'clear'});
  }

  return {
    items,
    hasExistingMatches: matchingFolders.length > 0,
  };
}

/**
 * Pure keyboard selection stepper for the searchable Library list.
 */
export function stepLibrarySelectionIndex(
  currentIndex: number,
  delta: 1 | -1,
  totalCount: number
): number {
  if (totalCount <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= totalCount) {
    return delta > 0 ? 0 : totalCount - 1;
  }
  return (currentIndex + delta + totalCount) % totalCount;
}

export type TagPickerOption =
  | {kind: 'existing'; tag: string; count: number}
  | {kind: 'create'; tag: string};

export interface TagPickerOptionsResult {
  items: TagPickerOption[];
  hasExistingMatches: boolean;
}

/**
 * Pure option builder for the Tag Autocomplete combobox in LibraryPreviewPane & BulkBar:
 * - Excludes tags already attached to `currentTags`
 * - Strips leading `#` from user draft and filters by substring
 * - Sorts existing tags by frequency descending, then natural alphabetical order
 * - Appends a `create` option when the normalized draft is new
 */
export function buildTagPickerOptions(
  existingTags: readonly string[],
  currentTags: readonly string[],
  draft: string,
  tagCounts: Readonly<Record<string, number>> = {}
): TagPickerOptionsResult {
  const cleanDraft = draft
    .trim()
    .replace(/^#+/, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

  const currentSet = new Set(currentTags.map((t) => t.trim().toLowerCase()).filter(Boolean));
  const available = existingTags
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0 && !currentSet.has(t));

  const uniqueAvailable = Array.from(new Set(available));
  const matching =
    cleanDraft.length > 0
      ? uniqueAvailable.filter((tag) => tag.includes(cleanDraft))
      : uniqueAvailable;

  matching.sort((a, b) => {
    const aStarts = cleanDraft.length > 0 && a.startsWith(cleanDraft) ? 1 : 0;
    const bStarts = cleanDraft.length > 0 && b.startsWith(cleanDraft) ? 1 : 0;
    if (aStarts !== bStarts) return bStarts - aStarts;
    return (tagCounts[b] ?? 0) - (tagCounts[a] ?? 0) || compareNaturalText(a, b);
  });

  const items: TagPickerOption[] = matching.map((tag) => ({
    kind: 'existing',
    tag,
    count: tagCounts[tag] ?? 0,
  }));

  const hasExactExisting = cleanDraft.length > 0 && uniqueAvailable.includes(cleanDraft);
  if (cleanDraft.length > 0 && !currentSet.has(cleanDraft) && !hasExactExisting) {
    items.push({kind: 'create', tag: cleanDraft});
  }

  return {
    items,
    hasExistingMatches: matching.length > 0,
  };
}

export type FolderRenamePlan =
  | {kind: 'noop'}
  | {
      kind: 'rename';
      sourceFolder: string;
      targetFolder: string;
      affectedScriptIds: string[];
    }
  | {
      kind: 'merge';
      sourceFolder: string;
      targetFolder: string;
      affectedScriptIds: string[];
      targetExistingCount: number;
    };

/**
 * Pure planner for renaming a folder in the Slim Rail.
 * Detects exact no-ops, simple renames (including case-only renames), and collisions
 * with an existing folder (returned as `kind: 'merge'` so the UI can request confirmation).
 */
export function planFolderRename(
  customScripts: readonly ScriptRecord[],
  sourceFolder: string,
  nextFolder: string
): FolderRenamePlan {
  const sourceClean = sourceFolder.trim().replace(/\s+/g, ' ');
  const targetClean = nextFolder.trim().replace(/\s+/g, ' ');
  if (!sourceClean || !targetClean || sourceClean === targetClean) {
    return {kind: 'noop'};
  }

  const sourceLower = sourceClean.toLowerCase();
  const targetLower = targetClean.toLowerCase();
  const affectedScriptIds: string[] = [];
  let targetExistingCount = 0;
  let canonicalTargetName = targetClean;

  for (const record of customScripts) {
    const folder = record.folder?.trim().replace(/\s+/g, ' ') ?? '';
    if (!folder) continue;
    const lower = folder.toLowerCase();
    if (lower === sourceLower) {
      affectedScriptIds.push(record.id);
    } else if (lower === targetLower) {
      targetExistingCount += 1;
      if (targetExistingCount === 1) {
        canonicalTargetName = folder;
      }
    }
  }

  if (affectedScriptIds.length === 0) {
    return {kind: 'noop'};
  }

  if (sourceLower !== targetLower && targetExistingCount > 0) {
    return {
      kind: 'merge',
      sourceFolder: sourceClean,
      targetFolder: canonicalTargetName,
      affectedScriptIds,
      targetExistingCount,
    };
  }

  return {
    kind: 'rename',
    sourceFolder: sourceClean,
    targetFolder: targetClean,
    affectedScriptIds,
  };
}

/**
 * Pure bulk metadata transforms (all strictly preserve `updatedAt` so organizing
 * never perturbs Recents ordering). Returns ONLY records whose fields actually changed.
 */
export function applyBulkFolderUpdate(
  records: readonly ScriptRecord[],
  targetIds: ReadonlySet<string>,
  folder: string | null
): ScriptRecord[] {
  const cleanFolder = folder ? folder.trim().replace(/\s+/g, ' ') : '';
  const nextFolder = cleanFolder.length > 0 ? cleanFolder : undefined;
  const changed: ScriptRecord[] = [];

  for (const record of records) {
    if (!targetIds.has(record.id)) continue;
    const prevFolder = record.folder?.trim().replace(/\s+/g, ' ') || undefined;
    if (prevFolder === nextFolder) continue;

    const updated: ScriptRecord = {...record};
    if (nextFolder) {
      updated.folder = nextFolder;
    } else {
      delete updated.folder;
    }
    changed.push(sanitizeScriptRecord(updated));
  }

  return changed;
}

export function applyBulkTagUpdate(
  records: readonly ScriptRecord[],
  targetIds: ReadonlySet<string>,
  mode: 'add' | 'remove',
  rawTag: string
): ScriptRecord[] {
  const cleanTag = rawTag
    .trim()
    .replace(/^#+/, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  if (!cleanTag) return [];

  const changed: ScriptRecord[] = [];
  for (const record of records) {
    if (!targetIds.has(record.id)) continue;
    const prevTags = normalizeScriptTags(record.tags);
    const hasTag = prevTags.includes(cleanTag);
    if (mode === 'add' && hasTag) continue;
    if (mode === 'remove' && !hasTag) continue;

    const nextTags =
      mode === 'add'
        ? normalizeScriptTags([...prevTags, cleanTag])
        : prevTags.filter((t) => t !== cleanTag);

    const updated: ScriptRecord = {...record};
    if (nextTags.length > 0) {
      updated.tags = nextTags;
    } else {
      delete updated.tags;
    }
    changed.push(sanitizeScriptRecord(updated));
  }

  return changed;
}

/**
 * Expands a set of custom script IDs to include every connected member of their
 * `forkedFromId` family trees while preserving all lineage relationships.
 */
export function collectConnectedFamilyIds(
  records: readonly ScriptRecord[],
  seedIds: ReadonlySet<string>
): Set<string> {
  const expanded = new Set<string>();
  if (seedIds.size === 0) return expanded;

  const lineage = resolveScriptLineage(records);
  for (const id of seedIds) {
    const node = lineage.nodeById.get(id);
    if (!node) {
      expanded.add(id);
      continue;
    }
    const family = lineage.familyByRootId.get(node.rootId);
    if (!family) {
      expanded.add(id);
      continue;
    }
    for (const member of family.nodes) {
      expanded.add(member.id);
    }
  }
  return expanded;
}

export interface SingleArchiveActionPlan {
  targetId: string;
  nextArchived: boolean;
  familyAffectedIds: string[];
  otherAffectedCount: number;
}

/**
 * Inspects whether archiving/unarchiving a single script affects other members of
 * its connected branch family so the UI can offer a Script Only vs. Entire Family choice.
 */
export function planSingleArchiveAction(
  records: readonly ScriptRecord[],
  targetId: string,
  nextArchived: boolean
): SingleArchiveActionPlan {
  const familyIds = collectConnectedFamilyIds(records, new Set([targetId]));
  const familyAffectedIds: string[] = [];
  let otherAffectedCount = 0;

  for (const record of records) {
    if (!familyIds.has(record.id)) continue;
    const isArchived = record.archived === true;
    if (isArchived === nextArchived) continue;
    familyAffectedIds.push(record.id);
    if (record.id !== targetId) {
      otherAffectedCount += 1;
    }
  }

  return {
    targetId,
    nextArchived,
    familyAffectedIds,
    otherAffectedCount,
  };
}

export function applyBulkArchiveUpdate(
  records: readonly ScriptRecord[],
  targetIds: ReadonlySet<string>,
  archived: boolean
): ScriptRecord[] {
  const changed: ScriptRecord[] = [];
  for (const record of records) {
    if (!targetIds.has(record.id)) continue;
    const prevArchived = record.archived === true;
    if (prevArchived === archived) continue;

    const updated: ScriptRecord = {...record};
    if (archived) {
      updated.archived = true;
    } else {
      delete updated.archived;
    }
    changed.push(sanitizeScriptRecord(updated));
  }
  return changed;
}

export function applyBulkPinUpdate(
  records: readonly ScriptRecord[],
  targetIds: ReadonlySet<string>,
  pinned: boolean
): ScriptRecord[] {
  const changed: ScriptRecord[] = [];
  for (const record of records) {
    if (!targetIds.has(record.id)) continue;
    const prevPinned = record.pinned === true;
    if (prevPinned === pinned) continue;

    const updated: ScriptRecord = {...record};
    if (pinned) {
      updated.pinned = true;
    } else {
      delete updated.pinned;
    }
    changed.push(sanitizeScriptRecord(updated));
  }
  return changed;
}

export function applyFolderRename(
  records: readonly ScriptRecord[],
  sourceFolder: string,
  targetFolder: string
): ScriptRecord[] {
  const sourceLower = sourceFolder.trim().replace(/\s+/g, ' ').toLowerCase();
  const targetClean = targetFolder.trim().replace(/\s+/g, ' ');
  if (!sourceLower || !targetClean) return [];

  const targetIds = new Set<string>();
  for (const record of records) {
    const folder = record.folder?.trim().replace(/\s+/g, ' ') ?? '';
    if (folder.toLowerCase() === sourceLower) {
      targetIds.add(record.id);
    }
  }
  return applyBulkFolderUpdate(records, targetIds, targetClean);
}

export interface QuickSwitcherOptions {
  includeArchived?: boolean;
  includeExamples?: boolean;
  activeScriptId?: string | null;
  limit?: number;
}

export type QuickSwitcherItem =
  | {
      kind: 'custom';
      id: string;
      title: string;
      folder?: string;
      tags?: string[];
      pinned?: boolean;
      archived?: boolean;
      updatedAt: number;
      matchSnippet?: string;
      record: ScriptRecord;
    }
  | {
      kind: 'example';
      id: string;
      title: string;
      topology: string;
      folder?: string;
      tags?: string[];
      clipUrl?: string;
      matchSnippet?: string;
      example: BundledExample;
    };

function scoreQuickSwitcherMatch(
  normalizedQuery: string,
  title: string,
  folder: string | undefined,
  tags: readonly string[] | undefined,
  branchNote: string | undefined,
  extraMeta: string | undefined,
  rawText: string
): {score: number; matchSnippet?: string} | null {
  if (!normalizedQuery) {
    return {score: 0};
  }

  const lowerTitle = title.toLowerCase();
  if (lowerTitle === normalizedQuery) return {score: 100};
  if (lowerTitle.startsWith(normalizedQuery)) return {score: 85};
  if (lowerTitle.includes(normalizedQuery)) return {score: 70};

  if (folder?.toLowerCase().includes(normalizedQuery)) return {score: 55};
  if (tags?.some((t) => t.toLowerCase().includes(normalizedQuery))) return {score: 50};
  if (branchNote?.toLowerCase().includes(normalizedQuery)) return {score: 45};
  if (extraMeta?.toLowerCase().includes(normalizedQuery)) return {score: 40};

  const snippet = extractBodyMatchSnippet(rawText, normalizedQuery);
  if (snippet) return {score: 25, matchSnippet: snippet};
  return null;
}

/**
 * Pure query engine for the global Cmd/Ctrl + K Quick Switcher.
 * - Searches active custom scripts first by default.
 * - Optional inline toggles add Archived custom scripts and/or Bundled Examples.
 * - Zero-query mode lists recent active scripts (pinned prioritized, then updatedAt desc).
 */
export function buildQuickSwitcherItems(
  customScripts: readonly ScriptRecord[],
  examples: readonly BundledExample[],
  query: string,
  options: QuickSwitcherOptions = {}
): QuickSwitcherItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  const includeArchived = options.includeArchived === true;
  const includeExamples = options.includeExamples === true;
  const limit = Math.max(1, options.limit ?? 40);

  const scoredActive: Array<{item: QuickSwitcherItem; score: number; pinned: number; updatedAt: number}> = [];
  const scoredArchived: Array<{item: QuickSwitcherItem; score: number; pinned: number; updatedAt: number}> = [];
  const scoredExamples: Array<{item: QuickSwitcherItem; score: number; order: number}> = [];

  for (const record of customScripts) {
    const isArchived = record.archived === true;
    if (isArchived && !includeArchived) continue;

    const match = scoreQuickSwitcherMatch(
      normalizedQuery,
      record.title,
      record.folder,
      record.tags,
      record.branchNote,
      undefined,
      record.rawText
    );
    if (!match) continue;

    const item: QuickSwitcherItem = {
      kind: 'custom',
      id: record.id,
      title: record.title,
      ...(record.folder ? {folder: record.folder} : {}),
      ...(record.tags && record.tags.length > 0 ? {tags: record.tags} : {}),
      ...(record.pinned ? {pinned: true} : {}),
      ...(isArchived ? {archived: true} : {}),
      updatedAt: record.updatedAt,
      ...(match.matchSnippet ? {matchSnippet: match.matchSnippet} : {}),
      record,
    };

    const bucket = isArchived ? scoredArchived : scoredActive;
    bucket.push({
      item,
      score: match.score,
      pinned: record.pinned ? 1 : 0,
      updatedAt: record.updatedAt,
    });
  }

  const sortCustomBucket = (
    list: Array<{item: QuickSwitcherItem; score: number; pinned: number; updatedAt: number}>
  ) => {
    list.sort((a, b) => {
      if (normalizedQuery.length > 0) {
        if (b.score !== a.score) return b.score - a.score;
      } else if (b.pinned !== a.pinned) {
        return b.pinned - a.pinned;
      }
      return b.updatedAt - a.updatedAt || compareNaturalText(a.item.title, b.item.title);
    });
  };

  sortCustomBucket(scoredActive);
  sortCustomBucket(scoredArchived);

  if (includeExamples) {
    for (let idx = 0; idx < examples.length; idx += 1) {
      const example = examples[idx];
      const match = scoreQuickSwitcherMatch(
        normalizedQuery,
        example.title,
        example.folder,
        example.tags,
        example.branchNote,
        `${example.topology} ${example.category ?? ''} ${example.summary}`,
        example.content
      );
      if (!match) continue;
      scoredExamples.push({
        item: {
          kind: 'example',
          id: example.id,
          title: example.title,
          topology: example.topology,
          ...(example.folder ? {folder: example.folder} : {}),
          ...(example.tags && example.tags.length > 0 ? {tags: example.tags} : {}),
          ...(match.matchSnippet ? {matchSnippet: match.matchSnippet} : {}),
          example,
        },
        score: match.score,
        order: idx,
      });
    }

    if (normalizedQuery.length > 0) {
      scoredExamples.sort((a, b) => b.score - a.score || a.order - b.order);
    }
  }

  return [
    ...scoredActive.map((e) => e.item),
    ...scoredArchived.map((e) => e.item),
    ...scoredExamples.map((e) => e.item),
  ].slice(0, limit);
}

