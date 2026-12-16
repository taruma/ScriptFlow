<div align="center">
  <img src="public/SCRIPTFLOW - WHITE.png#gh-dark-mode-only" alt="ScriptFlow — Draft the World. Direct Every Beat." width="460" />
  <img src="public/SCRIPTFLOW - BLACK.png#gh-light-mode-only" alt="ScriptFlow — Draft the World. Direct Every Beat." width="460" />

  # ScriptFlow

  **Auteur Script Editor & Scene Blueprint Studio**

  *Draft the World. Direct Every Beat.*
</div>

<p align="center">
  <a href="docs/release/v1.5.1.md"><img src="https://img.shields.io/badge/version-1.5.1-blue.svg?style=flat-square" alt="ScriptFlow v1.5.1" /></a>
  <a href="docs/GRAMMAR_CONTRACT.md"><img src="https://img.shields.io/badge/Auteur_Script-v0.4.0-emerald.svg?style=flat-square" alt="Auteur Script v0.4.0" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-yellow.svg?style=flat-square" alt="License MIT" /></a>
  <a href="#for-developers--contributors"><img src="https://img.shields.io/badge/tests-560%20passed-brightgreen.svg?style=flat-square" alt="Vitest 560 Passed" /></a>
</p>

<p align="center">
  <a href="#why-auteur-script"><strong>✨ Why Auteur Script</strong></a> •
  <a href="#your-first-auteur-script-in-60-seconds"><strong>✍️ 60-Second Guide</strong></a> •
  <a href="#how-scriptflow-brings-auteur-script-to-life"><strong>🎛️ The 6 Views</strong></a> •
  <a href="#take-auteur-script-everywhere-agent-skill"><strong>🤖 Agent Skill</strong></a> •
  <a href="#quickstart"><strong>🚀 Quickstart</strong></a>
</p>

---

## What is ScriptFlow?

**ScriptFlow** is a browser-local studio built around **Auteur Script (`v0.4.0`)**—a plain-text, 100% platform- and model-agnostic scene language designed so anyone can turn a story idea into a clear, directable scene, even if you've never written a screenplay before.

Everything in ScriptFlow—from the guided editor to the visual map, timeline simulator, continuity checks, and exports—lives inside a single **Auteur Script** text file that you own. No account, no server, and no lock-in.

https://github.com/user-attachments/assets/03c9c92b-c7dd-4d50-a036-ba8be47fe767

<p align="center"><sub>Workspace tour — switching between Live, Graph, Timeline, Source, and Export from one Auteur Script.</sub></p>

---

## Why Auteur Script?

Have a vivid scene in your head, but freeze when you stare at a blank screenplay page?

Traditional screenwriting mixes camera angles, body movement, lighting, dialogue, and sound into dense paragraphs and rigid Hollywood margins. **Auteur Script** solves that with a simple, human-readable **two-phase blueprint**:

1. **Phase 1 — Staging (Set the World Before Camera Rolls):** Lock *why* the scene exists, the physical rules of the space, the visual & acoustic mood, and the motionless opening frame.
2. **Phase 2 — Execution (Direct Moment by Moment):** Write each moment on its own line (**Macro-State**), and use `->` to separate camera, physical action, spoken lines, and sound (**Sub-States**) so nothing gets lost or tangled.

Because every dimension stays cleanly separated, **Auteur Script** is easy for beginners to read, easy for directors to verify continuity, and portable across any creative tool or workflow.

---

## Your First Auteur Script in 60 Seconds

You don't need screenplay jargon to read or write an **Auteur Script**. Here is a complete two-line scene:

