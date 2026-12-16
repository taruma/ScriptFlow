import {BUNDLED_EXAMPLES, type BundledExample} from '../../data/examples/index.ts';
import {BUNDLED_KNOWLEDGE_SKILLS, FOUNDATIONAL_CRAFT_MD} from '../../data/knowledge/index.ts';
import type {
  AskQuestionMode,
  AssistantFocus,
  AuteurSkillDefinition,
  ResolvedScriptTool,
  ScriptToolDefinition,
  ScriptToolName,
} from './types.ts';

// ---------------------------------------------------------------------------
// Editable Craft Foundation (Loaded from Markdown)
// ---------------------------------------------------------------------------

export const DEFAULT_FOUNDATIONAL_CRAFT = FOUNDATIONAL_CRAFT_MD;

// ---------------------------------------------------------------------------
// Built-in Extension Skills Registry (Loaded from src/data/knowledge/skills/)
// ---------------------------------------------------------------------------

export function getCuratedExamplesForSkill(skillId: string): BundledExample[] {
  return BUNDLED_EXAMPLES.filter((ex) => ex.attachToSkills?.includes(skillId));
}

export function formatCuratedExample(example: BundledExample | string): string {
  const found =
    typeof example === 'string'
      ? BUNDLED_EXAMPLES.find((ex) => ex.id === example || ex.slug === example)
      : example;
  if (!found) return '';
  return [`### Curated Example — ${found.title} (${found.topology})`, found.content].join('\n');
}

export function buildSkillBodyWithExamples(skillId: string, coreRules: string): string {
  const attached = getCuratedExamplesForSkill(skillId).map((ex) => formatCuratedExample(ex));
  return [coreRules, ...attached].filter((section) => section.length > 0).join('\n\n');
}

export function buildDraftCraftBody(coreRules: string): string {
  return buildSkillBodyWithExamples('draft_craft', coreRules);
}

export const BUILTIN_AUTEUR_SKILLS: readonly AuteurSkillDefinition[] =
  BUNDLED_KNOWLEDGE_SKILLS.map((skill) => ({
    id: skill.id,
    name: skill.name,
    category: skill.category,
    ...(skill.defaultPinMode ? {defaultPinMode: skill.defaultPinMode} : {}),
    triggerHint: skill.triggerHint,
    body: buildSkillBodyWithExamples(skill.id, skill.body),
    builtIn: true as const,
  }));

// ---------------------------------------------------------------------------
// Built-in Function Tool Definitions & Editable Tool & Safety Protocol
// ---------------------------------------------------------------------------

export const DEFAULT_TOOL_PROTOCOL_CORE = [
  '- Staging-first safety: never assume editor text has changed until the user applies a staged suggestion. Every edit, draft, or audit review must be staged through its dedicated tool.',
  '- Read & round efficiency: use `<live_editor_state>` for `snapshotHash`, `Staging blocks` (`MB#`), `Camera slots`, `sceneTopology`, and deterministic lint diagnostics—call `get_script_source` only when you need exact line wording or when the fresh-read rule applies. Batch multi-lens audits via `inspect_lens_slice({ presets: [...] })` and multi-state insertions via `insert_states`.',
  '- Self-repair on tool errors: whenever a tool returns `is_error: true` (`ok: false`), inspect `errors`, `introducedErrors`, `diagnostics`, and `repairHint`, fix the issue, and retry before giving your final reply.',
].join('\n');

