import {describe, expect, it} from 'vitest';
import {extractMetadata, parseAuteurScript} from '../../src/core/index.ts';
import {
  buildMergedCameraClips,
  buildSpeakerColorMap,
  buildTimelineModel,
  clampCarouselHeight,
  countSpokenWords,
  DEFAULT_TIMELINE_PREFS,
  findActiveTimelineCursor,
  formatCompactClipLabel,
  formatTimelineClock,
  getMetronomeStepIndex,
  getSpeakerPalette,
  loadTimelinePrefs,
  packTrackLanes,
  parseTimestampToSeconds,
  resolveMacroStateIntervals,
  resolveOutlineScrollTargetId,
  resolveTrackDisplayLabel,
  saveTimelinePrefs,
} from '../../src/ui/timeline/index.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('parseTimestampToSeconds', () => {
  it('parses clock ranges, decimal seconds ranges, and anchors', () => {
    expect(parseTimestampToSeconds('00:00 - 00:04')).toEqual({
      kind: 'range',
      startSec: 0,
      endSec: 4,
    });
    expect(parseTimestampToSeconds('[00:01.5 - 01:05.25]')).toEqual({
      kind: 'range',
      startSec: 1.5,
      endSec: 65.25,
    });
    expect(parseTimestampToSeconds('0.0s:4.0s')).toEqual({
      kind: 'range',
      startSec: 0,
      endSec: 4,
    });
    expect(parseTimestampToSeconds('START AT 00:06')).toEqual({
      kind: 'anchor',
      startSec: 6,
    });
    expect(parseTimestampToSeconds('AT 00:04.5')).toEqual({
      kind: 'anchor',
      startSec: 4.5,
    });
    expect(parseTimestampToSeconds('12.5s')).toEqual({
      kind: 'anchor',
      startSec: 12.5,
    });
  });

  it('rejects invalid or reversed timestamps', () => {
    expect(parseTimestampToSeconds('')).toBeNull();
    expect(parseTimestampToSeconds('00:06 - 00:02')).toBeNull();
    expect(parseTimestampToSeconds('00:75')).toBeNull();
    expect(parseTimestampToSeconds('CAM 01')).toBeNull();
  });
});

