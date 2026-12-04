# Video References & Continuation

Governs how `@videoX` references are used in Phase 1 Staging—separating **general video references**, **forward clip extensions** (after `@video1`), and **prequel lead-ins** (before `@video1`), while keeping `@video` handles out of `[EXECUTION]`.

## Mode 1: General Video Reference (Non-Continuation)
Use when `@videoX` is attached for camera movement, choreography, lighting, pacing, or audio feel—**not** to extend or precede the clip:
- **Do Not Add `[CONTINUITY PROTOCOL]`**: Treat the script as a standard scene rather than a clip continuation.
- **Declare Once & Steer Explicitly**: Place `@video1` once in the Phase 1 Staging block where it contextually fits (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, or `[REFERENCES]`), with a concise steering note specifying *only* what to borrow (`follow the handheld tracking rhythm of @video1 only, ignore its characters and setting`).
- **Keep `[EXECUTION]` Clean**: Never leak `@videoX` into `[EXECUTION]`.

## Mode 2: Forward Extension (Continuing After `@video1`)
Use when explicitly asked to continue or extend from the **final frame of `@video1`**:
- **Minimalist Scaffold**: `[INTENT]` → `[CONTINUITY PROTOCOL]` → `[EXECUTION]` *(add delta-only `[AESTHETIC]` only when new rooms, lighting shifts, or wardrobe/prop changes enter)*.
- **`[INTENT]`**: Declare directly that this script continues `@video1` (`Create a seamless continuation of @video1 featuring ...`).
- **`[CONTINUITY PROTOCOL]`**: Replaces or supplements `[LOGIC]`. Lock unbroken inheritance from `@video1`'s **actual rendered final frame** (Ground Truth Principle)—lighting angle, wardrobe wear, weather/wind vectors, established camera setups (`CAM 01`, `CAM 02`), and match-on-action.
- **`[OPENING]` Is Optional (Omit by Default)**: When `S1` resumes directly from `@video1`'s final frame, omit `[OPENING]`—the rendered pixels of `@video1` are a higher-fidelity anchor than prose and avoid text-vs-pixel conflict. Include `[OPENING]` only if Part 2 opens on a hard cut to a new angle/room or the user asks for it.
- **`[EXECUTION]`**: Resume momentum immediately on `S1` without a black frame or jump cut (`[CAM 01] ->` or an operator move directly out of `@video1`'s end state). Never leak `@video1` into `[EXECUTION]`.

## Mode 3: Prequel / Lead-In (Ending Into `@video1`'s First Frame)
Use when explicitly asked to generate footage **before** `@video1` that stitches into its opening frame:
- **Prequel Scaffold**: `[INTENT]` → `[CONTINUITY PROTOCOL]` → *(optional delta `[AESTHETIC]`)* → `[OPENING]` *(required)* → `[EXECUTION]`.
- **`[CONTINUITY PROTOCOL]`**: Lock the **target convergence boundary**—matching the exact lighting, wardrobe, camera angle, and subject positions of `@video1`'s **first rendered frame**.
- **`[OPENING]` (Required)**: Because the start of a prequel is new footage not present in `@video1`, anchor the new starting moment clearly in `[OPENING]`.
- **`[EXECUTION]`**: Build cleanly so the final Macro-State (`Sn`) lands directly on `@video1`'s exact first-frame posture, framing, and momentum.

## Pattern Micro-Examples
- **Mode 1 (Non-continuation motion ref)**: `Follow the whip-pan camera rhythm of @video1 only; ignore its characters and setting.`
- **Mode 2 (Forward `[CONTINUITY PROTOCOL]`)**: `Maintain unbroken continuity from the final frame of @video1, preserving the eastbound wind vector, overhead tungsten light, and Mara's right-hand grip on the letter.`
- **Mode 3 (Prequel `[CONTINUITY PROTOCOL]`)**: `Converge smoothly into the exact first frame of @video1, landing Mara frame-left facing screen-right with the brass key raised in her right hand under matching dusk window light.`

## Common Pitfalls
- Avoid adding `[CONTINUITY PROTOCOL]` whenever any `@video1` is attached -> Prefer Mode 1 (general reference + steering) unless the user asks to extend or precede the clip.
- Avoid restating unchanged `[AESTHETIC]` or forcing `[OPENING]` on a seamless forward extension -> Prefer `[INTENT]` → `[CONTINUITY PROTOCOL]` → `[EXECUTION]` so text does not conflict with `@video1`'s rendered final frame.
- Avoid forgetting `[OPENING]` on a prequel lead-in -> Prefer anchoring the new starting frame in `[OPENING]` and landing `Sn` on `@video1`'s first frame.
- Avoid repeating `@video1` inside `[EXECUTION]` -> Prefer keeping `@video1` strictly in Phase 1 Staging.
