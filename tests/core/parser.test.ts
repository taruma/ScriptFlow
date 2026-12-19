import {describe, expect, it} from 'vitest';
import {
  CANONICAL_STAGING_HEADERS,
  exportPlainText,
  isMultiBlockAuteurScript,
  parseAuteurScript,
  parseDialogueModifiers,
  parseExecutionLine,
  parseSubState,
} from '../../src/core/index.ts';
import {TEST_CRAFT_EXEMPLARS} from '../fixtures/craftExemplars.ts';
import {SCRIPT_PRESETS} from '../../src/data/presets.ts';

describe('Auteur Script v0.4.0 Parser', () => {
  it('parses all bundled presets and canonical craft exemplars with lossless raw round-tripping', () => {
    for (const exemplar of Object.values(TEST_CRAFT_EXEMPLARS)) {
      const doc = parseAuteurScript(exemplar.content);
      expect(doc.stagingBlocks.map((b) => b.name)).toEqual([
        'INTENT',
        'LOGIC',
        'AESTHETIC',
        'OPENING',
      ]);
      expect(doc.execution).not.toBeNull();
      expect(doc.execution?.headerName).toBe('EXECUTION');
      expect(doc.execution!.beats.length).toBeGreaterThanOrEqual(3);
      expect(exportPlainText(doc.raw)).toBe(exportPlainText(exemplar.content));
    }

    expect(SCRIPT_PRESETS).toHaveLength(20);
    for (const preset of SCRIPT_PRESETS) {
      const doc = parseAuteurScript(preset.content);
      expect(doc.stagingBlocks.length).toBeGreaterThanOrEqual(2);
      expect(doc.execution).not.toBeNull();
      expect(doc.execution?.headerName).toBe('EXECUTION');
      expect(doc.execution!.beats.length).toBeGreaterThanOrEqual(3);
      expect(exportPlainText(doc.raw)).toBe(exportPlainText(preset.content));
    }
  });

  it('treats blank lines inside [EXECUTION] as harmless spacers without merging or dropping beats', () => {
    const raw = `[INTENT]
Create a scene.

[EXECUTION]
[CAM 01] MS -> [ACT] Arthur raises the lamp -> <glass rattle>

[CAM 02] CU -> [ACT] Rosa steps back -> <floorboard creak>


[CAM 01] -> [ACT] Arthur lowers the lamp -> <soft click>`;

    const doc = parseAuteurScript(raw);
    expect(doc.execution?.beats).toHaveLength(3);
    expect(doc.execution?.beats.map((b) => b.index)).toEqual([1, 2, 3]);
    expect(doc.execution?.beats[0].subStates).toHaveLength(3);
    expect(doc.execution?.beats[1].subStates).toHaveLength(3);
    expect(doc.execution?.beats[2].subStates).toHaveLength(3);
  });

  it('never treats [TAG] lines inside [EXECUTION] as new Staging Macro-Blocks', () => {
    const raw = `[INTENT]
Create a scene.

[EXECUTION]
[CAM 01] -> [BLOCK] Miller frame-left -> [ACT] Miller slides the folder -> <paper scrape>
[CAM 02] CU on Ray -> [LIGHT] strobe sweeps across the wall -> [ACT] Ray squints`;

    const doc = parseAuteurScript(raw);
    expect(doc.stagingBlocks).toHaveLength(1);
    expect(doc.stagingBlocks[0].name).toBe('INTENT');
    expect(doc.execution?.beats).toHaveLength(2);
    expect(doc.execution?.beats[0].subStates[1].kind).toBe('block');
    expect(doc.execution?.beats[1].subStates[1].kind).toBe('light');
  });

  it('preserves -> inside [AESTHETIC] as token mapping without splitting as Execution chains', () => {
    const raw = `[AESTHETIC]
Location Mapping: Vintage retro bowling alley with neon lanes -> LOC01; Symmetrical library -> LOC02
Wardrobe Mapping: Evan in mustard track jacket -> EV01

[EXECUTION]
[CAM 01] WS in LOC01 -> [ACT] Evan in EV01 sets the bag down → <dull thud>`;

    const doc = parseAuteurScript(raw);
    expect(doc.stagingBlocks).toHaveLength(1);
    expect(doc.stagingBlocks[0].lines).toHaveLength(2);
    expect(doc.stagingBlocks[0].lines[0]).toContain('-> LOC01');
    expect(doc.execution?.beats).toHaveLength(1);
    expect(doc.execution?.beats[0].subStates).toHaveLength(3);
    expect(doc.execution?.beats[0].subStates[2]).toMatchObject({
      kind: 'foley',
      body: 'dull thud',
    });
  });

  it('parses all v0.4.0 inline syntax constructs cleanly', () => {
    const multiWord = parseSubState('Detective Miller says (low, guarded) {Stay right there.}', 0);
    expect(multiWord.kind).toBe('dialogue');
    expect(multiWord.dialogue).toEqual({
      speaker: 'Detective Miller',
      modifiers: '(low, guarded)',
      line: 'Stay right there.',
    });

    const french = parseSubState("Rosa says in French (calmly) {C'est fini.}", 1);
    expect(french.kind).toBe('dialogue');
    expect(french.dialogue).toEqual({
      speaker: 'Rosa',
      language: 'French',
      modifiers: '(calmly)',
      line: "C'est fini.",
    });

    const osParen = parseSubState('Miller says (O.S., flat) {They mean twenty years.}', 2);
    expect(osParen.kind).toBe('dialogue');
    expect(osParen.dialogue).toEqual({
      speaker: 'Miller',
      modifiers: '(O.S., flat)',
      line: 'They mean twenty years.',
    });

    const osPrefix = parseSubState('Arthur says O.S. (strained protest) {Hold the door!}', 3);
    expect(osPrefix.kind).toBe('dialogue');
    expect(osPrefix.dialogue).toEqual({
      speaker: 'Arthur',
      modifiers: 'O.S. (strained protest)',
      line: 'Hold the door!',
    });

    const bareDialogue = parseSubState('Miller says {Look at the dates, Ray.}', 4);
    expect(bareDialogue.kind).toBe('dialogue');
    expect(bareDialogue.dialogue).toEqual({
      speaker: 'Miller',
      line: 'Look at the dates, Ray.',
    });

    const foley = parseSubState('<steel table groaning under weight>', 5);
    expect(foley).toMatchObject({kind: 'foley', body: 'steel table groaning under weight'});

    const score = parseSubState('(sparse bowed cello drone)', 6);
    expect(score).toMatchObject({kind: 'score', body: 'sparse bowed cello drone'});

    const onscreenText = parseSubState('【THREE YEARS LATER】', 7);
    expect(onscreenText).toMatchObject({kind: 'onscreen_text', body: 'THREE YEARS LATER'});
  });

  it('separates screenplay character extensions from delivery parentheticals via parseDialogueModifiers', () => {
    expect(parseDialogueModifiers('(V.O., deadpan)')).toEqual({
      extensions: ['V.O.'],
      delivery: ['deadpan'],
    });
    expect(parseDialogueModifiers('(O.S., flat)')).toEqual({
      extensions: ['O.S.'],
      delivery: ['flat'],
    });
    expect(parseDialogueModifiers('O.S. (strained protest)')).toEqual({
      extensions: ['O.S.'],
      delivery: ['strained protest'],
    });
    expect(parseDialogueModifiers("(CONT'D, whispered, urgent)")).toEqual({
      extensions: ["CONT'D"],
      delivery: ['whispered', 'urgent'],
    });
    expect(parseDialogueModifiers('(FILTERED, PRE-LAP, metallic)')).toEqual({
      extensions: ['FILTERED', 'PRE-LAP'],
      delivery: ['metallic'],
    });
    expect(parseDialogueModifiers('(low, guarded)')).toEqual({
      extensions: [],
      delivery: ['low', 'guarded'],
    });
    expect(parseDialogueModifiers(undefined)).toEqual({
      extensions: [],
      delivery: [],
    });
  });

  it('splits both ASCII -> and Unicode → chaining operators inside [EXECUTION]', () => {
    const beat = parseExecutionLine(
      '[STATE IN] Mark grips rail → [ACT] Mark swings forward -> <steel ring> → [STATE OUT] Mark lands',
      1,
      10
    );
    expect(beat.subStates.map((s) => s.kind)).toEqual([
      'state_boundary',
      'action',
      'foley',
      'state_boundary',
    ]);
    expect(beat.subStates[0].tag).toBe('STATE IN');
    expect(beat.subStates[3].tag).toBe('STATE OUT');
  });

  it('parses says, sings, and raps dialogue verbs while omitting verb when says', () => {
    const spoken = parseSubState('Ada says in English (low) {Found it.}', 0);
    expect(spoken.kind).toBe('dialogue');
    expect(spoken.dialogue).toEqual({
      speaker: 'Ada',
      language: 'English',
      modifiers: '(low)',
      line: 'Found it.',
    });
    expect('verb' in (spoken.dialogue ?? {})).toBe(false);

    const sung = parseSubState('Maya sings in English (soft vibrato) {Stay~}', 1);
    expect(sung).toMatchObject({
      kind: 'dialogue',
      body: 'Stay~',
      dialogue: {
        speaker: 'Maya',
        verb: 'sings',
        language: 'English',
        modifiers: '(soft vibrato)',
        line: 'Stay~',
      },
    });

    const rapped = parseSubState('Jae raps in Korean (syncopated flow) {시간은 가는데!}', 2);
    expect(rapped).toMatchObject({
      kind: 'dialogue',
      body: '시간은 가는데!',
      dialogue: {
        speaker: 'Jae',
        verb: 'raps',
        language: 'Korean',
        modifiers: '(syncopated flow)',
        line: '시간은 가는데!',
      },
    });
  });

  it('detects multi-block canonical Auteur Scripts vs inline snippets for paste hydration', () => {
    expect(CANONICAL_STAGING_HEADERS).toContain('AESTHETIC');
    expect(CANONICAL_STAGING_HEADERS).toContain('INTENT');

    expect(
      isMultiBlockAuteurScript('[INTENT]\nTense standoff.\n\n[EXECUTION]\n[CAM 01] MS -> [ACT] Hold')
    ).toBe(true);
    expect(isMultiBlockAuteurScript('[INTENT]\nSingle header only')).toBe(false);
    expect(isMultiBlockAuteurScript('[CAM 01] MS -> [ACT] Ray walks in')).toBe(false);
  });

  it('parses generalized named camera slots while leaving non-slot CAM tags as tier2', () => {
    expect(parseSubState('[CAM POV] Eye-level 45mm looking down at the desk', 0)).toMatchObject({
      kind: 'camera',
      tag: 'CAM POV',
      body: 'Eye-level 45mm looking down at the desk',
      camera: {
        slot: 'CAM POV',
        isNumbered: true,
        descriptor: 'Eye-level 45mm looking down at the desk',
      },
    });

    expect(parseSubState('[CAM POV A]', 1)).toMatchObject({
      kind: 'camera',
      tag: 'CAM POV A',
      body: '',
      camera: {
        slot: 'CAM POV A',
        isNumbered: true,
        descriptor: '',
      },
    });

    expect(parseSubState('[CAM HERO-1] Tracking low', 2)).toMatchObject({
      kind: 'camera',
      tag: 'CAM HERO-1',
      camera: {
        slot: 'CAM HERO-1',
        isNumbered: true,
        descriptor: 'Tracking low',
      },
    });

    expect(parseSubState('[CAM  POV  A] PAN LEFT', 3)).toMatchObject({
      kind: 'camera',
      tag: 'CAM  POV  A',
      camera: {
        slot: 'CAM POV A',
        isNumbered: true,
        descriptor: 'PAN LEFT',
      },
    });

    expect(parseSubState('[CAMERA] Reset lens', 4).kind).toBe('tier2');
    expect(parseSubState('[CAM_01] Wide', 5).kind).toBe('tier2');
    expect(parseSubState('[CAM -] Wide', 6).kind).toBe('tier2');
  });

  it('parses Cinema and Audio timestamps as Macro-State prefixes, ->-chained Sub-States, and mid-line prefixes without breaking [CAM]/[ACT]', () => {
    const prefixClock = parseExecutionLine(
      '[00:00.0 - 00:02.0] [CAM 01] MS -> [ACT] Mark runs',
      1,
      5
    );
    expect(prefixClock.timestamp).toBe('00:00.0 - 00:02.0');
    expect(prefixClock.subStates[0]).toMatchObject({
      kind: 'camera',
      raw: '[00:00.0 - 00:02.0] [CAM 01] MS',
      camera: {slot: 'CAM 01', isNumbered: true, descriptor: 'MS'},
    });
    expect(prefixClock.subStates[0].timestamp).toBeUndefined();

    const prefixAudio = parseExecutionLine('[0.0s:7.0s] [SPACE] Rosa center -> <breath>', 2, 6);
    expect(prefixAudio.timestamp).toBe('0.0s:7.0s');
    expect(prefixAudio.subStates[0]).toMatchObject({
      kind: 'tier2',
      tag: 'SPACE',
      body: 'Rosa center',
      raw: '[0.0s:7.0s] [SPACE] Rosa center',
    });

    const prefixNatural = parseExecutionLine(
      '[START AT 00:06] [CAM 01] PULLING BACK -> [ACT] Mark hauls Robert',
      3,
      7
    );
    expect(prefixNatural.timestamp).toBe('START AT 00:06');
    expect(prefixNatural.subStates[0]).toMatchObject({
      kind: 'camera',
      camera: {slot: 'CAM 01', isNumbered: true, descriptor: 'PULLING BACK'},
    });

    const chained = parseExecutionLine('[00:00 - 00:04] -> [CAM 01] -> [AT 00:02] [ACT] Turn', 4, 8);
    expect(chained.timestamp).toBeUndefined();
    expect(chained.subStates[0]).toMatchObject({kind: 'timestamp', body: '00:00 - 00:04'});
    expect(chained.subStates[1]).toMatchObject({kind: 'camera', camera: {slot: 'CAM 01'}});
    expect(chained.subStates[2]).toMatchObject({
      kind: 'action',
      tag: 'ACT',
      timestamp: 'AT 00:02',
      body: 'Turn',
    });

    // Negative non-timestamp brackets stay tier2 or plain
    expect(parseSubState('[START AT HOME] Sit down', 0).kind).toBe('tier2');
    expect(parseSubState('[10] Count', 0).kind).toBe('tier2');
  });

  it('falls back to plain for whitespace-only onscreen_text brackets matching foley and score guards', () => {
    expect(parseSubState('【   】', 0)).toMatchObject({
      kind: 'plain',
      raw: '【   】',
    });
    expect(parseSubState('【TITLE】', 0)).toMatchObject({
      kind: 'onscreen_text',
      body: 'TITLE',
    });
  });
});

