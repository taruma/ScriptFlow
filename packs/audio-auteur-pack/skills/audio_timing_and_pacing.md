# Audio Timing & Pacing Calibration

Flexible pacing and timing calibration—keeping dramatic scenes natural and event-ordered by default while using `[0.0s:7.0s]` precision for Songs, timed overlaps, and strict score envelopes.

## Flexible Timeline Anchoring (Event-Ordered vs. `[0.0s:7.0s]`)
- **Event-Ordered Default for Drama**: Organize dramatic `[EXECUTION]` timelines by `->` sequence and descriptive timed holds inside `<...>` (`<1.5 seconds of fragile piano sustain>`, `<2.5 seconds of hearth embers and six ragged breaths>`). State target total duration in `[INTENT]` (e.g. `~2-minute`) without slicing every conversational line into forced timestamps.
- **When to Use `[0.0s:7.0s]`**: Deploy `[0.0s:7.0s]` prefixes for Songs/music tracks, when the user explicitly requests timestamps, or when a strict score envelope (`13.0s–32.0s` music-only middle) requires hard entry/exit timestamps.
- **Canonical `[0.0s:7.0s]` Placement**: Always place `[0.0s:7.0s]` **first** on the Macro-State line directly before `[SPACE]` with **no `->`** between them:
  - `[0.0s:7.0s] [SPACE] Rosa center in wide stereo studio -> (...) -> ...`
  - Never swap it into `[SPACE] -> [0.0s:7.0s]` or drop user-requested `[0.0s:7.0s]` formatting.

## Duration, Word-Count & BPM Capacity Checks
- **Spoken Speech Reality Check**: Natural conversational speech runs roughly **~2.0–2.5 words/sec** in English (roughly **~3–5 syllables/sec** across other languages), slower for hushed whispers, trembling pauses, or emotional holds, and brisker for rapid banter.
  - Example: a **2-minute (`120s`)** dramatic scene with audible holds, foley beats, and breath room typically holds **~200–230 spoken words** across ~14–18 compact Macro-States (whereas `330+` words pushes toward `~3 minutes`).
- **Singing & Rap Capacity (BPM-Calibrated)**: Match sung/rapped syllable count per bar to tempo—slow ballads need ~1.5–2 bars per short phrase with breath space; uptempo electropop/trap (`~130–136 BPM`) carries `~7–8` syllables per 2-beat phrase in choruses/verses and dense double-time rap bursts in `8–9s` rap breaks, while preserving `<breath catch>` room.
- **Serial vs. Concurrent Time**: Add serial spoken lines, explicit `<...>` hold durations, and sequential `[ACT]`/`<sound>` beats together; do **not** double-count concurrent `[AMBIENT]` beds or active `(<description>)`/`[MUSIC]`/`[BGM]` underscoring against dialogue.
- **Resolving Capacity Conflicts**: Never silently delete user-supplied words or cram slow emotional lines into an impossible window. Flag duration-vs-word mismatches clearly and propose extending the runtime, tightening non-essential lines, or splitting sections.

## Common Pitfalls
- Avoid omitting the target duration in `[INTENT]` -> Always state an explicit or estimated scene duration (e.g. `~2-minute`, `~30-second`) directly in `[INTENT]`.
- Avoid `330+` spoken words when the target is 2 minutes with dramatic holds -> Prefer calibrating to `~200–230` words + `<audible hold>`/`<sound>` buffers.
- Avoid replacing user-requested `[0.0s:7.0s] [SPACE] ... ->` with `[TIME] 0s-7s ->`.
