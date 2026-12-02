# Quick Scan Rules Plan (For `.json` Pack)

Layer 2.5 (`gemini-decision-1`) rule overrides and custom Audio Auteur rules planned for `packs/audio-auteur-pack.json` under `quickScanRules` (`rulesVersion: "0.4.0-qs3"`).

## 1. Disabled Visual-Only Rules (`enabled: false` — 9 rules)
- `doc_opening_motion`
- `doc_opening_audio`
- `doc_eyeline_parity`
- `doc_s0_s1_handoff`
- `doc_wear_persistence`
- `state_single_dimension` *(disabled so `[ACT]` implicit-sound cues and `[0.0s:7.0s] [SPACE] ...` headers are not misflagged)*
- `state_cam_visibility`
- `state_hand_allocation`
- `state_montage_anchor`

## 2. Audio-Tailored Overrides on Active Built-In Rules (3 rules)

### `doc_intent_shotlist`
- **`instructionsOverride`**: `Does [INTENT] read like a line-by-line play-by-play breakdown or omit the target scene duration instead of 1-2 flowing sentences?`
- **`trueDescriptionOverride`**: `[INTENT] turns into a multi-line sequential breakdown or omits the scene duration.`
- **`falseDescriptionOverride`**: `[INTENT] is a concise 1-2 sentence high-level audio pitch starting with 'Create ...' and includes the scene duration.`

### `state_lookbook_bleed`
- **`instructionsOverride`**: `Does Macro-State {{STATE_ID}} redundantly restate static [AESTHETIC] room/music prose or repeat permanent character accents/vocal timbre already locked in [VOICES]?`
- **`trueDescriptionOverride`**: `{{STATE_ID}} repeats static [AESTHETIC] setup prose or leaks permanent [VOICES] accent/timbre labels into [EXECUTION] delivery cues.`
- **`falseDescriptionOverride`**: `{{STATE_ID}} directs dynamic [SPACE], [ACT], delivery, music changes, or sound cues without duplicating static [AESTHETIC] or [VOICES] traits.`

### `state_ambient_foley`
- **`instructionsOverride`**: `Does <audio cue> Sub-State {{SUB_STATE_ID}} (inside {{STATE_ID}}) act as redundant room-tone spam on an active dialogue line instead of a discrete physical sound, nonverbal vocal cue, or intentional timed audible hold?`
- **`trueDescriptionOverride`**: `{{SUB_STATE_ID}} spams static background room tone on an ordinary dialogue line instead of keeping continuous beds in [AESTHETIC] Room Tone or periodic [AMBIENT] anchors.`
- **`falseDescriptionOverride`**: `{{SUB_STATE_ID}} is a discrete physical impact/friction/trigger, a nonverbal vocal cue (breath, sigh, laugh, gasp), or a descriptive timed silence/hold cue (e.g. '<2 seconds of hearth embers popping>').`

## 3. Kept Active Unchanged (4 universal rules)
- `doc_diegetic_purity`
- `doc_brief_specs`
- `doc_brief_media`
- `state_dialogue_language`

## 4. Proposed Custom Audio Rules (`customRules` — 4 rules)

| `id` | `lens` | `scope` | `when` | `label` |
|---|---|---|---|---|
| `audio_space_singleton` | `lens1_spatial_optics` | `macro_state` | `["all"]` | `Single Opening [SPACE] per Macro-State` |
| `audio_language_isolation` | `lens4_acoustics_voice` | `sub_state` | `["sub_is_dialogue"]` | `One Language per Dialogue Sub-State` |
| `audio_syntax_purity` | `lens5_blocks_grammar` | `macro_state` | `["all"]` | `Audible Descriptive Syntax (No Literal 'score' / Abstract Silence)` |
| `audio_repetition_mandate` | `lens4_acoustics_voice` | `document` | `["has_aesthetic"]` | `Audio Repetition Mandate ([AMBIENT] & Music Re-Anchoring)` |

### `audio_space_singleton`
- **instructions**: `Does Macro-State {{STATE_ID}} repeat [SPACE] multiple times mid-line instead of opening with one aggregate [SPACE] anchor?`
- **trueDescription**: `{{STATE_ID}} bounces between multiple [SPACE] tags mid-line.`
- **falseDescription**: `{{STATE_ID}} opens cleanly with at most one [SPACE] Sub-State (after optional [0.0s:7.0s]) before [ACT] or [AUDIO].`
- **escalationHint**: `Merge mid-line [SPACE] tags into one opening [SPACE] anchor on {{STATE_ID}}.`

### `audio_language_isolation`
- **instructions**: `Does dialogue Sub-State {{SUB_STATE_ID}} (inside {{STATE_ID}}) mix two distinct languages inside a single {line} tagged with only one language?`
- **trueDescription**: `{{SUB_STATE_ID}} mixes foreign-language words/phrases inside an \`in English\` (or other single-language) {line}.`
- **falseDescription**: `{{SUB_STATE_ID}} keeps {line} strictly in its declared \`in <Language>\` (splitting code-switching into separate Sub-States).`
- **escalationHint**: `Split mixed-language speech in {{SUB_STATE_ID}} into separate \`Speaker says|sings|raps in <Language> (delivery) {line}\` Sub-States.`

### `audio_syntax_purity`
- **instructions**: `Does Macro-State {{STATE_ID}} write a bare literal \`(score)\` placeholder, append the literal word \`score\` inside musical parentheses, or use an abstract non-sonic pause command instead of describing what happens audibly during that hold?`
- **trueDescription**: `{{STATE_ID}} uses literal \`(score)\` / \`(... score)\` wording or a bare non-descriptive silence command instead of descriptive \`(<musical cue>)\` or \`<audible hold description>\`.`
- **falseDescription**: `{{STATE_ID}} uses descriptive \`(<musical cue>)\`, \`[MUSIC]\`/\`[BGM]\`, \`[AMBIENT]\`, and concrete \`<sound/vocal/hold>\` descriptions.`
- **escalationHint**: `Replace literal \`score\` wording inside \`(...)\` with pure musical description, and replace abstract pause commands with descriptive \`<...>\` audible holds.`

### `audio_repetition_mandate`
- **instructions**: `In scenes with ongoing [AESTHETIC] Room Tone or Music Palette, does [EXECUTION] state the ambient bed or active music once early and go 5+ consecutive non-silent Macro-States (especially across quiet holds or transitions) without re-anchoring [AMBIENT] or [MUSIC]/[BGM]/(<description>)?`
- **trueDescription**: `Ongoing ambient sound or active background music is stated once early and forgotten for 5+ consecutive non-silent Macro-States.`
- **falseDescription**: `Either the scene is intentionally dry/silent across those lines, or ongoing [AMBIENT] and active [MUSIC]/[BGM]/(<description>) cues are periodically re-anchored.`
- **escalationHint**: `Re-anchor ongoing [AMBIENT] and active [MUSIC]/[BGM]/(<description>) cues periodically after several dialogue/action turns and during quiet holds.`
