import {describe, expect, it} from 'vitest';
import {
  DEFAULT_DETERMINISTIC_EXPORT_OPTIONS,
  computePromptExportStats,
  exportPromptDeterministic,
  extractExecutionSubStateTags,
  parseAuteurScript,
  resolveDocumentBlockPipeline,
} from '../../src/core/index.ts';
import {BUNDLED_EXAMPLES} from '../../src/data/examples/index.ts';

const RICH_SCENE = `[INTENT]
Create a tense rooftop handoff scene featuring @hero as Maya and @courier as Eli.

[LOGIC]
Keep Maya frame-left facing screen-right and Eli frame-right facing screen-left.

[AESTHETIC]
Location: Rain-slicked neon rooftop at night -> NEON_ROOF
Lighting: Cold cyan rim light with sodium street glow -> CYAN_RIM
Wardrobe: Maya in a navy trench coat and silver scarf -> MY01; Eli in a charcoal parka -> EL01

[OPENING]
[CAM 01] MS eye level in NEON_ROOF under CYAN_RIM. @hero holds a silver briefcase.

[EXECUTION]
[00:00.0 - 00:02.5] [CAM 01] MS steady -> [BLOCK] @hero frame-left facing screen-right -> [ACT] @hero checks her watch -> <distant siren>
[00:02.5 - 00:05.0] [CAM 01] -> [ACT] @courier steps from the stairwell -> Eli says (low, guarded) {You're late.} -> <boot scrape>
[00:05.0 - 00:07.5] [CAM 02] CU on @hero -> [LIGHT] Cyan lightning flashes across Maya's jaw -> [ACT] She lifts her chin -> 【DAY 14】 -> (low pulsing synth)
[00:07.5 - 00:10.0] [CAM 01] -> [ACT] @hero slides the case forward -> <metal latch click>`;