```text
[INTENT]
Create a tense quiet handoff in a late-night diner, featuring @image1 as Miller (voice: @audio1) as he passes a brass locker key across the counter without drawing attention.

[LOGIC]
Keep the diner counter as the 180-degree axis with Miller positioned frame-left facing screen-right and the brass key held in his right hand before resting on the laminate. Ground all sound strictly in physical movement, quiet speech, and diner ambience.

[AESTHETIC]
Location: late-night chrome-and-formica diner with a scratched laminate counter and rain-streaked front window -> LOC01
Wardrobe: Miller in a damp charcoal wool coat over a rumpled grey flannel shirt
Lighting: warm overhead tungsten pendant above the counter, cool blue neon reflection on wet glass
Palette: warm amber, muted slate, brushed chrome, deep charcoal
Audio: soft refrigerator hum, distant rain pattering on window glass

[OPENING]
[CAM 01] MS at eye level across the laminate counter in LOC01. Frame-left, Miller sits facing screen-right with a brass key resting flat under his right palm.

[EXECUTION]
[CAM 01] -> [ACT] Miller slides the brass key forward across the counter with his right hand -> <metal scraping softly on laminate>
[CAM 01] PUSHING IN slightly -> [ACT] Miller keeps his eyes fixed toward screen-right -> Miller says (low, steady) {Check the locker before dawn.} -> [ACT] Miller folds his right hand calmly back into his lap
```

### How It's Structured

| Phase | Sections (**Macro-Blocks**) | What You Write Here |
|---|---|---|
| **Phase 1 — Staging** *(Before motion begins)* | `[INTENT]` `[LOGIC]` `[AESTHETIC]` `[OPENING]` | **Why** the scene exists, the **physical rules** of the room, the **look & sound** (plus optional shorthand like `LOC01`), and the **opening still frame**. |
| **Phase 2 — Execution** *(Rolling timeline)* | `[EXECUTION]` | Each line is one moment (**Macro-State**). Inside a line, `->` chains single-focus **Sub-States** so camera, action, dialogue, and sound never collide. |

### The 6 Building Blocks Inside `[EXECUTION]`

| What You Want to Direct | Auteur Script Syntax | Quick Example |
|---|---|---|
| **Camera** | `[CAM 01] ...` or `[CAM] ...` | `[CAM 01] PUSHING IN slightly` *(or `[CAM 01] ->` to hold, `[CAM 02] CU ...` to cut)* |
| **Physical Action** | `[ACT] ...` | `[ACT] Miller slides the brass key forward with his right hand` |
| **Spoken / Sung Line** | `Name says (tone) {line}` | `Miller says (low, steady) {Check the locker before dawn.}` |
| **Sound Effect (Foley)** | `<sound>` | `<metal scraping softly on laminate>` |
| **Optional Music** | `(music cue)` | `(warm solo cello)` |
| **Optional On-Screen Text** | `【text】` | `【3:14 AM】` |

> Don't worry about memorizing tags—**Live Mode** gives you structured cards, inline highlighting, and `->` / `Enter` shortcuts as you type, plus **15 forkable example families (20 scripts)** you can remix and learn from. When you want the complete specification, see the [**Glossary**](docs/GLOSSARY.md) and [**Grammar Contract**](docs/GRAMMAR_CONTRACT.md).

---

## How ScriptFlow Brings Auteur Script to Life

Switch freely between **6 views** at the top of the workspace—every view reads directly from your **Auteur Script** plain text and updates in real time:

### 1. `Live` — Guided Staging & Execution Editor
Write **Staging** on the left and **Execution** on the right with a resizable split divider. Break Macro-State lines into indented `↳` Sub-States, reorder with drag-and-drop, and hover subtle margin dots for instant continuity hints.

<p align="center"><img src="public/preview-live.jpg" alt="ScriptFlow Live split editor showing Phase 1 Staging and Phase 2 Execution" width="880" /></p>

### 2. `Graph` — Visual Story & Camera Map
See your **Auteur Script** as a spatial blueprint: characters, `[AESTHETIC]` lookbook tokens, camera setups, and every Macro-State grouped into **Shot Chambers** with curved `RECALL` lines whenever you return to an earlier camera.

<p align="center"><img src="public/preview-graph.jpg" alt="ScriptFlow Graph view showing Shot Chambers, RECALL arcs, and Object Inspector" width="880" /></p>

