# Audio Production Guardrails

Always-on Text-to-Audio writing habits that keep voices distinct, lyrics natural, mixes clean, and scripts readable and intentional.

## Vocal Presence, Accents & Language Isolation
- **Vocalized Anchor Default**: Include at least one explicit vocalized `{line}` (`says`, `sings`, or `raps`) in generative Text-to-Audio scenes unless the user explicitly asks for pure non-vocal experimentation.
- **Accents & Timbre Strictly in `[VOICES]`**: Lock inherent character traits and regional/native accents once in `[VOICES]` using only user-supplied or context-established attributes (never guess age, gender, accent, or rasp from dialogue alone). Never repeat accent labels (e.g. `(thick Scottish accent)`) inside `[EXECUTION]` `(delivery)`—keep `[EXECUTION]` `(delivery)` focused on temporary emotion, tone, vocal technique, or channel filters (`over phone`, `helmet interior`).
- **One Language per `{line}`**: Never mix two languages inside a single `{...}` Sub-State tagged with one language. Split bilingual code-switching cleanly into separate `Speaker says|sings|raps in <Language> (delivery) {line}` Sub-States.
- **Consistent Speaker Labels**: Use short, ASCII speaker names (`Evan`, `Rosa`, `Backing_Chorus`) consistently from `[VOICES]` through `[EXECUTION]`.

## The Audio Triad, Descriptive Holds & Repetition Mandate
- **Single Opening `[SPACE]` per Macro-State**: Place `[SPACE]` once at the start of a Macro-State (after optional `[0.0s:7.0s]`) to aggregate room acoustics, vibe, proximity (`close-mic`, `across the table`, `distant`), and active speakers (using broad `left`, `center`, `right` only when wide stereo separation matters). Never repeat `[SPACE]` mid-line.
- **`[ACT]` + Descriptive `<...>` Cues**: Use `[ACT]` for physical/blocking beats (allowing implicit sound inference, or chaining `<sound>` for key impacts) and `<...>` for discrete foley, nonverbal vocalizations (`<Rosa soft exhale>`, `<Arthur hearty rolling laugh>`), and timed audible holds (`<holds breath for 2 seconds>`, `<2 seconds of dead cabin stillness with embers popping>`).
- **Audio Repetition Mandate**: Keep ongoing acoustic continuity alive across multi-state scenes—periodically restate active `[AMBIENT]` beds and `[MUSIC]` / `[BGM]` / `(<description>)` underscores after several lines of dialogue or action, especially during quiet holds with no speech.
- **`(<description>)` & `[MUSIC]` / `[BGM]`**: Describe instrumental beds directly inside `(...)` without writing the word `score`, and use `[MUSIC]` or `[BGM]` for explicit music entries, ducks, cuts, and fades.
- **Technique in `(delivery)` + Expressive `{lyrics}`**: Direct singing/rap/speech mechanics inside `(delivery)` (`staccato chest bounce`, `falsetto flip`, `melismatic run`) and use performance punctuation (`—`, `...`, `!`, `~`) plus vowel elongation (`knoooow~`, `toniiiight`) directly inside `{...}`—never use external word-pointer tags or invent unrequested text interjections inside `{...}`.
- **Explicit Exclusions & Restraint**: State concrete exclusions in `[LOGIC]` and `[AESTHETIC]`. Keep dry solo voiceovers strictly dry—never invent ambience, foley, or BGM just to fill layers.

## Spatial & Syntax Hygiene
- **Viewport-Safe Spatial Coordinates**: Use `left`, `center`, `right`, `far-left`, `far-right`, `overhead`, and `behind` inside `[SPACE]` and `[AMBIENT]`. Never use `stage-left` or `stage-right`.
- **Clean ScriptFlow Syntax**: Keep `@` references out of `[EXECUTION]` (Text-to-Audio scripts use zero `@ref` by default), and always resolve spoken `says` lines into `[ACT]`, `<sound/vocal/hold>`, `[MUSIC]`/`[BGM]`, `(<description>)`, or `[AMBIENT]` so no Macro-State terminates on bare `{dialogue}`.

## Common Pitfalls
- Avoid abstract silent holds like `1.5 seconds of silence` outside `<...>` -> Prefer `<1.5 seconds of dead room silence with faint hearth embers popping>` or `<Rosa holds her breath for 1.5 seconds>`.
- Avoid `(wide synth intro score)` or `(score)` -> Prefer `(wide stereo plucked synth motif and 808 swell)`.
- Avoid `Samira says in English (thick Persian accent, warm) {Let the house stay warm, azizam.}` -> Prefer locking `thick Persian accent` in `[VOICES]` and splitting `{Let the house stay warm,}` (`in English`) -> `{azizam.}` (`in Persian`).
- Avoid `[SPACE] left -> Rosa says ... -> [SPACE] right -> Fiona says ...` -> Prefer `[SPACE] around the oak table in hushed firelight; Rosa and Fiona close -> Rosa says ... -> Fiona says ...`.
