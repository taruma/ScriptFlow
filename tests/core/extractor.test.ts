import {describe, expect, it} from 'vitest';
import {
  extractMetadata,
  inferSceneTopologyFromDocument,
  parseAuteurScript,
} from '../../src/core/index.ts';
import {TEST_CRAFT_EXEMPLARS} from '../fixtures/craftExemplars.ts';
import {getBundledExampleByIdOrSlug} from '../../src/data/examples/index.ts';
import {SCRIPT_PRESETS} from '../../src/data/presets.ts';

describe('Auteur Script Metadata & Continuity Extractor', () => {
  it('extracts @ref character bindings including optional (voice: @audio) tags', () => {
    const raw = `[INTENT]
Create a scene featuring @image1 as Mark (voice: @audio1) and @image2 as Robert, plus @OSCAR as OSCAR (Voice: @voice_oscar).

[CHARACTERS]
@image3 as THE BEAST: Colossal skeletal stag.`;

    const meta = extractMetadata(parseAuteurScript(raw));
    expect(meta.characters).toHaveLength(4);
    expect(meta.characters[0]).toMatchObject({
      ref: '@image1',
      name: 'Mark',
      voiceRef: '@audio1',
    });
    expect(meta.characters[1]).toMatchObject({
      ref: '@image2',
      name: 'Robert',
    });
    expect(meta.characters[2]).toMatchObject({
      ref: '@OSCAR',
      name: 'OSCAR',
      voiceRef: '@voice_oscar',
    });
    expect(meta.characters[3]).toMatchObject({
      ref: '@image3',
      name: 'THE BEAST',
    });
  });

  it('extracts [AESTHETIC] Description -> TOKEN mappings preserving both description and token', () => {
    const raw = `[AESTHETIC]
Location Mapping: Vintage retro bowling alley with neon lanes -> LOC01; Symmetrical library with mahogany shelves -> LOC02
Wardrobe Mapping: Evan in mustard yellow track jacket → EV01`;

    const meta = extractMetadata(parseAuteurScript(raw));
    expect(meta.aestheticTokens).toHaveLength(3);
    expect(meta.aestheticTokens[0]).toMatchObject({
      token: 'LOC01',
      description: 'Vintage retro bowling alley with neon lanes',
      category: 'Location Mapping',
    });
    expect(meta.aestheticTokens[1]).toMatchObject({
      token: 'LOC02',
      description: 'Symmetrical library with mahogany shelves',
    });
    expect(meta.aestheticTokens[2]).toMatchObject({
      token: 'EV01',
      description: 'Evan in mustard yellow track jacket',
    });
  });

  it('tracks camera HOLD, CUT, RECALL, and MONTAGE transitions across beats', () => {
    // Interrogation Coverage: CAM 01 -> CAM 02 (CUT) -> CAM 01 (RECALL)
    const coverageMeta = extractMetadata(
      parseAuteurScript(TEST_CRAFT_EXEMPLARS['interrogation-coverage'].content)
    );
    expect(coverageMeta.beatLinks.map((l) => l.transition)).toEqual([
      'ESTABLISH',
      'CUT',
      'RECALL',
    ]);
    expect(coverageMeta.beatLinks[1].isCutFromPrevious).toBe(true);
    expect(coverageMeta.beatLinks[2].isCutFromPrevious).toBe(true);

    // Edges in the Wind (Continuous Oner): CAM 01 held across all 14 beats
    const edgesExample = getBundledExampleByIdOrSlug('edges-in-the-wind')!;
    const onerMeta = extractMetadata(parseAuteurScript(edgesExample.content));
    expect(onerMeta.beatLinks).toHaveLength(14);
    expect(onerMeta.beatLinks[0].transition).toBe('ESTABLISH');
    expect(onerMeta.beatLinks.slice(1).every((l) => l.transition === 'HOLD')).toBe(true);
    expect(onerMeta.beatLinks.slice(1).every((l) => l.connectsFromPrevious)).toBe(true);
    expect(onerMeta.beatLinks.every((l) => !l.isCutFromPrevious)).toBe(true);

    // The Grand Continental (Montage): plain [CAM] severs inheritance with CUT hairlines between lines
    const grandExample = getBundledExampleByIdOrSlug('the-grand-continental')!;
    const montageMeta = extractMetadata(parseAuteurScript(grandExample.content));
    expect(montageMeta.beatLinks).toHaveLength(9);
    expect(montageMeta.beatLinks.every((l) => l.transition === 'MONTAGE')).toBe(true);
    expect(montageMeta.beatLinks[0].isCutFromPrevious).toBe(false);
    expect(montageMeta.beatLinks.slice(1).every((l) => l.isCutFromPrevious)).toBe(true);
    expect(montageMeta.aestheticTokens.map((t) => t.token)).toEqual([
      'LOC01',
      'LOC02',
      'LOC03',
      'RS01',
      'RS02',
      'EV01',
      'EV02',
      'FN01',
      'FN02',
    ]);
  });

  it('detects continuation context from [CONTINUITY PROTOCOL] or @video1', () => {
    const withProtocol = parseAuteurScript(
      `[CONTINUITY PROTOCOL]\nPreserve framing from previous clip.\n\n[EXECUTION]\n[CAM 01] MS -> [ACT] Hold`
    );
    expect(extractMetadata(withProtocol).hasContinuationContext).toBe(true);

    const withVideoRef = parseAuteurScript(
      `[INTENT]\nCreate a seamless continuation of @video1 featuring Mark.\n\n[EXECUTION]\n[CAM 01] MS -> [ACT] Hold`
    );
    expect(extractMetadata(withVideoRef).hasContinuationContext).toBe(true);

    const standard = parseAuteurScript(SCRIPT_PRESETS[0].content);
    expect(extractMetadata(standard).hasContinuationContext).toBe(false);
  });

  it('retains optional @ref on [AESTHETIC] tokens and extracts standalone Staging visual references', () => {
    const raw = `[INTENT]
Create a scene featuring @img1 as Evan.

[AESTHETIC]
Location: Warm suburban house interior (reference: @house)
Location Mapping: Dim neon alley -> LOC01; Rainy dock -> LOC03 (reference: @location)
Props: Brass compass (ref: @compass)

[EXECUTION]
[CAM 01] WS in LOC03 -> [ACT] Evan checks the compass`;

    const meta = extractMetadata(parseAuteurScript(raw));
    expect(meta.aestheticTokens).toHaveLength(2);
    expect(meta.aestheticTokens[0].reference).toBeUndefined();
    expect(meta.aestheticTokens[1]).toMatchObject({
      token: 'LOC03',
      description: 'Rainy dock',
      reference: '@location',
    });

    expect(meta.stagingReferences).toHaveLength(2);
    expect(meta.stagingReferences[0]).toMatchObject({
      ref: '@house',
      category: 'Location',
      description: 'Warm suburban house interior',
      sourceBlock: 'AESTHETIC',
    });
    expect(meta.stagingReferences[1]).toMatchObject({
      ref: '@compass',
      category: 'Props',
      description: 'Brass compass',
      sourceBlock: 'AESTHETIC',
    });
  });

  it('infers canonical Scene Topologies cleanly across bundled presets and empty scripts', () => {
    expect(
      inferSceneTopologyFromDocument(
        parseAuteurScript(getBundledExampleByIdOrSlug('the-grand-continental')!.content)
      )
    ).toBe('discontinuous_montage');
    expect(
      inferSceneTopologyFromDocument(
        parseAuteurScript(getBundledExampleByIdOrSlug('edges-in-the-wind')!.content)
      )
    ).toBe('continuous_oner');
    expect(
      inferSceneTopologyFromDocument(
        parseAuteurScript(getBundledExampleByIdOrSlug('halfway-up')!.content)
      )
    ).toBe('multi_camera_coverage');
    expect(
      inferSceneTopologyFromDocument(
        parseAuteurScript(getBundledExampleByIdOrSlug('past-the-laundry-line')!.content)
      )
    ).toBe('continuous_oner');
    expect(inferSceneTopologyFromDocument(parseAuteurScript(''))).toBe('empty');
  });

  it('seeds cameraSlots[slot].firstDescriptor from leading [CAM ##] in [OPENING] when S1 uses a bare hold', () => {
    const withOpeningCam = parseAuteurScript(`[OPENING]
[CAM 01] MS at eye level across the kitchen table. Frame-left, Mark sits facing screen-right.

[EXECUTION]
[CAM 01] -> [ACT] Mark glances up toward Robert
[CAM 02] MCU on Robert -> [ACT] Robert exhales slowly
[CAM 01] -> [ACT] Mark nods quietly`);

    const meta = extractMetadata(withOpeningCam);
    expect(meta.cameraSlots['CAM 01']?.firstDescriptor).toBe(
      'MS at eye level across the kitchen table'
    );
    expect(meta.cameraSlots['CAM 02']?.firstDescriptor).toBe('MCU on Robert');

    const withoutOpeningCam = parseAuteurScript(`[OPENING]
MS at eye level across the kitchen table. Frame-left, Mark sits facing screen-right.

[EXECUTION]
[CAM 01] -> [ACT] Mark glances up toward Robert`);
    expect(extractMetadata(withoutOpeningCam).cameraSlots['CAM 01']?.firstDescriptor).toBe('');
  });

  it('tracks [CAM POV] opening anchor, continuous_oner topology, and Dual-POV coverage transitions', () => {
    const povOner = parseAuteurScript(`[OPENING]
[CAM POV] Eye-level 45mm looking down at the notebook on the desk.

[EXECUTION]
[CAM POV] -> [ACT] Right hand reaches from lower frame to turn the page -> <paper rustle>
[CAM POV] PAN RIGHT toward the doorway -> [ACT] Door swings open -> <latch click>`);
    const povMeta = extractMetadata(povOner);
    expect(inferSceneTopologyFromDocument(povOner, povMeta)).toBe('continuous_oner');
    expect(povMeta.cameraSlots['CAM POV']?.firstDescriptor).toBe(
      'Eye-level 45mm looking down at the notebook on the desk'
    );
    expect(povMeta.beatLinks.map((b) => b.transition)).toEqual(['ESTABLISH', 'HOLD']);

    const dualPov = parseAuteurScript(`[EXECUTION]
[CAM POV A] Eye-level facing Elena -> [ACT] Nod once
[CAM POV B] Eye-level facing Marcus -> [ACT] Step back
[CAM POV A] -> [ACT] Raise lantern
[CAM POV A] -> [ACT] Lower lantern`);
    const dualMeta = extractMetadata(dualPov);
    expect(inferSceneTopologyFromDocument(dualPov, dualMeta)).toBe('multi_camera_coverage');
    expect(Object.keys(dualMeta.cameraSlots)).toEqual(['CAM POV A', 'CAM POV B']);
    expect(dualMeta.beatLinks.map((b) => b.transition)).toEqual([
      'ESTABLISH',
      'CUT',
      'RECALL',
      'HOLD',
    ]);
  });

  it('preserves camera slots, HOLD/CUT/RECALL links, and Scene Topology when lines carry leading timestamps', () => {
    const timedOner = parseAuteurScript(`[OPENING]
[CAM 01] MS on Mark and Robert.

[EXECUTION]
[00:00.0 - 00:02.0] [CAM 01] -> [ACT] Mark steps forward
[00:02.0 - 00:05.0] [CAM 01] PUSHING IN -> [ACT] Robert holds steady
[START AT 00:06] [CAM 01] -> [ACT] Both freeze`);
    const onerMeta = extractMetadata(timedOner);
    expect(inferSceneTopologyFromDocument(timedOner, onerMeta)).toBe('continuous_oner');
    expect(Object.keys(onerMeta.cameraSlots)).toEqual(['CAM 01']);
    expect(onerMeta.beatLinks.map((b) => b.transition)).toEqual(['ESTABLISH', 'HOLD', 'HOLD']);

    const timedCoverage = parseAuteurScript(`[EXECUTION]
[00:00 - 00:03] [CAM 01] MS -> [ACT] Mark leans in
[00:03 - 00:07] [CAM 02] MCU -> [ACT] Robert grins
[00:07 - 00:10] [CAM 01] -> [ACT] Mark shrugs`);
    const covMeta = extractMetadata(timedCoverage);
    expect(inferSceneTopologyFromDocument(timedCoverage, covMeta)).toBe('multi_camera_coverage');
    expect(covMeta.beatLinks.map((b) => b.transition)).toEqual(['ESTABLISH', 'CUT', 'RECALL']);
  });

  it('tracks mid-line [CAM] slots and advances prevSlot to the exiting camera for subsequent beats', () => {
    const rapidCutDoc = parseAuteurScript(`[EXECUTION]
[CAM 01] CU hand yanks brake -> [ACT] Tires lock -> [CAM 02] WS car fishtails -> [CAM 03] CU Mara braces
[CAM 03] -> [ACT] Mara exhales
[CAM 02] -> [ACT] Car comes to a stop`);
    const meta = extractMetadata(rapidCutDoc);

    expect(Object.keys(meta.cameraSlots)).toEqual(['CAM 01', 'CAM 02', 'CAM 03']);
    expect(meta.cameraSlots['CAM 02']).toMatchObject({
      slot: 'CAM 02',
      firstBeatIndex: 1,
      firstDescriptor: 'WS car fishtails',
    });
    expect(meta.cameraSlots['CAM 03']).toMatchObject({
      slot: 'CAM 03',
      firstBeatIndex: 1,
      firstDescriptor: 'CU Mara braces',
    });
    // Beat 2 opens on CAM 03 (matching Beat 1's exit slot) -> HOLD; Beat 3 recalls CAM 02 from Beat 1
    expect(meta.beatLinks.map((b) => b.transition)).toEqual(['ESTABLISH', 'HOLD', 'RECALL']);
    expect(meta.beatLinks[1].connectsFromPrevious).toBe(true);
    expect(meta.beatLinks[1].isCutFromPrevious).toBe(false);

    // Single-line multi-[CAM] script still infers multi_camera_coverage topology
    const singleLineMultiCam = parseAuteurScript(`[EXECUTION]
[CAM 01] CU hand -> [ACT] Pulls lever -> [CAM 02] WS blast doors close`);
    expect(inferSceneTopologyFromDocument(singleLineMultiCam)).toBe('multi_camera_coverage');
  });
});