### 3. `Timeline` — Pacing & Rhythm Simulator
Preview how your `[EXECUTION]` lines play out in real time. Watch a 60fps playhead sweep across **Visual** (`Camera`, `Action`, `Blocking`) and **Audio** (`Dialogue`, `Foley`, `Score`) tracks, turn on an optional pacing metronome or cut chimes, scrub through a cue-card filmstrip, or dock a local reference video to check timing side by side.

https://github.com/user-attachments/assets/107d08d1-5c53-4d19-b0e9-99c3f8517afd

<p align="center"><sub>Timeline view — 60fps playback across Visual and Audio lanes synced with the Cue Card strip.</sub></p>

### 4. `Source` — Clean Plain-Text Editor
Prefer editing your **Auteur Script** as pure text? Switch to a centered, distraction-free editor with **Find & Replace** (including Regex), **Safe Symbol Rename** (rename a character, `@ref`, or `[CAM 01]` everywhere at once), drag-and-drop `.txt`/`.md`/`.json` import, and one-click formatting.

### 5. `Export` — Prompt & Prose Studio
Turn your **Auteur Script** into ready-to-use outputs:
- **Rule-Based Recipes:** Switch between **Split by Type**, **Shot List**, **Chronological**, or your own custom saved rules—with live word/character/token counts and tag-free text export.
- **Optional AI Rewrite:** Turn your script into a natural **Brief** (a 3-paragraph story pitch), **Refine** rule-based output, or convert it into flowing **Prose**.
- **Portable Packs & History:** Share export recipes as `.json` packs and revisit past AI rewrites anytime.

<p align="center"><img src="public/preview-export.jpg" alt="ScriptFlow Export Studio showing Rules sidebar and formatted Markdown preview" width="880" /></p>

### 6. `Eval` — Post-Generation Video Evaluation
Drop in a generated video clip and evaluate how faithfully it followed your **Auteur Script**:
- **Plain-English Spec, Brief & Off-Script Gate:** Translates your script into zero-jargon checks with a `Scene & Premise Match` gate, optional context-only **Eval Brief & References** (with 1-click AI Brief import), holistic `0–3` adherence scorecards, and a `Primary Failure Mode` diagnostic.
- **Telemetry & Signal Matrix:** Inspect probability distributions, `Temporal Drift (M1 → Mn)`, an interactive `[TRACK] × [S1..Sn]` heatmap (`DIALOGUE`, `FOLEY`, `SCORE`, and dynamic `[TAG]` tracks) with `Ignore Audio` / `Tracks & Moments` scope filters, and IndexedDB `v6` run history with baseline `±Δ` comparisons.

---

## Built-In Safety Nets & Optional Extras

- **15 Forkable Example Families (20 Scripts):** Explore *Halfway Up*, *Edges in the Wind*, *The Grand Continental*, *Past the Laundry Line*, *Museum Heist*, *Catch Me If You Clay*, multi-part **Video Continuation** series (*No Taste*, *Under the Glass*), and **Vector Film Extras**—click **Fork to Edit** to remix any scene, or **Watch Clip** where available.
- **Deterministic Continuity Linter:** Quietly flags common pitfalls like confusing screen directions (`stage-left` vs. `frame-left`), camera redefinition drift, or unresolved dialogue lines before you export.
- **Local Script Library & Version History:** Organize drafts into folders and tags, press `⌘K` / `Ctrl+K` to jump between scripts, and inspect automatic snapshots or a visual **Lineage Map** whenever you branch a scene.
- **Optional AI Co-Writer (Bring Your Own Gemini Key):** Connect your own Gemini API key (stored strictly in your browser) to brainstorm in **Plan** (with interactive clarifying questions), draft or edit in **Write** (with hover-to-diff margin previews), and run fast **Quick Scan** or deep reviews in **Audit**.
- **4 Reading Themes:** Switch between **Light**, **Warm**, **Dark**, and **Pure Black (OLED)**, adjust text size, and toggle inline guides in Settings.

---

## Take `auteur-script` Everywhere (Agent Skill)

ScriptFlow ships with the standalone **`auteur-script`** skill inside [`.agents/skills/auteur-script/`](.agents/skills/auteur-script/SKILL.md), packaged with the release so external AI coding or writing agents know **Auteur Script** out of the box.

