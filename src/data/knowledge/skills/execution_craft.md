# Execution Directing Craft

Directing playbook for writing and refining `[EXECUTION]` Macro-States—breaking down how to direct `[CAM]`, `[ACT]` (Performance), `{dialogue}`, and `<foley>`, plus line rhythm, without loading whole-scene drafting examples.

## Core Triad Mechanisms

### `[CAM]` — Topology, Perspective & Motion
- **Scene Topology & Identifiers**: Match camera identifiers to how the scene is cut:
  - Unnumbered `[CAM]` = **Discontinuous Montage** (independent cuts with no camera memory).
  - Single `[CAM 01]` = **Continuous Oner** (one unbroken lens; hold via `[CAM 01] ->` or move with operator verbs).
  - Multiple `[CAM 01]`, `[CAM 02]`, … = **Multi-Cam Coverage / Cross-Cut** (persistent setups recalled later via bare `[CAM 01] ->` without angle drift).
- **Directorial Intent & Breaking Reference Lock**: Use expressive framing, elevation, and angle shifts (`angled slightly from below`, `high-angle WS from the landing`) that serve the moment. When cutting to a new `[CAM ##]` angle off a reference image (`@imageX`), **explicitly state what stays visible in the new frame and what landmarks leave it** (`with no archway in frame`, `upper edge of the clocktower in BG`, `only open pavement filling BG`)—repeating shared reference landmarks pulls the shot back into a copy of the source image.
- **Mid-Line Reactive `[CAM]`**: Place a `[CAM]` Sub-State mid-line right after an `[ACT]` when the camera reacts or reframes to follow that movement, keeping one continuous cause-and-effect moment on a single line instead of breaking to a new Macro-State.
- **180-Degree Axis**: Stay on one side of the line of action unless motivated by a visible arcing/tracking move, a neutral head-on buffer (`POV` or frontal `CU`), or a character physically crossing the space.

### `[ACT]` — Performance & Shot-Scale Calibration
- **Visible, Performed & Economical**: Direct strictly what can be seen or heard—never prose or hidden intent. Keep phrasing plain, punchy, and easy to read (`Subject + Action + Physical Impact + Reaction`) unless technical specificity is needed.
- **Frame Visibility (Close vs. Wide Restraint)**: Only direct what the active `[CAM]` scale actually supports:
  - **Close (`CU`/`MCU`)**: Favor clear micro-movements (eye flick, swallow, chin dip, gaze shift off-frame); never direct off-frame feet or hands.
  - **Wide (`EWS`/`WS`)**: Suppress fine facial, collar, and prop micro-details (like ID badges or eye shifts) that cause framing to pull tighter; instead direct **relative figure scale, silhouette, posture, and negative space** (`small solitary figure dwarfed by the empty concrete plaza`, `two small figures against the vast flat salt pan`).
- **Simultaneous vs. Sequential (`->` = Next in Time)**: Keep simultaneous action-and-reaction inside **one** `[ACT]` Sub-State; use `->` (or a new line) only when the next beat happens **after** the current one.
- **Spatial Marks & Sub-Zones**: Place subjects/landmarks cleanly using `frame-left`, `frame-center`, `frame-right`, sub-zones (`frame-center-left`, `frame-center-right`), vertical/depth planes (`high frame-right background`, `far below frame-left`), and `off-frame screen-left/right`. Mention stable marks on entry, movement, or mark swaps; reserve `[BLOCK]` (`spatial_fences`) for 3+ subjects or mark swaps.

### `{dialogue}` — Spoken Performance
- **Explicit Language Anchor**: Always write `Speaker says in English {line}` by default (or `in <Language>` when another language is requested) to prevent multilingual speech drift.
- **Optional Delivery, Breath & Spatial Voice**: Add concise delivery/acoustic cues only when shifting tone or speaking through a barrier/off-screen. Use `(O.S.)` for diegetic off-frame speech in the same space; reserve `(V.O.)` strictly for non-diegetic narration or internal thought.
- **Punctuation & Split Clauses**: Use punctuation (`...`, `—`, `!`, `?`) for pauses, cut-offs, and emphasis, keep non-word vocalizations inside `{dialogue}`, and split longer lines into short spoken phrases interleaved with visible `[ACT]` beats (`{short phrase} -> [ACT] glance or breath -> {next phrase} -> [ACT] reaction`) so delivery feels natural rather than read off a page.

### `<foley>` — Tactile Sound
- **Narrative Intent Over Triad-Filling**: Never add `<foley>` just to complete the Core Triad. `[AESTHETIC]` `Audio:` sets overall sonic character; place concrete material cues (`<sharp metallic latch click>`) or intentional timed silences (`<two seconds of quiet room hum>`) immediately after the motivating beat. Skip trivial sounds and restate persistent discrete cues only while active.

## Pattern Micro-Examples
- **New-angle exclusion + split dialogue**: `[CAM 02] MCU on Devon frame-center-right angled from below, blank ceiling in BG -> [ACT] Devon glances aside -> Devon says in English (dry) {Not that door...} -> [ACT] Devon shifts eyes back screen-left -> Devon says in English {The lower lock.} -> [ACT] Devon holds his gaze off-frame screen-left`
- **Wide-shot scale & negative space**: `[CAM 04] high-angle WS across the empty courtyard, archway out of frame behind camera -> [ACT] Mara frame-left and Devon frame-right stand as two small figures separated by wide sunlit flagstones -> <faint breeze across dry leaves>`

## Common Pitfalls
- Avoid describing full reference landmarks on cutaway angles -> State what leaves frame (`with no archway in frame`) so cuts do not copy-paste the anchor image.
- Avoid cramming costume/facial micro-details into `EWS`/`WS` -> Anchor relative figure scale and surrounding negative space so wide shots stay wide.
- Avoid unbroken speeches or splitting simultaneous reactions with `->` -> Break long lines with visible `[ACT]` eyeline/breath beats and keep simultaneous impact in one `[ACT]`.
- Avoid crossing the 180-degree axis unmotivated -> Motivate via arcing track, neutral buffer, or physical crossing.
