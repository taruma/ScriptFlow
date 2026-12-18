import {GoogleGenAI} from '@google/genai';
import {
  clampReasoningLevelForModel,
  DEFAULT_REASONING_LEVEL,
  type GeminiModelId,
  type ReasoningLevel,
} from '../ui/aiSettings.ts';
import {classifyGeminiError, GeminiServiceError} from './gemini/errors.ts';
import type {InteractionsClientLike} from './gemini/interactionTypes.ts';
import {
  extractModelOutputTextFromSteps,
  extractThoughtSummaryText,
} from './gemini/traceUtils.ts';

export type AiExportSourceMode = 'rule_based' | 'full_script';

export type AiExportStylePresetId =
  | 'refine_flow'
  | 'cinematic_prose'
  | 'creative_brief';

export interface AiExportStylePreset {
  id: AiExportStylePresetId;
  label: string;
  description: string;
  sourceMode: AiExportSourceMode;
  instruction: string;
}

export const DEFAULT_AI_EXPORT_PRESET_ID: AiExportStylePresetId = 'creative_brief';

export const AI_EXPORT_STYLE_PRESETS: readonly AiExportStylePreset[] = [
  {
    id: 'creative_brief',
    label: 'Brief',
    description:
      'Full Script: reverse-engineers the script into a spontaneous 3-paragraph first-person prompt ("I want to...") as an everyday user pitching an idea.',
    sourceMode: 'full_script',
    instruction:
      'Reverse-engineer this Auteur Script into a spontaneous, conversational 3-paragraph prompt written in first person ("I want to...") as if an everyday non-filmmaker just got struck with an idea and is typing it out naturally. Paragraph 1: start with "I want to..." and pitch the core idea, mood, setting, and main action or emotional turn broadly and loosely. Paragraph 2: casually share rough thoughts on the visual vibe, lighting feel, wardrobe, character look (keep any `@handle` if present, otherwise keep details general), and overall audio/music feel without spec-sheet precision. Paragraph 3: loosely describe how you picture it playing out and any rough pacing or camera ideas in plain everyday language (for example, "the whole thing in one slow pull-back" or "maybe around 8 quick, dynamic shots, with one top-down view") instead of exact shot lists or beat-by-beat choreography. Keep the script\'s core intention intact, let it flow naturally without section headings or bullet lists, and avoid technical filmmaking jargon.',
  },
  {
    id: 'refine_flow',
    label: 'Refine',
    description:
      'From Rules: turns bulleted lookbook lines and numbered sequence lists into cohesive paragraphs while keeping every section, note, and intention.',
    sourceMode: 'rule_based',
    instruction:
      'Preserve all sections, headings, and rules from the Rule-Based draft (including any Additional Notes or constraints), but rewrite bullet points, separated subsections, and numbered sequence lists into smooth, cohesive present-tense paragraphs without losing any visual, dialogue, audio, or directorial intention.',
  },
  {
    id: 'cinematic_prose',
    label: 'Prose',
    description:
      'Full Script: rewrites the complete Auteur Script into 1–2 header-free, present-tense narrative paragraphs.',
    sourceMode: 'full_script',
    instruction:
      'Rewrite the scene into 1-2 cohesive present-tense narrative paragraphs without section headers, bullet lists, or raw tags/brackets, preserving all concrete visual, spatial, continuity, character, and timing details faithfully. Lead with camera framing and movement, weave lookbook lighting, location, and character appearance naturally, attribute spoken dialogue with double quotes, and fold sound/score cues into smooth sentences.',
  },
] as const;

export function getAiExportStylePreset(id: AiExportStylePresetId): AiExportStylePreset {
  return (
    AI_EXPORT_STYLE_PRESETS.find((preset) => preset.id === id) ?? AI_EXPORT_STYLE_PRESETS[0]
  );
}

/**
 * Builds the default System Instruction frame (Role + Source Format Reference + Output Contract)
 * kept intentionally separate from the user's editable Rewrite Instructions.
 */
