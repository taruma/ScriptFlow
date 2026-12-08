# Script Supervisor Audit Rules — Human-Readable Reference (`v0.4.0`)

This document is the single, human-readable checklist of all **Script Supervisor Audit Rules** for **Auteur Script (`v0.4.0`)**.

It brings together three complementary audit layers:
1. **Deterministic Rules (Live Automated Linter)** — 4 pure rules enforced synchronously on every keystroke and patch inside `src/core/linter.ts`.
2. **Semantic Quick Scan Rules (Optional Declarative Pre-Screen)** — 15 atomic binary (`true`/`false`) semantic checks defined in `src/data/knowledge/quick-scan-rules.json` (`src/data/knowledge/index.ts`), gated by topology and script-presence predicates.
3. **Contextual Craft Rules (Deep 5-Lens Script Supervisor Review)** — evaluated per lens by human reviewers or automated pipelines using the focused JSON projections in `AUDIT_LENS_PRESETS` (`src/core/slicer.ts`).

---

## 1. Context-Aware Auditing: The 4 Scene Topologies

Rules never apply blindly across genres—every audit begins by identifying the script's **Scene Topology** (`derived.sceneTopology` in `AuteurEnvelope`):

| Topology | Camera Pattern | `derived.sceneTopology` | Continuity Contract |
|---|---|---|---|
| **1. Continuous Oner** | Single numbered slot (`[CAM 01]`) throughout | `'continuous_oner'` | Strict unbroken inheritance ($S_0 \to S_1 \to \dots \to S_n$). Lines 2+ use operator moves (`PAN`, `CRANING`, `TRACKING`), never static shot-scale re-declarations. |
| **2. Multi-Camera Coverage** | Multiple numbered slots (`[CAM 01]`, `[CAM 02]`, …) | `'multi_camera_coverage'` | Real-time continuous scene with editorial cuts, bare holds (`[CAM 01] ->`), and recalls (`[CAM 01] ->`). Strict 180° axis, eyelines, and hand-prop tracking. |
| **3. Parallel Cross-Cutting** | Alternating numbered slots across two locations ($A_k \parallel B_k$) | `'multi_camera_coverage'` *(dual state ledgers)* | Dual independent State Ledgers: Location A inherits strictly from $A_{k-1}$ with zero lighting, wardrobe, or prop bleed into Location B. |
| **4. Discontinuous Montage** | Plain unnumbered `[CAM]` (`identifier: null`) | `'discontinuous_montage'` | Inheritance severed between lines. Each Macro-State anchors its own subject, light cue, and setting (or declared shorthand token `LOC01`). |

> **Deterministic IR Edge States**: `derived.sceneTopology` also emits `'mixed'` when numbered `[CAM ##]` and unnumbered `[CAM]` shots coexist (or when `[EXECUTION]` contains no camera Sub-States), and `'empty'` when `[EXECUTION]` has zero Macro-States.

---

## 2. Deterministic Rules (Live Automated Linter — `LINT_RULE_REGISTRY`)

