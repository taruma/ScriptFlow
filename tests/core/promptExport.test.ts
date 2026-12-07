import {describe, expect, it} from 'vitest';
import {
  DETERMINISTIC_EXPORT_PRESETS,
  computePromptExportStats,
  exportPromptDeterministic,
  getDeterministicExportPreset,
} from '../../src/core/index.ts';
import {BUNDLED_EXAMPLES} from '../../src/data/examples/index.ts';

const RICH_SCENE = `[INTENT]
Create a tense rooftop handoff scene featuring @hero as Maya and @courier as Eli.

[AESTHETIC]
Location: Rain-slicked neon rooftop at night -> NEON_ROOF
Lighting: Cold cyan rim light with sodium street glow -> CYAN_RIM

[OPENING]
[CAM 01] MS eye level in NEON_ROOF under CYAN_RIM. @hero holds a silver briefcase.

[EXECUTION]
[00:00.0 - 00:02.5] [CAM 01] MS steady -> [ACT] @hero checks her watch -> <distant siren>
[00:02.5 - 00:05.0] [CAM 01] -> [ACT] @courier steps from the stairwell -> Eli says (low, guarded) {You're late.} -> <boot scrape>
[00:05.0 - 00:07.5] [CAM 02] CU on @hero -> [ACT] She lifts her chin -> 【DAY 14】 -> (low pulsing synth)
[00:07.5 - 00:10.0] [CAM 01] -> [ACT] @hero slides the case forward -> <metal latch click>`;

