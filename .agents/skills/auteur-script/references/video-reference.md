# Video References (Style, Blockout & Reverse)

Governs non-continuation `@videoX` workflows—borrowing camera rhythm, lighting feel, or choreography/blocking from a clip, or reverse-engineering an attached video into a standalone Auteur Script—with **zero `[CONTINUITY PROTOCOL]`** bias. Load [scene-continuation.md](./scene-continuation.md) instead when extending after or preceding an existing clip.

## Rules & Decision Guide
- **Never Add `[CONTINUITY PROTOCOL]`**: Treat every style ref, blockout ref, or reverse-engineered script as an independent standalone blueprint (`[INTENT]` → `[LOGIC]` → `[AESTHETIC]` → `[OPENING]` → `[EXECUTION]`).
- **Mode 1 — Style, Rhythm & Lighting Reference**: Declare `@video1` once in Phase 1 Staging with an explicit negative fence naming *only* what to borrow and what to discard (`follow the handheld tracking rhythm and sodium night light of @video1 only; ignore its cast, setting, and plot`).
- **Mode 2 — Choreography / Staging Blockout Reference**: Borrow spatial blocking, camera path, and cut cadence from `@video1` while replacing cast, wardrobe, and world via `@imageX` and `[AESTHETIC]` (`follow the blocking path and edit timing of @video1 only; apply the cast and setting in [AESTHETIC]`).
- **Mode 3 — Reverse-Engineering a Clip Into Standalone Script**: When asked to transcribe or recreate a video as an Auteur Script, translate its camera setups, blocking, physical beats, dialogue, and sound into clean standalone Phase 1 Staging + `[EXECUTION]` without inventing continuation scaffolding or leaking `@video1` into `[EXECUTION]`. Keep `@video1` in Staging only if the user intends to keep the clip attached as a reference; omit `@video1` completely when producing a self-contained prompt.
- **Declare Once, Staging Only**: Place `@videoX` once where it contextually fits (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, or `[REFERENCES]`), and never cite `@videoX` inside `[EXECUTION]`.

## Pattern Micro-Examples
- **Style ref inline (`[INTENT]`)**: `Create a quiet workshop exchange featuring @image1 as Mara and @image2 as Devon, following the measured camera cadence and warm desk light of @video1 (pacing and lighting reference only; ignore its cast and setting).`
- **Blockout ref inline (`[LOGIC]`)**: `Follow the corridor walking pace and over-shoulder cut timing of @video1 as a staging blockout only; use the cast, wardrobe, and stone courtyard defined in [AESTHETIC].`

## Common Pitfalls
- Avoid adding `[CONTINUITY PROTOCOL]` simply because a video attachment exists -> Reserve `[CONTINUITY PROTOCOL]` strictly for [scene-continuation.md](./scene-continuation.md) when extending or preceding a clip.
- Avoid letting a blockout `@video1` dictate wardrobe or setting -> State explicitly what `[AESTHETIC]` / `@imageX` replaces.
- Avoid leaking `@video1` handles or `"matching @video1"` meta-notes inside `[EXECUTION]` -> Direct concrete shots, actions, and coordinates downstream.