These **4 declarative rules** live in `LINT_RULE_REGISTRY` inside `src/core/linter.ts`. They run synchronously on every edit (surfaced in the editor's right-margin `DiagnosticDot`, top-bar diagnostic counter, and `AuteurEnvelope.derived.diagnostics`) and are enforced by `applyAuteurPatch(..., { rejectOnNewErrors: true })`.

### Overridable Severity Behavior
- **In-App Controls**: Open **Settings → Supervisor rules** to set any rule to **`Off`**, **`Warn`**, or **`Error`** (plus **Reset defaults**). Changes update diagnostics immediately and persist in `localStorage`.
- **Programmatic API**: Call `lintDocument(doc, metadata?, ruleOverrides?)` with `Partial<Record<LintRuleId, 'off' | 'warning' | 'error'>>`:
  - **Omitted / Default**: Runs every rule with its built-in default severity (preserving phase-contextual defaults such as Staging `warning` vs. Execution `error` for `multimodal-reference-isolation`).
  - **`'off'`**: Suppresses the rule completely without affecting any other rule.
  - **`'warning'` / `'error'`**: Demotes or promotes every diagnostic emitted by that rule to the chosen severity.

| # | Rule ID | Status | Lens | Default Severity | Overridable Behavior | What It Checks & How to Fix |
|---|---|---|---|---|---|---|
| **1** | `viewport-coordinate-purity` | Active · Configurable | **Lens 1: Spatial & Optics** | `error` | `off` \| `warning` \| `error` | Flags banned theatrical directions (`stage-left` / `stage-right`) in `[LOGIC]`, `[OPENING]`, or `[EXECUTION]`. **Fix:** Use camera-viewport coordinates (`frame-left` / `frame-right` or `screen-left` / `screen-right`) and separate position from `facing screen-*` orientation. |
| **2** | `camera-redefinition-guard` | Active · Configurable | **Lens 1: Spatial & Optics** | `warning` | `off` \| `warning` \| `error` | Flags when an already-established slotted camera (`[CAM 01]`, `[CAM 02]`, `[CAM POV]`) re-declares a static shot-scale token (`EWS`, `WS`, `FS`, `MWS`, `MLS`, `MS`, `MCU`, `CU`, `ECU`, `OTS`, `POV`, `INS`, `two-shot`, `low-angle`, `high-angle`) on a later Macro-State without an operator motion verb (`PAN`, `TILT`, `CRANE`, `TRACK`, `DOLLY`, `PUSH`, `PULL`, `ARC`, `BOOM`, `WHIP`, `SWING`, `DRIFT`, `GLIDE`, `ORBIT`, `PEDESTAL`, `ZOOM`, `FOLLOW`, `SLIDE`, `MOVE` and `-ING` forms). **Fix:** Use a bare hold/recall (`[CAM 01] ->`, `[CAM POV] ->`), an operator motion transition (`[CAM 01] PAN LEFT ->`), or cut to a new camera slot (`[CAM 02]`). *(First appearances in continuation scripts with `[CONTINUITY PROTOCOL]` / `@video1` are allowed.)* |
| **3** | `macro-state-resolution` | Active · Configurable | **Lens 4: Acoustics & Voice** | `warning` | `off` \| `warning` \| `error` | Flags any `[EXECUTION]` Macro-State line whose final Sub-State is spoken `{dialogue}`. **Fix:** Always chain an immediate `[ACT]` or `<foley>` Sub-State after the dialogue Sub-State. |
| **4** | `multimodal-reference-isolation` | Active · Configurable | **Lens 5: Blocks & Grammar** | Staging: `warning`<br>Execution: `error`<br>*(registry headline: `error`)* | `off` \| `warning` \| `error` | Enforces Declare-Once-in-Staging: permits declaring any `@ref` (`@image1`, `@audio1`, etc., excluding email addresses) once in whichever Phase 1 Staging block it contextually fits (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[CHARACTERS]`, `[REFERENCES]`, `[UNUSED MATERIALS]`, etc.), emits a soft **`warning`** when the same `@ref` is repeated in another Staging block (exempting `[CONTINUITY PROTOCOL]`), and emits a strict **`error`** inside `[EXECUTION]`. **Fix:** Declare each `@ref` once in Staging, then use canonical character or asset names in other blocks. |

---

## 3. Complete 5-Lens Script Supervisor Checklist

Use this checklist when reviewing a script manually or configuring an automated Script Supervisor pass with `sliceAuteurScript(rawText, '<preset>')`.

### Lens 1 — Spatial & Optics (`lens1_spatial_optics`)
*Focus: 180° axis, viewport geometry, camera visibility, $S_0 \to S_1$ handoff, and camera numbering.*

- [ ] **No Theatrical Directions** *(Automated · Default `error`)*: Zero `stage-left` or `stage-right` anywhere in `[LOGIC]`, `[OPENING]`, or `[EXECUTION]`.
- [ ] **Position vs. Orientation Separated**: Screen position uses `frame-left` / `frame-center` / `frame-right` + depth (`FG`, `MG`, `BG`); anatomical yaw uses `facing screen-left/right`, `in profile-left/right`, or `back to camera`.
- [ ] **180° Axis & Eyeline Parity**: If Subject A is `frame-left` looking `screen-right`, a reverse shot places Subject B `frame-right` looking `screen-left` unless crossed via an explicit neutral shot (frontal CU/POV) or arcing camera move.
- [ ] **Action Visibility vs. Active Camera**: Every `[ACT]` detail (e.g., an eye blink, palm press, or hand gesture) is physically visible from the active `resolvedCamera.effectiveFraming` (for example, an OTS behind Miller cannot clearly show Miller's subtle eye movement).
- [ ] **Clean $S_0 \to S_1$ Handoff**: Line 1 (`S1`) continues directly out of `[OPENING]` without teleporting props or redundantly restating static framing.
- [ ] **No Oner Jump-Cut Re-Declarations** *(Automated · Default `warning`)*: Established `[CAM 01]` setups hold via `[CAM 01] ->` or move via operator verbs (`PAN`, `TRACKING`, `CRANING`), never re-stating static shot scales.
- [ ] **Spatial Fence for 3+ Subjects**: Multi-character rooms or mark swaps use an explicit inline `[BLOCK]` Sub-State to lock viewport coordinates.

#### Viewport Reference Diagram
```text
◄── [ FRAME-LEFT ] ────────── [ FRAME-CENTER ] ────────── [ FRAME-RIGHT ] ──►
     (Viewer Left)                                         (Viewer Right)
  [ STAGE-RIGHT (BANNED) ] ◄──── ACTOR FACING LENS ────► [ STAGE-LEFT (BANNED) ]
```

---

### Lens 2 — Temporal, Pacing & Wear (`lens2_temporal_pacing_wear`)
*Focus: Macro-State-to-duration calibration, cut density, plausible velocity, and physical baggage persistence.*

- [ ] **Cut-Latency Floor**: In cut-based coverage or montage, cut count does not exceed $\text{Duration (s)} \div 2.0$ (each cut needs ~1.5s–2.5s to stabilize).
- [ ] **Anti-Float Calibration (Temporal Slack)**: Action oners target **0.8s–1.2s per Macro-State** (~4–5 lines per 5s; ~8–10 lines per 10s). Dramatic dialogue targets **2.5s–4.0s per Macro-State**.
- [ ] **Physical Wear Persistence (The Repetition Mandate)**: Accumulated physical baggage—sweat, blood, mud, bruises, soaked clothing, exhaustion—is restated in an `[ACT]` Sub-State on every visible Macro-State line until cleaned or resolved.
- [ ] **Plausible Kinetic Transitions**: Posture changes (`seated -> standing`, `crouching -> lunging`) follow physically connected momentum with no teleporting across the room between consecutive Macro-State lines.

| Genre / Tempo | Recommended Mode | Target Interval per Macro-State | Max Cut Cadence | Failure Mode if Violated |
|---|---|---|---|---|
| **Close-Quarters Combat / Chase** | Continuous Oner | `0.8s – 1.2s` | 1 cut / `2.0s–2.5s` | Temporal Slack (floaty low-gravity motion) |
| **Tactical Gunplay / Standoff** | Hybrid Coverage | `1.5s – 2.0s` | 1 cut / `2.5s–3.0s` | Mannequin freeze behind cover |
| **Dramatic Dialogue / Interrogation** | Multi-Cam Coverage | `2.5s – 4.0s` | 1 cut / `3.0s–5.0s` | Accelerated robotic lip-sync |
| **Horror / Mystery / Noir** | Slow Creep Oner | `4.0s – 6.0s+` | 1 cut / `5.0s–8.0s` | Rushed tension / cut-off acoustic decay |

---

### Lens 3 — Props & Inventory (`lens3_props_inventory`)
*Focus: Hand allocation (`left` / `right` / `both`), prop permanence, and zero ghost props.*

- [ ] **Explicit Hand Allocation**: Every held prop names the exact hand (`in his right hand`, `under her left palm`, `in both hands`) matching `[LOGIC]` and `[OPENING]`.
- [ ] **Unbroken Prop Lifecycle**: Props follow a valid state chain (`Stored -> Picked Up -> Held -> Used -> Released/Put Down`). No object vanishes without being set down or dropped, and no object appears out of thin air.
- [ ] **No Hand Collisions**: A character cannot grab a second prop with a hand that is already holding an item unless they release or transfer the first item explicitly.
- [ ] **Repetition Across Cuts**: When returning to a character after a cut or recall (`[CAM 01] ->`), key held props are restated concisely in `[ACT]`.

---

### Lens 4 — Acoustics & Voice (`lens4_acoustics_voice`)
*Focus: Dialogue formatting, selective `<foley>`, room tone isolation, and Macro-State resolution.*

- [ ] **Macro-State Resolution Rule** *(Automated · Default `warning`)*: No Macro-State line ends on spoken `{dialogue}`; always follow with `[ACT]` physical reaction or `<foley>` trigger.
- [ ] **Curly-Brace Dialogue Lock**: Spoken lines strictly use `Speaker says (delivery) {line}` (optional `in Language`, `(O.S.)`, `(V.O.)`), never quotation marks and never legacy `[DIAL]`/`[AUDIO]` tags.
- [ ] **Sonic Posture & Selective `<foley>`**: `[AESTHETIC]` `Audio:` defines the overall acoustic character while `[EXECUTION]` anchors salient physical impacts or active ambient textures selectively without spamming continuous ambience on every Macro-State line; keep `[INTENT]` free of score-cueing genre labels (`"comedy"`, `"cinematic"`) and put diegetic-only boundaries positively in `[LOGIC]` when needed.
- [ ] **Selective Diegetic `<foley>`**: Use `<sound>` only for distinct physical friction, impacts, or off-screen triggers; restate persistent discrete sounds explicitly (`<low growl continues>`).
- [ ] **Opt-In Score & On-Screen Text**: `(score)` and `【on-screen text】` appear only when explicitly intended.

---

### Lens 5 — Blocks & Grammar (`lens5_blocks_grammar`)
*Focus: Phase Partition Law, Block Orthogonality, Single-Dimension Law, and canonical syntax purity.*

- [ ] **Multimodal Reference Isolation** *(Automated · Default `warning` on cross-block Staging repeats, `error` in Execution)*: Declare each `@image` / `@audio` / `@video` binding once where it contextually fits in Phase 1 Staging (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[REFERENCES]`, etc.), avoid repeating it across Macro-Blocks, and never leak `@ref` tokens into `[EXECUTION]`.
- [ ] **Clear `[OPENING]` Anchor**: `[OPENING]` frames the opening moment like a photograph (2–4 concise sentences) to simplify `S1` and anchor the scene.
- [ ] **Flowing `[INTENT]` (Zero Shot List)**: `[INTENT]` is a single concise directorial paragraph starting with `"Create …"`, never a play-by-play shot list.
- [ ] **Zero Lookbook Bleed**: `[EXECUTION]` does not restate static wardrobe, lens stock, color palette, or room architecture already locked in `[AESTHETIC]` (use declared shorthand tokens like `LOC01` when referencing settings in montage/multi-location scripts).
- [ ] **Single-Dimension Law**: Each Sub-State separated by `->` directs strictly one dimension (e.g., never blend camera motion and actor choreography inside a single `[CAM 01]` tag—split into `[CAM 01] PUSH-IN -> [ACT] ...`).

---

## 4. Optional Semantic Quick Scan Rule Layer (`QUICK_SCAN_RULES_VERSION = "0.4.0-qs4"`)

Between the 4 synchronous deterministic regex rules (`src/core/linter.ts`) and a full multi-lens Script Supervisor review, Auteur Script defines a portable, craft-generalized catalog of **15 atomic semantic binary rules** in `src/data/knowledge/quick-scan-rules.json` (validated and normalized by `resolveQuickScanRuleCatalog()` in `src/data/knowledge/index.ts`).

Each rule answers a single yes/no craft check (`true` = triage lead to inspect closely, `false` = clean), declares an explicit `scope` (`'document' | 'macro_state' | 'sub_state'`), attaches to one of the 5 Audit Lenses or `'brief'`, and specifies topology/presence `when` predicates (`all`, `continuous`, `oner`, `montage`, `has_opening`, `has_intent`, `has_logic`, `has_aesthetic`, `has_dialogue`, `has_foley`, `has_action`, `has_action_or_prop`, `has_brief_text`, `has_brief_media`, `sub_is_action`, `sub_is_camera`, `sub_is_foley`, `sub_is_dialogue`, `sub_is_action_or_prop`) so irrelevant checks never fire on the wrong Scene Topology. Multi-hop cross-line continuity checks (180° axis parity, accumulated wear persistence, anatomical crop containment) stay in Layer 3 Deep Audit, while repeated ambient `<audio cue>` descriptions are intentionally allowed to prevent unwanted musical score fill. Each rule also carries an `escalationHint` for handing flagged items off to deep 5-Lens review or surgical patching.

| Scope | Rule ID | Lens | Applicability (`when`) | What Triggers `true` |
|---|---|---|---|---|
| `document` | `doc_opening_motion` | `lens5_blocks_grammar` | `has_opening` | Opening frame description depicts sequential before-and-after events instead of a single continuous moment or ongoing pose/motion (tracking posture allowed). |
| `document` | `doc_opening_audio` | `lens5_blocks_grammar` | `has_opening` | Opening frame description mentions audible sound, birdsong, noises, voices, music, or footsteps. |
| `document` | `doc_intent_shotlist` | `lens5_blocks_grammar` | `has_intent` | Opening intent/premise reads like a sequential shot-by-shot list or blocking breakdown instead of a dramatic premise. |
| `document` | `doc_intent_subtext` | `lens5_blocks_grammar` | `has_intent` | Opening intent/premise explains an abstract theme, thesis, or meta-note for viewers instead of concrete dramatic events inside the scene. |
| `document` | `doc_logic_bloat` | `lens5_blocks_grammar` | `has_logic` | Continuity/rules section (`[LOGIC]` / `[CONTINUITY PROTOCOL]`) repeats lookbook atmosphere (lighting, weather, textures, sound) or beat-by-beat choreography instead of concise spatial, axis, and prop invariants. |
| `document` | `doc_s0_s1_handoff` | `lens1_spatial_optics` | `continuous`, `has_opening` | First execution beat `S1` contradicts the camera setup, framing, character screen sides, or held props established in `[OPENING]`. |
| `document` | `doc_numeric_framing` | `lens1_spatial_optics` | `all` | Script specifies subject size, headroom, or screen layout using arbitrary frame percentages or exact pixel/meter measurements instead of filmmaking terms. |
| `document` | `doc_brief_specs` | `brief` | `has_brief_text` | Script contradicts an explicit concrete constraint stated in the active Scene Brief. |
| `document` | `doc_brief_media` | `brief` | `has_brief_media` | Script contradicts visual identity, location look, or styled outfit/prop details shown in attached Scene Brief reference media (fresh wardrobe for plain headshots is clean). |
| `macro_state` | `state_lookbook_bleed` | `lens5_blocks_grammar` | `has_aesthetic` | Execution beat `S#` repeats decorative static wardrobe lists, color palettes, or camera-stock prose locked in `[AESTHETIC]` (functional prop/pocket/wear mentions are clean). |
| `macro_state` | `state_cam_visibility` | `lens1_spatial_optics` | `has_action` | Execution beat `S#` directs fine facial/eye details from behind/blocked or small handheld prop grips on tiny distant silhouettes in an `EWS`. |
| `macro_state` | `state_optical_state` | `lens1_spatial_optics` | `has_action_or_prop` | Visual `[ACT]` direction in `S#` (ignoring spoken `{...}` dialogue) asserts invisible software, ownership, or hidden-screen states (`"unlocked phone"`, `"reads several lines"` away from lens) instead of observable optical cues. |
| `macro_state` | `state_hand_allocation` | `lens3_props_inventory` | `has_action_or_prop` | Execution beat `S#` has a character grab, pass, or juggle handheld props with genuine left/right hand ambiguity (clear established holds and worn items excluded). |
| `macro_state` | `state_montage_anchor` | `lens1_spatial_optics` | `montage` | Independent montage beat `S#` omits its own subject and setting/location token. |
| `sub_state` | `state_single_dimension` | `lens5_blocks_grammar` | `sub_is_action` | Action Sub-State `S#.#` mixes camera movement, spoken dialogue, or explicit sound effects inside an action unit. |

---

## 5. Quick Pass / Fail Examples

| Rule | Fail / Warning (Violates Rule) | Pass (Canonical `v0.4.0`) |
|---|---|---|
| **Viewport Coordinates** | `[ACT] Miller steps stage-left toward Ray` *(Error)* | `[ACT] Miller steps frame-right toward Ray` |
| **Oner Camera Continuity** | Line 2: `[CAM 01] Low-angle MS -> [ACT] ...` *(Warning)* | Line 2: `[CAM 01] CRANING DOWN -> [ACT] ...` *(or bare `[CAM 01] ->`)* |
| **Macro-State Resolution** | `[CAM 02] CU Ray -> Ray says {Never.}` *(Warning)* | `[CAM 02] CU Ray -> Ray says {Never.} -> [ACT] Ray taps ash onto the steel` |
| **Reference Isolation (Staging Repeat)** | `[INTENT]` binds `@image1 as Miller`; `[LOGIC]` repeats `Keep @image1 frame-left` *(Warning)* | `[INTENT]` binds `@image1 as Miller`; `[LOGIC]` → `Keep Miller frame-left` *(or declare `@image4` once in `[LOGIC]` / `@image3` once in `[AESTHETIC]`)* |
| **Reference Isolation (Execution)** | `[EXECUTION]` → `[ACT] @image1 slides folder` *(Error)* | `[INTENT]` binds `@image1 as Miller`; `[EXECUTION]` → `[ACT] Miller slides folder` |
| **Single-Dimension Law** | `[CAM 01] PUSH-IN as Miller slams the file` | `[CAM 01] PUSH-IN -> [ACT] Miller slams the file -> <heavy thud>` |

---

## 6. Where Rules Live in the Codebase

- **Declarative Deterministic Registry & Engine**: `src/core/linter.ts` (`LINT_RULE_REGISTRY`, `getLintRuleDefinition`, `lintDocument(doc, metadata?, ruleOverrides?)`, plus exported pure rule functions `lintViewportCoordinates`, `lintCameraRedefinition`, `lintMacroStateResolution`, `lintMultimodalReferenceIsolation`).
- **Declarative Semantic Quick Scan Catalog**: `src/data/knowledge/quick-scan-rules.json` and `src/data/knowledge/index.ts` (`QUICK_SCAN_RULES_VERSION`, `BUNDLED_QUICK_SCAN_RULES`, `resolveQuickScanRuleCatalog`).
- **In-App Rule Settings & Persistence**: `src/ui/lintRules.ts` (`sanitizeLintRuleOverrides`, `getEffectiveLintRuleSeverity`, `setLintRuleOverride`, `countCustomLintRules`), `src/ui/editorSettings.ts` (`useEditorSettings`), and `src/components/SettingsPopover.tsx` (**Settings → Supervisor rules**).
- **Automated Rule Unit Tests**: `tests/core/linter.test.ts` (positive & negative cases, Staging vs. Execution `@ref` defaults, `ruleOverrides` suppression/promotion/demotion, and zero-false-positive verification across canonical craft exemplars and clean showcase bundled presets in `src/data/examples/catalog.json`) and `tests/ui/uiState.test.ts` (`lintRules` state helpers).
- **Lens Evaluation Slicers & Review Schema**: `src/core/slicer.ts` (`AUDIT_LENS_PRESETS`, `sliceAuteurEnvelope`, `sliceAuteurScript`, `validateAuteurReview`) and `docs/JSON_IR_SPEC.md`.
