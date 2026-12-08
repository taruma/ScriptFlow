# Empirical Production Guardrails

Battle-tested writing and execution habits observed to improve visual, spatial, and acoustic stability across generative video models (aligned with ScriptFlow's default linter).

## Camera & Spatial Staging
- **Camera Identifier Semantics**: use plain `[CAM]` for independent or discontinuous montage cuts; use numbered `[CAM 01]`, `[CAM 02]` for persistent multi-camera setups that can be recalled across cuts; repeat the same identifier (`[CAM 01] ->`) to hold or continue an unbroken shot across multiple Macro-States, moving via operator verbs (`PAN`, `TRACKING`, `CRANING`, `PUSHING`, `TILTING`, `ARCING`) instead of re-declaring static shot scales.
- **Viewport Coordinates**: separate screen placement (`frame-left`, `frame-center`, `frame-right`, or `screen-left`/`screen-right` + depth `FG`/`MG`/`BG`) from yaw (`facing screen-left/right`, `in profile-left/right`, `back to camera`). Never use `stage-left` or `stage-right`.

## Performance & Movement
- **Active Present Tense**: write concrete, immediate present-tense verbs (`Mara grips the latch`, not `is gripping` or `gripped`).
- **Sustained Compound Action (Anti-Twitch)**: group purposeful continuous movement into one grounded compound gesture inside `[ACT]` rather than fragmenting it into jittery micro-twitches.
- **One Beat per `[ACT]` (Split Sequential Beats)**: keep each `[ACT]` to one concise sentence/beat (grouping simultaneous action and reaction), and chain sequential cause-and-effect beats with `-> [ACT]` instead of cramming multi-beat paragraphs behind semicolons (`;`).

## Continuity & Physical Baggage
- **Repetition Mandate**: when continuity-critical props, exact hand grips (`left`/`right`/`both`), core posture, or accumulated wear (sweat, blood, mud) are active, restate them concisely in an `[ACT]` Sub-State on every Macro-State line where the subject is visible so generators do not drift from prior state.
- **Reference Identity vs. Scene Wardrobe**: by default, treat a headshot or neutral casting portrait as facial/physical identity only—design fresh wardrobe to fit the scene in `[AESTHETIC]`. When a reference image is a styled full-body or costumed character sheet, honor its wardrobe and look unless the user asks to change it.

## Dialogue & Sound
- **Explicit Language Default**: always anchor spoken dialogue with an explicit language (`Speaker says in English {line}` by default, or `in <Language>` when requested) to prevent multilingual speech drift.
- **Speakable, Subtext-Driven Dialogue**: keep `{lines}` terse, rhythmic, and grounded in subtext—favor restraint, interruptions, and physical reactions over on-the-nose exposition or generic clichés.
- **Dialogue Resolution**: never end a Macro-State line on spoken `{dialogue}`—always chain an immediate `[ACT]` reaction or `<foley>` Sub-State after it.
- **Positive Sonic Fences & Diegetic Anchoring**: assume diegetic sound only unless the user asks for `(score)` or `(V.O.)`. Keep `[INTENT]` focused on human drama rather than film-genre labels (`"comedy"`, `"cinematic"`) that cue unrequested underscore. When a scene should stay purely diegetic, set a positive acoustic fence in `[LOGIC]` (e.g., *"Ground all sound strictly in physical voice, body contact, and coastal wind"*) and define the space's overall sonic character in `[AESTHETIC]` `Audio:`—then ground active ambient cues (`<wind>`, `<rain on glass>`) selectively in `[EXECUTION]` whenever you want them audibly rendered, reserving `<foley>` impacts for salient turns and still holds.

## Common Pitfalls
- Prefer `steps frame-left, facing screen-right` over `steps stage-left`.
- Prefer `[CAM 01] ->` (hold/recall) or `[CAM 01] PUSHING IN ->` (operator move) over re-declaring `[CAM 01] MS eye level` on `S2`.
- Prefer `[ACT] he leans forward across the table, planting both palms flat on the wood` over fragmented micro-twitches (`is blinking -> tilts his head -> shifts weight`).
- Prefer chaining sequential beats (`[ACT] Frank turns and gestures toward the passing boat -> [ACT] Robbie folds the map into his coat and bumps Frank's shoulder laughing`) over cramming them behind semicolons.
- Prefer concrete subtext (`{You left the receipt on the counter.}`) over on-the-nose exposition (`{I can't believe you lied to me!}`).
- Prefer resolving spoken lines (`Mara says in English (quietly) {Stay back.} -> [ACT] Mara tightens her right-hand grip on the latch`) over ending a Macro-State line on `{dialogue}`.
- Prefer a positive sonic fence in `[LOGIC]` + overall `Audio:` posture in `[AESTHETIC]` + selective `<foley>` anchors in `[EXECUTION]` over repeating `<steady rain>` on every line or stacking negative `"no music"` bans.
