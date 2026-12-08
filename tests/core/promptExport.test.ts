import {describe, expect, it} from 'vitest';
import {
  DEFAULT_DETERMINISTIC_EXPORT_OPTIONS,
  computePromptExportStats,
  exportPromptDeterministic,
  extractExecutionSubStateTags,
  parseAuteurScript,
  resolveDocumentBlockPipeline,
  resolveExecutionSubsections,
  resolveSubStateOrderKeys,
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
    expect(empty.stats.chars).toBe(0);
    expect(empty.stats.words).toBe(0);
    expect(empty.stats.approxTokens).toBe(0);
    expect(empty.stats.shotCount).toBe(0);
  });

  it('formats Default recipe with GOAL, AESTHETIC, SEQUENCE (First Frame merged), split subsections, Seq prefix, CAM slots, and Additional Notes', () => {
    const result = exportPromptDeterministic(RICH_SCENE, DEFAULT_DETERMINISTIC_EXPORT_OPTIONS);

    expect(result.text).toContain('## GOAL');
    expect(result.text).not.toContain('## INTENT');
    expect(result.text).not.toContain('## LOGIC');
    expect(result.text).toContain('## AESTHETIC');
    expect(result.text).toContain('- Location: Rain-slicked neon rooftop at night');
    expect(result.text).not.toContain('## OPENING');
    expect(result.text).toContain('## SEQUENCE');
    expect(result.text).toContain('First Frame: CAM 01: MS eye level');
    expect(result.text).toContain('### Action & Camera');
    expect(result.text).toContain('Seq 1 [00:00.0 - 00:02.5] CAM 01: MS steady.');
    expect(result.text).toContain('Seq 4 [00:07.5 - 00:10.0] Cut back to CAM 01.');
    expect(result.text).toContain('### Dialogue');
    expect(result.text).toContain('Seq 2 [00:02.5 - 00:05.0] Eli (low, guarded): "You\'re late."');
    expect(result.text).toContain('### Audio & SFX');
    expect(result.text).toContain('### On-Screen Text');
    expect(result.text).toContain('### Block');
    expect(result.text).toContain('### Act');
    expect(result.text).toContain('### Light');
    expect(result.text).toContain('## ADDITIONAL NOTES');
    expect(result.text).toContain('Keep hands natural and bare');
    expect(result.text).toContain('No music or background music');
    expect(result.stats.shotCount).toBe(3);

    // Without timestamps, custom Seq prefix includes trailing colon (`Seq 1:`)
    const noTimestamps = exportPromptDeterministic(RICH_SCENE, {
      includeTimestamps: false,
    });
    expect(noTimestamps.text).toContain('Seq 1: CAM 01: MS steady.');
    expect(noTimestamps.text).toContain('Seq 2: Eli (low, guarded): "You\'re late."');
  });

  it('supports continuous inline prose when headerStyle is none and layout is prose_paragraph', () => {
    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'none',
      blockRules: {
        INTENT: {included: true},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: false},
        EXECUTION: {included: true},
      },
      aestheticStyle: 'values_only',
      layout: 'prose_paragraph',
      dimensionMode: 'combined',
      numberingStyle: 'none',
      dialogueFormat: 'quoted_prose',
      cameraFormat: 'expanded_prose',
      includeTimestamps: false,
      suffixText: '',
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
      blockRules: {
        INTENT: {included: true},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: false},
        EXECUTION: {included: true},
      },
      aestheticStyle: 'key_value',
      layout: 'tagless',
      dimensionMode: 'combined',
      numberingStyle: 'none',
      dialogueFormat: 'curly_canonical',
      cameraFormat: 'compact_label',
      audioFormat: 'canonical_symbols',
      onScreenTextFormat: 'canonical',
      referenceMode: 'keep',
      expandAestheticTokens: false,
      includeTimestamps: true,
      suffixText: '',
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

  it('Case 2: merges OPENING into EXECUTION with custom or default label, renames EXECUTION -> SHOTLIST, and supports all header styles', () => {
    const result = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'markdown',
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: true},
        EXECUTION: {included: true, renameTo: 'SHOTLIST'},
      },
      layout: 'shot_list',
      dimensionMode: 'combined',
      cameraFormat: 'expanded_prose',
      numberingStyle: 'shot',
      includeTimestamps: true,
      suffixText: '',
    });

    expect(result.text).toContain('## SHOTLIST');
    expect(result.text).not.toContain('## OPENING');
    expect(result.text).not.toContain('## EXECUTION');
    expect(result.text).toContain('Opening: Medium shot eye level');

    const customMergedLabel = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'markdown',
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        OPENING: {included: true, mergeIntoExecution: true, renameTo: 'Initial Frame'},
        EXECUTION: {included: true, renameTo: 'SHOTLIST'},
      },
      suffixText: '',
    });
    expect(customMergedLabel.text).toContain('Initial Frame: CAM 01: MS eye level');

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
      defaultInlineTagTarget: 'visuals',
      cameraFormat: 'expanded_prose',
      numberingStyle: 'decimal',
      dialogueFormat: 'colon_quoted',
      includeTimestamps: true,
      suffixText: '',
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
      dimensionMode: 'combined',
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

  it('supports customizable Execution subsections, sub-header styles, inline [TAG] splitting, and Sub-State ordering', () => {
    const doc = parseAuteurScript(RICH_SCENE);

    // Default script-order Sub-State keys discovery
    expect(resolveSubStateOrderKeys(doc, {subStateOrder: []})).toEqual([
      'CAM',
      'BLOCK',
      'ACT',
      'AUDIO',
      'DIALOGUE',
      'LIGHT',
      'TEXT',
    ]);

    // Split by type: split [LIGHT] to its own subsection, reorder Dialogue -> Lighting -> Visuals, custom titles, brackets headers
    const splitOptions = {
      headerStyle: 'markdown' as const,
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        AESTHETIC: {included: false},
        OPENING: {included: false},
      },
      dimensionMode: 'separated_subsections' as const,
      defaultInlineTagTarget: 'visuals' as const,
      executionSubHeaderStyle: 'brackets' as const,
      executionSectionOrder: ['dialogue', 'tag:LIGHT', 'visuals', 'audio', 'text'],
      executionSectionRules: {
        dialogue: {included: true, renameTo: 'Spoken Lines'},
        'tag:LIGHT': {included: true, renameTo: 'Lighting Cues'},
        audio: {included: false},
      },
      inlineTagRules: {
        LIGHT: {
          included: true,
          tagStyle: 'colon_label' as const,
          customLabel: 'Rim',
          subsectionTarget: 'own_section' as const,
        },
        BLOCK: {included: true, tagStyle: 'keep_brackets' as const},
      },
      suffixText: '',
    };

    const resolvedSubs = resolveExecutionSubsections(doc, splitOptions);
    expect(resolvedSubs.map((s) => `${s.id}:${s.outputTitle}:${s.included}`)).toEqual([
      'dialogue:Spoken Lines:true',
      'tag:LIGHT:Lighting Cues:true',
      'visuals:Action & Camera:true',
      'audio:Audio & SFX:false',
      'text:On-Screen Text:true',
    ]);

    const splitResult = exportPromptDeterministic(RICH_SCENE, splitOptions);
    expect(splitResult.text).toContain('[Spoken Lines]');
    expect(splitResult.text).toContain('[Lighting Cues]');
    expect(splitResult.text).toContain('[Action & Camera]');
    expect(splitResult.text).not.toContain('[Audio & SFX]');
    expect(splitResult.text).toContain("Rim: Cyan lightning flashes across Maya's jaw.");
    expect(splitResult.text).toContain('[BLOCK] Maya frame-left facing screen-right.');
    // Order verification: Spoken Lines precedes Lighting Cues precedes Action & Camera
    expect(splitResult.text.indexOf('[Spoken Lines]')).toBeLessThan(
      splitResult.text.indexOf('[Lighting Cues]')
    );
    expect(splitResult.text.indexOf('[Lighting Cues]')).toBeLessThan(
      splitResult.text.indexOf('[Action & Camera]')
    );

    // Explicit sub-header style = 'none' omits subsection headings
    const noSubHeaderResult = exportPromptDeterministic(RICH_SCENE, {
      ...splitOptions,
      executionSubHeaderStyle: 'none',
    });
    expect(noSubHeaderResult.text).not.toContain('[Spoken Lines]');
    expect(noSubHeaderResult.text).not.toContain('Spoken Lines:');

    // Combined mode: reorder Sub-States within each beat (DIALOGUE before ACT, LIGHT excluded)
    const combinedResult = exportPromptDeterministic(RICH_SCENE, {
      headerStyle: 'none',
      blockRules: {
        INTENT: {included: false},
        LOGIC: {included: false},
        AESTHETIC: {included: false},
        OPENING: {included: false},
      },
      dimensionMode: 'combined',
      layout: 'prose_beats',
      dialogueFormat: 'quoted_prose',
      subStateOrder: ['DIALOGUE', 'ACT', 'CAM', 'AUDIO'],
      inlineTagRules: {
        LIGHT: {included: false},
        BLOCK: {included: true, tagStyle: 'colon_label', customLabel: 'Blocking'},
      },
      suffixText: '',
    });
    expect(combinedResult.text).not.toContain('Cyan lightning flashes');
    expect(combinedResult.text).toContain('Blocking: Maya frame-left facing screen-right');
    // Line 2 has DIALOGUE ordered before ACT, which precedes CAM
    const line2 = combinedResult.text.split('\n').find((l) => l.includes("You're late")) ?? '';
    expect(line2.indexOf('Eli (low, guarded) says')).toBeLessThan(
      line2.indexOf('Eli steps from the stairwell')
    );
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
      }
    }
  });
});