export function buildDefaultAiSystemContext(
  sourceMode: AiExportSourceMode = 'rule_based'
): string {
  const parts: string[] = [
    'You are an expert Auteur Script reader and prompt writer who accurately understands scene blueprints and adapts them to the exact voice, structure, and level of detail requested in Rewrite Instructions.',
    '',
  ];

  if (sourceMode === 'full_script') {
    parts.push(
      'Source Format (Auteur Script v0.4.0):',
      '- Phase 1 Staging ([INTENT], [LOGIC], [AESTHETIC], [OPENING], [CONTINUITY PROTOCOL], etc.) locks visual look, spatial/physical invariants, and `@ref as Name` bindings.',
      '- Expand `[AESTHETIC]` `Description -> TOKEN` mappings inline whenever a TOKEN appears downstream, and resolve `@ref` handles to character names/appearances.',
      '- `[OPENING]` establishes the starting frame; `S1` (first `[EXECUTION]` line) inherits `[OPENING]` smoothly without cutting unless framing changes.',
      '- Phase 2 `[EXECUTION]` lines are sequential state deltas: prior posture, hand grips, eyelines, lighting, and `[BLOCK]` placement carry forward across lines until mutated by a `->` Sub-State.',
      '- Repeating the same `[CAM ##]` continues the current uninterrupted take (`HOLD`); switching `[CAM]` slots or recalling an earlier setup cuts back to that setup framing.',
      '- Dialogue & audio cues: `Speaker says/sings/raps (O.S. / V.O. / delivery) {line}` separates placement and delivery; `<sound>` = diegetic SFX, `(score)` = music, `【text】` = on-screen text.',
      '- Convert all Auteur structural tags and delimiters (`MB#`, `S#`, `[ACT]`, `->`, `@ref`, `{ }`, `< >`, `【 】`) into natural language unless Rewrite Instructions explicitly request keeping them.',
      ''
    );
  } else {
    parts.push(
      'Source Format (Pre-Formatted Rule-Based Draft):',
      '- The user has already chosen section order, included/excluded dimensions, formatting, and prefix/suffix wrappers.',
      '- Honor what was kept or omitted in the draft unless Rewrite Instructions explicitly ask to change structure.',
      ''
    );
  }

  parts.push(
    'Output Contract:',
    '- Output ONLY the final ready-to-paste prompt text.',
    '- Do NOT include markdown code fences, commentary, explanations, or introductory phrases.',
    '- Follow the voice, structure, and detail level in Rewrite Instructions strictly—preserving concrete visual, spatial, continuity, character, and timing details when requested, or generalizing them into broad everyday descriptions when Rewrite Instructions ask for high-level abstraction.'
  );

  return parts.join('\n');
}

export interface BuildPromptExportRewriteOptions {
  sourceMode?: AiExportSourceMode;
  presetId?: AiExportStylePresetId;
  systemContext?: string;
  rewriteInstructions?: string;
  /** Optional raw override combining everything verbatim if explicitly provided. */
  systemInstruction?: string;
  sceneTitle?: string;
}

export function buildPromptExportRewritePrompt(
  sourceText: string,
  options: BuildPromptExportRewriteOptions = {}
): {systemInstruction: string; input: string} {
  const sourceMode: AiExportSourceMode = options.sourceMode ?? 'rule_based';
  const presetId: AiExportStylePresetId = options.presetId ?? DEFAULT_AI_EXPORT_PRESET_ID;

  let systemInstruction: string;
  if (options.systemInstruction !== undefined && options.systemInstruction.trim().length > 0) {
    systemInstruction = options.systemInstruction.trim();
  } else {
    const contextPart =
      options.systemContext !== undefined
        ? options.systemContext.trim()
        : buildDefaultAiSystemContext(sourceMode);
    const rewritePart =
      options.rewriteInstructions !== undefined
        ? options.rewriteInstructions.trim()
        : getAiExportStylePreset(presetId).instruction;

    if (contextPart.length > 0 && rewritePart.length > 0) {
      systemInstruction = `${contextPart}\n\nRewrite Instructions:\n${rewritePart}`;
    } else {
      systemInstruction = contextPart || rewritePart || buildDefaultAiSystemContext(sourceMode);
    }
  }

  const titleLine = options.sceneTitle?.trim() ? `Scene Title: ${options.sceneTitle.trim()}\n` : '';
  const promptLead =
    sourceMode === 'full_script'
      ? 'Rewrite this Auteur Script according to the instructions:'
      : 'Refine this curated prompt draft according to the instructions:';
  const input = `${titleLine}${promptLead}\n\n${sourceText.trim()}`;

  return {systemInstruction, input};
}

