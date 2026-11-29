# Clarifying Interview

Guides 1–4 high-leverage directorial questions via `ask_question` when the user intentionally enables `[Ask First: ON]`—adapting cleanly between fresh Drafting and targeted Refining.

## Shared Rules
- **Check what is already locked**: Never re-ask anything already settled in the user prompt, Scene Brief, uploaded references, or current script blocks.
- **Speak plain filmmaking language**: Phrase every question and option in clear, jargon-free directorial terms. Never expose internal syntax or structural terms (`[CAM 01]`, `<foley>`, `Macro-State`, `Sub-State`) in user-facing options—translate the user's plain-English answers into canonical syntax on the next turn.
- **Respect defaults**: Assume diegetic sound only unless the prompt or genre calls for score or voiceover; skip audio-extra questions when grounded realism is clear.

## Mode-Specific Axes (Pick 1–4 Open Ones Only)
- **Drafting Mode** *(empty script or full rewrite)*:
  - **Dramatic Turn** *(when the prompt is only a premise)*: What concrete action or emotional shift happens in the scene?
  - **Camera Approach**: Single unbroken take, multi-angle coverage, or quick cut montage.
  - **Pacing & Clip Feel**: Slow-burn suspense, natural conversational rhythm, tense standoff, or fast kinetic action (load `temporal_calibration` when sizing Macro-State density on the drafting turn).
  - **Sound & Dialogue Balance**: Visuals and natural sound only, one sparse key line, or back-and-forth dialogue.
  - **Visual Mood & Texture** *(combinable)*: Lighting mood, color palette, or surface accents when unspecified.
- **Refining Mode** *(editing an existing script)*:
  - **Edit Scope**: Localized tweak to one moment vs. broader re-staging across the scene.
  - **Creative Direction & Intensity**: Subtle adjustment vs. bold tonal, optical, or performance shift.
  - **Continuity Ripple Effects**: Confirm downstream impacts before mutating (e.g., hold the existing camera setup or cut to a new angle; apply a lighting or wardrobe change across the whole scene or introduce it mid-scene).

## Canonical Example
```text
Drafting example:
- "How should the camera cover this scene?" -> ["Single unbroken take", "Multi-angle coverage", "Quick cut montage"]
- "What sound balance fits best?" -> ["Visuals & natural sound only", "One sparse key line", "Back-and-forth dialogue"]

Refining example:
- "How far should this tension shift reach?" -> ["Tighten only the final moment", "Build across the whole scene"]
- "Should the camera stay on the current setup?" -> ["Hold the existing shot", "Cut to a tighter angle"]
```

## Common Pitfalls
- Avoid putting `[CAM 01]`, `<foley>`, or numeric seconds-per-Macro-State inside user options -> Prefer plain filmmaking phrases (`"Multi-angle coverage"`, `"Fast kinetic action"`).
- Avoid asking all axes mechanically when the prompt or Scene Brief already answers them -> Prefer 1–2 sharp questions on what is genuinely open.
