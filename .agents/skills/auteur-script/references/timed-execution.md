# Timed Execution & Timestamp Pacing

Opt-in timestamp direction for `[EXECUTION]`—deploy **only** when the user explicitly asks for timestamps, exact time windows, or pinned second marks. Leave standard scripts untimestamped by default (`temporal-calibration.md`).

## Rules & Decision Guide
- **Choose Precision vs. Sparse Anchors**:
  - **Clock Range (`[00:00.0 - 00:00.0]` or `[00:00 - 00:00]`)**: Pin every line when tight rhythmic beats, rapid cuts, or exact windows matter. `MM:SS` scales cleanly beyond 30s onto 2-minute+ master scripts.
  - **Sparse Landmark (`[START AT 00:06]` or `[AT 00:06]`)**: Leave normal lines untimestamped so motion flows organically, and place `[START AT ...]` only on a critical turn—such as reserving the last ~4 seconds of a 10s scene or marking 30s section landmarks (`[START AT 00:30]`, `[START AT 01:00]`). Treat `[START AT ...]` as an approximate `±1s` anchor rather than millisecond lock.
  - **Seconds Format (`[0.0s:0.0s]` / `[0s - 0s]`)**: Support cleanly when explicitly requested.
- **Canonical Prefix Placement**: Place the timestamp **first** on the line directly before `[CAM ...]` with **no `->`** between them (`[00:00.0 - 00:02.0] [CAM 01] -> [ACT] ...`), or mid-line after `->` only when timing a sub-beat (`... -> [AT 00:04] [ACT] ...`).
- **Anti-Slip Rule (`≤2.0s` Windows)**: Because `->` is sequential, placing slow physical blocking (`[ACT] creeps forward and turns`) before `{dialogue}` inside a `≤2.0s` window pushes speech past the end mark. Lead with `{dialogue}` or an instantaneous cue (`glances back`), or budget `~2.0s–2.5s+` when pairing physical approach with speech.
- **Silence-Window Acoustic Anchor**: Leaving a timed silent hold with zero audio direction invites unscripted music or chatter bleed. Anchor quiet windows positively with concrete stillness (`<2s of dead vault stillness, held breath>`).

## Pattern Examples
- **Precision clock window (dialogue-first inside `≤2.0s`)**: `[00:00.0 - 00:02.0] [CAM 01] -> Mark says in English (hushed whisper) {Don't breathe.} -> [ACT] Mark freezes mid-step`
- **Timed silence hold**: `[00:02.0 - 00:04.0] [CAM 01] PUSHING IN -> [ACT] Both hold bent-knee freezes -> <2s of dead vault stillness, held breath>`
- **Sparse late-hold landmark**: `[START AT 00:06] [CAM 01] PULLING BACK -> [ACT] Mark hauls Robert onto the roof -> ...`

## Common Pitfalls
- Avoid adding timestamps unprompted when the user only requested a duration (e.g. `"10-second scene"`) -> Load `temporal-calibration.md` instead and keep lines untimestamped.
- Avoid putting `->` after a leading line-prefix timestamp (`[00:00.0 - 00:02.0] -> [CAM 01]`) -> Keep `[00:00.0 - 00:02.0] [CAM 01] -> ...` directly adjacent.
- Avoid stamping `[START AT ...]` onto every single line -> Reserve `[START AT ...]` for pivotal lines where timing actually needs pinning.
- Avoid leaving timed silent lines completely without acoustic direction -> Anchor stillness positively inside `<...>` so background noise or music does not bleed in.
