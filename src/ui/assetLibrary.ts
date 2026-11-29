import {useCallback, useEffect, useState} from 'react';
import type {DraftBriefState, ReferenceAttachment, ReferenceEntry} from './aiAssistant.ts';
import {
  base64ToUint8Array,
  blobToUint8Array,
  buildAssetDownloadFilename,
  buildAttachmentFingerprint,
  compressImageFile,
  computeSha256Hex,
  filenameToDefaultLabel,
  uint8ArrayToBase64,
} from './briefMedia.ts';
import {
  normalizeAssetHash,
  normalizeScriptTags,
  scriptLibraryDb,
  sortReferenceAssets,
  type ReferenceAssetRecord,
  type SaveReferenceAssetResult,
  type ScriptLibraryStore,
} from './scriptLibraryDb.ts';

export type AssetSortMode = 'recent' | 'label';

export const ASSET_SORT_PREF_STORAGE_KEY = 'auteur-asset-library-sort-v1';

export interface AssetTagFacet {
  tag: string;
  count: number;
}

export interface AssetReferenceDraftPayload {
  kind: 'image';
  label: string;
  assetId: string;
  contentHash: string;
  attachment: ReferenceAttachment;
}

/**
 * Splits a user-entered tag string (comma or `#`-prefixed tokens) and normalizes it
 * into lowercase, whitespace-collapsed, deduplicated tags.
 */
export function parseAssetTagInput(raw: string): string[] {
  const parts = raw
    .split(',')
    .map((part) => part.trim().replace(/^#+/, '').trim())
    .filter((part) => part.length > 0);
  return normalizeScriptTags(parts);
}

/**
 * Merges additional tags into an existing asset's normalized tag list without duplicates.
 */
export function mergeAssetTags(
  existingTags: readonly string[],
  rawInput: string
): string[] {
  return normalizeScriptTags([...existingTags, ...parseAssetTagInput(rawInput)]);
}

/**
 * Removes a single tag from an asset's tag list (case-insensitive).
 */
export function removeAssetTag(existingTags: readonly string[], tagToRemove: string): string[] {
  const target = tagToRemove.trim().toLowerCase();
  return normalizeScriptTags(existingTags).filter((tag) => tag !== target);
}

/**
 * Collects all distinct tags across saved assets with usage counts, sorted by frequency then A–Z.
 */
export function collectAssetTagFacets(assets: readonly ReferenceAssetRecord[]): AssetTagFacet[] {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    for (const tag of asset.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({tag, count}))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Natural alphabetical label comparator (`Hero 2` sorts before `Hero 10`).
 */
export function compareNaturalAssetLabel(a: string, b: string): number {
  return a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'});
}

/**
 * Loads the persisted Asset Library sort preference (`recent` = date added newest first, `label` = A–Z).
 */
export function loadAssetSortMode(): AssetSortMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'recent';
    const raw = window.localStorage.getItem(ASSET_SORT_PREF_STORAGE_KEY);
    return raw === 'label' ? 'label' : 'recent';
  } catch {
    return 'recent';
  }
}

/**
 * Persists the user's preferred Asset Library sort mode safely.
 */
export function saveAssetSortMode(mode: AssetSortMode): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ASSET_SORT_PREF_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Sorts ReferenceAssetRecords with deterministic priority:
 * 1. Assets already attached in the active Scene Brief (when `attachedHashes` is provided)
 * 2. Pinned assets
 * 3. Active sort mode (`recent` = newest `createdAt` date added first; `label` = natural A–Z)
 */
export function sortReferenceAssetsByMode(
  assets: readonly ReferenceAssetRecord[],
  options?: {
    sortBy?: AssetSortMode;
    attachedHashes?: ReadonlySet<string> | null;
  }
): ReferenceAssetRecord[] {
  const sortBy: AssetSortMode = options?.sortBy ?? 'recent';
  const attachedHashes = options?.attachedHashes ?? null;

  return [...assets].sort((a, b) => {
    if (attachedHashes && attachedHashes.size > 0) {
      const aAttached = attachedHashes.has(a.contentHash) ? 1 : 0;
      const bAttached = attachedHashes.has(b.contentHash) ? 1 : 0;
      if (aAttached !== bAttached) {
        return bAttached - aAttached;
      }
    }

    const aPinned = a.pinned ? 1 : 0;
    const bPinned = b.pinned ? 1 : 0;
    if (aPinned !== bPinned) {
      return bPinned - aPinned;
    }

    if (sortBy === 'label') {
      const labelDiff = compareNaturalAssetLabel(a.label, b.label);
      if (labelDiff !== 0) return labelDiff;
      return b.createdAt - a.createdAt || a.id.localeCompare(b.id);
    }

    return (
      b.createdAt - a.createdAt ||
      b.updatedAt - a.updatedAt ||
      compareNaturalAssetLabel(a.label, b.label) ||
      a.id.localeCompare(b.id)
    );
  });
}

/**
 * Filters ReferenceAssetRecords by optional search query (matches label, filename, or `#tag`),
 * optional selected tag chip, and optional `pinnedOnly` scope.
 */
export function filterReferenceAssets(
  assets: readonly ReferenceAssetRecord[],
  query: string,
  selectedTag: string | null,
  options?: {pinnedOnly?: boolean}
): ReferenceAssetRecord[] {
  const cleanTag = selectedTag?.trim().toLowerCase() || null;
  const pinnedOnly = Boolean(options?.pinnedOnly);
  const rawTerms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);

  return assets.filter((asset) => {
    if (pinnedOnly && !asset.pinned) {
      return false;
    }
    if (cleanTag && !asset.tags.includes(cleanTag)) {
      return false;
    }
    if (rawTerms.length === 0) return true;

    const labelLower = asset.label.toLowerCase();
    const fileNameLower = (asset.fileName ?? '').toLowerCase();
    return rawTerms.every((term) => {
      if (term.startsWith('#')) {
        const tagQuery = term.slice(1);
        if (!tagQuery) return true;
        return asset.tags.some((t) => t.includes(tagQuery));
      }
      return (
        labelLower.includes(term) ||
        fileNameLower.includes(term) ||
        asset.tags.some((t) => t.includes(term))
      );
    });
  });
}

