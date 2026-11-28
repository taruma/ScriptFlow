# Video References & Continuation

Governs how `@videoX` references are used in Phase 1 Staging—separating **general video references** (motion, camera rhythm, lighting, or choreography) from **explicit clip continuations** (`[CONTINUITY PROTOCOL]`), while keeping `@video` handles out of `[EXECUTION]`.

## Mode 1: General Video Reference (Non-Continuation)
Use when `@videoX` is attached for camera movement, choreography, lighting, pacing, or audio feel—**not** to extend the clip:
- **Do Not Add `[CONTINUITY PROTOCOL]`**: Treat the script as a standard scene rather than a clip extension.
- **Declare Once & Steer Explicitly**: Place `@video1` once in the Phase 1 Staging block where it contextually fits (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, or `[REFERENCES]`), with a short steering note specifying *only* what to borrow (`follow the handheld tracking rhythm of @video1 only, ignore its characters and location`).
- **Keep `[EXECUTION]` Clean**: Never leak `@videoX` into `[EXECUTION]`.

## Mode 2: Clip Continuation / Extension
Use **only** when the user explicitly asks to continue or extend `@video1` into a next part:
- **Continuation Scaffold**: `[INTENT]` → `[CONTINUITY PROTOCOL]` → `[AESTHETIC]` *(reduced)* → `[OPENING]` → `[EXECUTION]`.
- **`[INTENT]`**: Declare directly that this script continues `@video1` (e.g., `Create a seamless continuation of @video1 featuring ...`).
- **`[CONTINUITY PROTOCOL]`**: Replaces or supplements `[LOGIC]` before `[OPENING]`. Lock unbroken inheritance from the **final frame of `@video1`**—lighting angle, wardrobe wear/stains, weather/wind vectors, established camera setups (`CAM 01`, `CAM 02`), and match-on-action rules.
- **`[AESTHETIC]` (Reduced)**: Keep concise to active categories or newly introduced lookbook deltas (new location zone, shifting practical light, new wardrobe damage) rather than restating everything locked in `@video1`.
- **`[OPENING]` (Ground Truth Boundary Frame)**: Treat the **actual rendered final frame of `@video1`** as ground truth (even if an earlier draft differed). Frame `[OPENING]` like a photograph of that exact terminal moment—matching framing, placement, hand grips, wear, and carry-over kinetic energy.
- **`[EXECUTION]`**: Resume momentum immediately from `[OPENING]` with zero black frame or jump cut—start `S1` with `[CAM 01] ->` or an operator move directly out of `[OPENING]`, or cut cleanly to another established camera setup. Never leak `@video1` into `[EXECUTION]`.

## Pattern Micro-Examples
- **Non-continuation motion ref (`[AESTHETIC]` or `[LOGIC]`)**: `Follow the whip-pan camera rhythm of @video1 only; ignore its characters and setting.`
- **Continuation header (`[CONTINUITY PROTOCOL]`)**: `Maintain exact spatial, lighting, and wardrobe continuity from the final frame of @video1, preserving the eastbound wind vector and mud on Mara's left sleeve.`

## Common Pitfalls
- Avoid adding `[CONTINUITY PROTOCOL]` whenever any `@video1` is attached -> Prefer using Mode 1 (general reference + steering) unless the user explicitly asks to continue or extend the clip.
- Avoid copying an outdated Part 1 script when `@video1` rendered differently -> Prefer treating the actual final frame of `@video1` as ground truth in `[OPENING]`.
- Avoid repeating `@video1` inside `[EXECUTION]` -> Prefer binding `@video1` in `[INTENT]` / `[CONTINUITY PROTOCOL]` only.
