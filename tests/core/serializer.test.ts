import {describe, expect, it} from 'vitest';
import {
  MACRO_HEADER_REGEX,
  deleteExecutionBeat,
  deleteExecutionSubState,
  deleteStagingBlock,
  exportPlainText,
  exportTagless,
  formatAuteurScript,
  insertExecutionBeat,
  insertExecutionSubState,
  insertStagingBlock,
  mergeExecutionSubStateWithPrevious,
  parseAuteurScript,
  reorderExecutionBeats,
  reorderExecutionSubStates,
  reorderStagingBlocks,
  sanitizeStagingHeaderName,
  updateExecutionBeat,
  updateExecutionSubState,
  updateStagingBlock,
} from '../../src/core/index.ts';
import {TEST_CRAFT_EXEMPLARS} from '../fixtures/craftExemplars.ts';
import {SCRIPT_PRESETS} from '../../src/data/presets.ts';

const INTERROGATION = TEST_CRAFT_EXEMPLARS['interrogation-coverage'].content;

describe('Auteur Script Serializer & Tagless Exporter', () => {
  it('updates a Staging block without altering other blocks or Execution beats', () => {
    const updated = updateStagingBlock(
      INTERROGATION,
      0,
      'Create a quiet thriller scene in a concrete room featuring Miller and Ray.'
    );
    const doc = parseAuteurScript(updated);

    expect(doc.stagingBlocks[0].rawBody).toBe(
      'Create a quiet thriller scene in a concrete room featuring Miller and Ray.'
    );
    expect(doc.stagingBlocks[1].name).toBe('LOGIC');
    expect(doc.execution?.beats).toHaveLength(3);
  });

  it('inserts and deletes Staging Macro-Blocks cleanly while preserving Execution beats', () => {
    const appended = insertStagingBlock(
      INTERROGATION,
      'continuity protocol',
      'Inherit exact final frame from @video1.'
    );
    const docAppended = parseAuteurScript(appended);
    expect(docAppended.stagingBlocks.map((b) => b.name)).toEqual([
      'INTENT',
      'LOGIC',
      'AESTHETIC',
      'OPENING',
      'CONTINUITY PROTOCOL',
    ]);
    expect(docAppended.stagingBlocks[4].rawBody).toBe('Inherit exact final frame from @video1.');
    expect(docAppended.execution?.beats).toHaveLength(3);

    // Strips brackets and inserts at explicit index (between block 0 and block 1)
    const insertedMid = insertStagingBlock(appended, '[props]', 'Manila folder; steel handcuffs', 0);
    const docMid = parseAuteurScript(insertedMid);
    expect(docMid.stagingBlocks[1].name).toBe('PROPS');

    // Inserts before first block when afterBlockIndex is -1
    const insertedTop = insertStagingBlock(insertedMid, 'STAGE', 'Concrete basement', -1);
    expect(parseAuteurScript(insertedTop).stagingBlocks[0].name).toBe('STAGE');

    // Ignores reserved Execution header names
    const ignored = insertStagingBlock(insertedMid, 'EXECUTION', 'should not insert');
    expect(ignored).toBe(insertedMid);

    // Deletes Staging block cleanly
    const afterDelete = deleteStagingBlock(insertedMid, 1);
    const docAfterDelete = parseAuteurScript(afterDelete);
    expect(docAfterDelete.stagingBlocks.map((b) => b.name)).toEqual([
      'INTENT',
      'LOGIC',
      'AESTHETIC',
      'OPENING',
      'CONTINUITY PROTOCOL',
    ]);
    expect(docAfterDelete.execution?.beats).toHaveLength(3);

    // Out-of-bounds delete is a safe no-op
    expect(deleteStagingBlock(afterDelete, 99)).toBe(afterDelete);
  });

  it('updates, inserts, deletes, and reorders Execution beats cleanly', () => {
    const edited = updateExecutionBeat(
      INTERROGATION,
      2,
      '[CAM 02] CU on Ray -> [ACT] Ray exhales smoke -> <chair creak>'
    );
    expect(parseAuteurScript(edited).execution?.beats[1].raw).toBe(
      '[CAM 02] CU on Ray -> [ACT] Ray exhales smoke -> <chair creak>'
    );

    const inserted = insertExecutionBeat(
      edited,
      1,
      '[CAM 01] -> [ACT] Silence hangs over the table -> <fluorescent hum>'
    );
    const docAfterInsert = parseAuteurScript(inserted);
    expect(docAfterInsert.execution?.beats).toHaveLength(4);
    expect(docAfterInsert.execution?.beats[1].raw).toContain('Silence hangs over the table');

    const reordered = reorderExecutionBeats(inserted, 4, 1);
    const docAfterReorder = parseAuteurScript(reordered);
    expect(docAfterReorder.execution?.beats).toHaveLength(4);
    expect(docAfterReorder.execution?.beats[0].raw).toContain('Miller leans forward');

    const deleted = deleteExecutionBeat(reordered, 1);
    const docAfterDelete = parseAuteurScript(deleted);
    expect(docAfterDelete.execution?.beats).toHaveLength(3);
    expect(docAfterDelete.execution?.beats[0].raw).toContain('MS, OTS Miller');
  });

  it('supports in-place waterfall Sub-State edits, -> splits, inserts, deletes, and merges', () => {
    // Update single Sub-State and split with ->
    const split = updateExecutionSubState(
      INTERROGATION,
      3,
      1,
      '[ACT] Miller leans forward -> <chair legs scraping>'
    );
    const docSplit = parseAuteurScript(split);
    expect(docSplit.execution?.beats[2].subStates.map((s) => s.raw)).toEqual([
      '[CAM 01]',
      '[ACT] Miller leans forward',
      '<chair legs scraping>',
      '[ACT] Park, in the background, uncrosses his arms and takes one step toward the table',
      "<steel table groaning under Miller's weight>",
    ]);

    // Insert a Sub-State after index 2
    const inserted = insertExecutionSubState(split, 3, 2, 'Miller says (quietly) {Your move.}');
    expect(parseAuteurScript(inserted).execution?.beats[2].subStates[3].kind).toBe('dialogue');

    // Merge Sub-State back into previous (Backspace at col 0)
    const merged = mergeExecutionSubStateWithPrevious(inserted, 3, 2);
    expect(parseAuteurScript(merged).execution?.beats[2].subStates[1].raw).toBe(
      '[ACT] Miller leans forward <chair legs scraping>'
    );

    // Delete single Sub-State
    const removed = deleteExecutionSubState(merged, 3, 2);
    expect(parseAuteurScript(removed).execution?.beats[2].subStates).toHaveLength(4);
  });

  it('reorders Sub-States inside a Macro-State losslessly without altering other Macro-Blocks or Macro-States', () => {
    const before = parseAuteurScript(INTERROGATION);
    const beat3Before = before.execution!.beats[2].subStates.map((s) => s.raw);
    expect(beat3Before.length).toBeGreaterThanOrEqual(4);

    // Move Sub-State 2 forward to index 3
    const movedDown = reorderExecutionSubStates(INTERROGATION, 3, 2, 3);
    const parsedDown = parseAuteurScript(movedDown);
    const beat3Down = parsedDown.execution!.beats[2].subStates.map((s) => s.raw);
    expect(beat3Down[2]).toBe(beat3Before[3]);
    expect(beat3Down[3]).toBe(beat3Before[2]);
    // Other Macro-States and Staging Macro-Blocks stay untouched
    expect(parsedDown.stagingBlocks.map((b) => b.rawBody)).toEqual(
      before.stagingBlocks.map((b) => b.rawBody)
    );
    expect(parsedDown.execution!.beats[0].raw).toBe(before.execution!.beats[0].raw);
    expect(parsedDown.execution!.beats[1].raw).toBe(before.execution!.beats[1].raw);

    // Move Sub-State 1 up into Lead slot 0 (free movement across 0..k)
    const movedToLead = reorderExecutionSubStates(INTERROGATION, 3, 1, 0);
    const beat3Lead = parseAuteurScript(movedToLead).execution!.beats[2].subStates.map((s) => s.raw);
    expect(beat3Lead[0]).toBe(beat3Before[1]);
    expect(beat3Lead[1]).toBe(beat3Before[0]);

    // Out-of-bounds, missing beat/execution, and same-index moves are safe no-ops
    expect(reorderExecutionSubStates(INTERROGATION, 3, 1, 1)).toBe(before.raw);
    expect(reorderExecutionSubStates(INTERROGATION, 3, -1, 1)).toBe(before.raw);
    expect(reorderExecutionSubStates(INTERROGATION, 3, 0, 99)).toBe(before.raw);
    expect(reorderExecutionSubStates(INTERROGATION, 99, 0, 1)).toBe(before.raw);
    const stagingOnly = '[INTENT]\nCreate a silent study.';
    expect(reorderExecutionSubStates(stagingOnly, 1, 0, 1)).toBe(stagingOnly);
  });

  it('inserts at index 0 (before first beat) and appends [EXECUTION] when missing', () => {
    const atTop = insertExecutionBeat(INTERROGATION, 0, '[CAM 01] WS -> [ACT] Room settles');
    const parsedTop = parseAuteurScript(atTop);
    expect(parsedTop.execution?.beats).toHaveLength(4);
    expect(parsedTop.execution?.beats[0].raw).toBe('[CAM 01] WS -> [ACT] Room settles');

    const stagingOnly = `[INTENT]\nCreate a silent study.`;
    const createdExec = insertExecutionBeat(stagingOnly, 0, '[CAM 01] MS -> [ACT] Door opens');
    const parsedNew = parseAuteurScript(createdExec);
    expect(parsedNew.execution?.beats).toHaveLength(1);
    expect(parsedNew.execution?.beats[0].raw).toBe('[CAM 01] MS -> [ACT] Door opens');
  });

  it('exports Tagless text cleanly and drops empty bare camera holds without dangling leading arrows', () => {
    const tagless = exportTagless(INTERROGATION);
    const doc = parseAuteurScript(tagless);

    expect(doc.execution?.beats).toHaveLength(3);
    // Line 1: [CAM 01] MS, OTS Miller -> [BLOCK] ... -> [ACT] ...
    expect(doc.execution?.beats[0].raw.startsWith('MS, OTS Miller -> Miller frame-left FG')).toBe(
      true
    );
    expect(doc.execution?.beats[0].raw).not.toContain('[CAM 01]');
    expect(doc.execution?.beats[0].raw).not.toContain('[BLOCK]');
    expect(doc.execution?.beats[0].raw).not.toContain('[ACT]');

    // Line 3: originally "[CAM 01] -> [ACT] Miller leans forward..."
    // Bare [CAM 01] hold must vanish with ZERO leading "->"
    const line3 = doc.execution!.beats[2].raw;
    expect(line3.startsWith('Miller leans forward')).toBe(true);
    expect(line3.startsWith('->')).toBe(false);
    expect(line3).toContain('-> Park, in the background, uncrosses his arms');
    expect(line3).toContain('<steel table groaning under Miller\'s weight>');
  });

  it('reorders Staging Macro-Blocks losslessly without altering bodies or Execution beats', () => {
    const before = parseAuteurScript(INTERROGATION);
    expect(before.stagingBlocks.map((b) => b.name)).toEqual([
      'INTENT',
      'LOGIC',
      'AESTHETIC',
      'OPENING',
    ]);

    const movedForward = reorderStagingBlocks(INTERROGATION, 0, 2);
    const parsedForward = parseAuteurScript(movedForward);
    expect(parsedForward.stagingBlocks.map((b) => b.name)).toEqual([
      'LOGIC',
      'AESTHETIC',
      'INTENT',
      'OPENING',
    ]);
    expect(parsedForward.stagingBlocks[2].rawBody).toBe(before.stagingBlocks[0].rawBody);
    expect(parsedForward.execution?.beats.map((b) => b.raw)).toEqual(
      before.execution?.beats.map((b) => b.raw)
    );

    const movedBack = reorderStagingBlocks(movedForward, 3, 0);
    expect(parseAuteurScript(movedBack).stagingBlocks.map((b) => b.name)).toEqual([
      'OPENING',
      'LOGIC',
      'AESTHETIC',
      'INTENT',
    ]);

    // Out-of-range and no-op moves return canonical raw unchanged
    expect(reorderStagingBlocks(INTERROGATION, 1, 1)).toBe(before.raw);
    expect(reorderStagingBlocks(INTERROGATION, -1, 2)).toBe(before.raw);
    expect(reorderStagingBlocks(INTERROGATION, 0, 99)).toBe(before.raw);
  });

  it('normalizes CRLF and trailing spaces in exportPlainText', () => {
    const messy = '[INTENT]   \r\nCreate a scene.  \r\n\r\n[EXECUTION]\r\n[CAM 01] MS -> [ACT] Hold  \r\n';
    expect(exportPlainText(messy)).toBe(
      '[INTENT]\nCreate a scene.\n\n[EXECUTION]\n[CAM 01] MS -> [ACT] Hold'
    );
  });

  it('sanitizes custom Staging headers containing "/" so they always re-parse cleanly via MACRO_HEADER_REGEX', () => {
    const withSlash = insertStagingBlock(
      INTERROGATION,
      'PROPS / WARDROBE',
      'Manila folder; charcoal overcoat'
    );
    const parsed = parseAuteurScript(withSlash);
    const inserted = parsed.stagingBlocks[parsed.stagingBlocks.length - 1];

    expect(inserted.name).toBe('PROPS WARDROBE');
    expect(inserted.rawBody).toBe('Manila folder; charcoal overcoat');
    expect(MACRO_HEADER_REGEX.test(`[${inserted.name}]`)).toBe(true);
    expect(parsed.execution?.beats).toHaveLength(3);

    // Compact slash without spaces and bracket-wrapped slash headers also remain grammar-valid
    expect(sanitizeStagingHeaderName('PROPS/WARDROBE')).toBe('PROPS WARDROBE');
    expect(sanitizeStagingHeaderName('[audio / sfx]')).toBe('AUDIO SFX');
    expect(sanitizeStagingHeaderName('///')).toBe('');

    // Slash-only input is a safe no-op
    expect(insertStagingBlock(INTERROGATION, '///', 'ignored')).toBe(
      parseAuteurScript(INTERROGATION).raw
    );
  });

  it('blocks all reserved Execution headers in insertStagingBlock regardless of case or brackets', () => {
    const canonicalRaw = parseAuteurScript(INTERROGATION).raw;
    for (const reserved of ['EXECUTION', 'timeline', '[BEATS]', '  Shotlist  ']) {
      expect(insertStagingBlock(INTERROGATION, reserved, 'should not insert')).toBe(canonicalRaw);
    }
  });

  it('formats whitespace non-destructively: strips empty lines inside blocks, trims trailing spaces, and enforces one blank line between Macro-Blocks without altering inline text', () => {
    const messy = [
      '',
      '  ',
      '[INTENT]   ',
      '',
      'Tense confrontation.   ',
      '   ',
      'Zero camera shake.  ',
      '[AESTHETIC]',
      'Lighting:   Sodium lamps->ALLEY_KEY  ',
      '',
      'Audio: Steady rain\t',
      '',
      '',
      '',
      '[EXECUTION]  ',
      '',
      '[CAM 01] MS->[ACT] Mara turns  ',
      '',
      '   ',
      'Mara says {Stay back.}  ->  <boots crunching gravel>   ',
      '',
      '',
    ].join('\r\n');

    const formatted = formatAuteurScript(messy);

    expect(formatted).toBe(
      [
        '[INTENT]',
        'Tense confrontation.',
        'Zero camera shake.',
        '',
        '[AESTHETIC]',
        'Lighting:   Sodium lamps->ALLEY_KEY',
        'Audio: Steady rain',
        '',
        '[EXECUTION]',
        '[CAM 01] MS->[ACT] Mara turns',
        'Mara says {Stay back.}  ->  <boots crunching gravel>',
      ].join('\n')
    );

    // Strictly idempotent
    expect(formatAuteurScript(formatted)).toBe(formatted);

    // Whitespace-only input formats cleanly to empty string
    expect(formatAuteurScript('  \r\n\t\n  ')).toBe('');

    // Non-destructive on canonical presets: AST Macro-Blocks and Macro-States remain identical
    for (const preset of SCRIPT_PRESETS) {
      const before = parseAuteurScript(preset.content);
      const after = parseAuteurScript(formatAuteurScript(preset.content));
      expect(after.stagingBlocks.map((b) => b.name)).toEqual(
        before.stagingBlocks.map((b) => b.name)
      );
      expect(after.execution?.beats.map((b) => b.raw)).toEqual(
        before.execution?.beats.map((b) => b.raw)
      );
    }
  });

  it('preserves timestamps in exportTagless while stripping [TAG] tokens and honoring join style', () => {
    const raw = `[INTENT]
Timed scene.

[EXECUTION]
[00:00.0 - 00:02.0] [CAM 01] -> [ACT] Mark lunges
[0.0s:4.0s] -> [CAM 01] -> [ACT] Robert ducks
[CAM 01] -> [AT 00:04] [ACT] Mark turns
[START AT 00:06] [CAM 02] CU -> [ACT] Both freeze`;

    expect(exportTagless(raw)).toBe(`[INTENT]
Timed scene.

[EXECUTION]
[00:00.0 - 00:02.0] Mark lunges
[0.0s:4.0s] -> Robert ducks
[AT 00:04] Mark turns
[START AT 00:06] CU -> Both freeze`);

    const updated = updateExecutionSubState(raw, 1, 0, '[00:00.0 - 00:02.5] [CAM 01] PUSHING IN');
    const reparsed = parseAuteurScript(updated);
    expect(reparsed.execution?.beats[0].timestamp).toBe('00:00.0 - 00:02.5');
    expect(reparsed.execution?.beats[0].subStates[0].camera?.descriptor).toBe('PUSHING IN');
  });
});
