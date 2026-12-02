import profileCatalogManifest from './catalog.json';

export interface AgentContextProfileManifestEntry {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  isDefault?: boolean;
  packFile: string | null;
}

export interface BundledAgentContextProfile {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  isDefault: boolean;
  packFile: string | null;
  rawPackJson: string | null;
}

const RAW_PROFILE_PACK_FILES = import.meta.glob<string>('./*.json', {
  query: '?raw',
  eager: true,
  import: 'default',
});

function normalizeRawJsonContent(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
}

/**
 * Pure resolver binding `src/data/profiles/catalog.json` to raw bundled pack `.json`
 * strings while enforcing unique IDs, a single default profile, and zero orphan files.
 */
export function resolveAgentContextProfileCatalog(
  manifest: readonly AgentContextProfileManifestEntry[],
  rawFiles: Readonly<Record<string, string>>
): BundledAgentContextProfile[] {
  const seenIds = new Set<string>();
  const usedRawKeys = new Set<string>();
  let defaultCount = 0;

  const resolved = manifest.map((entry) => {
    const id = entry.id.trim();
    if (id.length === 0) {
      throw new Error('Bundled agent context profile entry is missing a non-empty "id".');
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate bundled agent context profile id "${id}" in profiles/catalog.json.`);
    }
    seenIds.add(id);

    const isDefault = Boolean(entry.isDefault);
    if (isDefault) {
      defaultCount += 1;
    }

    let rawPackJson: string | null = null;
    const packFile = entry.packFile ? entry.packFile.trim() : null;

    if (packFile) {
      const normalizedFile = packFile.replace(/^\.\//, '');
      const candidateKeys = [`./${normalizedFile}`, packFile, normalizedFile];
      let matchedKey: string | undefined;
      let raw: string | undefined;
      for (const key of candidateKeys) {
        if (typeof rawFiles[key] === 'string') {
          matchedKey = key;
          raw = rawFiles[key];
          break;
        }
      }

      if (typeof raw !== 'string' || !matchedKey) {
        throw new Error(
          `Missing bundled profile pack "${packFile}" referenced by "${id}" in profiles/catalog.json.`
        );
      }
      usedRawKeys.add(matchedKey);
      rawPackJson = normalizeRawJsonContent(raw);
    }

    return {
      id,
      name: entry.name.trim() || id,
      shortLabel: entry.shortLabel.trim() || entry.name.trim() || id,
      description: entry.description.trim(),
      isDefault,
      packFile,
      rawPackJson,
    };
  });

  if (defaultCount !== 1) {
    throw new Error(
      `Expected exactly one default entry (isDefault: true) in profiles/catalog.json, found ${defaultCount}.`
    );
  }

  for (const key of Object.keys(rawFiles)) {
    const normalizedKey = key.replace(/^\.\//, '');
    if (normalizedKey === 'catalog.json') continue;
    if (!usedRawKeys.has(key)) {
      throw new Error(
        `Orphan bundled profile pack file "${key}" in src/data/profiles/ is not registered in catalog.json.`
      );
    }
  }

  return resolved;
}

export const BUNDLED_AGENT_CONTEXT_PROFILES: readonly BundledAgentContextProfile[] =
  resolveAgentContextProfileCatalog(
    profileCatalogManifest as AgentContextProfileManifestEntry[],
    RAW_PROFILE_PACK_FILES
  );

export function resolveDefaultAgentContextProfile(): BundledAgentContextProfile {
  const found = BUNDLED_AGENT_CONTEXT_PROFILES.find((profile) => profile.isDefault);
  if (!found) {
    throw new Error('Default agent context profile not found in profiles/catalog.json.');
  }
  return found;
}

export const DEFAULT_AGENT_CONTEXT_PROFILE_ID: string =
  resolveDefaultAgentContextProfile().id;

export function getBundledAgentContextProfile(
  profileId: string
): BundledAgentContextProfile | undefined {
  const normalized = profileId.trim();
  return BUNDLED_AGENT_CONTEXT_PROFILES.find((profile) => profile.id === normalized);
}
