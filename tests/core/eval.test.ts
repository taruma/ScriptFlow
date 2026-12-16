import {describe, expect, it} from 'vitest';
import {
  buildEvalReport,
  buildEvalTelemetry,
  checkCinemaEvalEligibility,
  classifyNoulProbability,
  compileEvalForPreset,
  computeEvalBaselineDelta,
  EVAL_BRIEF_CONTEXT_HEADER,
  EVAL_SPEC_GROUNDING_HEADER,
  extractFramingOnlyDescriptor,
  extractMetadata,
  filterEvalReport,
  filterEvalReportIgnoreAudio,
  makeTrackCellKey,
  parseAuteurScript,
  resolveEvalItemTrack,
  wrapPlainEnglishSpecForEval,
  type EvalAnswer,
} from '../../src/core/index.ts';
import {BUNDLED_EXAMPLES} from '../../src/data/examples/index.ts';

const CINEMA_TEST_SCRIPT = `
[INTENT]
Quiet tension on a rain-slicked pier as @char1 as Maya confronts @char2 as Eli over a missing ledger.

[LOGIC]
@char1 holds a rusted lantern in her left hand throughout the scene.
No artificial background music plays until Moment 3.

[AESTHETIC]
Location: Timber pier over dark harbor water at dusk -> LOC01
Wardrobe: @char1 in a dry dark wool coat -> WRD01; @char2 in soaked canvas jacket -> WRD02
Lighting: Cold overcast dusk with warm amber lantern practical -> LGT01

[OPENING]
[CAM 01] Wide shot from the pilings looking down LOC01 as fog drifts past the lanterns.

[EXECUTION]
[CAM 01] EWS from pilings, as fog drifts past -> [ACT] @char1 walks slowly in dry WRD01 along LOC01 -> Maya says {Did you bring the ledger?} -> <heavy boots on wet timber> -> [TRANS] continuous tracking forward into closer angle
[CAM 02] Tight MCU on @char2, lantern-lit left cheek -> [ACT] @char2 stares down at the water -> Eli says (O.S.) {I dropped it.} -> Maya says (hoarse whisper) {Look at me.}
[CAM 01] -> [ACT] @char1 raises the lantern -> <a sharp, ragged exhale> -> (low cello drone enters quietly) -> [ENV] harbor bell clangs in distance
[CAM 01] stay on @char1 -> [ACT] @char2 reaches into WRD02 pocket -> Maya says (V.O.) {Too late.}
`.trim();