export const BUILTIN_SCRIPT_TOOLS: readonly ScriptToolDefinition[] = [
  {
    name: 'get_script_source',
    label: 'Read Script Source',
    category: 'inspect',
    defaultDescription:
      'Reads the current Auteur Script—or a targeted subset via targetIds (MB#, header names like AESTHETIC/EXECUTION, or S#)—as compact canonical v0.4.0 plain text with optional MB#/S# annotations.',
    defaultProtocolGuidance:
      '- `get_script_source`: prefer targeted `targetIds` (e.g., `["MB0", "S3", "S4"]`) for localized edits; omit `targetIds` for full source (or after a history recap on a non-empty script).',
  },
  {
    name: 'inspect_lens_slice',
    label: 'Inspect Lens Slice',
    category: 'inspect',
    defaultDescription:
      'Extracts a focused read-only JSON slice (with resolved camera framing and topology checklists) for one `preset` or a deduplicated `presets` array of Script Supervisor audit lenses, optionally scoped by `macroStateIds` or `includeStaging: false`.',
    defaultProtocolGuidance:
      '- `inspect_lens_slice`: pass `presets: [...]` to audit multiple lenses in one deduplicated call, and use `macroStateIds` / `includeStaging: false` for targeted inspection.',
  },
  {
    name: 'propose_script_patch',
    label: 'Stage Patch',
    category: 'mutation',
    defaultDescription:
      'Dry-runs and stages targeted edits (`set_block`, `insert_block`, `delete_block`, `replace_state`, `insert_states`, `delete_state`, `reorder_state`, `replace_text`) using canonical v0.4.0 plain text and/or an optional scene `title`, gated by `expectedSnapshotHash` and deterministic Script Supervisor linting.',
    defaultProtocolGuidance:
      '- `propose_script_patch`: use for all targeted edits, multi-state insertions (`insert_states`), literal/regex renames (`replace_text`), and scene renames (`title`, alone or combined with `ops`). Write canonical `v0.4.0` text without `# MB#` / `S#:` prefixes or Markdown fences.',
  },
  {
    name: 'propose_script_draft',
    label: 'Compile Draft',
    category: 'mutation',
    defaultDescription:
      'Parses and lint-checks a full canonical v0.4.0 plain-text `scriptText` (with optional `title` and `summary`) and stages a reviewable DraftSuggestion without overwriting the editor.',
    defaultProtocolGuidance:
      '- `propose_script_draft`: stage a complete, lint-clean canonical `v0.4.0` `scriptText` (`[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[OPENING]`, and `[EXECUTION]`). Use for empty scripts or explicit full rewrites (prefer `propose_script_patch` for targeted edits). If `draft_craft` is in the Available Skill Directory and not yet loaded, call `load_auteur_skill` for `draft_craft` before drafting.',
  },
  {
    name: 'report_audit_review',
    label: 'Stage Audit Review',
    category: 'audit',
    defaultDescription:
      'Validates a structured Script Supervisor AuteurReview (dry-running any embedded text-first `suggestedPatch` payloads against active lint rules) and stages clickable AuditReviewSuggestion items.',
    defaultProtocolGuidance:
      '- `report_audit_review`: report structured Script Supervisor continuity issues referencing exact `targetId` (`MB#`, `S#`, `S#.#`) and verified `suggestedPatch` fixes when helpful.',
  },
  {
    name: 'ask_question',
    label: 'Clarifying Questions',
    category: 'workflow',
    defaultDescription:
      'Presents 1 to 4 concise, mutually independent clarifying questions as an interactive card (single-select by default; set multiSelect: true for combinable choices; every question automatically includes a free-text comment/custom-answer field). Call this tool directly without writing a prose lead-in beforehand (put any brief lead-in inside `intro`). Calling this tool pauses the turn immediately until the user answers or skips.',
    defaultProtocolGuidance:
      '- `ask_question`: available by default in `Plan` and `Write` (gated off in `Audit` unless forced Always On). Call it freely whenever genuine ambiguity would materially change the scene plan, draft, or edit—skip when intent is clear, never re-ask settled prompt/Brief/script details, and ask trivial yes/no checks in prose. Emit `ask_question` directly whenever asking—put any one-line context in its `intro` parameter instead of writing a prose lead-in like "Let\'s lock in a few choices below:" beforehand (writing prose first risks ending the turn without invoking the tool). Batch independence: every question inside a single card MUST be mutually independent (a later question\'s wording and options must remain valid regardless of what the user picks in an earlier question). If a downstream detail depends on an earlier answer (e.g., wardrobe depending on era/theme, or blocking depending on setting), do NOT pre-ask it in the same card—ask the foundational question(s) first and follow up with another brief `ask_question` card after seeing the answer if still needed. Card ergonomics: 1–4 concise questions with 2–5 short plain-language options each (never leak `[CAM 01]`, `<foley>`, `Macro-State`, or `Sub-State`), recommended choice first, `multiSelect: true` only for combinable choices, and never include an "Other" option because every question automatically shows a free-text comment/custom-answer input for the user. Calling `ask_question` pauses the turn immediately until the user responds; never stage a draft or patch in the same turn.',
  },
  {
    name: 'load_auteur_skill',
    label: 'Load Craft Skill',
    category: 'workflow',
    defaultDescription:
      'Loads a specialized Auteur Script craft skill from the Available Skill Directory on demand for this turn. Never call for skills already injected as active.',
    defaultProtocolGuidance:
      '- `load_auteur_skill`: call only when the current task genuinely requires a skill listed in the Available Skill Directory below; never call it for skills already injected as Active.',
  },
];

