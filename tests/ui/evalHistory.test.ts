import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {EvalHistoryModal} from '../../src/components/eval/EvalHistoryModal.tsx';
import {EvalLeftPane} from '../../src/components/eval/EvalLeftPane.tsx';
import {EvalResultsGuideModal} from '../../src/components/eval/EvalResultsGuideModal.tsx';
import {EvalResultsPanel} from '../../src/components/eval/EvalResultsPanel.tsx';
import {EvalRightPane} from '../../src/components/eval/EvalRightPane.tsx';
import {EvalScopePopover} from '../../src/components/eval/EvalScopePopover.tsx';
import {EvalTraceModal} from '../../src/components/eval/EvalTraceModal.tsx';
import {
  buildEvalReport,
  buildEvalTelemetry,
  compileEvalForPreset,
  computeEvalBaselineDelta,
  extractMetadata,
  parseAuteurScript,
  type EvalAnswer,
} from '../../src/core/index.ts';
import {cloneBriefForEval} from '../../src/ui/evalBriefBridge.ts';
import {
  DEFAULT_SCRIPT_EVAL_PREFS,
  loadScriptEvalPrefs,
  saveScriptEvalPrefs,
} from '../../src/ui/evalPrefs.ts';
import {
  excludeAllScopedValues,
  intersectScopedValues,
  soloScopedValue,
  toggleScopedValue,
} from '../../src/ui/evalScope.ts';
import {
  clampEvalSidebarWidth,
  clampEvalVideoHeight,
  MAX_EVAL_SIDEBAR_WIDTH,
  MIN_EVAL_SIDEBAR_WIDTH,
  MIN_EVAL_VIDEO_HEIGHT,
} from '../../src/ui/evalLayout.ts';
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

  it('renders EvalHistoryModal with clear status/scorecard pills and EvalLeftPane with persistent AI Settings key button', () => {
    const run1 = makeEvalRun({id: 'evh-1', takeLabel: 'Take 1', pinned: true});
    const run2 = makeEvalRun({
      id: 'evh-2',
      takeLabel: 'Take 2',
      createdAt: 2_000,
      scriptSessionKey: 'custom:other',
    });

    const historyHtml = renderToStaticMarkup(
      createElement(EvalHistoryModal, {
        isOpen: true,
        runs: [run1, run2],
        currentScriptSessionKey: 'custom:script-1',
        activeRunId: 'evh-1',
        baselineRunId: 'evh-1',
        onSelectRun: () => {},
        onSetBaselineRun: () => {},
        onTogglePinRun: async () => {},
        onRenameRun: async () => {},
        onDeleteRun: async () => {},
        onClearUnpinned: async () => 0,
        onExportRunJson: () => {},
        onExportBackup: () => {},
        onImportBackup: async () => ({ok: true as const, importedCount: 0}),
        onRequestConfirm: () => {},
        onToast: () => {},
        onClose: () => {},
      })
    );

    expect(historyHtml).toContain('This Script (1)');
    expect(historyHtml).toContain('All Scripts (2)');
    expect(historyHtml).toContain('Pinned (1)');
    expect(historyHtml).toContain('75% pass (3/4)');
    expect(historyHtml).toContain('2.50 / 3 adherence');
    expect(historyHtml).toContain('Loaded');
    expect(historyHtml).toContain('Baseline ✓');
    expect(historyHtml).toContain('justify-between');
    expect(historyHtml).not.toContain('auteur-top-view-tab');

    const raw = `[EXECUTION]\n[CAM 01] wide ridge -> [ACT] @char1 walks`;
    const doc = parseAuteurScript(raw);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const leftPaneHtml = renderToStaticMarkup(
      createElement(EvalLeftPane, {
        compiled,
        prefs: {
          resolution: 'medium',
          muteAudio: false,
          mutedQuestionKeys: [],
          customQuestions: [],
          baselineRunId: null,
          updatedAt: 0,
        },
        hasApiKey: true,
        activeKeyLabel: 'Eval Free Key',
        onOpenAiSettings: () => {},
        onSwitchToLive: () => {},
        videoRef: {current: null},
        videoFile: null,
        videoObjectUrl: null,
        activeVideoCache: null,
        onSelectVideoFile: () => {},
        onClearVideoFile: () => {},
        onLoadedVideoDuration: () => {},
        onSetResolution: () => {},
        onSetMuteAudio: () => {},
        takeLabel: '',
        onChangeTakeLabel: () => {},
        status: 'idle',
        stage: null,
        errorMessage: null,
        onRunEval: () => {},
        onCancelEval: () => {},
        historyRuns: [run1],
        activeRun: run1,
        baselineRun: null,
        deltaSummary: null,
        onChangeBaselineRunId: () => {},
        onOpenHistory: () => {},
        onOpenTrace: () => {},
        onExportRunJson: () => {},
      })
    );

    expect(leftPaneHtml).toContain('AI Settings');
    expect(leftPaneHtml).toContain('Eval Free Key');
    expect(leftPaneHtml).toContain('Video Evaluation');
    expect(leftPaneHtml).toContain('Video Res');
    expect(leftPaneHtml).toContain('Mute Audio');
    expect(leftPaneHtml).toContain('aria-orientation="horizontal"');

    expect(clampEvalSidebarWidth(100, 1280)).toBe(MIN_EVAL_SIDEBAR_WIDTH);
    expect(clampEvalSidebarWidth(900, 1280)).toBe(MAX_EVAL_SIDEBAR_WIDTH);
    expect(clampEvalSidebarWidth(500, 700)).toBe(340);
    expect(clampEvalVideoHeight(40, 800)).toBe(MIN_EVAL_VIDEO_HEIGHT);
    expect(clampEvalVideoHeight(420, 600)).toBe(352);

    const offScriptRun = makeEvalRun({
      id: 'evh-offscript',
      report: {
        ...run1.report,
        sceneMatch: {
          key: 'scene_matches_script',
          label: 'Scene & Premise Match',
          instructions: 'Does the video match?',
          trueDescription: 'Yes',
          falseDescription: 'No',
          noul: 0.01,
          confidence: 0.99,
          band: 'fail',
        },
      },
    });
    const offScriptLeftHtml = renderToStaticMarkup(
      createElement(EvalLeftPane, {
        compiled,
        prefs: {
          resolution: 'medium',
          muteAudio: false,
          mutedQuestionKeys: [],
          customQuestions: [],
          baselineRunId: null,
          updatedAt: 0,
        },
        hasApiKey: true,
        activeKeyLabel: 'Eval Free Key',
        onOpenAiSettings: () => {},
        onSwitchToLive: () => {},
        videoRef: {current: null},
        videoFile: null,
        videoObjectUrl: null,
        activeVideoCache: null,
        onSelectVideoFile: () => {},
        onClearVideoFile: () => {},
        onLoadedVideoDuration: () => {},
        onSetResolution: () => {},
        onSetMuteAudio: () => {},
        takeLabel: '',
        onChangeTakeLabel: () => {},
        status: 'idle',
        stage: null,
        errorMessage: null,
        onRunEval: () => {},
        onCancelEval: () => {},
        historyRuns: [offScriptRun],
        activeRun: offScriptRun,
        baselineRun: null,
        deltaSummary: null,
        onChangeBaselineRunId: () => {},
        onOpenHistory: () => {},
        onOpenTrace: () => {},
        onExportRunJson: () => {},
      })
    );
    const offScriptRightHtml = renderToStaticMarkup(
      createElement(EvalRightPane, {
        compiled,
        currentScriptHash: offScriptRun.scriptHash,
        customQuestions: [],
        rightTab: 'results',
        onChangeRightTab: () => {},
        activeRun: offScriptRun,
        deltaSummary: null,
        beatStartSecByMoment: new Map(),
        hasVideoMounted: false,
        onToggleMuteQuestion: () => {},
        onToggleMuteCategory: () => {},
        onOpenAddCustomQuestion: () => {},
        onEditCustomQuestion: () => {},
        onDeleteCustomQuestion: () => {},
        onSeekVideo: () => {},
        onJumpToTarget: () => {},
      })
    );
    expect(offScriptLeftHtml).toContain('Off-Script / Wrong Clip');
    expect(offScriptRightHtml).toContain('Off-Script / Wrong Clip');
    expect(offScriptLeftHtml).toContain('1%');

    // Verify full Results data-viz playground renders dynamic tags + telemetry + delta in SSR
    const richDoc = parseAuteurScript(
      [
        '[AESTHETIC]',
        'Location: Pier -> LOC01',
        '',
        '[EXECUTION]',
        '[CAM 01] WS pier -> [ACT] Maya stands -> Maya says {Hello.} -> <waves slap> -> [VFX] Mist curls -> [TRANS] Dissolve',
        '[CAM 02] CU Maya -> [ACT] Maya turns -> [ENV] Harbor fog thickens',
      ].join('\n')
    );
    const richCompiled = compileEvalForPreset('cinema_v1', richDoc, extractMetadata(richDoc));
    const ansBase: Record<string, EvalAnswer> = {};
    const ansCur: Record<string, EvalAnswer> = {};
    for (const [key, q] of Object.entries(richCompiled.activeQuestions)) {
      if (q.type === 'score') {
        ansBase[key] = {type: 'score', score: 2.4, confidence: 0.9};
        ansCur[key] = {type: 'score', score: 2.0, confidence: 0.88};
      } else if (q.type === 'choice') {
        ansBase[key] = {type: 'choice', choice: 'no_major_failure', confidence: 0.9};
        ansCur[key] = {type: 'choice', choice: 'no_major_failure', confidence: 0.8};
      } else {
        ansBase[key] = {type: 'noul', noul: 0.85, confidence: 0.9};
        ansCur[key] = {
          type: 'noul',
          noul: key.includes('other') ? 0.3 : 0.88,
          confidence: 0.85,
        };
      }
    }
    const baseRep = buildEvalReport(richCompiled, ansBase);
    const curRep = buildEvalReport(richCompiled, ansCur);
    const delta = computeEvalBaselineDelta(curRep, baseRep, 'Take 1');
    const richRun = makeEvalRun({id: 'evh-rich', report: curRep});

    const checklistHtml = renderToStaticMarkup(
      createElement(EvalRightPane, {
        compiled: richCompiled,
        currentScriptHash: richRun.scriptHash,
        customQuestions: [],
        rightTab: 'checklist',
        onChangeRightTab: () => {},
        activeRun: richRun,
        deltaSummary: delta,
        beatStartSecByMoment: new Map([[1, 0], [2, 3]]),
        hasVideoMounted: false,
        onToggleMuteQuestion: () => {},
        onToggleMuteCategory: () => {},
        onToggleMuteTrack: () => {},
        onOpenResultsGuide: () => {},
        onOpenAddCustomQuestion: () => {},
        onEditCustomQuestion: () => {},
        onDeleteCustomQuestion: () => {},
        onSeekVideo: () => {},
        onJumpToTarget: () => {},
      })
    );
    const resultsHtml = renderToStaticMarkup(
      createElement(EvalRightPane, {
        compiled: richCompiled,
        currentScriptHash: richRun.scriptHash,
        customQuestions: [],
        rightTab: 'results',
        onChangeRightTab: () => {},
        activeRun: richRun,
        deltaSummary: delta,
        beatStartSecByMoment: new Map([[1, 0], [2, 3]]),
        hasVideoMounted: false,
        onToggleMuteQuestion: () => {},
        onToggleMuteCategory: () => {},
        onToggleMuteTrack: () => {},
        onOpenResultsGuide: () => {},
        onOpenAddCustomQuestion: () => {},
        onEditCustomQuestion: () => {},
        onDeleteCustomQuestion: () => {},
        onSeekVideo: () => {},
        onJumpToTarget: () => {},
      })
    );
    expect(checklistHtml).toContain('[VFX]');
    expect(checklistHtml).toContain('[TRANS]');
    expect(checklistHtml).toContain('DIALOGUE');
    expect(checklistHtml).toContain('FOLEY');
    expect(resultsHtml).toContain('Primary Failure Mode');
    expect(resultsHtml).toContain('Adherence Scorecards (0–3)');
    expect(resultsHtml).toContain('Probability Distribution');
    expect(resultsHtml).toContain('Temporal Drift');
    expect(resultsHtml).toContain('Execution Signal Matrix');
    expect(resultsHtml).toContain('Staging Foundations');
    expect(resultsHtml).toContain('Diagnostic Inspector');
    expect(resultsHtml).toContain('Collapse diagnostic inspector');
    expect(resultsHtml).not.toMatch(/class="[^"]*@container[^"]*@[780px]/);
    expect(resultsHtml).toContain('[VFX]');
    expect(resultsHtml).toContain('[ENV]');
    expect(resultsHtml).toContain('DIALOGUE');
    expect(resultsHtml).toContain('FOLEY');
    expect(resultsHtml).toContain('Regressed');
    expect(resultsHtml).toContain('Ignore Audio');
    expect(resultsHtml).toContain('Tracks &amp; Moments');
    expect(resultsHtml).toContain('Exclude FOLEY track from results');
    expect(resultsHtml).toContain('Exclude S1 moment from results');
    expect(resultsHtml).toContain('Reset View');
    expect(resultsHtml).toContain('How to Read');

    const visualOnlyPanelHtml = renderToStaticMarkup(
      createElement(EvalResultsPanel, {
        report: curRep,
        deltaSummary: delta,
        filterMode: 'all',
        ignoreAudio: true,
        beatStartSecByMoment: new Map([[1, 0], [2, 3]]),
        hasVideoMounted: false,
        onToggleMuteQuestion: () => {},
        onSeekVideo: () => {},
        onJumpToTarget: () => {},
      })
    );
    expect(visualOnlyPanelHtml).not.toContain('>DIALOGUE<');
    expect(visualOnlyPanelHtml).not.toContain('>FOLEY<');
    expect(visualOnlyPanelHtml).toContain('>CAM<');

    const customScopedPanelHtml = renderToStaticMarkup(
      createElement(EvalResultsPanel, {
        report: curRep,
        deltaSummary: delta,
        filterMode: 'all',
        excludedTrackIds: ['FOLEY'],
        excludedMomentNumbers: [2],
        beatStartSecByMoment: new Map([[1, 0], [2, 3]]),
        hasVideoMounted: false,
        onToggleMuteQuestion: () => {},
        onSeekVideo: () => {},
        onJumpToTarget: () => {},
      })
    );
    expect(customScopedPanelHtml).not.toContain('>FOLEY<');
    expect(customScopedPanelHtml).toContain('>DIALOGUE<');
    expect(customScopedPanelHtml).toContain('>S1<');
    expect(customScopedPanelHtml).not.toContain('>S2<');

    const modifiedLayoutResultsHtml = renderToStaticMarkup(
      createElement(EvalRightPane, {
        compiled: richCompiled,
        currentScriptHash: richRun.scriptHash,
        customQuestions: [],
        rightTab: 'results',
        onChangeRightTab: () => {},
        activeRun: richRun,
        deltaSummary: delta,
        beatStartSecByMoment: new Map([[1, 0], [2, 3]]),
        hasVideoMounted: false,
        isLayoutModified: true,
        onResetLayout: () => {},
        onToggleMuteQuestion: () => {},
        onToggleMuteCategory: () => {},
        onToggleMuteTrack: () => {},
        onOpenResultsGuide: () => {},
        onOpenAddCustomQuestion: () => {},
        onEditCustomQuestion: () => {},
        onDeleteCustomQuestion: () => {},
        onSeekVideo: () => {},
        onJumpToTarget: () => {},
      })
    );
    expect(modifiedLayoutResultsHtml).toContain('border-violet-500/45');
    expect(leftPaneHtml).not.toContain('Adherence Scorecards (0–3)');
    expect(leftPaneHtml).toContain('Take 1');
    expect(leftPaneHtml).toContain('75%');
    expect(leftPaneHtml).toContain('Recent Runs');
    expect(leftPaneHtml).toContain('bridge.mp4');

    const guideHtml = renderToStaticMarkup(
      createElement(EvalResultsGuideModal, {isOpen: true, onClose: () => {}})
    );
    expect(guideHtml).toContain('How to Read Evaluation Results');
    expect(guideHtml).toContain('Probability Score (p)');
    expect(guideHtml).toContain('0.70 – 1.00');
    expect(guideHtml).toContain('Temporal Drift');
    expect(guideHtml).toContain('Diagnostic Inspector');

    const crossScriptLeftHtml = renderToStaticMarkup(
      createElement(EvalLeftPane, {
        compiled,
        prefs: {
          resolution: 'medium',
          muteAudio: false,
          mutedQuestionKeys: [],
          customQuestions: [],
          baselineRunId: null,
          updatedAt: 0,
        },
        hasApiKey: true,
        activeKeyLabel: 'Eval Free Key',
        onOpenAiSettings: () => {},
        onSwitchToLive: () => {},
        videoRef: {current: null},
        videoFile: null,
        videoObjectUrl: null,
        activeVideoCache: null,
        onSelectVideoFile: () => {},
        onClearVideoFile: () => {},
        onLoadedVideoDuration: () => {},
        onSetResolution: () => {},
        onSetMuteAudio: () => {},
        takeLabel: '',
        onChangeTakeLabel: () => {},
        status: 'idle',
        stage: null,
        errorMessage: null,
        onRunEval: () => {},
        onCancelEval: () => {},
        historyRuns: [],
        allHistoryRuns: [run2],
        activeRun: null,
        baselineRun: null,
        deltaSummary: null,
        onSelectRun: () => {},
        onChangeBaselineRunId: () => {},
        onOpenHistory: () => {},
        onOpenTrace: () => {},
        onExportRunJson: () => {},
      })
    );
    expect(crossScriptLeftHtml).toContain('Recent Runs (Other Scripts)');
    expect(crossScriptLeftHtml).toContain('Take 2');
    expect(crossScriptLeftHtml).toContain('bridge.mp4');
  });

  it('supports clearing all tracks/moments to pick specific items and Alt+click soloing', () => {
    const tracks = ['CAM', 'ACT', 'DIALOGUE', 'FOLEY'];
    const cleared = excludeAllScopedValues(tracks);
    expect(cleared).toEqual(tracks);

    const onlyFoley = toggleScopedValue(cleared, 'FOLEY');
    expect(onlyFoley).toEqual(['CAM', 'ACT', 'DIALOGUE']);

    const soloCam = soloScopedValue([], tracks, 'CAM');
    expect(soloCam).toEqual(['ACT', 'DIALOGUE', 'FOLEY']);
    expect(soloScopedValue(soloCam, tracks, 'CAM')).toEqual([]);

    expect(intersectScopedValues(['FOLEY', 'TAG:VFX'], ['CAM', 'FOLEY'])).toEqual(['FOLEY']);

    const doc = parseAuteurScript(
      [
        '[AESTHETIC]',
        'Location: Pier -> LOC01',
        '',
        '[EXECUTION]',
        '[CAM 01] WS pier -> [ACT] Maya stands -> Maya says {Hello.} -> <waves slap>',
        '[CAM 02] CU Maya -> [ACT] Maya turns -> (score: low strings)',
      ].join('\n')
    );
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);
    const answers: Record<string, EvalAnswer> = {};
    for (const key of Object.keys(compiled.activeQuestions)) {
      answers[key] = {type: 'noul', noul: 0.8, confidence: 0.9};
    }
    const report = buildEvalReport(compiled, answers);
    const telemetry = buildEvalTelemetry(report);

    const popoverHtml = renderToStaticMarkup(
      createElement(EvalScopePopover, {
        tracks: telemetry.tracks,
        momentRows: report.momentRows,
        ignoreAudio: false,
        excludedTrackIds: ['ACT', 'DIALOGUE', 'FOLEY'],
        excludedMomentNumbers: [2],
        hiddenScopeCount: 4,
        onToggleTrack: () => {},
        onSelectAllTracks: () => {},
        onExcludeAllTracks: () => {},
        onToggleMoment: () => {},
        onSelectAllMoments: () => {},
        onExcludeAllMoments: () => {},
        onRestoreAll: () => {},
      })
    );
    expect(popoverHtml).toContain('Tracks');
    expect(popoverHtml).toContain('Moments');
    expect(popoverHtml).toContain('All');
    expect(popoverHtml).toContain('None');
    expect(popoverHtml).toContain('Restore all');
    expect(popoverHtml).toContain('Alt+click to solo');
    expect(popoverHtml).toContain('aria-pressed="true"');
    expect(popoverHtml).toContain('aria-pressed="false"');
  });

  it('persists compact Eval Brief prefs, clones AI Brief safely, and renders Brief triggers & badges', () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as {window?: unknown}).window;
    (globalThis as {window?: unknown}).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    };

    try {
      const saved = saveScriptEvalPrefs('custom:brief-test', {
        ...DEFAULT_SCRIPT_EVAL_PREFS,
        brief: {
          enabled: false,
          specs: 'Mark = olive jacket; Robert = navy vest',
          subtext: 'Golden hour hill climb',
          references: [
            {
              id: 'ref-1',
              handle: '@image1',
              kind: 'image',
              label: 'Mark',
              assetId: 'asset-mark',
              contentHash: 'abc123',
              attachment: {
                source: 'inline',
                mimeType: 'image/jpeg',
                fileName: 'mark.jpg',
                inlineBase64: 'HEAVY_BASE64',
                localMediaUrl: 'blob:ai-sidebar-only',
                fingerprint: 'fp-mark',
              },
            },
          ],
        },
      });
      expect(saved.brief?.references[0]?.attachment).toBeUndefined();
      expect(saved.brief?.references[0]?.assetId).toBe('asset-mark');
      expect(saved.brief?.references[0]?.omittedAttachmentTag).toContain('attached image');

      const reloaded = loadScriptEvalPrefs('custom:brief-test');
      expect(reloaded.brief?.enabled).toBe(false);
      expect(reloaded.brief?.specs).toContain('olive jacket');
      expect(reloaded.brief?.references[0]?.contentHash).toBe('abc123');
    } finally {
      (globalThis as {window?: unknown}).window = prevWindow;
    }

    const cloned = cloneBriefForEval({
      enabled: false,
      specs: 'Keep glasses on Robert',
      subtext: '',
      references: [
        {
          id: 'ai-ref-1',
          handle: '@image1',
          kind: 'image',
          label: 'Robert',
          attachment: {
            source: 'inline',
            mimeType: 'image/png',
            inlineBase64: 'RAW',
            previewUrl: 'data:image/png;base64,RAW',
            localMediaUrl: 'blob:shared',
            fingerprint: 'fp-rob',
          },
        },
      ],
    });
    expect(cloned.enabled).toBe(true);
    expect(cloned.references[0]?.id).not.toBe('ai-ref-1');
    expect(cloned.references[0]?.id.startsWith('eval-ref-')).toBe(true);
    expect(cloned.references[0]?.attachment?.localMediaUrl).toBeUndefined();
    expect(cloned.references[0]?.attachment?.inlineBase64).toBe('RAW');

    const doc = parseAuteurScript(
      '[AESTHETIC]\nLocation: Pier\n\n[EXECUTION]\n[CAM 01] WS pier -> [ACT] Mark waits'
    );
    const compiled = compileEvalForPreset('cinema_v1', doc, extractMetadata(doc));
    const baseReport = buildEvalReport(compiled, {});
    const runWithBrief: EvalHistoryRecord = {
      id: 'evh-brief-1',
      schemaVersion: 1,
      createdAt: 1_700_000_000_000,
      scriptSessionKey: 'custom:brief-test',
      scriptTitleSnapshot: 'Pier',
      scriptHash: 'abc123',
      takeLabel: 'Take 1',
      presetId: 'cinema_v1',
      resolution: 'medium',
      muteAudio: false,
      mutedQuestionKeys: [],
      customQuestions: [],
      videoMeta: {
        fileName: 'pier.mp4',
        sizeBytes: 1_000_000,
        mimeType: 'video/mp4',
      },
      report: baseReport,
      trace: {
        startedAt: new Date(1_700_000_000_000).toISOString(),
        durationMs: 1200,
        model: 'gemini-decision-2',
        resolution: 'medium',
        totalQuestions: 1,
        batchCount: 1,
        usedCachedFileUri: false,
        videoFileUri: 'https://generativelanguage.googleapis.com/v1beta/files/v1',
        videoFileName: 'files/v1',
        videoMimeType: 'video/mp4',
        plainEnglishSpec: 'spec',
        hasBriefContext: true,
        briefMediaCount: 1,
        questions: compiled.activeQuestions,
        answers: {},
      },
      estimatedCostUsd: 0.001,
      costText: '$0.0010',
      durationMs: 1200,
    };

    const activeBriefHtml = renderToStaticMarkup(
      createElement(EvalLeftPane, {
        compiled,
        prefs: DEFAULT_SCRIPT_EVAL_PREFS,
        hasApiKey: true,
        activeKeyLabel: 'Key',
        onOpenAiSettings: () => {},
        onSwitchToLive: () => {},
        briefHasContent: true,
        briefIsActive: true,
        briefRefCount: 2,
        onOpenBrief: () => {},
        videoRef: {current: null},
        videoFile: null,
        videoObjectUrl: null,
        activeVideoCache: null,
        onSelectVideoFile: () => {},
        onClearVideoFile: () => {},
        onLoadedVideoDuration: () => {},
        onSetResolution: () => {},
        onSetMuteAudio: () => {},
        takeLabel: '',
        onChangeTakeLabel: () => {},
        status: 'idle',
        stage: null,
        errorMessage: null,
        onRunEval: () => {},
        onCancelEval: () => {},
        historyRuns: [runWithBrief],
        activeRun: runWithBrief,
        baselineRun: null,
        deltaSummary: null,
        onChangeBaselineRunId: () => {},
        onOpenHistory: () => {},
        onOpenTrace: () => {},
        onExportRunJson: () => {},
      })
    );
    expect(activeBriefHtml).toContain('Brief · 2');
    expect(activeBriefHtml).toContain('Brief · 1 ref');

    const pausedBriefHtml = renderToStaticMarkup(
      createElement(EvalLeftPane, {
        compiled,
        prefs: DEFAULT_SCRIPT_EVAL_PREFS,
        hasApiKey: true,
        activeKeyLabel: null,
        onOpenAiSettings: () => {},
        onSwitchToLive: () => {},
        briefHasContent: true,
        briefIsActive: false,
        briefRefCount: 1,
        onOpenBrief: () => {},
        videoRef: {current: null},
        videoFile: null,
        videoObjectUrl: null,
        activeVideoCache: null,
        onSelectVideoFile: () => {},
        onClearVideoFile: () => {},
        onLoadedVideoDuration: () => {},
        onSetResolution: () => {},
        onSetMuteAudio: () => {},
        takeLabel: '',
        onChangeTakeLabel: () => {},
        status: 'idle',
        stage: null,
        errorMessage: null,
        onRunEval: () => {},
        onCancelEval: () => {},
        historyRuns: [],
        activeRun: null,
        baselineRun: null,
        deltaSummary: null,
        onChangeBaselineRunId: () => {},
        onOpenHistory: () => {},
        onOpenTrace: () => {},
        onExportRunJson: () => {},
      })
    );
    expect(pausedBriefHtml).toContain('Brief (Off)');

    const traceHtml = renderToStaticMarkup(
      createElement(EvalTraceModal, {
        isOpen: true,
        compiled,
        activeRun: null,
        liveBriefContext: '### Cast\n- @image1 as Mark',
        liveBriefMediaCount: 1,
        onExportRunJson: () => {},
        onToast: () => {},
        onClose: () => {},
      })
    );
    expect(traceHtml).toContain('EVALUATION BRIEF');
    expect(traceHtml).toContain('@image1 as Mark');
  });
});
