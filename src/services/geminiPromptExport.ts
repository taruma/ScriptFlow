import {GoogleGenAI} from '@google/genai';
import type {GeminiModelId, ReasoningLevel} from '../ui/aiSettings.ts';
import {classifyGeminiError, GeminiServiceError} from './gemini/errors.ts';
import type {InteractionsClientLike} from './gemini/interactionTypes.ts';
import {extractModelOutputTextFromSteps} from './gemini/traceUtils.ts';

export type AiExportStylePresetId =
  | 'cinematic_prose'
  | 'multi_shot_director'
  | 'timecoded_av'
  | 'visual_only'
  | 'ultra_compact';

export interface AiExportStylePreset {
  id: AiExportStylePresetId;
  label: string;
  description: string;
  instruction: string;
}

export const AI_EXPORT_STYLE_PRESETS: readonly AiExportStylePreset[] = [
  {
    id: 'cinematic_prose',
    label: 'Cinematic Prose',
    description: 'Smooth present-tense narrative paragraphs without brackets or syntax tags',
    instruction:
      'Rewrite the script into 1-2 cohesive present-tense narrative paragraphs. Lead with camera framing and movement, weave in the visual look, lighting, and character appearance naturally, describe physical actions in chronological cause-and-effect order, format spoken dialogue with double quotes and clear speaker/delivery attribution, and fold sound effects or score cues into natural sentences.',
  },
  {
    id: 'multi_shot_director',
    label: 'Multi-Shot Director',
    description: 'Chronological Shot 1 / Shot 2 prose cuts preserving framing and identity anchors',
    instruction:
      'Format the output as a numbered multi-shot sequence ("Shot 1:", "Shot 2:", etc.), grouping continuous camera holds into a single shot and starting a new shot at each camera cut or recall. Include a brief global visual look line at the top if Staging defines lookbook details, repeat key subject/wardrobe identifiers across cuts for continuity, and write each shot in vivid present-tense prose.',
  },
  {
    id: 'timecoded_av',
    label: 'Timecoded A/V',
    description: 'Strict [00:00 - 00:02] beat lines with synchronized dialogue and SFX labels',
    instruction:
      'Format the output as chronological timecoded beat lines (preserving existing timestamps or inferring natural short intervals if omitted). Keep each line concrete and visual, attribute spoken dialogue cleanly with double quotes (e.g., Speaker (delivery): "line"), and mark sound effects with "SFX:" and ambient/score audio clearly.',
  },
  {
    id: 'visual_only',
    label: 'Visual-Only Prose',
    description: 'Pure silent visual choreography with all dialogue, SFX, and score omitted',
    instruction:
      'Rewrite the scene into pure silent visual prose. Remove all spoken dialogue, voiceover, sound effects, musical score, and on-screen text overlays. Translate character emotion and beats into observable physical posture, facial expression, lighting, and camera movement only.',
  },
  {
    id: 'ultra_compact',
    label: 'Ultra-Compact',
    description: 'Single dense paragraph tuned for strict prompt character limits',
    instruction:
      'Compress the entire scene into a single tight paragraph (under 650 characters when possible) without losing the core framing, camera motion, key lighting/palette, subject action, or essential audio cue. Eliminate filler words and redundant setup.',
  },
] as const;

export function getAiExportStylePreset(id: AiExportStylePresetId): AiExportStylePreset {
  return (
    AI_EXPORT_STYLE_PRESETS.find((preset) => preset.id === id) ?? AI_EXPORT_STYLE_PRESETS[0]
  );
}

export interface BuildPromptExportRewriteOptions {
  presetId: AiExportStylePresetId;
  customInstructions?: string;
  sceneTitle?: string;
}