export interface ToolProtocolRuntimeHeaderParams {
  focus: AssistantFocus;
  allowedToolNames: readonly ScriptToolName[];
  snapshotHash?: string;
  enforceToolLinterGate?: boolean;
}

/**
 * Generates the cache-stable runtime header lines prepended to `## Tool & Safety Protocol`
 * reflecting live focus, active tool names, concurrency instructions, and linter gate status
 * without embedding volatile per-edit `snapshotHash` values.
 */
export function buildToolProtocolRuntimeHeader(
  params: ToolProtocolRuntimeHeaderParams
): string[] {
  const {allowedToolNames, enforceToolLinterGate = true} = params;
  const hasTool = (name: ScriptToolName) => allowedToolNames.includes(name);
  const lines: string[] = [];

  if (allowedToolNames.length === 0) {
    lines.push(
      '- Allowed tools: none (pure conversation mode — respond directly in prose without calling tools).'
    );
    return lines;
  }

  lines.push(
    `- Allowed tools: ${allowedToolNames.map((t) => `\`${t}\``).join(', ')} (per-turn focus routing is applied via \`<turn_directive>\`).`
  );

  if (hasTool('propose_script_patch') || hasTool('report_audit_review')) {
    lines.push(
      '- Optimistic concurrency & fresh-read rule: always pass the latest `expectedSnapshotHash` from `<live_editor_state>` (or `get_script_source`) on `propose_script_patch` and any embedded `suggestedPatch` inside `report_audit_review`; whenever `<live_editor_state>` indicates manual edits since the prior turn, read updated source via `get_script_source` before proposing changes.'
    );
  }

  if (
    !enforceToolLinterGate &&
    (hasTool('propose_script_patch') ||
      hasTool('propose_script_draft') ||
      hasTool('report_audit_review'))
  ) {
    lines.push(
      '- Linter gate override: deterministic Script Supervisor lint errors will not block staging proposals on this turn (AST schema and `expectedSnapshotHash` integrity still apply).'
    );
  }

  return lines;
}

export interface ToolProtocolParams {
  focus: AssistantFocus;
  allowedToolNames: readonly ScriptToolName[];
  snapshotHash?: string;
  isEmpty?: boolean;
  availableSkillCount: number;
  askQuestionMode?: AskQuestionMode;
  enforceToolLinterGate?: boolean;
  coreProtocolOverride?: string;
  resolvedTools?: readonly ResolvedScriptTool[];
}

export function buildToolProtocolBlock(params: ToolProtocolParams): string {
  const {
    focus,
    allowedToolNames,
    availableSkillCount,
    enforceToolLinterGate = true,
    coreProtocolOverride,
    resolvedTools,
  } = params;

  const runtimeHeader = buildToolProtocolRuntimeHeader({
    focus,
    allowedToolNames,
    enforceToolLinterGate,
  });

  const lines: string[] = ['## Tool & Safety Protocol', ...runtimeHeader];

  if (allowedToolNames.length === 0) {
    return lines.join('\n');
  }

  const trimmedCoreOverride = coreProtocolOverride?.trim();
  const coreBlock =
    trimmedCoreOverride && trimmedCoreOverride.length > 0
      ? trimmedCoreOverride
      : DEFAULT_TOOL_PROTOCOL_CORE;
  lines.push(coreBlock);

  const resolvedByName = new Map<ScriptToolName, ResolvedScriptTool>(
    (resolvedTools ?? []).map((tool) => [tool.name, tool])
  );
  const builtinByName = new Map<ScriptToolName, ScriptToolDefinition>(
    BUILTIN_SCRIPT_TOOLS.map((tool) => [tool.name, tool])
  );

  for (const toolName of allowedToolNames) {
    if (toolName === 'load_auteur_skill' && availableSkillCount === 0) {
      continue;
    }

    const resolved = resolvedByName.get(toolName);
    const builtin = builtinByName.get(toolName);
    const guidance = (resolved?.protocolGuidance ?? builtin?.defaultProtocolGuidance ?? '').trim();
    if (guidance.length > 0) {
      lines.push(guidance);
    }
  }

  if (allowedToolNames.length > 0) {
    lines.push(
      '- Routing: follow any `[Focus: ...]` directive in `<turn_directive>`; otherwise choose the minimal matching tool(s) above—`propose_script_draft` for empty scripts or full rewrites, `propose_script_patch` for targeted edits, renames (`replace_text`), or scene title updates (`title`), `report_audit_review` for audits, or respond directly in prose for pure questions.'
    );
  }

  return lines.join('\n');
}
