# Audio Custom Skills Catalog (Review Reference)

Exact metadata fields (`id`, `name`, `pinMode`, `triggerHint`) that will populate `customSkills` and `skillOverrides` when compiled into `packs/audio-auteur-pack.json`. Keeping metadata here keeps each skill `.md` file 100% pure prompt text.

| `id` | `name` | `pinMode` | `triggerHint` |
|---|---|---|---|
| `audio_guardrails` | `Audio Production Guardrails` | `pinned` | `Always-on Text-to-Audio habits: vocalized {line} anchor, stable timbre vs. current performance, verbatim preservation, delivery-embedded technique, explicit exclusions, and spatial/parser hygiene. Pinned by default.` |
| `audio_draft_craft` | `Audio Draft Craft & Archetypes` | `auto` | `Load BEFORE calling propose_script_draft for a new Audio Auteur Script or full rewrite: Phase 1 Staging ([INTENT], [LOGIC], [AESTHETIC], [VOICES], [SOUNDSTAGE]), Phase 2 [EXECUTION] blueprint, pre-flight ledger, and curated audio archetypes.` |
| `audio_execution_craft` | `Audio Execution Directing Craft` | `auto` | `Load when refining [EXECUTION] lines or directing complex audio storytelling: says/sings/raps modes, delivery-embedded vocal technique & vowel elongation, overlap drama & interrupted banter, middle-only score envelopes, event-driven BGM, and foley causality.` |
| `audio_timing_and_pacing` | `Audio Timing & Pacing Calibration` | `auto` | `Load when sizing audio clip duration, arranging timed overlaps or score envelopes, or checking spoken/sung capacity: event-ordered pacing vs. opt-in [TIME] 0s-4s cues, [PAUSE] buffers, and speech/lyric density checks.` |