What's inside the skill bundle:
- **[`SKILL.md`](.agents/skills/auteur-script/SKILL.md) & Craft References:** Teaches agents the exact `v0.4.0` syntax, beginner-friendly clarifying interviews, camera/blocking craft, POV/drone scenes, and 5-Lens continuity audits.
- **Worked Examples:** Ready-to-study Auteur Script templates in [`.agents/skills/auteur-script/examples/`](.agents/skills/auteur-script/examples/).
- **Zero-Dependency CLI (`scripts/auteur-cli.mjs`):** Inspect, lint, slice for review, patch, format, and export tag-free prose directly with Node.js:

```bash
node .agents/skills/auteur-script/scripts/auteur-cli.mjs inspect path/to/script.txt --annotate
node .agents/skills/auteur-script/scripts/auteur-cli.mjs lint path/to/script.txt
node .agents/skills/auteur-script/scripts/auteur-cli.mjs tagless path/to/script.txt
```

---

## Quickstart

### Prerequisites
* [Node.js](https://nodejs.org/) (`v18+` recommended) and `npm`

### Run ScriptFlow Locally
```bash
# 1. Clone the repository
git clone https://github.com/taruma/ScriptFlow.git
cd ScriptFlow

# 2. Install dependencies
npm install

# 3. Start the local studio
npm run dev
```

Open `http://localhost:3000` in your browser, explore any of the **15 curated example families (20 scripts)** (or start a fresh scene), and start writing.

### Privacy & Backups
- **100% browser-local:** Your scripts, snapshots, reference assets, and preferences stay in browser `IndexedDB` and `localStorage`—no backend required.
- **Optional AI key:** If you connect a Gemini API key, it stays in `localStorage` (or tab-only `sessionStorage`) and is only sent directly to the Gemini API when you submit a prompt, run a Quick Scan, or upload reference media.
- **Back up anytime:** Use `File ▾ → Backup All Scripts` to export a portable `.json` backup of your library.

---

## Essential Keyboard Shortcuts

| Shortcut | Action | Where |
| :--- | :--- | :--- |
| `⌘K` / `Ctrl+K` | **Quick Switch** | Jump across active, archived, and example scripts |
| `⌘Z` / `Ctrl+Z` | **Undo** | Document edits (`Live` & `Source` modes) |
| `⇧⌘Z` / `Ctrl+Y` | **Redo** | Document edits (`Live` & `Source` modes) |
| `->` / `Enter` | **Split Sub-State** | Start the next `↳` Sub-State in `Live` Execution |
| `Alt + ↑` / `↓` | **Reorder Sub-State** | Move the focused Sub-State up or down |
| `Backspace` | **Merge Sub-State** | At the start of an indented `↳` Sub-State |
| `↑` / `↓` | **Navigate** | Move between Sub-States, or Library/History rows |
| `Esc` | **Close / Blur** | Dismiss popups, clear Graph focus, or exit field |

---

## For Developers & Contributors

<details>
<summary><strong>🛠️ Expand technical details, commands, architecture, JSON IR, and full documentation map</strong></summary>

### Version Separation
- **ScriptFlow Application (`v1.5.1`):** Tracks the editor UI, Graph View, Timeline View, Prompt Export Studio, Video Evaluation (`Eval`), local Library & Version History, and BYOK AI Assistant in `package.json`, [`CHANGELOG.md`](CHANGELOG.md), and [`docs/release/v1.5.1.md`](docs/release/v1.5.1.md).
- **Auteur Script Specification (`v0.4.0` — Locked):** Tracks the canonical inline syntax, deterministic Script Supervisor linter, and programmatic JSON IR schema (`AUTEUR_IR_SCHEMA_VERSION = "0.4.0"`) separately in [`docs/SPEC_CHANGELOG.md`](docs/SPEC_CHANGELOG.md).

### Available Commands

| Command | Task | Description |
| :--- | :--- | :--- |
| `npm run dev` | **Local Studio** | Starts Vite development server at `http://localhost:3000` |
| `npm test` | **Unit Test Suite** | Runs `560` deterministic tests across `47` files via Vitest |
| `npm run lint` | **Type Check** | Runs strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run build` | **Typecheck & Bundle** | Runs `tsc --noEmit && vite build` to emit `dist/` |
| `npm run preview` | **Preview Build** | Serves the production Vite build locally |

### Architecture & Programmatic IR

ScriptFlow enforces a strict pure-core boundary: **`src/core/` contains zero React, zero DOM, and zero `localStorage` dependencies**, deriving AST, extracted metadata, diagnostics, highlights, and JSON envelopes synchronously from `rawText`.

```mermaid
graph TD
  L1["Pure Core Engine (src/core/: AST, Parser, Highlighter, Extractor, Linter, History, JSON IR/Patch/Slicer, Eval)"] --> L2["Services & UI State (src/services/: AI Knowledge, Tools, Gemini · src/ui/: Library, Graph Layout, Labels, Settings)"]
  L2 --> L3["Presentational React Shell (src/components/: Live 40/60, Graph View, Timeline View, Source, Export Studio, Eval, Library, History, AI Canvas, Debug)"]
```

- **Programmatic IR & Patch Engine:** Pure TypeScript + Zod `AuteurScriptIR`, `AuteurEnvelope`, transactional `applyAuteurPatch()`, `projectAuteurPatchPreview()`, Composable Lens Slicer (`AUDIT_LENS_PRESETS`), `getAuteurJsonSchemas()`, and a zero-cost-when-closed 5-tab Debug Drawer.

### Tech Stack
* **Pure Core & Schema Engine:** TypeScript (`7.0`), [Zod](https://zod.dev/) (`v4`)
* **UI & Styling:** [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/), [Lucide React](https://lucide.dev/), [Vite 8](https://vite.dev/)
* **Graph View & Drag-and-Drop:** [React Flow (`@xyflow/react`)](https://reactflow.dev/) (`v13`), [`@dnd-kit`](https://dndkit.com/)
* **Optional AI Runtime (BYOK):** [`@google/genai`](https://github.com/googleapis/js-genai) (Interactions API, `v1beta` Decisions API, Files API)
* **Local Persistence & Testing:** Browser IndexedDB + `localStorage`, [Vitest](https://vitest.dev/) (`560` tests across `47` files)

### Full Documentation Sitemap

| Document | Purpose |
|---|---|
| [`docs/release/v1.5.1.md`](docs/release/v1.5.1.md) | **ScriptFlow `v1.5.1`** release notes (AI Sidebar & Settings fixes, curated `0.4.0-k12` examples & Studio `Watch Clip` links). |
| [`docs/release/v1.5.0.md`](docs/release/v1.5.0.md) | **ScriptFlow `v1.5.0`** release notes (Video Evaluation `Eval` View, Multi-Key BYOK & `gemini-decision-2`, Folder Styles, Multi-`[CAM]` Timeline, `scene_continuation` `0.4.0-k11`). |
| [`docs/release/v1.4.0.md`](docs/release/v1.4.0.md) | **ScriptFlow `v1.4.0`** release notes (3-Column Prompt Export Studio, Library Topology & Family Archive, `drone_pov`, Craft Pack `0.4.0-k10`). |
| [`docs/release/v1.3.0.md`](docs/release/v1.3.0.md) | **ScriptFlow `v1.3.0`** release notes (Temporal Score Timeline View, AI & Studio Usage Dashboard, Context Profiles, Timestamps, Named Cameras). |
| [`docs/release/v1.2.0.md`](docs/release/v1.2.0.md) | **ScriptFlow `v1.2.0`** release notes (3-Pane Library & Archive, Asset Library, `Plan · Write · Audit`, 7-Tool Harness, Attachments & Cache Telemetry). |
| [`docs/release/v1.1.0.md`](docs/release/v1.1.0.md) | **ScriptFlow `v1.1.0`** release notes (AI Session History, Cache-Stable 3-Zone Prompts, Stepped `ask_question`, URL Deep-Linking). |
| [`docs/release/v1.0.0.md`](docs/release/v1.0.0.md) | **ScriptFlow `v1.0.0`** initial release notes, feature overview, and verification summary. |
| [`CHANGELOG.md`](CHANGELOG.md) | Keep-a-Changelog application release history (`v1.5.1`). |
| [`AGENTS.md`](AGENTS.md) | Operational engineering contract, architectural invariants, extension recipes, and Definition of Done. |
| [`docs/SPEC_CHANGELOG.md`](docs/SPEC_CHANGELOG.md) | Version history for the Auteur Script `v0.4.0` grammar, linter, and JSON IR specification. |
| [`docs/GLOSSARY.md`](docs/GLOSSARY.md) | Authoritative Auteur Script vocabulary (`Macro-Block`, `Macro-State`, `Sub-State`, `Sub-State Tag`, inline `[BLOCK]`) mapped to `src/core/types.ts`. |
| [`docs/GRAMMAR_CONTRACT.md`](docs/GRAMMAR_CONTRACT.md) | Locked `v0.4.0` syntax regexes, parser edge cases, Tagless export rules, and deterministic linter contracts. |
| [`docs/SCRIPT_SUPERVISOR_AUDIT_RULES.md`](docs/SCRIPT_SUPERVISOR_AUDIT_RULES.md) | Human-readable checklist of all 4 Scene Topologies, all 4 live linter rules, and all 5 Script Supervisor Audit Lenses (`Lens 1`–`Lens 5`). |
| [`docs/JSON_IR_SPEC.md`](docs/JSON_IR_SPEC.md) | Programmatic `AuteurScriptIR`, `AuteurEnvelope`, transactional `AuteurPatch`, Composable Lens Slicer, and Zod JSON Schema contracts. |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Plain-Text-as-Truth data flow, full module map, pure serializer contracts, and global Paste/Undo guards. |
| [`docs/UI_PHILOSOPHY.md`](docs/UI_PHILOSOPHY.md) | Asymmetric `40/60` Live, Source & Graph View layout principles, Waterfall editing, Library/History UX, AI Canvas UX, and 4-mode theme palette. |
| [`docs/GRAPH_VIEW.md`](docs/GRAPH_VIEW.md) | Technical architecture & plain-text extraction reference for the read-only Graph View (`src/ui/canvas/` + `src/components/canvas/`). |
| [`docs/UI_LABELING.md`](docs/UI_LABELING.md) | Single Source of Truth UI copy contract (`APP_META`, `MACRO_BLOCK_META`, `UI_LABELS`), Auteur Script UI vocabulary, and theme labels. |
| [`docs/AI_ASSISTANT_WALKTHROUGH.md`](docs/AI_ASSISTANT_WALKTHROUGH.md) | End-to-end guide to BYOK setup, `Plan`/`Write`/`Audit` focus, `Proceed to Write`, all 7 local AI tools, Quick Scan, Brief modal, Context Inspector, and Trace Inspector. |
| [`docs/AI_SKILLS_GUIDE.md`](docs/AI_SKILLS_GUIDE.md) | User & developer SSOT for authoring, evaluating, and cataloging Markdown AI skills (plus when to build a custom Function Tool). |

</details>

---

## Author & Sister Projects

* **Created by**: **Taruma Sakti** ([@taruma](https://github.com/taruma))
* **Sister Suite Projects**:
  * [**SceneFlow**](https://github.com/taruma/screenplay-sync) — Script-to-screen synchronization and adherence review studio.
  * [**StageFlow**](https://github.com/taruma/stageflow) — Interactive 3D camera-blocking diorama & choreography sketchbook.
* **Attribution**: If ScriptFlow inspires your writing, toolmaking, or cinema study, a shout-out or link back to [github.com/taruma/ScriptFlow](https://github.com/taruma/ScriptFlow) is always appreciated!

> [!WARNING]
> **Vibe-Coded Disclaimer**: This software was built through exploratory AI-assisted pair programming and rapid iterations. While backed by 560 unit tests and strict TypeScript checks, always back up important scripts (via `File ▾ → Backup All Scripts`).

---

## License

This project is licensed under the [MIT License](LICENSE).
