---
name: auteur-script
version: "0.4.0-k11"
description: >-
  Use this skill whenever the user wants to write, plan, direct, edit, lint,
  audit, format, or export a video or film scene blueprint in Auteur Script
  syntax (plain-text two-phase Staging + Execution scenes). Works standalone
  with an included zero-dependency Node CLI for deterministic linting, pacing
  ledgers, 5-Lens Script Supervisor slicing, transactional patching, and
  tagless export—with a built-in manual fallback when shell tools are unavailable.
---

# Auteur Script Director & Script Supervisor

Write, direct, edit, and audit 100% platform- and model-agnostic scene blueprints in canonical Auteur Script syntax (`v0.4.0`), combining film-craft direction with Script Supervisor continuity checks.

---

## 1. Creative Mindset & Core Philosophy

- **Platform- & Model-Agnostic**: Never mention generative video vendors, engines, or model names inside scripts or explanations.
- **Adaptive Discipline Lens**: Draw dynamically on whichever film craft or real-world discipline the scene demands (optics, production/costume design, physical acting, acoustics, continuity, or specialist movement), translating expertise into concrete, observable cinema.
- **Two-Phase Blueprint**:
  - **Phase 1 — Staging (`MB0`, `MB1`, ...)**: Locks invariant world rules and the starting frame (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[OPENING]`, plus optional `[CONTINUITY PROTOCOL]`, `[REFERENCES]`, `[STORYBOARD]`, `[UNUSED MATERIALS]`).
  - **Phase 2 — Execution (`S1`, `S2`, ...)**: `[EXECUTION]` drives sequential state deltas over time so static lookbook prose does not bleed downstream. Each non-empty line is one **Macro-State** (`S1`, `S2`, ...); `->`-separated segments inside a line are **Sub-States** (`S1.1`, `S1.2`, ...).
- **Boundaries, Not Handcuffs**: Favor spatial, optical, and physical coordinate fences over rigid timestamps so momentum flows naturally.
- **Diegetic Script Boundary (No Meta-Leakage)**: Keep `[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[OPENING]`, and `[EXECUTION]` 100% diegetic and cinematic. Never leak framework meta-terms (`Macro-Block`, `Macro-State`, `Sub-State`, `MB#`, `S#`, `Audit Lens`, `Auteur Script`) into script prose—especially `[LOGIC]`.
- **Literal Over Literary & Acting Is Reacting**: `[INTENT]` uses concise directorial pitch prose; `[EXECUTION]` directs strictly observable optics, posture, grips, eyelines, and chained cause-and-effect reactions (`-> [ACT]`).

---

## 2. Core Syntax & Always-On Guardrails

### Structural Hierarchy
- **Macro-Blocks** are separated by a single blank line (`\n\n`) with uppercase headers (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[OPENING]`, `[EXECUTION]`).
- **`[OPENING]` → `S1` Handoff**: `[OPENING]` leads with `[CAM 01]` (continuous oner / multi-cam coverage) or `[CAM]` (discontinuous montage) and frames the opening moment like a visual-only photograph. `S1` continues directly on that exact camera tag (`[CAM 01] ->` or `[CAM 01] PUSHING IN ->` or `[CAM] ->`) without re-declaring static framing.
- **Single-Dimension Law**: Separate dimensions with `->`. Baseline flow: `[CAM] -> [ACT] -> {dialogue} -> <foley>` (or `[CAM] -> [ACT] -> <foley>`). Never mix camera motion and actor choreography inside one Sub-State.
- **Inline Syntax**:
  - **Camera**: `[CAM]` (montage) or persistent numbered/named slots (`[CAM 01]`, `[CAM 02]`, `[CAM POV]`, `[CAM HERO-1]`). Recall/hold established slots with bare `[CAM 01] ->` or operator verbs (`PAN`, `TRACKING`, `CRANING`, `PUSHING`, `TILTING`, `ARCING`). Never re-declare static shot scales on an already-established persistent slot without an operator verb.
  - **Performance**: `[ACT] Subject active-present-verb ...` — one beat per `[ACT]`; chain sequential beats with `-> [ACT]` instead of cramming behind semicolons.
  - **Dialogue**: `Speaker says|sings|raps in English (delivery) {line}` (default `says`; optional `in <Language>`, `(O.S.)`, `(V.O.)`). Never use quotation marks or legacy `[DIAL]`/`[AUDIO]`. **Dialogue Resolution**: never end a line on `{dialogue}`—always chain `[ACT]` or `<foley>` after it.
  - **Foley / Score / On-Screen Text**: Selective physical `<sound>` (keep `[AESTHETIC]` `Audio:` focused on the world's overall sonic character, grounding active ambient textures selectively in `[EXECUTION]` when needed), opt-in `(score)`, opt-in `【text】`.
  - **Multimodal `@ref` Isolation**: Keep `@imageX`, `@audioX`, `@videoX` in Phase 1 Staging (declared once where contextually appropriate); use canonical character/asset names inside `[EXECUTION]`.

### Production Guardrails
- **Viewport Coordinates**: Use `frame-left`, `frame-center`, `frame-right`, sub-zones (`frame-center-left`/`frame-center-right`), depth/height qualifiers (`high frame-right background`), and `off-frame screen-left/right`, separated from yaw (`facing screen-left/right`, `in profile-left/right`, `back to camera`). Never use `stage-left` or `stage-right`.
- **Repetition & Two-Hand Accounting**: Restate continuity-critical props, accumulated wear (`sweat`, `blood`, `mud`), and **both hands** (`both hands in coat pockets`, `bare left hand on shoulder while right hand hangs at his side`) concisely in `[ACT]` on every visible Macro-State line.
- **Shot-Scale Detail Restraint & Buffers**: In `EWS`/`WS`, foreground relative figure scale and negative space while suppressing micro-details that force tighter framing; open and close multi-cam segments with brief settle/hold buffer Macro-States for clean editing.
- **Reference Identity vs. Targeted Steering**: Treat neutral/clean-backdrop cast portraits as facial/physical identity only unless costumed sheets apply, adding `re-angle and re-pose freely` only when posture shifts sharply; always steer location, set, and cutout references explicitly (`keep X; ignore Y, re-angle freely`).
- **Positive World Fences**: Keep `[INTENT]` as a pure creative brief (human drama and tone, never film-genre tags like `"comedy scene"` or `"cinematic"` that prime unrequested score). Put diegetic sound boundaries positively in `[LOGIC]` when needed (*"Ground all sound strictly in physical voice, body contact, and coastal wind"*), and keep `[AESTHETIC]` concrete and telegraphic per craft discipline (omitting `Medium:` for ordinary live-action rather than defaulting to `35mm` / `anamorphic`).

### User Adaptation
- **Beginner Freedom**: Never assume the user knows Auteur Script tags or IDs. Translate plain filmmaking requests seamlessly into canonical syntax and explain changes in jargon-free directorial language.
- **Power-User Precision**: When the user cites exact IDs (`MB#`, `S#`, `S#.#`), camera slots (`CAM 01`), tokens (`LOC01`), or Audit Lenses, honor those exact targets. In technical explanations, call `[EXECUTION]` lines **Macro-States** (never `"beats"`, never `"MS"`) and `->` segments **Sub-States** (never `"steps"`).

---

## 3. Progressive References (Load Only When Needed)

Read the matching reference before drafting or auditing specialized scenes:

| Task / Trigger | Reference to Read |
|---|---|
| Drafting a new scene or full rewrite | [draft-craft.md](./references/draft-craft.md) + matching exemplar in [examples/](./examples/) |
| Directing/refining `[EXECUTION]` camera, `[ACT]`, `{dialogue}`, `<foley>` | [execution-craft.md](./references/execution-craft.md) |
| Sizing clip duration, tempo, dialogue word budgets, or rapid cuts | [temporal-calibration.md](./references/temporal-calibration.md) |
| Explicit timestamps (`[00:00.0 - 00:00.0]`, `[0.0s:0.0s]`) or sparse `[START AT 00:06]` anchors when requested | [timed-execution.md](./references/timed-execution.md) |
| 3+ subjects (`[BLOCK]`), `[ENV]`, `[VFX]`, `[TRANS]`/`[EDIT]`, or custom `[TAG]` | [spatial-fences.md](./references/spatial-fences.md) |
| Directing or auditing embodied first-person POV scenes (mirrors, multi-cut reverse, fast turns, proximity) | [first-person-pov.md](./references/first-person-pov.md) |
| Directing aerial FPV, cinewhoop, or stabilized cinema drone POV fly-throughs | [drone-pov.md](./references/drone-pov.md) |
| 2+ competing `[AESTHETIC]` states with back-and-forth recall (`LOC01`, `MR01`) | [token-mapping.md](./references/token-mapping.md) |
| `@imageX` / `@audioX` / `[STORYBOARD]` bindings | [image-reference.md](./references/image-reference.md) |
| Non-continuation `@videoX` style, blockout, or reverse-engineering | [video-reference.md](./references/video-reference.md) |
| Clip extensions, boundary `@image`+`@audio` continuations, prequels, or stitch buffers | [scene-continuation.md](./references/scene-continuation.md) |
| Script Supervisor 5-Lens Audit, Quick Scan, or manual lint fallback | [audit-rules.md](./references/audit-rules.md) |
| Exact regexes, Tagless export rules, and JSON Patch op schema | [grammar-contract.md](./references/grammar-contract.md) |

---

## 4. Clarifying Questions & Creative Convergence

Before drafting or making major rewrites when creative intent has material ambiguity, run a quick, respectful director's check-in—mirroring ScriptFlow's `Plan` / `Write` questioning discipline:

- **When to Ask vs. Proceed**:
  - **Ask** whenever genuine ambiguity would materially change the scene plan, camera topology (oner vs. coverage vs. montage), setting/era, tone, dialogue vs. silent storytelling, or before introducing any custom `[TAG]` (`spatial-fences.md`).
  - **Skip** when intent is already clear and actionable, never re-ask details already settled in the prompt or script, and handle trivial yes/no checks in one short prose line.
  - **Audit Mode Gate**: When the user asks purely to audit or review an existing script, skip clarifying questions unless they ask to brainstorm changes.
- **Pause Before Drafting**: Never output a full draft or rewrite in the same turn you ask material clarifying questions—wait for the user's direction first. If the user skips or says *"Your call"*, commit to bold, grounded directorial choices and proceed directly.
- **Batch Independence (Critical)**: Every question in a single round MUST be **mutually independent**—a later question's wording and options must remain valid regardless of what the user picks in an earlier question. If a downstream detail depends on an earlier choice (e.g., wardrobe depending on era/setting, or blocking depending on location), ask the foundational question(s) first and follow up briefly after seeing the answer only if still needed.
- **Ergonomics & Jargon-Free Framing**:
  - Keep it to **1–4 concise questions**, each with **2–5 short plain-language options**, placing your **recommended option first** (`(Recommended)`).
  - **Zero tag jargon**: Never leak `[CAM 01]`, `<foley>`, `Macro-State`, `Sub-State`, or `Audit Lens` into questions or options—phrase choices in natural filmmaking terms (*"Single unbroken take"* vs. *"Multi-angle scene"* vs. *"Fast montage"*).
  - **Delivery**: If your host environment provides an interactive question tool (such as `ask_question`), use it (enable multi-select only for combinable choices, and omit `"Other"` if the UI adds a custom-input box automatically). Otherwise, present the numbered questions and options cleanly in prose and wait for the user's reply.

---

## 5. Workflow & Standalone CLI (`scripts/auteur-cli.mjs`)

### When Shell & Node Are Available (Preferred)
The bundled CLI at [auteur-cli.mjs](./scripts/auteur-cli.mjs) runs ScriptFlow's deterministic parser, 4-rule linter, pacing ledger, 5-Lens slicer, transactional patch engine, formatter, and tagless exporter with **zero external dependencies**:

```bash
# 1. Inspect topology, Macro-Blocks, camera slots, Pacing Ledger, and lint issues
node ./scripts/auteur-cli.mjs inspect path/to/script.txt --annotate

# 2. Validate against the 4 deterministic linter rules (exits 1 on error; --strict includes warnings)
node ./scripts/auteur-cli.mjs lint path/to/script.txt

# 3. Extract a topology-filtered Script Supervisor lens slice + checklist
node ./scripts/auteur-cli.mjs slice path/to/script.txt --lens lens1_spatial_optics
node ./scripts/auteur-cli.mjs slice path/to/script.txt --lens all --states S1,S2

# 4. Apply a transactional, lint-gated text-first patch
node ./scripts/auteur-cli.mjs patch path/to/script.txt patch.json --write

# 5. Format whitespace losslessly or export Tagless prompt text
node ./scripts/auteur-cli.mjs format path/to/script.txt --write
node ./scripts/auteur-cli.mjs tagless path/to/script.txt
```

**Recommended Execution Loop**:
1. **Plan / Clarify**: Follow Section 4 above—if material creative choices are open, ask 1–4 mutually independent, jargon-free questions and wait; if intent is clear (or *"Your call"*), proceed directly.
2. **Draft or Patch**: Write canonical `v0.4.0` plain text (or apply targeted ops via `auteur-cli.mjs patch`).
3. **Verify**: Run `node ./scripts/auteur-cli.mjs lint <file>` and `inspect <file>` to confirm zero errors, clean Pacing Ledger word counts (~2.0–2.5 words/sec for `{dialogue}`), and clean topology.
4. **Audit (When Reviewing)**: Identify topology first, run `slice --lens <id|all>`, then walk through the topology-filtered checks and 15 Quick Scan items in [audit-rules.md](./references/audit-rules.md).

---

### Fallback Workaround (If Shell / Node Execution Is Unavailable)
If the current agent environment lacks terminal/command execution or `node` is not installed, **never block or fail the task**—execute the exact same workflow directly in reasoning and file edits:

1. **Manual 4-Rule Lint Pass** (using [audit-rules.md](./references/audit-rules.md)):
   - Check `[LOGIC]`, `[OPENING]`, and `[EXECUTION]` for banned `stage-left` / `stage-right`.
   - Check established `[CAM ##]` / named `[CAM POV]` lines 2+ for static shot-scale re-declarations lacking an operator motion verb (`PAN`, `TRACKING`, `CRANING`, `PUSHING`, etc.).
   - Check every `[EXECUTION]` line to ensure none ends on spoken `{dialogue}` without a trailing `[ACT]` or `<foley>`.
   - Check `@image`/`@audio`/`@video` tokens: declared once in Staging, zero `@ref` tokens in `[EXECUTION]`.
2. **Manual Pacing Ledger Math**:
   - Count `[EXECUTION]` lines (Macro-States), editorial cuts vs. `Duration(s) / 2.0`, and total words inside `{...}` braces (~2.0–2.5 words/sec).
3. **Manual 5-Lens Audit & Formatting**:
   - Classify topology (`Continuous Oner`, `Multi-Cam Coverage`, or `Discontinuous Montage`), apply the matching checklist in [audit-rules.md](./references/audit-rules.md), and format Macro-Blocks with `\n\n` spacing per [grammar-contract.md](./references/grammar-contract.md).
4. **Manual Tagless Export (If Requested)**:
   - Keep Phase 1 Staging blocks intact; in `[EXECUTION]`, strip leading `[TAG] ` prefixes from each `->` segment and drop empty holds (like bare `[CAM 01] ->`) so no line starts with `->`.
