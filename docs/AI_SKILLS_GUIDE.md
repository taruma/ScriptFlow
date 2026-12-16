# AI Skills & Craft Authoring Guide

This document is the Single Source of Truth (SSOT) for authoring, structuring, cataloging, and evaluating AI skills—and deciding when a capability belongs in **Foundational Craft**, a **Skill**, or a **Dedicated Function Tool**—for ScriptFlow's Unified Transparent AI Assistant.

> [!NOTE]
> **Index vs. Content**: This guide documents *standards, architecture, and the skill index*. Detailed craft rules live strictly inside each skill's own Markdown file under [`src/data/knowledge/skills/`](../src/data/knowledge/skills/catalog.json) so there is zero duplicated prose to drift.

---

## 1. How Skills Work & Where They Live

ScriptFlow stores built-in craft knowledge as standalone Markdown files decoupled from TypeScript orchestration:

| Artifact | Location | Role |
|---|---|---|
| **Foundational Craft** | [`src/data/knowledge/foundational-craft.md`](../src/data/knowledge/foundational-craft.md) | Always-on Zone 1 creative mindset, conceptual model, hierarchy, core syntax, and user adaptation. |
| **Built-in Skills (`.md`)** | `src/data/knowledge/skills/*.md` | Modular workflow and domain craft playbooks loaded eagerly via Vite `import.meta.glob('./skills/*.md', { query: '?raw', eager: true })` in [`src/data/knowledge/index.ts`](../src/data/knowledge/index.ts). |
| **Skill Catalog Manifest** | [`src/data/knowledge/skills/catalog.json`](../src/data/knowledge/skills/catalog.json) | Declares each built-in skill's `id`, `name`, `category` (`workflow` \| `module`), optional `defaultPinMode`, `owns`, `relatedSkills`, `triggerHint`, and `.md` filename. |
| **Curated Example Hook** | [`src/services/knowledge/protocol.ts`](../src/services/knowledge/protocol.ts) | `buildSkillBodyWithExamples()` declaratively attaches `BUNDLED_EXAMPLES` tagged with `attachToSkills` in [`src/data/examples/catalog.json`](../src/data/examples/catalog.json): `draft_craft` (Continuous Oner *Edges in the Wind*, Multi-Cam *Halfway Up*, Ensemble Montage *The Grand Continental*), `drone_pov` (*Past the Laundry Line*), `timed_execution` (*Museum Heist*), and `scene_continuation` (*Under the Glass - Part 2* & *No Taste - Part 2*). |
| **User Overrides & Custom Skills** | `localStorage` via [`src/ui/aiSkillsStore.ts`](../src/ui/aiSkillsStore.ts) | Persists user-created custom skills, pin overrides, and body edits; portable via JSON Context Packs ([`agentContextCodec.ts`](../src/ui/agentContextCodec.ts)). |

### Skill Graph & Overlap Guard (`catalog.json` vs. YAML Frontmatter)

Built-in skills keep all metadata centralized in [`catalog.json`](../src/data/knowledge/skills/catalog.json) instead of YAML frontmatter inside `.md` files so skill Markdown stays 100% pure prompt text (zero YAML parser dependency, zero risk of frontmatter leaking into prompts, and zero extra Zone 1 tokens). `resolveSkillCatalog()` in [`src/data/knowledge/index.ts`](../src/data/knowledge/index.ts) deterministically enforces three invariants at load/test time:
- **Exclusive Ownership (`owns`)**: Each built-in skill declares the tags, Macro-Blocks, or concepts it owns; claiming the same token across two skills fails `npm test`.
- **Valid Cross-Links (`relatedSkills`)**: Every `relatedSkills` entry must reference another valid skill ID (never itself or a deleted ID).
- **Zero Orphan Files**: Every `.md` file under `src/data/knowledge/skills/` must be registered in `catalog.json`.

> [!TIP]
> **What about User Custom Skills?**
> User-created or imported custom skills intentionally stay lightweight (4 fields: `id`, `name`, `triggerHint`, `body`) without `owns` or `relatedSkills` checks—because users frequently write custom skills specifically to augment, specialize, or override built-in habits for their own style or target model.

### The 3-State Skill Machine & Cache Stability

Every built-in and custom skill resolves into **strictly one** mutually exclusive state per turn in [`composeAgentContext()`](../src/services/auteurKnowledge.ts):

