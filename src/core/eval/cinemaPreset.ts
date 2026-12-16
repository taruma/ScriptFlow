import {parseAestheticLine} from '../aesthetic.ts';
import type {AuteurDocument, ExtractedMetadata} from '../types.ts';
import {
  compilePlainEnglishSceneSpec,
  expandDialogueModifiersToPlainEnglish,
  expandProseTokens,
  extractFramingOnlyDescriptor,
  formatCameraSlotLabel,
  isWideOrDistantFraming,
  resolveMomentCameras,
  splitIntoSentences,
  stripAestheticTokenMappings,
  truncateEvalText,
} from './plainEnglish.ts';
import type {
  CompiledCinemaEval,
  CompiledEvalItem,
  EvalCategory,
  EvalCompileOptions,
  EvalCustomQuestion,
  EvalEligibilityResult,
  EvalPresetId,
  EvalQuestionMeta,
  EvalQuestionSpec,
} from './types.ts';

const VISUAL_SUBSTATE_KINDS = new Set([
  'camera',
  'action',
  'block',
  'light',
  'onscreen_text',
]);

const AUDIO_SUBSTATE_KINDS = new Set(['dialogue', 'foley', 'score']);

function formatNaturalList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function appendUnrelatedFalseClause(falseDesc: string): string {
  const trimmed = falseDesc.trim().replace(/\.$/, '');
  return `${trimmed}, or the video depicts an unrelated scene.`;
}

function extractCharacterWardrobeHint(
  charName: string,
  doc: AuteurDocument,
  metadata: ExtractedMetadata
): string {
  const aesBlock = doc.stagingBlocks.find((b) => b.kind === 'AESTHETIC');
  if (!aesBlock) return '';
  const escaped = charName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const charRe = new RegExp(`\\b${escaped}\\b`, 'i');
  for (const line of aesBlock.lines) {
    const parsed = parseAestheticLine(line);
    if (parsed.type === 'kv' && parsed.key.trim().toLowerCase() === 'wardrobe') {
      const cleaned = stripAestheticTokenMappings(parsed.value, metadata);
      const segments = cleaned
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);
      const matching = segments.filter((s) => charRe.test(s));
      const rawHint = matching.length > 0 ? matching.join('; ') : cleaned;
      return truncateEvalText(rawHint, 120);
    }
  }
  return '';
}

function extractLocationSummary(doc: AuteurDocument, metadata: ExtractedMetadata): string {
  const aesBlock = doc.stagingBlocks.find((b) => b.kind === 'AESTHETIC');
  if (!aesBlock) return '';
  for (const line of aesBlock.lines) {
    const parsed = parseAestheticLine(line);
    if (parsed.type === 'kv' && parsed.key.trim().toLowerCase() === 'location') {
      return truncateEvalText(stripAestheticTokenMappings(parsed.value, metadata), 160);
    }
  }
  return '';
}

function buildSceneMatchGateQuestion(
  doc: AuteurDocument,
  metadata: ExtractedMetadata
): EvalQuestionSpec {
  const intentRaw = doc.stagingBlocks.find((b) => b.kind === 'INTENT')?.rawBody?.trim() ?? '';
  const intent = expandProseTokens(intentRaw, metadata);
  const location = extractLocationSummary(doc, metadata);
  const chars = metadata.characters.map((c) => c.name).join(', ');

  const summaryParts: string[] = [];
  if (chars) summaryParts.push(`characters: ${chars}`);
  if (location) summaryParts.push(`setting: ${location}`);
  if (intent) summaryParts.push(`premise: ${truncateEvalText(intent, 220)}`);

  const summaryText =
    summaryParts.length > 0 ? summaryParts.join('; ') : 'the specified setting, characters, and premise';

  return {
    type: 'noul',
    instructions: `Watching the attached video from start to finish, does it actually depict the same overall scene (${summaryText}) rather than an unrelated video or different setting?`,
    criteria: {
      true_description:
        'The attached video genuinely depicts the same overall scene, setting/location, characters, and core premise described above.',
      false_description:
        'The attached video depicts an unrelated scene, a completely different location/setting, different characters, or a different premise.',
    },
  };
}

export function buildAudioRubricText(
  hasDialogue: boolean,
  hasFoley: boolean,
  hasScore: boolean
): {
  instructions: string;
  criteria: [string, string, string, string];
} {
  const parts: string[] = [];
  if (hasDialogue) parts.push('spoken dialogue, speaker attributions, and vocal delivery tones');
  if (hasScore) parts.push('music cues');
  if (hasFoley) parts.push('sound effects, ambience, and non-verbal audio cues');

  const summary = formatNaturalList(parts);
  const shortParts: string[] = [];
  if (hasDialogue) shortParts.push('dialogue');
  if (hasScore) shortParts.push('music');
  if (hasFoley) shortParts.push('sound or non-verbal audio');
  const shortList = formatNaturalList(shortParts);

  return {
    instructions: `Evaluate how accurately the video delivers the specified ${summary}.`,
    criteria: [
      `Specified ${shortList} cues are largely absent, unintelligible, or blatantly out of sync.`,
      `Some ${shortList} cues are present, but key ${hasDialogue ? 'lines, speaker attributions, or ' : ''}sound cues are missing, altered, or mismatched.`,
      `Most specified ${shortList} cues are audible and well-timed, with only minor misses in subtle textures${hasDialogue ? ' or vocal nuance' : ''}.`,
      `All specified ${summary} are audible, well-synced, and naturally grounded in the scene.`,
    ],
  };
}

