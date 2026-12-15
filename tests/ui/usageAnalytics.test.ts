import {describe, expect, it} from 'vitest';
import type {QuickScanTrace} from '../../src/services/geminiDecisions.ts';
import type {AgentTurnTrace} from '../../src/services/geminiInteractions.ts';
import {EMPTY_DRAFT_BRIEF} from '../../src/ui/aiAssistant.ts';
import {aggregateSessionCost} from '../../src/ui/aiPricing.ts';
import {
  AI_SESSION_SCHEMA_VERSION,
  computeAiSessionsStorageStats,
  computeAiUsageReport,
  computeStudioUsageReport,
  formatCompactDurationMs,
  formatCompactTokens,
  formatExactTokens,
  getPricingModelLabels,
  resolveSessionScriptStatus,
  stripTracesFromSession,
  type AiSessionRecord,
} from '../../src/ui/aiSessions.ts';
import type {ReferenceAssetRecord, ScriptRecord} from '../../src/ui/scriptLibraryDb.ts';
import type {ScriptSnapshot} from '../../src/ui/scriptSnapshots.ts';

function makeTrace(overrides: Partial<AgentTurnTrace> = {}): AgentTurnTrace {
  return {
    model: 'gemini-4-hydrogen',
    reasoningLevel: 'medium',
    mode: 'refine',
    focus: 'write',
    activeSkillIds: [],
    loadedSkillIds: ['draft_craft'],
    startedAt: '2026-12-03T10:00:00.000Z',
    durationMs: 1200,
    initialPreviousInteractionId: null,
    finalInteractionId: 'int-1',
    toolRounds: 1,
    hitToolRoundLimit: false,
    usage: {
      total_input_tokens: 4000,
      total_cached_tokens: 3000,
      total_tool_use_tokens: 200,
      total_output_tokens: 500,
      total_thought_tokens: 300,
    },
    rounds: [],
    ...overrides,
  };
}

function makeQuickScanTrace(overrides: Partial<QuickScanTrace> = {}): QuickScanTrace {
  return {
    kind: 'quick_scan',
    model: 'gemini-decision-2',
    apiVersion: 'v1beta',
    sensitivity: 'balanced',
    snapshotHash: 'hash-1',
    sceneTopology: 'continuous_oner',
    startedAt: '2026-12-04T09:00:00.000Z',
    durationMs: 450,
    totalQuestions: 12,
    batchCount: 1,
    skippedYoutubeHandles: [],
    input: 'script',
    questions: {},
    answers: {},
    usage: {
      total_input_tokens: 1000,
      total_output_tokens: 0,
    },
    ...overrides,
  };
}

function makeSession(overrides: Partial<AiSessionRecord> = {}): AiSessionRecord {
  const messages = overrides.messages ?? [
    {
      id: 'u1',
      role: 'user' as const,
      mode: 'refine' as const,
      focus: 'write' as const,
      text: 'Tighten S1 camera.',
    },
    {
      id: 'a1',
      role: 'assistant' as const,
      mode: 'refine' as const,
      focus: 'write' as const,
      text: 'Updated S1.',
      toolCalls: [
        {callId: 'c1', name: 'get_script_source', arguments: {}, status: 'ok' as const},
        {callId: 'c2', name: 'propose_script_patch', arguments: {}, status: 'error' as const},
      ],
      loadedSkills: [{id: 'execution_craft', name: 'Execution Craft', source: 'tool' as const}],
      trace: makeTrace(),
    },
  ];
  return {
    id: 'aisess-1',
    schemaVersion: AI_SESSION_SCHEMA_VERSION,
    title: 'Tighten S1 camera',
    createdAt: Date.parse('2026-12-03T10:00:00.000Z'),
    updatedAt: Date.parse('2026-12-03T10:05:00.000Z'),
    scriptSessionKey: 'custom:script-1',
    scriptId: 'script-1',
    scriptKind: 'custom',
    scriptTitleSnapshot: 'Alley Chase',
    focus: 'write',
    selectedTargetKey: 'whole',
    model: 'gemini-4-hydrogen',
    messageCount: messages.length,
    turnCount: 1,
    estimatedCostUsd: aggregateSessionCost(messages).totalCostUsd,
    messages,
    brief: {...EMPTY_DRAFT_BRIEF},
    continuity: {},
    ...overrides,
  };
}

