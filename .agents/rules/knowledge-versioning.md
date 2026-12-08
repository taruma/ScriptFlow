---
description: Require version bumps and cross-surface syncing whenever built-in AI system instructions, craft skills, tool protocols, or Quick Scan rules change
---

# AI Knowledge & Skill Versioning Rule

Whenever modifying ScriptFlow's built-in AI system instructions, Foundational Craft, Extension Skills, Tool & Safety Protocol, audit checklists, or Quick Scan rules:

1. **Always Bump the Pack Version**:
   - **Craft / Skills / Protocol / Checklists** (`src/data/knowledge/foundational-craft.md`, `src/data/knowledge/skills/*`, `src/services/knowledge/protocol.ts`, `src/services/knowledge/checklists.ts`): bump `AUTEUR_KNOWLEDGE_VERSION` (e.g., `0.4.0-k10` -> `0.4.0-k11`) in `src/services/knowledge/types.ts` so `src/ui/aiSkillsStore.ts` detects upstream changes for users with saved overrides.
   - **Quick Scan Rules** (`src/data/knowledge/quick-scan-rules.json`): bump `QUICK_SCAN_RULES_VERSION` in `src/data/knowledge/index.ts`.

2. **Sync All Versioned Mirrors & Assertions**:
   - Update YAML `version` in `.agents/skills/auteur-script/SKILL.md`.
   - Update `"knowledgeVersion"` (and any muted/overridden skill or Quick Scan entries) in `src/data/profiles/audio-auteur-pack.json` and `packs/audio-auteur-pack.json`.
   - Update version assertions in `tests/ui/auteurKnowledge.test.ts` and synced references in `docs/SPEC_CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/AI_ASSISTANT_WALKTHROUGH.md`, and `CHANGELOG.md`.

3. **Keep Few-Shot Exemplars & External Mirrors Aligned**:
   - Because `buildDraftCraftBody()` injects curated `BUNDLED_EXAMPLES` directly into `draft_craft`, verify that any rule change affecting script structure or `[AESTHETIC]`/`[INTENT]`/`[LOGIC]` patterns is also reflected in those curated exemplars (`src/data/examples/*.json`) and mirrored in `.agents/skills/auteur-script/` (`references/`, `examples/`, and `scripts/auteur-cli.mjs` if checklists or `src/core/` changed).
