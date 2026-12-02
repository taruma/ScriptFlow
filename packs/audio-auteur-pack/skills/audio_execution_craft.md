# Audio Execution Directing Craft

Detailed playbook for directing `[EXECUTION]` lines across spoken drama, singing, rap, overlaps, BGM, and spatial foley.

## Vocal Modes & Phrasing
- **Three Explicit Verbs**:
  - `Speaker says in <Language> (delivery) {line}` for speech, whispers, shouts, and spoken breaks inside songs.
  - `Speaker sings in <Language> (delivery, vocal technique) {lyrics}` for melody, hooks, harmonies, and sustained notes.
  - `Speaker raps in <Language> (delivery, flow) {lyrics}` for rhythmic rap verses and cadence switches.
- **Technique Inside `(delivery)` + Expressive `{...}`**: Put *staccato*, *falsetto flip*, *chest-belt*, *vocal fry*, *vibrato*, *melisma*, *breathy*, or *raspy* inside `(delivery)`, and shape vocal phrasing directly inside `{...}` using punctuation (`—`, `...`, `!`, `?`, `~`) and **vowel elongation** (`helloooooo`, `knoooow~`, `돌려놔아—!`) where musically expressive.
- **Nonverbal `[VOCAL]` Discipline**: Place breaths, inhales, gasps, swallows, sobs, scoffs, and laughs in `[VOCAL]` outside `{...}` at exact dramatic turns (`[VOCAL] Sora sharp inhale held behind teeth`), never adding unrequested text interjections (`"uh"`, `"sigh"`) into `{...}`.

## Overlap Drama & Interrupted Banter
- **Zero-Gap Cutoffs (`—`)**: For rapid banter, end the interrupted line mid-thought with `—` (`{diamond cutter and not—}`) and launch the interrupting speaker immediately on the next line.
- **True Simultaneous Speech (`[OVERLAP]`)**: Prefix the Macro-State with `[OVERLAP]` and **separate speakers stereo-left vs. stereo-right** (`mid-left` vs. `mid-right`), keeping overlapping clauses short (**2–6 words** or staggered phrases) so both voices remain clear rather than muddy.
- **Cutting Through a Collision**: Follow an `[OVERLAP]` peak with a sharp volume drop, physical impact (`<glass slam>`), or crisp single-speaker punchline to release the collision cleanly.

## Music, BGM & Score Envelopes
- **Initial Motif vs. Development**: Open instrumental beds with `(score)` or `[MUS]` naming 1–3 clear timbres, groove/BPM (when helpful), and spatial placement; use `[MUS]` downstream for drops, swells, ducking under dialogue, and clean endings (`[MUS] full band hits one staccato stab -> [PAUSE] abrupt dry cutoff`).
- **Event-Driven BGM**: Tie music shifts to story triggers—pulsing low in tension, surging when a door blows open, ducking under shouts, cutting dead on a threat, slamming back in on physical impact.
- **Strict Partial-Score Envelopes**: When music belongs *only* in the middle (or only after a cue), state explicit boundaries in `[LOGIC]`, `[AESTHETIC]`, and `[EXECUTION]` (e.g., `No music 0s-13s`, `[MUS]` entering at `13s`, fading out completely by `32s`, and `zero music` through the ending).

## Spatial Acoustics & Material Foley
- **Acoustic Space & Channel Shifts**: Track `[SPACE]` movements (`far-left`, `mid-left`, `center`, `mid-right`, `far-right`, `overhead`, `behind`), proximity (`razor-close`, `twenty feet behind`), and channel/occlusion shifts (`helmet interior`, `crackling short-range comms`, `muffled behind steel hatch`).
- **Material-Grounded Foley**: Write `<foley>` as `source/action + texture + resonance/decay` (`<heavy iron grate scraping over wet stone>`, `<rubber spatula slapping hollow marble>`), avoiding vague *"rich effects"* piles.

## Common Pitfalls
- Avoid `[SING] Kira {lyrics}` or `Kira says {lyrics}` when she is singing -> Prefer `Kira sings in English (delivery) {lyrics}`.
- Avoid stacking two 15-word paragraphs inside `[OVERLAP]` -> Prefer crisp `mid-left` vs. `mid-right` separation with short staggered overlapping clauses.
- Avoid constant flat BGM under dialogue -> Prefer ducking under speech and cutting/swelling on explicit dramatic events.
- Avoid letting music bleed into a requested dry opening or ending -> Prefer explicit window boundaries and a `zero music` closing `[AMB]` anchor.
