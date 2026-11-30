## Focus Modes

The 3-tab bar below the prompt box sets your intent before sending without wiping your conversation or invalidating your prompt cache:

- **Plan**: Read-only brainstorming and outlining. Discuss premise, camera topology, blocking, or pacing and converge on a scene plan—mutation and audit tools stay gated off. Click **Proceed to Write →** on the latest plan reply when you're ready to execute it.
- **Write** *(default)*: Generates a fresh `v0.4.0` Auteur Script on empty scenes (or full rewrites) and stages targeted edits, multi-state insertions, find-and-replace, or title updates on existing scripts.
- **Audit**: Dedicated Script Supervisor workspace with 1-click **Quick Scan** plus deep **Audit All** and **Lens 1–5** buttons using deduplicated multi-lens inspection.

---

## Target Scope (`Whole Script` / `Staging` / `Execution`)

When editing an existing script in **Write**, use the **Scope** selector to focus the model on the **Whole Script**, **Staging** (Phase 1 `S0` Macro-Blocks), or **Execution** (Phase 2 `S1–SN` Macro-States) so the other phase stays untouched unless continuity requires a minimal adjustment.

---

## Clarifying Questions (`ask_question`)

Clarifying questions are **enabled by default** in **Plan** and **Write** (and gated off in **Audit**):

- When your prompt or Brief leaves open decisions that would materially change the scene or edit, the assistant pauses and presents an interactive **Clarifying Questions** card (1–4 quick picks + inline note fields).
- Click **Submit Answers** to continue with your choices—or **Skip & Proceed** to let the assistant choose sensible Auteur defaults.
- To disable clarifying cards globally, set `ask_question` to **Disabled** in **Context → Function Tools**.

---

## Quick Scan vs. Deep Audit

- **Quick Scan** *(in Audit)*: Runs a sub-second semantic pre-check over atomic craft rules, flagging suspect Macro-States (`S#`) inline in Live Mode. Click any flagged item to launch a targeted **Deep Audit** for that state.
- **Audit All / Lens 1–5** *(in Audit)*: Runs a full structured Script Supervisor review with rationales, repair hints, and clickable **`Apply Fix`** / **`Apply All`** diff cards.

---

## Staging Safety & Craft Skills

- **Staging-First Edits**: Nothing mutates your script automatically. Review the diff or preview, then click **Apply** (or **Fork & Apply** on read-only examples). Every applied change is a single `Cmd/Ctrl+Z` undo step.
- **Skills (`Context → Skills & Extensions`)**: Set skills to **On-Demand** (loaded only when needed), **Pinned** (always active in System Instruction), or **Muted**.