describe('resolveMacroStateIntervals', () => {
  it('supports both even and natural speech-weighted spacing on untimed scripts', () => {
    const raw = [
      '[INTENT]',
      'Create a walk-and-talk scene.',
      '',
      '[EXECUTION]',
      '[CAM 01] MS -> [ACT] Robert looks down -> Robert says {What model takes this?} -> [ACT] Mark shrugs -> Mark says {None. It is for me.} -> Robert says {You invented a whole notation just to talk to yourself.}',
      '[CAM 01] -> [ACT] Mark stops bike -> <brake click>',
    ].join('\n');

    const doc = parseAuteurScript(raw);

    const evenResolved = resolveMacroStateIntervals(doc.execution!.beats, 10, {
      spacingMode: 'even',
    });
    expect(evenResolved.clockMode).toBe('unscripted');
    expect(evenResolved.intervals[0].durationSec).toBe(5);
    expect(evenResolved.intervals[1].durationSec).toBe(5);

    const naturalResolved = resolveMacroStateIntervals(doc.execution!.beats, 10, {
      spacingMode: 'natural',
      wpmBaseline: 150,
    });
    expect(naturalResolved.clockMode).toBe('unscripted');
    expect(naturalResolved.isAutoDuration).toBe(false);
    // Speech-heavy S1 gets noticeably more time than silent physical S2
    expect(naturalResolved.intervals[0].durationSec).toBeGreaterThan(
      naturalResolved.intervals[1].durationSec * 2
    );

    const autoResolved = resolveMacroStateIntervals(doc.execution!.beats, null, {
      spacingMode: 'natural',
      wpmBaseline: 150,
    });
    expect(autoResolved.isAutoDuration).toBe(true);
    expect(autoResolved.totalDurationSec).toBe(autoResolved.autoDurationSec);
    expect(autoResolved.autoDurationSec).toBeGreaterThan(5);
  });

  it('supports audio-only spacing strictly from dialogue, foley, and score cues', () => {
    const raw = [
      '[EXECUTION]',
      '[CAM 01] MS -> [ACT] Step 1 -> [ACT] Step 2 -> [ACT] Step 3 -> [ACT] Step 4 -> [ACT] Step 5 -> [BLOCK] Cross -> [LIGHT] Flash',
      '[CAM 02] CU -> Robert says {Short line here.} -> <door slam>',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const naturalResolved = resolveMacroStateIntervals(doc.execution!.beats, 10, {
      spacingMode: 'natural',
      wpmBaseline: 150,
    });
    const audioResolved = resolveMacroStateIntervals(doc.execution!.beats, 10, {
      spacingMode: 'audio',
      wpmBaseline: 150,
    });

    // Natural gives the visual-heavy silent S1 noticeably more weight than Audio-only does
    expect(naturalResolved.intervals[0].durationSec).toBeGreaterThan(
      audioResolved.intervals[0].durationSec
    );
    // Audio-only gives the dialogue+foley S2 more time than the silent visual-heavy S1
    expect(audioResolved.intervals[1].durationSec).toBeGreaterThan(
      audioResolved.intervals[0].durationSec
    );
  });

  it('interpolates leading states before [START AT 00:06] and extends trailing states cleanly', () => {
    const raw = [
      '[EXECUTION]',
      '[CAM 01] MS -> [ACT] Step one',
      '[CAM 01] -> [ACT] Step two',
      '[CAM 01] -> [ACT] Step three',
      '[START AT 00:06] [CAM 02] CU -> [ACT] Turn point',
      '[CAM 02] -> [ACT] Reaction',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const resolved = resolveMacroStateIntervals(doc.execution!.beats, null);

    expect(resolved.clockMode).toBe('anchored');
    expect(resolved.intervals.map((i) => [i.startSec, i.endSec])).toEqual([
      [0, 2],
      [2, 4],
      [4, 6],
      [6, 8],
      [8, 10],
    ]);
    expect(resolved.scriptedDurationSec).toBe(10);

    const extended = resolveMacroStateIntervals(doc.execution!.beats, 12);
    expect(extended.isScaledFromScript).toBe(true);
    expect(extended.intervals[2].endSec).toBe(6);
    expect(extended.intervals[3]).toMatchObject({startSec: 6, endSec: 9, timeSource: 'scaled'});
    expect(extended.intervals[4]).toMatchObject({startSec: 9, endSec: 12, timeSource: 'scaled'});
  });

  it('scales explicit range scripts proportionally and detects gaps/overlaps', () => {
    const raw = [
      '[EXECUTION]',
      '[00:00 - 00:02] [CAM 01] MS -> [ACT] First',
      '[00:03 - 00:05] [CAM 02] CU -> [ACT] Second after 1s gap',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const exact = resolveMacroStateIntervals(doc.execution!.beats, null);

    expect(exact.clockMode).toBe('timecoded');
    expect(exact.totalDurationSec).toBe(5);
    expect(exact.gaps).toEqual([
      {
        afterBeatIndex: 1,
        startSec: 2,
        endSec: 3,
        durationSec: 1,
        isOverlap: false,
      },
    ]);

    const doubled = resolveMacroStateIntervals(doc.execution!.beats, 10);
    expect(doubled.isScaledFromScript).toBe(true);
    expect(doubled.intervals[0]).toMatchObject({startSec: 0, endSec: 4, timeSource: 'scaled'});
    expect(doubled.intervals[1]).toMatchObject({startSec: 6, endSec: 10, timeSource: 'scaled'});
    expect(doubled.gaps[0].durationSec).toBe(2);
  });
});

describe('buildTimelineModel', () => {
  it('decouples Visual and Audio tracks so [ACT] does not steal speaking time from {Dialogue}', () => {
    const raw = [
      '[INTENT]',
      'Create a walk-and-talk conversation.',
      '',
      '[EXECUTION]',
      '[00:00.0 - 00:06.0] [CAM 01] MS -> [ACT] Mark looks down with a sheepish grin -> Mark says in English {Look, anyone who actually makes films...} -> [ACT] Mark shrugs -> Mark says in English {...would tell me I am doing it wrong.} -> [ACT] Robert nods -> Robert says in English {Almost certainly.} -> [ACT] Mark laughs',
      '[00:06.0 - 00:08.5] [CAM 01] -> [ACT] Robert stops -> <soft brake click>',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const meta = extractMetadata(doc);
    const model = buildTimelineModel(doc, meta, {
      targetDurationSec: null,
      wpmBaseline: 150,
    });

    expect(model.visualTracks).toEqual(['camera', 'action']);
    expect(model.audioTracks).toEqual(['dialogue', 'foley']);
    expect(model.shotChambers).toEqual([
      {
        id: 'chamber-1-2',
        slot: 'CAM 01',
        startBeatIndex: 1,
        endBeatIndex: 2,
        startSec: 0,
        endSec: 8.5,
      },
    ]);

    // S1 has 16 spoken words across 6.0s -> ~160 WPM overall, NOT starved by the 4 [ACT] blocks!
    const s1 = model.macroStates[0];
    expect(s1.audioSubStates).toHaveLength(3);
    expect(s1.visualSubStates).toHaveLength(4);
    expect(s1.audioSubStates[0].startSec).toBe(0);
    expect(s1.audioSubStates[2].endSec).toBe(6);

    const firstDialogue = s1.audioSubStates[0];
    expect(firstDialogue.dialogueMetrics?.paceLevel).toBe('comfortable');
    expect(firstDialogue.dialogueMetrics?.impliedWpm).toBeLessThan(180);

    // Parallel Visual [ACT] and Audio {Dialogue} both light up simultaneously under playhead
    const cursor = findActiveTimelineCursor(model, 0.25);
    expect(cursor.beatIndex).toBe(1);
    expect(cursor.activeSubStateIds).toContain(firstDialogue.id);
    expect(cursor.activeSubStateIds).toContain(s1.visualSubStates[0].id);

    // Regression: seeking to the exact boundary start of S2 (6.0s) must select S2, never bleed S1
    const boundaryCursor = findActiveTimelineCursor(model, model.macroStates[1].startSec);
    expect(boundaryCursor.beatIndex).toBe(2);
    expect(boundaryCursor.activeSubStateIds).not.toContain(firstDialogue.id);

    // Structured Cue Card fields strip redundant [ACT] prefixes and expose line-first dialogue parts
    expect(s1.visualSubStates[0].cleanBody).toBe('Mark looks down with a sheepish grin');
    expect(firstDialogue.previewText).toBe('“Look, anyone who actually makes films...”');
    expect(firstDialogue.fullText).toBe(
      'Mark English: “Look, anyone who actually makes films...”'
    );
    expect(firstDialogue.dialogueDisplay).toEqual({
      speaker: 'Mark',
      language: 'English',
      extensions: [],
      delivery: [],
      line: 'Look, anyone who actually makes films...',
    });

    // Global Scene Stats counts for left Stats panel
    expect(model.globalPace).toMatchObject({
      shotCount: 1,
      cutCount: 0,
      totalWords: 16,
      visualSubStateCount: 7, // 2 camera + 5 action
      audioSubStateCount: 4, // 3 dialogue + 1 foley
    });
  });

  it('flags genuinely tight explicit dialogue windows and snaps mid-line [AT] anchors', () => {
    const raw = [
      '[EXECUTION]',
      '[00:00.0 - 00:02.0] [CAM 01] MS -> [ACT] Miller slides folder -> Miller says {Look closely at the dates stamped on every single page before you lie again.}',
      '[00:02.0 - 00:05.0] [CAM 02] CU -> [AT 00:03.5] [ACT] Clock ticks -> (low cello pulse)',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: null,
      wpmBaseline: 150,
    });

    const s1Dial = model.macroStates[0].audioSubStates[0];
    expect(s1Dial.dialogueMetrics?.wordCount).toBe(14);
    expect(s1Dial.dialogueMetrics?.paceLevel).toBe('tight');
    expect(s1Dial.dialogueMetrics?.overhangSec).toBeGreaterThan(2.5);

    const s2Act = model.macroStates[1].visualSubStates[0];
    expect(s2Act.anchoredSec).toBe(3.5);
    expect(s2Act.startSec).toBeCloseTo(3.5, 2);
  });

  it('keeps natural conversational dialogue scenes unflagged at 25s and flags rushed 12s squeeze', () => {
    const raw = [
      '[EXECUTION]',
      '[CAM 01] -> [ACT] Robert squints -> Robert says {What model takes this?} -> [ACT] Mark shrugs -> Mark says {None. It is for me.} -> Robert says {You invented a whole notation just to talk to yourself.}',
      '[CAM 01] -> [ACT] Mark grins -> Mark says {Look, anyone who actually makes films...} -> Mark says {...would tell me I am doing it wrong.} -> Robert says {Almost certainly.}',
      '[CAM 01] -> [ACT] Mark gestures -> Mark says {Doesn’t matter.} -> Mark says {It is not for a model—} -> Mark says {I just needed a way to picture the scene.}',
      '[CAM 01] -> [ACT] Mark looks ahead -> Mark says {Plus... it is nice seeing what actually clicked since last week.}',
      '[CAM 01] -> [ACT] Robert halts -> <soft click>',
      '[CAM 01] -> [ACT] Robert looks up -> Robert says {Huh. I can actually see the room.} -> Mark says {Right?}',
      '[CAM 01] -> [ACT] Robert passes phone -> <soft metallic click>',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const meta = extractMetadata(doc);

    const at25s = buildTimelineModel(doc, meta, {
      targetDurationSec: 25,
      wpmBaseline: 175,
      spacingMode: 'natural',
    });
    expect(at25s.globalPace.tightDialogueCount).toBe(0);
    expect(at25s.globalPace.level).not.toBe('tight');

    const at12s = buildTimelineModel(doc, meta, {
      targetDurationSec: 12,
      wpmBaseline: 175,
      spacingMode: 'natural',
    });
    expect(at12s.globalPace.tightDialogueCount).toBeGreaterThan(0);
    expect(at12s.globalPace.level).toBe('tight');
  });

  it('handles spoken word counts, clock formatting, and empty execution gracefully', () => {
    expect(countSpokenWords('Wait... — what happened?!')).toBe(3);
    expect(formatTimelineClock(65.42)).toBe('01:05.4');

    const emptyDoc = parseAuteurScript('[INTENT]\nEmpty execution.');
    const model = buildTimelineModel(emptyDoc, extractMetadata(emptyDoc), {
      targetDurationSec: 15,
      wpmBaseline: 150,
    });
    expect(model.macroStates).toEqual([]);
    expect(model.totalDurationSec).toBe(15);
    expect(findActiveTimelineCursor(model, 2)).toEqual({
      beatIndex: null,
      activeSubStateIds: [],
      activeSubStateId: null,
    });
  });
});

describe('timelinePrefs localStorage persistence', () => {
  it('saves, loads, and sanitizes per-script timeline prefs including spacingMode and carouselHeightPx', () => {
    const storage = createMemoryStorage();
    expect(loadTimelinePrefs('script-a', storage)).toEqual(DEFAULT_TIMELINE_PREFS);

    saveTimelinePrefs(
      'script-a',
      {
        targetDurationSec: 18.5,
        wpmBaseline: 180,
        zoomMode: 'normal',
        spacingMode: 'even',
        carouselHeightPx: 280,
      },
      storage
    );
    expect(loadTimelinePrefs('script-a', storage)).toEqual({
      targetDurationSec: 18.5,
      wpmBaseline: 180,
      zoomMode: 'normal',
      spacingMode: 'even',
      carouselHeightPx: 280,
    });

    // Legacy zoomMode values ('detail', '1x', '1.5x', '2x') migrate cleanly to 'normal'
    storage.setItem(
      'auteur-timeline-prefs-v1:script-legacy-detail',
      JSON.stringify({zoomMode: 'detail'})
    );
    expect(loadTimelinePrefs('script-legacy-detail', storage).zoomMode).toBe('normal');

    storage.setItem(
      'auteur-timeline-prefs-v1:script-legacy-1x',
      JSON.stringify({zoomMode: '1x'})
    );
    expect(loadTimelinePrefs('script-legacy-1x', storage).zoomMode).toBe('normal');

    storage.setItem(
      'auteur-timeline-prefs-v1:script-legacy-2x',
      JSON.stringify({zoomMode: '2x'})
    );
    expect(loadTimelinePrefs('script-legacy-2x', storage).zoomMode).toBe('normal');

    storage.setItem(
      'auteur-timeline-prefs-v1:script-clamp',
      JSON.stringify({carouselHeightPx: 9999, spacingMode: 'bad', cardDensity: 'bad'})
    );
    expect(loadTimelinePrefs('script-clamp', storage)).toEqual({
      targetDurationSec: null,
      wpmBaseline: 175,
      zoomMode: 'fit',
      spacingMode: 'audio',
      carouselHeightPx: 900,
    });

    expect(clampCarouselHeight(700, 800)).toBe(600);
    expect(clampCarouselHeight(100, 800)).toBe(150);

    storage.setItem('auteur-timeline-prefs-v1:script-bad', '{bad-json');
    expect(loadTimelinePrefs('script-bad', storage)).toEqual(DEFAULT_TIMELINE_PREFS);
    expect(DEFAULT_TIMELINE_PREFS.carouselHeightPx).toBeNull();
  });

  it('computes metronome step indices for 1s and 4/4 cadences', () => {
    expect(getMetronomeStepIndex(0, '1s')).toBe(0);
    expect(getMetronomeStepIndex(0.95, '1s')).toBe(0);
    expect(getMetronomeStepIndex(1.0, '1s')).toBe(1);
    expect(getMetronomeStepIndex(4.0, '1s')).toBe(4);

    expect(getMetronomeStepIndex(0, '4/4')).toBe(0);
    expect(getMetronomeStepIndex(0.5, '4/4')).toBe(1);
    expect(getMetronomeStepIndex(1.0, '4/4')).toBe(2);
    expect(getMetronomeStepIndex(2.0, '4/4')).toBe(4);
  });
});

describe('packTrackLanes', () => {
  it('clamps narrow trailing pills inside their parent Macro-State boundary so subsequent CUTs stay on lane 0', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> [ACT] Rosa opens folder. -> Rosa says {Look.} -> [ACT] Glance
[CAM 02] -> [ACT] Evan leans in. -> Evan says {Show me.}
[CAM 03] -> [ACT] Fiona checks watch. -> Fiona says {Time is up.}`);

    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 8,
      wpmBaseline: 175,
      spacingMode: 'even',
    });

    const macroBoundsByBeat = new Map(
      model.macroStates.map((col) => [
        col.beatIndex,
        {startSec: col.startSec, endSec: col.endSec},
      ])
    );
    const actionItems = model.macroStates.flatMap((col) =>
      col.visualSubStates.filter((ss) => ss.dimension === 'action')
    );

    // Tight pxPerSecond where a 28px minimum width would overshoot a ~0.2s trailing slot
    const pxPerSecond = 40;
    const packed = packTrackLanes(actionItems, pxPerSecond, {
      isCamera: false,
      macroBoundsByBeat,
    });

    // Every Action pill must stay on lane 0, never pushed onto row 2 across CUT lines
    expect(packed.laneCount).toBe(1);
    for (const p of packed.placements) {
      const bounds = macroBoundsByBeat.get(p.item.macroStateIndex)!;
      expect(p.left + p.width).toBeLessThanOrEqual(bounds.endSec * pxPerSecond);
      expect(p.left).toBeGreaterThanOrEqual(bounds.startSec * pxPerSecond);
    }
  });

  it('still opens a second lane when items genuinely overlap inside the same Macro-State', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> [ACT] First concurrent beat -> [ACT] Second beat`);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 2,
      wpmBaseline: 175,
      spacingMode: 'even',
    });
    const baseAction = model.macroStates[0].visualSubStates[0];
    const overlapping = [
      {...baseAction, id: 'a1', startSec: 0, endSec: 1.5, subStateIndex: 2},
      {...baseAction, id: 'a2', startSec: 0.4, endSec: 1.8, subStateIndex: 3},
    ];

    const packed = packTrackLanes(overlapping, 100, {
      isCamera: false,
      macroBoundsByBeat: new Map([[1, {startSec: 0, endSec: 2}]]),
    });

    expect(packed.laneCount).toBe(2);
    expect(packed.placements.map((p) => p.laneIndex)).toEqual([0, 1]);
  });
});

