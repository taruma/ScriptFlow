import {describe, expect, it} from 'vitest';
import type {BundledExample} from '../../src/data/examples/index.ts';
import type {AgentTurnTrace} from '../../src/services/geminiInteractions.ts';
import {
  EMPTY_DRAFT_BRIEF,
  type AiChatMessage,
} from '../../src/ui/aiAssistant.ts';
import {
  AI_HISTORY_LAST_BACKUP_STORAGE_KEY,
  AI_SESSIONS_BACKUP_FORMAT,
  AI_SESSIONS_BACKUP_VERSION,
  AI_SESSION_SCHEMA_VERSION,
  analyzeAiSessionsImport,
  buildAiSessionConversationJsonExport,
  buildAiSessionJsonExport,
  buildAiSessionsBackupExport,
  compactSessionForStorage,
  computeAiSessionsStorageStats,
  countSessionsUpdatedSinceBackup,
  estimateCleanupImpact,
  forkAiSessionForScript,
  formatBackupByteSize,
  hasSessionTraces,
  parseAiSessionsImport,
  prepareSelectedAiSessionsImport,
  readLastAiHistoryBackupMeta,
  resolveSessionScriptStatus,
  selectSessionsForBackup,
  selectSessionsForCleanup,
  stripTracesFromSession,
  writeLastAiHistoryBackupMeta,
  type AiSessionRecord,
} from '../../src/ui/aiSessions.ts';
import type {ScriptRecord} from '../../src/ui/scriptLibraryDb.ts';

function makeTrace(systemInstruction: string, interactionId = 'int-1'): AgentTurnTrace {
  return {
    model: 'gemini-4-hydrogen',
    reasoningLevel: 'low',
    mode: 'refine',
    focus: 'write',
    activeSkillIds: [],
    loadedSkillIds: ['draft_craft'],
    startedAt: '2026-11-26T00:00:00.000Z',
    durationMs: 420,
    initialPreviousInteractionId: null,
    finalInteractionId: interactionId,
    toolRounds: 1,
    hitToolRoundLimit: false,
    usage: {
      total_input_tokens: 1500,
      total_cached_tokens: 1000,
      total_output_tokens: 220,
      total_thought_tokens: 80,
    },
    rounds: [
      {
        roundIndex: 1,
        durationMs: 420,
        interactionId,
        status: 'completed',
        request: {
          model: 'gemini-4-hydrogen',
          previous_interaction_id: null,
          generation_config: {thinking_level: 'low', thinking_summaries: 'auto'},
          toolNames: ['get_script_overview'],
          systemInstruction,
          input: 'Tighten pacing',
        },
        toolCalls: [],
      },
    ],
  };
}

function makeSession(overrides: Partial<AiSessionRecord> = {}): AiSessionRecord {
  const messages: AiChatMessage[] = overrides.messages ?? [
    {
      id: 'u1',
      role: 'user',
      mode: 'draft',
      focus: 'write',
      text: 'Tighten the rooftop beat.',
    },
    {
      id: 'a1',
      role: 'assistant',
      mode: 'draft',
      focus: 'write',
      text: 'Trimmed the lead-in and added a beat.',
      thoughtSummary: 'Focused on opening lens cut.',
      toolCalls: [
        {
          callId: 'c1',
          name: 'get_script_overview',
          arguments: {},
          status: 'ok',
        },
      ],
      loadedSkills: [{id: 'draft_craft', name: 'Draft Craft', source: 'tool'}],
      trace: makeTrace('System prompt '.repeat(30)),
    },
  ];
  return {
    id: 'aisess-1',
    schemaVersion: AI_SESSION_SCHEMA_VERSION,
    title: 'Tighten the rooftop beat.',
    createdAt: 1000,
    updatedAt: 5000,
    scriptSessionKey: 'custom:script-1',
    scriptId: 'script-1',
    scriptKind: 'custom',
    scriptTitleSnapshot: 'Rooftop Scene',
    focus: 'write',
    selectedTargetKey: 'whole',
    model: 'gemini-4-hydrogen',
    messageCount: messages.length,
    turnCount: 1,
    estimatedCostUsd: 0.0042,
    messages,
    brief: {
      ...EMPTY_DRAFT_BRIEF,
      specs: 'Single take, 35mm',
    },
    continuity: {
      lastInteractionId: 'int-1',
      lastTurnSnapshotHash: 'hash-1',
    },
    ...overrides,
  };
}