1. **`Pinned`** (`pinMode: 'pinned'`): Injected directly into **Zone 1** (`systemInstruction` → `## Pinned Auteur Craft Skills`). Omitted from the Skill Directory and `load_auteur_skill` enum so it is never duplicated.
2. **`On-Demand`** (`pinMode: 'auto'`): Only its 1-line `id: triggerHint` entry appears in **Zone 1** (`## Available Skill Directory`). When relevant, the assistant loads the full `.md` body mid-turn via `load_auteur_skill`.
3. **`Muted`** (`pinMode: 'muted'`): Excluded from `systemInstruction`, Skill Directory, and `load_auteur_skill`.

> [!IMPORTANT]
> **Why Zero Passive Auto-Injection?**
> ScriptFlow never injects skills dynamically into `systemInstruction` based on what you type into the script. Mutating Zone 1 between turns invalidates **Gemini implicit prompt caching**. Keeping Zone 1 byte-stable and letting the model pull specialized skills via `load_auteur_skill` (or letting the user explicitly `Pin` a skill) preserves cache hits while keeping token usage lean.

---

## 2. Choosing the Right Layer (Foundation vs. Skill vs. Tool)

Before writing a new skill, place the capability in the layer that actually fits it:

| Layer | Put It Here When... | Examples |
|---|---|---|
| **Foundational Craft** (`foundational-craft.md`) | It defines *universal* worldview, mental model, basic 2-phase structure, core inline syntax, or chat adaptation that applies to **every** scene and survives across spec versions. | *Skilled film crew* mental model, Adaptive Discipline Lens, Diegetic Script Boundary, `{dialogue}`, `<foley>`, Beginner/Power-User rules. |
| **Default-Pinned Skill** (`defaultPinMode: "pinned"`) | It is an *empirical* production habit needed across most generations today, **but** power users or future video models may want to edit, mute, or swap it without altering the foundation. | [`production_guardrails.md`](../src/data/knowledge/skills/production_guardrails.md) (viewport coords, repetition mandate, anti-twitch, dialogue resolution, numbered `[CAM 01]` continuity). |
| **On-Demand Skill** (`src/data/knowledge/skills/*.md`) | It guides a *situational* workflow, specialized Macro-Block/Tag module, or genre/domain playbook that only some turns need. | `draft_craft`, `execution_craft`, `video_reference`, `token_mapping`, `image_reference`, `temporal_calibration`, `spatial_fences`. |
| **Dedicated Function Tool** (`src/services/tools/`) | Judgment in prose is unreliable or wasteful and **deterministic code** should read, compute, validate, transform, or batch data. | `get_script_source`, `inspect_lens_slice`, `propose_script_patch`, `propose_script_draft`, `report_audit_review`, `ask_question`, `load_auteur_skill`. |

### Developing Custom Function Tools When Prose Isn't Enough

Instructions tell the model *how to think*; **tools give the model verified hands and eyes**. ScriptFlow can add new local Function Tools whenever a capability is better solved deterministically in code than through prompt persuasion—for example:

- **Deterministic calculations** (duration budgets, cut-density math, token counting).
- **Structured inspection or filtering** (slicing specific characters, props, or camera slots without reading the whole script).
- **Schema-gated transformations** (deterministic conversions, tagless compilation, or multi-item batch helpers like multi-skill loading).

When adding a new tool, wire it cleanly across the services boundary (zero React/DOM in `src/services/`):
1. Register the tool name in `SCRIPT_TOOL_NAMES` ([`src/services/knowledge/types.ts`](../src/services/knowledge/types.ts)).
2. Add its `ScriptToolDefinition` metadata and default protocol guidance in `BUILTIN_SCRIPT_TOOLS` and focus routing in [`src/services/knowledge/protocol.ts`](../src/services/knowledge/protocol.ts) / [`src/services/auteurKnowledge.ts`](../src/services/auteurKnowledge.ts).
3. Define its JSON Schema in [`src/services/tools/declarations.ts`](../src/services/tools/declarations.ts).
4. Implement a pure handler under `src/services/tools/handlers/` and dispatch it in [`src/services/scriptTools.ts`](../src/services/scriptTools.ts).

> [!NOTE]
> **Layer 2.5 Quick Scan (`gemini-decision-2`)**: Quick Scan intentionally remains a fast UI-triggered layer (escalating flagged items to chat on click) rather than an exposed agent Function Tool, avoiding audit-tool routing ambiguity alongside `inspect_lens_slice` while we finalize the craft knowledge layer.

