import {
  extractAestheticStandaloneReferences,
  extractAestheticTokenSegments,
  parseAestheticLine,
} from './aesthetic.ts';
import {
  extractAestheticTokens,
  extractCameraContinuity,
  extractCharacterBindings,
} from './extractor.ts';
import {parseAuteurScript, parseCameraTag, parseDialogueModifiers} from './parser.ts';
import type {
  AestheticToken,
  AuteurDocument,
  BeatCameraLink,
  CharacterBinding,
  ExecutionBeat,
  MacroBlockKind,
  StagingBlock,
  SubStateKind,
  SubStateNode,
} from './types.ts';

export type PromptSectionHeaderStyle = 'markdown' | 'brackets' | 'plain_colon' | 'none';
export type PromptExecutionSubHeaderStyle = 'inherit' | PromptSectionHeaderStyle;
export type PromptExportLayout = 'prose_paragraph' | 'prose_beats' | 'shot_list' | 'tagless';
export type PromptExecutionDimensionMode = 'combined' | 'separated_subsections';
export type PromptNumberingStyle = 'none' | 'decimal' | 'state_id' | 'shot';
export type PromptAestheticStyle = 'key_value' | 'markdown_bullets' | 'values_only';
export type PromptClipSplitMode = 'single_document' | 'per_shot' | 'per_beat';
export type PromptInlineTagStyle = 'strip' | 'colon_label' | 'keep_brackets';

export type PromptDialogueFormat = 'quoted_prose' | 'colon_quoted' | 'curly_canonical' | 'omit';
export type PromptCameraFormat = 'expanded_prose' | 'compact_label' | 'keep_slot' | 'omit';
export type PromptAudioFormat = 'labeled_sfx' | 'natural_prose' | 'canonical_symbols' | 'omit';
export type PromptOnScreenTextFormat = 'labeled' | 'canonical' | 'omit';
export type PromptReferenceMode = 'resolve_names' | 'keep';

export interface MacroBlockExportRule {
  included: boolean;
  renameTo: string;
  mergeIntoExecution: boolean;
}

export interface ExecutionSubsectionRule {
  included: boolean;
  renameTo: string;
}

export interface InlineTagExportRule {
  included: boolean;
  tagStyle: PromptInlineTagStyle;
  customLabel: string;
  subsectionTarget: 'visuals' | 'own_section';
}

export interface DeterministicExportOptions {
  headerStyle: PromptSectionHeaderStyle;
  executionSubHeaderStyle: PromptExecutionSubHeaderStyle;
  blockOrder: string[];
  blockRules: Record<string, Partial<MacroBlockExportRule>>;
  executionSectionOrder: string[];
  executionSectionRules: Record<string, Partial<ExecutionSubsectionRule>>;
  subStateOrder: string[];
  inlineTagRules: Record<string, Partial<InlineTagExportRule>>;
  aestheticStyle: PromptAestheticStyle;
  layout: PromptExportLayout;
  dimensionMode: PromptExecutionDimensionMode;
  numberingStyle: PromptNumberingStyle;
  splitMode: PromptClipSplitMode;
  repeatStagingPerClip: boolean;
  repeatCharacterDescriptors: boolean;
  excludedSubStateTags: string[];
  dialogueFormat: PromptDialogueFormat;
  noSubtitlesGuard: boolean;
  cameraFormat: PromptCameraFormat;
  audioFormat: PromptAudioFormat;
  onScreenTextFormat: PromptOnScreenTextFormat;
  referenceMode: PromptReferenceMode;
  expandAestheticTokens: boolean;
  includeTimestamps: boolean;
  prefixText: string;
  suffixText: string;
}

export interface PromptExportStats {
  chars: number;
  words: number;
  approxTokens: number;
  shotCount: number;
  hasDialogue: boolean;
  hasTimestamps: boolean;
}

export interface PromptExportClip {
  index: number;
  label: string;
  timestamp?: string;
  text: string;
}

export interface DeterministicExportResult {
  text: string;
  stats: PromptExportStats;
  clips: PromptExportClip[];
}

export interface ExecutionTagInfo {
  tag: string;
  count: number;
  kind: SubStateKind;
}

export interface ResolvedExecutionSubsection {
  id: string;
  defaultTitle: string;
  outputTitle: string;
  included: boolean;
}

export interface ResolvedExportBlock {
  sourceName: string;
  outputHeader: string;
  kind: MacroBlockKind;
  included: boolean;
  mergeIntoExecution: boolean;
  isExecution: boolean;
  stagingBlock: StagingBlock | null;
}

export const DEFAULT_DETERMINISTIC_EXPORT_OPTIONS: DeterministicExportOptions = {
  headerStyle: 'markdown',
  executionSubHeaderStyle: 'inherit',
  blockOrder: [],
  blockRules: {
    INTENT: {included: true},
    LOGIC: {included: false},
    OPENING: {included: true, mergeIntoExecution: true},
  },
  executionSectionOrder: [],
  executionSectionRules: {},
  subStateOrder: [],
  inlineTagRules: {},
  aestheticStyle: 'markdown_bullets',
  layout: 'shot_list',
  dimensionMode: 'combined',
  numberingStyle: 'shot',
  splitMode: 'single_document',
  repeatStagingPerClip: true,
  repeatCharacterDescriptors: false,
  excludedSubStateTags: [],
  dialogueFormat: 'quoted_prose',
  noSubtitlesGuard: false,
  cameraFormat: 'expanded_prose',
  audioFormat: 'labeled_sfx',
  onScreenTextFormat: 'labeled',
  referenceMode: 'resolve_names',
  expandAestheticTokens: true,
  includeTimestamps: true,
  prefixText: '',
  suffixText: '',
};

export function cloneDeterministicExportOptions(
  options: DeterministicExportOptions
): DeterministicExportOptions {
  const clonedRules: Record<string, Partial<MacroBlockExportRule>> = {};
  for (const [key, rule] of Object.entries(options.blockRules)) {
    if (rule) {
      clonedRules[key] = {...rule};
    }
  }
  const clonedSectionRules: Record<string, Partial<ExecutionSubsectionRule>> = {};
  for (const [key, rule] of Object.entries(options.executionSectionRules)) {
    if (rule) {
      clonedSectionRules[key] = {...rule};
    }
  }
  const clonedInlineTagRules: Record<string, Partial<InlineTagExportRule>> = {};
  for (const [key, rule] of Object.entries(options.inlineTagRules)) {
    if (rule) {
      clonedInlineTagRules[key] = {...rule};
    }
  }
  return {
    ...options,
    blockOrder: [...options.blockOrder],
    blockRules: clonedRules,
    executionSectionOrder: [...options.executionSectionOrder],
    executionSectionRules: clonedSectionRules,
    subStateOrder: [...options.subStateOrder],
    inlineTagRules: clonedInlineTagRules,
    excludedSubStateTags: [...options.excludedSubStateTags],
  };
}

