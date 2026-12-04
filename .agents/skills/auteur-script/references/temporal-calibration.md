# Temporal Calibration & Pacing Intuition

Flexible pacing intuition—boundaries, not rigid timestamp handcuffs—working with how downstream models distribute time across Macro-States while letting dialogue physics and density contrast shape rhythm.

## Core Pacing Intuition
- **Even-Distribution & Tempo Dial**: Downstream models tend to space Macro-State lines roughly evenly across a clip's duration (e.g., 10 lines in 10s ≈ ~1s per line). Use Macro-State count as a loose tempo dial—roughly ~4–6 lines for a slow, contemplative 10s scene vs. ~10–14 lines for a brisk 10s action sequence—adapting freely to the scene.
- **Dynamic Contrast & Rapid-Cut Flurries**: To break metronomic 1-shot-per-second pacing, chain **2–3 `[CAM]` + `[ACT]` shifts inside a single Macro-State line** for rapid-cut bursts, contrasted against leaner lines where a shot holds and breathes.
- **Dialogue Word Reality Check** *(Supersedes Line Count)*: Natural human speech runs ~2.0–2.5 words/sec (~18–25 spoken words per 10s, including breath and reactions). Whenever `{dialogue}` is present, spoken word count governs runtime first—trim words whenever speech outruns the clip regardless of how few Macro-States you have.
- **Anti-Float vs. Breathing Room**: Narrative and dialogue cuts read cleanest when each shot has room to land (~1.5s–2.5s), while bare `[CAM 01] ->` holds carry zero cut penalty. In fast action, pack continuous kinetic `[ACT]` cause-and-effect so movement stays grounded instead of floating in low-gravity slack.
- **Pacing Ledger**: When auditing or trimming an existing script, run `node scripts/auteur-cli.mjs inspect <file>` to read the exact deterministic Pacing Ledger (Macro-States, Sub-States, `[ACT]` count, editorial cuts, dialogue lines, and spoken words)—or count `[EXECUTION]` lines and words inside `{...}` manually if shell execution is unavailable.

## Calibration Micro-Examples
- **Rapid-cut burst inside one Macro-State**: `[CAM 01] CU hand yanks the brake -> [ACT] tires lock -> [CAM 02] WS car fishtails across wet gravel -> [CAM 03] CU Mara braces both palms against the dash` *(compresses 3 quick cuts into one high-velocity burst instead of spacing them evenly across 3 lines)*.
- **Dialogue-heavy 10s trim**: 3 Macro-States holding 34 spoken words outruns a 10s clip (~15s of natural speech) -> tighten to ~20 words so delivery and physical reactions breathe cleanly.

## Common Pitfalls
- Avoid estimating runtime strictly by Macro-State line count when `{dialogue}` is present -> Prefer checking total spoken words first (~2.0–2.5 words/sec).
- Avoid spacing every shot into uniform 1-line increments when you want sudden urgency -> Prefer varying density and packing multi-`[CAM]` flurries inside one Macro-State for rapid cuts.
- Avoid stretching sparse `[ACT]` lines over a fast action clip -> Prefer packing continuous kinetic cause-and-effect so motion doesn't float.
