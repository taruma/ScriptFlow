# Temporal Calibration & 3-Clock Pacing Budget

Practical pacing budget—boundaries, not rigid timestamp handcuffs—governed by **three clocks where the heaviest clock wins**, preventing rushed lip-sync, cut crowding, and low-gravity Temporal Slack.

## The 3-Clock Budget (Heaviest Clock Wins)
- **Clock 1 — Spoken Dialogue Word Budget** *(Supersedes Line Count)*: Natural cinematic delivery averages **~2.0–2.5 words/sec** (including breath and physical reactions; ~1.5–2.0 words/sec in heavy drama, ~2.5–3.0 words/sec in brisk banter). Whenever `{dialogue}` is present, total spoken words govern runtime first—never squeeze 30+ words into a 10s clip just because it fits inside 3 Macro-States.
- **Clock 2 — Editorial Cut-Latency Floor** *(Real Camera Cuts Only)*: Each camera cut (`[CAM 01]` → `[CAM 02]`, recalls, or montage `[CAM]` → `[CAM]`) needs **~1.5s–2.5s** to optically land (`max cuts ≈ Duration(s) / 2.0`). Bare camera holds (`[CAM 01] ->`) are **not cuts** and carry zero cut penalty.
- **Clock 3 — Physical `[ACT]` Sub-State Tempo** *(Anti-Float vs. Breathing Room)*: Budget dialogue-free motion by sequential `[ACT]` Sub-States rather than raw line count:
  - **High-velocity combat / chase**: ~1.0–1.5s per `[ACT]` Sub-State *(Anti-Float: pack continuous cause-and-effect so motion doesn't float in low-gravity slack)*.
  - **Grounded action / travel / standoff**: ~1.5–2.5s per `[ACT]` Sub-State.
  - **Slow-burn noir / horror / quiet contemplation**: ~3.0–5.0s+ per `[ACT]` Sub-State *(leave room for stillness and acoustic decay)*.
- **Per-Line Estimate & Live Counter**: `Macro-State time ≈ max(spoken_word_time, [ACT]_substate_time, cut_floor_if_new_shot)`. Check the deterministic `Pacing ledger` in `<live_editor_state>` (exact Sub-State, `[ACT]`, editorial cut, and spoken-word counts) when auditing or trimming an existing script.

## Quick Clip Budgets

| Target Clip | Max Spoken Words | Max Editorial Cuts | Silent `[ACT]` Sub-States (Fast / Grounded / Slow) |
|---|---|---|---|
| **5s** | ~8–12 words | 1–2 cuts (2–3 shots) | 3–5 / 2–3 / 1–2 |
| **10s** | ~18–25 words | 4–5 cuts (5–6 shots) | 7–10 / 4–6 / 2–3 |
| **15s** | ~28–38 words | 6–7 cuts (7–8 shots) | 10–14 / 6–9 / 3–5 |

## Calibration Micro-Examples
- **Dialogue-heavy 10s check**: 3 Macro-States holding 34 spoken words requires ~14–17s at natural pace -> trim to ~20 spoken words across 2–3 exchanges so delivery breathes without accelerated lip-sync.
- **Continuous oner vs. montage (10s)**: An 8-line `[CAM 01]` chase oner has `0` cuts and fits 10s cleanly (~1.2s per `[ACT]`), whereas an 8-line montage has `7` cuts (exceeds `10 / 2.0 = 5`) -> trim to 5–6 shots.

## Common Pitfalls
- Avoid estimating runtime strictly by Macro-State line count when `{dialogue}` is present -> Prefer checking total spoken words first (~2.0–2.5 words/sec).
- Avoid counting bare `[CAM 01] ->` holds as editorial cuts -> Prefer counting only real camera switches, recalls, and montage cuts against `Duration(s) / 2.0`.
- Avoid stretching 2 sparse `[ACT]` Sub-States across a 10s action oner -> Prefer packing continuous kinetic cause-and-effect so movement stays grounded (Anti-Float).
- Avoid cramming 10+ montage cuts into a 10s–15s clip -> Prefer giving every cut ~1.5s–2.5s to visually register.
