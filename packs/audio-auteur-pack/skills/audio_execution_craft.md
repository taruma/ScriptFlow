# Audio Execution Directing Craft

Detailed playbook for directing `[EXECUTION]` lines across spoken drama, singing, rap, BGM/scoring, environmental continuity, and spatial foley.

## The Audio Triad (`[SPACE] -> [ACT] -> [AUDIO]`)
- **1. `[SPACE]` (Once at Macro-State Start)**: Opens each Macro-State (immediately after optional `[0.0s:7.0s]`) to aggregate room acoustics, vibe, proximity (`close-mic`, `foreground`, `across the table`, `distant`), optional broad stereo contrast (`left`, `center`, `right` only when wide separation matters), or channel/occlusion filters (`over landline`, `muffled behind door`). Keep multiple conversational turns inside one Macro-State when the scene beat stays cohesive—never repeat `[SPACE]` mid-line.
- **2. `[ACT]` (Physical Action & Implicit Audio)**: Directs physical/blocking movement (`[ACT] Mark slides the dark rum bottle across the oak`). Let the renderer infer natural physical sound from `[ACT]`, and follow `[ACT]` with `<sound>` when an explicit impact, texture, or acoustic punctuation is essential (`[ACT] Arthur shoves back his heavy wooden chair -> <chair legs bark violently across floorboards>`).
- **3. `[AUDIO]` (`{dialogue}` & `<audio cue>`)**:
  - **Three Vocal Verbs**: `says` (speech, whispers, shouts, spoken song tags), `sings` (melody, hooks, belts, vibrato), `raps` (rhythmic verses, double-time flow).
  - **Technique Inside `(delivery)` + Expressive `{...}`**: Put *staccato*, *falsetto flip*, *chest-belt*, *vocal fry*, *vibrato*, *melisma*, *breathy*, or *raspy* inside `(delivery)`—never repeat character accents from `[VOICES]` here. Shape phrasing inside `{...}` with punctuation (`—`, `...`, `!`, `?`, `~`) and vowel elongation (`knoooow~`, `나야아!`).
  - **Descriptive Audio & Silence Cues (`<...>`)**: Write material-grounded foley (`<heavy iron grate scraping wet stone>`), nonverbal human vocal sounds (`<Rosa sharp icy inhale>`, `<Robert long defeated exhale>`, `<Arthur hearty rolling laugh>`), and intentional timed audible holds (`<he holds his breath for 2 seconds>`, `<2 seconds of dead cabin stillness with hearth embers popping>`) inside `<...>`.

## Bilingual Code-Switching & Song Lyric Flow
- **Split Languages into Separate `{line}` Sub-States**: When a bilingual speaker switches languages mid-turn, emit separate `in <Language>` Sub-States in sequence (`Samira says in Persian (taut fierce tremor) {Bashe, Arthur—tamoom shod!} -> Samira says in English (raw edge) {It is ending, paper hats or not!}`).
- **Native Song Prosody & BPM Pocket**: In bilingual or translated pop/rap songs, fit syllable counts, stress, internal rhymes, and open ending vowels (`아`, `어`, `오`, `야~`) to the exact bar/BPM pocket of the counterpart vocal (e.g. matching `7–8` syllable Korean pockets to `7–8` syllable English hooks at `~132 BPM`) rather than writing stiff literal translations.
- **Duet Sequencing & Interrupted Banter (`—`)**: For rapid dramatic interruptions, end the interrupted line mid-thought with `—` and trigger the interrupter immediately next. For duets in Songs, use crisp call-and-response or alternating phrases (`Rosa sings ... -> Evan sings ...`) so both voices remain clear.

## Audio Repetition Mandate (`[AMBIENT]` & Music Re-Anchoring)
- **Periodic `[AMBIENT]` Re-Anchoring**: You do not need `[AMBIENT]` on every line, but after several lines of dialogue/action—and especially during quiet holds or no-action beats—restate the active environmental bed (`[AMBIENT] Cold pine wind moans outside while dry logs crackle softly`) to preserve scene continuity.
- **Music (`[MUSIC]`, `[BGM]`, `(<description>)`)**: Describe music directly inside parentheses—`(<wide stereo plucked synth motif and 808 swell>)`—never write `(score)` or append the word `score`. Use `[MUSIC]` or `[BGM]` for explicit structural music shifts (entry, ducking, abrupt silence cutoff, fade-in, fade-out).
- **Song Mode `(...)` Sandwiching**: In Songs or when requested, bracket every Macro-State line with an opening `(<groove/instrument bed>)` right after `[SPACE]` and a closing `(<turnaround/riser/transition>)` at the end.
- **Periodic Music Re-Anchoring in Drama**: Whenever background music continues under a multi-state scene, restate `[MUSIC]` / `[BGM]` / `(<description>)` shifts every few Macro-States so underscore stays alive—while holding zero music cues during intentional silent stretches.

## Common Pitfalls
- Avoid abstract pause markers without audible description -> Prefer `<2 seconds of cold wind groaning outside and six ragged breaths>`.
- Avoid `(sparse 808 groove score)` -> Prefer `(sparse 808 sub-bass and sharp trap claps)`.
- Avoid `Arthur says in English (thick Scottish accent, roar)` -> Prefer `(wounded roar)` with `thick Scottish accent` locked in `[VOICES]`.
- Avoid fine-grained stereo panning filler -> Prefer `[SPACE] around the oak table; Rosa left, Arthur right` or proximity cues (`close-mic`, `distant`).
