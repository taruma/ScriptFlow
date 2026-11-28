# Spatial Fences & Sub-State Extensions

Opt-in inline Sub-State extensions for complex multi-subject blocking, boundary clamping, dynamic in-shot lighting, and isolated Tier-2 precision dimensions—never boilerplate on routine lines.

## Opt-In Restraint & Placement
- Keep normal 1–2 subject lines lean with the Core Triad (`[CAM]`, `[ACT]`, `{dialogue}`, `<foley>`). Deploy these Sub-State extensions only when a specific spatial, boundary, lighting, or non-acting dimension needs isolated precision.
- Honor the Single-Dimension Law: keep each Sub-State focused on one dimension separated by `->`, placed at the point in the line where it takes effect.

## Tier-1 Spatial, Boundary & Light Extensions
- **`[BLOCK]`** (inline Sub-State right after `[CAM]`, never a standalone Macro-Block): deploy for 3+ subjects, group re-staging, or mark swaps. Lock viewport position + depth + yaw cleanly (`Subject frame-left FG facing screen-right; ...`), never `stage-left`/`stage-right`. Never repeat `[BLOCK]` on unchanged lines.
- **`[STATE IN]` / `[STATE OUT]`** (leading / trailing boundary Sub-States): clamp tricky mid-motion entries, complex prop hand-offs, or exact terminal poses before a cut when state inheritance alone is ambiguous. Skip on routine lines.
- **`[LIGHT]`** (dynamic in-shot lighting Sub-State): direct live illumination changes during the shot (patrol strobes, muzzle flash, opening shutter, flashlight sweep, power cut). Never repeat static `[AESTHETIC]` `Lighting:`.

## Tier-2 Precision Sub-State Extensions
Deploy strictly opt-in when isolated control over an extra dimension is needed:
- **Optical & Editorial**:
  - `[FOCUS]`: rack focus or depth-of-field pull between foreground and background planes.
  - `[SPEED]`: deliberate speed ramp (e.g., momentary slow-motion impact or return to real-time).
  - `[TRANS]`: intentional optical, whip-pan, or match-cut transition bridging Macro-States (placed at the tail of the line).
- **World & Physical**:
  - `[PROP]`: isolated hero object state or mechanical reaction.
  - `[ENV]`: dynamic environmental shift (gust, door slam, debris fall, rising fog).
  - `[CROWD]`: background group choreography or directional flow.
  - `[VFX]`: physicalized visual effects integrated into scene lighting.

## Pattern Micro-Examples
- **Multi-subject `[BLOCK]` right after `[CAM]`**: `[CAM 01] WS across the diner -> [BLOCK] Miller frame-left FG facing screen-right; Park frame-left BG facing screen-right; Ray frame-right MG facing screen-left -> [ACT] Ray slides the folder across the counter`
- **Boundary clamping with `[STATE IN]` / `[STATE OUT]`**: `[CAM 02] MS -> [STATE IN] Mara kneeling beside the crate, left hand bracing the lid -> [ACT] Mara pries the latch free with her right hand and lifts the lid -> [STATE OUT] Mara crouched behind the open lid, right hand gripping the flare`
- **Dynamic `[LIGHT]` + `[FOCUS]`**: `[CAM 01] -> [LIGHT] red patrol strobe sweeps across the blinds -> [FOCUS] racks from the door handle in FG to Mara's eyes in BG -> [ACT] Mara freezes mid-step`
- **`[SPEED]` + `[TRANS]` bridge**: `[CAM 01] TRACKING -> [SPEED] ramps to half-speed as glass shatters -> [ACT] Vance shields his face with his left forearm -> [TRANS] whip-pan right into dark corridor`

## Common Pitfalls
- Avoid writing `[BLOCK]` as a standalone Macro-Block header -> Prefer chaining `[BLOCK]` inline right after `[CAM]`.
- Avoid repeating `[BLOCK]` on every line when nobody changed marks -> Prefer emitting `[BLOCK]` only on entry, 3+ subject staging, or mark swaps.
- Avoid repeating static `[AESTHETIC]` lighting in `[LIGHT]` -> Prefer reserving `[LIGHT]` strictly for dynamic in-shot illumination changes.
- Avoid slapping `[STATE IN]`/`[STATE OUT]` onto routine lines -> Prefer relying on state inheritance and clamping only ambiguous entries, hand-offs, or pre-cut poses.
- Avoid folding rack focus, speed ramps, or lighting changes into `[ACT]` -> Prefer isolating them into `[FOCUS]`, `[SPEED]`, or `[LIGHT]` Sub-States when precision control is needed.
