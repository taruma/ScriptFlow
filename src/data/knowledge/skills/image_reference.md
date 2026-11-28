# Image & Asset References

Governs how `@imageX` (and optional `@audioX` voice) references are assigned and steered in Phase 1 Staging—treating bindings like variable assignments declared once where they contextually belong, never repeated across Macro-Blocks or leaked into `[EXECUTION]`.

## Core Mental Model: Open Roles, Variable Assignment & Context Steering
- **Any Visual or Structural Role**: `@imageX` is not limited to characters—it can anchor cast, locations, lighting, wardrobe, color palette, props, creatures, textures, off-screen staging maps/floor plans, or composition sketches.
- **Assign Unique Labels for Downstream Use**: Treat `@image1 as Mara` like assigning a variable. Any referenced subject called in `[EXECUTION]` (character, creature, hero prop, or named location) must have a unique canonical name—then call only that name downstream.
- **Steer Conflicting Context Explicitly**: Video models read the entire reference image. Whenever an image carries extra context that conflicts with the scene (such as a bedroom selfie for a scene in another room, or a sketch that should never appear on screen), add a short steering qualifier (`face only, ignore bedroom background`, `off-screen floor plan only`, `reference for character size: @image2`, `lighting mood only`). Follow `production_guardrails` for headshot-vs-costumed-sheet wardrobe defaults.
- **Keep `@audioX` Lightweight**: Voice samples rarely need extra structure—attach `(voice: @audio1)` beside a character binding when provided, or cite `@audio1` in `[AESTHETIC]` `Audio:` for a sound reference.

## Flexible Placement & Declare-Once Rule
- **Place Each `@ref` Where It Contextually Fits**:
  - **`[INTENT]`**: Primary cast (`featuring @image1 as Mara and @image2 as Devon`) or a hero setting/prop (`trapped inside the red room (@image3)`).
  - **`[LOGIC]`**: Off-screen staging maps, floor-plan diagrams, or blocking sketches (`Follow the room layout in @image4 without showing the diagram on screen.`).
  - **`[AESTHETIC]`**: Location, lighting, palette, wardrobe, scale, texture, or prop lookbook references (`Location: crimson-walled basement room (reference: @image3)`, `Lighting: ... (reference: @image4)`, `Wardrobe: ... (reference for character size: @image2)`).
  - **Dedicated Staging Block**: Insert any contextual Staging Macro-Block (`[REFERENCES]`, `[CHARACTERS]`, etc.) before `[AESTHETIC]`/`[OPENING]` when 4+ assets or detailed steering notes would crowd `[INTENT]`.
  - **Storyboard & Shot-List Sketches (`[STORYBOARD]`)**: For per-shot framing sketches or multi-panel storyboard sheets, map each `@imageX` (or panel) to a named camera setup (`CAM 01`, `CAM 02`, …)—or shorthand tokens (`SB01`, `SB02` via `token_mapping`) in unnumbered montages—with an explicit steering note (`framing guide only, do not render sketch lines`), then call `[CAM 01]` / `[CAM 02]` cleanly in `[EXECUTION]`.
- **Declare Once, Never Repeat Across Blocks**: Declare each `@ref` **once** in Phase 1 Staging and never repeat it across other Macro-Blocks unless the user explicitly asks. Never leak `@` tokens into `[EXECUTION]`.
- **Handles, Cardinality & Unused Assets**: Preserve exact user-supplied handles (`@image1`, `@audio1`), keep 1 role per asset (1-person image = 1 character), and list unused Brief uploads under `[UNUSED MATERIALS]`.

## Pattern Micro-Examples
- **Inline in `[INTENT]`**: `Create a late-night thriller featuring @image1 as Mara (voice: @audio1) trapped inside the red room (@image3).`
- **Off-screen map in `[LOGIC]`**: `Follow the corridor layout and sightlines from @image4 as an off-screen staging map.`
- **Lookbook ref in `[AESTHETIC]`**: `Lighting: dim amber practicals (reference: @image5)`
- **Storyboard to camera slots (`[STORYBOARD]`)**: `CAM 01 follows @image3; CAM 02 follows @image4 (framing guide only, do not render sketch lines).`
- **Dedicated block with steering**:
```text
[REFERENCES]
@image1 as Mara: face only, ignore bedroom background.
@image2 as Devon: match full costume and posture.
```
- **Unused assets**: `[UNUSED MATERIALS]` → `@image6: not used in this scene.`

## Common Pitfalls
- Avoid repeating `@image1` across `[INTENT]`, `[LOGIC]`, and `[AESTHETIC]` -> Prefer declaring each `@ref` once where it contextually belongs and using its canonical name elsewhere.
- Avoid leaking `@image1` into `[EXECUTION]` -> Prefer calling the assigned canonical name `Mara` downstream.
- Avoid dropping a busy photo or off-screen sketch without steering -> Prefer adding a concise qualifier (`face only, ignore background`, `off-screen floor plan only`).
- Avoid ignoring extra Brief uploads or renaming handles -> Prefer listing inactive handles under `[UNUSED MATERIALS]` and preserving exact user handles.
