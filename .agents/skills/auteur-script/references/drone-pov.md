# Drone & FPV POV

Additive craft for unbodied aerial flight cameras (`[CAM FPV]` for FPV/Cinewhoop, `[CAM AERIAL]` or `[CAM 01]` for Stabilized Cinema), distinct from human eye-level `[CAM POV]` (`first_person_pov`). Adapt physics and speed freely to open vistas, tight corridors, or indoor-outdoor runs.

## Aerial Flight Craft
- **Pick One Flight Mode (`[AESTHETIC]` / `[LOGIC]`)**: Lock one rig behavior upfront—**Freestyle FPV** (ultra-wide lens, unlocked rolling/banking horizon, diving gap momentum), **Cinewhoop** (ducted ultra-wide indoor glide weaving smoothly past performers without whip-rolls), or **Stabilized Cinema** (gimbal-locked flat horizon, sweeping cranes, high orbits).
- **Unbodied Lens Law**: Anchor `[OPENING]` strictly to the floating optical vantage (*"unobstructed forward-mounted aerial/FPV lens, poised motionless in mid-air"*). Never name aircraft hardware—even via negative exclusions—because hardware words materialize a visible flying machine in frame.
- **Single Convergent Sightline & Pre-Sighted Portals**: Unbodied flight renders only what sits inside the forward optical cone. Establish every target doorway, window, or gap visibly ahead in `[OPENING]` or the preceding Macro-State, and fly **level** into doorways instead of diving immediately before an entry.
- **Pitch-Sign Bridge**: Never jump straight from an upward pitch exit (skylight, roof gap) to a downward ground view; bridge upward exits through a cresting Macro-State (`CRANING` clear) before `TILTING` down.
- **10-Second Kinetic Budget & Passing Subjects**: Cap 10s continuous runs at **5–6 Macro-States** along one continuous path (~1.5–2s per move; max two portals). Reserve 360° axial corkscrews for unobstructed sky, frame passing cast cleanly in front-3/4 or side movement rather than hovering for static close-ups, and keep closing `(O.S.)` voice cues to 3–5 words.

## Auteur Script Direction
- **Camera Slot Choice (`[CAM FPV]` vs. `[CAM AERIAL]`)**: Lead `[OPENING]` and `[EXECUTION]` with **`[CAM FPV]`** for **Freestyle FPV** and **Cinewhoop** runs (reserving `[CAM POV]` for human eye-level perspective), or **`[CAM AERIAL]`** / `[CAM 01]` for **Stabilized Cinema** so FPV horizon-roll and fisheye bias stay off gimbal-locked shots. Pair every `S2+` move with an operator motion verb (`PUSHING`, `GLIDING`, `ARCING`, `SWINGING`, `CRANING`, `ORBITING`, `TILTING`, `TRACKING`, `DRIFTING`, `PULLING`).
- **Empty Airspace Chains**: On passages with zero performers in frame, omit `[ACT]` and chain `[CAM FPV] -> <foley>` (or `[CAM FPV] -> [ENV] -> <foley>`).
- **Threshold `[ENV]` Swaps (`spatial_fences`)**: For multi-zone (`Outside <-> Inside`) runs, strip mutable locations/lighting out of `[AESTHETIC]` (`Medium:` and `Audio:` only) and deploy `[ENV]` at portal crossings to declare the light shift and name the next forward exit.

## Pattern Micro-Examples
- **Motionless `[OPENING]` anchor**: `[CAM FPV] Ultra-wide unobstructed forward-mounted lens, poised motionless facing an open entry threshold centered ahead, warm sunlight on frame-left.`
- **Empty aerial pass**: `[CAM FPV] PUSHING forward smoothly toward the sunlit threshold -> <rising airflow rush>`
- **Level portal + `[ENV]` handoff**: `[CAM FPV] GLIDING level through the doorway -> [ENV] Daylight shifts to cool interior shadow with an open rear exit centered ahead -> <muffled doorway pressure drop>`
- **Cresting pitch-sign bridge**: `[CAM FPV] CRANING clear out the rear exit -> [ENV] Harsh daylight returns across the roof edge -> <rising wind>` followed by `[CAM FPV] TILTING down cleanly over open ground -> <clean high-altitude wind>`

## Common Pitfalls (Observed Failure Modes)
- Avoid aircraft nouns (`drone`, `quadcopter`, `racing frame`, `hovering`) or negative hardware exclusions (`no drone visible`) *(observed: spawns a flying machine inside the shot)* -> Prefer pure optical vantage phrasing (`unobstructed forward-mounted FPV lens, poised motionless`).
- Avoid blind doorways, nose-down dives right before an entrance, or direct pitch-up to pitch-down snaps *(observed: ducks under structures, morphs terrain, or teleports across zones)* -> Prefer pre-sighted openings, level threshold entry, and a cresting transition state.
- Avoid crowding 7+ maneuvers or axial 360° corkscrews over moving cast in 10 seconds *(observed: clips ending resolves and swaps mid-beats)* -> Prefer 5–6 Macro-States along one trajectory and reserve axial rolls for open air.
- Avoid using `[CAM FPV]` on gimbal-locked **Stabilized Cinema** shots, repeating static `POV`/`WS` tags on `S2+`, or inventing `[ACT]` on empty flights -> Prefer `[CAM AERIAL]`/`[CAM 01]` for flat gimbal aerials, operator motion verbs on `S2+`, and `[CAM FPV] -> <foley>`.
