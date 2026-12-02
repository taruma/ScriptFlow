# Audio Timing & Pacing Calibration

Flexible pacing and opt-in timeline rules—keeping event order natural by default while giving exact `[TIME]` precision whenever overlap collisions, score envelopes, or timed cues require it.

## Event-Ordered Default vs. Opt-In `[TIME]`
- **Event-Ordered by Default ("Boundaries, Not Handcuffs")**: Organize `[EXECUTION]` by `->` sequence, relative pauses (`[PAUSE] 1s`, `[PAUSE] 2 seconds of stillness`), and BPM/groove feel. A total duration alone (e.g., *"30-second scene"*) stays stated in `[INTENT]`/`[LOGIC]` without slicing every line into forced timestamps.
- **When to Use Opt-In `[TIME]`**: Deploy `[TIME]` when the user explicitly requests timed cues, when intersecting intervals clarify `[OVERLAP]` dialogue collisions, or when a strict score envelope (such as **music only in the middle**, `13s-32s`) needs hard entry/exit timestamps.
- **ScriptFlow-Valid `[TIME]` Syntax**: Always place the interval in the Sub-State body after uppercase `[TIME]`:
  - `[TIME] 0s-4.5s -> ...` (or `[TIME] 13s-18.5s -> ...`)
  - Never write `[0s:4.5s]` or `[0s-4.5s]` inside the brackets—dots and colons break uppercase `[TAG]` parsing.

## Duration & Line-Capacity Checks
- **Spoken Speech Reality Check**: Natural conversational speech runs roughly **~2.0–2.5 words/sec** in English (and roughly ~3–5 syllables/sec across other languages), slower for hushed whispers, trembling pauses, or heavy emotional holds, and brisker for rapid banter.
- **Singing & Rap Capacity**: Match sung/rapped syllable density to tempo—slow ballads need ~1.5–2 bars per short phrase with breath between lines; uptempo pop/rap (~120–136 BPM) supports denser rhythmic phrasing, provided breath catches (`[VOCAL]`) and beat-drops still fit.
- **Serial vs. Concurrent Time**: Add serial spoken lines, explicit `[PAUSE]` holds, and sequential foley events together; do **not** double-count concurrent `[AMB]` beds or `[MUS]` underscoring against dialogue.
- **Resolving Capacity Conflicts**: Never silently delete user-supplied words or rush slow emotional lines into an impossible 2-second window. Flag the duration-vs-word conflict clearly and propose extending the window, trimming unauthorized lines only if approved, or splitting into segments.

## Common Pitfalls
- Avoid inventing `[TIME]` blocks on every line when the user only gave a total duration without asking for timestamps -> Prefer `->` event order and `[PAUSE]` holds.
- Avoid `[0.0s:5.0s]` bracket syntax -> Prefer `[TIME] 0s-5s`.
- Avoid packing 40 slow whispered words into a 10-second window -> Prefer checking ~2 words/sec plus `[PAUSE]` and `[VOCAL]` breath budgets.
