import {useCallback, useMemo, useState} from 'react';
import {
  BUNDLED_AGENT_CONTEXT_PROFILES,
  DEFAULT_AGENT_CONTEXT_PROFILE_ID,
  getBundledAgentContextProfile,
  resolveDefaultAgentContextProfile,
  type BundledAgentContextProfile,
} from '../data/profiles/index.ts';
import {
  analyzeAgentContextImport,
  applyAgentContextImport,
  createDefaultImportSelection,
  parseAgentContextPack,
} from './agentContextCodec.ts';
import type {KeyValueStorageLike} from './aiSettings.ts';
import {
  AI_SKILLS_STORAGE_KEY,
  DEFAULT_AI_SKILLS_STATE,
  type AiSkillsState,
} from './aiSkillsStore.ts';
import {
  DEFAULT_QUICK_SCAN_RULES_STATE,
  QUICK_SCAN_RULES_STORAGE_KEY,
  type QuickScanRulesState,
} from './quickScanRulesStore.ts';

export const AI_ACTIVE_PROFILE_STORAGE_KEY = 'auteur-editor-ai-active-profile-v1';

export interface ProfileStorageKeys {
  skillsStorageKey: string;
  quickScanStorageKey: string;
}

export interface ProfileBaselineStates {
  skills: AiSkillsState;
  quickScanRules: QuickScanRulesState;
}

const baselineCache = new Map<string, ProfileBaselineStates>();

function getDefaultLocalStorage(): KeyValueStorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function resolveStorage(storage?: KeyValueStorageLike | null): KeyValueStorageLike | null {
  return storage === undefined ? getDefaultLocalStorage() : storage;
}

export function resolveProfileId(rawId: string | null | undefined): string {
  const trimmed = rawId?.trim();
  if (trimmed && getBundledAgentContextProfile(trimmed)) {
    return trimmed;
  }
  return DEFAULT_AGENT_CONTEXT_PROFILE_ID;
}

/**
 * Keeps the default `cinema` profile mapped to the original storage keys so
 * existing users retain every customization transparently, while isolating any
 * additional variant profile (`audio`, etc.) under scoped keys.
 */
export function getProfileStorageKeys(profileId: string): ProfileStorageKeys {
  const resolvedId = resolveProfileId(profileId);
  if (resolvedId === DEFAULT_AGENT_CONTEXT_PROFILE_ID) {
    return {
      skillsStorageKey: AI_SKILLS_STORAGE_KEY,
      quickScanStorageKey: QUICK_SCAN_RULES_STORAGE_KEY,
    };
  }
  return {
    skillsStorageKey: `${AI_SKILLS_STORAGE_KEY}:${resolvedId}`,
    quickScanStorageKey: `${QUICK_SCAN_RULES_STORAGE_KEY}:${resolvedId}`,
  };
}

/**
 * Resolves and caches the clean baseline `AiSkillsState` + `QuickScanRulesState`
 * for any bundled profile (`cinema` defaults or compiled `.json` pack).
 */
export function getProfileBaselineStates(profileId: string): ProfileBaselineStates {
  const resolvedId = resolveProfileId(profileId);
  const cached = baselineCache.get(resolvedId);
  if (cached) return cached;

  const profile =
    getBundledAgentContextProfile(resolvedId) ?? resolveDefaultAgentContextProfile();

  let result: ProfileBaselineStates;
  if (!profile.rawPackJson) {
    result = {
      skills: DEFAULT_AI_SKILLS_STATE,
      quickScanRules: DEFAULT_QUICK_SCAN_RULES_STATE,
    };
  } else {
    const parsed = parseAgentContextPack(profile.rawPackJson);
    if (!parsed.ok) {
      throw new Error(
        `Invalid bundled profile pack "${profile.id}" (${profile.packFile ?? 'unknown'}): ${parsed.error}`
      );
    }
    const analysis = analyzeAgentContextImport(
      parsed.pack,
      DEFAULT_AI_SKILLS_STATE,
      DEFAULT_QUICK_SCAN_RULES_STATE
    );
    const selection = createDefaultImportSelection(analysis);
    const applied = applyAgentContextImport(
      parsed.pack,
      selection,
      'replace',
      DEFAULT_AI_SKILLS_STATE,
      DEFAULT_QUICK_SCAN_RULES_STATE
    );
    result = {
      skills: applied.skills,
      quickScanRules: applied.quickScanRules,
    };
  }

  baselineCache.set(resolvedId, result);
  return result;
}

export function loadActiveAiProfileId(storage?: KeyValueStorageLike | null): string {
  const store = resolveStorage(storage);
  if (!store) return DEFAULT_AGENT_CONTEXT_PROFILE_ID;
  try {
    return resolveProfileId(store.getItem(AI_ACTIVE_PROFILE_STORAGE_KEY));
  } catch {
    return DEFAULT_AGENT_CONTEXT_PROFILE_ID;
  }
}

export function saveActiveAiProfileId(
  profileId: string,
  storage?: KeyValueStorageLike | null
): string {
  const resolved = resolveProfileId(profileId);
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(AI_ACTIVE_PROFILE_STORAGE_KEY, resolved);
    } catch {
      // Ignore quota or restricted-environment errors
    }
  }
  return resolved;
}

export function useAiContextProfile(): {
  activeProfileId: string;
  activeProfile: BundledAgentContextProfile;
  profiles: readonly BundledAgentContextProfile[];
  storageKeys: ProfileStorageKeys;
  baselineStates: ProfileBaselineStates;
  selectProfile: (profileId: string) => void;
} {
  const [activeProfileId, setActiveProfileId] = useState<string>(() => loadActiveAiProfileId());

  const selectProfile = useCallback((profileId: string) => {
    const resolved = saveActiveAiProfileId(profileId);
    setActiveProfileId(resolved);
  }, []);

  const activeProfile = useMemo(
    () => getBundledAgentContextProfile(activeProfileId) ?? resolveDefaultAgentContextProfile(),
    [activeProfileId]
  );

  const storageKeys = useMemo(() => getProfileStorageKeys(activeProfileId), [activeProfileId]);
  const baselineStates = useMemo(
    () => getProfileBaselineStates(activeProfileId),
    [activeProfileId]
  );

  return {
    activeProfileId,
    activeProfile,
    profiles: BUNDLED_AGENT_CONTEXT_PROFILES,
    storageKeys,
    baselineStates,
    selectProfile,
  };
}
