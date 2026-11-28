# Spatial Fences & Custom Sub-State Extensions

Opt-in inline Sub-State extensions—centered on `[BLOCK]`, `[ENV]`, `[VFX]`, and `[TRANS]`/`[EDIT]`, plus a user-confirmed framework for custom Sub-State tags—never boilerplate on routine lines.

## Inherited Execution Craft & Scope Lock
- **Single-Tag Scope Lock**: Loading this skill for one tag (such as `[BLOCK]`) does **not** authorize adding `[ENV]`, `[VFX]`, `[TRANS]`/`[EDIT]`, or any custom tag. Use only the exact extension(s) the moment genuinely demands; keep routine 1–2 subject lines lean with the Core Triad (`[CAM]`, `[ACT]`, `{dialogue}`, `<foley>`).
- **Inherited Writing Style (`execution_craft`)**: Write every extension in the same plain, punchy, observable present-tense style as `[ACT]`—concrete visual and physical cues only, never literary prose or hidden intent.
- **Simultaneous vs. Sequential (`->` = Next in Time)**: Follow `execution_craft`'s timing rule—keep simultaneous cues inside one Sub-State when they belong to the same dimension and moment, and chain with `->` to separate distinct dimensions (Single-Dimension Law) or sequential beats, placing each extension at the exact moment it takes effect.

## Primary Sub-State Extensions
- **`[BLOCK]`** *(inline Sub-State right after `[CAM]`, never a standalone Macro-Block)*: deploy for 3+ subjects, group re-staging, or mark swaps. Lock viewport position + depth + yaw cleanly (`Subject frame-left FG facing screen-right; ...`), never `stage-left`/`stage-right`. Never repeat `[BLOCK]` on unchanged lines.
- **`[ENV]`**: dynamic environmental or weather shift in the shot (gust slamming shutters, falling debris, rising fog, sudden rain burst). **Boundary**: static background anchors (e.g., `blurred blue desk in BG`) belong inside `[CAM]` framing, not `[ENV]`.
- **`[VFX]`**: physicalized visual effects integrated into scene lighting and surfaces (sparks, holographic glitch, shockwave distortion, ember drift).
- **`[TRANS]` / `[EDIT]`**: intentional optical, whip-pan, match-cut, or hard editorial transition bridging Macro-States (placed at the tail of the line).

## Custom Sub-State Tag Framework (User-Confirmed Only)
- **Open Syntax**: Any inline uppercase bracketed tag (`[TAG]`, using `A-Z`, `0-9`, spaces, `_`, or `-`) is valid inside `[EXECUTION]` as a custom Sub-State dimension—never as a standalone Macro-Block header.
- **User-Confirmation Gate (Never Auto-Invent)**: Do **not** invent or emit custom/extra Sub-State tags on your own. Only use a custom `[TAG]` when the user explicitly requests it or confirms it first (e.g., via `ask_question` when `[Ask First: ON]`, or in chat). When drafting or refining directly without confirmation, express the cue naturally inside the Core Triad (`[CAM]` / `[ACT]`) or Primary Extensions instead.
- **3-Check Fit Test** *(before proposing or adopting any custom tag)*:
  1. **Genuine Gap**: Does the cue fail to fit cleanly inside `[CAM]`, `[ACT]`, `{dialogue}`, `<foley>`, or the 4 Primary Extensions?
  2. **Single-Dimension Law**: Does the custom tag govern strictly **one** distinct observable dimension?
  3. **Consistent Scope**: Use one short, self-evident uppercase label consistently across the scene, placed at the exact point in the `->` chain where it takes effect, in the same plain present-tense style as `[ACT]`.

## Pattern Micro-Examples
- **Multi-subject `[BLOCK]`**: `[CAM 01] WS across the diner -> [BLOCK] Miller frame-left FG facing screen-right; Park frame-left BG facing screen-right; Ray frame-right MG facing screen-left -> [ACT] Ray slides the folder across the counter`
- **Dynamic `[ENV]` + `[VFX]`**: `[CAM 01] -> [ENV] heavy gust slams the alley door open and swirls wet leaves across the asphalt -> [VFX] blue electrical arc cracks from the overhead transformer, flashing across the puddle -> [ACT] Mara shields her face with her left forearm`
- **`[TRANS]` / `[EDIT]` bridge**: `[CAM 01] TRACKING -> [ACT] Vance vaults the hood and drops into a crouch -> [TRANS] whip-pan right into dark corridor`

## Common Pitfalls
- Avoid writing `[BLOCK]` or a custom `[TAG]` as a standalone Macro-Block header -> Prefer chaining it inline inside `[EXECUTION]` at the point it takes effect.
- Avoid repeating `[BLOCK]` on every line when nobody changed marks -> Prefer emitting `[BLOCK]` only on entry, 3+ subject staging, or mark swaps.
- Avoid using `[ENV]` for static background set dressing -> Prefer anchoring static background elements in `[CAM]` (`[CAM 02] CU on Robert, blurred blue desk in BG`) and reserving `[ENV]` for dynamic changes.
- Avoid auto-emitting unrequested extra tags just because this skill is loaded -> Prefer sticking strictly to the needed Primary tag or Core Triad unless the user explicitly requests or confirms a custom `[TAG]`.
- Avoid fragmenting simultaneous `[ENV]` or `[VFX]` details into micro-tags or literary prose -> Prefer keeping simultaneous cues in one plain, punchy Sub-State and using `->` only for sequential changes or distinct dimensions.
