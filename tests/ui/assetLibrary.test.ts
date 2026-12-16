import {describe, expect, it} from 'vitest';
import {
  collectAssetTagFacets,
  filterReferenceAssets,
  findDuplicateBriefEntryByHash,
  mergeAssetTags,
  parseAssetTagInput,
  referenceAssetToBriefDraft,
  rehydrateBriefReferencesFromAssetLibrary,
  removeAssetTag,
  saveBriefEntryToAssetLibrary,
  sortReferenceAssetsByMode,
} from '../../src/ui/assetLibrary.ts';
import {
  EMPTY_DRAFT_BRIEF,
  type DraftBriefState,
  type ReferenceEntry,
} from '../../src/ui/aiAssistant.ts';
import {stripBriefMediaForStorage} from '../../src/ui/ai/sessionStore.ts';
import {
  base64ToUint8Array,
  buildAssetDownloadFilename,
  computeSha256Hex,
  IMAGE_MAX_LONGEST_EDGE,
  IMAGE_PASSTHROUGH_MAX_BYTES,
  mimeTypeToImageExtension,
  shouldPassthroughCompressedImage,
  uint8ArrayToBase64,
} from '../../src/ui/briefMedia.ts';
import {
  createScriptLibraryStore,
  REFERENCE_ASSETS_HASH_INDEX,
  REFERENCE_ASSETS_STORE_NAME,
  SCRIPT_LIBRARY_DB_VERSION,
  type ReferenceAssetRecord,
} from '../../src/ui/scriptLibraryDb.ts';

function makeTestBlob(bytes: number[], mimeType = 'image/webp'): Blob {
  return new Blob([new Uint8Array(bytes)], {type: mimeType});
}