const CAMERA_ABBREVIATION_MAP: Record<string, string> = {
  EWS: 'Extreme wide shot',
  WS: 'Wide shot',
  FS: 'Full shot',
  MWS: 'Medium wide shot',
  MLS: 'Medium long shot',
  MS: 'Medium shot',
  MCU: 'Medium close-up',
  CU: 'Close-up',
  ECU: 'Extreme close-up',
  OTS: 'Over-the-shoulder shot',
  POV: 'Point-of-view shot',
  INS: 'Insert shot',
};

const CAMERA_ABBREV_REGEX = /\b(EWS|WS|FS|MWS|MLS|MS|MCU|CU|ECU|OTS|POV|INS)\b/g;

const CHARACTER_AS_DECLARATION_REGEX =
  /(@[A-Za-z0-9_-]+)\s+[aA][sS]\s+([A-Za-z0-9_-]+(?:\s+(?!(?:and|with|locked|in|on|at|from|who|a|an|the|as|pressing|confronting|facing|featuring|set)\b)[A-Z][A-Za-z0-9_-]+)*)(?:\s*\(\s*[vV][oO][iI][cC][eE]\s*:\s*@[A-Za-z0-9_-]+\s*\))?/g;

const REFERENCE_ANNOTATION_REGEX = /\s*\(\s*(?:reference|ref)\s*:\s*@[A-Za-z0-9_-]+\s*\)/gi;
const VOICE_ANNOTATION_REGEX = /\s*\(\s*voice\s*:\s*@[A-Za-z0-9_-]+\s*\)/gi;
const ANY_AT_REF_REGEX = /(?<![A-Za-z0-9._%+-])@([A-Za-z0-9_-]+)/g;
const TIMESTAMP_RANGE_SPLIT_REGEX = /^(.+?)\s*(?:-|–|—)\s*(.+)$/;
const CHARACTER_AESTHETIC_KEYS = /^(?:wardrobe|characters?|appearance|cast|costume)$/i;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .trim();
}

function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?]["'”’)]*$/.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}.`;
}

function stripOuterQuotes(line: string): string {
  const trimmed = line.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith('“') && trimmed.endsWith('”') && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function expandCameraAbbreviations(text: string): string {
  return text.replace(CAMERA_ABBREV_REGEX, (match, _group, offset, full) => {
    const expanded = CAMERA_ABBREVIATION_MAP[match] ?? match;
    if (offset > 0) {
      const prevChar = full[offset - 1];
      if (prevChar && /[A-Za-z0-9]/.test(prevChar)) {
        return match;
      }
      const before = full.slice(0, offset).trimEnd();
      if (before.length > 0 && !/[.:;!?]$/.test(before)) {
        return expanded.charAt(0).toLowerCase() + expanded.slice(1);
      }
    }
    return expanded;
  });
}

export function formatSectionHeader(
  title: string,
  style: PromptSectionHeaderStyle,
  level: 2 | 3 = 2
): string {
  const clean = title.trim();
  if (!clean) return '';
  switch (style) {
    case 'markdown':
      return `${'#'.repeat(level)} ${clean}`;
    case 'brackets':
      return `[${clean}]`;
    case 'plain_colon':
      return `${clean}:`;
    case 'none':
      return level === 3 ? `${clean}:` : '';
  }
}

/**
 * Extracts all distinct non-camera bracketed Sub-State tags (e.g. `ACT`, `BLOCK`, `LIGHT`,
 * `STATE IN`, `VFX`) present in `[EXECUTION]` along with their occurrence count.
 */
export function extractExecutionSubStateTags(doc: AuteurDocument): ExecutionTagInfo[] {
  const beats = doc.execution?.beats ?? [];
  if (beats.length === 0) return [];

  const counts = new Map<string, ExecutionTagInfo>();
  for (const beat of beats) {
    for (const node of beat.subStates) {
      if (!node.tag || node.kind === 'camera') continue;
      const upper = node.tag.trim().toUpperCase();
      if (!upper) continue;
      const existing = counts.get(upper);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(upper, {
          tag: upper,
          count: 1,
          kind: node.kind,
        });
      }
    }
  }
  return Array.from(counts.values());
}

const BASE_EXECUTION_SUBSECTIONS: ReadonlyArray<{id: string; defaultTitle: string}> = [
  {id: 'visuals', defaultTitle: 'Action & Camera'},
  {id: 'dialogue', defaultTitle: 'Dialogue'},
  {id: 'audio', defaultTitle: 'Audio & SFX'},
  {id: 'text', defaultTitle: 'On-Screen Text'},
];

function titleCaseTag(tag: string): string {
  return tag
    .trim()
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

export function resolveExecutionSubsections(
  doc: AuteurDocument,
  options: Partial<
    Pick<
      DeterministicExportOptions,
      'executionSectionOrder' | 'executionSectionRules' | 'inlineTagRules' | 'excludedSubStateTags'
    >
  > = {}
): ResolvedExecutionSubsection[] {
  const excludedSet = new Set(
    (options.excludedSubStateTags ?? []).map((t) => t.trim().toUpperCase()).filter(Boolean)
  );
  const inlineTagRules = options.inlineTagRules ?? {};
  const executionSectionOrder = options.executionSectionOrder ?? [];
  const executionSectionRules = options.executionSectionRules ?? {};
  const detectedTags = extractExecutionSubStateTags(doc);
  const customTagEntries: Array<{id: string; defaultTitle: string}> = [];

  for (const info of detectedTags) {
    const rule = inlineTagRules[info.tag];
    const isExcluded = excludedSet.has(info.tag) || rule?.included === false;
    if (!isExcluded && rule?.subsectionTarget === 'own_section') {
      const label = rule.customLabel?.trim() || titleCaseTag(info.tag);
      customTagEntries.push({
        id: `tag:${info.tag}`,
        defaultTitle: label,
      });
    }
  }

  const allEntries = [...BASE_EXECUTION_SUBSECTIONS, ...customTagEntries];
  const byId = new Map(allEntries.map((entry) => [entry.id, entry]));

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of executionSectionOrder) {
    const id = rawId.trim();
    if (!id || seen.has(id) || !byId.has(id)) continue;
    seen.add(id);
    orderedIds.push(id);
  }
  for (const entry of allEntries) {
    if (!seen.has(entry.id)) {
      seen.add(entry.id);
      orderedIds.push(entry.id);
    }
  }

  return orderedIds.map((id) => {
    const entry = byId.get(id)!;
    const rule = executionSectionRules[id];
    const included = typeof rule?.included === 'boolean' ? rule.included : true;
    const rename = rule?.renameTo?.trim();
    return {
      id,
      defaultTitle: entry.defaultTitle,
      outputTitle: rename && rename.length > 0 ? rename : entry.defaultTitle,
      included,
    };
  });
}

