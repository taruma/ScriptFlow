import {
  hasDraftBriefContent,
  type DraftBriefState,
  type ReferenceEntry,
} from './aiAssistant.ts';
import {sortAiSessions} from './aiSessions.ts';
import {rehydrateBriefReferencesFromAssetLibrary} from './assetLibrary.ts';
import {scriptLibraryDb} from './scriptLibraryDb.ts';

const liveAiBriefByScript = new Map<string, DraftBriefState>();

/**
 * Mirrors the active in-memory AI Sidebar Scene Brief per script so Eval can
 * perform a 1-click one-way copy even before a chat turn persists to IndexedDB.
 */
export function setLiveAiBriefSnapshot(scriptSessionKey: string, brief: DraftBriefState): void {
  const key = scriptSessionKey.trim();
  if (!key) return;
  if (hasDraftBriefContent(brief)) {
    liveAiBriefByScript.set(key, brief);
  } else {
    liveAiBriefByScript.delete(key);
  }
}

export function clearLiveAiBriefSnapshot(scriptSessionKey: string): void {
  const key = scriptSessionKey.trim();
  if (!key) return;
  liveAiBriefByScript.delete(key);
}

export function getLiveAiBriefSnapshot(scriptSessionKey: string): DraftBriefState | null {
  const key = scriptSessionKey.trim();
  if (!key) return null;
  return liveAiBriefByScript.get(key) ?? null;
}

/**
 * Creates an isolated one-way copy of a DraftBriefState for Eval:
 * - Always sets `enabled: true` so imported briefs are immediately active.
 * - Generates fresh reference IDs.
 * - Strips revocable `localMediaUrl` blob URLs so Eval never revokes AI Sidebar media.
 */
export function cloneBriefForEval(source: DraftBriefState): DraftBriefState {
  const stamp = Date.now().toString(36);
  const references: ReferenceEntry[] = source.references.map((entry, idx) => {
    const att = entry.attachment;
    const clonedAtt = att
      ? {
          ...att,
          localMediaUrl: undefined,
        }
      : undefined;
    if (clonedAtt && clonedAtt.localMediaUrl === undefined) {
      delete clonedAtt.localMediaUrl;
    }

    return {
      ...entry,
      id: `eval-ref-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      ...(clonedAtt ? {attachment: clonedAtt} : {}),
    };
  });

  return {
    enabled: true,
    references,
    specs: typeof source.specs === 'string' ? source.specs : '',
    subtext: typeof source.subtext === 'string' ? source.subtext : '',
  };
}

/**
 * Loads the most recent populated AI Scene Brief for `scriptSessionKey` (live unsaved
 * AI Sidebar snapshot first, then latest matching IndexedDB session), rehydrating
 * Asset Library media payloads as needed.
 */
export async function loadLatestAiBriefForScript(
  scriptSessionKey: string
): Promise<DraftBriefState | null> {
  const cleanKey = scriptSessionKey.trim();
  if (!cleanKey) return null;

  const live = getLiveAiBriefSnapshot(cleanKey);
  if (live && hasDraftBriefContent(live)) {
    const cloned = cloneBriefForEval(live);
    try {
      const {brief} = await rehydrateBriefReferencesFromAssetLibrary(cloned);
      return brief;
    } catch {
      return cloned;
    }
  }

  try {
    const sessions = await scriptLibraryDb.listAiSessions();
    const matching = sortAiSessions(
      sessions.filter((s) => s.scriptSessionKey === cleanKey && hasDraftBriefContent(s.brief))
    );
    if (matching.length === 0) return null;
    const cloned = cloneBriefForEval(matching[0].brief);
    try {
      const {brief} = await rehydrateBriefReferencesFromAssetLibrary(cloned);
      return brief;
    } catch {
      return cloned;
    }
  } catch {
    return null;
  }
}