export function checkCinemaEvalEligibility(
  doc: AuteurDocument,
  _metadata?: ExtractedMetadata
): EvalEligibilityResult {
  const beats = doc.execution?.beats ?? [];
  let visualSubStateCount = 0;
  let audioSubStateCount = 0;

  for (const beat of beats) {
    for (const sub of beat.subStates) {
      if (VISUAL_SUBSTATE_KINDS.has(sub.kind)) {
        visualSubStateCount += 1;
      } else if (AUDIO_SUBSTATE_KINDS.has(sub.kind)) {
        audioSubStateCount += 1;
      }
    }
  }

  if (beats.length === 0) {
    return {
      status: 'empty',
      reason: 'Add at least one Moment line under [EXECUTION] to compile a Cinema evaluation.',
      beatCount: 0,
      visualSubStateCount: 0,
      audioSubStateCount: 0,
    };
  }

  if (visualSubStateCount === 0 && audioSubStateCount > 0) {
    return {
      status: 'audio_only',
      reason:
        'Cinema Eval checks visual staging, cameras, and execution sequences. Audio-only scripts without visual Sub-States are not supported yet.',
      beatCount: beats.length,
      visualSubStateCount,
      audioSubStateCount,
    };
  }

  return {
    status: 'eligible',
    beatCount: beats.length,
    visualSubStateCount,
    audioSubStateCount,
  };
}

function buildCustomQuestionSpec(cq: EvalCustomQuestion): EvalQuestionSpec {
  if (cq.type === 'choice') {
    const entries = Object.entries(cq.choiceCriteria ?? {}).filter(
      ([k, v]) => k.trim().length > 0 && v.trim().length > 0
    );
    const criteria =
      entries.length >= 2
        ? Object.fromEntries(entries)
        : {
            option_a: 'First option matches the video.',
            option_b: 'Second option matches the video.',
          };
    return {
      type: 'choice',
      instructions: cq.instructions.trim() || cq.label.trim(),
      criteria,
    };
  }

  if (cq.type === 'score') {
    const levels = (cq.scoreCriteria ?? []).map((s) => s.trim()).filter(Boolean);
    const criteria =
      levels.length >= 2
        ? levels
        : [
            'Fails to satisfy the criterion.',
            'Partially or inconsistently realized.',
            'Mostly realized with minor flaws.',
            'Completely and faithfully realized.',
          ];
    return {
      type: 'score',
      instructions: cq.instructions.trim() || cq.label.trim(),
      criteria,
    };
  }

  return {
    type: 'noul',
    instructions: cq.instructions.trim() || cq.label.trim(),
    criteria: {
      true_description: cq.trueDescription?.trim() || 'Satisfied accurately in the video.',
      false_description: cq.falseDescription?.trim() || 'Missing, contradicted, or inaccurate in the video.',
    },
  };
}

