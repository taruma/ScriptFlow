# Execution Directing Craft

Directing playbook for writing and refining `[EXECUTION]` Macro-States—breaking down how to direct `[CAM]`, `[ACT]` (Performance), `{dialogue}`, and `<foley>`, plus line rhythm, without loading whole-scene drafting examples.

## Core Triad Mechanisms

### `[CAM]` — Topology, Perspective & Motion
- **Scene Topology & Identifiers**: Match camera identifiers to how the scene is cut:
  - Unnumbered `[CAM]` = **Discontinuous Montage** (independent cuts with no camera memory).
  - Single `[CAM 01]` = **Continuous Oner** (one unbroken lens; hold via `[CAM 01] ->` or move with operator verbs).
  - Multiple `[CAM 01]`, `[CAM 02]`, … = **Multi-Cam Coverage / Cross-Cut** (persistent setups recalled later via bare `[CAM 01] ->` without angle drift).
- **Directorial Intent & Creative Freedom**: Use any standard or expressive cinematography language (framing scale, angle, lens height, camera movement) that serves the moment—hold to let tension sit, move to follow momentum or tighten pressure, cut to shift power or reveal new information.
- **Mid-Line Reactive `[CAM]`**: Place a `[CAM]` Sub-State mid-line right after an `[ACT]` when the camera reacts or reframes to follow that movement, keeping one continuous cause-and-effect moment on a single line instead of breaking to a new Macro-State.
- **180-Degree Axis**: Stay on one side of the line of action unless motivated by a visible arcing/tracking move, a neutral head-on buffer (`POV` or frontal `CU`), or a character physically crossing the space.

### `[ACT]` — Performance
- **Visible, Performed & Economical**: Direct strictly what can be seen or heard—never prose or hidden intent. Keep phrasing plain, punchy, and easy to read (`Subject + Action + Physical Impact + Reaction`) unless the user asks for technical specificity.
- **Frame Visibility**: Only direct performance the active `[CAM]` frame actually sees—never direct hand or foot actions during a tight facial close-up. In close-ups, favor clearly visible micro-movements (eye flick, hard blink, swallow, parting lips then stopping, chin tilt) over subtle or abstract clichés; in wide shots, direct posture, stride, silhouette, and distance.
- **Simultaneous vs. Sequential (`->` = Next in Time)**:
  - Keep **simultaneous** actions or immediate action-and-reaction inside **one** `[ACT]` Sub-State (e.g., crying while slapping as the other character's head snaps back).
  - Use `->` (or a new line) only when the next action happens **after** the current one.
- **Spatial Marks (Frame Geography)**: For 1–2 subjects on stable marks, keep it simple—only mention viewport placement (such as `frame-left` or `frame-right`) in `[ACT]` when someone enters, moves, or changes mark. Reserve `[BLOCK]` (`spatial_fences`) for 3+ subjects or mark swaps—never repeat `[BLOCK]` on unchanged lines.

### `{dialogue}` — Spoken Performance
- **Explicit Language Anchor**: Always write `Speaker says in English {line}` by default (or `in <Language>` when another language is requested) to prevent multilingual speech drift.
- **Optional Vocal Delivery, Breath & Acoustic Filter Cues**: Add concise parentheticals for vocal delivery (tone, pace), breath cues (sighs, exhales), or acoustic filters (muffled through a door, tinny over radio, echoing) only when shifting tone or when the voice passes through a physical barrier or device—omit delivery cues whenever tone carries over from the prior line or is already clear from `[ACT]` and punctuation.
- **Spatial Voice (`(O.S.)` vs. `(V.O.)`)**: Use `(O.S.)` for **diegetic** off-frame speech (the character is physically in the scene space, just outside the current `[CAM]` frame). Reserve `(V.O.)` strictly for **non-diegetic** narration or internal monologue (opt-in only).
- **Punctuation as Delivery Control & Vocalizations**: Shape spoken timing, pauses, and inflection directly with punctuation inside `{line}` (`...` for hesitation/trailing off, `—` for cut-offs, `!`/`?` for sharp emphasis or rising pitch). Keep non-word vocalizations (such as `Argh`, `Mmm-hmm`, `Tch`) inside `{dialogue}`, not `<foley>`.
- **Break Long Lines with Physical Beats**: Avoid long, unbroken speeches—split longer dialogue into short spoken phrases interleaved with `[ACT]` beats (`{short phrase} -> [ACT] physical beat -> {next phrase} -> [ACT] reaction`) so delivery breathes naturally and triggers visible reactions.

### `<foley>` — Tactile Sound
- **Narrative Intent Over Triad-Filling**: Never add `<foley>` just to complete the Core Triad. `[AESTHETIC]` `Audio:` sets the overall sonic character of the space, while every `<foley>` Sub-State in `[EXECUTION]` should serve clear dramatic or sensory intent—a physical impact, reveal, off-screen trigger, active ambient texture when it needs to be heard on-screen, or grounding a still emotional hold / VFX moment.
- **Material-Grounded & Placed at Impact**: Anchor `<foley>` to concrete physical materials (`<sharp metallic latch click>`, `<wet boot squelching mud>`) immediately after the motivating action.
- **Selective Economy & Persistence**: Skip trivial incidental sounds—especially when keeping scripts lean or under a character budget. Restate a discrete non-ambient sound (`<low growl continues>`) on subsequent lines where it remains active.

## Line Composition & Rhythm
- **Flexible Sub-State Count**: A Macro-State can hold as many Sub-States as belong to one cohesive rhythmic moment—break to a new line on a camera cut, a shift in dramatic intention, or whenever the chain stops reading cleanly at a glance.
- **Cause-and-Effect & Pacing Contrast**: Order Sub-States by cause-and-effect or cinematic emphasis, varying density deliberately between crisp 2-Sub-State punches and fuller compound chains.

## Pattern Micro-Examples
- **Mid-line reactive `[CAM]`**: `[CAM 01] -> [ACT] Subject acts... -> [CAM 01] REACTIVE MOVE / REFRAME -> ...`
- **Simultaneous performance & reaction (one `[ACT]`)**: `[CAM 01] -> [ACT] Subject A acts while reacting; Subject B reacts in the same moment`
- **Sequential actions (`->` = next in time) + salient `<foley>`**: `[CAM 01] -> [ACT] First action... -> [ACT] Next action... -> <salient material sound>`
- **Frame-visible `CU` + interwoven `{dialogue}`**: `[CAM 02] CU on Mara -> Mara says in English {Leave the key.} -> [ACT] Mara blinks hard and flicks her eyes toward the door`

## Common Pitfalls
- Avoid repeating static `frame-left` coordinates or `[BLOCK]` on every line when nobody moved -> Prefer stating spatial marks only on entry, movement, or mark swaps.
- Avoid splitting simultaneous actions with `->` (which registers them sequentially) -> Prefer combining simultaneous action and reaction inside one concise `[ACT]`.
- Avoid directing invisible off-frame limbs in a tight `CU` or abstract clichés (`jaw tightens`) -> Prefer clearly visible physical movement matched to the active frame.
- Avoid adding `<foley>` for trivial motion or just to complete the Core Triad -> Prefer tagging only sounds with clear narrative or dramatic intent and staying lean when character count matters.
- Avoid long unbroken speeches or forcing a delivery parenthetical onto every `{dialogue}` line -> Prefer breaking long lines with `[ACT]` beats and letting punctuation and prior tone carry delivery.
- Avoid crossing the 180-degree axis on an unmotivated cut -> Prefer an arcing move, neutral frontal buffer, or physical re-blocking.
