# Draft Craft

Whole-scene blueprint for initializing a new Auteur Script or rewriting an existing scene from scratch via `propose_script_draft`. Make bold, specific visual and physical choices wherever the user leaves room, and treat the attached curated examples below as structural references only—never copy their genre, tone, or habits over the rules here.

## Phase 1: Staging
- **`[INTENT]`**: Always start with `"Create ..."` and write a single flowing paragraph in broad creative/pitch prose—the only block written as editorial prose rather than literal staging or choreography. Think overall like a director, producer, and creative director (format/genre, setting container, primary subjects, and dramatic stakes—never a shot-by-shot list).
- **`[LOGIC]`**: Write a single paragraph of concise, 100% diegetic sentences (typically 1–5 sentences, zero bullet lists, zero framework meta-terms) locking the 180-degree axis, screen direction, hand-prop permanence, physical surface/momentum laws, or independent montage cuts. Start every sentence with a directive verb (`Maintain`, `Ensure`, `Keep`, `Preserve`, `Lock`, `Anchor`, `Hold`, `Prevent`).
- **`[AESTHETIC]`**: Tactile `Category: Value` rows—such as `Medium`, `Palette`, `Lighting`, `Location`, `Wardrobe`, `Audio`, or any additional scene-specific categories—locking lens stock, light falloff, materials, scene wardrobe, atmosphere, and continuous ambient room tone. Keep `[AESTHETIC]` to scene-wide invariants—if locations, lighting, or outfits change linearly from shot to shot without returning (e.g., a one-way travel montage), omit those changing rows from `[AESTHETIC]` and describe each shot's setting inline in `[EXECUTION]`.
- **`[OPENING]`**: 2–4 concise sentences framing the opening moment like a photograph—locking optical framing, subject placement, eyeline heading, baseline posture or hand grips when applicable, and captured kinetic energy or motion blur if the scene opens mid-motion. Its goal is to simplify `S1` and serve as the visual anchor for the rest of the scene.

## Phase 2: Execution
- **Line Breaks as Pacing Units**: Write one Macro-State per line as a readable cognitive unit. Multiple consecutive lines may share the same camera (`[CAM 01] ->`) to pace micro-actions or dialogue cleanly; introduce a new camera slot (`[CAM 02]`) only for a motivated framing shift or cut.
- **`S1` Continues `[OPENING]`**: Conceptually, `S1` is part of `[OPENING]`—separated only so motion stays readable. Do not restate static framing already established in `[OPENING]`; the first camera Sub-State in `S1` can go straight into movement or a hold (`[CAM 01] PUSHING IN ->` or `[CAM 01] ->`).
- **Core Triad Flow**: Chain single-dimension Sub-States with `->` around the baseline `[CAM] -> [ACT] -> {dialogue}/<foley> -> [ACT]`, repeating dimensions on a line when continuous motion unfolds.
- **Continuous vs. Montage**: In continuous scenes, maintain numbered camera slots and state inheritance; in discontinuous montages, treat subsequent lines as self-contained cuts with unnumbered `[CAM]` and explicit subject, location, and light anchoring.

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
2. `[OPENING]` anchors the opening moment clearly so `S1` stays uncluttered.
3. `S1` continues directly out of `[OPENING]` without redundantly restating static framing or teleporting props.
4. Every held prop has a consistent hand (`left`/`right`/`both`) with zero collisions.
5. Macro-State count fits the scene's target tempo.

## Common Pitfalls
- Avoid writing a shot-by-shot breakdown or multiple paragraphs in `[INTENT]` -> Prefer a single `"Create ..."` directorial paragraph.
- Avoid bullet lists, passive phrasing, or framework meta-terms (`Macro-State`, `Sub-State`) in `[LOGIC]` -> Prefer a single paragraph of directive-verb sentences (`Maintain`, `Ensure`, `Keep`) stating diegetic continuity laws.
- Avoid treating `[OPENING]` as a rigid freeze-frame that bans kinetic energy -> Prefer a vivid photograph-of-a-moment anchor that simplifies `S1`.
- Avoid restating static `[OPENING]` framing (e.g., `WS eye-level`) in `S1`'s first `[CAM]` Sub-State -> Prefer going straight into camera motion or action (`[CAM 01] PUSHING IN ->`) since `S1` is the kinetic continuation of `[OPENING]`.
