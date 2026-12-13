# Image & Asset References

Governs how `@imageX` (and non-continuation `@audioX`) references are labeled, steered, and placed in Phase 1 Staging so bindings stay unambiguous without bloating simple scenes or locking camera angles.

## Core Mental Model: Labeled Variables & Targeted Steering
- **Assign Collision-Free Labels**: Give every `@ref` a distinct Proper-Noun-style label (`Mara`, `Opening Frame`, `Courtyard Set`, `Jacket Sheet`, `Prior Clip Audio`) that will not collide with ordinary prose nouns (`courtyard`, `jacket`, `audio`), and use that exact canonical label downstream.
- **Cast vs. Location Steering Asymmetry**:
  - **Clean cast portraits**: Keep bindings light (`@image1 as Mara`). On neutral/clean-backdrop portraits, models naturally apply `[AESTHETIC]` `Wardrobe:` changes without noisy wardrobe-ignore notes; add short angle/pose freedom (`re-angle and re-pose freely`) only when framing or posture shifts sharply from the portrait.
  - **Locations, sets & cutouts (Always Steer Explicitly)**: Location images carry strong sky, lighting, and perspective lock, and wardrobe cutouts carry studio backdrops/poses. Explicitly state what to keep and what to discard (`architecture and stone floor only; ignore overcast sky, re-angle freely`, `coat and badge detail only; ignore reference framing and pose`).
- **Keep `@audioX` Lightweight**: Attach `(voice: @audio1)` beside a character binding or declare a labeled ref steering cadence and environmental acoustics while ignoring prior dialogue. If `@image` + `@audio` bridge an adjacent clip, also load [scene-continuation.md](./scene-continuation.md).

## Placement & Declare-Once Isolation
- **Inline in `[INTENT]` by Default (Any Count)**: Keep any number of clean cast and role bindings inline inside `[INTENT]` (`featuring @image1 as Mara, @image2 as Devon, and @image3 as Soren inside @image4 as Atrium (architecture only, re-angle freely)`), or inline in `[LOGIC]` for floor plans and `[AESTHETIC]` for single-use department/prop refs (`Props: worn plastic ID keycard -> KEY1 (reference: @KEYCARD)`—keeping that prop out of `Wardrobe:` so it is not described twice).
- **Use `[REFERENCES]` Only for Explicit Request or Multi-Asset Selective Steering**: Do **not** create `[REFERENCES]` purely due to asset count. Open `[REFERENCES]` only when the user asks for it (or the script already has one), **or** when multiple assets need dense per-asset `only / ignore ...` exclusions (outfit cutouts, boundary frames, audio cadence refs) that would crowd `[INTENT]` into a technical list.
- **Storyboard & Declare-Once**: Map framing sketches in `[STORYBOARD]` (`CAM 01 follows @image3; ... (framing guide only, do not render sketch lines)`), preserve exact handles (`@image1`, `@audio1`, `@KEYCARD`), park unused uploads in `[UNUSED MATERIALS]`, and **never** cite `@` tokens in `[EXECUTION]`.

## Pattern Micro-Examples
- **Inline in `[INTENT]` (default even for 3+ refs)**: `Create a tense foyer arrival featuring @image1 as Mara, @image2 as Devon, and @image3 as Soren inside @image4 as Civic Atrium (stone lobby geometry only; ignore overcast daylight, re-angle freely).`
- **Multi-asset `[REFERENCES]` (selective-steering trigger)**:
```text
[REFERENCES]
@image1 as Mara
@image3 as Courtyard Set: brick wall and archway only (ignore noon shadow, re-angle freely).
@image4 as Jacket Sheet: canvas coat and collar detail only (ignore reference framing and pose).
@audio1 as Voice Ref: calm vocal cadence only (ignore prior dialogue).
```
- **Single-use inline prop (`[AESTHETIC]`)**: `Props: worn laminated ID badge -> ID01 (reference: @BADGE)`

## Common Pitfalls
- Avoid spawning `[REFERENCES]` for ordinary multi-cast scenes when inline `[INTENT]` reads cleanly -> Reserve `[REFERENCES]` for explicit requests or dense multi-asset `only / ignore` steering.
- Avoid leaving location/set `@imageX` refs unsteered -> State explicitly what to keep and discard (`geometry only; ignore lighting, re-angle freely`) so lighting and angle do not copy-paste.
- Avoid duplicating a tokenized prop across both `Wardrobe:` and `Props:` or declaring its `@ref` twice -> Declare once in `Props:` (or `[REFERENCES]`) and call its token downstream.
- Avoid generic lowercase labels (`lobby`, `coat`, `audio`) or leaking `@ref` into `[EXECUTION]` -> Use collision-free Proper-Noun labels and canonical names/tokens downstream.