/**
 * Returns the normalized contentHash carried by a Brief ReferenceEntry (either on the entry or its attachment).
 */
export function getReferenceEntryContentHash(entry: ReferenceEntry): string | null {
  const raw = entry.contentHash ?? entry.attachment?.contentHash;
  if (!raw) return null;
  const clean = normalizeAssetHash(raw);
  return clean.length > 0 ? clean : null;
}

/**
 * Finds an existing Brief ReferenceEntry that already represents the same image contentHash.
 */
export function findDuplicateBriefEntryByHash(
  references: readonly ReferenceEntry[],
  contentHash?: string | null
): ReferenceEntry | null {
  if (!contentHash) return null;
  const cleanHash = normalizeAssetHash(contentHash);
  if (!cleanHash) return null;
  for (const entry of references) {
    if (getReferenceEntryContentHash(entry) === cleanHash) {
      return entry;
    }
  }
  return null;
}

/**
 * Converts a stored ReferenceAssetRecord into a ready-to-attach Brief ReferenceEntry draft
 * with inline base64, dataUrl preview, deterministic fingerprint, assetId, and contentHash.
 */
export async function referenceAssetToBriefDraft(
  asset: ReferenceAssetRecord
): Promise<AssetReferenceDraftPayload> {
  const bytes = await blobToUint8Array(asset.blob);
  const base64 = uint8ArrayToBase64(bytes);
  const mimeType = asset.mimeType || asset.blob.type || 'image/jpeg';
  const dataUrl = `data:${mimeType};base64,${base64}`;
  const contentHash = normalizeAssetHash(asset.contentHash) || (await computeSha256Hex(bytes));
  const sizeBytes = bytes.byteLength || asset.sizeBytes;

  return {
    kind: 'image',
    label: asset.label,
    assetId: asset.id,
    contentHash,
    attachment: {
      source: 'inline',
      mimeType,
      fileName: asset.fileName ?? buildAssetDownloadFilename(asset.label, mimeType),
      sizeBytes,
      ...(asset.width > 0 ? {width: asset.width} : {}),
      ...(asset.height > 0 ? {height: asset.height} : {}),
      inlineBase64: base64,
      previewUrl: dataUrl,
      contentHash,
      fingerprint: buildAttachmentFingerprint([
        'inline_image',
        mimeType,
        contentHash,
      ]),
    },
  };
}

