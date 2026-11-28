# Empirical Production Guardrails

Battle-tested execution habits observed to improve visual and continuity stability across generative video models (aligned with ScriptFlow's default linter). Edit, mute, or replace this skill when adapting to a specific model or experimental workflow.

- Viewport Coordinates: separate screen placement (`frame-left`, `frame-center`, `frame-right`, or `screen-left`/`screen-right` + depth `FG`/`MG`/`BG`) from yaw (`facing screen-left/right`, `in profile-left/right`, `back to camera`). Never use `stage-left` or `stage-right`.
- Repetition Mandate: because real generators can drift from ideal state inheritance, restate continuity-critical volatile conditions (exact `left`/`right`/`both` hand grips, core posture, accumulated wear like sweat/blood/mud, and key placement) in an `[ACT]` Sub-State on every Macro-State line where the subject is visible.
- Sustained Compound Action (Anti-Twitch): group purposeful continuous movement into one grounded compound gesture inside `[ACT]` rather than fragmenting it into jittery micro-twitches.
- Dialogue Resolution: never make spoken `{dialogue}` the final Sub-State of a Macro-State line—always chain an immediate `[ACT]` or `<foley>` Sub-State after it.
- Numbered Camera Continuity: in continuous oners and multi-cam coverage, establish numbered slots (`[CAM 01]`, `[CAM 02]`), hold or recall via bare `[CAM 01] ->`, or move via operator verbs (`PAN`, `TRACKING`, `CRANING`, `PUSHING`, `TILTING`, `ARCING`) without re-declaring static shot scales on an established slot. In simple shots or discontinuous montage, use plain unnumbered `[CAM]`.
