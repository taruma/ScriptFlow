import {describe, expect, it} from 'vitest';
import {
  buildEvalHistoryBackupExport,
  buildEvalRunJsonExport,
  parseEvalHistoryImport,
  type EvalHistoryRecord,
} from '../../src/ui/evalHistory.ts';
import {
  createScriptLibraryStore,
  EVAL_HISTORY_CREATED_AT_INDEX,
  EVAL_HISTORY_SCRIPT_KEY_INDEX,
  EVAL_HISTORY_STORE_NAME,
  SCRIPT_LIBRARY_DB_VERSION,
} from '../../src/ui/scriptLibraryDb.ts';
import {openIndexedDb} from '../../src/ui/library/idbTransactions.ts';

function makeEvalRun(overrides: Partial<EvalHistoryRecord> = {}): EvalHistoryRecord {
  return {
    id: overrides.id ?? 'evh-1',
    schemaVersion: 1,
    createdAt: overrides.createdAt ?? 1_000,
    scriptSessionKey: overrides.scriptSessionKey ?? 'custom:script-1',
    scriptTitleSnapshot: overrides.scriptTitleSnapshot ?? 'Bridge Confrontation',
    scriptHash: overrides.scriptHash ?? 'abc12345',
    takeLabel: overrides.takeLabel ?? 'Take 1',
    ...(overrides.pinned !== undefined ? {pinned: overrides.pinned} : {}),
    presetId: 'cinema_v1',
    resolution: 'medium',
    muteAudio: false,
    mutedQuestionKeys: [],
    customQuestions: [],
    videoMeta: {
      fileName: 'bridge.mp4',
      sizeBytes: 2_048_000,
      mimeType: 'video/mp4',
    },
    report: {
      presetId: 'cinema_v1',
      muteAudio: false,
      plainEnglishSpec: '[SCENE SPECIFICATION]',
      scorecards: [
        {
          key: 'score_overall_adherence',
          label: 'Overall Adherence',
          instructions: 'Evaluate adherence.',
          criteria: ['0', '1', '2', '3'],
          score: 2.5,
          maxScore: 3,
          confidence: 0.9,
        },
      ],
      primaryFailureMode: {
        key: 'primary_failure_mode',
        label: 'Primary Failure Mode',
        instructions: 'Identify failure.',
        choice: 'no_major_failure',
        choiceDescription: 'Clean.',
        confidence: 0.9,
        criteria: {no_major_failure: 'Clean.'},
      },
      stagingItems: [],
      consistencyItems: [],
      momentRows: [],
      customResults: [],
      categoryAverages: {CAM: 0.9},
      counts: {
        totalActiveNoul: 4,
        passed: 3,
        partial: 1,
        failed: 0,
        muted: 0,
        passRate: 0.75,
      },
      allItemsByKey: {},
    },
    estimatedCostUsd: 0.0018,
    costText: '~$0.0018',
    durationMs: 1450,
    ...overrides,
  };
}