export function getSubStateOrderKey(node: SubStateNode): string {
  switch (node.kind) {
    case 'camera':
      return 'CAM';
    case 'dialogue':
      return 'DIALOGUE';
    case 'foley':
    case 'score':
      return 'AUDIO';
    case 'onscreen_text':
      return 'TEXT';
    case 'timestamp':
      return 'TIMESTAMP';
    default:
      return node.tag?.trim().toUpperCase() || 'ACT';
  }
}

export function resolveSubStateOrderKeys(
  doc: AuteurDocument,
  options: Partial<Pick<DeterministicExportOptions, 'subStateOrder'>> = {}
): string[] {
  const beats = doc.execution?.beats ?? [];
  const detected: string[] = [];
  const detectedSet = new Set<string>();

  for (const beat of beats) {
    for (const node of beat.subStates) {
      if (node.kind === 'timestamp') continue;
      const key = getSubStateOrderKey(node);
      if (!detectedSet.has(key)) {
        detectedSet.add(key);
        detected.push(key);
      }
    }
  }

  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const rawKey of options.subStateOrder ?? []) {
    const key = rawKey.trim().toUpperCase();
    if (!key || seen.has(key) || !detectedSet.has(key)) continue;
    seen.add(key);
    ordered.push(key);
  }
  for (const key of detected) {
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(key);
    }
  }
  return ordered;
}

export function resolveDocumentBlockPipeline(
  doc: AuteurDocument,
  options: Pick<DeterministicExportOptions, 'blockOrder' | 'blockRules'>
): ResolvedExportBlock[] {
  const bySourceName = new Map<
    string,
    {kind: MacroBlockKind; isExecution: boolean; stagingBlock: StagingBlock | null}
  >();
  const docOrder: string[] = [];

  for (const block of doc.stagingBlocks) {
    const key = block.name.trim().toUpperCase();
    if (!key || bySourceName.has(key)) continue;
    bySourceName.set(key, {
      kind: block.kind,
      isExecution: false,
      stagingBlock: block,
    });
    docOrder.push(key);
  }

  if (doc.execution) {
    const execKey = 'EXECUTION';
    bySourceName.set(execKey, {
      kind: 'EXECUTION',
      isExecution: true,
      stagingBlock: null,
    });
    docOrder.push(execKey);
  }

  const orderedNames: string[] = [];
  const seen = new Set<string>();

  for (const rawName of options.blockOrder) {
    const key = rawName.trim().toUpperCase();
    if (!key || seen.has(key) || !bySourceName.has(key)) continue;
    seen.add(key);
    orderedNames.push(key);
  }

  for (const key of docOrder) {
    if (!seen.has(key)) {
      seen.add(key);
      orderedNames.push(key);
    }
  }

  const execRule = options.blockRules['EXECUTION'];
  const executionIncluded = execRule?.included ?? true;

  return orderedNames.map((sourceName) => {
    const entry = bySourceName.get(sourceName)!;
    const rule = options.blockRules[sourceName];
    const defaultIncluded = sourceName === 'LOGIC' ? false : true;
    const included = typeof rule?.included === 'boolean' ? rule.included : defaultIncluded;
    const rawRename = rule?.renameTo?.trim();
    const outputHeader =
      rawRename && rawRename.length > 0
        ? rawRename
        : entry.isExecution && doc.execution
          ? doc.execution.headerName
          : entry.stagingBlock?.name ?? sourceName;
    const mergeIntoExecution =
      !entry.isExecution && executionIncluded && Boolean(rule?.mergeIntoExecution);

    return {
      sourceName,
      outputHeader,
      kind: entry.kind,
      included,
      mergeIntoExecution,
      isExecution: entry.isExecution,
      stagingBlock: entry.stagingBlock,
    };
  });
}

interface CharacterDescriptorEntry {
  name: string;
  descriptor: string;
}

interface TransformContext {
  options: DeterministicExportOptions;
  tokenMap: Map<string, string>;
  tokenRegex: RegExp | null;
  refNameMap: Map<string, string>;
  characterDescriptors: CharacterDescriptorEntry[];
  excludedTagSet: Set<string>;
  resolvedSubsections: ResolvedExecutionSubsection[];
}

function extractCharacterDescriptors(
  doc: AuteurDocument,
  characters: readonly CharacterBinding[],
  refNameMap: ReadonlyMap<string, string>
): CharacterDescriptorEntry[] {
  const byNameLower = new Map<string, CharacterDescriptorEntry>();

  const registerDescriptor = (rawName: string, rawDesc: string) => {
    const name = rawName.trim();
    const desc = normalizeWhitespace(rawDesc);
    if (!name || !desc) return;
    const key = name.toLowerCase();
    if (!byNameLower.has(key)) {
      byNameLower.set(key, {name, descriptor: desc});
    }
  };

  const resolveRefsInDesc = (text: string): string => {
    let out = text.replace(REFERENCE_ANNOTATION_REGEX, '').replace(VOICE_ANNOTATION_REGEX, '');
    out = out.replace(ANY_AT_REF_REGEX, (_full, handle: string) => {
      const bound = refNameMap.get(`@${handle.toLowerCase()}`);
      return bound ?? handle.replace(/[_-]+/g, ' ');
    });
    return normalizeWhitespace(out);
  };

  // 1. Check [CHARACTERS] blocks for `@ref as Name: description` or `Name — description`
  for (const block of doc.stagingBlocks) {
    if (block.kind !== 'CHARACTERS') continue;
    for (const rawLine of block.lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const resolved = resolveRefsInDesc(
        trimmed.replace(CHARACTER_AS_DECLARATION_REGEX, (_full, _ref, name: string) => name.trim())
      );
      const splitMatch = /^([A-Za-z0-9 _-]+?)(?:\s*[:—–-]\s+|\s+(?:in|wearing)\s+)(.+)$/i.exec(
        resolved
      );
      if (splitMatch) {
        const candidateName = splitMatch[1].trim();
        const isBound =
          characters.some((c) => c.name.toLowerCase() === candidateName.toLowerCase()) ||
          /^[A-Z]/.test(candidateName);
        if (isBound) {
          registerDescriptor(candidateName, resolved);
        }
      }
    }
  }

  // 2. Check [AESTHETIC] Wardrobe / Characters / Appearance rows (`Name in ...` / `Name: ...`)
  const knownNames = characters.map((c) => c.name).sort((a, b) => b.length - a.length);
  for (const block of doc.stagingBlocks) {
    if (block.kind !== 'AESTHETIC') continue;
    for (const rawLine of block.lines) {
      const parsed = parseAestheticLine(rawLine.trim());
      if (parsed.type !== 'kv' || !CHARACTER_AESTHETIC_KEYS.test(parsed.key)) continue;

      const segments = parsed.value
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);

      for (const seg of segments) {
        const tokenSegs = extractAestheticTokenSegments(seg);
        const rawDesc = tokenSegs.length > 0 ? tokenSegs[0].description : seg;
        const cleanSeg = resolveRefsInDesc(rawDesc);
        if (!cleanSeg) continue;

        let matchedName: string | null = null;
        for (const name of knownNames) {
          const nameRegex = new RegExp(`^${escapeRegex(name)}\\b`, 'i');
          if (nameRegex.test(cleanSeg)) {
            matchedName = name;
            break;
          }
        }
        if (!matchedName) {
          const leadIn = /^([A-Z][A-Za-z0-9_-]+)\s+(?:in|wearing|with)\s+/i.exec(cleanSeg);
          if (leadIn) {
            matchedName = leadIn[1];
          }
        }
        if (matchedName) {
          registerDescriptor(matchedName, cleanSeg);
        }
      }
    }
  }

  return Array.from(byNameLower.values());
}