describe('timeline clip styling helpers', () => {
  it('assigns deterministic distinct colors across 3+ speakers case-insensitively', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> Mark says {First line.} -> Robert says {Second line.}
[CAM 02] -> Priya says {Third line.} -> mark says {Reply.}`);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 10,
      wpmBaseline: 175,
      spacingMode: 'audio',
    });

    const map = buildSpeakerColorMap(model.macroStates);
    expect(map.size).toBe(3);
    const c1 = getSpeakerPalette(map, 'MARK');
    const c2 = getSpeakerPalette(map, 'Robert');
    const c3 = getSpeakerPalette(map, 'PRIYA');
    expect(c1).toEqual(getSpeakerPalette(map, 'mark'));
    expect(new Set([c1.dot, c2.dot, c3.dot]).size).toBe(3);
  });

  it('merges persistent HOLD camera shots, breaks on movement changes, and splits on CUT and RECALL', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] Wide two-shot -> [ACT] Beat one
[CAM 01] -> [ACT] Beat two held without new movement
[CAM 01] PUSH IN on Mark -> [ACT] Camera reframes continuously
[CAM 02] MCU Robert -> [ACT] Cut to Robert
[CAM 01] -> [ACT] Recall back to wide`);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 15,
      wpmBaseline: 175,
      spacingMode: 'even',
    });

    const merged = buildMergedCameraClips(model.macroStates);
    expect(merged).toHaveLength(4);
    expect(merged[0]).toMatchObject({
      slot: 'CAM 01',
      startBeatIndex: 1,
      endBeatIndex: 2,
      isMovementChange: false,
    });
    expect(merged[0].memberBeats).toHaveLength(2);
    expect(merged[1]).toMatchObject({
      slot: 'CAM 01',
      startBeatIndex: 3,
      endBeatIndex: 3,
      isMovementChange: true,
    });
    expect(merged[2]).toMatchObject({
      slot: 'CAM 02',
      startBeatIndex: 4,
      endBeatIndex: 4,
      isMovementChange: false,
    });
    expect(merged[3]).toMatchObject({
      slot: 'CAM 01',
      startBeatIndex: 5,
      endBeatIndex: 5,
      isMovementChange: false,
    });
  });

  it('adapts light_vfx track label to VFX, Light, or Light / VFX based on actual script tags', () => {
    const vfxOnlyDoc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> [VFX] Ocean wave foam bursts`);
    const vfxOnlyModel = buildTimelineModel(vfxOnlyDoc, extractMetadata(vfxOnlyDoc), {
      targetDurationSec: 4,
      wpmBaseline: 175,
    });
    expect(resolveTrackDisplayLabel('light_vfx', vfxOnlyModel.macroStates, 'Light / VFX')).toBe('VFX');

    const lightOnlyDoc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> [LIGHT] Amber sunset backlight`);
    const lightOnlyModel = buildTimelineModel(lightOnlyDoc, extractMetadata(lightOnlyDoc), {
      targetDurationSec: 4,
      wpmBaseline: 175,
    });
    expect(resolveTrackDisplayLabel('light_vfx', lightOnlyModel.macroStates, 'Light / VFX')).toBe('Light');

    const bothDoc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> [VFX] Spray -> [LIGHT] Flash`);
    const bothModel = buildTimelineModel(bothDoc, extractMetadata(bothDoc), {
      targetDurationSec: 4,
      wpmBaseline: 175,
    });
    expect(resolveTrackDisplayLabel('light_vfx', bothModel.macroStates, 'Light / VFX')).toBe(
      'Light / VFX'
    );
  });

  it('drops redundant prefixes on Triad tracks, keeps Tier-2 tags, and switches to micro below width threshold', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> [ACT] Opens the heavy oak door -> [LIGHT] Amber rim flicker -> Mark says {Wait here.}`);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 6,
      wpmBaseline: 175,
      spacingMode: 'even',
    });

    const actItem = model.macroStates[0].visualSubStates.find((s) => s.dimension === 'action')!;
    const lightItem = model.macroStates[0].visualSubStates.find((s) => s.dimension === 'light_vfx')!;
    const dialItem = model.macroStates[0].audioSubStates.find((s) => s.dimension === 'dialogue')!;

    expect(formatCompactClipLabel(actItem, 20)).toEqual({kind: 'micro'});
    expect(formatCompactClipLabel(actItem, 120)).toEqual({
      kind: 'text',
      primary: 'Opens the heavy oak door',
    });

    expect(formatCompactClipLabel(lightItem, 50)).toEqual({
      kind: 'tag',
      tag: 'LIGHT',
    });
    expect(formatCompactClipLabel(lightItem, 120)).toEqual({
      kind: 'tag_text',
      tag: 'LIGHT',
      primary: 'Amber rim flicker',
    });

    expect(formatCompactClipLabel(dialItem, 24)).toEqual({kind: 'micro'});
    expect(formatCompactClipLabel(dialItem, 60)).toEqual({
      kind: 'speaker',
      speaker: 'Mark',
    });
    expect(formatCompactClipLabel(dialItem, 140)).toEqual({
      kind: 'speaker_line',
      speaker: 'Mark',
      primary: 'Wait here.',
    });
  });

  it('resolves outline auto-scroll targets in priority order (selected -> active -> focused beat -> null)', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] -> [ACT] Opens door -> Mark says {First.}
