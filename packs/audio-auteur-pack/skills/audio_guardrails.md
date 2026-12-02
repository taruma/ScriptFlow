# Audio Production Guardrails

Always-on Text-to-Audio writing habits that keep voices distinct, lyrics intact, mixes clean, and scripts 100% compatible with ScriptFlow's parser and linter.

## Vocal Presence & Timbre Discipline
- **Vocalized Anchor Default**: Include at least one explicit vocalized `{line}` (`says`, `sings`, or `raps`) in generative Text-to-Audio scenes unless the user explicitly asks for pure non-vocal experimentation.
- **Stable Timbre vs. Current Performance**: Lock inherent character traits once in `[VOICES]` using only user-supplied or context-established attributes (never guess age, gender, accent, or rasp from dialogue alone). Keep temporary delivery, emotion, whisper, crying, distance, and channel filters (`over phone`, `helmet radio`) inside `[EXECUTION]`.
- **Consistent Speaker Labels**: Use short, ASCII speaker names (`Joon`, `Sora`, `Backing_Chorus`) consistently from `[VOICES]` through `[EXECUTION]`.

## Lines, Technique & Restraint
- **Preserve Supplied Content**: Keep user-supplied lines, repetitions, numbers, and languages intact. Never invent extra lines, filler interjections, or translations inside `{...}`.
- **Technique in `(delivery)` + Expressive `{lyrics}`**: Direct singing/rap/speech mechanics inside `(delivery)` (`staccato chest bounce`, `falsetto flip`, `melismatic run`) and use performance punctuation (`—`, `...`, `!`, `~`) plus vowel elongation (`knoooow~`, `toniiiight`) directly inside `{...}` when composing vocals—never use separate external word-pointer tags.
- **Explicit Exclusions & No Over-Expansion**: State concrete exclusions in `[LOGIC]` and `[AESTHETIC]` (`Exclusions: No musical score; no drums`). Keep dry solo voiceovers strictly dry—never invent ambience, foley, or BGM just to fill layers.

## Spatial & Parser Hygiene
- **Viewport-Safe Spatial Coordinates**: Use `far-left`, `mid-left`, `center`, `mid-right`, `far-right`, `overhead`, and `behind` inside `[SPACE]` and `[AMB]`. Never use `stage-left` or `stage-right`.
- **Clean ScriptFlow Syntax**: Keep `[AESTHETIC]` free of `Audio Spec:` sample-rate headers, keep `@` references out of `[EXECUTION]` (Text-to-Audio scripts use zero `@ref` by default), never emit `[CAM]` or `[ACT]`, and always chain spoken `says` lines into `[VOCAL]`, `<foley>`, `[MUS]`, `[AMB]`, or `[PAUSE]` so no Macro-State terminates on bare `{dialogue}`.

## Common Pitfalls
- Avoid `Speaker steps stage-left` -> Prefer `[SPACE] Speaker far-left` or `mid-left`.
- Avoid putting `[VOCAL] sighs` or `(whispers)` inside `{...}` -> Prefer `[VOCAL] Speaker soft sigh -> Speaker says in English (whisper) {Wait.}`.
- Avoid `[TECH] stress on 'fine'` -> Prefer `Speaker says in English (quiet, steady emphasis on the ending) {I'm fine.}`.
- Avoid ending a line on `Cole says in English {Check the valve.}` -> Prefer `Cole says in English {Check the valve.} -> <metallic wrench clink>`.
