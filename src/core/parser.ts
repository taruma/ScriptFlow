import type {
  AuteurDocument,
  CameraMeta,
  DialogueParts,
  DialogueVerb,
  ExecutionBeat,
  ExecutionSection,
  MacroBlockKind,
  StagingBlock,
  SubStateKind,
  SubStateNode,
} from './types.ts';

/** Allowed characters inside a Macro-Block header name or Sub-State tag */
export const MACRO_HEADER_NAME_REGEX = /^[A-Z0-9 _-]+$/;

/** Standalone Macro-Block header line, e.g. [INTENT], [CONTINUITY PROTOCOL], [EXECUTION] */
export const MACRO_HEADER_REGEX = /^\[([A-Z0-9 _-]+)\]$/;

/** Execution phase header aliases per Open Block Principle */
export const EXECUTION_HEADERS = new Set(['EXECUTION', 'TIMELINE', 'BEATS', 'SHOTLIST']);

/** Returns true when a Macro-Block header name is reserved for Phase 2 Execution */
export function isReservedExecutionHeader(name: string): boolean {
  return EXECUTION_HEADERS.has(name.trim().toUpperCase());
}

/**
 * Sanitizes a user- or tool-supplied Staging Macro-Block header name so any non-empty result
 * is guaranteed to match MACRO_HEADER_REGEX (`^[A-Z0-9 _-]+$` inside brackets) on re-parse.
 */
export function sanitizeStagingHeaderName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/^\[+/, '')
    .replace(/\]+$/, '')
    .replace(/\//g, ' ')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

  return cleaned.length > 0 && MACRO_HEADER_REGEX.test(`[${cleaned}]`) ? cleaned : '';
}

/** Canonical Phase 1 Staging Macro-Block headers in recommended authoring order */
export const CANONICAL_STAGING_HEADERS: readonly Exclude<MacroBlockKind, 'EXECUTION' | 'CUSTOM'>[] = [
  'INTENT',
  'LOGIC',
  'AESTHETIC',
  'OPENING',
  'CONTINUITY PROTOCOL',
  'CHARACTERS',
  'REFERENCES',
  'STAGE',
];

/** All recognized canonical Macro-Block header names (including GOAL and Execution aliases) */
export const KNOWN_CANONICAL_HEADERS = new Set<string>([
  ...CANONICAL_STAGING_HEADERS,
  'GOAL',
  ...EXECUTION_HEADERS,
]);

/**
 * Returns true when raw text contains at least two standalone canonical Macro-Block headers
 * (e.g. `[INTENT]` + `[EXECUTION]`), used to distinguish full-script pastes from inline snippets.
 */
export function isMultiBlockAuteurScript(raw: string): boolean {
  const lines = normalizeLineEndings(raw).split('\n');
  let headerCount = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    const match = MACRO_HEADER_REGEX.exec(trimmed);
    const headerName = match ? match[1].trim().toUpperCase() : '';
    if (headerName.length > 0 && KNOWN_CANONICAL_HEADERS.has(headerName)) {
      headerCount += 1;
      if (headerCount >= 2) {
        return true;
      }
    }
  }
  return false;
}

/** Sub-State chaining delimiter: ASCII -> or Unicode → */
export const CHAIN_SPLIT_REGEX = /\s*(?:->|→)\s*/;

/** Leading bracketed Sub-State tag, e.g. [CAM 01], [ACT], [STATE IN] */
export const SUBSTATE_TAG_REGEX = /^\[([A-Z0-9 _-]+)\](?:\s+(.*))?$/;