function buildTransformContext(
  doc: AuteurDocument,
  options: DeterministicExportOptions
): TransformContext {
  const tokens: AestheticToken[] = extractAestheticTokens(doc);
  const tokenMap = new Map<string, string>();
  const sortedTokenNames: string[] = [];

  for (const item of tokens) {
    if (!item.token || !item.description) continue;
    if (!tokenMap.has(item.token)) {
      tokenMap.set(item.token, item.description);
      sortedTokenNames.push(item.token);
    }
  }

  sortedTokenNames.sort((a, b) => b.length - a.length);
  const tokenRegex =
    sortedTokenNames.length > 0
      ? new RegExp(`\\b(${sortedTokenNames.map(escapeRegex).join('|')})\\b`, 'g')
      : null;

  const characters: CharacterBinding[] = extractCharacterBindings(doc);
  const refNameMap = new Map<string, string>();
  for (const ch of characters) {
    refNameMap.set(ch.ref.toLowerCase(), ch.name);
  }

  const characterDescriptors = extractCharacterDescriptors(doc, characters, refNameMap);
  const excludedTagSet = new Set(
    options.excludedSubStateTags.map((tag) => tag.trim().toUpperCase()).filter(Boolean)
  );
  const resolvedSubsections = resolveExecutionSubsections(doc, options);

  return {
    options,
    tokenMap,
    tokenRegex,
    refNameMap,
    characterDescriptors,
    excludedTagSet,
    resolvedSubsections,
  };
}

function applyTokenExpansion(text: string, ctx: TransformContext): string {
  if (!ctx.options.expandAestheticTokens || !ctx.tokenRegex) {
    return text;
  }
  ctx.tokenRegex.lastIndex = 0;
  return text.replace(ctx.tokenRegex, (matched) => ctx.tokenMap.get(matched) ?? matched);
}

function applyReferenceResolution(text: string, ctx: TransformContext): string {
  if (ctx.options.referenceMode !== 'resolve_names') {
    return text;
  }

  let out = text.replace(CHARACTER_AS_DECLARATION_REGEX, (_full, _ref, name: string) =>
    name.trim()
  );
  out = out.replace(REFERENCE_ANNOTATION_REGEX, '');
  out = out.replace(VOICE_ANNOTATION_REGEX, '');
  out = out.replace(ANY_AT_REF_REGEX, (_full, handle: string) => {
    const resolved = ctx.refNameMap.get(`@${handle.toLowerCase()}`);
    if (resolved) return resolved;
    return handle.replace(/[_-]+/g, ' ');
  });

  return normalizeWhitespace(out);
}

function applyTextTransforms(text: string, ctx: TransformContext): string {
  let out = applyTokenExpansion(text, ctx);
  out = applyReferenceResolution(out, ctx);
  return normalizeWhitespace(out);
}

function transformAestheticRowValue(rawValue: string, ctx: TransformContext): string {
  const segments = rawValue
    .split(';')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0);

  if (segments.length === 0) {
    return applyReferenceResolution(rawValue, ctx);
  }

  const transformedSegments = segments.map((seg) => {
    const tokenSegs = extractAestheticTokenSegments(seg);
    if (tokenSegs.length > 0) {
      const desc = tokenSegs[0].description;
      if (ctx.options.expandAestheticTokens) {
        return applyReferenceResolution(desc, ctx);
      }
      const refSuffix =
        ctx.options.referenceMode === 'keep' && tokenSegs[0].reference
          ? ` (reference: ${tokenSegs[0].reference})`
          : '';
      return `${desc} -> ${tokenSegs[0].token}${refSuffix}`;
    }

    const standaloneRefs = extractAestheticStandaloneReferences(seg);
    if (standaloneRefs.length > 0 && ctx.options.referenceMode === 'resolve_names') {
      return applyReferenceResolution(standaloneRefs[0].description, ctx);
    }

    return applyReferenceResolution(seg, ctx);
  });

  return transformedSegments.join('; ');
}

function formatStagingCameraPrefix(line: string, ctx: TransformContext): string {
  const match = /^\[([A-Z0-9 _-]+)\](?:\s+(.*))?$/.exec(line);
  if (!match) {
    return applyTextTransforms(line, ctx);
  }

  const cam = parseCameraTag(match[1].trim(), '');
  if (!cam) {
    return applyTextTransforms(line, ctx);
  }

  const rest = applyTextTransforms(match[2] ?? '', ctx);
  if (ctx.options.cameraFormat === 'expanded_prose') {
    return expandCameraAbbreviations(rest);
  }
  if (ctx.options.cameraFormat === 'keep_slot') {
    const prefix = cam.slot ?? 'CAM';
    return rest.length > 0 ? `${prefix}: ${rest}` : prefix;
  }
  return rest;
}