const SCRIPTS: ScriptRecord[] = [
  {
    id: 'script-1',
    title: 'Alley Chase',
    folder: 'Pilot',
    tags: ['noir', 'night'],
    pinned: true,
    rawText: [
      '[INTENT]',
      'Fast rain chase.',
      '',
      '[EXECUTION]',
      '[CAM 01] WS alley -> [ACT] Runner sprints -> {Watch out!}',
      '[CAM 01] HOLD -> [ACT] Trips over crate -> <splash>',
    ].join('\n'),
    createdAt: Date.parse('2026-12-01T08:00:00.000Z'),
    updatedAt: Date.parse('2026-12-04T08:00:00.000Z'),
  },
  {
    id: 'script-2',
    title: 'Rooftop Variant',
    forkedFromId: 'script-1',
    archived: true,
    rawText: [
      '[INTENT]',
      'Quiet rooftop.',
      '',
      '[EXECUTION]',
      '[CAM] WS skyline -> [ACT] Wind blows',
    ].join('\n'),
    createdAt: Date.parse('2026-11-15T08:00:00.000Z'),
    updatedAt: Date.parse('2026-12-02T08:00:00.000Z'),
  },
];

describe('usageAnalytics', () => {
  const nowMs = Date.parse('2026-12-04T18:00:00.000Z');

  it('formats compact tokens, exact tokens, and durations cleanly', () => {
    expect(formatCompactTokens(0)).toBe('0');
    expect(formatCompactTokens(840)).toBe('840');
    expect(formatCompactTokens(12_450)).toBe('12.4K');
    expect(formatCompactTokens(1_820_000)).toBe('1.82M');
    expect(formatExactTokens(12_450)).toBe('12,450');
    expect(formatCompactDurationMs(null)).toBe('—');
    expect(formatCompactDurationMs(420)).toBe('420ms');
    expect(formatCompactDurationMs(1850)).toBe('1.9s');
    expect(formatCompactDurationMs(74_000)).toBe('1m 14s');
  });

  it('aggregates AI usage across traces, Quick Scans, and stripped usageSnapshots with range/scope/model filters', () => {
    const sess1 = makeSession({id: 's1'});
    const sess2 = stripTracesFromSession(
      makeSession({
        id: 's2',
        scriptSessionKey: 'custom:script-2',
        scriptId: 'script-2',
        scriptTitleSnapshot: 'Rooftop Variant',
        messages: [
          {
            id: 'u2',
            role: 'user',
            mode: 'refine',
            focus: 'audit',
            text: 'Audit rooftop',
          },
          {
            id: 'a2',
            role: 'assistant',
            mode: 'refine',
            focus: 'audit',
            text: 'Audit complete',
            loadedSkills: [
              {id: 'execution_craft', name: 'Execution Craft', source: 'tool' as const},
            ],
            trace: makeTrace({
              model: 'gemini-4-neon',
              focus: 'audit',
              startedAt: '2026-12-04T08:00:00.000Z',
              durationMs: 2400,
              usage: {
                total_input_tokens: 2000,
                total_cached_tokens: 1000,
                total_output_tokens: 400,
                total_thought_tokens: 200,
              },
            }),
          },
          {
            id: 'a3',
            role: 'assistant',
            mode: 'refine',
            focus: 'audit',
            text: 'Quick scan done',
            quickScanTrace: makeQuickScanTrace(),
          },
        ],
      })
    );
    const oldSession = makeSession({
      id: 's-old',
      updatedAt: Date.parse('2026-09-01T10:00:00.000Z'),
      messages: [
        {
          id: 'u-old',
          role: 'user',
          mode: 'draft',
          focus: 'plan',
          text: 'Old plan',
        },
        {
          id: 'a-old',
          role: 'assistant',
          mode: 'draft',
          focus: 'plan',
          text: 'Plan reply',
          trace: makeTrace({
            focus: 'plan',
            startedAt: '2026-09-01T10:00:00.000Z',
            usage: {
              total_input_tokens: 1000,
              total_cached_tokens: 0,
              total_output_tokens: 100,
              total_thought_tokens: 0,
            },
          }),
        },
      ],
    });
    const legacyStripped = makeSession({
      id: 's-legacy',
      estimatedCostUsd: 0.015,
      messages: [
        {id: 'u-leg', role: 'user', mode: 'draft', focus: 'write', text: 'Legacy'},
        {id: 'a-leg', role: 'assistant', mode: 'draft', focus: 'write', text: 'Legacy reply'},
      ],
    });

    const resolved = [sess1, sess2, oldSession, legacyStripped].map((sess) =>
      resolveSessionScriptStatus(sess, 'custom:script-1', SCRIPTS, [])
    );

    const report7d = computeAiUsageReport({
      resolvedSessions: resolved,
      range: '7d',
      scope: 'all',
      nowMs,
    });

    // Excludes oldSession (Sep 1) from 7d, preserves stripped sess2 via usageSnapshot
    expect(report7d.turnCount).toBe(2);
    expect(report7d.quickScanCount).toBe(1);
    expect(report7d.totalEvents).toBe(3);
    expect(report7d.inputTokens).toBe(4000 + 2000 + 1000);
    expect(report7d.cachedTokens).toBe(3000 + 1000);
    expect(report7d.outputTokens).toBe(500 + 400);
    expect(report7d.thoughtTokens).toBe(300 + 200);
    expect(report7d.toolUseTokens).toBe(200);
    expect(report7d.totalTokens).toBe(5000 + 2600 + 1000);
    // Quick scan (1000 tokens) is excluded from cacheEligibleInputTokens
    expect(report7d.cacheEligibleInputTokens).toBe(6000);
    expect(report7d.cacheHitRate).toBeCloseTo(4000 / 6000, 6);
    expect(report7d.cacheSavingsUsd).toBeGreaterThan(0);
    expect(report7d.strippedLegacySessionsCount).toBe(1);
    expect(report7d.legacyEstimatedCostUsd).toBeCloseTo(0.015, 6);
    expect(report7d.totalCostUsd).toBeGreaterThan(report7d.measuredCostUsd);
    expect(report7d.timeline).toHaveLength(7);
    expect(report7d.models.map((m) => m.model)).toEqual([
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-decision-2',
    ]);
    expect(getPricingModelLabels('gemini-decision-2')).toEqual({
      label: 'Quick Scan (Decision 2)',
      shortLabel: 'Decision 2',
    });
    expect(getPricingModelLabels('gemini-decision-1')).toEqual({
      label: 'Quick Scan (Decision 1)',
      shortLabel: 'Decision 1',
    });
    expect(report7d.topTools.find((t) => t.name === 'propose_script_patch')?.errorCount).toBe(1);
    expect(report7d.topSkills[0]).toMatchObject({id: 'execution_craft', count: 2});

    // Model drill-down filters totals while keeping all 3 models selectable
    const neonFiltered = computeAiUsageReport({
      resolvedSessions: resolved,
      range: '7d',
      scope: 'all',
      modelFilter: 'gemini-4-neon',
      nowMs,
    });
    expect(neonFiltered.turnCount).toBe(1);
    expect(neonFiltered.quickScanCount).toBe(0);
    expect(neonFiltered.totalTokens).toBe(2600);
    expect(neonFiltered.models).toHaveLength(3);
    expect(neonFiltered.strippedLegacySessionsCount).toBe(0);

    // Current-script scope excludes script-2 (includes sess1 + oldSession on script-1)
    const currentOnly = computeAiUsageReport({
      resolvedSessions: resolved,
      range: 'all',
      scope: 'current_script',
      nowMs,
    });
    expect(currentOnly.turnCount).toBe(2);
    expect(currentOnly.topScripts).toHaveLength(1);
    expect(currentOnly.topScripts[0].scriptSessionKey).toBe('custom:script-1');

    // 'this_month' includes calendar month-to-date (Dec 1-4) and excludes Nov 30
    const prevMonthSession = makeSession({
      id: 's-nov',
      updatedAt: Date.parse('2026-11-30T23:00:00.000Z'),
      messages: [
        {id: 'u-nov', role: 'user', mode: 'draft', focus: 'write', text: 'Nov turn'},
        {
          id: 'a-nov',
          role: 'assistant',
          mode: 'draft',
          focus: 'write',
          text: 'Nov reply',
          trace: makeTrace({
            startedAt: '2026-11-30T10:00:00.000Z',
            usage: {total_input_tokens: 999, total_output_tokens: 1},
          }),
        },
      ],
    });
    const resolvedWithNov = [
      ...resolved,
      resolveSessionScriptStatus(prevMonthSession, 'custom:script-1', SCRIPTS, []),
    ];
    const thisMonth = computeAiUsageReport({
      resolvedSessions: resolvedWithNov,
      range: 'this_month',
      scope: 'all',
      nowMs,
    });
    expect(thisMonth.timeline).toHaveLength(new Date(nowMs).getDate());
    expect(thisMonth.turnCount).toBe(2);
    expect(thisMonth.quickScanCount).toBe(1);
    expect(thisMonth.totalTokens).toBe(5000 + 2600 + 1000);
  });

  it('computes Studio Usage metrics across scripts, topologies, snapshots, assets, and storage', () => {
    const snapshots: ScriptSnapshot[] = [
      {
        id: 'snap-1',
        scriptId: 'script-1',
        trigger: 'manual',
        label: 'Lock Act 1',
        rawText: SCRIPTS[0].rawText,
        createdAt: Date.parse('2026-12-03T12:00:00.000Z'),
        pinned: true,
      },
      {
        id: 'snap-2',
        scriptId: 'script-1',
        trigger: 'ai_patch',
        label: 'AI Patch: Tighten S1',
        rawText: SCRIPTS[0].rawText,
        createdAt: Date.parse('2026-12-04T09:00:00.000Z'),
      },
    ];
    const assets: ReferenceAssetRecord[] = [
      {
        id: 'asset-1',
        contentHash: 'abc123',
        label: 'Rainy Alley',
        tags: ['ref'],
        mimeType: 'image/jpeg',
        width: 800,
        height: 450,
        sizeBytes: 24_000,
        blob: new Blob(['hello'], {type: 'image/jpeg'}),
        createdAt: Date.parse('2026-12-02T10:00:00.000Z'),
        updatedAt: Date.parse('2026-12-02T10:00:00.000Z'),
      },
    ];
    const aiStorageStats = computeAiSessionsStorageStats([makeSession()]);

    const studio = computeStudioUsageReport({
      customScripts: SCRIPTS,
      snapshots,
      assets,
      aiStorageStats,
      range: '30d',
      nowMs,
    });

    expect(studio.totalScripts).toBe(2);
    expect(studio.activeScripts).toBe(1);
    expect(studio.archivedScripts).toBe(1);
    expect(studio.pinnedScripts).toBe(1);
    expect(studio.branchedScripts).toBe(1);
    expect(studio.folderCount).toBe(1);
    expect(studio.uniqueTagCount).toBe(2);
    expect(studio.totalMacroBlocks).toBe(4);
    expect(studio.totalMacroStates).toBe(3);
    expect(studio.totalSubStates).toBe(8);
    expect(studio.totalSnapshots).toBe(2);
    expect(studio.manualSnapshots).toBe(1);
    expect(studio.autoSnapshots).toBe(1);
    expect(studio.pinnedSnapshots).toBe(1);
    expect(studio.aiSnapshots).toBe(1);
    expect(studio.assetCount).toBe(1);
    expect(studio.storage.assetsBytes).toBe(24_000);
    expect(studio.storage.totalBytes).toBeGreaterThan(24_000);
    expect(studio.activityTimeline).toHaveLength(30);
    expect(studio.topologyBreakdown.length).toBe(2);
    expect(studio.scriptRows[0].snapshotCount).toBe(2);
  });
});
