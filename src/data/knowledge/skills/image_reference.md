# Image & Asset References

Governs how `@image`, `@actor`, and `@audio` references are bound in Phase 1 Staging across characters, locations, props, and visual style—keeping downstream blocks clean and free of leaked `@` handles.

## Reference Roles & Binding Rules
- **Declare an Explicit Role Per Asset**: Bind every active reference handle to one clear role in Phase 1 Staging:
  - **Character / Cast**: `@image1 as Mara` or `@image1 as Mara (voice: @audio1)` (and `@actor1` when supplied). Follow `production_guardrails` for headshot-vs-costumed-sheet wardrobe defaults.
  - **Location / Set**: `@image2 as the rain-streaked diner` — lock the space in Staging, then refer to it by name (or a declared `LOC##` token via `token_mapping`) downstream.
  - **Prop / Creature**: `@image3 as the brass compass` — lock object or creature identity in Staging, then refer to it by canonical name downstream.
  - **Style / Lighting / Palette Only**: `@image4 for dusk lighting and color palette only` — state explicitly which visual attribute to borrow so the reference image's subject or composition is not copied into the scene.
- **Placement Threshold**:
  - **1–3 simple references**: Bind inline inside the `[INTENT]` paragraph.
  - **4+ references or mixed roles**: Place a dedicated `[REFERENCES]` (or `[CHARACTERS]`) Macro-Block before `[AESTHETIC]` and `[OPENING]`.
- **Downstream Isolation & Unused Assets**: Once bound in Phase 1 Staging, refer exclusively to canonical names in `[AESTHETIC]`, `[OPENING]`, and `[EXECUTION]`—never leak `@` tokens into `[EXECUTION]`. If uploaded Brief assets are not used in the scene, list them under `[UNUSED MATERIALS]` so they are not hallucinated into the shot.
- **Handle & Cardinality Integrity**: Preserve exact user-supplied handles (`@image1`, `@actor1`, `@audio1`) without renaming them. Assign one role per asset and respect cardinality (a single-person image represents one character; use group images only for groups).

## Pattern Micro-Examples
- **Inline in `[INTENT]` (1–3 refs)**: `Create a late-night thriller featuring @image1 as Mara (voice: @audio1) inside @image2 as a rain-streaked diner, using @image3 for sodium-vapor lighting mood only.`
- **Dedicated `[REFERENCES]` block (4+ or mixed roles)**:
```text
[REFERENCES]
@image1 as Mara (voice: @audio1): weary courier in her 30s.
@image2 as Devon: nervous night clerk.
@image3 as the brass compass: weathered heirloom with a cracked glass face.
@image4 for cool nocturnal lighting and film grain only.
```
- **Unused assets**: `[UNUSED MATERIALS]` → `@image5: not used in this scene.`

## Common Pitfalls
- Avoid repeating `@image1` inside `[AESTHETIC]`, `[OPENING]`, or `[EXECUTION]` -> Prefer binding once in `[INTENT]` or `[REFERENCES]` and using the canonical name `Mara` downstream.
- Avoid binding a style/lighting reference without saying `"for lighting/palette only"` -> Prefer naming the borrowed visual attribute so the reference's subject does not leak into the scene.
- Avoid ignoring extra Brief uploads -> Prefer listing inactive handles under `[UNUSED MATERIALS]`.
- Avoid renaming user handles (`@actor1` -> `@image1`) -> Prefer preserving the exact handle supplied by the user.
