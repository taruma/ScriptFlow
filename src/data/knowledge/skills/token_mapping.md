# Aesthetic Shorthand Token Mapping

A lightweight writing shorthand for structured recall from `[AESTHETIC]`—simplifying downstream lines while trusting the model's reasoning to link each unique token back to its declared description.

## When to Use (and When to Skip)
- **Use ONLY for Back-and-Forth / Non-Linear Recall**: Deploy `Description -> TOKEN` only when a script cuts back and forth or revisits an earlier location, wardrobe, or hero prop later in the scene (parallel cross-cuts, non-linear montages, recurring callbacks).
- **Skip for Single-Location / Single-Look Scenes**: One room and one outfit are already locked once in `[AESTHETIC]`—never add `-> LOC01` when there is only one location.
- **Skip for Linear One-Way Progressions**: If a scene visits 3 locations in sequence and never returns to an earlier one, do not register them as `[AESTHETIC]` tokens—keep `[AESTHETIC]` to scene-wide invariants (or omit changing rows) and describe each shot's setting inline in `[EXECUTION]`.

## Naming & Declaration Rules
- **Mnemonic 3–4 Character Shorthands Preferred**: Prefer short, unique 3–4 character uppercase mnemonic codes without numbers whenever items have clear identities (`LAX`, `PRT`, `SUB`, `ALEY`, `BRF`)—they read cleanly at a glance. Use numbered suffixes (`MARA01`/`MARA02`, `WR01`/`WR02`, `SB01`/`SB02`) mainly when cycling through sequential variants of the same category (such as wardrobe swaps or storyboard panels).
- **Canonical `[AESTHETIC]` Syntax**: Declare every token inside `[AESTHETIC]` `Category: Value` rows using `Description -> TOKEN` (token characters: `A-Z`, `0-9`, `_`, `-`). Separate multiple mappings on the same row with `;`, and use `,` (never `;`) inside each description so the parser splits entries cleanly.
- **Optional Visual Reference Anchor**: Attach `(reference: @imageX)` right after the token when binding an image reference (`crimson basement room -> BSMT (reference: @image3)`), following `image_reference`'s Declare-Once rule.
- **Register Once, Reuse Cleanly**: Never invent undeclared tokens in `[OPENING]` or `[EXECUTION]`. Reference the bare token downstream (`at LAX`, `in WR02`, `BRF on the counter`) without re-typing its full lookbook description.

## Pattern Micro-Examples
- **Multi-location recall row in `[AESTHETIC]`**: `Location: fluorescent airport terminal gate -> LAX (reference: @image3); rain-slick container port pier -> PRT`
- **Cycling wardrobe variants in `[AESTHETIC]`**: `Wardrobe: Mara in rumpled grey trench coat -> WR01; Mara in soaked black turtleneck -> WR02`
- **Clean downstream recall in `[EXECUTION]`**: `[CAM] MCU at PRT -> [ACT] Mara in WR02 sets the brass briefcase on the wet bollard`

## Common Pitfalls
- Avoid adding `-> LOC01` in a single-location scene or linear one-way montage -> Prefer plain `[AESTHETIC]` for one location, or inline `[EXECUTION]` descriptions for one-way linear locations.
- Avoid inventing undeclared tokens in `[EXECUTION]` -> Prefer registering every `Description -> TOKEN` in `[AESTHETIC]` first.
- Avoid using `;` inside a token's description -> Prefer commas inside `Description` and `;` only between separate `Description -> TOKEN` entries.
- Avoid repeating the full `[AESTHETIC]` description next to the token downstream -> Prefer calling the bare token (`at PRT`, `in WR02`) so lines stay lean.