function renderStagingBlockBody(block: StagingBlock, ctx: TransformContext): string {
  const lines: string[] = [];

  for (const rawLine of block.lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (block.kind === 'AESTHETIC') {
      const parsed = parseAestheticLine(trimmed);
      if (parsed.type === 'kv') {
        const cleanValue = transformAestheticRowValue(parsed.value, ctx);
        if (!cleanValue) continue;
        if (ctx.options.aestheticStyle === 'values_only') {
          lines.push(cleanValue);
        } else if (ctx.options.aestheticStyle === 'markdown_bullets') {
          lines.push(`- ${parsed.key}: ${cleanValue}`);
        } else {
          lines.push(`${parsed.key}: ${cleanValue}`);
        }
      } else {
        const cleanFree = applyReferenceResolution(parsed.raw, ctx);
        if (cleanFree.length > 0) {
          lines.push(
            ctx.options.aestheticStyle === 'markdown_bullets' ? `- ${cleanFree}` : cleanFree
          );
        }
      }
      continue;
    }

    const clean = formatStagingCameraPrefix(trimmed, ctx);
    if (clean.length > 0) {
      lines.push(clean);
    }
  }

  if (ctx.options.headerStyle === 'none') {
    return lines.map((line) => ensureSentenceEnding(line)).join(' ');
  }

  return lines.join('\n');
}

function renderStagingSection(resolved: ResolvedExportBlock, ctx: TransformContext): string {
  if (!resolved.stagingBlock) return '';
  const body = renderStagingBlockBody(resolved.stagingBlock, ctx);
  if (!body) return '';

  const header = formatSectionHeader(resolved.outputHeader, ctx.options.headerStyle, 2);
  if (!header) return body;
  return `${header}\n${body}`;
}

function renderMergedStagingProse(
  mergedBlocks: readonly ResolvedExportBlock[],
  ctx: TransformContext
): string {
  const parts: string[] = [];
  for (const item of mergedBlocks) {
    if (!item.stagingBlock) continue;
    const raw = renderStagingBlockBody(item.stagingBlock, ctx);
    if (!raw) continue;
    const inline = raw
      .split('\n')
      .map((line) => ensureSentenceEnding(line.replace(/^- /, '')))
      .filter(Boolean)
      .join(' ');
    if (inline) parts.push(inline);
  }
  return parts.join(' ');
}

function renderCameraSubState(
  node: SubStateNode,
  link: BeatCameraLink | undefined,
  ctx: TransformContext
): string {
  const {cameraFormat} = ctx.options;
  if (cameraFormat === 'omit') return '';

  const slot = node.camera?.slot ?? null;
  const rawDescriptor = node.camera?.descriptor ?? node.body ?? '';
  const descriptor = applyTextTransforms(rawDescriptor, ctx);

  if (descriptor.length === 0) {
    if (link?.transition === 'RECALL') {
      if (cameraFormat === 'keep_slot' && slot) {
        return `Cut back to ${slot}`;
      }
      return 'Cut back to previous framing';
    }
    return '';
  }

  if (cameraFormat === 'expanded_prose') {
    return expandCameraAbbreviations(descriptor);
  }
  if (cameraFormat === 'keep_slot') {
    const prefix = slot ?? 'CAM';
    return `${prefix}: ${descriptor}`;
  }
  return descriptor;
}

function renderDialogueSubState(node: SubStateNode, ctx: TransformContext): string {
  const {dialogueFormat, noSubtitlesGuard} = ctx.options;
  if (dialogueFormat === 'omit') return '';

  const subtitleSuffix = noSubtitlesGuard ? ' (no subtitles)' : '';

  if (dialogueFormat === 'curly_canonical') {
    return `${applyTextTransforms(node.raw, ctx)}${subtitleSuffix}`;
  }

  const parts = node.dialogue;
  if (!parts) {
    return `${applyTextTransforms(node.body, ctx)}${subtitleSuffix}`;
  }

  const speaker = applyReferenceResolution(parts.speaker, ctx) || parts.speaker;
  const verb = parts.verb ?? 'says';
  const language = parts.language ? ` in ${parts.language}` : '';
  const {extensions, delivery} = parseDialogueModifiers(parts.modifiers);
  const combinedMods = [...extensions, ...delivery].map((m) => applyTextTransforms(m, ctx));
  const modsSuffix = combinedMods.length > 0 ? ` (${combinedMods.join(', ')})` : '';
  const cleanLine = stripOuterQuotes(applyTextTransforms(parts.line, ctx));

  if (dialogueFormat === 'colon_quoted') {
    return `${speaker}${modsSuffix}${language}: "${cleanLine}"${subtitleSuffix}`;
  }

  return `${speaker} ${verb}${language}${modsSuffix}, "${cleanLine}"${subtitleSuffix}`;
}