export function compileCinemaEval(
  doc: AuteurDocument,
  metadata: ExtractedMetadata,
  options: EvalCompileOptions = {}
): CompiledCinemaEval {
  const muteAudio = options.muteAudio === true;
  const mutedKeySet = new Set(options.mutedQuestionKeys ?? []);
  const customQuestions = options.customQuestions ?? [];

  const eligibility = checkCinemaEvalEligibility(doc, metadata);
  const resolvedCameras = resolveMomentCameras(doc, metadata);
  const plainEnglishSpec = compilePlainEnglishSceneSpec(doc, metadata, resolvedCameras);

  const items: CompiledEvalItem[] = [];
  const activeQuestions: Record<string, EvalQuestionSpec> = {};
  const usedKeys = new Set<string>();

  const register = (
    rawKey: string,
    question: EvalQuestionSpec,
    metaInput: Omit<EvalQuestionMeta, 'key' | 'muted' | 'muteReason'> & {forceMuted?: boolean}
  ) => {
    const cleanBase = rawKey.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 64) || 'check';
    let key = cleanBase;
    let n = 2;
    while (usedKeys.has(key)) {
      const suffix = `_${n}`;
      key = `${cleanBase.slice(0, 64 - suffix.length)}${suffix}`;
      n += 1;
    }
    usedKeys.add(key);

    const isAudioMuted = muteAudio && metaInput.isAudio;
    const isUserMuted = mutedKeySet.has(key) || metaInput.forceMuted === true;
    const muted = isAudioMuted || isUserMuted;
    const muteReason = isAudioMuted ? 'audio_muted' : isUserMuted ? 'user_muted' : undefined;

    const meta: EvalQuestionMeta = {
      key,
      category: metaInput.category,
      label: metaInput.label,
      ...(metaInput.macroStateId !== undefined ? {macroStateId: metaInput.macroStateId} : {}),
      ...(metaInput.momentNumber !== undefined ? {momentNumber: metaInput.momentNumber} : {}),
      ...(metaInput.subStateId !== undefined ? {subStateId: metaInput.subStateId} : {}),
      ...(metaInput.subtype !== undefined ? {subtype: metaInput.subtype} : {}),
      isAudio: metaInput.isAudio,
      isCustom: metaInput.isCustom,
      ...(metaInput.customId !== undefined ? {customId: metaInput.customId} : {}),
      muted,
      ...(muteReason ? {muteReason} : {}),
    };

    items.push({key, question, meta});
    if (!muted) {
      activeQuestions[key] = question;
    }
  };

  const beats = doc.execution?.beats ?? [];
  const hasDialogue = beats.some((b) => b.subStates.some((s) => s.kind === 'dialogue'));
  const hasFoley = beats.some((b) => b.subStates.some((s) => s.kind === 'foley'));
  const hasScore = beats.some((b) => b.subStates.some((s) => s.kind === 'score'));
  const hasAnyAudio = hasDialogue || hasFoley || hasScore;

  // 1. 5 Scene-Agnostic Preset Score Rubrics (0-3 linear)
  register(
    'score_overall_adherence',
    {
      type: 'score',
      instructions:
        'Evaluate how faithfully and completely the video executes the entire Scene Specification from Moment 1 through the final moment, considering visual storytelling, camera work, actions, audio, and lookbook continuity.',
      criteria: [
        'The video fails to follow the Scene Specification: key characters, settings, action sequence, or audio elements are mostly missing or unrecognizable.',
        'The video captures the general premise or atmosphere, but omits major moments, breaks chronology, or drops substantial camera, action, or audio elements.',
        'The video follows most moments, framing, and transitions in order, with only minor omissions, timing slips, or small continuity discrepancies.',
        'The video faithfully executes the full Scene Specification from Moment 1 through the final moment, preserving camera setups, actions, audio, transitions, and lookbook continuity.',
      ],
    },
    {category: 'score', label: 'Overall Adherence', isAudio: false, isCustom: false}
  );

  register(
    'score_aesthetic_consistency',
    {
      type: 'score',
      instructions:
        'Evaluate how accurately and consistently the video matches the Lookbook & Production Design (medium, locations, lighting, color palette, wardrobe, and props) across all shots.',
      criteria: [
        'Locations, lighting, color palette, wardrobe, or props contradict the specification or drift severely between shots.',
        'The overall visual style matches loosely, but noticeable wardrobe, prop, lighting, or character appearance drift occurs across cuts.',
        'Locations, lighting, palette, wardrobe, and props match well with only minor subtle inconsistencies across shots.',
        'Locations, lighting, color palette, character wardrobe, and key props remain completely consistent and faithful to the Lookbook across every shot.',
      ],
    },
    {category: 'score', label: 'Aesthetic Consistency', isAudio: false, isCustom: false}
  );

  register(
    'score_camera_and_continuity',
    {
      type: 'score',
      instructions:
        'Evaluate how faithfully the video executes the specified camera setups, shot sizes, angles, camera movement, editorial cuts, continuous holds, returns to earlier setups, and spatial orientation.',
      criteria: [
        'Camera framings, shot sizes, cuts, and spatial orientation rules are mostly ignored or severely broken.',
        'Some shots match the specified framing, but multiple planned cuts, continuous holds, match transitions, or spatial orientations fail.',
        'Most camera setups, movements, cuts, and spatial orientations work as specified, with only occasional framing or continuity errors.',
        'Every shot size, camera angle, movement, editorial cut, continuous hold, and spatial orientation matches the specification cleanly.',
      ],
    },
    {category: 'score', label: 'Camera & Continuity', isAudio: false, isCustom: false}
  );

  register(
    'score_action_and_chronology',
    {
      type: 'score',
      instructions:
        'Evaluate whether all moments occur in exact chronological order from Moment 1 to the end, and whether every physical action, posture, gesture, and prop or environment interaction is executed faithfully.',
      criteria: [
        'The sequence of moments is heavily scrambled, truncated, or missing most specified character actions.',
        'Early moments appear, but later moments are omitted or reordered, or several specific physical gestures and interactions are missing.',
        'Moments occur in chronological order and most physical actions are performed accurately, with only minor missed beats or subtle gesture inaccuracies.',
        'All moments from Moment 1 to the end unfold in exact chronological order with accurate physical blocking, postures, interactions, and character expressions.',
      ],
    },
    {category: 'score', label: 'Action & Chronology', isAudio: false, isCustom: false}
  );

  if (hasAnyAudio) {
    const tailoredAudio = buildAudioRubricText(hasDialogue, hasFoley, hasScore);
    register(
      'score_audio_and_dialogue',
      {
        type: 'score',
        instructions: tailoredAudio.instructions,
        criteria: tailoredAudio.criteria,
      },
      {category: 'score', label: 'Audio & Dialogue', isAudio: true, isCustom: false}
    );
  }

  // 2. Scene-Agnostic Choice Diagnostic: primary_failure_mode
  register(
    'primary_failure_mode',
    {
      type: 'choice',
      instructions:
        'Identify the single most significant primary failure mode (if any) in how the video adheres to the Scene Specification.',
      criteria: {
        no_major_failure:
          'The video faithfully executes the Scene Specification with no major adherence, continuity, camera, action, or audio failures.',
        omitted_later_states:
          'Later moments of the scene are missing, cut off early, or heavily compressed compared to the opening moments.',
        camera_or_cut_ignored:
          'Planned camera framings, cuts between setups, continuous holds, or returns to earlier camera setups are ignored or collapsed.',
        broken_shot_continuity:
          'Spatial or physical continuity breaks across cuts (e.g., flipped orientation, mismatched positions, or broken state persistence).',
        aesthetic_or_character_drift:
          'Character appearance, wardrobe, props, lighting, or environment drift noticeably from the Lookbook or across shots.',
        chronology_scrambled:
          'Events, shots, or physical actions occur out of chronological order relative to Moment 1 through the final moment.',
        missing_audio_or_dialogue:
          'Specified spoken lines, speaker voices, music cues, or sound / non-verbal audio cues are missing, garbled, or mismatched.',
        hallucinated_elements:
          'The video introduces prominent unprompted objects, characters, wardrobe, music, on-screen text, or actions that contradict the specification.',
        other: 'A major failure occurs that does not fit the specific categories above.',
      },
    },
    {category: 'choice', label: 'Primary Failure Mode', isAudio: false, isCustom: false}
  );

  // 2b. Scene Match Sanity Gate (detects unrelated/wrong video clips or severe off-script drift)
  register(
    'scene_matches_script',
    buildSceneMatchGateQuestion(doc, metadata),
    {category: 'gate', label: 'Scene & Premise Match', isAudio: false, isCustom: false}
  );

  // 3. Lookbook ([AESTHETIC]) Noul checks
  const aestheticBlock = doc.stagingBlocks.find((b) => b.kind === 'AESTHETIC');
  if (aestheticBlock) {
    aestheticBlock.lines.forEach((line, idx) => {
      const parsed = parseAestheticLine(line);
      if (parsed.type === 'kv' && parsed.value.trim()) {
        const cleanVal = stripAestheticTokenMappings(parsed.value, metadata);
        const keyLower = parsed.key.toLowerCase();
        register(
          `aes_${keyLower}`,
          {
            type: 'noul',
            instructions: `In the attached video, does the video faithfully match the Lookbook ${parsed.key} specification: "${cleanVal}"?`,
            criteria: {
              true_description: `The video accurately matches the specified ${keyLower} details consistently.`,
              false_description: appendUnrelatedFalseClause(
                `The video contradicts, omits, or drifts noticeably from the specified ${keyLower} details.`
              ),
            },
          },
          {
            category: 'aesthetic',
            label: `Lookbook: ${parsed.key}`,
            isAudio: keyLower === 'audio',
            isCustom: false,
          }
        );
      } else if (parsed.type === 'free' && parsed.raw.trim()) {
        const cleanVal = stripAestheticTokenMappings(parsed.raw, metadata);
        register(
          `aes_row_${idx + 1}`,
          {
            type: 'noul',
            instructions: `In the attached video, does the video faithfully match this Lookbook specification: "${cleanVal}"?`,
            criteria: {
              true_description: 'The video accurately matches this lookbook detail.',
              false_description: appendUnrelatedFalseClause(
                'The video contradicts or omits this lookbook detail.'
              ),
            },
          },
          {category: 'aesthetic', label: `Lookbook Row ${idx + 1}`, isAudio: false, isCustom: false}
        );
      }
    });
  }

  // 4. Continuity Rules ([LOGIC]) Noul checks
  const logicBlocks = doc.stagingBlocks.filter(
    (b) => b.kind === 'LOGIC' || b.kind === 'CONTINUITY PROTOCOL'
  );
  let logicRuleIdx = 0;
  for (const lb of logicBlocks) {
    const cleanBody = expandProseTokens(lb.rawBody.trim(), metadata);
    for (const sentence of splitIntoSentences(cleanBody)) {
      logicRuleIdx += 1;
      register(
        `logic_rule_${logicRuleIdx}`,
        {
          type: 'noul',
          instructions: `In the attached video, is this continuity rule obeyed across shots: "${sentence}"`,
          criteria: {
            true_description:
              'This spatial, physical, wardrobe, or sonic continuity rule is consistently obeyed throughout the attached video.',
            false_description:
              'The video depicts an unrelated scene, or violates/contradicts this continuity rule in one or more shots.',
          },
        },
        {category: 'logic', label: `Continuity Rule ${logicRuleIdx}`, isAudio: false, isCustom: false}
      );
    }
  }

  // Track slot subject context from [BLOCK] when camera descriptor is concise
  const slotFirstBlockContext = new Map<string, string>();
  for (let i = 0; i < beats.length; i += 1) {
    const cam = resolvedCameras[i];
    if (cam.slot && !slotFirstBlockContext.has(cam.slot)) {
      const firstBlock = beats[i].subStates.find((s) => s.kind === 'block');
      if (firstBlock && firstBlock.body.trim()) {
        slotFirstBlockContext.set(cam.slot, expandProseTokens(firstBlock.body.trim(), metadata));
      }
    }
  }

  // 5. Per-Moment (S1..Sn) Triad + Other + Link
  for (let i = 0; i < beats.length; i += 1) {
    const beat = beats[i];
    const cam = resolvedCameras[i];
    const mTag = `m${String(beat.index).padStart(2, '0')}`;
    const sId = `S${beat.index}`;

    // 5a. Entry CAM (only when the beat has a camera anchor or framing description)
    if (cam.resolvedFraming || cam.slot || i === 0) {
      let camInstruction = '';
      let camTrue = '';
      let camFalse = '';
      if (cam.transition === 'ESTABLISH') {
        camInstruction = `In Moment ${beat.index} in the attached video, does the video open with ${cam.cameraLabel} matching: "${cam.resolvedFraming}"?`;
        camTrue = `Moment ${beat.index} opens with the exact specified shot size, angle, setting, and subject placement.`;
        camFalse = appendUnrelatedFalseClause(
          `Moment ${beat.index} fails to establish this framing, uses the wrong shot scale/angle, or omits key elements.`
        );
      } else if (cam.transition === 'CUT') {
        camInstruction = `In Moment ${beat.index} in the attached video, does the video cut to a new ${cam.cameraLabel} matching: "${cam.resolvedFraming}"?`;
        camTrue = `The video visibly cuts to ${cam.cameraLabel} with the specified shot size, angle, and background.`;
        camFalse = appendUnrelatedFalseClause(
          'The cut is missing or the framing/environment does not match.'
        );
      } else if (cam.transition === 'HOLD') {
        camInstruction = `In Moment ${beat.index} in the attached video, does the video stay continuously on ${cam.cameraLabel} from Moment ${beat.index - 1} WITHOUT cutting away, maintaining: "${cam.resolvedFraming}"?`;
        camTrue = `Moment ${beat.index} stays in the exact same continuous shot as Moment ${beat.index - 1} with no unwanted cut.`;
        camFalse = appendUnrelatedFalseClause(
          `An unintended editorial cut occurs between Moment ${beat.index - 1} and Moment ${beat.index}, or the framing changes noticeably.`
        );
      } else if (cam.transition === 'RECALL') {
        camInstruction = `In Moment ${beat.index} in the attached video, does the video cut back to the earlier ${cam.cameraLabel} preserving its established shot scale, angle, and framing: "${cam.resolvedFraming}"?`;
        camTrue = `The video cuts cleanly back to ${cam.cameraLabel} with the established shot scale, angle, and any specified camera movement.`;
        camFalse = appendUnrelatedFalseClause(
          `The video fails to cut back to ${cam.cameraLabel}, stays on the wrong angle, or alters its established framing.`
        );
      } else if (cam.transition === 'MONTAGE') {
        camInstruction = `In Moment ${beat.index} in the attached video, does the shot match this camera framing, movement, and setting: "${cam.resolvedFraming}"?`;
        camTrue = `Moment ${beat.index} matches the specified shot size, camera angle/movement, location, and lighting.`;
        camFalse = appendUnrelatedFalseClause(
          `Moment ${beat.index} is missing or fails to match the specified camera framing, location, or lighting.`
        );
      } else {
        camInstruction = `In Moment ${beat.index} in the attached video, does the camera continue the framing from Moment ${beat.index - 1}?`;
        camTrue = `Camera framing continues smoothly from Moment ${beat.index - 1}.`;
        camFalse = appendUnrelatedFalseClause('Camera framing breaks unexpectedly.');
      }

      register(
        `${mTag}_cam`,
        {
          type: 'noul',
          instructions: camInstruction,
          criteria: {true_description: camTrue, false_description: camFalse},
        },
        {
          category: 'CAM',
          macroStateId: sId,
          momentNumber: beat.index,
          subtype: cam.transition,
          label: `${cam.slot ? cam.cameraLabel : truncateEvalText(cam.resolvedFraming || 'Shot Framing', 60)} (${cam.transition})`,
          isAudio: false,
          isCustom: false,
        }
      );
    }

    // Additional mid-line [CAM] transitions
    cam.midLineCameras.forEach((midCam, midIdx) => {
      register(
        `${mTag}_cam_${midIdx + 2}`,
        {
          type: 'noul',
          instructions: `Within Moment ${beat.index} in the attached video, does a mid-moment cut occur to ${midCam.slot ? midCam.cameraLabel : 'the next shot'} matching: "${midCam.resolvedFraming}"?`,
          criteria: {
            true_description: `The mid-moment camera cut and framing match "${midCam.resolvedFraming}".`,
            false_description: appendUnrelatedFalseClause(
              'The mid-moment camera cut is missing or does not match the specified framing.'
            ),
          },
        },
        {
          category: 'CAM',
          macroStateId: sId,
          momentNumber: beat.index,
          subStateId: midCam.subStateId,
          subtype: 'MID_CUT',
          label: `Mid-moment ${midCam.cameraLabel}: ${truncateEvalText(midCam.resolvedFraming, 50)}`,
          isAudio: false,
          isCustom: false,
        }
      );
    });

    // 5b. ACT / AUDIO / OTHER sub-states in this Moment (tracking activeFraming across mid-line [CAM] cuts)
    let actCount = 0;
    let foleyCount = 0;
    let dlgCount = 0;
    let scoreCount = 0;
    let otherCount = 0;
    let activeFraming = cam.resolvedFraming;
    let midCamCursor = 0;
    let sawFirstCam = false;

    for (const sub of beat.subStates) {
      const subId = `${sId}.${sub.index + 1}`;
      if (sub.kind === 'camera') {
        if (!sawFirstCam) {
          sawFirstCam = true;
        } else {
          const midCam = cam.midLineCameras[midCamCursor];
          midCamCursor += 1;
          if (midCam?.resolvedFraming) {
            activeFraming = midCam.resolvedFraming;
          }
        }
        continue;
      }

      const isWideMoment = isWideOrDistantFraming(activeFraming);

      if (sub.kind === 'action') {
        actCount += 1;
        const body = expandProseTokens(sub.body, metadata);
        register(
          `${mTag}_act_${actCount}`,
          {
            type: 'noul',
            instructions: `In Moment ${beat.index} in the attached video, does this physical action occur: "${body}"?`,
            criteria: {
              true_description: `The specified action, posture, and gesture occur clearly in Moment ${beat.index}.`,
              false_description: appendUnrelatedFalseClause(
                `The action is missing, incomplete, performed inaccurately, or contradicted in Moment ${beat.index}.`
              ),
            },
          },
          {
            category: 'ACT',
            macroStateId: sId,
            momentNumber: beat.index,
            subStateId: subId,
            subtype: 'action',
            label: body,
            isAudio: false,
            isCustom: false,
          }
        );
      } else if (sub.kind === 'foley') {
        foleyCount += 1;
        const sound = expandProseTokens(sub.body, metadata);
        register(
          `${mTag}_audio_foley_${foleyCount}`,
          {
            type: 'noul',
            instructions: `During Moment ${beat.index} in the attached video, is this sound or non-verbal audio cue heard clearly and naturally: "${sound}"?`,
            criteria: {
              true_description: `The specified sound or non-verbal audio cue ("${sound}") is audible and fits the on-screen timing.`,
              false_description: appendUnrelatedFalseClause(
                'The specified sound or audio cue is missing, unintelligible, or replaced by inappropriate noise or music.'
              ),
            },
          },
          {
            category: 'AUDIO',
            macroStateId: sId,
            momentNumber: beat.index,
            subStateId: subId,
            subtype: 'foley',
            label: `Cue: ${sound}`,
            isAudio: true,
            isCustom: false,
          }
        );
      } else if (sub.kind === 'score') {
        scoreCount += 1;
        const cue = expandProseTokens(sub.body, metadata);
        register(
          `${mTag}_audio_score_${scoreCount}`,
          {
            type: 'noul',
            instructions: `During Moment ${beat.index} in the attached video, is this music cue present: "${cue}"?`,
            criteria: {
              true_description: 'The specified musical cue is audible as described.',
              false_description: appendUnrelatedFalseClause(
                'The musical cue is missing or does not match.'
              ),
            },
          },
          {
            category: 'AUDIO',
            macroStateId: sId,
            momentNumber: beat.index,
            subStateId: subId,
            subtype: 'score',
            label: `Score: ${cue}`,
            isAudio: true,
            isCustom: false,
          }
        );
      } else if (sub.kind === 'dialogue' && sub.dialogue) {
        dlgCount += 1;
        const d = sub.dialogue;
        const mod = expandDialogueModifiersToPlainEnglish(d.modifiers);
        const isInterrupted = d.line.startsWith('—') || d.line.endsWith('—');
        const interruptedNote = isInterrupted
          ? ' (spoken as part of an interrupted phrase broken by breath/cough)'
          : '';

        register(
          `${mTag}_audio_dlg_${dlgCount}_line`,
          {
            type: 'noul',
            instructions: `During Moment ${beat.index} in the attached video, is the spoken dialogue line "${d.line}"${interruptedNote} heard accurately and intelligibly?`,
            criteria: {
              true_description: `The words "${d.line}" are spoken intelligibly and accurately during Moment ${beat.index}.`,
              false_description: appendUnrelatedFalseClause(
                'The line is missing, cut off, heavily garbled, or altered to different words.'
              ),
            },
          },
          {
            category: 'AUDIO',
            macroStateId: sId,
            momentNumber: beat.index,
            subStateId: subId,
            subtype: 'dialogue_line',
            label: `Line: "${d.line}"`,
            isAudio: true,
            isCustom: false,
          }
        );

        let speakerInstruction = '';
        let speakerTrue = '';
        let speakerFalse = '';

        if (mod.presence === 'off-screen') {
          speakerInstruction = `During Moment ${beat.index} in the attached video, is the line "${d.line}" spoken in ${d.speaker}'s voice while ${d.speaker} remains off-screen?`;
          speakerTrue = `The voice matches ${d.speaker}'s vocal identity and ${d.speaker} is off-screen while the camera stays on another subject.`;
          speakerFalse = `The wrong voice speaks, or ${d.speaker} is unexpectedly shown speaking on-screen.`;
        } else if (mod.presence === 'voice-over') {
          speakerInstruction = `During Moment ${beat.index} in the attached video, is the line "${d.line}" delivered as ${d.speaker}'s voice-over?`;
          speakerTrue = `The line is spoken in ${d.speaker}'s voice as non-diegetic or narrative voice-over.`;
          speakerFalse = `The wrong voice speaks or the delivery contradicts voice-over framing.`;
        } else if (mod.presence === 'pre-lap') {
          speakerInstruction = `During Moment ${beat.index} in the attached video, is the line "${d.line}" spoken in ${d.speaker}'s voice as an audio pre-lap?`;
          speakerTrue = `The line is spoken in ${d.speaker}'s voice leading into the visual transition.`;
          speakerFalse = `The wrong voice speaks or the pre-lap timing is missing.`;
        } else if (isWideMoment) {
          speakerInstruction = `During Moment ${beat.index} in the attached video, is the line "${d.line}" spoken in ${d.speaker}'s voice (matching ${d.speaker}'s established vocal identity)?`;
          speakerTrue = `The voice clearly matches ${d.speaker}'s established vocal identity.`;
          speakerFalse = `A different character's voice speaks the line, or no voice matching ${d.speaker} is heard.`;
        } else {
          speakerInstruction = `During Moment ${beat.index} in the attached video, is the line "${d.line}" spoken by ${d.speaker} (matching ${d.speaker}'s voice and on-screen presence)?`;
          speakerTrue = `The line is clearly attributed to ${d.speaker} with matching voice and on-screen presence.`;
          speakerFalse = `The wrong character speaks the line, lips/presence contradict attribution, or voice identity mismatches.`;
        }

        register(
          `${mTag}_audio_dlg_${dlgCount}_speaker`,
          {
            type: 'noul',
            instructions: speakerInstruction,
            criteria: {
              true_description: speakerTrue,
              false_description: appendUnrelatedFalseClause(speakerFalse),
            },
          },
          {
            category: 'AUDIO',
            macroStateId: sId,
            momentNumber: beat.index,
            subStateId: subId,
            subtype: 'dialogue_speaker',
            label: `Speaker: ${d.speaker}${mod.presence !== 'unspecified' ? ` (${mod.presence})` : isWideMoment ? ' (wide/voice)' : ''}`,
            isAudio: true,
            isCustom: false,
          }
        );

        if (mod.deliveryPlain.length > 0) {
          const deliveryStr = mod.deliveryPlain.join(', ');
          register(
            `${mTag}_audio_dlg_${dlgCount}_delivery`,
            {
              type: 'noul',
              instructions: `During Moment ${beat.index} in the attached video, does ${d.speaker} deliver "${d.line}" with a "${deliveryStr}" vocal tone and pacing?`,
              criteria: {
                true_description: `The vocal tone, breath, and pacing match "${deliveryStr}".`,
                false_description: appendUnrelatedFalseClause(
                  `The vocal delivery feels flat/generic or contradicts "${deliveryStr}".`
                ),
              },
            },
            {
              category: 'AUDIO',
              macroStateId: sId,
              momentNumber: beat.index,
              subStateId: subId,
              subtype: 'dialogue_delivery',
              label: `Delivery: ${deliveryStr}`,
              isAudio: true,
              isCustom: false,
            }
          );
        }
      } else if (sub.kind === 'timestamp') {
        continue;
      } else {
        otherCount += 1;
        const body = expandProseTokens(sub.body, metadata);
        const upperTag = (sub.tag ?? '').trim().toUpperCase();
        let inst = upperTag
          ? `In Moment ${beat.index} in the attached video, is this [${upperTag}] element realized as specified: "${body}"?`
          : `In Moment ${beat.index} in the attached video, is this specified element realized: "${body}"?`;
        if (sub.kind === 'light') {
          inst = `In Moment ${beat.index} in the attached video, does the lighting behave as specified: "${body}"?`;
        } else if (sub.kind === 'block') {
          inst = `In Moment ${beat.index} in the attached video, does the staging and spatial blocking match: "${body}"?`;
        } else if (sub.kind === 'onscreen_text') {
          inst = `In Moment ${beat.index} in the attached video, does the on-screen text "${body}" appear legibly as specified?`;
        } else if (sub.kind === 'state_boundary') {
          inst = `In Moment ${beat.index} in the attached video, is this boundary condition realized: "${body}"?`;
        } else if (sub.kind === 'tier2' && upperTag === 'TRANS') {
          inst = `At the end of Moment ${beat.index} in the attached video, does the transition into the next moment execute as specified: "${body}"?`;
        } else if (sub.kind === 'tier2' && (upperTag === 'EDIT' || upperTag === 'CUT')) {
          inst = `In Moment ${beat.index} in the attached video, does the editing or cut behavior match: "${body}"?`;
        } else if (sub.kind === 'tier2' && upperTag === 'ENV') {
          inst = `In Moment ${beat.index} in the attached video, is the environment and atmosphere realized as specified: "${body}"?`;
        } else if (sub.kind === 'tier2' && (upperTag === 'VFX' || upperTag === 'FX')) {
          inst = `In Moment ${beat.index} in the attached video, is the visual effect executed as specified: "${body}"?`;
        } else if (sub.kind === 'tier2' && upperTag === 'FOCUS') {
          inst = `In Moment ${beat.index} in the attached video, do focus and depth of field behave as specified: "${body}"?`;
        } else if (sub.kind === 'tier2' && upperTag === 'PROP') {
          inst = `In Moment ${beat.index} in the attached video, is this prop detail clearly visible and accurate: "${body}"?`;
        }

        register(
          `${mTag}_other_${otherCount}`,
          {
            type: 'noul',
            instructions: inst,
            criteria: {
              true_description: `This specified element is accurately realized in Moment ${beat.index}.`,
              false_description: appendUnrelatedFalseClause(
                `This specified element is missing, contradicted, or inaccurately realized in Moment ${beat.index}.`
              ),
            },
          },
          {
            category: 'OTHER',
            macroStateId: sId,
            momentNumber: beat.index,
            subStateId: subId,
            subtype: upperTag || sub.kind,
            label: `${upperTag ? `[${upperTag}] ` : ''}${body}`,
            isAudio: false,
            isCustom: false,
          }
        );
      }
    }

    // 5c. Exit-camera & [TRANS]-aware LINK transition check (S{i} -> S{i+1}) with concise framing summaries
    if (i > 0) {
      const prevBeat = beats[i - 1];
      const prevCam = resolvedCameras[i - 1];
      const prevExitCam =
        prevCam.midLineCameras.length > 0
          ? prevCam.midLineCameras[prevCam.midLineCameras.length - 1]
          : prevCam;
      const fmtLinkSetup = (slot: string | null, label: string, framing: string, momentNum: number) => {
        const concise = truncateEvalText(framing, 65);
        if (slot) {
          return concise ? `${label} ("${concise}")` : label;
        }
        return concise ? `Moment ${momentNum} shot ("${concise}")` : `Moment ${momentNum} shot`;
      };
      const setupA = fmtLinkSetup(
        prevExitCam.slot,
        prevExitCam.cameraLabel,
        prevExitCam.resolvedFraming,
        prevBeat.index
      );
      const setupB = fmtLinkSetup(cam.slot, cam.cameraLabel, cam.resolvedFraming, beat.index);

      const prevTransNodes = prevBeat.subStates.filter(
        (s) => s.kind === 'tier2' && s.tag?.trim().toUpperCase() === 'TRANS'
      );
      const prevTransText = prevTransNodes.map((s) => expandProseTokens(s.body, metadata)).join(' ');
      const transRequestsContinuous =
        /\b(?:continuous|unbroken|no\s+cut|without\s+cut|motion-follow|one\s+take|oner)\b/i.test(
          prevTransText
        );

      let linkInst = '';
      let linkTrue = '';
      let linkFalse = '';

      if (cam.transition === 'HOLD' || cam.transition === 'NONE') {
        linkInst = `In the attached video, does ${setupA} continue directly from Moment ${prevBeat.index} into Moment ${beat.index} (${setupB}) in one continuous, unbroken shot with NO editorial cut, while remaining in chronological order?`;
        linkTrue = `Moment ${beat.index} continues seamlessly from Moment ${prevBeat.index} in the exact same uninterrupted shot with zero cut.`;
        linkFalse = `An editorial cut occurs between Moment ${prevBeat.index} and Moment ${beat.index}, chronological continuity breaks, or the video depicts an unrelated scene.`;
      } else if (transRequestsContinuous) {
        linkInst = `In the attached video, does ${setupA} continue from Moment ${prevBeat.index} into Moment ${beat.index} (${setupB}) via the specified continuous follow ("${truncateEvalText(prevTransText, 110)}") with NO hard editorial cut, while remaining in chronological order?`;
        linkTrue = `Moment ${beat.index} follows Moment ${prevBeat.index} smoothly via the specified continuous camera transition without a hard cut.`;
        linkFalse = `A hard editorial cut interrupts the continuous transition between Moment ${prevBeat.index} and Moment ${beat.index}, chronological continuity breaks, or the video depicts an unrelated scene.`;
      } else if (cam.transition === 'MONTAGE') {
        linkInst = `In the attached video, after Moment ${prevBeat.index} (${setupA}) finishes, does the video execute a clean editorial transition to Moment ${beat.index} (${setupB}) in chronological order, preserving spatial orientation?`;
        linkTrue = `Moment ${beat.index} (${setupB}) follows Moment ${prevBeat.index} (${setupA}) via a clean editorial transition with intact spatial orientation.`;
        linkFalse = `Moment ${beat.index} is missing or out of order, fails to transition cleanly from ${setupA} to ${setupB}, or the video depicts an unrelated scene.`;
      } else {
        linkInst = `In the attached video, after Moment ${prevBeat.index} (${setupA}) finishes, does the video execute a clean editorial cut to Moment ${beat.index} (${setupB}) in chronological order, preserving spatial orientation?`;
        linkTrue = `Moment ${beat.index} (${setupB}) follows Moment ${prevBeat.index} (${setupA}) via a clean editorial cut with intact spatial orientation.`;
        linkFalse = `Moment ${beat.index} is missing or out of order, fails to execute a clean cut from ${setupA} to ${setupB}, or the video depicts an unrelated scene.`;
      }

      register(
        `link_m${String(prevBeat.index).padStart(2, '0')}_m${String(beat.index).padStart(2, '0')}`,
        {
          type: 'noul',
          instructions: linkInst,
          criteria: {true_description: linkTrue, false_description: linkFalse},
        },
        {
          category: 'LINK',
          macroStateId: sId,
          momentNumber: beat.index,
          subtype: transRequestsContinuous ? 'CONTINUOUS_TRANS' : cam.transition,
          label: `S${prevBeat.index} -> S${beat.index} (${transRequestsContinuous ? 'CONTINUOUS_TRANS' : cam.transition})`,
          isAudio: false,
          isCustom: false,
        }
      );
    }
  }

  // 6. Scene-wide Consistency (Non-vacuous Character + Recalled Camera Setups)
  for (const ch of metadata.characters) {
    const wardrobeHint = extractCharacterWardrobeHint(ch.name, doc, metadata);
    register(
      `consistency_char_${ch.name.toLowerCase()}`,
      {
        type: 'noul',
        instructions: `In the attached video, does ${ch.name}${wardrobeHint ? ` (${wardrobeHint})` : ''} actually appear AND maintain consistent facial identity and wardrobe across shots?`,
        criteria: {
          true_description: `${ch.name} visibly appears in the attached video and maintains consistent facial identity and Lookbook-specified wardrobe across shots.`,
          false_description: `${ch.name} does not appear, ${ch.name}'s identity or wardrobe drifts inconsistently, or the video depicts an unrelated scene.`,
        },
      },
      {
        category: 'consistency',
        label: `Character Consistency: ${ch.name}`,
        isAudio: false,
        isCustom: false,
      }
    );
  }

  const recalledSlots = new Set<string>();
  for (const rc of resolvedCameras) {
    if (rc.transition === 'RECALL' && rc.slot) {
      recalledSlots.add(rc.slot);
    }
  }
  for (const slot of recalledSlots) {
    const label = formatCameraSlotLabel(slot);
    const appearances = resolvedCameras
      .filter((rc) => rc.slot === slot)
      .map((rc) => `Moment ${rc.momentNumber}`)
      .join(', ');
    const rawOpening = expandProseTokens(metadata.cameraSlots[slot]?.firstDescriptor ?? '', metadata);
    const framingAnchor =
      extractFramingOnlyDescriptor(rawOpening) ||
      resolvedCameras.find((rc) => rc.slot === slot)?.resolvedFraming ||
      '';
    const blockHint = slotFirstBlockContext.get(slot);
    const fullAnchor = truncateEvalText(
      blockHint ? `${framingAnchor} (${blockHint})` : framingAnchor,
      130
    );
    register(
      `consistency_${slot.toLowerCase().replace(/\s+/g, '_')}`,
      {
        type: 'noul',
        instructions: `In the attached video, do shots matching ${label} ("${fullAnchor}") actually appear across ${appearances} and preserve consistent camera angle, shot scale, axis orientation, and background landmarks?`,
        criteria: {
          true_description: `Shots matching ${label} genuinely appear across ${appearances} in the attached video with consistent angle, framing, axis orientation, and background landmarks.`,
          false_description: `These recurring camera shots are missing, angle/direction/landmarks drift inconsistently, or the video depicts an unrelated scene.`,
        },
      },
      {
        category: 'consistency',
        label: `Camera Setup Consistency: ${label} (${appearances})`,
        isAudio: false,
        isCustom: false,
      }
    );
  }

  // 7. User-added Custom Questions
  for (const cq of customQuestions) {
    const spec = buildCustomQuestionSpec(cq);
    const category: EvalCategory = 'custom';
    register(`custom_${cq.id}`, spec, {
      category,
      label: cq.label.trim() || truncateEvalText(cq.instructions, 60),
      ...(cq.momentNumber !== undefined
        ? {momentNumber: cq.momentNumber, macroStateId: `S${cq.momentNumber}`}
        : {}),
      subtype: cq.type,
      isAudio: false,
      isCustom: true,
      customId: cq.id,
      forceMuted: !cq.enabled,
    });
  }

  const activeCount = Object.keys(activeQuestions).length;
  return {
    presetId: 'cinema_v1',
    eligibility,
    plainEnglishSpec,
    resolvedCameras,
    items,
    activeQuestions,
    totalCompiledCount: items.length,
    activeCount,
    mutedCount: items.length - activeCount,
    hasDialogue,
    hasFoley,
    hasScore,
  };
}

export function compileEvalForPreset(
  presetId: EvalPresetId,
  doc: AuteurDocument,
  metadata: ExtractedMetadata,
  options: EvalCompileOptions = {}
): CompiledCinemaEval {
  switch (presetId) {
    case 'cinema_v1':
    default:
      return compileCinemaEval(doc, metadata, options);
  }
}