[CAM 02] -> [ACT] Steps inside -> Robert says {Second.}`);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 8,
      wpmBaseline: 175,
      spacingMode: 'even',
    });

    const allDialogue = model.macroStates.flatMap((col) =>
      col.audioSubStates.filter((item) => Boolean(item.dialogueDisplay))
    );
    const robertOnly = allDialogue.filter((item) => item.dialogueDisplay?.speaker === 'Robert');
    const markDial = allDialogue[0];
    const robertDial = allDialogue[1];
    const camBeat1 = model.macroStates[0].cameraSubStates[0];

    // 1. Prefers selectedSubStateId when visible
    expect(
      resolveOutlineScrollTargetId(allDialogue, [robertDial.id], markDial.id, 2)
    ).toBe(markDial.id);

    // 2. Falls back to activeSubStateIds when selectedSubStateId is filtered out or null
    expect(
      resolveOutlineScrollTargetId(robertOnly, [robertDial.id], markDial.id, 1)
    ).toBe(robertDial.id);
    expect(
      resolveOutlineScrollTargetId(allDialogue, [camBeat1.id, robertDial.id], null, 1)
    ).toBe(robertDial.id);

    // 3. Falls back to focusedBeatIndex when activeSubStateIds only holds non-visible dimensions
    expect(
      resolveOutlineScrollTargetId(allDialogue, [camBeat1.id], null, 1)
    ).toBe(markDial.id);

    // 4. Returns null when no visible items match
    expect(
      resolveOutlineScrollTargetId(robertOnly, [camBeat1.id], markDial.id, 1)
    ).toBeNull();
    expect(
      resolveOutlineScrollTargetId([], [markDial.id], markDial.id, 1)
    ).toBeNull();
  });

  it('splits rapid-cut multi-[CAM] Macro-States into sequential Camera clips, scoped child tracks, mid-line cuts, and active cursor slices', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] CU hand yanks the brake -> [ACT] Tires lock -> [CAM 02] WS car fishtails across wet gravel -> [CAM 03] CU Mara braces both palms`);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 6,
      wpmBaseline: 175,
      spacingMode: 'even',
    });

    const col = model.macroStates[0];
    expect(col.cameraSubStates).toHaveLength(3);
    expect(col.cameraSubStates[0]).toMatchObject({
      displayLabel: 'CAM 01',
      cameraSlot: 'CAM 01',
      startSec: 0,
    });
    expect(col.cameraSubStates[1].startSec).toBeCloseTo(col.cameraSubStates[0].endSec, 5);
    expect(col.cameraSubStates[2].startSec).toBeCloseTo(col.cameraSubStates[1].endSec, 5);
    expect(col.cameraSubStates[2].endSec).toBeCloseTo(6, 5);

    // [ACT] Tires lock stays bounded inside CAM 01's slice
    const actItem = col.visualSubStates.find((s) => s.dimension === 'action')!;
    expect(actItem.startSec).toBeGreaterThanOrEqual(col.cameraSubStates[0].startSec - 1e-4);
    expect(actItem.endSec).toBeLessThanOrEqual(col.cameraSubStates[0].endSec + 1e-4);

    // Merged camera clips split mid-line with isMidLine and CUT transitions
    const merged = buildMergedCameraClips(model.macroStates);
    expect(merged).toHaveLength(3);
    expect(merged[0]).toMatchObject({
      slot: 'CAM 01',
      isMidLine: false,
      transition: 'ESTABLISH',
      isMovementChange: false,
    });
    expect(merged[1]).toMatchObject({
      slot: 'CAM 02',
      isMidLine: true,
      transition: 'CUT',
      isMovementChange: false,
    });
    expect(merged[2]).toMatchObject({
      slot: 'CAM 03',
      isMidLine: true,
      transition: 'CUT',
      isMovementChange: false,
    });

    // Global pace counts mid-line cuts
    expect(model.globalPace.cutCount).toBe(2);
    expect(model.globalPace.shotCount).toBe(3);

    // Scrubbing across the single Macro-State activates only the matching camera slice
    const cursor1 = findActiveTimelineCursor(model, 0.5);
    expect(cursor1.activeSubStateIds).toContain(col.cameraSubStates[0].id);
    expect(cursor1.activeSubStateIds).not.toContain(col.cameraSubStates[1].id);

    const cursor2 = findActiveTimelineCursor(model, col.cameraSubStates[1].startSec + 0.1);
    expect(cursor2.activeSubStateIds).toContain(col.cameraSubStates[1].id);
    expect(cursor2.activeSubStateIds).not.toContain(col.cameraSubStates[0].id);
  });

  it('splits mid-line reactive camera moves as MOVE without adding cutCount and merges outgoing slots into next-beat HOLDs', () => {
    const doc = parseAuteurScript(`[EXECUTION]
[CAM 01] Wide -> [ACT] Ray turns -> [CAM 01] WHIP PAN -> [ACT] Door bursts open -> [CAM 02] CU Mara
[CAM 02] -> [ACT] Mara inhales`);
    const model = buildTimelineModel(doc, extractMetadata(doc), {
      targetDurationSec: 8,
      wpmBaseline: 175,
      spacingMode: 'even',
    });

    const merged = buildMergedCameraClips(model.macroStates);
    // Clip 0: S1 CAM 01 Wide
    // Clip 1: S1 CAM 01 WHIP PAN (mid-line MOVE)
    // Clip 2: S1 CAM 02 CU Mara merged continuously into S2 CAM 02 -> HOLD
    expect(merged).toHaveLength(3);
    expect(merged[0]).toMatchObject({
      slot: 'CAM 01',
      isMidLine: false,
      isMovementChange: false,
      transition: 'ESTABLISH',
    });
    expect(merged[1]).toMatchObject({
      slot: 'CAM 01',
      isMidLine: true,
      isMovementChange: true,
      transition: 'HOLD',
    });
    expect(merged[2]).toMatchObject({
      slot: 'CAM 02',
      isMidLine: true,
      isMovementChange: false,
      transition: 'CUT',
      startBeatIndex: 1,
      endBeatIndex: 2,
    });
    expect(merged[2].memberBeats).toHaveLength(2);

    // Only the mid-line CAM 01 -> CAM 02 switch is a cut; WHIP PAN is a MOVE and S2 is a HOLD
    expect(model.globalPace.cutCount).toBe(1);
    expect(model.globalPace.shotCount).toBe(2);

    // Shot Chamber links S1's outgoing CAM 02 into S2's CAM 02 HOLD
    expect(model.shotChambers).toEqual([
      expect.objectContaining({
        slot: 'CAM 02',
        startBeatIndex: 1,
        endBeatIndex: 2,
      }),
    ]);
  });
});
