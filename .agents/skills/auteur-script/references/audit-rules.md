# Script Supervisor Audit Rules (`v0.4.0`)

Complete checklist for auditing an Auteur Script—either via `node scripts/auteur-cli.mjs lint|slice` or manually when shell/Node execution is unavailable.

---

## 1. Identify Scene Topology First

Every audit begins by classifying `[EXECUTION]` camera patterns so cross-cut rules never fire falsely on a montage:

| Topology | Camera Pattern | Continuity Contract |
|---|---|---|
| **Continuous Oner** | Single numbered slot (`[CAM 01]`) throughout | Strict unbroken inheritance (`S0 -> S1 -> ... -> Sn`). Lines 2+ hold (`[CAM 01] ->`) or move via operator verbs (`PAN`, `TRACKING`, `CRANING`, `PUSHING`), never re-declaring static shot scales. |
| **Multi-Cam Coverage** | Multiple numbered slots (`[CAM 01]`, `[CAM 02]`, ...) | Real-time continuous scene with editorial cuts, bare holds (`[CAM 01] ->`), and recalls (`[CAM 01] ->`). Enforce 180° axis, eyelines, and hand-prop persistence. |
| **Parallel Cross-Cutting** | Alternating numbered slots across 2+ locations | Dual independent State Ledgers: Location A inherits from `A(k-1)` with zero lighting, wardrobe, or prop bleed from Location B. |
| **Discontinuous Montage** | Plain unnumbered `[CAM]` throughout | Cross-cut inheritance is severed. Suppress cross-cut axis/wear/prop carryover; verify each line anchors its own subject, setting (or `LOC##` token), and light cue. |

---

## 2. Deterministic Linter Rules (4 Automated Checks)

If shell access is available, run `node scripts/auteur-cli.mjs lint <file>`. Otherwise check these 4 rules line by line:

1. **`viewport-coordinate-purity`** *(Error · Lens 1)*
   - Scan `[LOGIC]`, `[OPENING]`, and `[EXECUTION]` for `stage-left` or `stage-right` (case-insensitive).
   - **Fix**: Replace with `frame-left` / `frame-center` / `frame-right` (or `screen-left`/`screen-right`) and separate position from yaw (`facing screen-left/right`, `in profile-left/right`, `back to camera`).
2. **`camera-redefinition-guard`** *(Warning · Lens 1)*
   - Once a numbered slot (`[CAM 01]`, `[CAM 02]`, ...) is established, flag any later line on that same slot that re-declares static shot-scale terms (`EWS`, `WS`, `FS`, `MWS`, `MLS`, `MS`, `MCU`, `CU`, `ECU`, `OTS`, `POV`, `INS`, `two-shot`, `low-angle`, `high-angle`) without an operator motion verb (`PAN`, `TILT`, `CRANE`, `TRACK`, `DOLLY`, `PUSH`, `PULL`, `ARC`, `BOOM`, `WHIP`, `SWING`, `DRIFT`, `GLIDE`, `ORBIT`, `PEDESTAL`, `ZOOM`, `FOLLOW`, `SLIDE`, `MOVE` or `-ING` forms). *(First appearance in a `[CONTINUITY PROTOCOL]` / `@video1` extension is exempt.)*
   - **Fix**: Use bare `[CAM 01] ->`, add an operator verb (`[CAM 01] PUSHING IN ->`), or cut to a new slot (`[CAM 02]`).
3. **`macro-state-resolution`** *(Warning · Lens 4)*
   - Check every `[EXECUTION]` line: if its final `->`-separated Sub-State is `{dialogue}`, flag it.
   - **Fix**: Chain a trailing `[ACT]` reaction or `<foley>` trigger after `{dialogue}`.