describe('briefMedia hashing, passthrough, and download helpers', () => {
  it('computes FIPS 180-4 SHA-256 hex digests accurately for empty and ASCII inputs', async () => {
    const emptyHash = await computeSha256Hex(new Uint8Array(0));
    expect(emptyHash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');

    const abcBytes = new TextEncoder().encode('abc');
    const abcHash = await computeSha256Hex(abcBytes);
    expect(abcHash).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('roundtrips Uint8Array <-> base64 losslessly', () => {
    const original = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42, 99]);
    const encoded = uint8ArrayToBase64(original);
    const decoded = base64ToUint8Array(encoded);
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it('bypasses lossy re-compression only for already-compact JPEG/WebP images within bounds', () => {
    expect(
      shouldPassthroughCompressedImage({
        mimeType: 'image/webp',
        width: 1200,
        height: 1600,
        sizeBytes: 240_000,
      })
    ).toBe(true);

    expect(
      shouldPassthroughCompressedImage({
        mimeType: 'image/jpeg',
        width: IMAGE_MAX_LONGEST_EDGE,
        height: 900,
        sizeBytes: IMAGE_PASSTHROUGH_MAX_BYTES,
      })
    ).toBe(true);

    // Oversized edge -> compress
    expect(
      shouldPassthroughCompressedImage({
        mimeType: 'image/jpeg',
        width: IMAGE_MAX_LONGEST_EDGE + 1,
        height: 900,
        sizeBytes: 200_000,
      })
    ).toBe(false);

    // PNG -> convert to WebP
    expect(
      shouldPassthroughCompressedImage({
        mimeType: 'image/png',
        width: 800,
        height: 800,
        sizeBytes: 120_000,
      })
    ).toBe(false);

    // Oversized byte weight -> re-compress
    expect(
      shouldPassthroughCompressedImage({
        mimeType: 'image/webp',
        width: 1200,
        height: 900,
        sizeBytes: IMAGE_PASSTHROUGH_MAX_BYTES + 1,
      })
    ).toBe(false);
  });

  it('builds clean filesystem-safe download filenames from asset labels and MIME types', () => {
    expect(mimeTypeToImageExtension('image/webp')).toBe('webp');
    expect(mimeTypeToImageExtension('image/jpeg')).toBe('jpg');
    expect(mimeTypeToImageExtension('image/png')).toBe('png');

    expect(buildAssetDownloadFilename('My Face Portrait!', 'image/webp')).toBe(
      'my-face-portrait.webp'
    );
    expect(buildAssetDownloadFilename('   ', 'image/jpeg', 'IMG_0421.JPG')).toBe('img-0421.jpg');
    expect(buildAssetDownloadFilename('@@@', 'image/jpeg')).toBe('reference-asset.jpg');
  });
});

describe('Asset Library store CRUD & hash deduplication', () => {
  it('declares current DB version with referenceAssets store and unique contentHash index constants', () => {
    expect(SCRIPT_LIBRARY_DB_VERSION).toBe(6);
    expect(REFERENCE_ASSETS_STORE_NAME).toBe('referenceAssets');
    expect(REFERENCE_ASSETS_HASH_INDEX).toBe('contentHash');
  });

  it('deduplicates identical image hashes without creating duplicate rows or overwriting metadata', async () => {
    const store = createScriptLibraryStore({indexedDB: null, fallbackStorageKey: null});
    const bytesA = [10, 20, 30, 40, 50];
    const hashA = await computeSha256Hex(new Uint8Array(bytesA));

    const first = await store.saveReferenceAsset({
      contentHash: hashA,
      label: 'My Face Portrait',
      tags: ['Character', '  Lead  ', 'character'],
      mimeType: 'image/webp',
      fileName: 'portrait.webp',
      width: 800,
      height: 1000,
      blob: makeTestBlob(bytesA),
      createdAt: 1000,
      updatedAt: 1000,
    });

    expect(first.status).toBe('created');
    expect(first.asset.label).toBe('My Face Portrait');
    expect(first.asset.tags).toEqual(['character', 'lead']);
    expect(first.asset.contentHash).toBe(hashA);

    // Re-importing the exact same image (even with uppercase hash & different label) must NOT duplicate
    const duplicate = await store.saveReferenceAsset({
      contentHash: hashA.toUpperCase(),
      label: 'Duplicate Upload Copy',
      tags: ['other'],
      mimeType: 'image/webp',
      fileName: 'copy.webp',
      width: 800,
      height: 1000,
      blob: makeTestBlob(bytesA),
      createdAt: 2000,
      updatedAt: 2000,
    });

    expect(duplicate.status).toBe('duplicate');
    expect(duplicate.asset.id).toBe(first.asset.id);
    expect(duplicate.asset.label).toBe('My Face Portrait');
    expect(duplicate.asset.tags).toEqual(['character', 'lead']);

    const all = await store.listReferenceAssets();
    expect(all).toHaveLength(1);
    expect(await store.getReferenceAssetByHash(hashA.toUpperCase())).toMatchObject({
      id: first.asset.id,
      label: 'My Face Portrait',
    });
  });

  it('updates asset labels/tags and deletes assets cleanly', async () => {
    const store = createScriptLibraryStore({indexedDB: null, fallbackStorageKey: null});
    const hash1 = await computeSha256Hex(new Uint8Array([1, 2, 3]));
    const hash2 = await computeSha256Hex(new Uint8Array([4, 5, 6]));

    const a1 = await store.saveReferenceAsset({
      contentHash: hash1,
      label: 'Alleyway',
      tags: ['location'],
      mimeType: 'image/jpeg',
      width: 1600,
      height: 900,
      blob: makeTestBlob([1, 2, 3], 'image/jpeg'),
      createdAt: 1000,
      updatedAt: 1000,
    });
    const a2 = await store.saveReferenceAsset({
      contentHash: hash2,
      label: 'Jacket',
      tags: ['wardrobe'],
      mimeType: 'image/jpeg',
      width: 900,
      height: 1200,
      blob: makeTestBlob([4, 5, 6], 'image/jpeg'),
      createdAt: 2000,
      updatedAt: 2000,
    });

    const updated = await store.updateReferenceAssetMeta(a1.asset.id, {
      label: 'Rainy Alleyway',
      tags: ['location', 'night', '  Rain '],
    });
    expect(updated?.label).toBe('Rainy Alleyway');
    expect(updated?.tags).toEqual(['location', 'night', 'rain']);
    expect(updated?.contentHash).toBe(hash1);

    // Pinning floats the asset to the top without mutating createdAt or updatedAt
    const updatedBeforePin = updated!.updatedAt;
    const pinned = await store.updateReferenceAssetMeta(a1.asset.id, {pinned: true});
    expect(pinned?.pinned).toBe(true);
    expect(pinned?.createdAt).toBe(1000);
    expect(pinned?.updatedAt).toBe(updatedBeforePin);

    const listedAfterPin = await store.listReferenceAssets();
    expect(listedAfterPin.map((item) => item.id)).toEqual([a1.asset.id, a2.asset.id]);

    const unpinned = await store.updateReferenceAssetMeta(a1.asset.id, {pinned: false});
    expect(unpinned?.pinned).toBeUndefined();
    const listedAfterUnpin = await store.listReferenceAssets();
    // Unpinned default order is newest date added (createdAt desc)
    expect(listedAfterUnpin.map((item) => item.id)).toEqual([a2.asset.id, a1.asset.id]);

    await store.deleteReferenceAsset(a2.asset.id);
    const remaining = await store.listReferenceAssets();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(a1.asset.id);
  });
});

describe('Asset Library tag parsing, filtering, Scene Brief dedup, and session rehydration', () => {
  const sampleAssets: ReferenceAssetRecord[] = [
    {
      id: 'asset-1',
      contentHash: 'aaaa1111',
      label: 'Mark Portrait',
      tags: ['character', 'lead'],
      mimeType: 'image/webp',
      fileName: 'mark_face.webp',
      width: 800,
      height: 1000,
      sizeBytes: 120_000,
      blob: makeTestBlob([1, 2, 3]),
      createdAt: 1000,
      updatedAt: 3000,
    },
    {
      id: 'asset-2',
      contentHash: 'bbbb2222',
      label: 'Neon Diner Exterior',
      tags: ['location', 'night'],
      mimeType: 'image/jpeg',
      fileName: 'diner.jpg',
      width: 1600,
      height: 900,
      sizeBytes: 210_000,
      blob: makeTestBlob([4, 5, 6], 'image/jpeg'),
      createdAt: 2000,
      updatedAt: 2000,
    },
  ];

  it('parses, merges, removes, and collects tag facets cleanly', () => {
    expect(parseAssetTagInput('#Character,  Lead , character, #')).toEqual(['character', 'lead']);
    expect(mergeAssetTags(['character'], 'Lead, #Character, hero')).toEqual([
      'character',
      'lead',
      'hero',
    ]);
    expect(removeAssetTag(['character', 'lead'], 'LEAD')).toEqual(['character']);

    const facets = collectAssetTagFacets(sampleAssets);
    expect(facets.map((f) => f.tag)).toEqual(['character', 'lead', 'location', 'night']);
  });

  it('filters assets by label, filename, #tag query, active tag chip, and pinnedOnly', () => {
    expect(filterReferenceAssets(sampleAssets, 'mark', null).map((a) => a.id)).toEqual(['asset-1']);
    expect(filterReferenceAssets(sampleAssets, '#night', null).map((a) => a.id)).toEqual(['asset-2']);
    expect(filterReferenceAssets(sampleAssets, 'diner.jpg', null).map((a) => a.id)).toEqual([
      'asset-2',
    ]);
    expect(filterReferenceAssets(sampleAssets, '', 'lead').map((a) => a.id)).toEqual(['asset-1']);
    expect(filterReferenceAssets(sampleAssets, 'mark', 'location')).toEqual([]);

    const withPin: ReferenceAssetRecord[] = [
      {...sampleAssets[0], pinned: true},
      sampleAssets[1],
    ];
    expect(
      filterReferenceAssets(withPin, '', null, {pinnedOnly: true}).map((a) => a.id)
    ).toEqual(['asset-1']);
  });

  it('sorts assets with attached first, then pinned, then recent date added or natural label A–Z', () => {
    const items: ReferenceAssetRecord[] = [
      {
        ...sampleAssets[0],
        id: 'old-pinned',
        contentHash: 'h1',
        label: 'Hero 10',
        pinned: true,
        createdAt: 100,
        updatedAt: 500,
      },
      {
        ...sampleAssets[0],
        id: 'newest-unpinned',
        contentHash: 'h2',
        label: 'Hero 2',
        createdAt: 400,
        updatedAt: 400,
      },
      {
        ...sampleAssets[1],
        id: 'older-attached',
        contentHash: 'h3',
        label: 'Zebra Alley',
        createdAt: 200,
        updatedAt: 200,
      },
      {
        ...sampleAssets[1],
        id: 'mid-attached-pinned',
        contentHash: 'h4',
        label: 'Alpha Cafe',
        pinned: true,
        createdAt: 300,
        updatedAt: 300,
      },
    ];

    // Asset Library (no attachedHashes): Pinned first -> Recent (createdAt desc)
    expect(sortReferenceAssetsByMode(items, {sortBy: 'recent'}).map((a) => a.id)).toEqual([
      'mid-attached-pinned',
      'old-pinned',
      'newest-unpinned',
      'older-attached',
    ]);

    // Asset Library (no attachedHashes): Pinned first -> Natural Label A–Z
    expect(sortReferenceAssetsByMode(items, {sortBy: 'label'}).map((a) => a.id)).toEqual([
      'mid-attached-pinned',
      'old-pinned',
      'newest-unpinned',
      'older-attached',
    ]);

    // Natural numeric label comparison among unpinned items (Hero 2 before Hero 10)
    const numericItems: ReferenceAssetRecord[] = [
      {...sampleAssets[0], id: 'h10', contentHash: 'n10', label: 'Hero 10', createdAt: 300},
      {...sampleAssets[0], id: 'h2', contentHash: 'n2', label: 'Hero 2', createdAt: 200},
      {...sampleAssets[0], id: 'h1', contentHash: 'n1', label: 'Hero 1', createdAt: 100},
    ];
    expect(sortReferenceAssetsByMode(numericItems, {sortBy: 'label'}).map((a) => a.id)).toEqual([
      'h1',
      'h2',
      'h10',
    ]);
    expect(sortReferenceAssetsByMode(numericItems, {sortBy: 'recent'}).map((a) => a.id)).toEqual([
      'h10',
      'h2',
      'h1',
    ]);

    // Scene Brief picker (with attachedHashes): Attached first (pinned attached before unpinned attached),
    // then unattached pinned, then remaining by active sort
    const attached = new Set(['h3', 'h4']);
    expect(
      sortReferenceAssetsByMode(items, {sortBy: 'recent', attachedHashes: attached}).map(
        (a) => a.id
      )
    ).toEqual(['mid-attached-pinned', 'older-attached', 'old-pinned', 'newest-unpinned']);
  });

  it('detects duplicate images already attached in the Scene Brief by contentHash', () => {
    const refs: ReferenceEntry[] = [
      {
        id: 'ref-1',
        handle: '@image1',
        kind: 'image',
        label: 'Mark',
        contentHash: 'aaaa1111',
      },
      {
        id: 'ref-2',
        handle: '@image2',
        kind: 'image',
        label: 'Diner',
        attachment: {
          source: 'inline',
          mimeType: 'image/jpeg',
          contentHash: 'bbbb2222',
          fingerprint: 'att_00000001',
        },
      },
    ];

    expect(findDuplicateBriefEntryByHash(refs, 'AAAA1111')?.handle).toBe('@image1');
    expect(findDuplicateBriefEntryByHash(refs, 'bbbb2222')?.handle).toBe('@image2');
    expect(findDuplicateBriefEntryByHash(refs, 'cccc3333')).toBeNull();
  });

  it('saves an opt-in Brief image card to Asset Library, dedupes repeat saves, and rehydrates on session reload', async () => {
    const store = createScriptLibraryStore({indexedDB: null, fallbackStorageKey: null});
    const rawBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 42, 77]);
    const base64 = uint8ArrayToBase64(rawBytes);
    const expectedHash = await computeSha256Hex(rawBytes);

    const briefEntry: ReferenceEntry = {
      id: 'ref-portrait',
      handle: '@image1',
      kind: 'image',
      label: 'My Face Portrait',
      contentHash: expectedHash,
      attachment: {
        source: 'inline',
        mimeType: 'image/webp',
        fileName: 'me.webp',
        sizeBytes: rawBytes.byteLength,
        width: 640,
        height: 800,
        inlineBase64: base64,
        previewUrl: `data:image/webp;base64,${base64}`,
        contentHash: expectedHash,
        fingerprint: 'att_12345678',
      },
    };

    const saved = await saveBriefEntryToAssetLibrary(briefEntry, {
      tags: ['character'],
      store,
    });
    expect(saved.status).toBe('created');
    expect(saved.asset.contentHash).toBe(expectedHash);

    // Repeat opt-in save deduplicates cleanly
    const secondSave = await saveBriefEntryToAssetLibrary(briefEntry, {store});
    expect(secondSave.status).toBe('duplicate');
    expect(secondSave.asset.id).toBe(saved.asset.id);

    // Converting saved asset back into a Brief draft preserves hash, assetId, and inline base64
    const draft = await referenceAssetToBriefDraft(saved.asset);
    expect(draft.assetId).toBe(saved.asset.id);
    expect(draft.contentHash).toBe(expectedHash);
    expect(draft.attachment.inlineBase64).toBe(base64);

    // Strip brief media for session storage -> preserves lightweight assetId & contentHash
    const liveBrief: DraftBriefState = {
      ...EMPTY_DRAFT_BRIEF,
      references: [
        {
          ...briefEntry,
          assetId: saved.asset.id,
        },
      ],
    };
    const {brief: strippedBrief} = stripBriefMediaForStorage(liveBrief);
    expect(strippedBrief.references[0].attachment).toBeUndefined();
    expect(strippedBrief.references[0].assetId).toBe(saved.asset.id);
    expect(strippedBrief.references[0].contentHash).toBe(expectedHash);

    // Rehydrating the stripped brief restores the full inline image payload from IndexedDB
    const {brief: rehydratedBrief, rehydratedCount} =
      await rehydrateBriefReferencesFromAssetLibrary(strippedBrief, store);
    expect(rehydratedCount).toBe(1);
    expect(rehydratedBrief.references[0].attachment?.inlineBase64).toBe(base64);
    expect(rehydratedBrief.references[0].attachment?.contentHash).toBe(expectedHash);
    expect(rehydratedBrief.references[0].handle).toBe('@image1');
  });
});
