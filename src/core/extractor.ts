import {
  extractAestheticStandaloneReferences,
  extractAestheticTokenSegments,
  parseAestheticLine,
} from './aesthetic.ts';
import type {SceneTopology} from './irSchemas.ts';
import {parseCameraTag} from './parser.ts';
import type {
  AestheticToken,
  AuteurDocument,
  BeatCameraLink,
  CameraSlotDefinition,
  CharacterBinding,
  ExtractedMetadata,
  StagingVisualReference,
} from './types.ts';

const CHARACTER_BINDING_REGEX =
  /(@[A-Za-z0-9_-]+)\s+[aA][sS]\s+([A-Za-z0-9_-]+(?:\s+(?!(?:and|with|locked|in|on|at|from|who|a|an|the|as|pressing|confronting|facing|featuring|set)\b)[A-Z][A-Za-z0-9_-]+)*)(?:\s*\(\s*[vV][oO][iI][cC][eE]\s*:\s*(@[A-Za-z0-9_-]+)\s*\))?/g;

const CONTINUATION_REF_REGEX = /(?:@video[A-Za-z0-9_-]*|@?PREVIOUS_CLIP)\b/i;

export function extractCharacterBindings(doc: AuteurDocument): CharacterBinding[] {
  const results: CharacterBinding[] = [];
  const seen = new Set<string>();

  for (const block of doc.stagingBlocks) {
    block.lines.forEach((line, offset) => {
      const lineIndex = block.contentStartLine + offset;
      CHARACTER_BINDING_REGEX.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = CHARACTER_BINDING_REGEX.exec(line)) !== null) {
        const ref = match[1];
        const name = match[2].trim();
        const voiceRef = match[3] || undefined;
        const key = `${ref.toLowerCase()}::${name.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            ref,
            name,
            ...(voiceRef ? {voiceRef} : {}),
            sourceBlock: block.name,
            lineIndex,
          });
        }
      }
    });
  }

  return results;
}

export function extractAestheticTokens(doc: AuteurDocument): AestheticToken[] {
  const results: AestheticToken[] = [];
  const seen = new Set<string>();

  for (const block of doc.stagingBlocks) {
    if (block.kind !== 'AESTHETIC') continue;

    block.lines.forEach((line, offset) => {
      const lineIndex = block.contentStartLine + offset;
      const parsed = parseAestheticLine(line);
      const category = parsed.type === 'kv' ? parsed.key : undefined;
      const remainder = parsed.type === 'kv' ? parsed.value : parsed.raw;

      for (const {description, token, reference} of extractAestheticTokenSegments(remainder)) {
        if (!seen.has(token)) {
          seen.add(token);
          results.push({
            token,
            description,
            ...(category ? {category} : {}),
            ...(reference ? {reference} : {}),
            lineIndex,
          });
        }
      }
    });
  }

  return results;
}

export function extractStagingVisualReferences(doc: AuteurDocument): StagingVisualReference[] {
  const results: StagingVisualReference[] = [];
  const seen = new Set<string>();

  for (const block of doc.stagingBlocks) {
    if (block.kind !== 'AESTHETIC') continue;

    block.lines.forEach((line, offset) => {
      const lineIndex = block.contentStartLine + offset;
      const parsed = parseAestheticLine(line);
      const category = parsed.type === 'kv' ? parsed.key : undefined;
      const remainder = parsed.type === 'kv' ? parsed.value : parsed.raw;

      for (const {description, reference} of extractAestheticStandaloneReferences(remainder)) {
        const key = reference.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            ref: reference,
            description,
            ...(category ? {category} : {}),
            sourceBlock: block.name,
            lineIndex,
          });
        }
      }
    });
  }

  return results;
}

export function detectContinuationContext(doc: AuteurDocument): boolean {
  for (const block of doc.stagingBlocks) {
    if (block.kind === 'CONTINUITY PROTOCOL') {
      return true;
    }
    if (CONTINUATION_REF_REGEX.test(block.rawBody)) {
      return true;
    }
  }
  return false;
}

const OPENING_CAMERA_TAG_REGEX = /^\[([A-Z0-9 _-]+)\](?:\s+([\s\S]*))?$/;

function extractOpeningCameraAnchor(doc: AuteurDocument): {slot: string; descriptor: string} | null {
  const opening = doc.stagingBlocks.find((block) => block.kind === 'OPENING');
  if (!opening) return null;

  const trimmed = opening.rawBody.trim();
  if (!trimmed) return null;

  const match = OPENING_CAMERA_TAG_REGEX.exec(trimmed);
  if (!match) return null;

  const camera = parseCameraTag(match[1].trim(), '');
  if (!camera || !camera.isNumbered || !camera.slot) return null;

  const remainder = (match[2] ?? '').trim();
  const firstChunk = remainder.split(/[.\n]/)[0]?.trim() ?? '';

  return {
    slot: camera.slot,
    descriptor: firstChunk,
  };
}

export function extractCameraContinuity(doc: AuteurDocument): {
  cameraSlots: Record<string, CameraSlotDefinition>;
  beatLinks: BeatCameraLink[];
} {
  const cameraSlots: Record<string, CameraSlotDefinition> = {};
  const beatLinks: BeatCameraLink[] = [];
  const openingAnchor = extractOpeningCameraAnchor(doc);

  if (!doc.execution) {
    return {cameraSlots, beatLinks};
  }

  let prevSlot: string | null = null;
  let hasPrevBeat = false;

  for (const beat of doc.execution.beats) {
    const camNodes = beat.subStates.filter((s) => s.kind === 'camera' && s.camera);

    if (camNodes.length === 0) {
      beatLinks.push({
        beatIndex: beat.index,
        slot: prevSlot,
        descriptor: '',
        transition: 'NONE',
        connectsFromPrevious: hasPrevBeat && prevSlot !== null,
        isCutFromPrevious: false,
      });
      hasPrevBeat = true;
      continue;
    }

    const entryCam = camNodes[0].camera!;

    if (!entryCam.isNumbered || !entryCam.slot) {
      beatLinks.push({
        beatIndex: beat.index,
        slot: null,
        descriptor: entryCam.descriptor,
        transition: 'MONTAGE',
        connectsFromPrevious: false,
        isCutFromPrevious: hasPrevBeat,
      });
    } else {
      const {slot, descriptor} = entryCam;
      const alreadyDefined = Boolean(cameraSlots[slot]);

      if (!hasPrevBeat) {
        beatLinks.push({
          beatIndex: beat.index,
          slot,
          descriptor,
          transition: 'ESTABLISH',
          connectsFromPrevious: false,
          isCutFromPrevious: false,
        });
      } else if (prevSlot === slot) {
        beatLinks.push({
          beatIndex: beat.index,
          slot,
          descriptor,
          transition: 'HOLD',
          connectsFromPrevious: true,
          isCutFromPrevious: false,
        });
      } else if (alreadyDefined) {
        beatLinks.push({
          beatIndex: beat.index,
          slot,
          descriptor,
          transition: 'RECALL',
          connectsFromPrevious: false,
          isCutFromPrevious: true,
        });
      } else {
        beatLinks.push({
          beatIndex: beat.index,
          slot,
          descriptor,
          transition: 'CUT',
          connectsFromPrevious: false,
          isCutFromPrevious: true,
        });
      }
    }

    for (const camNode of camNodes) {
      const cam = camNode.camera!;
      if (!cam.isNumbered || !cam.slot) {
        prevSlot = null;
        continue;
      }
      if (!cameraSlots[cam.slot]) {
        cameraSlots[cam.slot] = {
          slot: cam.slot,
          firstBeatIndex: beat.index,
          firstDescriptor:
            cam.descriptor || (openingAnchor?.slot === cam.slot ? openingAnchor.descriptor : ''),
          lineIndex: beat.lineIndex,
        };
      }
      prevSlot = cam.slot;
    }

    hasPrevBeat = true;
  }

  return {cameraSlots, beatLinks};
}

export function inferSceneTopologyFromDocument(
  doc: AuteurDocument,
  metadata?: ExtractedMetadata
): SceneTopology {
  if (!doc.execution || doc.execution.beats.length === 0) {
    return 'empty';
  }

  const resolvedMeta = metadata ?? extractMetadata(doc);
  const numberedSlots = new Set<string>();
  let hasMontage = false;

  for (const link of resolvedMeta.beatLinks) {
    if (link.transition === 'MONTAGE') {
      hasMontage = true;
    } else if (link.slot) {
      numberedSlots.add(link.slot.toUpperCase());
    }
  }
  for (const slot of Object.keys(resolvedMeta.cameraSlots)) {
    numberedSlots.add(slot.toUpperCase());
  }

  if (hasMontage && numberedSlots.size > 0) return 'mixed';
  if (hasMontage) return 'discontinuous_montage';
  if (numberedSlots.size === 1) return 'continuous_oner';
  if (numberedSlots.size > 1) return 'multi_camera_coverage';
  return 'mixed';
}

export function extractMetadata(doc: AuteurDocument): ExtractedMetadata {
  const characters = extractCharacterBindings(doc);
  const aestheticTokens = extractAestheticTokens(doc);
  const stagingReferences = extractStagingVisualReferences(doc);
  const hasContinuationContext = detectContinuationContext(doc);
  const {cameraSlots, beatLinks} = extractCameraContinuity(doc);

  return {
    characters,
    aestheticTokens,
    stagingReferences,
    cameraSlots,
    beatLinks,
    hasContinuationContext,
  };
}