describe('Deterministic Prompt Export Engine', () => {
  it('converts empty or whitespace-only scripts cleanly', () => {
    const empty = exportPromptDeterministic('   \n  ');
    expect(empty.text).toBe('');
    expect(empty.stats.chars).toBe(0);
    expect(empty.stats.words).toBe(0);
    expect(empty.stats.approxTokens).toBe(0);
    expect(empty.stats.shotCount).toBe(0);
  });

  it('produces flowing prose for the narrative_prose preset with expanded tokens and resolved names', () => {
    const preset = getDeterministicExportPreset('narrative_prose');
    const result = exportPromptDeterministic(RICH_SCENE, preset.options);

    expect(result.text).not.toContain('[INTENT]');
    expect(result.text).not.toContain('[CAM 01]');
    expect(result.text).not.toContain('NEON_ROOF');
    expect(result.text).not.toContain('@hero');
    expect(result.text).not.toContain('->');
    expect(result.text).toContain('Rain-slicked neon rooftop at night');
    expect(result.text).toContain('Cold cyan rim light with sodium street glow');
    expect(result.text).toContain('Maya holds a silver briefcase.');
    expect(result.text).toContain('Medium shot steady.');
    expect(result.text).toContain('Eli says (low, guarded), "You\'re late."');
    expect(result.text).toContain('SFX: distant siren.');
    expect(result.text).toContain('Music: low pulsing synth.');
    expect(result.text).toContain('On-screen text: "DAY 14".');
    expect(result.text).toContain('Cut back to previous framing.');
    expect(result.stats.shotCount).toBe(3);
    expect(result.stats.hasDialogue).toBe(true);
    expect(result.stats.hasTimestamps).toBe(true);
  });

  it('groups continuous HOLD beats into Shot 1 / Shot 2 / Shot 3 for multi_shot preset', () => {
    const preset = getDeterministicExportPreset('multi_shot');
    const result = exportPromptDeterministic(RICH_SCENE, preset.options);

    expect(result.text).toContain('[AESTHETIC]');
    expect(result.text).toContain('Shot 1 (00:00.0 - 00:02.5):');
    expect(result.text).toContain('Shot 2 (00:05.0 - 00:07.5):');
    expect(result.text).toContain('Shot 3 (00:07.5 - 00:10.0):');
    expect(result.text).not.toContain('Shot 4');
    // Beat 2 (HOLD on CAM 01) stays inside Shot 1
    const shot1Line = result.text.split('\n').find((line) => line.startsWith('Shot 1'));
    expect(shot1Line).toContain('Eli steps from the stairwell.');
  });

  it('formats timecoded_av preset with timestamps, colon dialogue, and kept handles', () => {
    const preset = getDeterministicExportPreset('timecoded_av');
    const result = exportPromptDeterministic(RICH_SCENE, preset.options);

    expect(result.text).toContain('[00:00.0 - 00:02.5]');
    expect(result.text).toContain('@hero checks her watch.');
    expect(result.text).toContain('Eli (low, guarded): "You\'re late."');
    expect(result.text).toContain('SFX: boot scrape.');
    expect(result.text).toContain('MS steady.');
  });

  it('omits dialogue, SFX, score, and on-screen text for visual_only preset', () => {
    const preset = getDeterministicExportPreset('visual_only');
    const result = exportPromptDeterministic(RICH_SCENE, preset.options);

    expect(result.text).not.toContain("You're late");
    expect(result.text).not.toContain('SFX:');
    expect(result.text).not.toContain('Music:');
    expect(result.text).not.toContain('On-screen text:');
    expect(result.text).not.toContain('DAY 14');
    expect(result.text).toContain('Maya checks her watch.');
  });

  it('preserves canonical -> flow and symbols while stripping [TAG] brackets in compact_tagless preset', () => {
    const preset = getDeterministicExportPreset('compact_tagless');
    const result = exportPromptDeterministic(RICH_SCENE, preset.options);

    expect(result.text).toContain('[INTENT]');
    expect(result.text).toContain('NEON_ROOF');
    expect(result.text).toContain('->');
    expect(result.text).toContain('Eli says (low, guarded) {You\'re late.}');
    expect(result.text).toContain('<distant siren>');
    expect(result.text).toContain('(low pulsing synth)');
    expect(result.text).toContain('【DAY 14】');
    expect(result.text).not.toContain('[ACT]');
  });

  it('supports every granular option independently', () => {
    const withGuard = exportPromptDeterministic(RICH_SCENE, {
      layout: 'prose_beats',
      stagingMode: 'execution_only',
      dialogueFormat: 'quoted_prose',
      noSubtitlesGuard: true,
      cameraFormat: 'keep_slot',
      audioFormat: 'natural_prose',
      onScreenTextFormat: 'canonical',
      referenceMode: 'resolve_names',
      expandAestheticTokens: true,
      includeTimestamps: false,
    });

    expect(withGuard.text).not.toContain('[AESTHETIC]');
    expect(withGuard.text).not.toContain('[00:00.0 - 00:02.5]');
    expect(withGuard.text).toContain('CAM 01: MS steady.');
    expect(withGuard.text).toContain('Cut back to CAM 01.');
    expect(withGuard.text).toContain('Eli says (low, guarded), "You\'re late." (no subtitles).');
    expect(withGuard.text).toContain('Sound of distant siren.');
    expect(withGuard.text).toContain('Musical score: low pulsing synth.');
    expect(withGuard.text).toContain('【DAY 14】.');

    const omittedCam = exportPromptDeterministic(RICH_SCENE, {
      stagingMode: 'execution_only',
      cameraFormat: 'omit',
      audioFormat: 'omit',
      dialogueFormat: 'omit',
      onScreenTextFormat: 'omit',
    });
    expect(omittedCam.text).not.toContain('Medium shot');
    expect(omittedCam.text).not.toContain('Close-up');
    expect(omittedCam.text).toContain('Maya checks her watch.');
  });

  it('computes accurate stats across presets and handles all bundled examples safely', () => {
    const stats = computePromptExportStats('One two three four.', 2, true, false);
    expect(stats.chars).toBe(19);
    expect(stats.words).toBe(4);
    expect(stats.approxTokens).toBe(5);
    expect(stats.shotCount).toBe(2);

    for (const example of BUNDLED_EXAMPLES) {
      for (const preset of DETERMINISTIC_EXPORT_PRESETS) {
        const exported = exportPromptDeterministic(example.content, preset.options);
        expect(exported.text.length).toBeGreaterThan(0);
        expect(exported.stats.words).toBeGreaterThan(0);
      }
    }
  });
});