describe('core eval compiler and report engine', () => {
  it('compiles plain-English scene specification without leaking Auteur Script jargon', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    expect(compiled.eligibility.status).toBe('eligible');
    expect(compiled.plainEnglishSpec).toContain('[SCENE SPECIFICATION]');
    expect(compiled.plainEnglishSpec).toContain('Chronological Scene Moments:');
    expect(compiled.plainEnglishSpec).toContain('Camera Setup 1');
    expect(compiled.plainEnglishSpec).toContain('Sound / non-verbal audio cue:');

    const wrapped = wrapPlainEnglishSpecForEval(compiled.plainEnglishSpec);
    expect(wrapped).toContain(EVAL_SPEC_GROUNDING_HEADER);
    expect(wrapPlainEnglishSpecForEval(wrapped)).toBe(wrapped);

    // Zero jargon leaked
    expect(compiled.plainEnglishSpec).not.toMatch(/\bMacro-State\b/);
    expect(compiled.plainEnglishSpec).not.toMatch(/\bSub-State\b/);
    expect(compiled.plainEnglishSpec).not.toContain('ESTABLISH');
    expect(compiled.plainEnglishSpec).not.toContain('RECALL');
    expect(compiled.plainEnglishSpec).not.toContain('[ACT');
    expect(compiled.plainEnglishSpec).not.toContain('LOC01');
    expect(compiled.plainEnglishSpec).not.toContain('WRD01');

    // Duplicate article/adjective prevention
    expect(compiled.plainEnglishSpec).toContain('dry dark wool coat');
    expect(compiled.plainEnglishSpec).not.toContain('@char1');
    expect(compiled.plainEnglishSpec).not.toContain('@char2');
  });

  it('extracts framing-only descriptors on bare RECALL and strips transient opening clauses', () => {
    const cleaned = extractFramingOnlyDescriptor(
      'Low-angle MS from the shallows toward shore, dark wet silhouette framed against bright silver spray, as the wave crest begins to curl'
    );
    expect(cleaned).toBe(
      'Low-angle MS from the shallows toward shore, dark wet silhouette framed against bright silver spray'
    );

    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);
    const s3Cam = compiled.items.find((it) => it.key === 'm03_cam');
    expect(s3Cam?.question.instructions).toContain('EWS from pilings');
    expect(s3Cam?.question.instructions).not.toContain('as fog drifts past');
  });

  it('uses generalized sound/non-verbal cue phrasing for <...> audio items', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const sighCheck = compiled.items.find((it) => it.key === 'm03_audio_foley_1');
    expect(sighCheck).toBeDefined();
    expect(sighCheck?.question.instructions).toContain('sound or non-verbal audio cue');
    expect(sighCheck?.question.instructions).toContain('a sharp, ragged exhale');
  });

  it('adapts dialogue speaker checks for EWS/wide shots, O.S., V.O., and closeups', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const s1Speaker = compiled.items.find((it) => it.key === 'm01_audio_dlg_1_speaker');
    const s2OsSpeaker = compiled.items.find((it) => it.key === 'm02_audio_dlg_1_speaker');
    const s2CuSpeaker = compiled.items.find((it) => it.key === 'm02_audio_dlg_2_speaker');
    const s2Delivery = compiled.items.find((it) => it.key === 'm02_audio_dlg_2_delivery');
    const s4VoSpeaker = compiled.items.find((it) => it.key === 'm04_audio_dlg_1_speaker');

    expect(s1Speaker?.question.instructions).toContain("in Maya's voice");
    expect(s1Speaker?.meta.label).toContain('wide/voice');
    expect(s2OsSpeaker?.question.instructions).toContain('while Eli remains off-screen');
    expect(s2CuSpeaker?.question.instructions).toContain('voice and on-screen presence');
    expect(s2Delivery?.question.instructions).toContain('hoarse whisper');
    expect(s4VoSpeaker?.question.instructions).toContain("as Maya's voice-over");
  });

  it('tracks continuous [TRANS] links and HOLD no-cut links accurately', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const link12 = compiled.items.find((it) => it.key === 'link_m01_m02');
    const link34 = compiled.items.find((it) => it.key === 'link_m03_m04');

    expect(link12?.meta.subtype).toBe('CONTINUOUS_TRANS');
    expect(link12?.question.instructions).toContain('NO hard editorial cut');
    expect(link34?.meta.subtype).toBe('HOLD');
    expect(link34?.question.instructions).toContain('NO editorial cut');
  });

  it('supports muteAudio, per-question mutes, and custom questions cleanly', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);

    const muted = compileEvalForPreset('cinema_v1', doc, meta, {
      muteAudio: true,
      mutedQuestionKeys: ['aes_location'],
      customQuestions: [
        {
          id: 'cq-1',
          label: 'Lantern stays left-handed',
          type: 'noul',
          instructions: 'Does Maya keep the lantern in her left hand in all shots?',
          trueDescription: 'Left hand throughout.',
          falseDescription: 'Switches hands.',
          enabled: true,
        },
        {
          id: 'cq-disabled',
          label: 'Disabled question',
          type: 'noul',
          instructions: 'Should not run.',
          enabled: false,
        },
      ],
    });

    expect(muted.activeQuestions['score_audio_and_dialogue']).toBeUndefined();
    expect(muted.activeQuestions['m01_audio_dlg_1_line']).toBeUndefined();
    expect(muted.activeQuestions['aes_location']).toBeUndefined();
    expect(muted.activeQuestions['custom_cq-1']).toBeDefined();
    expect(muted.activeQuestions['custom_cq-disabled']).toBeUndefined();

    const audioScoreItem = muted.items.find((it) => it.key === 'score_audio_and_dialogue');
    expect(audioScoreItem?.meta.muted).toBe(true);
    expect(audioScoreItem?.meta.muteReason).toBe('audio_muted');
  });

  it('detects empty and audio-only scripts as non-eligible for Cinema Eval', () => {
    const emptyDoc = parseAuteurScript('[INTENT]\nNothing yet.');
    expect(checkCinemaEvalEligibility(emptyDoc).status).toBe('empty');

    const audioOnlyScript = `
[INTENT]
Two voices on a dark radio frequency.

[EXECUTION]
@Pilot says {Come in, tower.} -> <radio static crackle> -> (score: low synth hum)
@Tower says (FILTERED) {Reading you five by five.} -> <mic click>
    `.trim();
    const audioDoc = parseAuteurScript(audioOnlyScript);
    expect(checkCinemaEvalEligibility(audioDoc).status).toBe('audio_only');
  });

  it('aggregates scores, matrix rows, bands, and cross-run baseline deltas deterministically', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const makeAnswers = (noulBase: number, overallScore: number): Record<string, EvalAnswer> => {
      const out: Record<string, EvalAnswer> = {};
      for (const [key, q] of Object.entries(compiled.activeQuestions)) {
        if (q.type === 'score') {
          out[key] = {
            type: 'score',
            score: key === 'score_overall_adherence' ? overallScore : 2.5,
            confidence: 0.9,
          };
        } else if (q.type === 'choice') {
          out[key] = {type: 'choice', choice: 'no_major_failure', confidence: 0.88};
        } else {
          out[key] = {
            type: 'noul',
            noul: key === 'm01_cam' ? noulBase : 0.85,
            confidence: 0.85,
          };
        }
      }
      return out;
    };

    const baselineReport = buildEvalReport(compiled, makeAnswers(0.35, 1.8));
    const currentReport = buildEvalReport(compiled, makeAnswers(0.92, 2.75));
    const delta = computeEvalBaselineDelta(currentReport, baselineReport, 'Take 1');

    expect(classifyNoulProbability(0.7)).toBe('pass');
    expect(classifyNoulProbability(0.55)).toBe('partial');
    expect(classifyNoulProbability(0.35)).toBe('fail');

    expect(currentReport.momentRows).toHaveLength(4);
    expect(currentReport.momentRows[0].cells.CAM.band).toBe('pass');
    expect(delta.scoreDeltas['score_overall_adherence']).toBeCloseTo(0.95, 3);
    expect(delta.itemDeltas['m01_cam']).toBeCloseTo(0.57, 3);
    expect(delta.cellDeltas['1:CAM']).toBeCloseTo(0.57, 3);
  });

  it('compiles scene_matches_script gate and non-vacuous video-grounded checks', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const gate = compiled.items.find((it) => it.key === 'scene_matches_script');
    expect(gate?.meta.category).toBe('gate');
    expect(gate?.question.type).toBe('noul');
    expect(gate?.question.instructions).toContain('Maya');
    expect(gate?.question.instructions).toContain('Timber pier');

    const charCheck = compiled.items.find((it) => it.key === 'consistency_char_maya');
    expect(charCheck?.question.type).toBe('noul');
    if (charCheck?.question.type === 'noul') {
      expect(charCheck.question.instructions).toContain('actually appear');
      expect(charCheck.question.instructions).toContain('dark wool coat');
      expect(charCheck.question.criteria.false_description).toContain('unrelated scene');
    }

    const link12 = compiled.items.find((it) => it.key === 'link_m01_m02');
    expect(link12?.question.instructions).toContain('EWS from pilings');
    expect(link12?.question.instructions).toContain('Tight MCU on Eli');

    const act1 = compiled.items.find((it) => it.key === 'm01_act_1');
    expect(act1?.question.instructions).toContain('in the attached video');
  });

  it('smoke-compiles all bundled Cinema examples cleanly under 1,000 questions', () => {
    for (const example of BUNDLED_EXAMPLES) {
      const doc = parseAuteurScript(example.content);
      const meta = extractMetadata(doc);
      const compiled = compileEvalForPreset('cinema_v1', doc, meta);
      expect(compiled.eligibility.status).toBe('eligible');
      expect(compiled.activeCount).toBeGreaterThan(5);
      expect(compiled.activeCount).toBeLessThan(1000);
    }
  });

  it('compiles tailored Tier-2 tag prompts and breaks dynamic tracks out separately from LINK', () => {
    const taggedScript = `
[INTENT]
A tense confrontation under storm light.

[LOGIC]
Water droplets streak down the glass lens continuously.

[AESTHETIC]
Location: Wet alleyway -> LOC01
Lighting: Sodium vapor streetlight -> LGT01

[EXECUTION]
[CAM 01] MS on alley -> [BLOCK] Elena backs toward brick wall -> [VFX] Rain sparks in backlight -> [EDIT] Hard rhythmic match cut
[CAM 02] CU on Elena -> [ACT] Elena exhales -> [ENV] Steam drifts from grate -> [TRANS] Whip pan into dark corridor -> [PROP] Brass key in palm
    `.trim();

    const doc = parseAuteurScript(taggedScript);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const vfxCheck = compiled.items.find((it) => it.meta.subtype === 'VFX');
    const editCheck = compiled.items.find((it) => it.meta.subtype === 'EDIT');
    const envCheck = compiled.items.find((it) => it.meta.subtype === 'ENV');
    const propCheck = compiled.items.find((it) => it.meta.subtype === 'PROP');
    const transCheck = compiled.items.find((it) => it.meta.subtype === 'TRANS');

    expect(vfxCheck?.question.instructions).toContain('visual effect executed');
    expect(editCheck?.question.instructions).toContain('editing or cut behavior');
    expect(envCheck?.question.instructions).toContain('environment and atmosphere');
    expect(propCheck?.question.instructions).toContain('prop detail');
    expect(transCheck?.question.instructions).toContain('transition into the next moment');

    expect(resolveEvalItemTrack(vfxCheck!.meta).trackId).toBe('TAG:VFX');
    expect(resolveEvalItemTrack(transCheck!.meta).trackId).toBe('TAG:TRANS');

    // Build mock answers with bimodal ACT/VFX vs clean Staging, plus baseline drift
    const makeAnswers = (moment2Scale: number): Record<string, EvalAnswer> => {
      const out: Record<string, EvalAnswer> = {};
      for (const [key, q] of Object.entries(compiled.activeQuestions)) {
        if (q.type === 'score') {
          out[key] = {type: 'score', score: 2.2, confidence: 0.9};
        } else if (q.type === 'choice') {
          out[key] = {type: 'choice', choice: 'no_major_failure', confidence: 0.85};
        } else {
          const item = compiled.items.find((it) => it.key === key);
          let noul = 0.88;
          if (item?.meta.momentNumber === 2) noul = moment2Scale;
          if (item?.meta.subtype === 'VFX') noul = 0.22;
          out[key] = {type: 'noul', noul, confidence: 0.86};
        }
      }
      return out;
    };

    const baselineReport = buildEvalReport(compiled, makeAnswers(0.82));
    const currentReport = buildEvalReport(compiled, makeAnswers(0.32));
    const delta = computeEvalBaselineDelta(currentReport, baselineReport, 'Take 1');
    const telemetry = buildEvalTelemetry(currentReport, delta);

    const trackIds = telemetry.tracks.map((t) => t.trackId);
    expect(trackIds).toContain('CAM');
    expect(trackIds).toContain('ACT');
    expect(trackIds).toContain('TAG:BLOCK');
    expect(trackIds).toContain('TAG:ENV');
    expect(trackIds).toContain('TAG:VFX');
    expect(trackIds).toContain('TAG:PROP');
    expect(trackIds).toContain('TAG:EDIT');
    expect(trackIds).toContain('TAG:TRANS');
    expect(trackIds).toContain('LINK');
    expect(trackIds).not.toContain('AUDIO');

    // Separate staging groups vs temporal moment trajectory
    expect(telemetry.stagingGroups.map((g) => g.id)).toEqual(['aesthetic', 'logic']);
    expect(telemetry.temporal.moments).toHaveLength(2);
    expect(telemetry.temporal.driftDelta).toBeLessThan(0);
    expect(telemetry.temporal.slopePerMoment).toBeLessThan(0);
    expect(telemetry.temporal.moments[1].baselineAvgNoul).not.toBeNull();
    expect(telemetry.temporal.moments[1].deltaAvgNoul).toBeLessThan(0);

    // Probability histogram & cell lookup
    const sumBins = telemetry.distribution.histogramBins.reduce((a, b) => a + b, 0);
    expect(sumBins).toBe(telemetry.distribution.totalActive);
    const vfxCell = telemetry.cellsByKey[makeTrackCellKey('TAG:VFX', 1)];
    expect(vfxCell?.avgNoul).toBeCloseTo(0.22, 2);
  });

  it('separates DIALOGUE, FOLEY, and SCORE tracks and supports visual-only audio filtering', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const answers: Record<string, EvalAnswer> = {};
    for (const [key, q] of Object.entries(compiled.activeQuestions)) {
      if (q.type === 'score') {
        answers[key] = {type: 'score', score: key === 'score_audio_and_dialogue' ? 0.5 : 2.6, confidence: 0.9};
      } else if (q.type === 'choice') {
        answers[key] = {type: 'choice', choice: 'no_major_failure', confidence: 0.9};
      } else {
        const item = compiled.items.find((it) => it.key === key);
        answers[key] = {
          type: 'noul',
          noul: item?.meta.isAudio ? 0.12 : 0.91,
          confidence: 0.9,
        };
      }
    }

    const fullReport = buildEvalReport(compiled, answers);
    fullReport.customResults = [
      {
        key: 'custom:global',
        customId: 'global',
        label: 'Global custom check',
        type: 'noul',
        instructions: 'Scene tone holds',
        answer: {type: 'noul', noul: 0.9, confidence: 0.9},
      },
      {
        key: 'custom:m2',
        customId: 'm2',
        label: 'S2 custom check',
        type: 'noul',
        momentNumber: 2,
        instructions: 'S2 gesture lands',
        answer: {type: 'noul', noul: 0.4, confidence: 0.9},
      },
    ];
    const fullTelemetry = buildEvalTelemetry(fullReport);
    const fullTrackIds = fullTelemetry.tracks.map((t) => t.trackId);

    expect(fullTrackIds).toContain('DIALOGUE');
    expect(fullTrackIds).toContain('FOLEY');
    expect(fullTrackIds).toContain('SCORE');
    expect(fullTrackIds).not.toContain('AUDIO');

    const dlgTrack = fullTelemetry.tracks.find((t) => t.trackId === 'DIALOGUE');
    const foleyTrack = fullTelemetry.tracks.find((t) => t.trackId === 'FOLEY');
    const scoreTrack = fullTelemetry.tracks.find((t) => t.trackId === 'SCORE');
    expect(dlgTrack?.avgNoul).toBeCloseTo(0.12, 2);
    expect(foleyTrack?.avgNoul).toBeCloseTo(0.12, 2);
    expect(scoreTrack?.avgNoul).toBeCloseTo(0.12, 2);

    const visualOnlyReport = filterEvalReportIgnoreAudio(fullReport);
    const visualOnlyTelemetry = buildEvalTelemetry(visualOnlyReport);
    const visualTrackIds = visualOnlyTelemetry.tracks.map((t) => t.trackId);

    expect(visualTrackIds).not.toContain('DIALOGUE');
    expect(visualTrackIds).not.toContain('FOLEY');
    expect(visualTrackIds).not.toContain('SCORE');
    expect(visualOnlyReport.scorecards.some((s) => s.key === 'score_audio_and_dialogue')).toBe(false);
    expect(visualOnlyReport.counts.passRate).toBe(1);
    expect(visualOnlyTelemetry.distribution.meanNoul).toBeCloseTo(0.91, 2);

    // Granular track + moment exclusion (e.g. drop FOLEY & S2 while keeping DIALOGUE & SCORE)
    const partialScopedReport = filterEvalReport(fullReport, {
      excludedTrackIds: ['FOLEY'],
      excludedMomentNumbers: [2],
    });
    const partialScopedTelemetry = buildEvalTelemetry(partialScopedReport);
    const partialTrackIds = partialScopedTelemetry.tracks.map((t) => t.trackId);
    expect(partialTrackIds).not.toContain('FOLEY');
    expect(partialTrackIds).toContain('DIALOGUE');
    expect(partialTrackIds).toContain('SCORE');
    expect(partialScopedReport.momentRows.map((m) => m.momentNumber)).toEqual([1, 3, 4]);
    expect(partialScopedReport.scorecards.some((s) => s.key === 'score_audio_and_dialogue')).toBe(true);
    expect(partialScopedReport.customResults.map((c) => c.key)).toEqual(['custom:global']);
  });

  it('fences Eval Brief context cleanly without adding auto checklist checks', () => {
    const doc = parseAuteurScript(CINEMA_TEST_SCRIPT);
    const meta = extractMetadata(doc);
    const compiled = compileEvalForPreset('cinema_v1', doc, meta);

    const base = wrapPlainEnglishSpecForEval(compiled.plainEnglishSpec);
    expect(base).toContain(EVAL_SPEC_GROUNDING_HEADER);
    expect(base).not.toContain(EVAL_BRIEF_CONTEXT_HEADER);

    const mediaOnly = wrapPlainEnglishSpecForEval(compiled.plainEnglishSpec, {
      hasReferenceMedia: true,
    });
    expect(mediaOnly).toContain(EVAL_BRIEF_CONTEXT_HEADER);

    const withBrief = wrapPlainEnglishSpecForEval(compiled.plainEnglishSpec, {
      briefContext: '### Cast & References\n- @image1 as Maya (tall woman in dark wool coat)',
      hasReferenceMedia: true,
    });
    expect(withBrief).toContain(EVAL_BRIEF_CONTEXT_HEADER);
    expect(withBrief).toContain('@image1 as Maya');
    expect(wrapPlainEnglishSpecForEval(withBrief, {briefContext: 'ignored duplicate'})).toBe(
      withBrief
    );
    expect(compiled.totalCompiledCount).toBe(compiled.items.length);
  });
});