/** Inner text of recognized Cinema & Audio timestamp cues: [00:00 - 00:04], [00:00.0 - 00:04.5], [0.0s:4.0s], [0s - 4s], [START AT 00:06], [AT 00:06], [00:06] */
export const TIMESTAMP_INNER_REGEX =
  /^(?:(?:\d{1,2}:\d{2}(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?[sS])(?:\s*(?:-|–|—|:)\s*(?:\d{1,2}:\d{2}(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?[sS]))?|(?:START\s+AT|AT)\s+(?:\d{1,2}:\d{2}(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?[sS]))$/i;

const LEADING_BRACKET_EXTRACT_REGEX = /^\[([^\[\]]+)\](?:\s+(.*))?$/;

export function extractLeadingTimestamp(
  segment: string
): {rawBracket: string; timestamp: string; rest: string} | null {
  const trimmed = segment.trim();
  const match = LEADING_BRACKET_EXTRACT_REGEX.exec(trimmed);
  if (!match) return null;

  const innerTrimmed = match[1].trim();
  if (!TIMESTAMP_INNER_REGEX.test(innerTrimmed)) return null;

  return {
    rawBracket: `[${match[1]}]`,
    timestamp: innerTrimmed,
    rest: (match[2] ?? '').trim(),
  };
}

/** Locked v0.4.0 vocal dialogue regex supporting multi-word speakers, says/sings/raps, language, and varied modifiers */
export const DIALOGUE_REGEX =
  /^(?<speaker>[A-Za-z0-9 _-]+?)\s+(?<verb>says|sings|raps)(?:\s+in\s+(?<lang>[A-Za-z-]+))?(?:[\s,]+(?<mods>[^{]+?))?\s*\{(?<line>[^}]+)\}$/;

/** Diegetic foley/SFX enclosed in angle brackets */
export const FOLEY_REGEX = /^<([^<>]+)>$/;

/** Opt-in musical score enclosed in parentheses spanning the entire Sub-State */
export const SCORE_REGEX = /^\(([^()]+)\)$/;

/** Opt-in on-screen text enclosed in lenticular brackets */
export const ONSCREEN_TEXT_REGEX = /^【([^】]+)】$/;

export function normalizeLineEndings(raw: string): string {
  return raw.replace(/\r\n?/g, '\n');
}

export function classifyMacroBlock(name: string): MacroBlockKind {
  const upper = name.trim().toUpperCase();
  if (upper === 'INTENT' || upper === 'GOAL') return 'INTENT';
  if (upper === 'LOGIC') return 'LOGIC';
  if (upper === 'AESTHETIC') return 'AESTHETIC';
  if (upper === 'OPENING') return 'OPENING';
  if (upper.includes('CONTINUITY')) return 'CONTINUITY PROTOCOL';
  if (upper === 'CHARACTERS') return 'CHARACTERS';
  if (upper === 'REFERENCES') return 'REFERENCES';
  if (upper === 'STAGE') return 'STAGE';
  if (EXECUTION_HEADERS.has(upper)) return 'EXECUTION';
  return 'CUSTOM';
}

export function splitExecutionSubStates(line: string): string[] {
  return line
    .split(CHAIN_SPLIT_REGEX)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

/** Valid camera slot identifier following `[CAM ...]` (numbered or named, e.g. `01`, `02A`, `POV`, `POV A`) */
export const CAMERA_IDENTIFIER_REGEX = /^[A-Z0-9][A-Z0-9 _-]*$/i;

export function parseCameraTag(tag: string, body: string): CameraMeta | null {
  const upper = tag.trim().toUpperCase();
  if (upper === 'CAM') {
    return {
      slot: null,
      isNumbered: false,
      descriptor: body.trim(),
    };
  }
  const slotted = /^CAM\s+([A-Z0-9][A-Z0-9 _-]*)$/.exec(upper);
  if (slotted) {
    const normalizedId = slotted[1].trim().replace(/\s+/g, ' ');
    return {
      slot: `CAM ${normalizedId}`,
      isNumbered: true,
      descriptor: body.trim(),
    };
  }
  return null;
}

const DIALOGUE_CHARACTER_EXTENSION_REGEX =
  /^(?:V\.O\.|O\.S\.|O\.C\.|CONT'D|FILTERED|PRE-LAP)$/i;

/**
 * Splits raw dialogue modifiers (e.g. `(V.O., deadpan)` or `O.S. (strained protest)`)
 * into canonical screenplay Character Extensions (`V.O.`, `O.S.`, `O.C.`, `CONT'D`,
 * `FILTERED`, `PRE-LAP`) and Delivery/Effort parentheticals (`deadpan`, `strained protest`).
 */
export function parseDialogueModifiers(modifiers?: string): {
  extensions: string[];
  delivery: string[];
} {
  const extensions: string[] = [];
  const delivery: string[] = [];

  if (!modifiers || modifiers.trim().length === 0) {
    return {extensions, delivery};
  }

  const seenExt = new Set<string>();
  const pushPart = (rawPart: string) => {
    const cleaned = rawPart.trim();
    if (!cleaned) return;
    if (DIALOGUE_CHARACTER_EXTENSION_REGEX.test(cleaned)) {
      const normalized = cleaned.toUpperCase();
      if (!seenExt.has(normalized)) {
        seenExt.add(normalized);
        extensions.push(normalized);
      }
    } else {
      delivery.push(cleaned);
    }
  };

  // Extract parenthetical groups and any leading/trailing bare tokens (e.g. `O.S. (strained protest)`)
  const stripped = modifiers
    .replace(/\(([^)]*)\)/g, (_, inner: string) => {
      for (const piece of inner.split(/[,;]/)) {
        pushPart(piece);
      }
      return ' ';
    })
    .trim();

  if (stripped.length > 0) {
    for (const piece of stripped.split(/[,;]/)) {
      const trimmed = piece.trim();
      if (!trimmed) continue;
      if (DIALOGUE_CHARACTER_EXTENSION_REGEX.test(trimmed)) {
        pushPart(trimmed);
      } else {
        // Check if bare prefix starts with a known extension followed by delivery prose
        const prefixMatch = /^(V\.O\.|O\.S\.|O\.C\.|CONT'D|FILTERED|PRE-LAP)\b\s*(.*)$/i.exec(
          trimmed
        );
        if (prefixMatch) {
          pushPart(prefixMatch[1]);
          if (prefixMatch[2]) pushPart(prefixMatch[2]);
        } else {
          pushPart(trimmed);
        }
      }
    }
  }

  return {extensions, delivery};
}

export function parseDialogueSubState(segment: string): DialogueParts | null {
  const match = DIALOGUE_REGEX.exec(segment);
  if (!match || !match.groups) return null;

  const speaker = match.groups.speaker.trim();
  const verb = match.groups.verb as DialogueVerb | undefined;
  const language = match.groups.lang?.trim() || undefined;
  const modifiers = match.groups.mods?.trim() || undefined;
  const line = match.groups.line;

  return {
    speaker,
    ...(verb && verb !== 'says' ? {verb} : {}),
    ...(language ? {language} : {}),
    ...(modifiers ? {modifiers} : {}),
    line,
  };
}

export function parseSubState(
  segment: string,
  index: number,
  allowTimestampPrefix = true
): SubStateNode {
  const trimmed = segment.trim();

  if (allowTimestampPrefix) {
    const leadingTs = extractLeadingTimestamp(trimmed);
    if (leadingTs) {
      if (leadingTs.rest.length === 0) {
        return {
          index,
          raw: trimmed,
          kind: 'timestamp',
          body: leadingTs.timestamp,
        };
      }
      const inner = parseSubState(leadingTs.rest, index, false);
      return {
        ...inner,
        raw: trimmed,
        timestamp: leadingTs.timestamp,
      };
    }
  }

  const tagMatch = SUBSTATE_TAG_REGEX.exec(trimmed);
  const matchedTag = tagMatch ? tagMatch[1].trim() : '';
  if (tagMatch && matchedTag.length > 0) {
    const tag = matchedTag;
    const body = (tagMatch[2] ?? '').trim();
    const camera = parseCameraTag(tag, body);

    if (camera) {
      return {
        index,
        raw: trimmed,
        kind: 'camera',
        tag,
        body,
        camera,
      };
    }

    const upper = tag.toUpperCase();
    let kind: SubStateKind = 'tier2';
    if (upper === 'ACT') kind = 'action';
    else if (upper === 'BLOCK') kind = 'block';
    else if (upper === 'LIGHT') kind = 'light';
    else if (upper === 'STATE IN' || upper === 'STATE OUT') kind = 'state_boundary';

    return {
      index,
      raw: trimmed,
      kind,
      tag,
      body,
    };
  }

  const foleyMatch = FOLEY_REGEX.exec(trimmed);
  if (foleyMatch && foleyMatch[1].trim().length > 0) {
    return {
      index,
      raw: trimmed,
      kind: 'foley',
      body: foleyMatch[1].trim(),
    };
  }

  const textMatch = ONSCREEN_TEXT_REGEX.exec(trimmed);
  if (textMatch && textMatch[1].trim().length > 0) {
    return {
      index,
      raw: trimmed,
      kind: 'onscreen_text',
      body: textMatch[1],
    };
  }

  const scoreMatch = SCORE_REGEX.exec(trimmed);
  if (scoreMatch && scoreMatch[1].trim().length > 0) {
    return {
      index,
      raw: trimmed,
      kind: 'score',
      body: scoreMatch[1].trim(),
    };
  }

  const dialogue = parseDialogueSubState(trimmed);
  if (dialogue) {
    return {
      index,
      raw: trimmed,
      kind: 'dialogue',
      body: dialogue.line,
      dialogue,
    };
  }

  return {
    index,
    raw: trimmed,
    kind: 'plain',
    body: trimmed,
  };
}

export function parseExecutionLine(line: string, beatIndex: number, lineIndex: number): ExecutionBeat {
  const trimmed = line.trim();
  const segments = splitExecutionSubStates(trimmed);
  const subStates =
    segments.length > 0
      ? segments.map((seg, idx) => parseSubState(seg, idx))
      : trimmed.length > 0
        ? [parseSubState(trimmed, 0)]
        : [];

  let timestamp: string | undefined;
  if (subStates.length > 0 && subStates[0].timestamp) {
    timestamp = subStates[0].timestamp;
    const {timestamp: _lifted, ...restNode} = subStates[0];
    subStates[0] = restNode;
  }

  return {
    id: `beat-${beatIndex}`,
    index: beatIndex,
    lineIndex,
    raw: trimmed,
    ...(timestamp ? {timestamp} : {}),
    subStates,
  };
}

/**
 * Parses raw canonical plain-text Auteur Script (v0.4.0) into a lossless AST.
 *
 * Key grammar invariants enforced:
 * - Macro-Block headers are standalone lines matching ^\[([A-Z0-9 _-]+)\]$
 * - Once [EXECUTION] (or [TIMELINE]/[BEATS]/[SHOTLIST]) starts, subsequent [TAG]
 *   tokens are Sub-States, never new Staging Macro-Blocks.
 * - -> / → is only split into Sub-State chains inside [EXECUTION]; inside [AESTHETIC]
 *   it remains intact for token mapping extraction.
 * - Blank lines inside [EXECUTION] are harmless visual spacers.
 */
export function parseAuteurScript(input: string): AuteurDocument {
  const raw = normalizeLineEndings(input);
  const lines = raw.length === 0 ? [] : raw.split('\n');

  const preambleLines: string[] = [];
  const stagingBlocks: StagingBlock[] = [];
  let execution: ExecutionSection | null = null;

  interface DraftStaging {
    name: string;
    headerLineIndex: number;
    rawLines: string[];
  }

  let activeStaging: DraftStaging | null = null;

  const flushStaging = () => {
    if (!activeStaging) return;

    // Trim trailing blank spacer lines between Macro-Blocks while keeping internal lines intact
    const bodyLines = [...activeStaging.rawLines];
    while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1].trim() === '') {
      bodyLines.pop();
    }

    const blockIdx = stagingBlocks.length;
    const contentStartLine = activeStaging.headerLineIndex + 1;
    const contentEndLine =
      bodyLines.length > 0 ? contentStartLine + bodyLines.length - 1 : activeStaging.headerLineIndex;

    stagingBlocks.push({
      id: `staging-${blockIdx}`,
      name: activeStaging.name,
      kind: classifyMacroBlock(activeStaging.name),
      headerLineIndex: activeStaging.headerLineIndex,
      contentStartLine,
      contentEndLine,
      rawBody: bodyLines.join('\n'),
      lines: bodyLines,
    });
    activeStaging = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!execution) {
      const headerMatch = MACRO_HEADER_REGEX.exec(trimmed);
      const headerName = headerMatch ? headerMatch[1].trim() : '';
      if (headerName.length > 0) {
        flushStaging();

        if (EXECUTION_HEADERS.has(headerName)) {
          execution = {
            headerName,
            headerLineIndex: i,
            beats: [],
          };
        } else {
          activeStaging = {
            name: headerName,
            headerLineIndex: i,
            rawLines: [],
          };
        }
        continue;
      }

      if (activeStaging) {
        activeStaging.rawLines.push(line);
      } else {
        preambleLines.push(line);
      }
    } else {
      // Phase 2: Execution Timeline. Every non-empty line is one Macro-State.
      if (trimmed.length > 0) {
        const beatIndex = execution.beats.length + 1;
        execution.beats.push(parseExecutionLine(line, beatIndex, i));
      }
    }
  }

  flushStaging();

  return {
    raw,
    lines,
    preambleLines,
    stagingBlocks,
    execution,
  };
}
