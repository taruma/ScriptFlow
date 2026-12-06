import {describe, expect, it} from 'vitest';
import {extractMetadata, parseAuteurScript} from '../../src/core/index.ts';
import {
  buildTimelineModel,
  countSpokenWords,
  DEFAULT_TIMELINE_PREFS,
  findActiveTimelineCursor,
  formatTimelineClock,
  loadTimelinePrefs,
  parseTimestampToSeconds,
  resolveMacroStateIntervals,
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
  it('defaults untimed scripts to 10s evenly spaced across Macro-States', () => {
    const raw = [
      '[INTENT]',
      'Create a tense hallway scene.',
      '',
      '[EXECUTION]',
      '[CAM 01] MS -> [ACT] Miller enters',
      '[CAM 01] -> [ACT] Miller stops',
      '[CAM 02] CU -> Miller says {Wait.} -> [ACT] Miller turns',
      '[CAM 02] -> <door clicks>',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const resolved = resolveMacroStateIntervals(doc.execution!.beats, null);

    expect(resolved.clockMode).toBe('unscripted');
    expect(resolved.totalDurationSec).toBe(10);
    expect(resolved.intervals).toHaveLength(4);
    expect(resolved.intervals[0]).toMatchObject({
      beatIndex: 1,
      startSec: 0,
      endSec: 2.5,
      durationSec: 2.5,
      timeSource: 'assumed',
    });
    expect(resolved.intervals[3]).toMatchObject({
      beatIndex: 4,
      startSec: 7.5,
      endSec: 10,
      durationSec: 2.5,
    });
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
    // S1..S3 span 0..6s => 2s each; S4..S5 inherit 2s upstream avg => 6..8s, 8..10s
    expect(resolved.intervals.map((i) => [i.startSec, i.endSec])).toEqual([
      [0, 2],
      [2, 4],
      [4, 6],
      [6, 8],
      [8, 10],
    ]);
    expect(resolved.scriptedDurationSec).toBe(10);

    // Increasing duration to 12s on anchored script keeps [START AT 00:06] pinned and expands tail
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
  it('separates full-width camera holds & Shot Chambers from -> cascade and computes Dialogue WPM + Anti-Slip overhang', () => {
    const raw = [
      '[INTENT]',
      'Create a tight interrogation.',
      '',
      '[EXECUTION]',
      '[00:00.0 - 00:02.0] [CAM 01] MS, OTS Miller -> [ACT] Miller slides the heavy folder slowly across the desk -> Miller says {Look closely at the dates stamped on every single page before you lie again.} -> <paper scrape>',
      '[00:02.0 - 00:05.0] [CAM 01] -> [ACT] Ray leans forward -> Ray says {Fine.} -> <chair creak>',
      '[00:05.0 - 00:08.0] [CAM 02] CU -> [AT 00:06.5] [ACT] Clock ticks -> (low cello pulse)',
    ].join('\n');

    const doc = parseAuteurScript(raw);
    const meta = extractMetadata(doc);
    const model = buildTimelineModel(doc, meta, {
      targetDurationSec: null,
      wpmBaseline: 150,
    });

    expect(model.totalDurationSec).toBe(8);
    expect(model.shotChambers).toEqual([
      {
        id: 'chamber-1-2',
        slot: 'CAM 01',
        startBeatIndex: 1,
        endBeatIndex: 2,
        startSec: 0,
        endSec: 5,
      },
    ]);

    // Camera stays separate from cascadeSubStates
    const s1 = model.macroStates[0];
    expect(s1.cameraSubStates).toHaveLength(1);
    expect(s1.cameraSubStates[0].startSec).toBe(0);
    expect(s1.cameraSubStates[0].endSec).toBe(2);

    // S1 cascade: [ACT] -> {dialogue (14 words)} -> <foley>; dialogue squeezed into 2s total with ACT before it => tight + overhang!
    const s1Dialogue = s1.cascadeSubStates.find((s) => s.dimension === 'dialogue');
    expect(s1Dialogue?.dialogueMetrics).toBeDefined();
    expect(s1Dialogue!.dialogueMetrics!.wordCount).toBe(14);
    expect(s1Dialogue!.dialogueMetrics!.paceLevel).toBe('tight');
    expect(s1Dialogue!.dialogueMetrics!.overhangSec).toBeGreaterThan(3);

    // S2 dialogue: 1 word ("Fine.") in 3s window => comfortable
    const s2Dialogue = model.macroStates[1].cascadeSubStates.find(
      (s) => s.dimension === 'dialogue'
    );
    expect(s2Dialogue?.dialogueMetrics?.paceLevel).toBe('comfortable');
    expect(s2Dialogue?.dialogueMetrics?.overhangSec).toBe(0);

    // S3 mid-line [AT 00:06.5] snaps [ACT] startSec to 6.5s (frac = 0.5 inside 5..8s)
    const s3Act = model.macroStates[2].cascadeSubStates.find((s) => s.dimension === 'action');
    expect(s3Act?.anchoredSec).toBe(6.5);
    expect(s3Act?.startSec).toBeCloseTo(6.5, 2);

    // Playhead cursor tracking
    expect(findActiveTimelineCursor(model, 0.1)).toEqual({
      beatIndex: 1,
      activeSubStateId: s1.cascadeSubStates[0].id,
    });
    expect(findActiveTimelineCursor(model, s1Dialogue!.startSec + 0.05)).toEqual({
      beatIndex: 1,
      activeSubStateId: s1Dialogue!.id,
    });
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
      activeSubStateId: null,
    });
  });
});

describe('timelinePrefs localStorage persistence', () => {
  it('saves, loads, and sanitizes per-script timeline prefs', () => {
    const storage = createMemoryStorage();
    expect(loadTimelinePrefs('script-a', storage)).toEqual(DEFAULT_TIMELINE_PREFS);

    saveTimelinePrefs(
      'script-a',
      {targetDurationSec: 18.5, wpmBaseline: 180, zoomMode: '1.5x'},
      storage
    );
    expect(loadTimelinePrefs('script-a', storage)).toEqual({
      targetDurationSec: 18.5,
      wpmBaseline: 180,
      zoomMode: '1.5x',
    });

    storage.setItem('auteur-timeline-prefs-v1:script-bad', '{bad-json');
    expect(loadTimelinePrefs('script-bad', storage)).toEqual(DEFAULT_TIMELINE_PREFS);
  });
});