const CUSTOM_SCRIPTS: ScriptRecord[] = [
  {
    id: 'script-1',
    title: 'Rooftop Scene',
    rawText: '[INTENT]\nRooftop',
    createdAt: 1000,
    updatedAt: 2000,
  },
];

const EXAMPLES: BundledExample[] = [
  {
    id: 'example-1',
    slug: 'example-1',
    title: 'Bundled Scene',
    topology: 'Single Continuous Take',
    summary: 'Sample',
    file: 'example-1.txt',
    content: '[INTENT]\nSample',
    createdAt: 1000,
    updatedAt: 2000,
  },
];

describe('aiSessionBackup codec & preflight engine', () => {
  it('preserves recorded estimatedCostUsd and compact usageSnapshot when traces are stripped', () => {
    const withTraces = compactSessionForStorage(makeSession());
    expect(withTraces.estimatedCostUsd).toBeGreaterThan(0);

    const stripped = stripTracesFromSession(withTraces);
    expect(hasSessionTraces(stripped)).toBe(false);
    expect(stripped.estimatedCostUsd).toBe(withTraces.estimatedCostUsd);
    expect(stripped.messages[1].trace).toBeUndefined();
    expect(stripped.messages[1].usageSnapshot).toMatchObject({
      model: 'gemini-4-hydrogen',
      focus: 'write',
      kind: 'turn',
      usage: {
        total_input_tokens: 1500,
        total_cached_tokens: 1000,
        total_output_tokens: 220,
        total_thought_tokens: 80,
      },
    });
    expect(stripped.messages[1].thoughtSummary).toBe('Focused on opening lens cut.');
    expect(stripped.messages[1].toolCalls).toHaveLength(1);
    expect(stripped.messages[1].loadedSkills).toHaveLength(1);
    expect(stripped.brief.specs).toBe('Single take, 35mm');

    const convAfterStrip = buildAiSessionConversationJsonExport(stripped);
    const parsedConv = JSON.parse(convAfterStrip.content) as {
      conversation: Array<{metrics?: {inputTokens: number; cachedTokens: number}}>;
    };
    expect(parsedConv.conversation[1].metrics?.inputTokens).toBe(1500);
    expect(parsedConv.conversation[1].metrics?.cachedTokens).toBe(1000);
  });

  it('selects sessions cleanly by scope (all, current_script, pinned, selected)', () => {
    const s1 = makeSession({id: 's1', scriptSessionKey: 'custom:script-1', scriptId: 'script-1', pinned: true, updatedAt: 300});
    const s2 = makeSession({id: 's2', scriptSessionKey: 'custom:missing', scriptId: 'missing', pinned: false, updatedAt: 500});
    const s3 = makeSession({id: 's3', scriptSessionKey: 'custom:script-1', scriptId: 'script-1', pinned: false, updatedAt: 400});

    const summaries = [s1, s2, s3].map((sess) =>
      resolveSessionScriptStatus(sess, 'custom:script-1', CUSTOM_SCRIPTS, EXAMPLES)
    );

    expect(selectSessionsForBackup(summaries, 'all').map((s) => s.id)).toEqual(['s2', 's3', 's1']);
    expect(selectSessionsForBackup(summaries, 'current_script').map((s) => s.id)).toEqual(['s3', 's1']);
    expect(selectSessionsForBackup(summaries, 'pinned').map((s) => s.id)).toEqual(['s1']);
    expect(selectSessionsForBackup(summaries, 'selected', new Set(['s2', 's1'])).map((s) => s.id)).toEqual([
      's2',
      's1',
    ]);
  });

  it('builds backup JSON with or without traces and produces a smaller trace-free payload', () => {
    const session = makeSession();
    const full = buildAiSessionsBackupExport([session], {
      includeTraces: true,
      now: new Date('2026-11-27T12:00:00.000Z'),
    });
    const lite = buildAiSessionsBackupExport([session], {
      includeTraces: false,
      now: new Date('2026-11-27T12:00:00.000Z'),
    });

    expect(full.payload.format).toBe(AI_SESSIONS_BACKUP_FORMAT);
    expect(full.payload.backupVersion).toBe(AI_SESSIONS_BACKUP_VERSION);
    expect(full.includesTraces).toBe(true);
    expect(lite.includesTraces).toBe(false);
    expect(lite.byteSize).toBeLessThan(full.byteSize);
    expect(formatBackupByteSize(lite.byteSize)).toMatch(/B|KB|MB/);
    expect(hasSessionTraces(full.payload.sessions[0])).toBe(true);
    expect(hasSessionTraces(lite.payload.sessions[0])).toBe(false);
  });

  it('parses both multi-session backups and single-session Full Payload exports with Trace Inspector parity', () => {
    const original = makeSession({id: 'aisess-roundtrip'});
    const backup = buildAiSessionsBackupExport([original], {includeTraces: true});
    const parsedBackup = parseAiSessionsImport(backup.content);
    expect(parsedBackup.ok).toBe(true);
    if (parsedBackup.ok) {
      expect(parsedBackup.sourceFormat).toBe('sessions-backup');
      expect(parsedBackup.includesTraces).toBe(true);
      expect(parsedBackup.sessions).toHaveLength(1);
      expect(parsedBackup.sessions[0].messages[1].trace?.rounds[0].request.systemInstruction).toContain(
        'System prompt'
      );
    }

    const singleExport = buildAiSessionJsonExport(original);
    const parsedSingle = parseAiSessionsImport(singleExport.content);
    expect(parsedSingle.ok).toBe(true);
    if (parsedSingle.ok) {
      expect(parsedSingle.sourceFormat).toBe('single-session-export');
      expect(parsedSingle.includesTraces).toBe(true);
      expect(parsedSingle.sessions[0].id).toBe('aisess-roundtrip');
      expect(parsedSingle.sessions[0].messages[1].trace?.rounds[0].request.systemInstruction).toContain(
        'System prompt'
      );
    }
  });

  it('rejects conversation-only exports, malformed JSON, and skips malformed entries with warnings', () => {
    const convExport = buildAiSessionConversationJsonExport(makeSession());
    const convResult = parseAiSessionsImport(convExport.content);
    expect(convResult.ok).toBe(false);

    const badJson = parseAiSessionsImport('{not valid');
    expect(badJson.ok).toBe(false);

    const partialBackup = JSON.stringify({
      format: AI_SESSIONS_BACKUP_FORMAT,
      backupVersion: AI_SESSIONS_BACKUP_VERSION,
      exportedAt: '2026-11-27T12:00:00.000Z',
      sessions: [makeSession({id: 'valid-1'}), {id: '', broken: true}],
    });
    const partialResult = parseAiSessionsImport(partialBackup);
    expect(partialResult.ok).toBe(true);
    if (partialResult.ok) {
      expect(partialResult.sessions).toHaveLength(1);
      expect(partialResult.warnings).toHaveLength(1);
    }
  });

  it('analyzes new, duplicate (including trace-free matches), and conflict sessions and forks conflicts non-destructively', () => {
    const existingSame = makeSession({id: 'same-1', title: 'Matching Session', updatedAt: 2000});
    const existingConflict = makeSession({
      id: 'conflict-1',
      title: 'Rooftop Edit',
      updatedAt: 3000,
    });

    const incomingTraceFreeSame = stripTracesFromSession(existingSame);
    const incomingModified = makeSession({
      id: 'conflict-1',
      title: 'Rooftop Edit',
      updatedAt: 9000,
      messages: [
        {id: 'u1', role: 'user', mode: 'draft', focus: 'write', text: 'Completely different prompt'},
        {id: 'a1', role: 'assistant', mode: 'draft', focus: 'write', text: 'Different reply'},
      ],
    });
    const incomingBrandNew = makeSession({
      id: 'brand-new',
      title: 'Orphaned Session',
      scriptSessionKey: 'custom:deleted-script',
      scriptId: 'deleted-script',
      scriptTitleSnapshot: 'Missing Script',
      updatedAt: 4000,
    });

    const backup = buildAiSessionsBackupExport(
      [incomingTraceFreeSame, incomingModified, incomingBrandNew],
      {includeTraces: false}
    );
    const parsed = parseAiSessionsImport(backup.content);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const analysis = analyzeAiSessionsImport(parsed, [existingSame, existingConflict], {
      currentScriptSessionKey: 'custom:script-1',
      customScripts: CUSTOM_SCRIPTS,
      examples: EXAMPLES,
    });

    expect(analysis.newCount).toBe(1);
    expect(analysis.conflictCount).toBe(1);
    expect(analysis.duplicateCount).toBe(1);
    expect(analysis.withoutTracesCount).toBe(3);
    expect(analysis.orphanedScriptCount).toBe(1);

    const byId = new Map(analysis.items.map((item) => [item.session.id, item]));
    expect(byId.get('same-1')?.status).toBe('duplicate');
    expect(byId.get('same-1')?.defaultSelected).toBe(false);
    expect(byId.get('conflict-1')?.status).toBe('conflict');
    expect(byId.get('conflict-1')?.defaultSelected).toBe(true);
    expect(byId.get('brand-new')?.status).toBe('new');
    expect(byId.get('brand-new')?.resolvedSummary.scriptStatus).toBe('deleted');

    const prepared = prepareSelectedAiSessionsImport(
      analysis,
      new Set(['brand-new', 'conflict-1']),
      [existingSame, existingConflict],
      {generateId: () => 'aisess-forked-1'}
    );

    expect(prepared.addedCount).toBe(1);
    expect(prepared.forkedCount).toBe(1);
    expect(prepared.skippedCount).toBe(1);
    expect(prepared.recordsToWrite.map((r) => r.id)).toEqual(['aisess-forked-1', 'brand-new']);
    expect(prepared.recordsToWrite[0].title).toBe('Rooftop Edit (Imported)');
    expect(prepared.recordsToWrite[0].titleIsCustom).toBe(true);
  });

  it('computes storage stats, filters cleanup candidates safely, and estimates reclaimed bytes', () => {
    const dayMs = 86_400_000;
    const nowMs = 100 * dayMs;

    const oldTrace = makeSession({
      id: 'old-trace',
      updatedAt: nowMs - 40 * dayMs,
      scriptSessionKey: 'custom:script-1',
      scriptId: 'script-1',
    });
    const oldPinned = makeSession({
      id: 'old-pinned',
      pinned: true,
      updatedAt: nowMs - 60 * dayMs,
      scriptSessionKey: 'custom:deleted-script',
      scriptId: 'deleted-script',
    });
    const recentNoTrace = stripTracesFromSession(
      makeSession({
        id: 'recent-notrace',
        updatedAt: nowMs - 2 * dayMs,
        scriptSessionKey: 'custom:deleted-script',
        scriptId: 'deleted-script',
      })
    );

    const sessions = [oldTrace, oldPinned, recentNoTrace];
    const stats = computeAiSessionsStorageStats(sessions);
    expect(stats.sessionCount).toBe(3);
    expect(stats.sessionsWithTracesCount).toBe(2);
    expect(stats.traceBytes).toBeGreaterThan(0);
    expect(stats.totalBytes).toBe(stats.conversationBytes + stats.traceBytes);

    const summaries = sessions.map((sess) =>
      resolveSessionScriptStatus(sess, 'custom:script-1', CUSTOM_SCRIPTS, EXAMPLES)
    );

    // Default safety: exclude pinned
    const olderThan30 = selectSessionsForCleanup(summaries, {
      agePreset: '30d',
      scriptFilter: 'all',
      onlyWithTraces: true,
      includePinned: false,
      nowMs,
    });
    expect(olderThan30.map((s) => s.session.id)).toEqual(['old-trace']);

    // Include pinned + orphaned filter
    const orphanedAll = selectSessionsForCleanup(summaries, {
      agePreset: 'any',
      scriptFilter: 'orphaned',
      onlyWithTraces: false,
      includePinned: true,
      nowMs,
    });
    expect(orphanedAll.map((s) => s.session.id)).toEqual(['old-pinned', 'recent-notrace']);

    const stripImpact = estimateCleanupImpact(orphanedAll, 'strip_traces', stats);
    expect(stripImpact.matchedCount).toBe(2);
    expect(stripImpact.actionableCount).toBe(1);
    expect(stripImpact.estimatedBytesFreed).toBe(stats.byId['old-pinned'].traceBytes);

    const deleteImpact = estimateCleanupImpact(orphanedAll, 'delete', stats);
    expect(deleteImpact.actionableCount).toBe(2);
    expect(deleteImpact.estimatedBytesFreed).toBe(
      stats.byId['old-pinned'].totalBytes + stats.byId['recent-notrace'].totalBytes
    );
  });

  it('persists last-backup metadata safely and counts sessions updated since last backup', () => {
    const store = new Map<string, string>();
    const storage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
    };

    expect(readLastAiHistoryBackupMeta(storage)).toBeNull();
    store.set(AI_HISTORY_LAST_BACKUP_STORAGE_KEY, '{corrupt');
    expect(readLastAiHistoryBackupMeta(storage)).toBeNull();

    writeLastAiHistoryBackupMeta(
      {
        exportedAt: 5000,
        sessionCount: 2,
        scope: 'all',
        includesTraces: true,
      },
      storage
    );

    const meta = readLastAiHistoryBackupMeta(storage);
    expect(meta).toEqual({
      exportedAt: 5000,
      sessionCount: 2,
      scope: 'all',
      includesTraces: true,
    });

    const sessions = [
      makeSession({id: 's1', updatedAt: 4000}),
      makeSession({id: 's2', updatedAt: 7000}),
      makeSession({id: 's3', updatedAt: 9000}),
    ];
    expect(countSessionsUpdatedSinceBackup(sessions, meta)).toBe(2);
    expect(countSessionsUpdatedSinceBackup(sessions, null)).toBe(0);
  });

  it('migrates legacy auto/draft/refine focus values on backup & single-session import and preserves duplicate fingerprint parity', () => {
    const existingHydrated = makeSession({
      id: 'legacy-dup-1',
      title: 'Legacy Auto Session',
      updatedAt: 5000,
      focus: 'write',
      messages: [
        {id: 'u1', role: 'user', mode: 'draft', focus: 'write', text: 'Draft scene'},
        {id: 'a1', role: 'assistant', mode: 'refine', focus: 'write', text: 'Staged draft.'},
      ],
    });

    const legacyBackupJson = JSON.stringify({
      format: AI_SESSIONS_BACKUP_FORMAT,
      backupVersion: AI_SESSIONS_BACKUP_VERSION,
      exportedAt: '2026-11-28T00:00:00.000Z',
      includesTraces: false,
      sessions: [
        {
          ...existingHydrated,
          focus: 'auto',
          messages: [
            {id: 'u1', role: 'user', mode: 'draft', focus: 'draft', text: 'Draft scene'},
            {id: 'a1', role: 'assistant', mode: 'refine', focus: 'refine', text: 'Staged draft.'},
          ],
        },
        {
          ...makeSession({id: 'legacy-plan-1', title: 'Plan Session', updatedAt: 6000, focus: 'plan'}),
          focus: 'plan',
          messages: [
            {id: 'u1', role: 'user', mode: 'draft', focus: 'plan', text: 'Brainstorm'},
            {id: 'a1', role: 'assistant', mode: 'check', focus: 'audit', text: 'Reviewed'},
          ],
        },
      ],
    });

    const parsedBackup = parseAiSessionsImport(legacyBackupJson);
    expect(parsedBackup.ok).toBe(true);
    if (!parsedBackup.ok) return;

    const migratedAuto = parsedBackup.sessions.find((s) => s.id === 'legacy-dup-1')!;
    const preservedPlan = parsedBackup.sessions.find((s) => s.id === 'legacy-plan-1')!;
    expect(migratedAuto.focus).toBe('write');
    expect(migratedAuto.messages.map((m) => m.focus)).toEqual(['write', 'write']);
    expect(preservedPlan.focus).toBe('plan');
    expect(preservedPlan.messages.map((m) => m.focus)).toEqual(['plan', 'audit']);

    const analysis = analyzeAiSessionsImport(parsedBackup, [existingHydrated], {
      currentScriptSessionKey: 'custom:script-1',
      customScripts: [],
      examples: [],
    });
    expect(analysis.items.find((i) => i.session.id === 'legacy-dup-1')?.status).toBe('duplicate');
    expect(analysis.items.find((i) => i.session.id === 'legacy-plan-1')?.status).toBe('new');

    // Legacy single-session full export format
    const singleExport = JSON.parse(buildAiSessionJsonExport(existingHydrated).content) as Record<
      string,
      unknown
    >;
    const singleSessionMeta = singleExport.session as Record<string, unknown>;
    singleSessionMeta.focus = 'refine';
    const singleMsgs = singleExport.messages as Array<Record<string, unknown>>;
    singleMsgs[0].focus = 'auto';

    const parsedSingle = parseAiSessionsImport(JSON.stringify(singleExport));
    expect(parsedSingle.ok).toBe(true);
    if (!parsedSingle.ok) return;
    expect(parsedSingle.sessions[0].focus).toBe('write');
    expect(parsedSingle.sessions[0].messages[0].focus).toBe('write');
  });

  it('preserves fork lineage across backup and single-session exports/imports while remaining backward-compatible with legacy backups', () => {
    const scriptASession = makeSession({
      id: 'sess-a',
      title: 'Beat 1 Brainstorm',
      scriptSessionKey: 'custom:script-1',
      scriptId: 'script-1',
      scriptTitleSnapshot: 'Rooftop Scene',
    });

    const scriptBFork = forkAiSessionForScript(scriptASession, {
      targetScriptSessionKey: 'custom:script-2',
      targetScriptTitle: 'Rooftop Scene (Branch B)',
      sourceScriptTitle: 'Rooftop Scene',
      now: 9000,
      generateId: () => 'sess-b-fork',
    });

    // Multi-session backup round-trip
    const backup = buildAiSessionsBackupExport([scriptBFork], {includeTraces: true});
    expect(backup.payload.backupVersion).toBe(AI_SESSIONS_BACKUP_VERSION);
    const parsedBackup = parseAiSessionsImport(backup.content);
    expect(parsedBackup.ok).toBe(true);
    if (!parsedBackup.ok) return;

    expect(parsedBackup.sessions[0].forkedFromSessionId).toBe('sess-a');
    expect(parsedBackup.sessions[0].forkedFromScriptTitle).toBe('Rooftop Scene');

    // Forked session on Script B is treated as 'new' alongside Script A's original session
    const analysis = analyzeAiSessionsImport(parsedBackup, [scriptASession], {
      currentScriptSessionKey: 'custom:script-2',
      customScripts: CUSTOM_SCRIPTS,
      examples: EXAMPLES,
    });
    expect(analysis.newCount).toBe(1);
    expect(analysis.duplicateCount).toBe(0);
    expect(analysis.items[0].status).toBe('new');

    // Single-session full payload export round-trip
    const singleExport = buildAiSessionJsonExport(scriptBFork);
    const parsedSingle = parseAiSessionsImport(singleExport.content);
    expect(parsedSingle.ok).toBe(true);
    if (!parsedSingle.ok) return;
    expect(parsedSingle.sessions[0].forkedFromSessionId).toBe('sess-a');
    expect(parsedSingle.sessions[0].forkedFromScriptTitle).toBe('Rooftop Scene');

    // Legacy v1 backup without fork lineage fields still imports cleanly
    const legacyBackup = buildAiSessionsBackupExport([scriptASession], {includeTraces: false});
    const parsedLegacy = parseAiSessionsImport(legacyBackup.content);
    expect(parsedLegacy.ok).toBe(true);
    if (!parsedLegacy.ok) return;
    expect(parsedLegacy.sessions[0].forkedFromSessionId).toBeUndefined();
    expect(parsedLegacy.sessions[0].forkedFromScriptTitle).toBeUndefined();
  });
});