describe('evalHistory codec & IndexedDB v6 store', () => {
  it('declares DB version 6 with evalHistory store and index constants', () => {
    expect(SCRIPT_LIBRARY_DB_VERSION).toBe(6);
    expect(EVAL_HISTORY_STORE_NAME).toBe('evalHistory');
    expect(EVAL_HISTORY_CREATED_AT_INDEX).toBe('createdAt');
    expect(EVAL_HISTORY_SCRIPT_KEY_INDEX).toBe('scriptSessionKey');
  });

  it('saves, pins, renames, auto-prunes unpinned runs, and clears unpinned runs only', async () => {
    const store = createScriptLibraryStore({indexedDB: null, fallbackStorageKey: null});

    await store.saveEvalHistoryRun(makeEvalRun({id: 'pin-1', createdAt: 100, pinned: true}));
    await store.saveEvalHistoryRun(makeEvalRun({id: 'auto-old', createdAt: 200}));
    await store.saveEvalHistoryRun(makeEvalRun({id: 'auto-mid', createdAt: 300}));
    await store.saveEvalHistoryRun(
      makeEvalRun({id: 'auto-new', createdAt: 400}),
      {maxAuto: 2}
    );

    let runs = await store.listEvalHistory();
    expect(runs.map((r) => r.id)).toEqual(['pin-1', 'auto-new', 'auto-mid']);

    await store.updateEvalHistoryMeta('auto-new', {pinned: true, takeLabel: 'Hero Take'});
    const updated = (await store.listEvalHistory()).find((r) => r.id === 'auto-new');
    expect(updated?.pinned).toBe(true);
    expect(updated?.takeLabel).toBe('Hero Take');

    const clearedCount = await store.clearUnpinnedEvalHistory();
    expect(clearedCount).toBe(1);

    runs = await store.listEvalHistory();
    expect(runs.map((r) => r.id)).toEqual(['auto-new', 'pin-1']);
  });

  it('round-trips single run JSON and backup JSON export/import cleanly', () => {
    const run1 = makeEvalRun({id: 'r1', createdAt: 1000, takeLabel: 'Take A'});
    const run2 = makeEvalRun({id: 'r2', createdAt: 2000, pinned: true, takeLabel: 'Take B'});

    const single = buildEvalRunJsonExport(run1);
    const parsedSingle = parseEvalHistoryImport(single.content);
    expect(parsedSingle.ok).toBe(true);
    if (parsedSingle.ok) {
      expect(parsedSingle.runs).toHaveLength(1);
      expect(parsedSingle.runs[0]?.takeLabel).toBe('Take A');
    }

    const backup = buildEvalHistoryBackupExport([run1, run2]);
    const parsedBackup = parseEvalHistoryImport(backup.content);
    expect(parsedBackup.ok).toBe(true);
    if (parsedBackup.ok) {
      expect(parsedBackup.runs.map((r) => r.id)).toEqual(['r2', 'r1']);
    }
  });

  it('idempotently creates evalHistory store during DB v5-to-v6 onupgradeneeded', async () => {
    const createdStores: string[] = [];
    const createdIndexes: string[] = [];

    const existingStores = new Set<string>([
      'scripts',
      'snapshots',
      'aiSessions',
      'referenceAssets',
      'promptExportHistory',
    ]);

    const fakeIndexNames = {contains: (name: string) => name !== EVAL_HISTORY_CREATED_AT_INDEX && name !== EVAL_HISTORY_SCRIPT_KEY_INDEX && false};
    const fakeStore = {
      indexNames: {
        contains: (name: string) => createdIndexes.includes(name),
      },
      createIndex: (name: string) => {
        createdIndexes.push(name);
      },
    };
    void fakeIndexNames;

    const fakeDb = {
      objectStoreNames: {
        contains: (name: string) => existingStores.has(name) || createdStores.includes(name),
      },
      createObjectStore: (name: string) => {
        createdStores.push(name);
        return fakeStore;
      },
      close: () => undefined,
    } as unknown as IDBDatabase;

    const fakeTx = {
      objectStore: () => fakeStore,
    };

    const factory = {
      open: () => {
        const req = {
          result: fakeDb,
          transaction: fakeTx,
          onupgradeneeded: null as (() => void) | null,
          onsuccess: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onblocked: null as (() => void) | null,
        };
        queueMicrotask(() => {
          req.onupgradeneeded?.();
          req.onsuccess?.();
        });
        return req;
      },
    } as unknown as IDBFactory;

    const db = await openIndexedDb(factory, 'auteur-script-library-v1');
    expect(db).toBe(fakeDb);
    expect(createdStores).toEqual([EVAL_HISTORY_STORE_NAME]);
    expect(createdIndexes).toContain(EVAL_HISTORY_CREATED_AT_INDEX);
    expect(createdIndexes).toContain(EVAL_HISTORY_SCRIPT_KEY_INDEX);
  });
});