function lowerFirstForClause(text: string): string {
  if (!text) return text;
  if (/^[A-Z]{2,}/.test(text)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function renderAudioSubState(
  kind: 'foley' | 'score',
  node: SubStateNode,
  ctx: TransformContext
): string {
  const {audioFormat} = ctx.options;
  if (audioFormat === 'omit') return '';

  const cleanBody = applyTextTransforms(node.body, ctx);
  if (!cleanBody) return '';

  if (audioFormat === 'canonical_symbols') {
    return kind === 'foley' ? `<${cleanBody}>` : `(${cleanBody})`;
  }
  if (audioFormat === 'natural_prose') {
    return kind === 'foley'
      ? `Sound of ${lowerFirstForClause(cleanBody)}`
      : `Musical score: ${cleanBody}`;
  }
  return kind === 'foley' ? `SFX: ${cleanBody}` : `Music: ${cleanBody}`;
}

function renderOnScreenTextSubState(node: SubStateNode, ctx: TransformContext): string {
  const {onScreenTextFormat} = ctx.options;
  if (onScreenTextFormat === 'omit') return '';

  const cleanBody = stripOuterQuotes(applyTextTransforms(node.body, ctx));
  if (!cleanBody) return '';

  if (onScreenTextFormat === 'canonical') {
    return `【${cleanBody}】`;
  }
  return `On-screen text: "${cleanBody}"`;
}

function renderSubStateForExport(
  node: SubStateNode,
  link: BeatCameraLink | undefined,
  ctx: TransformContext
): string {
  let rendered = '';

  switch (node.kind) {
    case 'camera':
      rendered = renderCameraSubState(node, link, ctx);
      break;
    case 'dialogue':
      rendered = renderDialogueSubState(node, ctx);
      break;
    case 'foley':
      rendered = renderAudioSubState('foley', node, ctx);
      break;
    case 'score':
      rendered = renderAudioSubState('score', node, ctx);
      break;
    case 'onscreen_text':
      rendered = renderOnScreenTextSubState(node, ctx);
      break;
    case 'timestamp':
      rendered = ctx.options.includeTimestamps ? `[${node.body.trim()}]` : '';
      break;
    default: {
      const upperTag = node.tag?.trim().toUpperCase();
      const rule = upperTag ? ctx.options.inlineTagRules[upperTag] : undefined;
      if (upperTag && (ctx.excludedTagSet.has(upperTag) || rule?.included === false)) {
        rendered = '';
      } else {
        const bodyText = applyTextTransforms(node.body, ctx);
        const tagStyle = rule?.tagStyle ?? 'strip';
        if (!upperTag || tagStyle === 'strip') {
          rendered = bodyText;
        } else if (tagStyle === 'keep_brackets') {
          rendered = bodyText ? `[${upperTag}] ${bodyText}` : `[${upperTag}]`;
        } else {
          const label = rule?.customLabel?.trim() || titleCaseTag(upperTag);
          rendered = bodyText ? `${label}: ${bodyText}` : `${label}:`;
        }
      }
      break;
    }
  }

  if (!rendered) return '';

  if (ctx.options.includeTimestamps && node.timestamp && node.kind !== 'timestamp') {
    return `[${node.timestamp}] ${rendered}`;
  }

  return rendered;
}

function classifyDimensionBucket(node: SubStateNode, ctx: TransformContext): string {
  switch (node.kind) {
    case 'dialogue':
      return 'dialogue';
    case 'foley':
    case 'score':
      return 'audio';
    case 'onscreen_text':
      return 'text';
    default: {
      const upperTag = node.tag?.trim().toUpperCase();
      if (upperTag && ctx.options.inlineTagRules[upperTag]?.subsectionTarget === 'own_section') {
        return `tag:${upperTag}`;
      }
      return 'visuals';
    }
  }
}

function orderBeatSubStates(
  subStates: readonly SubStateNode[],
  subStateOrder: readonly string[]
): SubStateNode[] {
  if (subStateOrder.length === 0 || subStates.length <= 1) {
    return [...subStates];
  }
  const rankMap = new Map<string, number>();
  subStateOrder.forEach((rawKey, idx) => {
    const key = rawKey.trim().toUpperCase();
    if (key && !rankMap.has(key)) {
      rankMap.set(key, idx);
    }
  });
  const fallbackRank = rankMap.size + 1;

  return subStates
    .map((node, originalIdx) => ({
      node,
      originalIdx,
      rank:
        node.kind === 'timestamp'
          ? -1
          : (rankMap.get(getSubStateOrderKey(node)) ?? fallbackRank),
    }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.originalIdx - b.originalIdx))
    .map((entry) => entry.node);
}

interface ExportExecutionItem {
  itemNumber: number;
  beatIndex: number;
  timestamp?: string;
  combinedSegments: string[];
  bucketSegments: Record<string, string[]>;
}

function mergeTimestampRange(timestamps: readonly string[]): string | undefined {
  const nonEmpty = timestamps.map((t) => t.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return undefined;
  if (nonEmpty.length === 1) return nonEmpty[0];

  const first = nonEmpty[0];
  const last = nonEmpty[nonEmpty.length - 1];
  const firstMatch = TIMESTAMP_RANGE_SPLIT_REGEX.exec(first);
  const lastMatch = TIMESTAMP_RANGE_SPLIT_REGEX.exec(last);
  if (firstMatch && lastMatch) {
    return `${firstMatch[1].trim()} - ${lastMatch[2].trim()}`;
  }
  return first;
}

function pushToBucket(
  buckets: Record<string, string[]>,
  bucketId: string,
  value: string
): void {
  if (!buckets[bucketId]) {
    buckets[bucketId] = [];
  }
  buckets[bucketId].push(value);
}

function buildExecutionItems(
  beats: readonly ExecutionBeat[],
  beatLinks: readonly BeatCameraLink[],
  ctx: TransformContext,
  forceBeatGrouping = false
): ExportExecutionItem[] {
  if (beats.length === 0) return [];

  const useShotGrouping = !forceBeatGrouping && ctx.options.layout === 'shot_list';

  if (!useShotGrouping) {
    return beats
      .map((beat, idx) => {
        const link = beatLinks[idx];
        const combinedSegments: string[] = [];
        const bucketSegments: Record<string, string[]> = {};
        const orderedNodes = orderBeatSubStates(beat.subStates, ctx.options.subStateOrder);

        for (const node of orderedNodes) {
          const rendered = renderSubStateForExport(node, link, ctx);
          if (!rendered) continue;
          combinedSegments.push(rendered);
          pushToBucket(bucketSegments, classifyDimensionBucket(node, ctx), rendered);
        }

        return {
          itemNumber: idx + 1,
          beatIndex: beat.index,
          timestamp: beat.timestamp,
          combinedSegments,
          bucketSegments,
        };
      })
      .filter((item) => item.combinedSegments.length > 0);
  }

  interface ShotAccumulator {
    shotNumber: number;
    firstBeatIndex: number;
    timestamps: string[];
    combinedSegments: string[];
    bucketSegments: Record<string, string[]>;
  }

  const groups: ShotAccumulator[] = [];
  let current: ShotAccumulator | null = null;

  beats.forEach((beat, idx) => {
    const link = beatLinks[idx];
    if (!current || link?.isCutFromPrevious) {
      current = {
        shotNumber: groups.length + 1,
        firstBeatIndex: beat.index,
        timestamps: [],
        combinedSegments: [],
        bucketSegments: {},
      };
      groups.push(current);
    }

    if (beat.timestamp) {
      current.timestamps.push(beat.timestamp);
    }

    const orderedNodes = orderBeatSubStates(beat.subStates, ctx.options.subStateOrder);
    for (const node of orderedNodes) {
      const rendered = renderSubStateForExport(node, link, ctx);
      if (!rendered) continue;
      current.combinedSegments.push(rendered);
      pushToBucket(current.bucketSegments, classifyDimensionBucket(node, ctx), rendered);
    }
  });

  return groups
    .filter((group) => group.combinedSegments.length > 0)
    .map((group, idx) => ({
      itemNumber: idx + 1,
      beatIndex: group.firstBeatIndex,
      timestamp: mergeTimestampRange(group.timestamps),
      combinedSegments: group.combinedSegments,
      bucketSegments: group.bucketSegments,
    }));
}

function formatNumberingPrefix(
  item: Pick<ExportExecutionItem, 'itemNumber' | 'beatIndex' | 'timestamp'>,
  ctx: TransformContext,
  forSubsection = false
): string {
  const {numberingStyle, includeTimestamps, layout} = ctx.options;
  const ts = includeTimestamps && item.timestamp ? `[${item.timestamp}]` : '';

  let num = '';
  switch (numberingStyle) {
    case 'decimal':
      num = `${item.itemNumber}.`;
      break;
    case 'state_id':
      num = `S${item.beatIndex}`;
      break;
    case 'shot':
      num = `Shot ${item.itemNumber}`;
      break;
    case 'none':
      num = '';
      break;
  }

  if (num && ts) {
    if (numberingStyle === 'shot' && !forSubsection) {
      return `${num} (${item.timestamp}):`;
    }
    return `${num} ${ts}`;
  }
  if (num) {
    if (numberingStyle === 'shot' && !forSubsection && layout === 'shot_list') {
      return `${num}:`;
    }
    return numberingStyle === 'decimal' ? num : `${num}:`;
  }
  if (ts) {
    return ts;
  }
  return '';
}

function joinSegments(segments: readonly string[], layout: PromptExportLayout): string {
  if (segments.length === 0) return '';
  if (layout === 'tagless') {
    return segments.join(' -> ');
  }
  return segments.map((seg) => ensureSentenceEnding(seg)).join(' ');
}

function computeCharacterCarryoverNote(text: string, ctx: TransformContext): string {
  if (!ctx.options.repeatCharacterDescriptors || ctx.characterDescriptors.length === 0) {
    return '';
  }

  const missingDescriptors: string[] = [];
  for (const entry of ctx.characterDescriptors) {
    const nameRegex = new RegExp(`\\b${escapeRegex(entry.name)}\\b`, 'i');
    if (!nameRegex.test(text)) continue;

    // Skip if full descriptor is already present in this shot/clip text
    if (text.toLowerCase().includes(entry.descriptor.toLowerCase())) continue;
    missingDescriptors.push(entry.descriptor);
  }

  if (missingDescriptors.length === 0) return '';
  return `Cast look: ${missingDescriptors.join('; ')}.`;
}

function renderExecutionItemsBody(
  items: readonly ExportExecutionItem[],
  mergedStagingProse: string,
  ctx: TransformContext
): string {
  if (items.length === 0 && !mergedStagingProse) return '';

  const {layout, dimensionMode} = ctx.options;

  if (dimensionMode === 'separated_subsections') {
    const subSections = ctx.resolvedSubsections
      .filter((sec) => sec.included)
      .map((sec) => ({
        id: sec.id,
        title: sec.outputTitle,
        lines: [] as string[],
      }));
    const sectionMap = new Map(subSections.map((sec) => [sec.id, sec]));

    for (const item of items) {
      const prefix = formatNumberingPrefix(item, ctx, true);
      const formatLine = (segs: readonly string[]): string => {
        const body = joinSegments(segs, layout);
        if (!body) return '';
        return prefix ? `${prefix} ${body}` : body;
      };

      for (const sec of subSections) {
        const segs = item.bucketSegments[sec.id] ?? [];
        const line = formatLine(segs);
        if (!line) continue;

        if (sec.id === 'visuals') {
          const castLook = computeCharacterCarryoverNote(item.combinedSegments.join(' '), ctx);
          sec.lines.push(castLook ? `${line} (${castLook})` : line);
        } else {
          sec.lines.push(line);
        }
      }
    }

    const effectiveSubHeaderStyle: PromptSectionHeaderStyle =
      ctx.options.executionSubHeaderStyle === 'inherit'
        ? ctx.options.headerStyle
        : ctx.options.executionSubHeaderStyle;

    const renderedSubSections = subSections
      .filter((sec) => sec.lines.length > 0)
      .map((sec) => {
        if (ctx.options.executionSubHeaderStyle === 'none') {
          return sec.lines.join('\n');
        }
        const subHeader = formatSectionHeader(sec.title, effectiveSubHeaderStyle, 3);
        return subHeader ? `${subHeader}\n${sec.lines.join('\n')}` : sec.lines.join('\n');
      });

    void sectionMap;

    const parts: string[] = [];
    if (mergedStagingProse) {
      parts.push(
        ctx.options.headerStyle === 'none'
          ? mergedStagingProse
          : `Opening: ${mergedStagingProse}`
      );
    }
    if (renderedSubSections.length > 0) {
      parts.push(renderedSubSections.join('\n\n'));
    }
    return parts.join('\n\n');
  }

  // Combined dimension mode
  if (layout === 'prose_paragraph') {
    const sentences = items
      .map((item) => {
        const body = joinSegments(item.combinedSegments, layout);
        if (!body) return '';
        const prefix = formatNumberingPrefix(item, ctx, false);
        const castLook = computeCharacterCarryoverNote(body, ctx);
        const combinedLine = prefix ? `${prefix} ${body}` : body;
        return castLook ? `${combinedLine} ${castLook}` : combinedLine;
      })
      .filter(Boolean);

    const execParagraph = sentences.join(' ');
    if (mergedStagingProse && execParagraph) {
      return `${mergedStagingProse} ${execParagraph}`;
    }
    return mergedStagingProse || execParagraph;
  }

  const lines = items
    .map((item) => {
      const body = joinSegments(item.combinedSegments, layout);
      if (!body) return '';
      const prefix = formatNumberingPrefix(item, ctx, false);
      const castLook = computeCharacterCarryoverNote(body, ctx);
      const line = prefix ? `${prefix} ${body}` : body;
      return castLook ? `${line} ${castLook}` : line;
    })
    .filter(Boolean);

  if (mergedStagingProse) {
    const openingPrefix =
      layout === 'tagless' || ctx.options.headerStyle === 'none'
        ? mergedStagingProse
        : `Opening: ${mergedStagingProse}`;
    return [openingPrefix, ...lines].join('\n');
  }

  return lines.join('\n');
}

function wrapWithPrefixSuffix(body: string, prefixText: string, suffixText: string): string {
  const parts: string[] = [];
  const cleanPrefix = prefixText.trim();
  const cleanBody = body.trim();
  const cleanSuffix = suffixText.trim();
  if (cleanPrefix) parts.push(cleanPrefix);
  if (cleanBody) parts.push(cleanBody);
  if (cleanSuffix) parts.push(cleanSuffix);
  return parts.join('\n\n');
}

export function computePromptExportStats(
  text: string,
  shotCount = 0,
  hasDialogue = false,
  hasTimestamps = false
): PromptExportStats {
  const trimmed = text.trim();
  const chars = trimmed.length;
  const words = chars === 0 ? 0 : trimmed.split(/\s+/).filter(Boolean).length;
  const approxTokens = chars === 0 ? 0 : Math.ceil(chars / 4);

  return {
    chars,
    words,
    approxTokens,
    shotCount,
    hasDialogue,
    hasTimestamps,
  };
}

function countDocumentShots(beatLinks: readonly BeatCameraLink[]): number {
  if (beatLinks.length === 0) return 0;
  let count = 1;
  for (let i = 1; i < beatLinks.length; i += 1) {
    if (beatLinks[i]?.isCutFromPrevious) {
      count += 1;
    }
  }
  return count;
}

export function exportPromptDeterministic(
  rawText: string,
  partialOptions?: Partial<DeterministicExportOptions>
): DeterministicExportResult {
  const options: DeterministicExportOptions = {
    ...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS,
    ...partialOptions,
    blockOrder: partialOptions?.blockOrder
      ? [...partialOptions.blockOrder]
      : [...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS.blockOrder],
    blockRules: partialOptions?.blockRules
      ? {...partialOptions.blockRules}
      : {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS.blockRules},
    executionSectionOrder: partialOptions?.executionSectionOrder
      ? [...partialOptions.executionSectionOrder]
      : [...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS.executionSectionOrder],
    executionSectionRules: partialOptions?.executionSectionRules
      ? {...partialOptions.executionSectionRules}
      : {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS.executionSectionRules},
    subStateOrder: partialOptions?.subStateOrder
      ? [...partialOptions.subStateOrder]
      : [...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS.subStateOrder],
    inlineTagRules: partialOptions?.inlineTagRules
      ? {...partialOptions.inlineTagRules}
      : {...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS.inlineTagRules},
    excludedSubStateTags: partialOptions?.excludedSubStateTags
      ? [...partialOptions.excludedSubStateTags]
      : [...DEFAULT_DETERMINISTIC_EXPORT_OPTIONS.excludedSubStateTags],
  };

  const doc = parseAuteurScript(rawText);
  const {beatLinks} = extractCameraContinuity(doc);
  const shotCount = countDocumentShots(beatLinks);
  const hasDialogue =
    doc.execution?.beats.some((beat) =>
      beat.subStates.some((subState) => subState.kind === 'dialogue')
    ) ?? false;
  const hasTimestamps =
    doc.execution?.beats.some(
      (beat) =>
        Boolean(beat.timestamp) ||
        beat.subStates.some(
          (subState) => Boolean(subState.timestamp) || subState.kind === 'timestamp'
        )
    ) ?? false;

  if (doc.raw.trim().length === 0) {
    return {
      text: '',
      stats: computePromptExportStats('', shotCount, hasDialogue, hasTimestamps),
      clips: [],
    };
  }

  const ctx = buildTransformContext(doc, options);
  const pipeline = resolveDocumentBlockPipeline(doc, options);
  const includedPipeline = pipeline.filter((b) => b.included);
  const mergedStagingBlocks = includedPipeline.filter((b) => b.mergeIntoExecution);
  const mergedStagingProse = renderMergedStagingProse(mergedStagingBlocks, ctx);

  const beats = doc.execution?.beats ?? [];

  // Single-document mode (Case 1, 2, 3, 5, 6, 7)
  if (options.splitMode === 'single_document' || beats.length === 0) {
    const items = buildExecutionItems(beats, beatLinks, ctx);
    const renderedSections: Array<{isParagraph: boolean; text: string}> = [];

    for (const block of includedPipeline) {
      if (block.mergeIntoExecution) continue;

      if (block.isExecution) {
        const execBody = renderExecutionItemsBody(items, mergedStagingProse, ctx);
        if (!execBody) continue;
        const header = formatSectionHeader(block.outputHeader, options.headerStyle, 2);
        renderedSections.push({
          isParagraph: !header && options.layout === 'prose_paragraph',
          text: header ? `${header}\n${execBody}` : execBody,
        });
      } else {
        const sectionText = renderStagingSection(block, ctx);
        if (!sectionText) continue;
        renderedSections.push({
          isParagraph: options.headerStyle === 'none',
          text: sectionText,
        });
      }
    }

    let assembled = '';
    if (
      options.headerStyle === 'none' &&
      options.layout === 'prose_paragraph' &&
      options.dimensionMode === 'combined'
    ) {
      assembled = renderedSections.map((s) => s.text).join(' ');
    } else {
      assembled = renderedSections.map((s) => s.text).join('\n\n');
    }

    const finalBody = wrapWithPrefixSuffix(assembled, options.prefixText, options.suffixText);
    const clips: PromptExportClip[] = finalBody
      ? [
          {
            index: 1,
            label: 'Prompt',
            text: finalBody,
          },
        ]
      : [];

    return {
      text: finalBody,
      stats: computePromptExportStats(finalBody, shotCount, hasDialogue, hasTimestamps),
      clips,
    };
  }

  // Per-clip split mode (Case 4: per_shot or per_beat)
  const groupedItems =
    options.splitMode === 'per_shot'
      ? buildExecutionItems(
          beats,
          beatLinks,
          {...ctx, options: {...options, layout: 'shot_list'}},
          false
        )
      : buildExecutionItems(beats, beatLinks, ctx, true);

  const execBlock = includedPipeline.find((b) => b.isExecution);
  const clipSections: PromptExportClip[] = groupedItems.map((item, idx) => {
    const parts: string[] = [];
    const leadMerged = idx === 0 ? mergedStagingProse : '';

    for (const block of includedPipeline) {
      if (block.mergeIntoExecution) continue;

      if (block.isExecution) {
        const singleExecBody = renderExecutionItemsBody([item], leadMerged, ctx);
        if (!singleExecBody) continue;
        const header = formatSectionHeader(block.outputHeader, options.headerStyle, 2);
        parts.push(header ? `${header}\n${singleExecBody}` : singleExecBody);
      } else if (options.repeatStagingPerClip || idx === 0) {
        const sectionText = renderStagingSection(block, ctx);
        if (sectionText) parts.push(sectionText);
      }
    }

    const joinedBody =
      options.headerStyle === 'none' &&
      options.layout === 'prose_paragraph' &&
      options.dimensionMode === 'combined'
        ? parts.join(' ')
        : parts.join('\n\n');

    const wrappedClip = wrapWithPrefixSuffix(joinedBody, options.prefixText, options.suffixText);
    const clipLabel =
      options.splitMode === 'per_shot'
        ? `Clip ${idx + 1}`
        : `Clip ${idx + 1} (S${item.beatIndex})`;

    return {
      index: idx + 1,
      label: clipLabel,
      ...(item.timestamp ? {timestamp: item.timestamp} : {}),
      text: wrappedClip,
    };
  });

  // Handle edge case where EXECUTION was excluded in per_shot/per_beat mode
  const nonEmptyClips = execBlock
    ? clipSections.filter((c) => c.text.length > 0)
    : [];

  const fullText =
    nonEmptyClips.length <= 1
      ? (nonEmptyClips[0]?.text ?? '')
      : nonEmptyClips
          .map((clip) => {
            const ts = options.includeTimestamps && clip.timestamp ? ` (${clip.timestamp})` : '';
            const clipBanner =
              options.headerStyle === 'markdown'
                ? `### ${clip.label}${ts}`
                : `[${clip.label}${ts}]`;
            return `${clipBanner}\n${clip.text}`;
          })
          .join('\n\n---\n\n');

  return {
    text: fullText,
    stats: computePromptExportStats(fullText, shotCount, hasDialogue, hasTimestamps),
    clips: nonEmptyClips,
  };
}
