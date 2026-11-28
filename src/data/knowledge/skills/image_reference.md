# Image & Asset References

Governs how `@imageX` (and optional `@audioX` voice) references are assigned and steered in Phase 1 Staging—treating bindings like variable assignments so downstream blocks stay clean and free of leaked `@` handles.

## Core Mental Model: Variable Assignment & Context Steering
- **Assign Unique Labels for Downstream Use**: Treat `@image1 as Mara` like assigning a variable. Any referenced subject that will be called in `[EXECUTION]` (character, creature, hero prop, or named location) must have a unique canonical name—then use only that name in `[OPENING]` and `[EXECUTION]`.
- **Steer Conflicting Context Explicitly**: Video models read the entire reference image. Whenever an image contains extra context that conflicts with the scene (such as a bedroom selfie for a scene set in a different room), add a concise steering qualifier (`face only, ignore bedroom background`, `reference for character size: @image2`, `lighting mood only`). Follow `production_guardrails` for headshot-vs-costumed-sheet wardrobe defaults.
- **Keep `@audioX` Lightweight**: Voice samples rarely need special structure—attach `(voice: @audio1)` beside the character assignment when provided, or cite `@audio1` in `[AESTHETIC]` `Audio:` for a sound reference.

## Placement Options (Choose by Complexity)
- **Inline in `[INTENT]` (1–3 simple references)**: Best for primary cast (`featuring @image1 as Mara and @image2 as Devon`) or a hero setting/prop (`trapped inside the red room (@image3)`). Easy to read and swap.
- **Inline in `[AESTHETIC]` (Token-lean lookbook references)**: Best for locations, lighting, palette, scale, or visual mood that do not need to clutter `[INTENT]`:
  - `Location: crimson-walled basement room (reference: @image3)`
  - `Lighting: dim amber practicals (reference: @image4)`
  - `Wardrobe: Mara in damp charcoal wool (reference for character size: @image2)`
- **Dedicated Staging Block (4+ assets or complex steering rules)**: Insert a contextual Staging Macro-Block (such as `[REFERENCES]` or `[CHARACTERS]`) before `[AESTHETIC]` and `[OPENING]` when multiple assets or explicit steering notes would overcrowd `[INTENT]`.
- **Isolation, Handles & Unused Assets**: Never leak `@` tokens into `[EXECUTION]`. Preserve exact user-supplied handles (`@image1`, `@audio1`) without renaming them, keep 1 role per asset (1-person image = 1 character), and list unused Brief uploads under `[UNUSED MATERIALS]`.

## Pattern Micro-Examples
- **Inline in `[INTENT]`**: `Create a late-night thriller featuring @image1 as Mara (voice: @audio1) trapped inside the red room (@image3).`
- **Inline in `[AESTHETIC]`**: `Location: crimson-walled basement room (reference: @image3)`
- **Dedicated block with context steering**:
```text
[REFERENCES]
@image1 as Mara: face only, ignore bedroom background.
@image2 as Devon: match full costume and posture.
@image3 as the brass compass: weathered heirloom with cracked glass.
```
- **Unused assets**: `[UNUSED MATERIALS]` → `@image4: not used in this scene.`

## Common Pitfalls
- Avoid leaking `@image1` into `[EXECUTION]` -> Prefer assigning a unique canonical name in Phase 1 Staging and calling `Mara` downstream.
- Avoid dropping a selfie or busy photo without steering when the scene setting differs -> Prefer adding a short qualifier (`face only, ignore background`) so unwanted setting details do not bleed in.
- Avoid ignoring extra Brief uploads -> Prefer listing inactive handles under `[UNUSED MATERIALS]`.
- Avoid renaming user handles (`@image2` -> `@image1`) -> Prefer preserving exact user handles.
