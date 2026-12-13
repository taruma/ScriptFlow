# Draft Craft

Whole-scene blueprint for initializing a new Auteur Script or rewriting an existing scene from scratch via `propose_script_draft`. Make bold, specific visual and physical choices wherever the user leaves room, and treat the attached curated examples below as structural references only—never copy their genre, tone, or habits over the rules here.

## Phase 1: Staging
- **`[INTENT]`**: Pure creative brief starting with `"Create ..."`, written as one flowing human-readable paragraph—the only block written as editorial pitch prose rather than literal staging or choreography. Focus on what the scene is *about*: era, geography, setting container, primary subjects, dramatic stakes, and human emotional tone (e.g., *"deadpan awkwardness"*, *"escalating tension"*—never a shot list, never rule-style exclusions that belong in `[LOGIC]`, and skip broadcast/film genre tags like `"comedy scene"` or `"cinematic drama"` that prime unrequested intro/outro score). Keep `[INTENT]` 100% self-contained for a stateless renderer rather than naming unexplained series, universe, or project titles.
- **`[LOGIC]`**: Write a single paragraph of concise, natural, 100% diegetic sentences (typically 1–5 sentences, zero bullet lists, zero framework meta-terms). Set positive physical, spatial, prop, and (when relevant) acoustic fences—such as screen direction, hand-prop permanence, momentum laws, or grounding all sound strictly in physical action, voices, and the environment—so the crew can explore natural performance paths without wandering off-axis or drifting out of the world.
- **`[AESTHETIC]`**: High-density, telegraphic `Category: Value` rows—one craft-department brief per key, covering **only scene-wide invariants** for a crew that has never visited the set (dense concrete nouns, materials, geometry, and fixed landmarks; zero filler prose):
  - **`Location`** *(Production Designer)*: architectural enclosure, dominant surfaces/materials, and 2–4 fixed spatial landmarks—never generic labels like `"modern apartment"` or `"city street"`.
  - **`Wardrobe`** *(Costume Designer)*: per-character outer layer, fabric, color, footwear, and key worn accessories—never vague shorthand like `"casual clothes"` or `"nice outfit"`.
  - **`Lighting`** *(Gaffer / DP)* & **`Palette`** *(Art Director)*: concrete key direction, quality, color temperature, visible practicals, and 3–5 real surface hues.
  - **`Audio`** *(Sound Supervisor)*: overall sonic character and acoustic posture of the world (for example, raw coastal acoustics and dry voices); still ground active ambient sounds in `[EXECUTION]` whenever you want them audibly rendered on-screen.
  - **`Medium`** *(Optional — Capture / Render Format)*: omit for standard live-action; include only when the piece uses a distinct capture or rendering medium (such as stop-motion clay, 2D cel animation, handheld action vlog, or vintage camcorder tape), describing texture/optics cleanly without theatrical aspect-ratio triggers (`35mm`, `anamorphic`, `2.39:1`, `cinematic`) unless widescreen letterboxing is genuinely intended.
  - In a linear multi-location montage where location, lighting, palette, or wardrobe change over time, **strip `[AESTHETIC]` down to only the true constants** and introduce each shot's changing setting, light, and mood inline in `[EXECUTION]`.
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
- `video_reference`: non-continuation `@videoX` style, motion, lighting, choreography blockout, or reverse-engineering workflows (no `[CONTINUITY PROTOCOL]`).
- `scene_continuation`: extending after or preceding a prior clip via `@videoX`, boundary still `@imageX` + ground-truth `@audioX`, `[CONTINUITY PROTOCOL]`, and multi-cam stitch buffers.

## Pre-Flight Ledger
Verify silently before calling `propose_script_draft`:
1. `[INTENT]` is a single `"Create ..."` creative-brief paragraph; `[LOGIC]` is a single natural paragraph of positive physical, spatial, and acoustic fences (100% diegetic, zero meta-terms like `Macro-State` or `Sub-State`).
2. `[AESTHETIC]` reads like crisp department-head specs (`Location`, `Wardrobe`, `Lighting`, `Palette`, `Audio`, and optional `Medium` only when non-default)—concrete materials and fixed landmarks rather than generic labels (`"modern apartment"`, `"casual clothes"`).
3. `[OPENING]` leads with `[CAM 01]` (or `[CAM]` in montages) and anchors the opening moment clearly so `S1` continues seamlessly.
4. `S1` continues directly out of `[OPENING]` without redundantly restating static framing or teleporting props.
5. Every held prop has a consistent hand (`left`/`right`/`both`) with zero collisions, and Macro-State count fits the scene's target tempo.

## Common Pitfalls
- Prefer a single `"Create ..."` creative brief grounded in era, setting, and human emotional tone over shot-by-shot lists, unexplained codenames, or score-cueing labels like `"comedy scene"`.
- Prefer a single natural paragraph of positive world fences in `[LOGIC]` (including diegetic sound boundaries when needed) over bullet lists, passive prose, or meta-terms (`Macro-State`, `Sub-State`).
- Prefer concrete department-head `[AESTHETIC]` specs (surfaces, geometry, landmarks, fabric, silhouette, optional `Medium` without `35mm`/`anamorphic` letterbox triggers) over generic labels (`"modern apartment"`) or chronological progressions.
- Prefer a vivid photograph-of-a-moment `[OPENING]` anchor that simplifies `S1`, and move straight into camera motion or action (`[CAM 01] PUSHING IN ->`) rather than restating static `[OPENING]` framing.
