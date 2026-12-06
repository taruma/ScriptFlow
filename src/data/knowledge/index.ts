import type {AuteurLensPresetId} from '../../core/index.ts';
import foundationalCraftRaw from './foundational-craft.md?raw';
import quickScanRulesManifest from './quick-scan-rules.json';
import skillCatalogManifest from './skills/catalog.json';

export type KnowledgeSkillCategory = 'workflow' | 'module';

export type QuickScanRuleScope = 'document' | 'macro_state' | 'sub_state';
export type QuickScanRuleLens = AuteurLensPresetId | 'brief';
export type QuickScanRulePredicate =
  | 'all'
  | 'continuous'
  | 'oner'
  | 'montage'
  | 'has_opening'
  | 'has_intent'
  | 'has_logic'
  | 'has_aesthetic'
  | 'has_dialogue'
  | 'has_foley'
  | 'has_action_or_prop'
  | 'has_action'
  | 'has_brief_text'
  | 'has_brief_media'
  | 'sub_is_action'
  | 'sub_is_camera'
  | 'sub_is_foley'
  | 'sub_is_dialogue'
  | 'sub_is_action_or_prop';

export interface QuickScanRuleDefinition {
  id: string;
  lens: QuickScanRuleLens;
  scope: QuickScanRuleScope;
  label: string;
  when: QuickScanRulePredicate[];
  instructions: string;
  trueDescription: string;
  falseDescription: string;
  escalationHint?: string;
  defaultEnabled?: boolean;
}

export const QUICK_SCAN_RULES_VERSION = '0.4.0-qs4';

export const QUICK_SCAN_RULE_LENSES: readonly QuickScanRuleLens[] = [
  'lens1_spatial_optics',
  'lens2_temporal_pacing_wear',
  'lens3_props_inventory',
  'lens4_acoustics_voice',
  'lens5_blocks_grammar',
  'brief',
] as const;

export const QUICK_SCAN_RULE_SCOPES: readonly QuickScanRuleScope[] = [
  'document',
  'macro_state',
  'sub_state',
] as const;

export const QUICK_SCAN_RULE_PREDICATES: readonly QuickScanRulePredicate[] = [
  'all',
  'continuous',
  'oner',
  'montage',
  'has_opening',
  'has_intent',
  'has_logic',
  'has_aesthetic',
  'has_dialogue',
  'has_foley',
  'has_action_or_prop',
  'has_action',
  'has_brief_text',
  'has_brief_media',
  'sub_is_action',
  'sub_is_camera',
  'sub_is_foley',
  'sub_is_dialogue',
  'sub_is_action_or_prop',
] as const;

const VALID_QUICK_SCAN_LENSES = new Set<string>(QUICK_SCAN_RULE_LENSES);
const VALID_QUICK_SCAN_SCOPES = new Set<string>(QUICK_SCAN_RULE_SCOPES);
const VALID_QUICK_SCAN_PREDICATES = new Set<string>(QUICK_SCAN_RULE_PREDICATES);

export interface KnowledgeSkillCatalogEntry {
  id: string;
  name: string;
  category: KnowledgeSkillCategory;
  defaultPinMode?: 'auto' | 'pinned' | 'muted';
  owns?: string[];
  relatedSkills?: string[];
  triggerHint: string;
  file: string;
}

export interface BundledKnowledgeSkill extends KnowledgeSkillCatalogEntry {
  body: string;
}

const RAW_SKILL_FILES = import.meta.glob<string>('./skills/*.md', {
  query: '?raw',
  eager: true,
  import: 'default',
});

export function normalizeMarkdownContent(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
}

/**
 * Pure resolver that binds skill catalog manifest entries to raw .md file contents,
 * validating MECE `owns` ownership, `relatedSkills` graph links, and zero orphan `.md` files.
 * Accepts Vite import.meta.glob keys (e.g. "./skills/draft_craft.md"), "./draft_craft.md",
 * or bare filenames.
 */