---

## 3. Deep Dive: How to Write Best-in-Class Skills

### Rules of Thumb

1. **One Job, Grouped-Category Granularity & Sharp `triggerHint`**
   - Group **3–8 related tags, Macro-Blocks, or rules** by craft category (e.g., `spatial_fences` covers `[BLOCK]`, `[STATE IN]`/`[STATE OUT]`, `[LIGHT]`, and Tier-2 tags) rather than creating tiny 1-tag-per-skill files that bloat the directory and burn extra `load_auteur_skill` round-trips.
   - Write `triggerHint` as an *actionable loading condition* (when to call `load_auteur_skill`), not a marketing blurb:
     - ❌ *Weak*: `"Everything about characters and voices in movies."`
     - ✅ *Sharp*: `"Load when @image, @audio, or @actor references appear in the script or Scene Brief: isolating bindings in Phase 1 Staging, separating facial identity from fresh wardrobe, and using canonical names downstream."`

2. **MECE Anti-Duplication & Zero Overlap with Zone 1**
   - Declare exclusive `owns` tokens in `catalog.json` so two built-in skills never claim the same tag or Macro-Block. Cross-reference related skills via `relatedSkills` (or say *"Load `temporal_calibration` for tempo budgets"*) instead of copying prose across skills.
   - Never restate `foundational-craft.md` or `## Tool & Safety Protocol` inside a skill; spend your token budget strictly on *net-new* craft, examples, and pitfalls.

3. **Hybrid Formatting (Prose for Intent, Bullets/Tables for Mechanics)**
   - Use **1–2 sentences of prose** at the top to establish *why* the skill exists and when it is appropriate to flex it.
   - Use **crisp bullets or compact tables** for concrete syntax, thresholds, and anti-patterns so the model scans and recalls exact tokens accurately—and so you can evaluate rules one line at a time.

