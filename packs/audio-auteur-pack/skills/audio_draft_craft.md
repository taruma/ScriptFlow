# Audio Draft Craft & Archetypes

Whole-scene blueprint for initializing a new Audio Auteur Script or rewriting an existing one via `propose_script_draft`. Make bold, grounded sonic choices wherever the user leaves room, while matching layer complexity strictly to the request.

## Phase 1: Staging
- **`[INTENT]`**: Start with `"Create ..."` as one flowing paragraph summarizing the listening format, duration (if given), setting/genre, vocal cast, and dramatic or musical arc—zero line-by-line breakdowns.
- **`[LOGIC]`**: Write one paragraph of concise, diegetic directive sentences (`Maintain`, `Preserve`, `Keep`, `Enforce`, `Anchor`) locking acoustic physics (indoor vs. outdoor occlusion, stereo boundaries), strict language boundaries per character, score envelopes (such as *"no music from 0s to 13s"*), and explicit exclusions. Zero bullet lists or framework meta-terms.
- **`[AESTHETIC]`**: `Category: Value` lookbook lines for scene-wide invariants (`Format`, `Acoustic Space`, `Room Tone`, `Music Palette`, `Exclusions`). Omit `Room Tone` or `Music Palette` when the scene is a dry solo vocal with no ambience or music. Never include `Audio Spec:`.
- **`[VOICES]`**: Declare each speaker once (`Name: Gender/timbre traits if given; vocal style; performs/speaks in <Language>.`). Keep traits faithful to the user's brief and distinguish multiple characters cleanly.
- **`[SOUNDSTAGE]`**: Write 1–2 crisp sentences establishing the listener's starting acoustic position, stereo anchor points (`mid-left`, `center`, `mid-right`), and initial room tone or instrumental bed before motion/dialogue begins. Zero `[CAM]` or `[OPENING]` headers.

## Phase 2: Execution
- **One Cohesive Moment per Line**: Each non-empty line in `[EXECUTION]` represents one rhythmic or conversational Macro-State chaining `->`-separated Sub-States (`[SPACE]`, `[AMB]`, `[MUS]`, `(score)`, `[VOCAL]`, `<foley>`, `[PAUSE]`, `says`/`sings`/`raps`, plus opt-in `[OVERLAP]` or `[TIME]`).
- **Natural Turn Economy**: Let continuous ambience/music carry across lines instead of restating full `[AESTHETIC]` rows on every line; note only shifts, ducking, stops, or room transitions.

## Pre-Flight Ledger
Verify silently before calling `propose_script_draft`:
1. Staging uses `[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[VOICES]`, `[SOUNDSTAGE]` (zero `[OPENING]`, zero `Audio Spec:`).
2. `[EXECUTION]` contains zero `[CAM]`, zero `[ACT]`, zero `stage-left`/`stage-right`, and zero `@ref`.
3. Every spoken `says` line chains into `[VOCAL]`, `<foley>`, `[MUS]`, `[AMB]`, or `[PAUSE]`.
4. Layer density matches intent (dry solo stays dry; middle-only music has explicit entry and exit boundaries).
5. At least one explicit `{line}` (`says`, `sings`, or `raps`) is present for vocalized/generative scenes.

## Curated Archetype Skeletons

### Archetype 1 — Dry Solo Vocal (Restraint)
```text
[AESTHETIC]
Format: Stereo ultra-dry close-mic solo vocal performance
Acoustic Space: Dead studio vocal booth with zero room reverb
Exclusions: No background music, no room ambience, no sound effects

[EXECUTION]
[SPACE] Nora razor-close dead-center -> [VOCAL] Nora quiet nasal inhale -> Nora says in English (even, practiced) {I know you don't want to hear this.} -> [VOCAL] Nora soft dry swallow
[PAUSE] 1 second of dead stillness -> Nora says in English (lower, fragile tremor) {I was just scared.} -> [VOCAL] Nora slow exhale into stillness
```

### Archetype 2 — Bilingual Overlap Drama (Middle-Only Score)
```text
[EXECUTION]
[TIME] 0s-5s -> [AMB] Soft rain patters on glass -> [SPACE] Elena mid-left -> Elena says in English (flat, tight) {You left the spare keys.} -> [VOCAL] Elena brittle exhale
[TIME] 13s-19s -> [MUS] Low solo cello sustain enters quietly beneath rain -> [OVERLAP] -> [SPACE] Marcus mid-right -> Marcus says in English (defensive rush) {I stayed three extra months to—} -> [SPACE] Elena mid-left -> Elena says in English (talking over Marcus, sharp) {You couldn't even look at me!} -> <footstep on bare wood>
[TIME] 30s-32s -> [PAUSE] 1.5 seconds of quiet rain as cello fades completely out -> <keys set softly on wood>
```

### Archetype 3 — Song & Rap Crossover (Delivery + Elongation)
```text
[EXECUTION]
[MUS] Swung ~92 BPM boom-bap kick and dusty Rhodes chords drop in -> [SPACE] Jae dry center -> Jae raps in Korean (punchy syncopated flow) {시간은 가는데— 심장 소리 들어봐!} -> <vinyl scratch flick>
[SPACE] Nadia wide warm center -> Nadia sings in English (silky neo-soul glide, soft vibrato) {Take it sloooow~ fade awayyyy...} -> [MUS] drums drop out on lingering Rhodes chord
```

### Archetype 4 — Action Sequence + Event-Driven BGM
```text
[EXECUTION]
[AMB] Steel rail-clack rattles inside cramped vestibule -> (taut pulsing bass ostinato ticks underneath)
[SPACE] Kieran mid-right -> [VOCAL] Kieran sharp grunt -> <heavy boot slams rusted storm door open> -> [AMB] roaring gale floods in -> [MUS] driving taiko hits and staccato strings explode into full action BGM
```
