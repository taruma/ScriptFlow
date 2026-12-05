import {extractMetadata} from './extractor.ts';
import {
  AUTEUR_IR_SCHEMA_VERSION,
  AuteurScriptDraftSchema,
  type AestheticEntryIR,
  type AuteurDerivedContext,
  type AuteurEnvelope,
  type AuteurScriptDraft,
  type AuteurScriptIR,
  type CameraSlotIR,
  type DerivedDiagnosticIR,
  type ExecutionMacroBlockIR,
  type MacroStateContinuityIR,
  type MacroStateIR,
  type ReferenceBindingIR,
  type SceneTopology,
  type StagingMacroBlockDraft,
  type StagingMacroBlockIR,
  type SubStateDraft,
  type SubStateIR,
  type TokenMappingIR,
} from './irSchemas.ts';
import {
  extractAestheticTokenSegments,
  parseAestheticLine,
  serializeAestheticRows,
  type AestheticRow,
} from './aesthetic.ts';
import {lintDocument} from './linter.ts';
import {classifyMacroBlock, normalizeLineEndings, parseAuteurScript} from './parser.ts';
import type {
  AuteurDocument,
  ExtractedMetadata,
  LintDiagnostic,
  LintRuleOverrides,
  SubStateNode,
} from './types.ts';

