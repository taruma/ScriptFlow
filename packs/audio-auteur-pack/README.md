# Audio Auteur Script — Agent Context Pack (Markdown Review Staging)

This folder holds the human-reviewable Markdown sources for the **Audio Auteur Script** `auteur-agent-context-pack`, reviewed here **before** compiling to [`../audio-auteur-pack.json`](../audio-auteur-pack.json) and [`../../src/data/profiles/audio-auteur-pack.json`](../../src/data/profiles/audio-auteur-pack.json).

## Scope & Design Contract
- **Purpose**: Standalone, model-agnostic **Text-to-Audio** script authoring inside ScriptFlow (narrative soundscapes, multi-character audio drama, dry solo vocal, action + event-driven BGM, songs, and rap).
- **Zero Vendor Coupling**: 100% platform- and model-agnostic prose. No vendor names, model names, or `@ref` asset conventions.
- **Audio Triad (`[SPACE] -> [ACT] -> [AUDIO]`)**: Standalone Audio Auteur grammar—opening each Macro-State with one aggregate `[SPACE]` anchor (optionally prefixed by `[0.0s:7.0s]`), directing physical/blocking beats via `[ACT]` (supporting implicit sound inference or chained `<sound>`), and delivering `{dialogue}` (`says`/`sings`/`raps`) plus descriptive `<sound / vocal / timed hold>` cues alongside `[AMBIENT]` and `[MUSIC]` / `[BGM]` / `(<description>)`.
- **Deferred Core Parser Note**: Current `src/core/parser.ts` still treats `[0.0s:7.0s] [SPACE] ...` as `dimension: "plain"` until multi-tag/timestamp prefix support is added in a separate pass; `enforceToolLinterGate` remains `true`.

---

## Planned `.json` Pack Configuration

### 1. Core Foundation & Tool Protocol
- **`foundationalCraftOverride`**: Replaced by [`foundational-craft.md`](./foundational-craft.md).
- **`enforceToolLinterGate`**: `true` (`@ref` tokens remain isolated from `[EXECUTION]`, spatial coordinates avoid `stage-left`/`stage-right`, and spoken `says` lines resolve into `[ACT]`, `<sound/vocal/hold>`, `[MUSIC]`/`[BGM]`, `(<description>)`, or `[AMBIENT]`).
- **`toolOverrides`** *(see [`tool-overrides.md`](./tool-overrides.md))*: Updates `propose_script_draft`, `propose_script_patch`, `inspect_lens_slice`, `report_audit_review`, and `ask_question` guidance so the assistant targets Audio Staging (`[VOICES]`, `[SOUNDSTAGE]`) and Audio Sub-States (`[0.0s:7.0s]`, `[SPACE]`, `[ACT]`, `[AMBIENT]`, `[MUSIC]`/`[BGM]`, `(<description>)`, `<sound/vocal/hold>`, `says`/`sings`/`raps`).

### 2. Custom Audio Skills (`customSkills`)
*(Exact metadata in [`skills/CATALOG.md`](./skills/CATALOG.md))*

| Skill ID | Category | Default Pin | Trigger / Purpose | Source |
|---|---|---|---|---|
| `audio_guardrails` | `module` | **`pinned`** | Always-on Text-to-Audio habits: `[SPACE] -> [ACT] -> [AUDIO]` triad, `<sound/vocal/hold>` cues, `[AMBIENT]`, `(<description>)`/`[MUSIC]`/`[BGM]`, single opening `[SPACE]`, Audio Repetition Mandate, one language per `{line}`, accents in `[VOICES]`, and syntax hygiene. | [`skills/audio_guardrails.md`](./skills/audio_guardrails.md) |
| `audio_draft_craft` | `workflow` | `auto` (On-Demand) | Loaded before `propose_script_draft`: lean Phase 1 Staging (`[INTENT]` with duration, `[LOGIC]`, `[AESTHETIC]`, `[VOICES]`, `[SOUNDSTAGE]`), Phase 2 `[EXECUTION]` blueprint, pre-flight ledger, and curated audio archetypes (Dry Solo, Bilingual Drama, Song Mode, Action). | [`skills/audio_draft_craft.md`](./skills/audio_draft_craft.md) |
| `audio_execution_craft` | `module` | `auto` (On-Demand) | Deep `[EXECUTION]` directing: `[SPACE] -> [ACT] -> [AUDIO]` triad, `<sound/vocal/hold>`, `[AMBIENT]` + `[MUSIC]`/`[BGM]`/`(<description>)` Repetition Mandate, bilingual `{line}` splitting, interrupted banter (`—`), and native BPM song prosody. | [`skills/audio_execution_craft.md`](./skills/audio_execution_craft.md) |
| `audio_timing_and_pacing` | `module` | `auto` (On-Demand) | Event-ordered default for drama vs. `[0.0s:7.0s]` leading timing prefix for songs/timed cues, descriptive `<...>` audible holds, and spoken word-count & BPM syllable capacity checks. | [`skills/audio_timing_and_pacing.md`](./skills/audio_timing_and_pacing.md) |

### 3. Built-In Visual Skills Muted (`skills.skillOverrides`)
All 8 visual built-in skills are set to `pinMode: "muted"` so visual rules never leak into Audio Auteur Scripts:
- `draft_craft` → `muted`
- `execution_craft` → `muted`
- `production_guardrails` → `muted`
- `spatial_fences` → `muted`
- `image_reference` → `muted`
- `video_reference` → `muted`
- `temporal_calibration` → `muted`
- `token_mapping` → `muted`

### 4. Quick Scan Rules (`quickScanRules`)
*(Full rule definitions in [`quick-scan-rules.md`](./quick-scan-rules.md))*

- **Muted (`enabled: false`) — 9 visual-only rules**: `doc_opening_motion`, `doc_opening_audio`, `doc_eyeline_parity`, `doc_s0_s1_handoff`, `doc_wear_persistence`, `state_single_dimension`, `state_cam_visibility`, `state_hand_allocation`, `state_montage_anchor`
- **Audio-Tailored Active Overrides — 3 rules**: `doc_intent_shotlist`, `state_lookbook_bleed`, `state_ambient_foley`
- **Kept Active Unchanged — 4 universal rules**: `doc_diegetic_purity`, `doc_brief_specs`, `doc_brief_media`, `state_dialogue_language`
- **Proposed Audio Custom Rules (`customRules`) — 4 rules**: `audio_space_singleton`, `audio_language_isolation`, `audio_syntax_purity`, `audio_repetition_mandate`

---

## Native Parser & Graph View Support
- Spoken (`Speaker says in <Lang> (delivery) {line}`), sung (`Speaker sings ... {lyrics}`), and rapped (`Speaker raps ... {lyrics}`) lines, `[ACT]`, `<foley/vocal/hold>`, and `(<description>)` all parse natively in ScriptFlow's `src/core/parser.ts`—getting Live/Source syntax highlighting, JSON IR round-tripping, and sculpted Graph View rendering.
