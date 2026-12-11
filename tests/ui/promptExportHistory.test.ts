import {describe, expect, it} from 'vitest';
import {buildDefaultAiSystemContext} from '../../src/services/geminiPromptExport.ts';
import {openIndexedDb} from '../../src/ui/library/idbTransactions.ts';
import {
  PROMPT_EXPORT_HISTORY_BACKUP_FORMAT,
  PROMPT_EXPORT_HISTORY_BACKUP_VERSION,
  PROMPT_EXPORT_HISTORY_RUN_EXPORT_FORMAT,
  buildPromptExportHistoryBackupExport,
  buildPromptExportRunJsonExport,
  buildPromptExportRunMarkdownExport,
  buildPromptExportRunTxtExport,
  computePromptExportHistoryStorageStats,
  filterPromptExportHistory,
  resolvePromptExportHistoryPresetMatch,
  sanitizePromptExportHistoryRecord,
  selectPromptExportHistoryToPrune,
  selectPromptExportRunsForBackup,
  type PromptExportHistoryRecord,
} from '../../src/ui/promptExportHistory.ts';
import {
  DEFAULT_AI_REWRITE_CONFIG,
  DEFAULT_PROMPT_EXPORT_PREFS,
  createSavedAiExportPreset,
  upsertSavedAiExportPresetFromHistory,
} from '../../src/ui/promptExportPrefs.ts';
import {
  PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX,
  PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX,
  PROMPT_EXPORT_HISTORY_STORE_NAME,
  SCRIPT_LIBRARY_DB_VERSION,
  createScriptLibraryStore,
} from '../../src/ui/scriptLibraryDb.ts';