/**
 * Compresses a local image File, computes its SHA-256 contentHash, and saves it to the
 * IndexedDB Asset Library with hash-based deduplication.
 */
export async function importImageFileToAssetLibrary(
  file: File,
  options?: {
    label?: string;
    tags?: readonly string[];
    store?: ScriptLibraryStore;
  }
): Promise<SaveReferenceAssetResult> {
  const compressed = await compressImageFile(file);
  const store = options?.store ?? scriptLibraryDb;
  return store.saveReferenceAsset({
    contentHash: compressed.contentHash,
    label: options?.label?.trim() || filenameToDefaultLabel(file.name),
    tags: options?.tags ?? [],
    mimeType: compressed.mimeType,
    fileName: file.name,
    width: compressed.width,
    height: compressed.height,
    sizeBytes: compressed.sizeBytes,
    blob: compressed.blob,
  });
}

/**
 * Saves an inline image ReferenceEntry from the Scene Brief into the Asset Library (opt-in),
 * deduplicating by SHA-256 contentHash so the same image is never stored twice.
 */
export async function saveBriefEntryToAssetLibrary(
  entry: ReferenceEntry,
  options?: {
    tags?: readonly string[];
    store?: ScriptLibraryStore;
  }
): Promise<SaveReferenceAssetResult> {
  const att = entry.attachment;
  if (!att || att.source !== 'inline' || !att.inlineBase64) {
    throw new Error('Only inline image references can be saved to the Asset Library.');
  }

  const bytes = base64ToUint8Array(att.inlineBase64);
  const contentHash =
    normalizeAssetHash(entry.contentHash ?? att.contentHash ?? '') ||
    (await computeSha256Hex(bytes));
  const mimeType = att.mimeType || 'image/jpeg';
  const blob = new Blob([new Uint8Array(bytes)], {type: mimeType});
  const store = options?.store ?? scriptLibraryDb;

  return store.saveReferenceAsset({
    contentHash,
    label: entry.label.trim() || (att.fileName ? filenameToDefaultLabel(att.fileName) : 'Reference'),
    tags: options?.tags ?? [],
    mimeType,
    fileName: att.fileName,
    width: att.width ?? 0,
    height: att.height ?? 0,
    sizeBytes: bytes.byteLength,
    blob,
  });
}

/**
 * Rehydrates stripped Brief references backed by IndexedDB Asset Library entries (`assetId` or `contentHash`)
 * when restoring a saved AI session, replacing `omittedAttachmentTag` with the full inline image payload.
 */
export async function rehydrateBriefReferencesFromAssetLibrary(
  brief: DraftBriefState,
  store: ScriptLibraryStore = scriptLibraryDb
): Promise<{brief: DraftBriefState; rehydratedCount: number}> {
  let rehydratedCount = 0;
  const nextRefs: ReferenceEntry[] = [];

  for (const entry of brief.references) {
    if (entry.attachment) {
      nextRefs.push(entry);
      continue;
    }

    const assetId = entry.assetId?.trim();
    const contentHash = entry.contentHash ? normalizeAssetHash(entry.contentHash) : '';
    if (!assetId && !contentHash) {
      nextRefs.push(entry);
      continue;
    }

    let asset: ReferenceAssetRecord | null = null;
    if (assetId) {
      asset = await store.getReferenceAsset(assetId);
    }
    if (!asset && contentHash) {
      asset = await store.getReferenceAssetByHash(contentHash);
    }

    if (!asset) {
      nextRefs.push(entry);
      continue;
    }

    const hydrated = await referenceAssetToBriefDraft(asset);
    rehydratedCount += 1;
    const restored: ReferenceEntry = {
      id: entry.id,
      handle: entry.handle,
      kind: 'image',
      label: entry.label || hydrated.label,
      ...(entry.note !== undefined ? {note: entry.note} : {}),
      assetId: asset.id,
      contentHash: hydrated.contentHash,
      attachment: hydrated.attachment,
    };
    nextRefs.push(restored);
  }

  if (rehydratedCount === 0) {
    return {brief, rehydratedCount: 0};
  }

  return {
    rehydratedCount,
    brief: {
      ...brief,
      references: nextRefs,
    },
  };
}

