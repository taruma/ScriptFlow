# Draft Craft

Whole-scene blueprint for initializing a new Auteur Script or rewriting an existing scene from scratch via `propose_script_draft`. Make bold, specific visual and physical choices wherever the user leaves room, and treat the attached curated examples below as structural references only—never copy their genre, tone, or habits over the rules here.

## Phase 1: Staging
- **`[INTENT]`**: Always start with `"Create ..."` and write a single flowing paragraph in broad creative/pitch prose—the only block written as editorial prose rather than literal staging or choreography. Think overall like a director, producer, and creative director (format/genre, setting container, primary subjects, and dramatic stakes—never a shot-by-shot list). Keep `[INTENT]` 100% self-contained for a stateless renderer by describing era, geography, and tone directly rather than naming unexplained series, universe, or project titles.
- **`[LOGIC]`**: Write a single paragraph of concise, 100% diegetic sentences (typically 1–5 sentences, zero bullet lists, zero framework meta-terms) locking the 180-degree axis, screen direction, hand-prop permanence, physical surface/momentum laws, or independent montage cuts. Start every sentence with a directive verb (`Maintain`, `Ensure`, `Keep`, `Preserve`, `Lock`, `Anchor`, `Hold`, `Prevent`).
- **`[AESTHETIC]`**: Tactile `Category: Value` rows—only for **scene-wide invariants** that hold across the entire video (such as `Medium`, `Palette`, `Lighting`, `Location`, `Wardrobe`, `Audio`, or scene-specific categories). In a linear multi-location montage where location, lighting, palette, or wardrobe change over time, **strip `[AESTHETIC]` down to only the true constants (often just `Medium:` and diegetic `Audio:`)**—never write chronological *"progressing from A to B to C"* lists in `[AESTHETIC]`; describe each shot's changing setting, light, and mood inline in `[EXECUTION]`.
- **`[OPENING]`**: Lead with `[CAM 01]` (continuous oner or multi-cam coverage) or `[CAM]` (discontinuous montage), followed by 2–4 concise sentences framing the opening moment like a photograph—locking optical framing, subject placement, eyeline heading, baseline posture or hand grips when applicable, and captured kinetic energy or motion blur if the scene opens mid-motion. Its goal is to establish the opening camera setup and anchor `S1` cleanly.

## Phase 2: Execution
- **Line Breaks as Pacing Units**: Write one Macro-State per line as a readable cognitive unit. Multiple consecutive lines may share the same camera (`[CAM 01] ->`) to pace micro-actions or dialogue cleanly; introduce a new camera slot (`[CAM 02]`) only for a motivated framing shift or cut.
- **`S1` Continues `[OPENING]`**: Because `[OPENING]` already declares `[CAM 01]` (or `[CAM]`), `S1` continues directly on that exact camera tag (`[CAM 01] ->`, `[CAM 01] PUSHING IN ->`, or `[CAM] ->`) without restating static framing or cutting away.
- **Core Triad Flow**: Chain single-dimension Sub-States with `->` around the baseline `[CAM] -> [ACT] -> {dialogue}/<foley> -> [ACT]` (or `[CAM] -> [ACT] -> [ACT] -> <foley>` in dialogue-free shots), keeping each `[ACT]` to one crisp beat rather than cramming sequential actions behind semicolons.
- **Continuous vs. Montage**: In continuous scenes, maintain numbered camera slots and state inheritance; in discontinuous montages, treat subsequent lines as self-contained cuts with unnumbered `[CAM]` and explicit subject, location, and light anchoring. When wardrobe or props change **linearly** (e.g., Outfit 1 for the first half, Outfit 2 for the second half without cutting back), introduce each outfit once when it begins—do **not** tokenize (`AR01`/`RB01`) or stamp wardrobe tags onto every `[EXECUTION]` line (reserve `token_mapping` strictly for back-and-forth / non-linear recalls, like the attached non-linear montage example).

## Related Specialist Skills
- `execution_craft`: deeper `[EXECUTION]` directing craft (clean `[ACT]` scope, lens-calibrated performance, motivated 180-degree axis crossings, and Sub-State rhythm).
- `image_reference`: `@image`/`@actor`/`@audio` bindings for cast, locations, props, and style references.
- `temporal_calibration`: clip-duration pacing budgets and cut-latency floors.
- `token_mapping`: short mnemonic `Description -> TOKEN` shorthands for back-and-forth or non-linear recalls.
- `spatial_fences`: additional Sub-State tags and spatial precision cues when needed.
- `video_reference`: `@videoX` motion/lighting/rhythm references or explicit clip continuations (`[CONTINUITY PROTOCOL]`).

## Pre-Flight Ledger
Verify silently before calling `propose_script_draft`:
1. `[INTENT]` is a single `"Create ..."` paragraph; `[LOGIC]` is a single paragraph of directive-verb sentences (`Maintain`, `Ensure`, `Keep`, ...) and 100% diegetic with zero meta-terms (`Macro-State`, `Sub-State`).
2. `[OPENING]` leads with `[CAM 01]` (or `[CAM]` in montages) and anchors the opening moment clearly so `S1` continues seamlessly.
3. `S1` continues directly out of `[OPENING]` without redundantly restating static framing or teleporting props.
4. Every held prop has a consistent hand (`left`/`right`/`both`) with zero collisions.
5. Macro-State count fits the scene's target tempo.

## Common Pitfalls
- Avoid writing a shot-by-shot breakdown or multiple paragraphs in `[INTENT]` -> Prefer a single `"Create ..."` directorial paragraph.
- Avoid unexplained series, universe, or project codenames in `[INTENT]` (`"an Anatolian Protocol scene"`) -> Prefer concrete era, location, and genre cues (`"an early-1920s Istanbul adventure scene"`).
- Avoid bullet lists, passive phrasing, or framework meta-terms (`Macro-State`, `Sub-State`) in `[LOGIC]` -> Prefer a single paragraph of directive-verb sentences (`Maintain`, `Ensure`, `Keep`) stating diegetic continuity laws.
- Avoid treating `[OPENING]` as a rigid freeze-frame that bans kinetic energy -> Prefer a vivid photograph-of-a-moment anchor that simplifies `S1`.
- Avoid restating static `[OPENING]` framing (e.g., `WS eye-level`) in `S1`'s first `[CAM]` Sub-State -> Prefer going straight into camera motion or action (`[CAM 01] PUSHING IN ->`) since `S1` is the kinetic continuation of `[OPENING]`.
- Avoid cramming chronological shot-by-shot progressions (*"progressing from morning to dusk..."*) into `[AESTHETIC]` or stamping linear wardrobe tokens (`in AR01`) onto every `[EXECUTION]` line -> Prefer stripping `[AESTHETIC]` down to true scene-wide invariants (often just `Medium:` and diegetic `Audio:`) and introducing linear changes once when they happen.
