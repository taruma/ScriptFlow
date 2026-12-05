# Embodied First-Person POV

Additive craft for embodied first-person perspective. Adapt lens choice, pacing, and structural complexity freely to the scene—whether a quiet hold, mirror beat, multi-cut exchange, or high-speed movement.

## First-Person Film Craft
- **Natural Optical Cone & Single Focal Zone**: Anchor eye-level framing at a natural human focal length (typically ~45–50mm unless the scene calls for wider or tighter optics). Open on **one** focal zone—a foreground manual task, a single external subject, or a reflection—then turn or move to reveal a second.
- **Asymmetric Side-Light Orientation**: Anchor contrasting light qualities or practical sources on opposite sides of the environment (`frame-left` vs. `frame-right`), keeping a trace of one directional anchor visible from the opening frame so 3D orientation and handedness stay locked across turns.
- **Egocentric Turns, Landmarks & Eye-Height**: Break space-to-space turns into explicit directional steps paired with the physical edge the lens sweeps past (doorframe, corner, pillar, counter). State vertical eye-height transitions (`seated` → `rising` → `standing`) explicitly; in fast turns, physical hand contact against the passed corner anchors velocity.
- **Direct-to-Lens Partner Eyeline**: When a scene partner addresses the POV wearer directly, lock their gaze straight into the camera lens. Keep partner stances physically grounded and stage prop exchanges in the center-lower chest zone.
- **Mirror Geometry**: Inside a reflection, lock the wearer's eyes dead-center into the lens (breaking gaze only for an intentional beat) and keep collar/face hand actions inside the reflection. When turning away toward another subject, pan completely past the mirror frame across an intermediate surface.
- **Zero-Distance Proximity & Occlusion**: At extreme close range, sustain lens eye-lock through approach, shift to closed eyes at the extreme-close threshold, and pivot smoothly past the partner's cheek toward a shoulder and background light anchor during embraces so the frame stays optically clear.

## Auteur Script Direction
- **Camera Identifier**: Use `[CAM 01]` (or a user-requested `[CAM POV]` / named POV slot) consistently across unbroken POV lines.
- **Lens-First Lower-Edge Entry**: Direct strictly what crosses into the lower or corner frame edges on functional contact beats (carrying, bracing, grabbing, handing over) rather than writing negative body-exclusion rules. Tag wearer speech `(O.S.)` ([execution-craft.md](./execution-craft.md)).
- **Active `@ref` Retention ([image-reference.md](./image-reference.md))**: Keep the POV wearer's `@ref` declared in Phase 1 Staging (`[INTENT]` / `[REFERENCES]`) whenever it carries their voice/actor audio identity for `(O.S.)` speech or appears in a mirror or reverse cut. Park a wearer's `@ref` in `[UNUSED MATERIALS]` only when it contributes neither visual presence nor audio identity.
- **Multi-Cut POV & Reverse Coverage**: When cutting between POV and external reverse coverage (`[CAM 02]`), explicitly invert the `frame-left` ↔ `frame-right` light anchors on `[CAM 02]` and give `[CAM 02]` a slight 3/4 or off-axis angle so it reads cleanly as third-person coverage (or use two named POV lenses with direct lens eye-lock when trading Dual-POV).

## Common Pitfalls (Observed Failure Modes)
- Avoid splitting `[OPENING]` between a close self-anchor and a distant partner *(observed: triggers fisheye stretching and duplicate-body hallucinations)* -> Prefer one focal zone in `[OPENING]` and a motivated turn or move in `S1`.
- Avoid hiding all directional light anchors in a tight downward `[OPENING]` *(observed: causes frame-1 handedness and room-side mirroring)* -> Prefer keeping a visible sliver of one side-light anchor in `[OPENING]`.
- Avoid negative invisibility phrasing (*"keep wearer behind the lens"*) or forcing constant pumping arms in a fast sprint `[OPENING]` -> Prefer lens-first lower-edge entry on functional contact beats.
- Avoid parking an off-camera wearer's `@ref` in `[UNUSED MATERIALS]` when the asset carries their voice/actor audio *(observed: drops voice identity)* -> Prefer declaring it in Phase 1 Staging whenever audio or visual identity is active.
- Avoid leaving a mirror partially visible while panning to a partner, duplicating foreground + reflected hands in a mirror `MCU`, or aiming a partner's gaze off-axis during POV *(observed: collapses POV into a third-person side camera)* -> Prefer full mirror clearance across an intermediate surface, reflected-only mirror hands, and dead-center lens eye-lock.
- Avoid colliding straight into flat skin/fabric at kiss or embrace range *(observed: clips to black or snaps to third-person)* -> Prefer an eye-close threshold followed by a shoulder-and-background occlusion pivot.