/**
 * Triggers a browser file download for a stored ReferenceAssetRecord using a clean `<label>.<ext>` filename.
 */
export function triggerReferenceAssetDownload(asset: ReferenceAssetRecord): string {
  const filename = buildAssetDownloadFilename(asset.label, asset.mimeType, asset.fileName);
  const objectUrl = URL.createObjectURL(asset.blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return filename;
}

// Lightweight cross-component pub/sub so File > Asset Library and Scene Brief stay in sync
const assetLibraryListeners = new Set<() => void>();

export function notifyAssetLibraryChanged(): void {
  for (const listener of assetLibraryListeners) {
    listener();
  }
}

export interface UseAssetLibraryResult {
  assets: ReferenceAssetRecord[];
  isLoading: boolean;
  reload: () => Promise<void>;
  importFiles: (
    files: FileList | readonly File[]
  ) => Promise<{
    created: ReferenceAssetRecord[];
    duplicates: ReferenceAssetRecord[];
    failed: Array<{fileName: string; message: string}>;
  }>;
  updateAssetMeta: (
    id: string,
    patch: {label?: string; tags?: readonly string[]; pinned?: boolean}
  ) => Promise<ReferenceAssetRecord | null>;
  deleteAsset: (id: string) => Promise<void>;
}

export function useAssetLibrary(enabled = true): UseAssetLibraryResult {
  const [assets, setAssets] = useState<ReferenceAssetRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(enabled);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await scriptLibraryDb.listReferenceAssets();
      setAssets(list);
    } catch (error) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[AssetLibrary] Failed to load reference assets:', error);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void reload();
  }, [enabled, reload]);

  useEffect(() => {
    if (!enabled) return;
    const handleExternalChange = () => {
      void reload();
    };
    assetLibraryListeners.add(handleExternalChange);
    return () => {
      assetLibraryListeners.delete(handleExternalChange);
    };
  }, [enabled, reload]);

  const importFiles = useCallback(async (fileInput: FileList | readonly File[]) => {
    const files = Array.from(fileInput);
    const created: ReferenceAssetRecord[] = [];
    const duplicates: ReferenceAssetRecord[] = [];
    const failed: Array<{fileName: string; message: string}> = [];

    for (const file of files) {
      try {
        const result = await importImageFileToAssetLibrary(file);
        if (result.status === 'created') {
          created.push(result.asset);
        } else {
          duplicates.push(result.asset);
        }
      } catch (error) {
        failed.push({
          fileName: file.name,
          message: error instanceof Error ? error.message : 'Failed to import image.',
        });
      }
    }

    if (created.length > 0) {
      await reload();
      notifyAssetLibraryChanged();
    }

    return {created, duplicates, failed};
  }, [reload]);

  const updateAssetMeta = useCallback(
    async (id: string, patch: {label?: string; tags?: readonly string[]; pinned?: boolean}) => {
      const updated = await scriptLibraryDb.updateReferenceAssetMeta(id, patch);
      if (updated) {
        setAssets((prev) =>
          sortReferenceAssets(prev.map((item) => (item.id === id ? updated : item)))
        );
        notifyAssetLibraryChanged();
      }
      return updated;
    },
    []
  );

  const deleteAsset = useCallback(async (id: string) => {
    await scriptLibraryDb.deleteReferenceAsset(id);
    setAssets((prev) => prev.filter((item) => item.id !== id));
    notifyAssetLibraryChanged();
  }, []);

  return {
    assets,
    isLoading,
    reload,
    importFiles,
    updateAssetMeta,
    deleteAsset,
  };
}
