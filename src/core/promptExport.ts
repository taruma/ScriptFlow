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
  StagingBlock,
  SubStateNode,
} from './types.ts';

export type PromptExportPresetId =
  | 'narrative_prose'
  | 'multi_shot'
  | 'timecoded_av'
  | 'visual_only'
  | 'compact_tagless';

export type PromptExportLayout =
  | 'prose_paragraph'
  | 'prose_beats'
  | 'shot_list'
  | 'timecoded'
  | 'tagless';

export type PromptStagingMode = 'inline_prose' | 'labeled_header' | 'execution_only';
export type PromptDialogueFormat = 'quoted_prose' | 'colon_quoted' | 'curly_canonical' | 'omit';
export type PromptCameraFormat = 'expanded_prose' | 'compact_label' | 'keep_slot' | 'omit';
export type PromptAudioFormat = 'labeled_sfx' | 'natural_prose' | 'canonical_symbols' | 'omit';
export type PromptOnScreenTextFormat = 'labeled' | 'canonical' | 'omit';
export type PromptReferenceMode = 'resolve_names' | 'keep';

export interface DeterministicExportOptions {
  layout: PromptExportLayout;
  stagingMode: PromptStagingMode;
  includeIntent: boolean;
  dialogueFormat: PromptDialogueFormat;
  noSubtitlesGuard: boolean;
  cameraFormat: PromptCameraFormat;
  audioFormat: PromptAudioFormat;
  onScreenTextFormat: PromptOnScreenTextFormat;
  referenceMode: PromptReferenceMode;
  expandAestheticTokens: boolean;
  includeTimestamps: boolean;
}

export interface PromptExportPreset {
  id: PromptExportPresetId;
  label: string;
  description: string;
  options: DeterministicExportOptions;
}

export interface PromptExportStats {
  chars: number;
  words: number;
  approxTokens: number;
  shotCount: number;
  hasDialogue: boolean;
  hasTimestamps: boolean;
}

export interface DeterministicExportResult {
  text: string;
  stats: PromptExportStats;
}

export const DETERMINISTIC_EXPORT_PRESETS: readonly PromptExportPreset[] = [
  {
    id: 'narrative_prose',
    label: 'Narrative Prose',
    description: 'Flowing paragraph prose with expanded shot terms and quoted dialogue',
    options: {
      layout: 'prose_paragraph',
      stagingMode: 'inline_prose',
      includeIntent: false,
      dialogueFormat: 'quoted_prose',
      noSubtitlesGuard: false,
      cameraFormat: 'expanded_prose',
      audioFormat: 'labeled_sfx',
      onScreenTextFormat: 'labeled',
      referenceMode: 'resolve_names',
      expandAestheticTokens: true,
      includeTimestamps: false,
    },
  },
  {
    id: 'multi_shot',
    label: 'Multi-Shot List',
    description: 'Grouped Shot 1 / Shot 2 cuts with camera and staging context',
    options: {
      layout: 'shot_list',
      stagingMode: 'labeled_header',
      includeIntent: false,
      dialogueFormat: 'quoted_prose',
      noSubtitlesGuard: false,
      cameraFormat: 'expanded_prose',
      audioFormat: 'labeled_sfx',
      onScreenTextFormat: 'labeled',
      referenceMode: 'resolve_names',
      expandAestheticTokens: true,
      includeTimestamps: true,
    },
  },
  {
    id: 'timecoded_av',
    label: 'Timecoded A/V',
    description: 'Timestamp-anchored lines with speaker-colon dialogue and SFX labels',
    options: {
      layout: 'timecoded',
      stagingMode: 'labeled_header',
      includeIntent: false,
      dialogueFormat: 'colon_quoted',
      noSubtitlesGuard: false,
      cameraFormat: 'compact_label',
      audioFormat: 'labeled_sfx',
      onScreenTextFormat: 'labeled',
      referenceMode: 'keep',
      expandAestheticTokens: true,
      includeTimestamps: true,
    },
  },
  {
    id: 'visual_only',
    label: 'Visual-Only Prose',
    description: 'Pure silent visual prose with dialogue, SFX, and on-screen text removed',
    options: {
      layout: 'prose_paragraph',
      stagingMode: 'inline_prose',
      includeIntent: false,
      dialogueFormat: 'omit',
      noSubtitlesGuard: false,
      cameraFormat: 'expanded_prose',
      audioFormat: 'omit',
      onScreenTextFormat: 'omit',
      referenceMode: 'resolve_names',
      expandAestheticTokens: true,
      includeTimestamps: false,
    },
  },
  {
    id: 'compact_tagless',
    label: 'Compact Tagless',
    description: 'Strips [TAG] brackets while keeping canonical -> flow and symbols',
    options: {
      layout: 'tagless',
      stagingMode: 'labeled_header',
      includeIntent: true,
      dialogueFormat: 'curly_canonical',
      noSubtitlesGuard: false,
      cameraFormat: 'compact_label',
      audioFormat: 'canonical_symbols',
      onScreenTextFormat: 'canonical',
      referenceMode: 'keep',
      expandAestheticTokens: false,
      includeTimestamps: true,
    },
  },
] as const;

