import {describe, expect, it} from 'vitest';
import {
  BUNDLED_AGENT_CONTEXT_PROFILES,
  DEFAULT_AGENT_CONTEXT_PROFILE_ID,
  getBundledAgentContextProfile,
  resolveAgentContextProfileCatalog,
  resolveDefaultAgentContextProfile,
} from '../../src/data/profiles/index.ts';
import {parseAgentContextPack} from '../../src/ui/agentContextCodec.ts';
import {
  AI_ACTIVE_PROFILE_STORAGE_KEY,
  getProfileBaselineStates,
  getProfileStorageKeys,
  loadActiveAiProfileId,
  resolveProfileId,
  saveActiveAiProfileId,
} from '../../src/ui/aiContextProfiles.ts';
import type {KeyValueStorageLike} from '../../src/ui/aiSettings.ts';
import {
  AI_SKILLS_STORAGE_KEY,
  DEFAULT_AI_SKILLS_STATE,
  loadStoredAiSkills,
  saveStoredAiSkills,
  setFoundationalCraftOverride,
} from '../../src/ui/aiSkillsStore.ts';
import {
  DEFAULT_QUICK_SCAN_RULES_STATE,
  loadStoredQuickScanRulesState,
  QUICK_SCAN_RULES_STORAGE_KEY,
  saveStoredQuickScanRulesState,
  setQuickScanRuleEnabledInState,
} from '../../src/ui/quickScanRulesStore.ts';

