# Audio Auteur Script — Agent Context Pack (Markdown Review Staging)

This folder holds the human-reviewable Markdown sources for the **Audio Auteur Script** `auteur-agent-context-pack`, compiled to [`../audio-auteur-pack.json`](../audio-auteur-pack.json).

## Scope & Design Contract
- **Purpose**: Model-agnostic **Text-to-Audio** script authoring inside ScriptFlow (narrative soundscapes, multi-character audio drama, dry solo vocal, action + event-driven BGM, songs, and rap).
- **Zero Vendor Coupling**: 100% platform- and model-agnostic prose. No vendor names, model names, `@ref` asset conventions, or `Audio Spec:` headers.
- **Parser & Linter Clean**: Targets ScriptFlow's deterministic parser (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[VOICES]`, `[SOUNDSTAGE]`, `[EXECUTION]`) with zero `[OPENING]`, `[CAM]`, or `[ACT]`, keeping `enforceToolLinterGate: true`.

---

## Planned `.json` Pack Configuration

### 1. Core Foundation & Tool Protocol
- **`foundationalCraftOverride`**: Replaced by [`foundational-craft.md`](./foundational-craft.md).
- **`enforceToolLinterGate`**: `true` (spelled-out `@` references remain isolated from `[EXECUTION]`, spatial coordinates avoid `stage-left`/`stage-right`, and spoken `says` lines resolve into `[VOCAL]`, `<foley>`, `[MUS]`, `[AMB]`, or `[PAUSE]`).
- **`toolOverrides`** *(see [`tool-overrides.md`](./tool-overrides.md))*: Updates `propose_script_draft`, `propose_script_patch`, `inspect_lens_slice`, `report_audit_review`, and `ask_question` guidance so the assistant targets Audio Staging (`[VOICES]`, `[SOUNDSTAGE]`) and audio Sub-States (`[SPACE]`, `[AMB]`, `[MUS]`, `[VOCAL]`, `[PAUSE]`, `[OVERLAP]`, `[TIME]`, `says`/`sings`/`raps`, `<foley>`, `(score)`).

### 2. Custom Audio Skills (`customSkills`)
| Skill ID | Category | Default Pin | Trigger / Purpose | Source |
|---|---|---|---|---|
| `audio_guardrails` | `module` | **`pinned`** | Always-on Text-to-Audio habits: vocalized `{line}` anchor, timbre vs. performance separation, verbatim preservation + delivery-embedded vocal technique, explicit exclusions, and parser/spatial hygiene. | [`skills/audio_guardrails.md`](./skills/audio_guardrails.md) |
| `audio_draft_craft` | `workflow` | `auto` (On-Demand) | Loaded before `propose_script_draft`: Phase 1 Staging + Phase 2 Execution blueprint, pre-flight ledger, and curated audio archetypes. | [`skills/audio_draft_craft.md`](./skills/audio_draft_craft.md) |
| `audio_execution_craft` | `module` | `auto` (On-Demand) | Deep `[EXECUTION]` directing: `says`/`sings`/`raps`, vowel elongation, overlap drama & interrupted banter, middle-only score envelopes, event-driven BGM, and foley causality. | [`skills/audio_execution_craft.md`](./skills/audio_execution_craft.md) |
| `audio_timing_and_pacing` | `module` | `auto` (On-Demand) | Event-ordered pacing vs. opt-in `[TIME] 0s-4s` syntax, dialogue/lyric duration reality checks, and pause/overlap timing. | [`skills/audio_timing_and_pacing.md`](./skills/audio_timing_and_pacing.md) |

### 3. Built-In Visual Skills Muted (`skills.skillOverrides`)
All 8 visual built-in skills are set to `pinMode: "muted"` so visual `[CAM]`/`[ACT]`/`[OPENING]`/`@image` rules never leak into Audio Auteur Scripts:
- `draft_craft` → `muted`
- `execution_craft` → `muted`
- `production_guardrails` → `muted`
- `spatial_fences` → `muted`
- `image_reference` → `muted`
- `video_reference` → `muted`
- `temporal_calibration` → `muted`
- `token_mapping` → `muted`

### 4. Quick Scan Rules (`quickScanRules.ruleOverrides`)
Visual-only Quick Scan rules are disabled (`enabled: false`), while universal and audio-relevant checks stay active (zero custom Quick Scan rules added):
- **Muted (`enabled: false`)**: `doc_opening_motion`, `doc_opening_audio`, `doc_eyeline_parity`, `doc_s0_s1_handoff`, `doc_wear_persistence`, `state_single_dimension`, `state_cam_visibility`, `state_hand_allocation`, `state_montage_anchor`
- **Kept Active**: `doc_intent_shotlist`, `doc_diegetic_purity`, `doc_brief_specs`, `doc_brief_media`, `state_lookbook_bleed`, `state_dialogue_language`, `state_ambient_foley`

---

## Native Parser & Graph View Support
- Spoken (`Speaker says in <Lang> (delivery) {line}`), sung (`Speaker sings ... {lyrics}`), and rapped (`Speaker raps ... {lyrics}`) lines all match ScriptFlow's `DIALOGUE_REGEX` natively—getting full Live/Source syntax highlighting, JSON IR round-tripping, and speaker/verb badges (`sings` / `raps`) in Graph View.
