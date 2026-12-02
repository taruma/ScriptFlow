# Audio Draft Craft & Archetypes

Whole-scene blueprint for initializing a new Audio Auteur Script or rewriting an existing one via `propose_script_draft`. Make bold, grounded sonic choices wherever the user leaves room, while keeping Staging concise and matching layer complexity strictly to the request.

## Phase 1: Lean Staging (Zero Cross-Block Duplication)
- **`[INTENT]`**: Start with `"Create ..."` as **1–2 crisp sentences** always including the target duration (e.g. `~2-minute`, `~30-second`; estimate an appropriate runtime if not specified), format, setting/genre, vocal cast, and dramatic or musical arc—zero line-by-line breakdowns.
- **`[LOGIC]`**: Write **one concise paragraph** (`Maintain`, `Preserve`, `Keep`, `Anchor`, `Exclude`) locking invariant acoustic physics (indoor vs. outdoor occlusion), stereo anchoring, strict language/code-switching boundaries, score/silence rules, and exclusions—without re-summarizing the plot.
- **`[AESTHETIC]`**: Compact `Category: Value` lookbook lines for scene-wide invariants (`Format`, `Acoustic Space`, `Room Tone`, `Music Palette`, `Vocal Style`, `Exclusions`). Omit `Room Tone` or `Music Palette` on dry solo vocals.
- **`[VOICES]`**: One crisp line per speaker (`Name: Vocal timbre and regional/native accent if any.`). Lock all accents and inherent timbre here so `[EXECUTION]` stays clean.
- **`[SOUNDSTAGE]`**: **1–2 tight sentences** establishing the listener's starting acoustic vantage point, initial room perspective (`close-mic`, `across the table`, broad `left`/`center`/`right` only when wide stereo separation matters), and opening room tone or musical stillness.

## Phase 2: Execution (`[SPACE] -> [ACT] -> [AUDIO]`)
- **Compact Macro-States**: Each non-empty line in `[EXECUTION]` covers one cohesive exchange or musical section—never split every micro-reaction onto a separate line.
- **One Opening `[SPACE]` per Line**: Start each Macro-State with optional `[0.0s:7.0s]` (no `->` after timestamp) followed by one `[SPACE]` setting room acoustics, proximity/vibe, and active speakers for that whole exchange.
- **Triad & Supporting Sub-States**: Chain `[ACT]` (physical action with implicit or explicit `<sound>`), `{dialogue}` (one language per `{line}`), `<sound / vocal / timed hold>`, `(<description>)` / `[MUSIC]` / `[BGM]`, and `[AMBIENT]` cleanly.
- **Song Mode vs. Drama Mode**:
  - **Songs / Music Tracks**: Use `[0.0s:7.0s] [SPACE] ... ->` section timing when building timed tracks, sandwich every Macro-State line between an opening `(<groove/arrangement>)` and a closing `(<turnaround/riser/transition>)`, use clean call-and-response / alternating vocal lines for duets, and match bilingual sung/rapped syllable counts natively to the BPM pocket.
  - **Dramatic Scenes**: Stay event-ordered (`->` + `<audible hold>`) by default, blend `[ACT]` + `<sound/vocal>` + `{dialogue}` naturally, and follow the **Audio Repetition Mandate** by periodically re-anchoring active `[AMBIENT]` and `[MUSIC]`/`[BGM]`/`(<description>)` beds (especially across quiet holds).

## Pre-Flight Ledger
Verify silently before calling `propose_script_draft`:
1. Staging is lean (`[INTENT]` explicitly includes scene duration; accents live only in `[VOICES]`).
2. Every `[EXECUTION]` line has at most ONE `[SPACE]` at its start (after optional `[0.0s:7.0s]`), no fine-grained stereo filler, no `stage-left`/`stage-right`, and zero `@ref`.
3. No `{line}` mixes two languages under one tag, and no Macro-State ends on bare `{dialogue}`.
4. Music uses `(<description>)` (without the literal word `score`) and/or `[MUSIC]`/`[BGM]`, with sandwiching in Songs or periodic re-anchoring alongside `[AMBIENT]` in Drama.

## Curated Archetype Skeletons