describe('Deterministic Blueprint Transformer', () => {
  it('converts empty or whitespace-only scripts cleanly', () => {
    const empty = exportPromptDeterministic('   \n  ');
    expect(empty.text).toBe('');
    expect(empty.clips).toEqual([]);
    expect(empty.stats.chars).toBe(0);
    expect(empty.stats.words).toBe(0);
    expect(empty.stats.approxTokens).toBe(0);
    expect(empty.stats.shotCount).toBe(0);
  });

  it('formats Default recipe with ## Markdown headers (INTENT -> AESTHETIC -> EXECUTION with OPENING merged), grouped HOLDs, and merged shot time ranges', () => {
    const result = exportPromptDeterministic(RICH_SCENE, DEFAULT_DETERMINISTIC_EXPORT_OPTIONS);

    expect(result.text).toContain('## INTENT');
    expect(result.text).not.toContain('## LOGIC');
    expect(result.text).toContain('## AESTHETIC');
    expect(result.text).toContain('- Location: Rain-slicked neon rooftop at night');
    expect(result.text).not.toContain('## OPENING');
    expect(result.text).toContain('## EXECUTION');
    expect(result.text).toContain('Opening: Medium shot eye level');
    expect(result.text).toContain('Shot 1 (00:00.0 - 00:05.0):');
    expect(result.text).toContain('Shot 2 (00:05.0 - 00:07.5):');
    expect(result.text).toContain('Shot 3 (00:07.5 - 00:10.0):');
    expect(result.text).not.toContain('Shot 4');
    const shot1Line = result.text.split('\n').find((line) => line.startsWith('Shot 1'));
    expect(shot1Line).toContain('Eli steps from the stairwell.');
    expect(result.clips).toHaveLength(1);
    expect(result.stats.shotCount).toBe(3);
  });

  it('supports continuous inline prose when headerStyle is none and layout is prose_paragraph', () => {
    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'none',
      aestheticStyle: 'values_only',
      layout: 'prose_paragraph',
      numberingStyle: 'none',
      includeTimestamps: false,
    });

    expect(result.text).not.toContain('[INTENT]');
    expect(result.text).not.toContain('Keep Maya frame-left');
    expect(result.text).not.toContain('[CAM 01]');
    expect(result.text).not.toContain('NEON_ROOF');
    expect(result.text).not.toContain('@hero');
    expect(result.text).not.toContain('->');
    expect(result.text).not.toContain('Location:');
    expect(result.text).toContain('Create a tense rooftop handoff scene featuring Maya and Eli.');
    expect(result.text).toContain('Rain-slicked neon rooftop at night');
    expect(result.text).toContain('Cold cyan rim light with sodium street glow');
    expect(result.text).toContain('Maya holds a silver briefcase.');
    expect(result.text).toContain('Medium shot steady.');
    expect(result.text).toContain('Eli says (low, guarded), "You\'re late."');
    expect(result.text).toContain('SFX: distant siren.');
    expect(result.text).toContain('Music: low pulsing synth.');
    expect(result.text).toContain('On-screen text: "DAY 14".');
    expect(result.text).toContain('Cut back to previous framing.');
  });

  it('supports tagless layout preserving -> flow and canonical symbols without [TAG] brackets', () => {
    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'brackets',
      aestheticStyle: 'key_value',
      layout: 'tagless',
      numberingStyle: 'none',
      dialogueFormat: 'curly_canonical',
      cameraFormat: 'compact_label',
      audioFormat: 'canonical_symbols',
      onScreenTextFormat: 'canonical',
      referenceMode: 'keep',
      expandAestheticTokens: false,
      includeTimestamps: true,
    });

    expect(result.text).toContain('[INTENT]');
    expect(result.text).toContain('NEON_ROOF');
    expect(result.text).toContain('->');
    expect(result.text).toContain('Eli says (low, guarded) {You\'re late.}');
    expect(result.text).toContain('<distant siren>');
    expect(result.text).toContain('(low pulsing synth)');
    expect(result.text).toContain('【DAY 14】');
    expect(result.text).not.toContain('[ACT]');
  });

  it('Case 1: reorders Macro-Blocks (AESTHETIC after EXECUTION) and removes LOGIC', () => {
    const doc = parseAuteurScript(RICH_SCENE);
    const pipeline = resolveDocumentBlockPipeline(doc, {
      blockOrder: ['OPENING', 'EXECUTION', 'AESTHETIC', 'LOGIC', 'INTENT'],
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
      },
    });
    expect(pipeline.filter((b) => b.included).map((b) => b.sourceName)).toEqual([
      'OPENING',
      'EXECUTION',
      'AESTHETIC',
    ]);

    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'markdown',
      blockOrder: ['OPENING', 'EXECUTION', 'AESTHETIC', 'LOGIC', 'INTENT'],
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
      },
      layout: 'prose_beats',
      numberingStyle: 'decimal',
      includeTimestamps: true,
    });

    expect(result.text).not.toContain('## LOGIC');
    expect(result.text).not.toContain('## INTENT');
    const execPos = result.text.indexOf('## EXECUTION');
    const aestheticPos = result.text.indexOf('## AESTHETIC');
    expect(execPos).toBeGreaterThan(-1);
    expect(aestheticPos).toBeGreaterThan(execPos);
  });

  it('Case 2: merges OPENING into EXECUTION, renames EXECUTION -> SHOTLIST, and supports all header styles', () => {
    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'markdown',
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: true},
        EXECUTION: {included: true, renameTo: 'SHOTLIST'},
      },
      layout: 'shot_list',
      numberingStyle: 'shot',
      includeTimestamps: true,
    });

    expect(result.text).toContain('## SHOTLIST');
    expect(result.text).not.toContain('## OPENING');
    expect(result.text).not.toContain('## EXECUTION');
    expect(result.text).toContain('Opening: Medium shot eye level');

    const plainColon = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'plain_colon',
      blockRules: {EXECUTION: {renameTo: 'SHOTLIST'}},
    });
    expect(plainColon.text).toContain('SHOTLIST:');
    expect(plainColon.text).toContain('AESTHETIC:');
  });

  it('Case 3: separates Action & Dialogue subsections with Speaker: "...", numbering, and timestamps', () => {
    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'markdown',
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: true},
        EXECUTION: {included: true, renameTo: 'SHOTLIST'},
      },
      layout: 'prose_beats',
      dimensionMode: 'separated_subsections',
      numberingStyle: 'decimal',
      dialogueFormat: 'colon_quoted',
      includeTimestamps: true,
    });

    expect(result.text).toContain('## SHOTLIST');
    expect(result.text).toContain('Opening: Medium shot eye level');
    expect(result.text).toContain('### Action & Camera');
    expect(result.text).toContain('### Dialogue');
    expect(result.text).toContain('### Audio & SFX');
    expect(result.text).toContain('### On-Screen Text');
    expect(result.text).toContain('1. [00:00.0 - 00:02.5] Medium shot steady.');
    expect(result.text).toContain('2. [00:02.5 - 00:05.0] Eli (low, guarded): "You\'re late."');
  });

  it('Case 4: splits output into self-contained per-shot clips with repeated Staging', () => {
    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'markdown',
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        OPENING: {included: false},
      },
      splitMode: 'per_shot',
      repeatStagingPerClip: true,
      layout: 'shot_list',
      numberingStyle: 'shot',
      includeTimestamps: true,
    });

    expect(result.clips).toHaveLength(3);
    expect(result.clips[0].label).toBe('Clip 1');
    expect(result.clips[0].timestamp).toBe('00:00.0 - 00:05.0');
    expect(result.clips[1].label).toBe('Clip 2');
    expect(result.clips[2].label).toBe('Clip 3');
    for (const clip of result.clips) {
      expect(clip.text).toContain('## AESTHETIC');
    }
    expect(result.text).toContain('\n\n---\n\n');
  });

  it('Case 5, 6 & 7: dynamically extracts & filters [TAG]s, applies Prefix/Suffix, and carries over character look descriptors', () => {
    const doc = parseAuteurScript(RICH_SCENE);
    expect(extractExecutionSubStateTags(doc)).toEqual([
      {tag: 'BLOCK', count: 1, kind: 'block'},
      {tag: 'ACT', count: 4, kind: 'action'},
      {tag: 'LIGHT', count: 1, kind: 'light'},
    ]);

    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'none',
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        AESTHETIC: {included: false},
        OPENING: {included: false},
      },
      layout: 'shot_list',
      numberingStyle: 'shot',
      excludedSubStateTags: ['BLOCK', 'LIGHT'],
      repeatCharacterDescriptors: true,
      prefixText: 'Style: 35mm moody thriller.',
      suffixText: 'No subtitles or watermarks.',
    });

    expect(result.text.startsWith('Style: 35mm moody thriller.')).toBe(true);
    expect(result.text.endsWith('No subtitles or watermarks.')).toBe(true);
    expect(result.text).not.toContain('Maya frame-left facing screen-right');
    expect(result.text).not.toContain('Cyan lightning flashes');
    expect(result.text).toContain('Cast look: Maya in a navy trench coat and silver scarf');
    expect(result.text).toContain('Eli in a charcoal parka');

    const withCustomTag = `[EXECUTION]\n[CAM 01] MS -> [VFX] Neon sparks -> [ACT] Maya steps back`;
    expect(extractExecutionSubStateTags(parseAuteurScript(withCustomTag))).toEqual([
      {tag: 'VFX', count: 1, kind: 'tier2'},
      {tag: 'ACT', count: 1, kind: 'action'},
    ]);
    const filteredVfx = exportPromptDeterministic(withCustomTag, {
      excludedSubStateTags: ['VFX'],
    });
    expect(filteredVfx.text).not.toContain('Neon sparks');
    expect(filteredVfx.text).toContain('Maya steps back');
  });

  it('computes accurate stats and handles all bundled examples safely across key configurations', () => {
    const stats = computePromptExportStats('One two three four.', 2, true, false);
    expect(stats.chars).toBe(19);
    expect(stats.words).toBe(4);
    expect(stats.approxTokens).toBe(5);
    expect(stats.shotCount).toBe(2);

    const configs = [
      DEFAULT_DETERMINISTIC_EXPORT_OPTIONS,
      {headerStyle: 'none' as const, layout: 'prose_paragraph' as const, aestheticStyle: 'values_only' as const},
      {layout: 'tagless' as const, dimensionMode: 'separated_subsections' as const},
    ];

    for (const example of BUNDLED_EXAMPLES) {
      for (const config of configs) {
        const exported = exportPromptDeterministic(example.content, config);
        expect(exported.text.length).toBeGreaterThan(0);
        expect(exported.stats.words).toBeGreaterThan(0);
        expect(exported.clips.length).toBeGreaterThan(0);
      }
    }
  });
});