export function buildPromptExportRewritePrompt(
  rawText: string,
  options: BuildPromptExportRewriteOptions
): {systemInstruction: string; input: string} {
  const preset = getAiExportStylePreset(options.presetId);
  const custom = options.customInstructions?.trim() ?? '';
  const titleLine = options.sceneTitle?.trim() ? `Scene Title: ${options.sceneTitle.trim()}\n` : '';

  const systemInstruction = [
    'You are an expert cinematography & video-prompt translator converting Auteur Script v0.4.0 blueprints into clean, natural-language video generation prompts.',
    '',
    'Auteur Script v0.4.0 Reference:',
    '- Phase 1 Staging blocks ([INTENT], [LOGIC], [AESTHETIC], [OPENING], [CHARACTERS], [REFERENCES], [CONTINUITY PROTOCOL], [STAGE]) define lookbook palette, lighting, camera setup, and @ref identity bindings.',
    '- [AESTHETIC] mappings like "Description -> TOKEN" define shorthand tokens that should be expanded to their visual meaning.',
    '- Phase 2 [EXECUTION] lines represent sequential Macro-States; "->" chains atomic Sub-States ([CAM 01], [ACT], [BLOCK], [LIGHT], {dialogue}, <foley>, (score), 【on-screen text】).',
    '- Bare [CAM 01] holds continue the previous shot; switching slots or bare recalls cut to a different camera setup.',
    '',
    `Target Style: ${preset.label}`,
    `Style Rules: ${preset.instruction}`,
    ...(custom.length > 0 ? [`Additional User Constraints: ${custom}`] : []),
    '',
    'Output Contract:',
    '- Output ONLY the final ready-to-paste prompt text.',
    '- Do NOT include markdown code fences, commentary, explanations, or introductory phrases.',
    '- Do NOT leave raw Auteur Script syntax tags ([ACT], [CAM 01], ->, { }, < >, 【 】) unless the user constraints explicitly request them.',
    '- Preserve all concrete visual, spatial, continuity, character, and timing details faithfully (unless the target style omits audio/dialogue).',
  ].join('\n');

  const input = `${titleLine}Convert this Auteur Script into the target prompt style:\n\n${rawText.trim()}`;

  return {systemInstruction, input};
}

export interface RunPromptExportRewriteOptions {
  apiKey: string;
  model: GeminiModelId;
  reasoningLevel?: ReasoningLevel;
  rawText: string;
  sceneTitle?: string;
  presetId: AiExportStylePresetId;
  customInstructions?: string;
  signal?: AbortSignal;
  onTextDelta?: (delta: string) => void;
  createClient?: (apiKey: string) => InteractionsClientLike;
  now?: () => number;
}

export interface RunPromptExportRewriteResult {
  text: string;
  durationMs: number;
  model: GeminiModelId;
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

  const trimmedScript = options.rawText.trim();
  if (trimmedScript.length === 0) {
    return {
      text: '',
      durationMs: Math.max(0, getNow() - startMs),
      model: options.model,
    };
  }

  const {systemInstruction, input} = buildPromptExportRewritePrompt(trimmedScript, {
    presetId: options.presetId,
    customInstructions: options.customInstructions,
    sceneTitle: options.sceneTitle,
  });

  const clientFactory = options.createClient ?? defaultCreateClient;
  const client = clientFactory(apiKey);

  try {
    const stream = await client.interactions.create(
      {
        model: options.model,
        input,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: options.reasoningLevel ?? 'low',
          thinking_summaries: 'auto',
        },
        stream: true,
      },
      options.signal ? {signal: options.signal} : undefined
    );

    let streamedText = '';
    let completedSteps: Array<Record<string, unknown>> | undefined;

    for await (const event of stream) {
      if (options.signal?.aborted) {
        throw new GeminiServiceError('aborted', 'Request cancelled.');
      }

      if (event.event_type === 'step.delta' || event.event_type === 'content.delta') {
        const delta = event.delta;
        if (delta?.type === 'text' && typeof delta.text === 'string' && delta.text.length > 0) {
          streamedText += delta.text;
          options.onTextDelta?.(delta.text);
        }
      } else if (
        event.event_type === 'interaction.completed' ||
        event.event_type === 'interaction.complete'
      ) {
        completedSteps = event.interaction?.steps;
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
      durationMs: Math.max(0, getNow() - startMs),
      model: options.model,
    };
  } catch (error) {
    throw classifyGeminiError(error, options.signal);
  }
}