function createMemoryStorage(): KeyValueStorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('Bundled Agent Context Profile catalog and per-profile storage', () => {
  it('resolves cinema as default and audio as a valid bundled pack with zero warnings', () => {
    expect(DEFAULT_AGENT_CONTEXT_PROFILE_ID).toBe('cinema');
    expect(resolveDefaultAgentContextProfile().id).toBe('cinema');
    expect(BUNDLED_AGENT_CONTEXT_PROFILES.map((p) => p.id)).toEqual(['cinema', 'audio']);

    const cinema = getBundledAgentContextProfile('cinema');
    expect(cinema).toMatchObject({
      id: 'cinema',
      name: 'Cinema',
      shortLabel: 'Cinema',
      isDefault: true,
      packFile: null,
      rawPackJson: null,
    });

    const audio = getBundledAgentContextProfile('audio');
    expect(audio).toBeDefined();
    expect(audio?.isDefault).toBe(false);
    expect(audio?.packFile).toBe('audio-auteur-pack.json');
    expect(audio?.rawPackJson).toBeTruthy();

    const parsed = parseAgentContextPack(audio!.rawPackJson!);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.warnings).toEqual([]);
      expect(parsed.pack.skills?.customSkills).toHaveLength(4);
      expect(parsed.pack.quickScanRules?.customRules.map((r) => r.id)).toEqual([
        'audio_space_singleton',
        'audio_language_isolation',
        'audio_syntax_purity',
        'audio_repetition_mandate',
      ]);
    }
  });

  it('enforces catalog invariants (unique IDs, single default, missing or orphan pack guards)', () => {
    expect(() =>
      resolveAgentContextProfileCatalog(
        [
          {
            id: 'cinema',
            name: 'Cinema',
            shortLabel: 'Cinema',
            description: 'Default',
            isDefault: false,
            packFile: null,
          },
        ],
        {}
      )
    ).toThrow(/single default|exactly one default/i);

    expect(() =>
      resolveAgentContextProfileCatalog(
        [
          {
            id: 'cinema',
            name: 'Cinema',
            shortLabel: 'Cinema',
            description: 'Default',
            isDefault: true,
            packFile: null,
          },
          {
            id: 'audio',
            name: 'Audio',
            shortLabel: 'Audio',
            description: 'Audio',
            packFile: 'missing.json',
          },
        ],
        {}
      )
    ).toThrow(/Missing bundled profile pack/i);

    expect(() =>
      resolveAgentContextProfileCatalog(
        [
          {
            id: 'cinema',
            name: 'Cinema',
            shortLabel: 'Cinema',
            description: 'Default',
            isDefault: true,
            packFile: null,
          },
        ],
        {'./catalog.json': '[]', './orphan.json': '{}'}
      )
    ).toThrow(/Orphan bundled profile pack/i);
  });

  it('preserves legacy storage keys for cinema and scopes variant profile keys cleanly', () => {
    expect(getProfileStorageKeys('cinema')).toEqual({
      skillsStorageKey: AI_SKILLS_STORAGE_KEY,
      quickScanStorageKey: QUICK_SCAN_RULES_STORAGE_KEY,
    });
    expect(getProfileStorageKeys('audio')).toEqual({
      skillsStorageKey: `${AI_SKILLS_STORAGE_KEY}:audio`,
      quickScanStorageKey: `${QUICK_SCAN_RULES_STORAGE_KEY}:audio`,
    });
    expect(resolveProfileId('unknown-variant')).toBe('cinema');
  });

  it('loads and persists active profile ID with fallback to cinema', () => {
    const storage = createMemoryStorage();
    expect(loadActiveAiProfileId(storage)).toBe('cinema');

    saveActiveAiProfileId('audio', storage);
    expect(storage.getItem(AI_ACTIVE_PROFILE_STORAGE_KEY)).toBe('audio');
    expect(loadActiveAiProfileId(storage)).toBe('audio');

    saveActiveAiProfileId('nonexistent', storage);
    expect(loadActiveAiProfileId(storage)).toBe('cinema');
  });

  it('keeps cinema and audio baseline states and customizations strictly isolated in storage', () => {
    const storage = createMemoryStorage();
    const cinemaKeys = getProfileStorageKeys('cinema');
    const audioKeys = getProfileStorageKeys('audio');
    const cinemaBaseline = getProfileBaselineStates('cinema');
    const audioBaseline = getProfileBaselineStates('audio');

    expect(cinemaBaseline.skills).toEqual(DEFAULT_AI_SKILLS_STATE);
    expect(cinemaBaseline.quickScanRules).toEqual(DEFAULT_QUICK_SCAN_RULES_STATE);
    expect(audioBaseline.skills.foundationalCraftOverride).toBeTruthy();
    expect(audioBaseline.skills.customSkills.map((s) => s.id)).toEqual([
      'audio_guardrails',
      'audio_draft_craft',
      'audio_execution_craft',
      'audio_timing_and_pacing',
    ]);
    expect(audioBaseline.skills.skillOverrides.draft_craft?.pinMode).toBe('muted');
    expect(audioBaseline.skills.skillOverrides.audio_guardrails?.pinMode).toBe('pinned');
    expect(Object.keys(audioBaseline.quickScanRules.ruleOverrides)).toHaveLength(11);
    expect(audioBaseline.quickScanRules.customRules).toHaveLength(4);

    // Mutate audio state and persist under audio's scoped keys
    const editedAudioSkills = setFoundationalCraftOverride(
      audioBaseline.skills,
      'Custom audio craft note.'
    );
    const editedAudioQuickScan = setQuickScanRuleEnabledInState(
      audioBaseline.quickScanRules,
      'doc_intent_shotlist',
      false
    );
    saveStoredAiSkills(editedAudioSkills, storage, audioKeys.skillsStorageKey);
    saveStoredQuickScanRulesState(editedAudioQuickScan, storage, audioKeys.quickScanStorageKey);

    // Cinema remains completely untouched at default
    const loadedCinemaSkills = loadStoredAiSkills(
      storage,
      cinemaKeys.skillsStorageKey,
      cinemaBaseline.skills
    );
    const loadedCinemaQuickScan = loadStoredQuickScanRulesState(
      storage,
      cinemaKeys.quickScanStorageKey,
      cinemaBaseline.quickScanRules
    );
    expect(loadedCinemaSkills).toEqual(DEFAULT_AI_SKILLS_STATE);
    expect(loadedCinemaQuickScan).toEqual(DEFAULT_QUICK_SCAN_RULES_STATE);

    // Audio loads its isolated custom state cleanly
    const loadedAudioSkills = loadStoredAiSkills(
      storage,
      audioKeys.skillsStorageKey,
      audioBaseline.skills
    );
    const loadedAudioQuickScan = loadStoredQuickScanRulesState(
      storage,
      audioKeys.quickScanStorageKey,
      audioBaseline.quickScanRules
    );
    expect(loadedAudioSkills.foundationalCraftOverride).toBe('Custom audio craft note.');
    expect(loadedAudioQuickScan.ruleOverrides.doc_intent_shotlist?.enabled).toBe(false);
  });
});
