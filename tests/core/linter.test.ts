import {describe, expect, it} from 'vitest';
import {
  getLintRuleDefinition,
  LINT_RULE_REGISTRY,
  lintCameraRedefinition,
  lintDocument,
  lintMacroStateResolution,
  lintMultimodalReferenceIsolation,
  lintViewportCoordinates,
  parseAuteurScript,
} from '../../src/core/index.ts';
import {TEST_CRAFT_EXEMPLARS} from '../fixtures/craftExemplars.ts';
import {SCRIPT_PRESETS} from '../../src/data/presets.ts';

describe('Script Supervisor Deterministic Linter (4 V1 Rules)', () => {
  it('passes all canonical craft exemplars and clean showcase bundled presets with zero diagnostics', () => {
    for (const exemplar of Object.values(TEST_CRAFT_EXEMPLARS)) {
      const doc = parseAuteurScript(exemplar.content);
      expect(lintDocument(doc), `Unexpected lint errors on exemplar "${exemplar.title}"`).toEqual([]);
    }

    const cleanPresetFiles = new Set([
      'scriptflow_the-grand-continental.json',
      'scriptflow_mark-and-lucas.json',
      'scriptflow_balloon-panic.json',
      'scriptflow_robert-machu-pichu.json',
    ]);
    for (const preset of SCRIPT_PRESETS) {
      const doc = parseAuteurScript(preset.content);
      const diagnostics = lintDocument(doc);
      if (cleanPresetFiles.has(preset.file)) {
        expect(diagnostics, `Unexpected lint errors on preset "${preset.title}"`).toEqual([]);
      } else {
        expect(Array.isArray(diagnostics)).toBe(true);
      }
    }
  });

  describe('Declarative LINT_RULE_REGISTRY & Per-Rule Overrides', () => {
    const multiViolationScript = `[INTENT]
Create a tense hallway confrontation featuring @image1 as Mark.

[LOGIC]
Keep @image1 stage-left facing screen-right.

[AESTHETIC]
Wardrobe: @image1 in dark wool

[OPENING]
[CAM 01] MS on @image1 standing frame-left.

[EXECUTION]
[CAM 01] MS on Mark -> [ACT] @image1 checks the door -> Mark says {Wait.}
[CAM 01] CU on Mark -> [ACT] Mark turns frame-right -> <boot scuff>`;

    it('exposes a complete declarative metadata and runner catalog with unique rule IDs', () => {
      expect(LINT_RULE_REGISTRY).toHaveLength(4);
      const ids = LINT_RULE_REGISTRY.map((r) => r.id);
      expect(new Set(ids).size).toBe(4);

      for (const rule of LINT_RULE_REGISTRY) {
        expect(rule.name.length).toBeGreaterThan(0);
        expect(rule.description.length).toBeGreaterThan(0);
        expect(['warning', 'error']).toContain(rule.defaultSeverity);
        expect(typeof rule.run).toBe('function');
        expect(getLintRuleDefinition(rule.id)).toBe(rule);
      }
    });

    it('preserves built-in defaults when ruleOverrides is omitted or empty', () => {
      const doc = parseAuteurScript(multiViolationScript);
      const withoutOverrides = lintDocument(doc);
      const withEmptyOverrides = lintDocument(doc, undefined, {});

      expect(withEmptyOverrides).toEqual(withoutOverrides);

      // Verify Staging @ref defaults to warning while Execution @ref defaults to error
      const refDiags = withoutOverrides.filter(
        (d) => d.ruleId === 'multimodal-reference-isolation'
      );
      const stagingRefDiags = refDiags.filter((d) => d.target.phase === 'staging');
      const execRefDiags = refDiags.filter((d) => d.target.phase === 'execution');

      expect(stagingRefDiags).toHaveLength(3);
      expect(stagingRefDiags.every((d) => d.severity === 'warning')).toBe(true);
      expect(execRefDiags).toHaveLength(1);
      expect(execRefDiags[0].severity).toBe('error');
    });

    it('suppresses rules completely when overridden to "off" without affecting other rules', () => {
      const doc = parseAuteurScript(multiViolationScript);
      const baseline = lintDocument(doc);
      const suppressed = lintDocument(doc, undefined, {
        'viewport-coordinate-purity': 'off',
        'multimodal-reference-isolation': 'off',
      });

      expect(suppressed.some((d) => d.ruleId === 'viewport-coordinate-purity')).toBe(false);
      expect(suppressed.some((d) => d.ruleId === 'multimodal-reference-isolation')).toBe(false);
      // Other rules still report normally
      expect(suppressed.some((d) => d.ruleId === 'macro-state-resolution')).toBe(true);
      expect(suppressed.some((d) => d.ruleId === 'camera-redefinition-guard')).toBe(true);
      expect(suppressed.length).toBeLessThan(baseline.length);
    });

    it('demotes error-level rules (including Execution @ref) to "warning" when overridden', () => {
      const doc = parseAuteurScript(multiViolationScript);
      const demoted = lintDocument(doc, undefined, {
        'viewport-coordinate-purity': 'warning',
        'multimodal-reference-isolation': 'warning',
      });

      const viewportDiags = demoted.filter((d) => d.ruleId === 'viewport-coordinate-purity');
      const refDiags = demoted.filter((d) => d.ruleId === 'multimodal-reference-isolation');

      expect(viewportDiags.length).toBeGreaterThan(0);
      expect(viewportDiags.every((d) => d.severity === 'warning')).toBe(true);
      expect(refDiags).toHaveLength(4);
      expect(refDiags.every((d) => d.severity === 'warning')).toBe(true);
    });

    it('promotes warning-level rules (including Staging @ref) to "error" when explicitly overridden', () => {
      const doc = parseAuteurScript(multiViolationScript);
      const promoted = lintDocument(doc, undefined, {
        'macro-state-resolution': 'error',
        'camera-redefinition-guard': 'error',
        'multimodal-reference-isolation': 'error',
      });

      const dialogueDiags = promoted.filter((d) => d.ruleId === 'macro-state-resolution');
      const cameraDiags = promoted.filter((d) => d.ruleId === 'camera-redefinition-guard');
      const refDiags = promoted.filter((d) => d.ruleId === 'multimodal-reference-isolation');

      expect(dialogueDiags).toHaveLength(1);
      expect(dialogueDiags[0].severity).toBe('error');
      expect(cameraDiags).toHaveLength(1);
      expect(cameraDiags[0].severity).toBe('error');
      expect(refDiags).toHaveLength(4);
      expect(refDiags.every((d) => d.severity === 'error')).toBe(true);
    });
  });

  describe('Rule 1 — Viewport Coordinate Purity (Lens 1)', () => {
    it('flags stage-left and stage-right in [LOGIC], [OPENING], and [EXECUTION]', () => {
      const raw = `[LOGIC]
Keep Miller stage-left facing Ray.

[OPENING]
MS with Ray seated stage-right beside the lamp.

[EXECUTION]
[CAM 01] MS -> [ACT] Miller steps toward Stage-Right -> <boot scuff>`;

      const diags = lintViewportCoordinates(parseAuteurScript(raw));
      expect(diags).toHaveLength(3);
      expect(diags.every((d) => d.lens === 'Lens 1: Spatial & Optics')).toBe(true);
      expect(diags.every((d) => d.severity === 'error')).toBe(true);
    });

    it('allows camera-viewport frame-left / frame-right / screen-left / screen-right', () => {
      const raw = `[LOGIC]
Keep Miller frame-left facing screen-right and Ray frame-right facing screen-left.

[OPENING]
MS, Miller sits frame-left facing screen-right.

[EXECUTION]
[CAM 01] MS -> [ACT] Miller leans frame-right -> <chair scrape>`;

      expect(lintViewportCoordinates(parseAuteurScript(raw))).toEqual([]);
    });
  });

  describe('Rule 2 — Macro-State Resolution Discipline (Lens 4)', () => {
    it('flags any [EXECUTION] Macro-State whose final Sub-State is spoken dialogue', () => {
      const raw = `[EXECUTION]
[CAM 01] MS -> [ACT] Miller taps the folder -> Miller says {Look at the dates.}
[CAM 02] CU -> [ACT] Ray narrows his eyes -> Ray says (flat) {Nothing there.} -> [ACT] Ray taps ash`;

      const diags = lintMacroStateResolution(parseAuteurScript(raw));
      expect(diags).toHaveLength(1);
      expect(diags[0].lens).toBe('Lens 4: Acoustics & Voice');
      expect(diags[0].target).toMatchObject({phase: 'execution', beatIndex: 1});
      expect(diags[0].repairHint).toContain('Macro-State');
      expect(diags[0].repairHint).not.toMatch(/\bbeat\b/i);
    });

    it('passes when dialogue is followed by [ACT] or <foley>', () => {
      const raw = `[EXECUTION]
[CAM 01] MS -> Miller says {Look at the dates.} -> <folder slap>
[CAM 02] CU -> Ray says (quietly) {Fine.} -> [ACT] Ray exhales slowly`;

      expect(lintMacroStateResolution(parseAuteurScript(raw))).toEqual([]);
    });
  });

  describe('Rule 3 — Multimodal Reference Isolation (Lens 5)', () => {
    it('flags repeated @ref across Phase 1 Staging blocks as warning while permitting first-time Staging declarations, and flags [EXECUTION] @ref as error', () => {
      const raw = `[INTENT]
Create a scene featuring @image1 as Mark and @actor2 as Robert.

[LOGIC]
Keep @image1 frame-left.

[AESTHETIC]
Location: rain-streaked corridor (reference: @image3)

[OPENING]
MS on @image1 standing by the door.

[NOTES]
Check @actor2 coat collar.

[EXECUTION]
[CAM 01] MS -> [ACT] @image1 turns toward the hallway -> <hinge creak>`;

      const diags = lintMultimodalReferenceIsolation(parseAuteurScript(raw));
      expect(diags).toHaveLength(4);
      expect(diags.every((d) => d.lens === 'Lens 5: Blocks & Grammar')).toBe(true);

      const stagingDiags = diags.filter((d) => d.target.phase === 'staging');
      const execDiags = diags.filter((d) => d.target.phase === 'execution');

      expect(stagingDiags).toHaveLength(3);
      expect(stagingDiags.every((d) => d.severity === 'warning')).toBe(true);
      expect(stagingDiags.some((d) => d.excerpt === '@image3')).toBe(false);

      expect(execDiags).toHaveLength(1);
      expect(execDiags[0].severity).toBe('error');
      expect(execDiags[0].message).toContain('Sub-State of Macro-State S1');
      expect(execDiags[0].message).not.toMatch(/\bbeat\b/i);
    });

    it('permits one-time @ref declarations across any Staging block (including [LOGIC] maps and [AESTHETIC]) and exempts [CONTINUITY PROTOCOL]', () => {
      const raw = `[INTENT]
Create a continuation of @video1 featuring @image1 as Mark (voice: @audio1).

[LOGIC]
Follow the room layout from @image4 as an off-screen staging map.

[CHARACTERS]
@actor2 as Robert: tall courier.

[REFERENCES]
@prop1 as brass compass.

[AESTHETIC]
Location: crimson-walled room (reference: @image3)

[CONTINUITY PROTOCOL]
Inherit lighting and hand grips directly from @video1.

[OPENING]
MS on Mark holding the brass compass in his right hand.

[EXECUTION]
[CAM 01] MS -> [ACT] Mark opens the compass -> <brass latch click>`;

      expect(lintMultimodalReferenceIsolation(parseAuteurScript(raw))).toEqual([]);
    });
  });

  describe('Rule 4 — Camera Re-Definition & Oner Jump-Cut Guard (Lens 1)', () => {
    it('flags static shot-scale re-declaration on an already-established numbered camera slot', () => {
      const raw = `[EXECUTION]
[CAM 01] MS, OTS Miller -> [ACT] Miller slides the folder -> <paper scrape>
[CAM 01] Low-angle FS on Miller -> [ACT] Miller stands up -> <chair scrape>`;

      const diags = lintCameraRedefinition(parseAuteurScript(raw));
      expect(diags).toHaveLength(1);
      expect(diags[0].lens).toBe('Lens 1: Spatial & Optics');
      expect(diags[0].target).toMatchObject({phase: 'execution', beatIndex: 2});
    });

    it('allows bare holds/recalls ([CAM 01] ->) and operator motion transitions', () => {
      const raw = `[EXECUTION]
[CAM 01] POV handheld MS, eye-level -> [ACT] Arthur sweeps the flashlight beam -> <mud squelch>
[CAM 01] POV PAN LEFT to Rosa -> [ACT] Rosa steps back -> <twig snap>
[CAM 01] CRANING DOWN to a low-angle two-shot -> [ACT] Both freeze -> <wind gust>
[CAM 01] -> [ACT] Arthur raises his left palm -> <shallow breath>`;

      expect(lintCameraRedefinition(parseAuteurScript(raw))).toEqual([]);
    });

    it('honors the [CONTINUITY PROTOCOL] / @video1 first-appearance exception while still flagging duplicate re-definitions later in the same clip', () => {
      const raw = `[INTENT]
Create a seamless continuation of @video1 featuring Mark and Robert.

[CONTINUITY PROTOCOL]
Inherit lighting and established camera setups from @video1.

[EXECUTION]
[CAM 01] MS, OTS Mark -> [ACT] Mark shifts his grip -> <fabric rustle>
[CAM 02] CU on Robert -> [ACT] Robert narrows his eyes -> <steady exhale>
[CAM 01] -> [ACT] Mark steps left -> <boot scuff>
[CAM 02] ECU on Robert -> [ACT] Robert clenches his jaw -> <teeth click>`;

      const diags = lintCameraRedefinition(parseAuteurScript(raw));
      // First appearances of CAM 01 (S1) and CAM 02 (S2) are allowed; bare recall CAM 01 (S3) is allowed;
      // Only S4 (second static re-definition of CAM 02) should be flagged!
      expect(diags).toHaveLength(1);
      expect(diags[0].target).toMatchObject({phase: 'execution', beatIndex: 4});
    });

    it('enforces Rule 4 on generalized named camera slots like [CAM POV]', () => {
      const validPov = `[EXECUTION]
[CAM POV] Eye-level MS looking down at the bench -> [ACT] Right hand sets down the mug -> <ceramic clink>
[CAM POV] -> [ACT] Left hand opens the envelope -> <paper tear>
[CAM POV] PAN RIGHT toward the window -> [ACT] Rain streaks the glass -> <rain patter>`;
      expect(lintCameraRedefinition(parseAuteurScript(validPov))).toEqual([]);

      const redeclaredPov = `[EXECUTION]
[CAM POV] Eye-level MS on the bench -> [ACT] Right hand reaches out
[CAM POV] Low-angle CU on the lock -> [ACT] Key turns`;
      const diags = lintCameraRedefinition(parseAuteurScript(redeclaredPov));
      expect(diags).toHaveLength(1);
      expect(diags[0].target).toMatchObject({phase: 'execution', beatIndex: 2});
      expect(diags[0].message).toContain('[CAM POV]');
    });

    it('still enforces Rule 4 on camera slots prefixed by leading timestamps', () => {
      const timedConflict = `[EXECUTION]
[00:00.0 - 00:02.0] [CAM 01] MS on Mark -> [ACT] Mark lifts the cup
[00:02.0 - 00:04.0] [CAM 01] Low-angle FS on Mark -> [ACT] Mark sets it down`;
      const diags = lintCameraRedefinition(parseAuteurScript(timedConflict));
      expect(diags).toHaveLength(1);
      expect(diags[0].target).toMatchObject({phase: 'execution', beatIndex: 2});
      expect(diags[0].message).toContain('[CAM 01]');
    });
  });
});