### Archetype 1 — Dry Solo Vocal (Restraint)
```text
[AESTHETIC]
Format: Stereo ultra-dry close-mic solo vocal performance
Acoustic Space: Dead studio vocal booth with zero room reverb
Exclusions: No background music, no room ambience, no sound effects

[EXECUTION]
[SPACE] Nora razor-close dead-center in dead booth stillness -> [ACT] Nora inhales slowly without shifting -> Nora says in English (even, practiced) {I know you don't want to hear this.} -> <Nora soft dry swallow>
[SPACE] Nora close-mic center, breath audible near capsule -> <Nora holds her breath in dead silence for 1.5 seconds> -> Nora says in English (lower, fragile tremor) {I was just scared.} -> <Nora slow shaky exhale>
```

### Archetype 2 — Bilingual Drama (Repetition Mandate & Audible Holds)
```text
[EXECUTION]
[SPACE] around the timber cabin's oak table by crackling stone hearth; Robert and Rosa foreground -> [AMBIENT] Cold winter pine wind outside timber walls with faint hearth crackle -> [ACT] Robert unfolds a paper checklist -> <pen clicks twice; Robert quiet throat-clear> -> Robert says in English (measured, steady) {Dinner at nine.} -> [MUSIC] Solo felt-hammer upright piano enters softly in sparse rubato waltz
[SPACE] warm hearth firelight across oak table; Samira and Mark close -> [ACT] Samira strikes a match and lights the table candle -> <match flares softly> -> Samira says in Persian (smoky warmth) {Azizam.} -> Samira says in English (unhurried poise) {No rushing the night.} -> [MUSIC] Solo piano ducks gently on warm lower notes
[SPACE] tense stillness across oak table; Rosa left, Arthur right -> Rosa says in English (panicked rapid burst) {Stop it, we're just having dinner—} -> Arthur says in English (sharp wounded bark) {She's tearing the roof off!} -> [ACT] Arthur slaps his palm flat on oak -> <sharp wood slap; checklist paper flutters> -> [MUSIC] Solo piano cuts dead into stark cabin silence -> [AMBIENT] Cold pine wind hisses against wooden shutters -> <2 seconds of total musical silence, low embers popping, and ragged breathing>
```

### Archetype 3 — Bilingual Pop Song (`[0.0s:7.0s]` + `(...)` Sandwich)
```text
[EXECUTION]
[0.0s:7.0s] [SPACE] Rosa close-mic center in wide stereo pop studio -> (wide plucked synth motif, deep 808 swell, and ticking trap hi-hats) -> <Rosa cool breathy exhale> -> Rosa says in English (low velvety attitude) {Turn it up.} -> (rising white-noise sweep into downbeat)
[7.0s:21.0s] [SPACE] Rosa foreground left over tight ~132 BPM pocket -> (sparse 808 sub-bass and sharp trap claps) -> Rosa sings in English (crisp chest-voice pop tone) {Velvet shadows on the glass, every spotlight knows my naaaame~!} -> <crisp studio finger snap> -> Rosa sings in English (sly glide, vocal fry edge) {Never playing someone else's gaaame!} -> (sliding 808 and tight clap turnaround)
[21.0s:34.0s] [SPACE] Evan foreground right against pulsing synth bass -> (pulsing synth bass and crisp electronic rimshots) -> <Evan smooth quick inhale> -> Evan sings in Korean (glossy pop tenor, syncopated bounce) {번쩍이는 네온 빛, 멈출 수 없는 이 비트—이 밤은 전부 다 내 거어~!} -> <tight electronic snare flick> -> (blooming dark synth pads)
```

### Archetype 4 — Action Sequence + `[ACT]` Implicit & Explicit Audio
```text
[EXECUTION]
[SPACE] Kieran foreground inside cramped rattling rail vestibule -> [AMBIENT] Steel rail-clack rattles beneath floor -> (taut pulsing bass ostinato ticks underneath) -> [ACT] Kieran braces one hand on the rusted storm door -> <Kieran sharp grunt> -> [ACT] Kieran kicks the storm door wide open -> <heavy iron latch snaps; roaring gale floods vestibule> -> [MUSIC] Driving taiko hits and staccato strings explode into full action theme
```