function makeRun(
  overrides: Partial<PromptExportHistoryRecord> = {}
): PromptExportHistoryRecord {
  return sanitizePromptExportHistoryRecord({
    id: overrides.id ?? 'pxh-1',
    schemaVersion: 1,
    createdAt: overrides.createdAt ?? 1_700_000_000_000,
    scriptSessionKey: overrides.scriptSessionKey ?? 'custom:script-a',
    scriptTitleSnapshot: overrides.scriptTitleSnapshot ?? 'Rainy Alley',
    pinned: overrides.pinned,
    presetId: overrides.presetId,
    presetName: overrides.presetName ?? 'Refine',
    presetWasModified: overrides.presetWasModified,
    model: overrides.model,
    reasoningLevel: overrides.reasoningLevel,
    config: overrides.config ?? {...DEFAULT_AI_REWRITE_CONFIG},
    inputText: overrides.inputText ?? 'Input draft text.',
    outputText: overrides.outputText ?? 'Polished cinematic prompt text.',
    thoughtSummary: overrides.thoughtSummary ?? 'Checked lighting and lens continuity.',
    durationMs: overrides.durationMs ?? 1250,
    costText: overrides.costText ?? '$0.0012',
    estimatedCostUsd: overrides.estimatedCostUsd ?? 0.0012,
    usage: overrides.usage,
  });
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('promptExportHistory domain, filtering & pruning', () => {
  it('filters runs by tab and search query cleanly', () => {
    const runs = [
      makeRun({
        id: 'pxh-1',
        createdAt: 100,
        scriptSessionKey: 'custom:a',
        scriptTitleSnapshot: 'Neon Rain',
        presetName: 'Film Grain',
        outputText: 'Anamorphic neon glare across wet asphalt.',
      }),
      makeRun({
        id: 'pxh-2',
        createdAt: 200,
        scriptSessionKey: 'custom:b',
        scriptTitleSnapshot: 'Quiet Cafe',
        pinned: true,
        presetName: 'Tight Shotlist',
        model: 'gemini-4-neon',
        config: {...DEFAULT_AI_REWRITE_CONFIG},
        outputText: 'Warm tungsten bounce across porcelain mug.',
      }),
    ];

    expect(
      filterPromptExportHistory(runs, {
        tab: 'all',
        currentScriptSessionKey: 'custom:a',
      }).map((r) => r.id)
    ).toEqual(['pxh-2', 'pxh-1']);

    expect(
      filterPromptExportHistory(runs, {
        tab: 'current_script',
        currentScriptSessionKey: 'custom:a',
      }).map((r) => r.id)
    ).toEqual(['pxh-1']);

    expect(
      filterPromptExportHistory(runs, {
        tab: 'pinned',
        currentScriptSessionKey: 'custom:a',
      }).map((r) => r.id)
    ).toEqual(['pxh-2']);

    expect(
      filterPromptExportHistory(runs, {
        tab: 'all',
        currentScriptSessionKey: 'custom:a',
        searchQuery: 'neon glare',
      }).map((r) => r.id)
    ).toEqual(['pxh-1']);

    expect(
      filterPromptExportHistory(runs, {
        tab: 'all',
        currentScriptSessionKey: 'custom:a',
        searchQuery: 'neon',
      }).map((r) => r.id)
    ).toEqual(['pxh-2', 'pxh-1']);
  });

  it('prunes only oldest unpinned runs and never prunes pinned runs', () => {
    const runs = [
      makeRun({id: 'p1', createdAt: 10, pinned: true}),
      makeRun({id: 'u1', createdAt: 20}),
      makeRun({id: 'u2', createdAt: 30}),
      makeRun({id: 'p2', createdAt: 40, pinned: true}),
      makeRun({id: 'u3', createdAt: 50}),
    ];

    expect(selectPromptExportHistoryToPrune(runs, 2)).toEqual(['u1']);
    expect(selectPromptExportHistoryToPrune(runs, 1)).toEqual(['u2', 'u1']);
    expect(selectPromptExportHistoryToPrune(runs, 0)).toEqual(['u3', 'u2', 'u1']);
  });

  it('computes accurate storage counts and byte stats', () => {
    const stats = computePromptExportHistoryStorageStats([
      makeRun({id: '1', pinned: true, thoughtSummary: 'Thought A', inputText: 'In A'}),
      makeRun({id: '2', pinned: false, thoughtSummary: '', inputText: 'In B'}),
    ]);
    expect(stats.runCount).toBe(2);
    expect(stats.pinnedCount).toBe(1);
    expect(stats.unpinnedCount).toBe(1);
    expect(stats.totalBytes).toBeGreaterThan(0);
    expect(stats.thoughtBytes).toBe(9);
    expect(stats.inputBytes).toBe(8);
  });
});

describe('promptExportHistory preset add/replace & downloads/backup', () => {
  it('adds a missing preset or replaces a matching preset without altering active workbench fields', () => {
    const prefsWithModifiedDraft = {
      ...DEFAULT_PROMPT_EXPORT_PREFS,
      aiRewriteInstructions: 'Keep my current unsaved draft intact!',
      aiModel: 'gemini-4-carbon' as const,
    };

    const historicalConfig = {
      sourceMode: 'full_script' as const,
      templateId: 'creative_brief' as const,
      rewriteInstructions: 'Group cuts cleanly.',
      systemContext: buildDefaultAiSystemContext('full_script'),
    };
    const runWithoutSavedPreset = makeRun({
      presetName: 'Tight Cuts',
      model: 'gemini-4-neon',
      reasoningLevel: 'medium',
      config: historicalConfig,
    });

    const initialMatch = resolvePromptExportHistoryPresetMatch(
      prefsWithModifiedDraft,
      runWithoutSavedPreset
    );
    expect(initialMatch.recommendedReplaceTarget).toBeNull();
    expect(initialMatch.suggestedName).toBe('Tight Cuts');

    const added = upsertSavedAiExportPresetFromHistory(
      prefsWithModifiedDraft,
      {
        name: initialMatch.suggestedName,
        config: runWithoutSavedPreset.config,
      },
      () => 12345
    );
    expect(added?.action).toBe('added');
    expect(added?.prefs.savedAiPresets).toHaveLength(1);
    expect(added?.prefs.savedAiPresets[0]?.name).toBe('Tight Cuts');
    expect(added?.prefs.aiRewriteInstructions).toBe('Keep my current unsaved draft intact!');
    expect(added?.prefs.aiModel).toBe('gemini-4-carbon');
    expect(added?.prefs.activeAiPresetId).toBeNull();

    // Now simulate an existing preset whose config changed since the run was captured
    const prefsWithUpdatedPreset = createSavedAiExportPreset(
      {...DEFAULT_PROMPT_EXPORT_PREFS, aiReasoningLevel: 'high'},
      'Tight Cuts',
      {...historicalConfig, rewriteInstructions: 'Newer edited instructions.'},
      () => 20000
    );
    const existingPresetId = prefsWithUpdatedPreset.savedAiPresets[0]!.id;
    const runReferencingOldConfig = makeRun({
      presetId: existingPresetId,
      presetName: 'Tight Cuts',
      model: 'gemini-4-neon',
      reasoningLevel: 'medium',
      config: historicalConfig,
    });

    const replaceMatch = resolvePromptExportHistoryPresetMatch(
      prefsWithUpdatedPreset,
      runReferencingOldConfig
    );
    expect(replaceMatch.recommendedReplaceTarget?.id).toBe(existingPresetId);
    expect(replaceMatch.exactConfigMatch).toBeNull();

    const replaced = upsertSavedAiExportPresetFromHistory(
      prefsWithUpdatedPreset,
      {
        name: 'Tight Cuts',
        config: runReferencingOldConfig.config,
        replacePresetId: existingPresetId,
      },
      () => 30000
    );
    expect(replaced?.action).toBe('replaced');
    expect(replaced?.prefs.savedAiPresets).toHaveLength(1);
    expect(replaced?.prefs.savedAiPresets[0]?.config.rewriteInstructions).toBe(
      'Group cuts cleanly.'
    );
    expect(replaced?.prefs.aiReasoningLevel).toBe('high');
  });

  it('builds single-run txt/md/json exports and scoped backup bundles', () => {
    const run1 = makeRun({
      id: 'pxh-1',
      createdAt: 1_700_000_000_000,
      scriptSessionKey: 'custom:a',
      pinned: true,
      outputText: 'First prompt output.',
      thoughtSummary: 'Thought summary one.',
      inputText: 'Input snapshot one.',
    });
    const run2 = makeRun({
      id: 'pxh-2',
      createdAt: 1_700_000_050_000,
      scriptSessionKey: 'custom:b',
      pinned: false,
      outputText: 'Second prompt output.',
    });

    const txt = buildPromptExportRunTxtExport(run1);
    expect(txt.filename.endsWith('.txt')).toBe(true);
    expect(txt.content).toBe('First prompt output.');

    const md = buildPromptExportRunMarkdownExport(run1);
    expect(md.filename.endsWith('.md')).toBe(true);
    expect(md.content).toContain('# AI Rewrite Evaluation — Rainy Alley');
    expect(md.content).toContain('Thought summary one.');
    expect(md.content).toContain('Input snapshot one.');

    const json = buildPromptExportRunJsonExport(run1);
    const parsedSingle = JSON.parse(json.content) as {format: string; run: {id: string}};
    expect(parsedSingle.format).toBe(PROMPT_EXPORT_HISTORY_RUN_EXPORT_FORMAT);
    expect(parsedSingle.run.id).toBe('pxh-1');

    expect(
      selectPromptExportRunsForBackup([run1, run2], 'current_script', 'custom:a').map(
        (r) => r.id
      )
    ).toEqual(['pxh-1']);
    expect(
      selectPromptExportRunsForBackup([run1, run2], 'pinned', 'custom:b').map((r) => r.id)
    ).toEqual(['pxh-1']);
    expect(
      selectPromptExportRunsForBackup(
        [run1, run2],
        'selected',
        'custom:b',
        new Set(['pxh-2'])
      ).map((r) => r.id)
    ).toEqual(['pxh-2']);

    const compactBackup = buildPromptExportHistoryBackupExport([run1, run2], {
      includeThoughtSummary: false,
      includeInputText: false,
      now: () => 1_700_000_100_000,
    });
    expect(compactBackup.payload.format).toBe(PROMPT_EXPORT_HISTORY_BACKUP_FORMAT);
    expect(compactBackup.payload.backupVersion).toBe(PROMPT_EXPORT_HISTORY_BACKUP_VERSION);
    expect(compactBackup.payload.runCount).toBe(2);
    expect(compactBackup.payload.includesThoughtSummary).toBe(false);
    expect(compactBackup.payload.includesInputText).toBe(false);
    expect(compactBackup.payload.runs[1]?.thoughtSummary).toBe('');
    expect(compactBackup.payload.runs[1]?.inputText).toBe('');

    const legacyRun = makeRun({
      id: 'pxh-legacy-3x',
      model: 'gemini-3.8-flash',
    });
    expect(legacyRun.model).toBe('gemini-3.8-flash');
  });
});

describe('scriptLibraryDb promptExportHistory store (DB v5 + fallback clear unpinned)', () => {
  it('declares DB version 5 with promptExportHistory store and index constants', () => {
    expect(SCRIPT_LIBRARY_DB_VERSION).toBe(5);
    expect(PROMPT_EXPORT_HISTORY_STORE_NAME).toBe('promptExportHistory');
    expect(PROMPT_EXPORT_HISTORY_CREATED_AT_INDEX).toBe('createdAt');
    expect(PROMPT_EXPORT_HISTORY_SCRIPT_KEY_INDEX).toBe('scriptSessionKey');
  });

  it('saves, pins, deletes, auto-prunes unpinned runs, and clears unpinned runs only', async () => {
    const store = createScriptLibraryStore({indexedDB: null, fallbackStorageKey: null});

    await store.savePromptExportHistoryRun(
      makeRun({id: 'run-pinned', createdAt: 100, pinned: true, outputText: 'Keep me!'})
    );
    await store.savePromptExportHistoryRun(
      makeRun({id: 'run-old', createdAt: 200, outputText: 'Older unpinned'})
    );
    await store.savePromptExportHistoryRun(
      makeRun({id: 'run-mid', createdAt: 300, outputText: 'Middle unpinned'}),
      {maxAuto: 2}
    );
    await store.savePromptExportHistoryRun(
      makeRun({id: 'run-new', createdAt: 400, outputText: 'Newest unpinned'}),
      {maxAuto: 2}
    );

    const afterPrune = await store.listPromptExportHistory();
    expect(afterPrune.map((r) => r.id)).toEqual(['run-new', 'run-mid', 'run-pinned']);

    const toggled = await store.updatePromptExportHistoryMeta('run-mid', {pinned: true});
    expect(toggled?.pinned).toBe(true);

    const clearedCount = await store.clearUnpinnedPromptExportHistory();
    expect(clearedCount).toBe(1);

    const remaining = await store.listPromptExportHistory();
    expect(remaining.map((r) => r.id)).toEqual(['run-mid', 'run-pinned']);

    await store.deletePromptExportHistoryRun('run-mid');
    expect((await store.listPromptExportHistory()).map((r) => r.id)).toEqual(['run-pinned']);
  });

  it('persists prompt export history safely in localStorage fallback when IndexedDB is unavailable', async () => {
    const prevWindow = globalThis.window;
    const storage = createMemoryStorage();
    (globalThis as {window?: {localStorage: Storage}}).window = {localStorage: storage};
    try {
      const store = createScriptLibraryStore({
        indexedDB: null,
        fallbackStorageKey: 'test-library-fallback',
      });
      await store.savePromptExportHistoryRun(
        makeRun({id: 'fb-1', createdAt: 1000, pinned: true, outputText: 'Persisted pinned'})
      );
      await store.savePromptExportHistoryRun(
        makeRun({id: 'fb-2', createdAt: 2000, outputText: 'Persisted unpinned'})
      );

      const reloaded = createScriptLibraryStore({
        indexedDB: null,
        fallbackStorageKey: 'test-library-fallback',
      });
      expect((await reloaded.listPromptExportHistory()).map((r) => r.id)).toEqual([
        'fb-2',
        'fb-1',
      ]);

      await reloaded.clearUnpinnedPromptExportHistory();
      expect((await reloaded.listPromptExportHistory()).map((r) => r.id)).toEqual(['fb-1']);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as {window?: unknown}).window;
      } else {
        (globalThis as {window?: unknown}).window = prevWindow;
      }
    }
  });

  it('falls back cleanly instead of dropping runs when an older IDB handle lacks promptExportHistory', async () => {
    const prevWindow = globalThis.window;
    const storage = createMemoryStorage();
    (globalThis as {window?: {localStorage: Storage}}).window = {localStorage: storage};
    try {
      const staleV4Db = {
        objectStoreNames: {contains: (name: string) => name !== PROMPT_EXPORT_HISTORY_STORE_NAME},
        onversionchange: null,
        onclose: null,
        close: () => undefined,
      } as unknown as IDBDatabase;
      const staleFactory = {
        open: () => {
          const req = {
            result: staleV4Db,
            onupgradeneeded: null as (() => void) | null,
            onsuccess: null as (() => void) | null,
            onerror: null as (() => void) | null,
            onblocked: null as (() => void) | null,
          };
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
      } as unknown as IDBFactory;

      const store = createScriptLibraryStore({
        indexedDB: staleFactory,
        fallbackStorageKey: 'stale-v4-regression',
      });

      await store.savePromptExportHistoryRun(
        makeRun({id: 'recovered-run', createdAt: 5000, outputText: 'Recovered run output'})
      );

      const list = await store.listPromptExportHistory();
      expect(list.map((r) => r.id)).toEqual(['recovered-run']);
      expect(list[0]?.outputText).toBe('Recovered run output');
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as {window?: unknown}).window;
      } else {
        (globalThis as {window?: unknown}).window = prevWindow;
      }
    }
  });

  it('survives a transient onblocked event during DB v4-to-v5 upgrade before onsuccess completes', async () => {
    const fakeDb = {
      objectStoreNames: {contains: () => true},
      close: () => undefined,
    } as unknown as IDBDatabase;

    const factory = {
      open: () => {
        const req = {
          result: fakeDb,
          onupgradeneeded: null as (() => void) | null,
          onsuccess: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onblocked: null as (() => void) | null,
        };
        queueMicrotask(() => {
          req.onblocked?.();
          setTimeout(() => {
            req.onsuccess?.();
          }, 15);
        });
        return req;
      },
    } as unknown as IDBFactory;

    const db = await openIndexedDb(factory, 'auteur-script-library-v1');
    expect(db).toBe(fakeDb);
  });
});
