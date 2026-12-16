import {parseAestheticLine} from '../aesthetic.ts';
import {parseDialogueModifiers} from '../parser.ts';
import type {AuteurDocument, ExtractedMetadata, SubStateNode} from '../types.ts';
import type {ResolvedMomentCamera} from './types.ts';

const PRECEDING_MODIFIER_REGEX = /\b([A-Za-z-]+)\s+$/;
const ADJECTIVE_MODIFIERS = new Set([
  'dry',
  'wet',
  'soaked',
  'damp',
  'drenched',
  'stained',
  'torn',
  'muddy',
  'dusty',
  'sand-flecked',
  'faded',
  'weathered',
  'clean',
  'fresh',
  'wrinkled',
  'crisp',
  'dark',
  'pale',
  'heavy',
  'light',
  'worn',
  'loose',
  'tight',
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripLeadingCharacterInPrefix(description: string, metadata: ExtractedMetadata): string {
  let cleaned = description.trim();
  for (const ch of metadata.characters) {
    const re = new RegExp(
      `^(?:${escapeRegExp(ch.ref)}|${escapeRegExp(ch.name)})\\s+in\\s+`,
      'i'
    );
    if (re.test(cleaned)) {
      cleaned = cleaned.replace(re, '').trim();
      break;
    }
  }
  return cleaned;
}

export function resolveCharacterHandlesInProse(
  text: string,
  metadata: ExtractedMetadata
): string {
  let out = text;
  for (const ch of metadata.characters) {
    const aliasRe = new RegExp(
      `${escapeRegExp(ch.ref)}\\s+as\\s+${escapeRegExp(ch.name)}`,
      'gi'
    );
    out = out.replace(aliasRe, ch.name);
    const bareRef = new RegExp(`${escapeRegExp(ch.ref)}(?![A-Za-z0-9_-])`, 'g');
    out = out.replace(bareRef, ch.name);
  }
  return out;
}

export function expandAestheticTokensInText(
  text: string,
  metadata: ExtractedMetadata
): string {
  let out = text;
  for (const tok of metadata.aestheticTokens) {
    const re = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(tok.token)}(?![A-Za-z0-9_-])`, 'g');
    const isWardrobe = (tok.category ?? '').toLowerCase() === 'wardrobe';
    const baseDesc = isWardrobe
      ? stripLeadingCharacterInPrefix(tok.description, metadata)
      : tok.description;

    out = out.replace(re, (_match, offset: number, fullStr: string) => {
      const before = fullStr.slice(Math.max(0, offset - 32), offset);
      let expanded = baseDesc;

      if (isWardrobe) {
        const prevWordMatch = PRECEDING_MODIFIER_REGEX.exec(before);
        const prevWord = prevWordMatch ? prevWordMatch[1].toLowerCase() : '';
        if (ADJECTIVE_MODIFIERS.has(prevWord)) {
          // Strip leading article ("a"/"an") after an adjective ("in dry WRD01" -> "in dry ...")
          expanded = expanded.replace(/^(?:a|an)\s+/i, '');
          // Deduplicate repeated leading adjective ("dry" + "dry dark..." -> "dry dark...")
          const firstWordMatch = /^([A-Za-z-]+)\s+/.exec(expanded);
          if (firstWordMatch && firstWordMatch[1].toLowerCase() === prevWord) {
            expanded = expanded.slice(firstWordMatch[0].length);
          }
        }
        return expanded;
      }

      if (/\b(?:in|under|into|onto|across|from)\s+$/i.test(before)) {
        return expanded.charAt(0).toLowerCase() + expanded.slice(1);
      }
      return expanded;
    });
  }
  return out;
}

export function expandProseTokens(text: string, metadata: ExtractedMetadata): string {
  return resolveCharacterHandlesInProse(expandAestheticTokensInText(text, metadata), metadata);
}

export function stripAestheticTokenMappings(
  value: string,
  metadata: ExtractedMetadata
): string {
  const segments = value
    .split(';')
    .map((seg) => seg.trim())
    .filter(Boolean)
    .map((seg) => {
      const arrowCleaned = seg
        .replace(
          /\s*(?:->|→)\s*[A-Za-z0-9_-]+(?:\s*\(\s*(?:reference|ref)\s*:\s*@[A-Za-z0-9_-]+\s*\))?\s*$/i,
          ''
        )
        .trim();
      return resolveCharacterHandlesInProse(arrowCleaned, metadata);
    });
  return segments.join('; ');
}

export function expandDialogueModifiersToPlainEnglish(modifiers?: string): {
  presence: 'on-screen' | 'off-screen' | 'voice-over' | 'pre-lap' | 'unspecified';
  extensionsPlain: string[];
  deliveryPlain: string[];
} {
  const {extensions, delivery} = parseDialogueModifiers(modifiers);
  const extMap: Record<string, string> = {
    'O.S.': 'off-screen',
    'V.O.': 'voice-over',
    'O.C.': 'off-camera',
    "CONT'D": 'continuing',
    FILTERED: 'filtered audio',
    'PRE-LAP': 'audio pre-lap',
  };
  let presence: 'on-screen' | 'off-screen' | 'voice-over' | 'pre-lap' | 'unspecified' =
    'unspecified';
  if (extensions.includes('PRE-LAP')) {
    presence = 'pre-lap';
  } else if (extensions.includes('O.S.') || extensions.includes('O.C.')) {
    presence = 'off-screen';
  } else if (extensions.includes('V.O.')) {
    presence = 'voice-over';
  }
  const extensionsPlain = extensions.map((e) => extMap[e] ?? e.toLowerCase());
  return {presence, extensionsPlain, deliveryPlain: delivery};
}

export function isWideOrDistantFraming(framingText: string): boolean {
  return (
    /\b(?:EWS|ELS|LS|VWS|WS|extreme wide|wide shot|long shot|distant silhouette|tiny figures?|tiny silhouettes?)\b/i.test(
      framingText
    ) && !/\bMWS\b/i.test(framingText)
  );
}

export function formatCameraSlotLabel(slot: string | null): string {
  if (!slot) return 'Independent Shot';
  const m = /^CAM\s+(.+)$/i.exec(slot.trim());
  const id = m ? m[1].trim() : slot.trim();
  const num = Number(id);
  return Number.isInteger(num) ? `Camera Setup ${num}` : `Camera Setup ${id}`;
}

/**
 * Strips trailing transient opening action/VFX temporal clauses ("as ...", "while ...", etc.)
 * from an opening camera descriptor so bare RECALL assertions lock onto fixed framing,
 * camera angle, movement, and spatial axis rather than repeating transient opening actions.
 */
export function extractFramingOnlyDescriptor(rawDescriptor: string): string {
  const trimmed = rawDescriptor.trim();
  if (!trimmed) return '';
  const stripped = trimmed
    .replace(/(?:[,;]|\s+—|\s+--)\s+(?:as|while|just as|when|before|after)\s+[^.;]+$/i, '')
    .replace(/\s+(?:as|while|just as)\s+(?:the|a|an)\s+[^.;]+$/i, '')
    .trim();
  return stripped.length >= 12 ? stripped : trimmed;
}

export function splitIntoSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function truncateEvalText(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLen - 3)).trim()}...`;
}

function cleanOpeningBody(rawBody: string, metadata: ExtractedMetadata): string {
  const stripped = rawBody
    .trim()
    .replace(/^\[CAM(?:\s+[A-Z0-9 _-]+)?\]\s*/i, '')
    .trim();
  return expandProseTokens(stripped, metadata);
}

export function resolveMomentCameras(
  doc: AuteurDocument,
  metadata: ExtractedMetadata
): ResolvedMomentCamera[] {
  const beats = doc.execution?.beats ?? [];
  const results: ResolvedMomentCamera[] = [];

  for (let i = 0; i < beats.length; i += 1) {
    const beat = beats[i];
    const link = metadata.beatLinks[i];
    const slotKey = link?.slot ?? null;
    const slotDef = slotKey ? metadata.cameraSlots[slotKey] : undefined;

    const ownDescriptor = expandProseTokens(link?.descriptor?.trim() ?? '', metadata);
    const slotFirstRaw = expandProseTokens(slotDef?.firstDescriptor?.trim() ?? '', metadata);
    const transition = link?.transition ?? 'NONE';
    const recallBase = extractFramingOnlyDescriptor(slotFirstRaw);

    let resolvedFraming = '';
    if (transition === 'RECALL') {
      if (ownDescriptor && recallBase && ownDescriptor.toLowerCase() !== recallBase.toLowerCase()) {
        resolvedFraming = `${recallBase} — ${ownDescriptor}`;
      } else {
        resolvedFraming = ownDescriptor || recallBase || slotFirstRaw || '';
      }
    } else if (
      transition === 'HOLD' &&
      ownDescriptor &&
      slotFirstRaw &&
      ownDescriptor.toLowerCase() !== slotFirstRaw.toLowerCase()
    ) {
      resolvedFraming = `${slotFirstRaw} — ${ownDescriptor}`;
    } else {
      resolvedFraming = ownDescriptor || slotFirstRaw || '';
    }

    const cameraLabel = formatCameraSlotLabel(slotKey);

    let plainEnglishCameraLine = '';
    if (transition === 'ESTABLISH') {
      plainEnglishCameraLine = `${cameraLabel} (opening framing): ${resolvedFraming}`;
    } else if (transition === 'CUT') {
      plainEnglishCameraLine = `Cut to new ${cameraLabel}: ${resolvedFraming}`;
    } else if (transition === 'HOLD') {
      plainEnglishCameraLine = `Hold on the same ${cameraLabel} continuously from the previous moment (no editorial cut; framing: ${resolvedFraming})`;
    } else if (transition === 'RECALL') {
      plainEnglishCameraLine = `Cut back to earlier ${cameraLabel} (returning to its established setup: ${resolvedFraming})`;
    } else if (transition === 'MONTAGE') {
      plainEnglishCameraLine = `Shot framing: ${resolvedFraming}`;
    } else {
      plainEnglishCameraLine = `Continue current framing without cutting (${resolvedFraming || 'unchanged from previous moment'})`;
    }

    const camNodes = beat.subStates.filter((s) => s.kind === 'camera' && s.camera);
    const midLineCameras: ResolvedMomentCamera['midLineCameras'] = [];
    for (let c = 1; c < camNodes.length; c += 1) {
      const node = camNodes[c];
      const cSlot = node.camera?.slot ?? null;
      const cDef = cSlot ? metadata.cameraSlots[cSlot] : undefined;
      const ownMid = expandProseTokens(node.camera?.descriptor?.trim() ?? '', metadata);
      const baseMidRaw = expandProseTokens(cDef?.firstDescriptor?.trim() ?? '', metadata);
      const isMidRecall = /\bRECALL\b/i.test(node.raw);
      const baseMid = isMidRecall ? extractFramingOnlyDescriptor(baseMidRaw) : baseMidRaw;
      const cFraming =
        ownMid && baseMid && ownMid.toLowerCase() !== baseMid.toLowerCase()
          ? `${baseMid} — ${ownMid}`
          : ownMid || baseMid;
      midLineCameras.push({
        subStateId: `S${beat.index}.${node.index + 1}`,
        slot: cSlot,
        cameraLabel: formatCameraSlotLabel(cSlot),
        resolvedFraming: cFraming,
      });
    }

    results.push({
      momentNumber: beat.index,
      macroStateId: `S${beat.index}`,
      slot: slotKey,
      cameraLabel,
      transition,
      resolvedFraming,
      plainEnglishCameraLine,
      midLineCameras,
    });
  }

  return results;
}

function renderSubStatePlainEnglish(
  sub: SubStateNode,
  metadata: ExtractedMetadata,
  isFirstCamInBeat: boolean
): string {
  switch (sub.kind) {
    case 'camera': {
      if (isFirstCamInBeat) return '';
      const slot = sub.camera?.slot ?? null;
      const label = formatCameraSlotLabel(slot);
      const def = slot ? metadata.cameraSlots[slot] : undefined;
      const rawOwn = sub.camera?.descriptor?.trim() ?? '';
      const rawBase = def?.firstDescriptor?.trim() ?? '';
      const isMidRecall = /\bRECALL\b/i.test(sub.raw);
      const framing = expandProseTokens(
        rawOwn || (isMidRecall ? extractFramingOnlyDescriptor(rawBase) : rawBase),
        metadata
      );
      return slot
        ? `Mid-moment cut to ${label}: ${framing}`
        : `Mid-moment cut to new shot: ${framing}`;
    }
    case 'action':
      return `Action: ${expandProseTokens(sub.body, metadata)}`;
    case 'foley':
      return `Sound / non-verbal audio cue: ${expandProseTokens(sub.body, metadata)}`;
    case 'score':
      return `Music cue: ${expandProseTokens(sub.body, metadata)}`;
    case 'onscreen_text':
      return `On-screen text: "${expandProseTokens(sub.body, metadata)}"`;
    case 'dialogue': {
      const d = sub.dialogue;
      if (!d) return expandProseTokens(sub.body, metadata);
      const mod = expandDialogueModifiersToPlainEnglish(d.modifiers);
      const attrs = [...mod.extensionsPlain, ...mod.deliveryPlain];
      const attrStr = attrs.length > 0 ? ` (${attrs.join(', ')})` : '';
      const langStr =
        d.language && d.language.toLowerCase() !== 'english' ? ` in ${d.language}` : '';
      const verb = d.verb ?? 'says';
      return `Dialogue: ${d.speaker}${langStr}${attrStr} ${verb}: "${d.line}"`;
    }
    case 'block':
      return `Staging & blocking: ${expandProseTokens(sub.body, metadata)}`;
    case 'light':
      return `Lighting change: ${expandProseTokens(sub.body, metadata)}`;
    case 'state_boundary':
      return `Scene boundary state: ${expandProseTokens(sub.body, metadata)}`;
    case 'tier2': {
      const tagUpper = (sub.tag ?? 'detail').trim().toUpperCase();
      if (tagUpper === 'TRANS') {
        return `Transition into next moment: ${expandProseTokens(sub.body, metadata)}`;
      }
      if (tagUpper === 'EDIT') {
        return `Editing style: ${expandProseTokens(sub.body, metadata)}`;
      }
      if (tagUpper === 'CUT') {
        return `Cut directive: ${expandProseTokens(sub.body, metadata)}`;
      }
      if (tagUpper === 'FOCUS') {
        return `Focus & depth of field: ${expandProseTokens(sub.body, metadata)}`;
      }
      if (tagUpper === 'ENV') {
        return `Environment & atmosphere: ${expandProseTokens(sub.body, metadata)}`;
      }
      if (tagUpper === 'VFX' || tagUpper === 'FX') {
        return `Visual effect: ${expandProseTokens(sub.body, metadata)}`;
      }
      if (tagUpper === 'PROP') {
        return `Prop detail: ${expandProseTokens(sub.body, metadata)}`;
      }
      return `${tagUpper.toLowerCase()}: ${expandProseTokens(sub.body, metadata)}`;
    }
    case 'timestamp':
      return `Timing cue: ${sub.body}`;
    case 'plain':
    default:
      return expandProseTokens(sub.body, metadata);
  }
}

export const EVAL_SPEC_GROUNDING_HEADER = [
  '=== INTENDED TARGET SCRIPT (UNVERIFIED REFERENCE ONLY — DO NOT TREAT AS EVIDENCE OF WHAT OCCURS IN THE VIDEO) ===',
  'Judge strictly what you directly see and hear in the attached video clip against this intended target script.',
  'Only if the video depicts an unrelated scene (such as a completely different setting, characters, or premise), answer NO on yes/no checks and score 0 on rubric scores. Otherwise, grade accurately based on what actually happens in the attached video.',
].join('\n');

export interface EvalGroundingOptions {
  briefContext?: string;
  hasReferenceMedia?: boolean;
}

export const EVAL_BRIEF_CONTEXT_HEADER = [
  '=== EVALUATION BRIEF & REFERENCE CONTEXT (IDENTIFICATION & BACKGROUND ONLY — DO NOT TREAT AS OBSERVED VIDEO EVIDENCE) ===',
  'Use these cast/character descriptions, specs, notes, and any labeled reference media below ONLY to identify who is who, what props/locations look like, and what background context applies.',
  'Judge all questions strictly against the CANDIDATE GENERATED VIDEO CLIP — never treat reference images, reference clips, or brief text as evidence that something occurred in the candidate video.',
].join('\n');

/**
 * Wraps the compiled plain-English specification in an explicit reference boundary
 * so Decisions judges do not mistake target script descriptions for observed video facts.
 */
export function wrapPlainEnglishSpecForEval(
  spec: string,
  options?: EvalGroundingOptions
): string {
  const trimmed = spec.trim();
  const baseGrounded = !trimmed
    ? EVAL_SPEC_GROUNDING_HEADER
    : trimmed.startsWith('=== INTENDED TARGET SCRIPT')
      ? trimmed
      : `${EVAL_SPEC_GROUNDING_HEADER}\n\n${trimmed}`;

  const trimmedBrief = options?.briefContext?.trim() ?? '';
  const hasMedia = options?.hasReferenceMedia === true;
  if (!trimmedBrief && !hasMedia) {
    return baseGrounded;
  }
  if (baseGrounded.includes('=== EVALUATION BRIEF & REFERENCE CONTEXT')) {
    return baseGrounded;
  }

  return trimmedBrief.length > 0
    ? `${baseGrounded}\n\n${EVAL_BRIEF_CONTEXT_HEADER}\n\n${trimmedBrief}`
    : `${baseGrounded}\n\n${EVAL_BRIEF_CONTEXT_HEADER}`;
}

export function compilePlainEnglishSceneSpec(
  doc: AuteurDocument,
  metadata: ExtractedMetadata,
  resolvedCameras: readonly ResolvedMomentCamera[]
): string {
  const sections: string[] = ['[SCENE SPECIFICATION]'];

  if (metadata.characters.length > 0) {
    const names = metadata.characters.map((c) => c.name).join(', ');
    sections.push(`Characters: ${names}`);
  }

  const intentBlock = doc.stagingBlocks.find((b) => b.kind === 'INTENT');
  if (intentBlock && intentBlock.rawBody.trim()) {
    sections.push(`\nScene Premise:\n${expandProseTokens(intentBlock.rawBody.trim(), metadata)}`);
  }

  const logicBlocks = doc.stagingBlocks.filter(
    (b) => b.kind === 'LOGIC' || b.kind === 'CONTINUITY PROTOCOL'
  );
  if (logicBlocks.length > 0) {
    const logicText = logicBlocks
      .map((b) => expandProseTokens(b.rawBody.trim(), metadata))
      .filter(Boolean)
      .join('\n');
    if (logicText) {
      sections.push(`\nSpatial & Physical Continuity Rules:\n${logicText}`);
    }
  }

  const aestheticBlock = doc.stagingBlocks.find((b) => b.kind === 'AESTHETIC');
  if (aestheticBlock && aestheticBlock.lines.length > 0) {
    const lookbookLines = aestheticBlock.lines
      .map((line) => {
        const parsed = parseAestheticLine(line);
        if (parsed.type === 'kv') {
          const cleanVal = stripAestheticTokenMappings(parsed.value, metadata);
          return `- ${parsed.key}: ${cleanVal}`;
        }
        return `- ${stripAestheticTokenMappings(parsed.raw, metadata)}`;
      })
      .filter((l) => l.trim().length > 2);
    if (lookbookLines.length > 0) {
      sections.push(`\nLookbook & Production Design:\n${lookbookLines.join('\n')}`);
    }
  }

  const openingBlock = doc.stagingBlocks.find((b) => b.kind === 'OPENING');
  if (openingBlock && openingBlock.rawBody.trim()) {
    sections.push(
      `\nOpening Frame & Initial Setup:\n${cleanOpeningBody(openingBlock.rawBody, metadata)}`
    );
  }

  for (const b of doc.stagingBlocks) {
    if (
      b.kind === 'INTENT' ||
      b.kind === 'LOGIC' ||
      b.kind === 'CONTINUITY PROTOCOL' ||
      b.kind === 'AESTHETIC' ||
      b.kind === 'OPENING'
    ) {
      continue;
    }
    if (b.rawBody.trim()) {
      const label = b.name.charAt(0).toUpperCase() + b.name.slice(1).toLowerCase();
      sections.push(`\n${label}:\n${expandProseTokens(b.rawBody.trim(), metadata)}`);
    }
  }

  const beats = doc.execution?.beats ?? [];
  if (beats.length > 0) {
    sections.push('\nChronological Scene Moments:');
    for (let i = 0; i < beats.length; i += 1) {
      const beat = beats[i];
      const cam = resolvedCameras[i];
      const momentLines: string[] = [`Moment ${beat.index}:`];
      if (beat.timestamp) {
        momentLines.push(`  Timing: ${beat.timestamp}`);
      }
      momentLines.push(`  Camera: ${cam.plainEnglishCameraLine}`);
      let sawFirstCam = false;
      for (const sub of beat.subStates) {
        const isFirstCam = sub.kind === 'camera' && !sawFirstCam;
        if (isFirstCam) {
          sawFirstCam = true;
          continue;
        }
        const rendered = renderSubStatePlainEnglish(sub, metadata, false);
        if (rendered) {
          momentLines.push(`  ${rendered}`);
        }
      }
      sections.push(momentLines.join('\n'));
    }
  }

  return sections.join('\n');
}