function sanitizeSingleLine(value: string): string {
  return normalizeLineEndings(value)
    .split('\n')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(' ');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pure, deterministic FNV-1a 32-bit hex hash for snapshot concurrency checks.
 * Zero Node crypto or browser SubtleCrypto dependencies.
 */
export function computeSnapshotHash(rawText: string): string {
  const normalized = normalizeLineEndings(rawText);
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Parses [AESTHETIC] lookbook lines into structured key: value entries.
 * Lines without a "Key:" prefix are preserved losslessly with key: null.
 */
export function parseAestheticEntries(lines: string[], macroBlockId: string): AestheticEntryIR[] {
  return lines.map((line, idx) => {
    const id = `${macroBlockId}.${idx}`;
    const parsed = parseAestheticLine(line);
    if (parsed.type === 'kv') {
      return {
        id,
        key: parsed.key,
        value: parsed.value,
      };
    }
    return {
      id,
      key: null,
      value: parsed.raw,
    };
  });
}

function extractCameraIdentifier(slot: string | null): string | null {
  if (!slot) return null;
  const match = /^CAM\s+([A-Z0-9][A-Z0-9 _-]*)$/i.exec(slot.trim());
  return match ? match[1].trim().replace(/\s+/g, ' ').toUpperCase() : null;
}

function subStateNodeToIR(node: SubStateNode, macroStateId: string): SubStateIR {
  const id = `${macroStateId}.${node.index + 1}`;
  const tsPrefix = node.timestamp ? {timestamp: node.timestamp} : {};

  switch (node.kind) {
    case 'camera': {
      const identifier = node.camera?.isNumbered ? extractCameraIdentifier(node.camera.slot) : null;
      return {
        id,
        dimension: 'camera',
        ...tsPrefix,
        subStateTag: 'CAM',
        identifier,
        content: node.camera?.descriptor ?? node.body,
      };
    }
    case 'action':
      return {
        id,
        dimension: 'action',
        ...tsPrefix,
        subStateTag: 'ACT',
        content: node.body,
      };
    case 'block':
      return {
        id,
        dimension: 'block',
        ...tsPrefix,
        subStateTag: 'BLOCK',
        content: node.body,
      };
    case 'light':
      return {
        id,
        dimension: 'light',
        ...tsPrefix,
        subStateTag: 'LIGHT',
        content: node.body,
      };
    case 'state_boundary': {
      const upperTag = (node.tag ?? 'STATE IN').trim().toUpperCase();
      return {
        id,
        dimension: 'state_boundary',
        ...tsPrefix,
        subStateTag: upperTag === 'STATE OUT' ? 'STATE OUT' : 'STATE IN',
        content: node.body,
      };
    }
    case 'tier2':
      return {
        id,
        dimension: 'tier2',
        ...tsPrefix,
        subStateTag: (node.tag ?? 'CUSTOM').trim().toUpperCase(),
        content: node.body,
      };
    case 'dialogue':
      return {
        id,
        dimension: 'dialogue',
        ...tsPrefix,
        speaker: node.dialogue?.speaker ?? 'Speaker',
        ...(node.dialogue?.verb && node.dialogue.verb !== 'says' ? {verb: node.dialogue.verb} : {}),
        ...(node.dialogue?.language ? {language: node.dialogue.language} : {}),
        ...(node.dialogue?.modifiers ? {modifiers: node.dialogue.modifiers} : {}),
        line: node.dialogue?.line ?? node.body,
      };
    case 'foley':
      return {
        id,
        dimension: 'foley',
        ...tsPrefix,
        sound: node.body,
      };
    case 'score':
      return {
        id,
        dimension: 'score',
        ...tsPrefix,
        cue: node.body,
      };
    case 'onscreen_text':
      return {
        id,
        dimension: 'onscreen_text',
        ...tsPrefix,
        text: node.body,
      };
    case 'timestamp':
      return {
        id,
        dimension: 'timestamp',
        timestamp: node.body,
      };
    case 'plain':
    default:
      return {
        id,
        dimension: 'plain',
        ...tsPrefix,
        content: node.body,
      };
  }
}

/**
 * Deterministically compiles a typed Sub-State into canonical v0.4.0 inline syntax.
 */
export function renderSubState(subState: SubStateDraft | SubStateIR): string {
  if (subState.dimension === 'timestamp') {
    const ts = sanitizeSingleLine(subState.timestamp);
    return ts.length > 0 ? `[${ts}]` : '';
  }

  let rendered = '';
  switch (subState.dimension) {
    case 'camera': {
      const normalizedId =
        subState.identifier !== null
          ? subState.identifier.trim().replace(/\s+/g, ' ').toUpperCase()
          : '';
      const tag = normalizedId.length > 0 ? `[CAM ${normalizedId}]` : '[CAM]';
      const content = sanitizeSingleLine(subState.content);
      rendered = content.length > 0 ? `${tag} ${content}` : tag;
      break;
    }
    case 'action': {
      const content = sanitizeSingleLine(subState.content);
      rendered = content.length > 0 ? `[ACT] ${content}` : '[ACT]';
      break;
    }
    case 'block': {
      const content = sanitizeSingleLine(subState.content);
      rendered = content.length > 0 ? `[BLOCK] ${content}` : '[BLOCK]';
      break;
    }
    case 'light': {
      const content = sanitizeSingleLine(subState.content);
      rendered = content.length > 0 ? `[LIGHT] ${content}` : '[LIGHT]';
      break;
    }
    case 'state_boundary': {
      const content = sanitizeSingleLine(subState.content);
      rendered =
        content.length > 0 ? `[${subState.subStateTag}] ${content}` : `[${subState.subStateTag}]`;
      break;
    }
    case 'tier2': {
      const tag = subState.subStateTag.trim().toUpperCase();
      const content = sanitizeSingleLine(subState.content);
      rendered = content.length > 0 ? `[${tag}] ${content}` : `[${tag}]`;
      break;
    }
    case 'dialogue': {
      const verb = subState.verb ?? 'says';
      const parts: string[] = [`${sanitizeSingleLine(subState.speaker)} ${verb}`];
      if (subState.language && subState.language.trim().length > 0) {
        parts.push(`in ${sanitizeSingleLine(subState.language)}`);
      }
      if (subState.modifiers && subState.modifiers.trim().length > 0) {
        parts.push(sanitizeSingleLine(subState.modifiers));
      }
      parts.push(`{${sanitizeSingleLine(subState.line)}}`);
      rendered = parts.join(' ');
      break;
    }
    case 'foley':
      rendered = `<${sanitizeSingleLine(subState.sound)}>`;
      break;
    case 'score':
      rendered = `(${sanitizeSingleLine(subState.cue)})`;
      break;
    case 'onscreen_text':
      rendered = `【${sanitizeSingleLine(subState.text)}】`;
      break;
    case 'plain':
      rendered = sanitizeSingleLine(subState.content);
      break;
  }

  const tsPrefix =
    subState.timestamp && subState.timestamp.trim().length > 0
      ? `[${sanitizeSingleLine(subState.timestamp)}]`
      : '';
  if (tsPrefix && rendered) {
    return `${tsPrefix} ${rendered}`;
  }
  return tsPrefix || rendered;
}

/**
 * Converts canonical plain-text Auteur Script into a clean, addressed JSON IR.
 */
export function toAuteurIR(rawText: string): AuteurScriptIR {
  const doc = parseAuteurScript(rawText);
  return documentToIR(doc);
}

export function documentToIR(doc: AuteurDocument): AuteurScriptIR {
  const preamble = [...doc.preambleLines];
  while (preamble.length > 0 && preamble[preamble.length - 1].trim() === '') {
    preamble.pop();
  }

  const stagingMacroBlocks: StagingMacroBlockIR[] = doc.stagingBlocks.map((block, index) => {
    const id = `MB${index}`;
    const header = block.name.trim().toUpperCase();

    if (block.kind === 'AESTHETIC') {
      return {
        id,
        header,
        kind: 'AESTHETIC',
        format: 'key_value',
        entries: parseAestheticEntries(block.lines, id),
      };
    }

    return {
      id,
      header,
      kind: block.kind === 'EXECUTION' ? 'CUSTOM' : block.kind,
      format: 'prose',
      body: block.rawBody,
    };
  });

  const executionMacroBlock: ExecutionMacroBlockIR | null = doc.execution
    ? {
        header: doc.execution.headerName.trim().toUpperCase(),
        macroStates: doc.execution.beats.map((beat): MacroStateIR => {
          const macroStateId = `S${beat.index}`;
          return {
            id: macroStateId,
            ...(beat.timestamp ? {timestamp: beat.timestamp} : {}),
            subStates: beat.subStates.map((sub) => subStateNodeToIR(sub, macroStateId)),
          };
        }),
      }
    : null;

  return {
    schemaVersion: AUTEUR_IR_SCHEMA_VERSION,
    preamble,
    stagingMacroBlocks,
    executionMacroBlock,
  };
}

/**
 * Deterministically renders a Staging Macro-Block's body (excluding its `[HEADER]` line).
 */
export function renderStagingBlockBody(block: StagingMacroBlockDraft | StagingMacroBlockIR): string {
  if (block.format === 'key_value') {
    const rows: AestheticRow[] = block.entries.map((entry) =>
      entry.key !== null && entry.key.trim().length > 0
        ? {type: 'kv', key: entry.key, value: entry.value}
        : {type: 'free', raw: entry.value}
    );
    return serializeAestheticRows(rows).replace(/\n+$/, '');
  }

  return normalizeLineEndings(block.body).replace(/\n+$/, '');
}

function renderStagingBlock(block: StagingMacroBlockDraft | StagingMacroBlockIR): string {
  const header = block.header.trim().toUpperCase();
  const body = renderStagingBlockBody(block);

  return body.length > 0 ? `[${header}]\n${body}` : `[${header}]`;
}

/**
 * Deterministically compiles an AuteurScriptIR or AuteurScriptDraft into canonical v0.4.0 plain text.
 */
export function fromAuteurIR(ir: AuteurScriptIR | AuteurScriptDraft): string {
  const sections: string[] = [];

  const preamble = [...(ir.preamble ?? [])];
  while (preamble.length > 0 && preamble[preamble.length - 1].trim() === '') {
    preamble.pop();
  }
  if (preamble.length > 0) {
    sections.push(preamble.join('\n'));
  }

  for (const block of ir.stagingMacroBlocks) {
    sections.push(renderStagingBlock(block));
  }

  if (ir.executionMacroBlock) {
    const header = ir.executionMacroBlock.header.trim().toUpperCase();
    const lines = ir.executionMacroBlock.macroStates
      .map((ms) => {
        const lineBody = ms.subStates
          .map((sub) => renderSubState(sub))
          .filter((segment) => segment.length > 0)
          .join(' -> ');
        const tsPrefix =
          ms.timestamp && ms.timestamp.trim().length > 0
            ? `[${sanitizeSingleLine(ms.timestamp)}]`
            : '';
        if (tsPrefix && lineBody) return `${tsPrefix} ${lineBody}`;
        return tsPrefix || lineBody;
      })
      .filter((line) => line.length > 0);

    if (lines.length > 0) {
      sections.push(`[${header}]\n${lines.join('\n')}`);
    } else {
      sections.push(`[${header}]`);
    }
  }

  return sections.join('\n\n');
}

function inferSceneTopology(ir: AuteurScriptIR, metadata: ExtractedMetadata): SceneTopology {
  if (!ir.executionMacroBlock || ir.executionMacroBlock.macroStates.length === 0) {
    return 'empty';
  }

  const numberedIdentifiers = new Set<string>();
  let hasMontage = false;

  for (const link of metadata.beatLinks) {
    if (link.transition === 'MONTAGE') {
      hasMontage = true;
    } else if (link.slot) {
      const id = extractCameraIdentifier(link.slot);
      if (id) numberedIdentifiers.add(id);
    }
  }

  if (hasMontage && numberedIdentifiers.size > 0) return 'mixed';
  if (hasMontage) return 'discontinuous_montage';
  if (numberedIdentifiers.size === 1) return 'continuous_oner';
  if (numberedIdentifiers.size > 1) return 'multi_camera_coverage';
  return 'mixed';
}

function extractDerivedTokenMappings(ir: AuteurScriptIR): TokenMappingIR[] {
  const results: TokenMappingIR[] = [];
  const seen = new Set<string>();

  for (const block of ir.stagingMacroBlocks) {
    if (block.format !== 'key_value') continue;

    for (const entry of block.entries) {
      for (const {description, token} of extractAestheticTokenSegments(entry.value)) {
        if (!seen.has(token)) {
          seen.add(token);
          results.push({
            token,
            description,
            ...(entry.key ? {category: entry.key} : {}),
            entryId: entry.id,
          });
        }
      }
    }
  }

  return results;
}

function buildDerivedContext(
  doc: AuteurDocument,
  ir: AuteurScriptIR,
  metadata: ExtractedMetadata,
  diagnostics: LintDiagnostic[]
): AuteurDerivedContext {
  const blockIdByName = new Map<string, string>();
  doc.stagingBlocks.forEach((block, index) => {
    const key = block.name.trim().toUpperCase();
    if (!blockIdByName.has(key)) {
      blockIdByName.set(key, `MB${index}`);
    }
  });

  const referenceBindings: ReferenceBindingIR[] = metadata.characters.map((char) => {
    const blockUpper = char.sourceBlock.trim().toUpperCase();
    return {
      ref: char.ref,
      name: char.name,
      ...(char.voiceRef ? {voiceRef: char.voiceRef} : {}),
      sourceMacroBlockId: blockIdByName.get(blockUpper) ?? 'MB0',
      sourceMacroBlock: char.sourceBlock,
    };
  });

  const tokenMappings = extractDerivedTokenMappings(ir);
  const tokenMatchers = tokenMappings.map((tm) => ({
    token: tm.token,
    regex: new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(tm.token)}(?![A-Za-z0-9_-])`),
  }));

  const cameraSlots: Record<string, CameraSlotIR> = {};
  for (const def of Object.values(metadata.cameraSlots)) {
    const identifier = extractCameraIdentifier(def.slot);
    if (!identifier) continue;
    cameraSlots[identifier] = {
      subStateTag: 'CAM',
      identifier,
      establishedAt: `S${def.firstBeatIndex}`,
      initialFraming: def.firstDescriptor,
    };
  }

  const slotBaseFraming = new Map<string, string>();
  const slotLastFraming = new Map<string, string>();
  let prevEffectiveFraming = '';

  const macroStateContinuity: MacroStateContinuityIR[] = [];
  const beats = doc.execution?.beats ?? [];

  metadata.beatLinks.forEach((link, idx) => {
    const macroStateId = `S${link.beatIndex}`;
    const beatRaw = beats[idx]?.raw ?? '';
    const identifier = extractCameraIdentifier(link.slot);
    const descriptor = link.descriptor.trim();

    let effectiveFraming = '';

    if (link.transition === 'MONTAGE') {
      effectiveFraming = descriptor;
      prevEffectiveFraming = effectiveFraming;
    } else if (link.transition === 'NONE') {
      effectiveFraming = prevEffectiveFraming;
    } else if (identifier) {
      if (link.transition === 'ESTABLISH' || link.transition === 'CUT') {
        slotBaseFraming.set(identifier, descriptor);
        slotLastFraming.set(identifier, descriptor);
        effectiveFraming = descriptor;
      } else {
        // HOLD or RECALL
        const base = slotBaseFraming.get(identifier) ?? '';
        const last = slotLastFraming.get(identifier) ?? base;
        if (descriptor.length === 0) {
          effectiveFraming = last;
        } else {
          effectiveFraming = base.length > 0 ? `${base} | ${descriptor}` : descriptor;
          slotLastFraming.set(identifier, effectiveFraming);
        }
      }
      prevEffectiveFraming = effectiveFraming;
    }

    const referencedTokens = tokenMatchers
      .filter((tm) => tm.regex.test(beatRaw))
      .map((tm) => tm.token);

    macroStateContinuity.push({
      macroStateId,
      activeCameraIdentifier: identifier,
      cameraTransition: link.transition,
      currentDescriptor: descriptor,
      effectiveFraming,
      referencedTokens,
    });
  });

  const derivedDiagnostics: DerivedDiagnosticIR[] = diagnostics.map((d) => ({
    id: d.id,
    ruleId: d.ruleId,
    ruleName: d.ruleName,
    lens: d.lens,
    severity: d.severity,
    targetPhase: d.target.phase,
    targetId: d.target.phase === 'staging' ? `MB${d.target.blockIndex}` : `S${d.target.beatIndex}`,
    message: d.message,
    repairHint: d.repairHint,
    ...(d.excerpt ? {excerpt: d.excerpt} : {}),
  }));

  return {
    referenceBindings,
    tokenMappings,
    hasContinuationContext: metadata.hasContinuationContext,
    sceneTopology: inferSceneTopology(ir, metadata),
    cameraSlots,
    macroStateContinuity,
    diagnostics: derivedDiagnostics,
  };
}

/**
 * Builds the full read-only AI Envelope (addressed AuteurScriptIR + derived continuity & diagnostics).
 */
export function toAuteurEnvelope(
  rawText: string,
  ruleOverrides?: LintRuleOverrides
): AuteurEnvelope {
  const doc = parseAuteurScript(rawText);
  const metadata = extractMetadata(doc);
  const diagnostics = lintDocument(doc, metadata, ruleOverrides);
  const ir = documentToIR(doc);
  const derived = buildDerivedContext(doc, ir, metadata, diagnostics);

  return {
    snapshotHash: computeSnapshotHash(doc.raw),
    document: ir,
    derived,
  };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export type CompileDraftResult =
  | {
      ok: true;
      rawText: string;
      ir: AuteurScriptIR;
      envelope: AuteurEnvelope;
      diagnostics: DerivedDiagnosticIR[];
    }
  | {
      ok: false;
      errors: ValidationIssue[];
    };

/**
 * Validates an untrusted JSON draft (e.g. from full-draft generation) via Zod,
 * compiles it deterministically into canonical v0.4.0 plain text, and runs the Script Supervisor linter.
 */
export function compileAuteurDraft(
  draftInput: unknown,
  ruleOverrides?: LintRuleOverrides
): CompileDraftResult {
  const parsed = AuteurScriptDraftSchema.safeParse(draftInput);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  const normalizedDraft: AuteurScriptDraft = {
    ...parsed.data,
    stagingMacroBlocks: parsed.data.stagingMacroBlocks.map((block) => {
      const header = block.header.trim().toUpperCase();
      if (block.format === 'key_value') {
        return {
          ...block,
          header,
          kind: 'AESTHETIC',
        };
      }
      const inferredKind = classifyMacroBlock(header);
      return {
        ...block,
        header,
        kind: block.kind ?? (inferredKind === 'EXECUTION' ? 'CUSTOM' : inferredKind),
      };
    }),
  };

  const rawText = fromAuteurIR(normalizedDraft);
  const envelope = toAuteurEnvelope(rawText, ruleOverrides);

  return {
    ok: true,
    rawText,
    ir: envelope.document,
    envelope,
    diagnostics: envelope.derived.diagnostics,
  };
}
