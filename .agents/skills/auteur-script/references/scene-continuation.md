# Scene Continuation & Stitch Buffers

Governs any blueprint that extends after, precedes, or bridges an adjacent clip—whether anchored by `@videoX` or by an extracted boundary `@imageX` still frame paired with ground-truth `@audioX`—while keeping `[CONTINUITY PROTOCOL]` strictly off non-continuation style or blockout references.

## Mode 1: Forward Video Extension (After `@videoX`)
Use when explicitly continuing directly after the rendered final frame of `@video1`:
- **Minimalist Scaffold**: `[INTENT]` → `[CONTINUITY PROTOCOL]` → `[EXECUTION]` *(add delta-only `[AESTHETIC]` only when entering a new space, lighting shift, or wardrobe/prop change)*.
- **Omit `[OPENING]` by Default**: Let `@video1`'s final pixels anchor `S1` (`[CAM 01] ->` or an operator move directly out of the end posture) unless Part 2 opens on a hard cut to a new setup or room.
- **`[CONTINUITY PROTOCOL]`**: Inherit exact lighting angle, weather/wind vector, wardrobe wear, hand grips, and established `[CAM XX]` slots from `@video1`'s terminal frame. Never leak `@videoX` into `[EXECUTION]`.

## Mode 2: Boundary Image + Ground-Truth Audio Continuation
Use when bridging from an extracted end-frame `@imageX` (`starting frame composition only`) paired with ground-truth `@audioX` (`vocal cadence and room/environmental acoustics only; ignore prior dialogue`) instead of extending `@video1`:
- **Keep `[AESTHETIC]` & `[OPENING]` Mandatory**: Without a live `@video` motion stream, restating full `[AESTHETIC]` prevents world drift across new camera cuts, and `[OPENING]` locks the boundary starting frame before cutting away.
- **Cut Freely to New Angles**: Use separate `[CAM 02]`/`[CAM 03]` setups after `S1`, naming what leaves the frame so new shots do not snap back to `@imageX` (load [execution-craft.md](./execution-craft.md)).

## Mode 3: Prequel / Lead-In (Into First Frame)
Use when generating footage *before* an existing `@video1` clip or target opening `@imageX` frame:
- **Prequel Scaffold**: `[INTENT]` → `[CONTINUITY PROTOCOL]` → `[AESTHETIC]` → `[OPENING]` *(required)* → `[EXECUTION]`.
- **Target Boundary Convergence**: Anchor the new opening shot in `[OPENING]`, lock the target ending marks inside `[CONTINUITY PROTOCOL]`, and spend the final 1–2 lines landing subjects onto the exact screen-left/screen-right positions, posture, and hand states of the target opening frame.

## Multi-Cam Stitch Buffers & Diegetic Convergence
- **Opening & Closing Edit Buffers**: Because separate clips cannot guarantee frame-exact alignment at frame `0` or the final frame, open multi-cam parts with a short settle/hold line (`S1`) before key movement or speech, and end on a clean breathing hold or wide `(O.S.)` buffer line for clean post-cutting.
- **No Meta-Phrasing in `[EXECUTION]`**: Keep cross-clip convergence instructions inside `[CONTINUITY PROTOCOL]`; write only concrete observable geometry (`Elena stands frame-left by the railing; Devon stops frame-right on the path`) in `[EXECUTION]`.

## Canonical Examples
- **Boundary Image + Ground-Truth Audio setup**:
```text
[REFERENCES]
@image1 as Elena
@image2 as Devon
@image3 as Opening Bridge Frame: starting frame composition only.
@audio1 as Prior Clip Audio: vocal cadence and ambient room tone only (ignore prior dialogue).
```
- **Target boundary convergence line (`[EXECUTION]`)**:
```text
[CAM 01] -> [ACT] Devon steps frame-right beside the doorway and halts with bare hands at his sides, while Elena stays frame-left near the counter with both hands in her pockets -> <low hallway hum>
```

## Common Pitfalls
- Avoid loading or writing `[CONTINUITY PROTOCOL]` for standalone style refs, choreography blockouts, or reverse-engineering `@video1` -> Use [video-reference.md](./video-reference.md) instead.
- Avoid dropping `[AESTHETIC]` or `[OPENING]` during Boundary Image + Audio continuation -> Without `@video1`, omitted staging specs cause lighting and set drift.
- Avoid starting mid-syllable or ending mid-sentence on multi-cam segments -> Add brief opening settle and closing hold buffer lines.
- Avoid meta-notes like `"matching the exact spacing from reference"` inside `[EXECUTION]` -> State concrete `frame-left` / `frame-right` marks directly.
