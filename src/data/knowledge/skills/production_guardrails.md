# Empirical Production Guardrails

Battle-tested writing and execution habits observed to improve visual, spatial, and acoustic stability across generative video models (aligned with ScriptFlow's default linter).

## Camera & Spatial Staging
- **Camera Identifier Semantics**: use plain `[CAM]` for independent or discontinuous montage cuts; use numbered `[CAM 01]`, `[CAM 02]` for persistent multi-camera setups recalled via bare `[CAM 01] ->` or operator motion verbs (`PAN`, `TRACKING`, `CRANING`, `PUSHING`, `TILTING`, `ARCING`) without re-declaring static shot scales. Default to static framing unless camera motion serves a clear story turn.
- **Viewport Coordinates**: separate placement (`frame-left`, `frame-center`, `frame-right`, sub-zones `frame-center-left`/`frame-center-right`, `off-frame screen-left/right`, and depth/height like `high frame-right background`) from yaw (`facing screen-left/right`, `in profile-left/right`, `back to camera`). Never use `stage-left` or `stage-right`.
- **Shot-Scale Detail Restraint**: calibrate detail density to frame size—in `EWS`/`WS`, foreground relative figure scale and negative space (`two small figures dwarfed by the empty plaza`) while dropping fine facial/prop details that force tighter framing; in `CU`/`MCU`, keep actions strictly frame-visible.
- **Multi-Cam Continuity Buffers**: open and close separately generated coverage segments with brief settle or quiet hold Macro-States (`S1` settle, `Sn` silent/wide `(O.S.)` buffer) so clips cut cleanly in post without frame-0 clipping.

## Performance & Movement
- **Active Present Tense**: write concrete, immediate present-tense verbs (`Mara grips the latch`, not `is gripping` or `gripped`).
- **Sustained Compound Action (Anti-Twitch)**: group purposeful continuous movement into one grounded compound gesture inside `[ACT]` rather than fragmenting it into jittery micro-twitches.
- **One Beat per `[ACT]` (Split Sequential Beats)**: keep each `[ACT]` to one concise sentence/beat (grouping simultaneous action and reaction), and chain sequential cause-and-effect beats with `-> [ACT]` instead of cramming multi-beat paragraphs behind semicolons (`;`).

## Continuity & Two-Hand Accounting
- **Repetition & Two-Hand Mandate**: on every visible Macro-State line, keep continuity-critical props, accumulated wear (`sweat`, `blood`, `mud`), and **both hands accounted for**—even empty hands (`both hands in coat pockets`, `bare left hand on shoulder while right hand hangs relaxed at his side`)—so hands do not drift or teleport between gestures.
- **Reference Identity vs. Targeted Steering**: treat neutral/clean-backdrop cast portraits as facial/physical identity only unless costumed sheets apply, adding `re-angle and re-pose freely` only when posture shifts sharply; always steer location, set, and cutout images explicitly (`keep X; ignore Y, re-angle freely`) (see `image_reference`).

## Dialogue & Sound
- **Explicit Language Default**: always anchor spoken dialogue with an explicit language (`Speaker says in English {line}` by default, or `in <Language>` when requested) to prevent multilingual speech drift.
- **Speakable, Subtext-Driven Dialogue**: keep `{lines}` terse, rhythmic, and subtext-driven; break longer thoughts into short phrases interleaved with `[ACT]` eyeline or breath beats rather than unbroken speeches.
- **Dialogue Resolution**: never end a Macro-State line on spoken `{dialogue}`—always chain an immediate `[ACT]` reaction or `<foley>` Sub-State after it.
- **Positive Sonic Fences & Diegetic Anchoring**: assume diegetic sound only unless `(score)` or `(V.O.)` is requested. Keep `[INTENT]` focused on human drama rather than genre tags (`"comedy"`, `"cinematic"`) that cue underscore. Set a positive acoustic fence in `[LOGIC]` when purely diegetic, define overall room/environment character in `[AESTHETIC]` `Audio:`, and ground active ambient cues selectively in `[EXECUTION]`.

## Common Pitfalls
- Prefer `steps frame-center-left, facing screen-right` over `steps stage-left`.
- Prefer `[CAM 01] ->` (hold/recall) or `[CAM 01] PUSHING IN ->` over re-declaring `[CAM 01] MS eye level` on `S2`.
- Prefer `two small figures across wide sunlit flagstones` in `WS`/`EWS` over naming facial expressions or small badges that pull the lens closer.
- Prefer accounting for both hands (`rests her bare left hand on his shoulder while keeping her right hand at her side`) over leaving the idle hand unstated.
- Prefer resolving spoken lines (`Mara says in English (quietly) {Stay back.} -> [ACT] Mara tightens her right-hand grip on the latch`) over ending a Macro-State line on `{dialogue}`.
- Prefer a positive sonic fence in `[LOGIC]` + overall `Audio:` posture in `[AESTHETIC]` + selective `<foley>` anchors in `[EXECUTION]` over stacking negative `"no music"` bans.
