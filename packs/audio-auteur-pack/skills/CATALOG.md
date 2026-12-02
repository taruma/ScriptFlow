# Audio Custom Skills Catalog (Review Reference)

Exact metadata fields (`id`, `name`, `pinMode`, `triggerHint`) that will populate `customSkills` and `skillOverrides` when compiled into `packs/audio-auteur-pack.json`. Keeping metadata here keeps each skill `.md` file 100% pure prompt text.

| `id` | `name` | `pinMode` | `triggerHint` |
|---|---|---|---|
| `audio_guardrails` | `Audio Production Guardrails` | `pinned` | `Always-on Text-to-Audio habits: [SPACE] -> [ACT] -> [AUDIO] triad, <sound/vocal/hold> cues, [AMBIENT], (<description>)/[MUSIC]/[BGM], single opening [SPACE], Audio Repetition Mandate, one language per {line}, and accents in [VOICES]. Pinned by default.` |
| `audio_draft_craft` | `Audio Draft Craft & Archetypes` | `auto` | `Load BEFORE calling propose_script_draft for a new Audio Auteur Script or full rewrite: lean Phase 1 Staging ([INTENT] with duration, [LOGIC], [AESTHETIC], [VOICES], [SOUNDSTAGE]), Phase 2 [EXECUTION] blueprint, pre-flight ledger, and curated audio archetypes (Dry Solo, Bilingual Drama, Song Mode, Action).` |
| `audio_execution_craft` | `Audio Execution Directing Craft` | `auto` | `Load when refining [EXECUTION] lines or directing complex audio storytelling: [SPACE] -> [ACT] -> [AUDIO] triad, <sound/vocal/hold> cues, [AMBIENT] & [MUSIC]/[BGM]/(<description>) Repetition Mandate, bilingual line splitting, interrupted banter (—), and song lyric prosody.` |
| `audio_timing_and_pacing` | `Audio Timing & Pacing Calibration` | `auto` | `Load when sizing audio clip duration, timing songs/score envelopes, or checking spoken/sung capacity: event-ordered default for drama vs. [0.0s:7.0s] leading timing prefix for songs/timed cues, descriptive <...> audible holds, and speech/BPM syllable density checks.` |