export interface RunPromptExportRewriteOptions {
  apiKey: string;
  model: GeminiModelId;
  reasoningLevel?: ReasoningLevel;
  sourceText: string;
  sceneTitle?: string;
  sourceMode?: AiExportSourceMode;
  presetId?: AiExportStylePresetId;
  systemContext?: string;
  rewriteInstructions?: string;
  systemInstruction?: string;
  signal?: AbortSignal;
  onTextDelta?: (delta: string) => void;
  onThoughtSummaryDelta?: (delta: string) => void;
  createClient?: (apiKey: string) => InteractionsClientLike;
  now?: () => number;
}

export interface RunPromptExportRewriteResult {
  text: string;
  thoughtSummary: string;
  durationMs: number;
  model: GeminiModelId;
  usage?: Record<string, unknown>;
  systemInstruction: string;
  input: string;
}

function defaultCreateClient(apiKey: string): InteractionsClientLike {
  return new GoogleGenAI({apiKey}) as unknown as InteractionsClientLike;
}

export async function runGeminiPromptExportRewrite(
  options: RunPromptExportRewriteOptions
): Promise<RunPromptExportRewriteResult> {
  const getNow = options.now ?? Date.now;
  const startMs = getNow();
  const apiKey = options.apiKey.trim();

  if (apiKey.length === 0) {
    throw new GeminiServiceError(
      'missing_api_key',
      'Add your Gemini API key in AI Settings to run AI prompt rewriting.'
    );
  }

  if (options.signal?.aborted) {
    throw new GeminiServiceError('aborted', 'Request cancelled.');
  }

  const trimmedSource = options.sourceText.trim();
  const {systemInstruction, input} = buildPromptExportRewritePrompt(trimmedSource, {
    sourceMode: options.sourceMode,
    presetId: options.presetId,
    systemContext: options.systemContext,
    rewriteInstructions: options.rewriteInstructions,
    systemInstruction: options.systemInstruction,
    sceneTitle: options.sceneTitle,
  });

  if (trimmedSource.length === 0) {
    return {
      text: '',
      thoughtSummary: '',
      durationMs: Math.max(0, getNow() - startMs),
      model: options.model,
      systemInstruction,
      input,
    };
  }

  const clientFactory = options.createClient ?? defaultCreateClient;
  const client = clientFactory(apiKey);

  try {
    const stream = await client.interactions.create(
      {
        model: options.model,
        input,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: clampReasoningLevelForModel(
            options.model,
            options.reasoningLevel ?? DEFAULT_REASONING_LEVEL
          ),
          thinking_summaries: 'auto',
        },
        stream: true,
      },
      options.signal ? {signal: options.signal} : undefined
    );

    let streamedText = '';
    let streamedThought = '';
    let completedSteps: Array<Record<string, unknown>> | undefined;
    let completedUsage: Record<string, unknown> | undefined;

    for await (const event of stream) {
      if (options.signal?.aborted) {
        throw new GeminiServiceError('aborted', 'Request cancelled.');
      }

      if (event.event_type === 'step.delta' || event.event_type === 'content.delta') {
        const delta = event.delta;
        if (delta?.type === 'text' && typeof delta.text === 'string' && delta.text.length > 0) {
          streamedText += delta.text;
          options.onTextDelta?.(delta.text);
        } else if (delta && (delta.type === 'thought_summary' || delta.type === 'thought')) {
          const thoughtChunk = extractThoughtSummaryText(delta);
          if (thoughtChunk.length > 0) {
            streamedThought += thoughtChunk;
            options.onThoughtSummaryDelta?.(thoughtChunk);
          }
        }
      } else if (
        event.event_type === 'interaction.completed' ||
        event.event_type === 'interaction.complete'
      ) {
        completedSteps = event.interaction?.steps;
        if (event.interaction?.usage && typeof event.interaction.usage === 'object') {
          completedUsage = event.interaction.usage;
        }
      } else if (event.event_type === 'error') {
        const message = event.error?.message || 'Gemini interaction stream error.';
        const codeText = event.error?.code ? `${event.error.code}: ${message}` : message;
        throw classifyGeminiError(new Error(codeText), options.signal);
      }
    }

    if (streamedText.length === 0 && completedSteps) {
      const fallback = extractModelOutputTextFromSteps(completedSteps);
      if (fallback.length > 0) {
        streamedText = fallback;
        options.onTextDelta?.(fallback);
      }
    }

    return {
      text: streamedText.trim(),
      thoughtSummary: streamedThought.trim(),
      durationMs: Math.max(0, getNow() - startMs),
      model: options.model,
      ...(completedUsage ? {usage: completedUsage} : {}),
      systemInstruction,
      input,
    };
  } catch (error) {
    throw classifyGeminiError(error, options.signal);
  }
}
