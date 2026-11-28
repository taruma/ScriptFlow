# Execution Directing Craft

Deep directing guidance for writing and refining `[EXECUTION]` Macro-States—focused on clean `[ACT]` composition, shot-scale performance calibration, motivated 180-degree axis crossings, and Sub-State rhythm without loading whole-scene drafting examples.

## Rules & Decision Guide
- **Clean `[ACT]` Scope**: Structure action Sub-States as `Subject + Action + Physical Impact + Prop/Environmental Reaction`. Only state viewport position or depth (`FG`/`MG`/`BG`) inside `[ACT]` when a subject enters, moves, or changes mark—do not spam static coordinates on every line when marks have not changed (use `spatial_fences` `[BLOCK]` for 3+ subjects or mark swaps).
- **Shot-Scale Performance Calibration**: Match physical direction to what the lens actually reads. In **Close-Ups (`CU`/`MCU`)**, direct micro-expressions, gaze shifts, jaw tension, swallowing, and breath; in **Wide Shots (`WS`/`EWS`)**, direct posture, silhouette, physical distance, and weight shifts.
- **Motivated 180-Degree Axis Crossings**: Stay on one side of the line of action between interacting subjects unless explicitly motivated by (1) a visible arcing or tracking camera move, (2) a neutral head-on buffer shot (`POV` or frontal `CU`), or (3) a character physically crossing the space.
- **Sub-State Ordering & Pacing Contrast**: Order Sub-States by cause-and-effect or cinematic emphasis (`[CAM] -> [ACT] -> {dialogue} -> [ACT]`, action-driven camera shifts, or atmospheric lead-ins). Vary line density deliberately—pair fuller compound chains with crisp 2-Sub-State punches to build editorial rhythm.

## Canonical Example
```text
[CAM 01] PUSHING IN -> [ACT] Mara slides the brass key across the wet table with her right fingertips, knuckles brushing the spilled coffee -> <brass key scraping wood> -> Mara says (low) {Take the alley.} -> [ACT] Devon's eyes flick to the window as headlights sweep across his jaw
[CAM 02] CU on Devon, eye level -> [ACT] Devon swallows hard, jaw tightening as he lowers his right palm over the key
```

## Common Pitfalls
- Avoid repeating static `frame-left MG` coordinates inside every `[ACT]` when nobody moved -> Prefer stating position only on entry, movement, or mark changes.
- Avoid directing invisible eye twitches in a `WS` or broad room posture in a `CU` -> Prefer matching performance detail to the active shot scale.
- Avoid crossing the 180-degree axis on an unmotivated cut -> Prefer an arcing camera move, neutral frontal buffer, or physical re-blocking.