4. **`multimodal-reference-isolation`** *(Warning in Staging repeats / Error in Execution · Lens 5)*
   - Scan for `@ref` tokens (`@image1`, `@audio1`, `@video1`, etc., ignoring emails): each `@ref` may appear once in Phase 1 Staging (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[REFERENCES]`, etc.). Repeating the same `@ref` across multiple Staging blocks (except `[CONTINUITY PROTOCOL]`) is a warning; any `@ref` inside `[EXECUTION]` is an error.
   - **Fix**: Declare once in Staging and use canonical character/asset names downstream.

---

## 3. Contextual 5-Lens Audit Checklists

Use `node scripts/auteur-cli.mjs slice <file> --lens <id>` (or evaluate manually per lens):

### Lens 1 — Spatial & Optics (`lens1_spatial_optics`)
- **Viewport Coordinate Purity**: Zero `stage-left`/`stage-right`; screen position (`frame-*` + `FG/MG/BG`) separated from yaw (`facing screen-*`).
- **Continuous / Multi-Cam Only**:
  - **180° Axis & Eyeline Parity**: Subject A `frame-left` facing `screen-right` pairs with reverse coverage Subject B `frame-right` facing `screen-left`, unless crossed via neutral frontal `CU`/`POV` or visible arcing move.
  - **Action Visibility vs. Active `[CAM]`**: Every `[ACT]` detail (eye flick, palm press) is physically readable from the active camera framing/angle.
  - **Clean `S0 -> S1` Handoff**: `S1` continues directly out of `[OPENING]` without teleporting props or restating static framing.
  - **Numbered Camera Discipline**: Established `[CAM 01]` / `[CAM 02]` hold via `[CAM 01] ->` or move via operator verbs.
  - **3+ Subject Spatial Fence**: Multi-character scenes or mark swaps use inline `[BLOCK]`.
- **Discontinuous Montage Only**:
  - Suppress cross-cut axis/handoff/recall checks; confirm plain unnumbered `[CAM]`, self-contained subject + setting/token + light per line, and within-shot visibility.

### Lens 2 — Temporal, Pacing & Wear (`lens2_temporal_pacing_wear`)
- **Cut-Latency Floor**: Editorial cut count `<= Duration(s) / 2.0` (~1.5s–2.5s per cut to stabilize).
- **Spoken Dialogue Reality**: ~2.0–2.5 words/sec (~18–25 words per 10s clip); spoken word count supersedes line count.
- **Continuous Only**:
  - **Anti-Float Tempo**: Combat/chase `0.8s–1.2s`/line; tactical standoff `1.5s–2.0s`; dramatic dialogue `2.5s–4.0s`; slow horror/noir `4.0s–6.0s+`.
  - **Physical Wear Persistence (Repetition Mandate)**: Sweat, blood, mud, bruises, soaked clothing restated in `[ACT]` on every visible line until resolved.
  - **Plausible Kinetic Transitions**: No teleporting posture/location changes between consecutive lines.
- **Montage Only**:
  - Suppress cross-line wear and posture carryover; verify each single line is readable and kinetically plausible within its brief shot window.

### Lens 3 — Props & Inventory (`lens3_props_inventory`)
- **Explicit Hand Allocation**: Held/manipulated props name `left hand`, `right hand`, or `both hands`.
- **Zero Hand Collisions**: No character grabs a second prop with an occupied hand without releasing or transferring the first.
- **Continuous Only**: Unbroken lifecycle (`Stored -> Picked Up -> Held -> Used -> Released`) and concise restatement across cuts/recalls (`[CAM 01] ->`).

### Lens 4 — Acoustics & Voice (`lens4_acoustics_voice`)
- **Macro-State Resolution**: No line ends on `{dialogue}`.
- **Curly-Brace Dialogue Lock**: `Speaker says in English (delivery) {line}` (optional `(O.S.)`, `(V.O.)`, or other language), never quotes or legacy `[DIAL]`/`[AUDIO]`.
- **Sonic Posture & Positive Acoustic Fences**: `[AESTHETIC]` `Audio:` defines overall sonic character (while active ambient textures can be anchored selectively in `[EXECUTION]` without spamming every line); keep `[INTENT]` free of score-cueing genre labels (`"comedy"`, `"cinematic"`) and express diegetic-only boundaries positively in `[LOGIC]`.
- **Opt-In Extensions**: `(score)` and `【text】` only when explicitly intended.

### Lens 5 — Blocks & Grammar (`lens5_blocks_grammar`)
- **Reference Isolation**: Declare each `@ref` once in Staging, never in `[EXECUTION]`.
- **Diegetic Purity**: Zero framework meta-terms (`Macro-Block`, `Macro-State`, `Sub-State`, `MB#`, `S#`, `Audit Lens`, `Auteur Script`) inside script prose—especially `[LOGIC]`.
- **Block Orthogonality**: `[INTENT]` is one `"Create ..."` creative-brief paragraph (no shot list or rule lists); `[LOGIC]` is one natural paragraph of positive physical, spatial, and acoustic fences; `[AESTHETIC]` holds only scene-wide, concrete department-head specs (`Location`, `Wardrobe`, `Lighting`, `Palette`, `Audio`, optional `Medium`; zero chronological lists, zero lookbook bleed in `[EXECUTION]`); `[OPENING]` is visual-only 2–4 sentence snapshot leading with `[CAM 01]` or `[CAM]`.
- **Single-Dimension Law**: Each `->`-separated Sub-State directs one optical, spatial, physical, or acoustic dimension.

---

## 4. Semantic Quick Scan Pre-Screen (`0.4.0-qs4`, 15 Binary Checks)

Run silently or report explicitly during pre-audit triage (`true` = inspect closer manually or escalate to Deep Audit):
1. `doc_opening_motion`: `[OPENING]` frames a single continuous visual moment or ongoing pose/motion (not sequential before-and-after beats).
2. `doc_opening_audio`: `[OPENING]` has zero audible sounds, birdsong, footsteps, music, or spoken voice.
3. `doc_intent_shotlist`: `[INTENT]` is a dramatic premise, not a sequential shot-by-shot list or blocking breakdown.
4. `doc_intent_subtext`: `[INTENT]` describes concrete dramatic events inside the scene with self-contained era/setting cues, not an abstract essay thesis, viewer lesson, or unexplained series/universe title.
5. `doc_logic_bloat` *(has_logic)*: `[LOGIC]`/`[CONTINUITY PROTOCOL]` states lean spatial, axis, and prop invariants without lookbook atmosphere or beat-by-beat choreography bloat.
6. `doc_s0_s1_handoff` *(continuous + opening)*: `S1` matches `[OPENING]` camera setup, framing, screen sides, and held props.
7. `doc_numeric_framing`: Subject size, headroom, and layout use standard filmmaking terms rather than arbitrary frame percentages or pixel/meter measurements.
8. `doc_brief_specs` / `doc_brief_media` *(if user supplied constraints/media)*: Script honors concrete Scene Brief constraints and attached reference identity/setting/styled-outfit details.
9. `state_lookbook_bleed` *(per S#)*: `S#` avoids repeating decorative static wardrobe lists, palette, or camera-stock prose from `[AESTHETIC]` (functional prop/pocket/wear mentions are clean).
10. `state_cam_visibility` *(per S#)*: Facial/eye details and handheld props in `S#` are physically readable from the active camera angle and shot scale (including `EWS` silhouettes).
11. `state_optical_state` *(per S#)*: Visual `[ACT]` direction in `S#` (ignoring spoken `{...}` dialogue) uses observable physical cues rather than invisible software, ownership, or hidden-screen assertions (`unlocked`, away-facing `reads lines`).
12. `state_hand_allocation` *(per S#)*: New grabs, handoffs, or multi-prop actions specify clear left/right hand ownership without genuine ambiguity.
13. `state_montage_anchor` *(montage, per S#)*: Each montage beat anchors its own framing, subject, and setting (or location token).
14. `state_single_dimension` *(per S#.# `[ACT]`)*: Performance unit does not mix camera motion, spoken dialogue, or explicit sound effects inside `[ACT]`.
