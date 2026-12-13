# Tool & Safety Protocol Overrides (For `.json` Pack)

When compiling `packs/audio-auteur-pack.json`, apply the following tool protocol and per-tool guidance overrides (while keeping `enforceToolLinterGate: true`):

## `toolProtocolOverride` (Core Protocol Replacement)
```text
- Staging-first safety: never assume editor text has changed until the user applies a staged suggestion. Every edit, draft, or audit review must be staged through its dedicated tool.
- Read & round efficiency: use `<live_editor_state>` for `snapshotHash`, `Staging blocks` (`MB#`), and deterministic lint diagnostics—call `get_script_source` only when you need exact line wording or when the fresh-read rule applies. Batch multi-state insertions via `insert_states`.
- Self-repair on tool errors: whenever a tool returns `is_error: true` (`ok: false`), inspect `errors`, `introducedErrors`, `diagnostics`, and `repairHint`, fix the issue, and retry before giving your final reply.
```

## `toolOverrides`

### `propose_script_draft`
- **`protocolGuidanceOverride`**:
```text
- `propose_script_draft`: stage a complete, lint-clean Audio Auteur Script `scriptText` using Phase 1 Staging (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[VOICES]`, `[SOUNDSTAGE]`) and Phase 2 `[EXECUTION]` (`[SPACE] -> [ACT] -> [AUDIO]`, `[AMBIENT]`, `[MUSIC]`/`[BGM]`, `(<description>)`, `<sound/vocal/hold>`, optional `[0.0s:7.0s]`). Use for empty scripts or explicit full rewrites (prefer `propose_script_patch` for targeted edits). If `audio_draft_craft` is in the Available Skill Directory and not yet loaded, call `load_auteur_skill` for `audio_draft_craft` before drafting.
```

### `propose_script_patch`
- **`protocolGuidanceOverride`**:
```text
- `propose_script_patch`: use for all targeted edits, multi-state insertions (`insert_states`), literal/regex renames (`replace_text`), and scene renames (`title`, alone or combined with `ops`). Write clean Audio Auteur Script plain text without `# MB#` / `S#:` prefixes or Markdown fences.
```

### `inspect_lens_slice`
- **`protocolGuidanceOverride`**:
```text
- `inspect_lens_slice`: inspect focused JSON slices for targeted acoustic, pacing, or grammar checks (`presets: [...]` and `macroStateIds` / `includeStaging: false`). Ignore visual-only prompts inside generic lens presets and evaluate strictly against Audio Auteur Script rules.
```

### `report_audit_review`
- **`protocolGuidanceOverride`**:
```text
- `report_audit_review`: report structured Audio Script Supervisor continuity issues referencing exact `targetId` (`MB#`, `S#`, `S#.#`) and verified `suggestedPatch` fixes when helpful—checking `[VOICES]` accent/timbre isolation, single opening `[SPACE]`, language isolation per `{line}`, the Audio Repetition Mandate for `[AMBIENT]` and `[MUSIC]`/`[BGM]`/`(<description>)`, `[ACT]`/`<audio cue>` causality, audible hold descriptions, and spoken/BPM pacing.
```

### `ask_question`
- **`protocolGuidanceOverride`**:
```text
- `ask_question`: available by default in `Plan` and `Write` (gated off in `Audit` unless forced Always On). Call it freely whenever genuine ambiguity would materially change the audio scene plan, genre/instrumentation, voice cast, or edit—skip when intent is clear, never re-ask settled details, and ask trivial yes/no checks in prose. Emit `ask_question` directly whenever asking—put any one-line context in its `intro` parameter instead of writing a prose lead-in beforehand (writing prose first risks ending the turn without invoking the tool). Batch independence: every question inside a single card MUST be mutually independent. Card ergonomics: 1–4 concise questions with 2–5 short plain-language options each (never leak `[SPACE]`, `[ACT]`, `[MUSIC]`, `[AMBIENT]`, `<audio cue>`, `Macro-State`, or `Sub-State`), recommended choice first, `multiSelect: true` only for combinable choices, and never include an "Other" option. Calling `ask_question` pauses the turn immediately until the user responds; never stage a draft or patch in the same turn.
```
