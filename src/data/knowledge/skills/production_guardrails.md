# Empirical Production Guardrails

These are battle-tested execution habits observed to improve visual, spatial, and acoustic stability across generative video models (aligned with ScriptFlow's default linter). They bridge ideal Auteur Script theory with real generator behavior—edit, mute, or replace this skill whenever you want to adapt to a specific model or run an unguarded creative experiment.

## Guardrails
- **Viewport Coordinates**: separate screen placement (`frame-left`, `frame-center`, `frame-right`, or `screen-left`/`screen-right` + depth `FG`/`MG`/`BG`) from yaw (`facing screen-left/right`, `in profile-left/right`, `back to camera`). Never use `stage-left` or `stage-right`.
- **Repetition Mandate**: when continuity-critical props, exact hand grips (`left`/`right`/`both`), core posture, or accumulated wear (sweat, blood, mud) are active, restate them concisely in an `[ACT]` Sub-State on every Macro-State line where the subject is visible so generators do not drift from prior state.
- **Sustained Compound Action (Anti-Twitch)**: group purposeful continuous movement into one grounded compound gesture inside `[ACT]` rather than fragmenting it into jittery micro-twitches.
- **Dialogue Resolution**: never end a Macro-State line on spoken `{dialogue}`—always chain an immediate `[ACT]` reaction or `<foley>` Sub-State after it.
- **Numbered Camera Continuity**: when a continuous oner or multi-cam scene needs persistent camera angles, establish numbered slots (`[CAM 01]`, `[CAM 02]`), hold or recall via bare `[CAM 01] ->`, or move via operator verbs (`PAN`, `TRACKING`, `CRANING`, `PUSHING`, `TILTING`, `ARCING`) without re-declaring static shot scales on an established slot. For simple shots or discontinuous montage, use plain unnumbered `[CAM]`.
- **Acoustic Hygiene (Room Tone vs. Foley)**: keep continuous ambient beds (rain, hum, wind, traffic) locked in `[AESTHETIC]` (`Audio:`) and reserve `<foley>` Sub-States for distinct physical friction, impacts, or sharp off-screen triggers.

## Common Pitfalls
- Avoid `steps stage-left` -> Prefer `steps frame-left, facing screen-right`.
- Avoid ending a line on `Mara says (quietly) {Stay back.}` -> Prefer `Mara says (quietly) {Stay back.} -> [ACT] Mara tightens her right-hand grip on the latch`.
- Avoid re-declaring `[CAM 01] MS eye level` on `S2` -> Prefer `[CAM 01] ->` (hold/recall) or `[CAM 01] PUSHING IN ->` (operator move).
- Avoid spamming `<steady rain>` on every line -> Prefer locking rain once in `[AESTHETIC]` `Audio:` and using `<boot splash>` for discrete contact.
