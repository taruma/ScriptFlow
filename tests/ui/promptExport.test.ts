import {describe, expect, it} from 'vitest';
import {
  AI_EXPORT_STYLE_PRESETS,
  buildPromptExportRewritePrompt,
  runGeminiPromptExportRewrite,
} from '../../src/services/geminiPromptExport.ts';
import type {
  InteractionStreamEventLike,
  InteractionsClientLike,
} from '../../src/services/geminiInteractions.ts';
import {
  DEFAULT_PROMPT_EXPORT_PREFS,
  PROMPT_EXPORT_PREFS_STORAGE_KEY,
  buildPromptExportFile,
  loadPromptExportPrefs,
  savePromptExportPrefs,
} from '../../src/ui/promptExportPrefs.ts';
import {asAsyncStream, SAMPLE_SCRIPT} from './aiTestFixtures.ts';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('promptExportPrefs & file export naming', () => {
  it('round-trips preferences and falls back safely on corrupt storage', () => {
    const storage = createMemoryStorage();
    expect(loadPromptExportPrefs(storage)).toEqual(DEFAULT_PROMPT_EXPORT_PREFS);

    savePromptExportPrefs(
      {
        activeTab: 'ai',
        deterministicPresetId: 'multi_shot',
        deterministicOptions: {
          ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
          layout: 'shot_list',
          noSubtitlesGuard: true,
        },
        aiPresetId: 'visual_only',
        aiCustomInstructions: 'Keep under 350 chars.',
      },
      storage
    );

    const loaded = loadPromptExportPrefs(storage);
    expect(loaded.activeTab).toBe('ai');
    expect(loaded.deterministicPresetId).toBe('multi_shot');
    expect(loaded.deterministicOptions.layout).toBe('shot_list');
    expect(loaded.deterministicOptions.noSubtitlesGuard).toBe(true);
    expect(loaded.aiPresetId).toBe('visual_only');
    expect(loaded.aiCustomInstructions).toBe('Keep under 350 chars.');

    storage.setItem(PROMPT_EXPORT_PREFS_STORAGE_KEY, '{not-valid-json');
    expect(loadPromptExportPrefs(storage)).toEqual(DEFAULT_PROMPT_EXPORT_PREFS);
  });

  it('builds deterministic export filenames with slug, timestamp, and style suffix', () => {
    const file = buildPromptExportFile('Rainy Rooftop Handoff', 'Prompt body', 'narrative_prose', {
      exportedAt: '2026-12-07T09:15:30',
    });

    expect(file.filename).toBe('rainy-rooftop-handoff-20261207-091530-narrative-prose.txt');
    expect(file.mimeType).toBe('text/plain;charset=utf-8');
    expect(file.content).toBe('Prompt body');
  });
});

describe('geminiPromptExport AI rewrite service', () => {
  it('builds a platform-agnostic rewrite prompt incorporating preset and custom rules', () => {
    const {systemInstruction, input} = buildPromptExportRewritePrompt(SAMPLE_SCRIPT, {
      presetId: 'cinematic_prose',
      customInstructions: 'Keep sentences punchy and under 500 chars.',
      sceneTitle: 'Rainy Alley',
    });

    expect(systemInstruction).toContain('Target Style: Cinematic Prose');
    expect(systemInstruction).toContain('Keep sentences punchy and under 500 chars.');
    expect(systemInstruction).toContain('Output ONLY the final ready-to-paste prompt text.');
    expect(input).toContain('Scene Title: Rainy Alley');
    expect(input).toContain('[EXECUTION]');
    expect(AI_EXPORT_STYLE_PRESETS.length).toBe(5);
  });

  it('fails fast with missing_api_key when no API key is configured', async () => {
    await expect(
      runGeminiPromptExportRewrite({
        apiKey: '  ',
        model: 'gemini-4-hydrogen',
        rawText: SAMPLE_SCRIPT,
        presetId: 'cinematic_prose',
      })
    ).rejects.toMatchObject({
      name: 'GeminiServiceError',
      code: 'missing_api_key',
    });
  });

  it('streams text deltas from step.delta and falls back to interaction.completed steps', async () => {
    const capturedParams: Array<Record<string, unknown>> = [];
    const streamedChunks: string[] = [];

    const mockClient: InteractionsClientLike = {
      interactions: {
        create: async (params) => {
          capturedParams.push(params);
          const events: InteractionStreamEventLike[] = [
            {
              event_type: 'step.delta',
              delta: {type: 'text', text: 'A rain-slicked alley. '},
            },
            {
              event_type: 'content.delta',
              delta: {type: 'text', text: 'Maya turns toward the door.'},
            },
            {
              event_type: 'interaction.completed',
              interaction: {id: 'int-export-1', status: 'completed'},
            },
          ];
          return asAsyncStream(events);
        },
      },
    };

    const result = await runGeminiPromptExportRewrite({
      apiKey: 'test-key-123',
      model: 'gemini-4-neon',
      reasoningLevel: 'medium',
      rawText: SAMPLE_SCRIPT,
      presetId: 'multi_shot_director',
      onTextDelta: (delta) => streamedChunks.push(delta),
      createClient: () => mockClient,
    });

    expect(capturedParams).toHaveLength(1);
    expect(capturedParams[0].model).toBe('gemini-4-neon');
    expect(capturedParams[0].stream).toBe(true);
    expect(streamedChunks).toEqual(['A rain-slicked alley. ', 'Maya turns toward the door.']);
    expect(result.text).toBe('A rain-slicked alley. Maya turns toward the door.');
    expect(result.model).toBe('gemini-4-neon');

    // Fallback when text arrives only in interaction.completed.steps
    const fallbackChunks: string[] = [];
    const fallbackClient: InteractionsClientLike = {
      interactions: {
        create: async () =>
          asAsyncStream([
            {
              event_type: 'interaction.completed',
              interaction: {
                id: 'int-export-2',
                status: 'completed',
                steps: [
                  {
                    type: 'model_output',
                    content: [{type: 'text', text: 'Fallback prose prompt.'}],
                  },
                ],
              },
            },
          ]),
      },
    };

    const fallbackResult = await runGeminiPromptExportRewrite({
      apiKey: 'test-key-123',
      model: 'gemini-4-hydrogen',
      rawText: SAMPLE_SCRIPT,
      presetId: 'ultra_compact',
      onTextDelta: (delta) => fallbackChunks.push(delta),
      createClient: () => fallbackClient,
    });

    expect(fallbackChunks).toEqual(['Fallback prose prompt.']);
    expect(fallbackResult.text).toBe('Fallback prose prompt.');
  });

  it('rejects cleanly when aborted via AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      runGeminiPromptExportRewrite({
        apiKey: 'test-key-123',
        model: 'gemini-4-hydrogen',
        rawText: SAMPLE_SCRIPT,
        presetId: 'cinematic_prose',
        signal: controller.signal,
      })
    ).rejects.toMatchObject({
      name: 'GeminiServiceError',
      code: 'aborted',
    });
  });
});