export function resolveSkillCatalog(
  manifest: readonly KnowledgeSkillCatalogEntry[],
  rawFiles: Readonly<Record<string, string>>
): BundledKnowledgeSkill[] {
  const seenIds = new Set<string>();
  const usedRawKeys = new Set<string>();
  const ownedBy = new Map<string, string>();

  const resolved = manifest.map((entry) => {
    const id = entry.id.trim();
    if (id.length === 0) {
      throw new Error('Bundled knowledge skill entry is missing a non-empty "id".');
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate bundled knowledge skill id "${id}" in skills/catalog.json.`);
    }
    seenIds.add(id);

    const normalizedFile = entry.file.replace(/^\.\//, '');
    const candidateKeys = [
      `./skills/${normalizedFile}`,
      `./${normalizedFile}`,
      entry.file,
      normalizedFile,
    ];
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
        `Missing bundled knowledge skill markdown file "${entry.file}" referenced by "${id}" in skills/catalog.json.`
      );
    }
    usedRawKeys.add(matchedKey);

    const owns = Array.isArray(entry.owns)
      ? entry.owns.map((item) => item.trim()).filter((item) => item.length > 0)
      : undefined;
    if (owns) {
      for (const token of owns) {
        const normalizedToken = token.toLowerCase();
        const existingOwner = ownedBy.get(normalizedToken);
        if (existingOwner && existingOwner !== id) {
          throw new Error(
            `Duplicate skill ownership for "${token}" claimed by both "${existingOwner}" and "${id}" in skills/catalog.json.`
          );
        }
        ownedBy.set(normalizedToken, id);
      }
    }

    const relatedSkills = Array.isArray(entry.relatedSkills)
      ? entry.relatedSkills.map((rel) => rel.trim()).filter((rel) => rel.length > 0)
      : undefined;

    return {
      id,
      name: entry.name.trim() || id,
      category: entry.category,
      ...(entry.defaultPinMode ? {defaultPinMode: entry.defaultPinMode} : {}),
      ...(owns && owns.length > 0 ? {owns} : {}),
      ...(relatedSkills && relatedSkills.length > 0 ? {relatedSkills} : {}),
      triggerHint: entry.triggerHint.trim(),
      file: normalizedFile,
      body: normalizeMarkdownContent(raw),
    };
  });

  for (const rawKey of Object.keys(rawFiles)) {
    if (!usedRawKeys.has(rawKey)) {
      throw new Error(
        `Orphan bundled knowledge skill markdown file "${rawKey}" is not registered in skills/catalog.json.`
      );
    }
  }

  for (const skill of resolved) {
    if (!skill.relatedSkills) continue;
    for (const relId of skill.relatedSkills) {
      if (relId === skill.id) {
        throw new Error(`Skill "${skill.id}" cannot list itself in relatedSkills.`);
      }
      if (!seenIds.has(relId)) {
        throw new Error(
          `Skill "${skill.id}" references unknown relatedSkill "${relId}" in skills/catalog.json.`
        );
      }
    }
  }

  return resolved;
}

export const FOUNDATIONAL_CRAFT_MD: string = normalizeMarkdownContent(foundationalCraftRaw);

export const KNOWLEDGE_SKILL_MANIFEST: readonly KnowledgeSkillCatalogEntry[] =
  skillCatalogManifest as KnowledgeSkillCatalogEntry[];

export const BUNDLED_KNOWLEDGE_SKILLS: readonly BundledKnowledgeSkill[] = resolveSkillCatalog(
  KNOWLEDGE_SKILL_MANIFEST,
  RAW_SKILL_FILES
);

/**
 * Pure validator and normalizer for the declarative Quick Scan rule catalog.
 */
export function resolveQuickScanRuleCatalog(
  manifest: readonly QuickScanRuleDefinition[]
): QuickScanRuleDefinition[] {
  const seenIds = new Set<string>();

  return manifest.map((entry) => {
    const id = entry.id.trim().toLowerCase();
    if (id.length === 0) {
      throw new Error('Quick Scan rule entry is missing a non-empty "id".');
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate Quick Scan rule id "${id}" in quick-scan-rules.json.`);
    }
    seenIds.add(id);

    if (!VALID_QUICK_SCAN_LENSES.has(entry.lens)) {
      throw new Error(`Invalid Quick Scan rule lens "${entry.lens}" for rule "${id}".`);
    }
    if (!VALID_QUICK_SCAN_SCOPES.has(entry.scope)) {
      throw new Error(`Invalid Quick Scan rule scope "${entry.scope}" for rule "${id}".`);
    }

    const predicates = (Array.isArray(entry.when) ? entry.when : ['all']).filter(
      (p): p is QuickScanRulePredicate => VALID_QUICK_SCAN_PREDICATES.has(p)
    );
    const when: QuickScanRulePredicate[] = predicates.length > 0 ? predicates : ['all'];

    const label = entry.label.trim();
    const instructions = entry.instructions.trim();
    const trueDescription = entry.trueDescription.trim();
    const falseDescription = entry.falseDescription.trim();
    if (!label || !instructions || !trueDescription || !falseDescription) {
      throw new Error(`Quick Scan rule "${id}" is missing required text fields.`);
    }

    const escalationHint = entry.escalationHint?.trim();

    return {
      id,
      lens: entry.lens,
      scope: entry.scope,
      label,
      when,
      instructions,
      trueDescription,
      falseDescription,
      ...(escalationHint ? {escalationHint} : {}),
      defaultEnabled: entry.defaultEnabled ?? true,
    };
  });
}

export const BUNDLED_QUICK_SCAN_RULES: readonly QuickScanRuleDefinition[] =
  resolveQuickScanRuleCatalog(quickScanRulesManifest as QuickScanRuleDefinition[]);