4. **Granular vs. Full Examples (Show, Don't Anchor)**
   - Reasoning models mirror concrete examples far more faithfully than extra paragraphs—match example scope to the skill's granularity:
     - **Tag / dimension modules** (`spatial_fences`, `token_mapping`, `image_reference`): use **1–4 isolated lines** showing exact syntax without biasing the model toward a specific genre or mood.
     - **Document-level workflows** (`draft_craft`, `video_reference`): use a multi-block skeleton or attach curated full scripts from `BUNDLED_EXAMPLES` via [`protocol.ts`](../src/services/knowledge/protocol.ts) so whole scripts aren't duplicated inside rules prose.
   - For **Pinned** Zone 1 skills, prefer **1-line inline examples** so every turn stays token-lean.

5. **Preserve Diegetic, Version-Agnostic & Platform-Agnostic Purity**
   - **Never** embed generative video vendor names, video model names, or external wrapper dialects.
   - **Never** hardcode spec version strings (e.g., `v0.4.0`) inside skill prose unless a parser contract truly requires it; versions are tracked in code (`AUTEUR_KNOWLEDGE_VERSION`).
   - **Never** let framework meta-vocabulary (`Macro-Block`, `Macro-State`, `Sub-State`, `Audit Lens`) leak inside example `[LOGIC]`, `[INTENT]`, `[AESTHETIC]`, `[OPENING]`, or `[EXECUTION]` script blocks—script content must remain 100% diegetic.

6. **Right-Sized Rules Budget & Pin Discipline**
   - Target **~150–400 words for rules and guidance prose** (curated whole-script examples dynamically attached to document-level workflows do not count against this rules budget).
   - Keep **default-pinned** built-in skills to at most **one** (`production_guardrails`). Everything situational belongs in `On-Demand`.

### Recommended 3-Part Skill Anatomy (Template)

Use this structure when authoring or upgrading any module or workflow skill:

```markdown
# <Skill Name>

<1-2 sentences explaining the creative intent, scope, and when to adapt flexibly.>

## Rules & Decision Guide
- **<Rule Name>**: <Concrete, observable instruction or decision threshold.>
- **<Rule Name>**: <Concrete instruction—never repeat Zone 1 rules.>

## Canonical Example
```text
<3-6 lines of clean, diegetic Auteur Script demonstrating the exact pattern>
```

## Common Pitfalls
- Avoid `<anti-pattern>` -> Prefer `<clean fix>`.
```

### Anti-Patterns to Avoid
- **Laundry-List Personas**: Don't open skills with 8 job titles (*"You are a gaffer, DP, costume designer..."*); `foundational-craft.md` already activates the Adaptive Discipline Lens.
- **Zone 1 Contradictions**: Always cross-check thresholds and terminology against `foundational-craft.md` and `temporal_calibration.md` (e.g., never use `"beats"` or `"steps"` to describe `Macro-State` / `Sub-State` in instructions).
- **Rigid Handcuffs on Creative Exploration**: State *why* a guardrail exists so the model knows when a deliberate creative choice overrides a heuristic.
- **Forcing Prose Where Code Belongs**: If you catch yourself writing 20 lines explaining how to count or parse lines manually, build or extend a deterministic Function Tool instead.

---

## 4. Built-In Skill Catalog (Index)

All 12 built-in skills registered in [`src/data/knowledge/skills/catalog.json`](../src/data/knowledge/skills/catalog.json). Click any link to read or edit its authoritative Markdown file:

| Skill ID | Category | Default Pin | Purpose | Source File |
|---|---|---|---|---|
| `draft_craft` | `workflow` | `On-Demand` | Phase 1 Staging (including leading `[CAM 01]`/`[CAM]` in `[OPENING]` and invariant `[AESTHETIC]` strip-down) & Phase 2 Execution blueprint, pre-flight ledger, and 3 curated topology examples (*Edges in the Wind*, *Halfway Up*, *The Grand Continental*). | [`draft_craft.md`](../src/data/knowledge/skills/draft_craft.md) |
| `execution_craft` | `module` | `On-Demand` | Deep `[EXECUTION]` directing: topology `[CAM]` rules, breaking reference lock via excluded landmarks, `CU` vs. `EWS`/`WS` scale restraint & negative space, finer viewport sub-zones, split-clause `{dialogue}`, selective `<foley>`, and line rhythm. | [`execution_craft.md`](../src/data/knowledge/skills/execution_craft.md) |
| `video_reference` | `module` | `On-Demand` | Non-continuation `@videoX` handling: style/rhythm/lighting reference, choreography/staging blockout reference, and reverse-engineering a clip into a standalone script (zero `[CONTINUITY PROTOCOL]`). | [`video_reference.md`](../src/data/knowledge/skills/video_reference.md) |
| `scene_continuation` | `module` | `On-Demand` | Clip continuation & `[CONTINUITY PROTOCOL]`: forward `@videoX` extensions, boundary still `@imageX` + ground-truth `@audioX` continuations, prequel lead-ins, and multi-cam opening/closing edit buffers. | [`scene_continuation.md`](../src/data/knowledge/skills/scene_continuation.md) |
| `token_mapping` | `module` | `On-Demand` | Alphanumeric `letters + digit` `Description -> TOKEN` shorthands (`LAX1`, `PRT1`, `NOW1`, `MEM1`, `MR01`) for competing `[AESTHETIC]` states with back-and-forth recall. | [`token_mapping.md`](../src/data/knowledge/skills/token_mapping.md) |
| `image_reference` | `module` | `On-Demand` | Open-ended `@image`/`@audio` roles with inline `[INTENT]` placement by default (any count), selective-steering `[REFERENCES]` trigger, explicit location/cutout steering vs. light cast portraits, single-use inline `[AESTHETIC]` prop refs, and `[UNUSED MATERIALS]`. | [`image_reference.md`](../src/data/knowledge/skills/image_reference.md) |
| `temporal_calibration` | `module` | `On-Demand` | Intuition-first pacing: even-distribution tempo dial, multi-`[CAM]` rapid-cut density contrast, spoken dialogue word reality check (~2–2.5 words/sec), anti-float guidance, and live Pacing ledger. | [`temporal_calibration.md`](../src/data/knowledge/skills/temporal_calibration.md) |
| `timed_execution` | `module` | `On-Demand` | Opt-in timestamp direction (loaded only when explicitly requested): `[00:00.0 - 00:00.0]` vs. sparse `[START AT 00:06]` anchors, prefix placement before `[CAM]`, `<=2s` anti-slip dialogue ordering, and quiet `<stillness>` silence anchors. | [`timed_execution.md`](../src/data/knowledge/skills/timed_execution.md) |
| `spatial_fences` | `module` | `On-Demand` | Single-tag scoped opt-in Sub-State extensions: primary tags (`[BLOCK]`, `[ENV]`, `[VFX]`, `[TRANS]`/`[EDIT]`) plus a user-confirmed Custom Sub-State Tag Framework inheriting `execution_craft`. | [`spatial_fences.md`](../src/data/knowledge/skills/spatial_fences.md) |
| `first_person_pov` | `module` | `On-Demand` | Additive embodied first-person POV craft: optical cone & single-focal-zone openings, asymmetric side-light orientation, passed-landmark turns, lens-first lower-edge limbs, active voice `@ref` retention, mirror eye-lock & clearance, multi-cut POV/reverse light inversion, and zero-distance occlusion pivots. | [`first_person_pov.md`](../src/data/knowledge/skills/first_person_pov.md) |
| `drone_pov` | `module` | `On-Demand` | Standalone aerial FPV, cinewhoop, and stabilized cinema drone POV craft: `[CAM FPV]` vs. `[CAM AERIAL]` slot choice, flight mode physics lock, unbodied lens law (zero aircraft nouns), chasm-gap separation & pre-sighted threshold sightlines, `180°` pivot clearance, level portal entries, pitch-sign bridges, portal `[ENV]` swaps, `(O.S.)` reveal timing, empty-airspace `[CAM FPV] -> <foley>` chains, and 10s / hybrid-dialogue maneuver budgets. | [`drone_pov.md`](../src/data/knowledge/skills/drone_pov.md) |
| `production_guardrails` | `module` | **`Pinned`** | Always-on empirical habits: viewport coordinates & sub-zones, `EWS`/`WS` scale restraint, two-hand accounting, multi-cam stitch buffers, dialogue resolution, and positive diegetic acoustic framing & room-tone anchoring. | [`production_guardrails.md`](../src/data/knowledge/skills/production_guardrails.md) |

---

## 5. Evaluating a Skill (Practical Loop)

1. **Trigger Accuracy (Trace Inspector)**: Run 2–3 prompts that *should* trigger the skill (`On-Demand`) and 1–2 that shouldn't. Verify in Trace Inspector whether `load_auteur_skill` fires cleanly without over-triggering. If missed, sharpen `triggerHint` first.
2. **First-Try Craft & Linter Pass**: Check whether generated drafts/patches pass ScriptFlow's deterministic linter on the first try without self-repair loops.
3. **A/B Mode Test (`Pinned` vs. `On-Demand` vs. `Muted`)**: Toggle the skill in Context Inspector → **Skills** on the same prompt to confirm the skill measurably improves output rather than adding noise.
4. **Diegetic & Meta-Leakage Check**: Confirm `[INTENT]` and `[LOGIC]` stay 100% diegetic (no `"Macro-State"`, `"Sub-State"`, or `"Audit Lens"` terms leaking into script text).

---

## 6. Quick Recipes

### For Users (No Code Needed — Context Inspector)
1. Open the AI Assistant sidebar → click the **Context Inspector** icon → **Skills** tab.
2. Click **+ Add Custom Skill**, supply a readable **Name**, lowercase `snake_case` **ID**, sharp **Trigger Hint**, and Markdown **Instructions**.
3. Set Pin Mode (`On-Demand` by default, `Pinned` for always-on Zone 1 rules, or `Muted` to disable temporarily).
4. Export/share customized Foundations, Skills, and Tool Protocols via **Export Context Pack (`.json`)**.

### For Developers (Adding a Built-in `.md` Skill)
1. Create `src/data/knowledge/skills/<skill_id>.md` using the 3-part anatomy above (LF line endings, platform-agnostic).
2. Add an entry in [`src/data/knowledge/skills/catalog.json`](../src/data/knowledge/skills/catalog.json) (set `"defaultPinMode": "pinned"` only if it is a universal Zone 1 default; otherwise omit).
3. Run `npm test && npm run lint && npm run build` to verify catalog resolution (`tests/ui/aiSkills.test.ts`), schema/purity checks (`tests/ui/auteurKnowledge.test.ts`), and bundle build.
4. Update the Section 4 index table above and bump `AUTEUR_KNOWLEDGE_VERSION` in [`src/services/knowledge/types.ts`](../src/services/knowledge/types.ts) when shipping a milestone knowledge update.
