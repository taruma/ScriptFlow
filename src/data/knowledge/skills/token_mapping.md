# Aesthetic Shorthand Token Mapping

A lightweight authoring shorthand for recalling competing `[AESTHETIC]` states cleanly—simplifying writing while keeping `[EXECUTION]` human-readable and trusting the model's reasoning to connect each unique token back to its declared description.

## When to Use (and When to Skip)
- **Core Trigger — 2+ Competing States + Back-and-Forth Recall**: Deploy `Description -> TOKEN` only when **any** `[AESTHETIC]` dimension (Location, Lighting/Palette, Wardrobe, Prop states, Audio) has **2+ competing visual or audio states** and `[EXECUTION]` jumps back and forth between them (parallel cross-cuts, flashbacks, non-linear montages).
- **Skip When 1 State Is Enough**: Single-location, single-outfit, or unchanging hero-prop scenes never need tokens—`[AESTHETIC]` already locks them once.
- **Skip for Linear One-Way Changes**: If locations change once in sequence without returning, or a prop/wardrobe changes linearly and stays changed (e.g., a briefcase gets splashed with paint and stays painted), handle it inline in `[EXECUTION]` or via normal physical continuity—not with tokens.

## Naming, Declaration & Readable Reuse
- **Alphanumeric `Letters + Digit` Identifiers**: Always combine **2–4 uppercase letters with a digit**—either mnemonic prefixes (`LAX1`, `PRT1`, `NOW1`, `MEM1`) or category/character prefixes (`LOC01`/`LOC02`, `MR01`/`MR02`, `BRF1`/`BRF2`). Never use bare letter-only words (`NOW`, `DAY`, `BAR`, `SUB`) that collide with ordinary English prose or camera abbreviations (`CU`, `WS`, `BG`).
- **Canonical `[AESTHETIC]` Syntax**: Declare every token inside `[AESTHETIC]` `Category: Value` rows using `Description -> TOKEN` (characters: `A-Z`, `0-9`, `_`, `-`). Separate multiple mappings on the same row with `;`, and use `,` (never `;`) inside each description.
- **Optional Visual Reference Anchor**: When pairing a token with an image reference, place `(reference: @imageX)` right after the token (`Description -> TOKEN (reference: @imageX)`), and follow `image_reference` for all `@ref` naming and steering rules.
- **Human-Readable Reuse in `[EXECUTION]`**: Never invent undeclared tokens downstream. Pair each bare token with a natural preposition or cue word (`at PRT1`, `in MR02`, `under MEM1 lighting`, `holding BRF2`) so `[EXECUTION]` always reads cleanly to a human director as well as the model—without re-typing the full lookbook description.

## Pattern Micro-Examples
- **Back-and-forth locations + `@ref` in `[AESTHETIC]`**: `Location: fluorescent airport terminal gate -> LAX1 (reference: @image3); rain-slick container port pier -> PRT1`
- **Same room, 2 competing lighting/palette states in `[AESTHETIC]`**: `Lighting: harsh cyan fluorescent -> NOW1; warm golden 16mm haze -> MEM1`
- **Cycling wardrobe variants in `[AESTHETIC]`**: `Wardrobe: Mara in rumpled grey trench coat -> MR01; Mara in soaked black turtleneck -> MR02`
- **Human-readable recall in `[EXECUTION]`**:
```text
[CAM] MCU at PRT1 under NOW1 lighting -> [ACT] Mara in MR02 sets the briefcase on the wet bollard
[CAM] CU on Mara under MEM1 lighting -> [ACT] Mara in MR01 smiles faintly, fingers tracing the brass latch
```

## Common Pitfalls
- Avoid bare letter-only words like `NOW`, `DAY`, or `BAR` -> Prefer alphanumeric codes with a digit (`NOW1`, `MEM1`, `PRT1`, `LOC01`) so tokens stand out unmistakably from prose and camera terms.
- Avoid tokenizing single-state items or linear one-way changes -> Prefer plain `[AESTHETIC]` for single states, and inline `[EXECUTION]` or normal continuity for one-way progressions.
- Avoid inventing undeclared tokens in `[EXECUTION]` -> Prefer registering every `Description -> TOKEN` in `[AESTHETIC]` first.
- Avoid dropping bare cryptic codes without human-readable context (`[CAM] CU on Mara, MEM1`) -> Prefer natural cues (`under MEM1 lighting`, `at PRT1`, `in MR02`).
- Avoid using `;` inside a token's description -> Prefer commas inside `Description` and `;` only between separate `Description -> TOKEN` entries.
- Avoid repeating the full `[AESTHETIC]` description next to the token downstream -> Prefer letting the declared token carry the lookbook detail.