export const DEFAULT_DETERMINISTIC_EXPORT_OPTIONS: DeterministicExportOptions = {
  ...DETERMINISTIC_EXPORT_PRESETS[0].options,
};

export function getDeterministicExportPreset(id: PromptExportPresetId): PromptExportPreset {
  return (
    DETERMINISTIC_EXPORT_PRESETS.find((preset) => preset.id === id) ??
    DETERMINISTIC_EXPORT_PRESETS[0]
  );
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
      // Mid-sentence expansions stay lowercase unless preceded by sentence boundary
      const before = full.slice(0, offset).trimEnd();
      if (before.length > 0 && !/[.:;!?]$/.test(before)) {
        return expanded.charAt(0).toLowerCase() + expanded.slice(1);
      }
    }
    return expanded;
  });
}

interface TransformContext {
  options: DeterministicExportOptions;
  tokenMap: Map<string, string>;
  tokenRegex: RegExp | null;
  refNameMap: Map<string, string>;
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

  return {
    options,
    tokenMap,
    tokenRegex,
    refNameMap,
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

function renderStagingBlockText(block: StagingBlock, ctx: TransformContext): string {
  const lines: string[] = [];

  for (const rawLine of block.lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (block.kind === 'AESTHETIC') {
      const parsed = parseAestheticLine(trimmed);
      if (parsed.type === 'kv') {
        const cleanValue = transformAestheticRowValue(parsed.value, ctx);
        if (cleanValue.length > 0) {
          lines.push(`${parsed.key}: ${cleanValue}`);
        } else {
          lines.push(`${parsed.key}:`);
        }
      } else {
        const cleanFree = applyReferenceResolution(parsed.raw, ctx);
        if (cleanFree.length > 0) lines.push(cleanFree);
      }
      continue;
    }

    const clean = formatStagingCameraPrefix(trimmed, ctx);
    if (clean.length > 0) {
      lines.push(clean);
    }
  }

  return lines.join('\n');
}

function buildStagingOutput(doc: AuteurDocument, ctx: TransformContext): string {
  if (ctx.options.stagingMode === 'execution_only') {
    return '';
  }

  const includedBlocks = doc.stagingBlocks.filter((block) => {
    if (block.kind === 'INTENT' && !ctx.options.includeIntent) {
      return false;
    }
    return true;
  });

  if (includedBlocks.length === 0) {
    return '';
  }

  if (ctx.options.stagingMode === 'labeled_header') {
    const renderedBlocks = includedBlocks
      .map((block) => {
        const body = renderStagingBlockText(block, ctx);
        if (!body) return '';
        return `[${block.name}]\n${body}`;
      })
      .filter((entry) => entry.length > 0);
    return renderedBlocks.join('\n\n');
  }

  // inline_prose: collapse Staging into concise natural sentences
  const proseParts: string[] = [];
  for (const block of includedBlocks) {
    const body = renderStagingBlockText(block, ctx);
    if (!body) continue;

    if (block.kind === 'AESTHETIC') {
      const clauses = body
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      if (clauses.length > 0) {
        proseParts.push(ensureSentenceEnding(clauses.join('. ')));
      }
    } else {
      const sentences = body
        .split('\n')
        .map((line) => ensureSentenceEnding(line))
        .filter((line) => line.length > 0);
      if (sentences.length > 0) {
        proseParts.push(sentences.join(' '));
      }
    }
  }

  return proseParts.join(' ');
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
    // Bare HOLD or empty [CAM] is omitted so prose doesn't repeat stale tags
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
    default:
      rendered = applyTextTransforms(node.body, ctx);
      break;
  }

  if (!rendered) return '';

  if (ctx.options.includeTimestamps && node.timestamp && node.kind !== 'timestamp') {
    return `[${node.timestamp}] ${rendered}`;
  }

  return rendered;
}

function renderBeatSegments(
  beat: ExecutionBeat,
  link: BeatCameraLink | undefined,
  ctx: TransformContext
): string[] {
  return beat.subStates
    .map((node) => renderSubStateForExport(node, link, ctx))
    .filter((segment) => segment.length > 0);
}

function joinBeatAsProse(segments: readonly string[]): string {
  if (segments.length === 0) return '';
  return segments.map((seg) => ensureSentenceEnding(seg)).join(' ');
}

function buildExecutionOutput(
  doc: AuteurDocument,
  beatLinks: readonly BeatCameraLink[],
  ctx: TransformContext
): string {
  const beats = doc.execution?.beats ?? [];
  if (beats.length === 0) return '';

  const {layout, includeTimestamps} = ctx.options;

  if (layout === 'tagless') {
    const lines = beats
      .map((beat, idx) => {
        const segments = renderBeatSegments(beat, beatLinks[idx], ctx);
        if (segments.length === 0) return '';
        const body = segments.join(' -> ');
        if (includeTimestamps && beat.timestamp) {
          return `[${beat.timestamp}] ${body}`;
        }
        return body;
      })
      .filter((line) => line.length > 0);
    return lines.join('\n');
  }

  if (layout === 'timecoded') {
    const lines = beats
      .map((beat, idx) => {
        const segments = renderBeatSegments(beat, beatLinks[idx], ctx);
        if (segments.length === 0) return '';
        const prose = joinBeatAsProse(segments);
        if (includeTimestamps && beat.timestamp) {
          return `[${beat.timestamp}] ${prose}`;
        }
        return prose;
      })
      .filter((line) => line.length > 0);
    return lines.join('\n');
  }

  if (layout === 'prose_beats') {
    const lines = beats
      .map((beat, idx) => {
        const segments = renderBeatSegments(beat, beatLinks[idx], ctx);
        if (segments.length === 0) return '';
        const prose = joinBeatAsProse(segments);
        if (includeTimestamps && beat.timestamp) {
          return `[${beat.timestamp}] ${prose}`;
        }
        return prose;
      })
      .filter((line) => line.length > 0);
    return lines.join('\n');
  }

  if (layout === 'shot_list') {
    interface ShotGroup {
      shotNumber: number;
      timestamps: string[];
      proseParts: string[];
    }

    const groups: ShotGroup[] = [];
    let currentGroup: ShotGroup | null = null;

    beats.forEach((beat, idx) => {
      const link = beatLinks[idx];
      const segments = renderBeatSegments(beat, link, ctx);
      const prose = joinBeatAsProse(segments);

      if (!currentGroup || link?.isCutFromPrevious) {
        currentGroup = {
          shotNumber: groups.length + 1,
          timestamps: [],
          proseParts: [],
        };
        groups.push(currentGroup);
      }

      if (includeTimestamps && beat.timestamp) {
        currentGroup.timestamps.push(beat.timestamp);
      }
      if (prose.length > 0) {
        currentGroup.proseParts.push(prose);
      }
    });

    const lines = groups
      .filter((group) => group.proseParts.length > 0)
      .map((group) => {
        const tsLabel =
          includeTimestamps && group.timestamps.length > 0
            ? ` (${group.timestamps[0]})`
            : '';
        return `Shot ${group.shotNumber}${tsLabel}: ${group.proseParts.join(' ')}`;
      });

    return lines.join('\n');
  }

  // prose_paragraph
  const sentences = beats
    .map((beat, idx) => {
      const segments = renderBeatSegments(beat, beatLinks[idx], ctx);
      if (segments.length === 0) return '';
      const prose = joinBeatAsProse(segments);
      if (includeTimestamps && beat.timestamp) {
        return `[${beat.timestamp}] ${prose}`;
      }
      return prose;
    })
    .filter((line) => line.length > 0);

  return sentences.join(' ');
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
        beat.subStates.some((subState) => Boolean(subState.timestamp) || subState.kind === 'timestamp')
    ) ?? false;

  if (doc.raw.trim().length === 0) {
    return {
      text: '',
      stats: computePromptExportStats('', shotCount, hasDialogue, hasTimestamps),
    };
  }

  const ctx = buildTransformContext(doc, options);
  const stagingText = buildStagingOutput(doc, ctx);
  const executionText = buildExecutionOutput(doc, beatLinks, ctx);

  let combined = '';
  if (stagingText.length > 0 && executionText.length > 0) {
    combined =
      options.layout === 'prose_paragraph' && options.stagingMode === 'inline_prose'
        ? `${stagingText} ${executionText}`
        : `${stagingText}\n\n${executionText}`;
  } else {
    combined = stagingText || executionText;
  }

  const trimmed = combined.trim();
  return {
    text: trimmed,
    stats: computePromptExportStats(trimmed, shotCount, hasDialogue, hasTimestamps),
  };
}
