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
  createSavedExportRecipe,
  deleteSavedExportRecipe,
  deterministicOptionsEqual,
  loadPromptExportPrefs,
  normalizeDeterministicOptions,
  savePromptExportPrefs,
  updateSavedExportRecipe,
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

describe('promptExportPrefs, recipe CRUD & legacy v1 migration', () => {
  it('round-trips preferences and saved recipes and falls back safely on corrupt storage', () => {
    const storage = createMemoryStorage();
    expect(loadPromptExportPrefs(storage)).toEqual(DEFAULT_PROMPT_EXPORT_PREFS);

    let prefs = createSavedExportRecipe(
      DEFAULT_PROMPT_EXPORT_PREFS,
      'Shotlist + Split Dialogue',
      {
        ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
        headerStyle: 'markdown',
        layout: 'shot_list',
        dimensionMode: 'separated_subsections',
        numberingStyle: 'decimal',
        blockOrder: ['OPENING', 'EXECUTION', 'AESTHETIC'],
        blockRules: {
          LOGIC: {included: false},
          EXECUTION: {renameTo: 'SHOTLIST'},
        },
        prefixText: 'Style: 35mm film.',
      },
      () => 1_700_000_000_000
    );

    expect(prefs.savedRecipes).toHaveLength(1);
    expect(prefs.activeRecipeId).toBe('recipe-shotlist-split-dialogue');

    prefs = updateSavedExportRecipe(
      prefs,
      prefs.savedRecipes[0].id,
      {
        ...prefs.savedRecipes[0].options,
        suffixText: 'No subtitles.',
      },
      () => 1_700_000_005_000
    );

    savePromptExportPrefs(prefs, storage);
    const loaded = loadPromptExportPrefs(storage);
    expect(loaded.savedRecipes).toHaveLength(1);
    expect(loaded.savedRecipes[0].name).toBe('Shotlist + Split Dialogue');
    expect(loaded.savedRecipes[0].options.blockOrder).toEqual(['OPENING', 'EXECUTION', 'AESTHETIC']);
    expect(loaded.savedRecipes[0].options.blockRules.EXECUTION?.renameTo).toBe('SHOTLIST');
    expect(loaded.savedRecipes[0].options.suffixText).toBe('No subtitles.');
    expect(loaded.savedRecipes[0].updatedAt).toBe(1_700_000_005_000);

    const afterDelete = deleteSavedExportRecipe(loaded, loaded.savedRecipes[0].id);
    expect(afterDelete.savedRecipes).toHaveLength(0);
    expect(afterDelete.activeRecipeId).toBeNull();

    storage.setItem(PROMPT_EXPORT_PREFS_STORAGE_KEY, '{not-valid-json');
    expect(loadPromptExportPrefs(storage)).toEqual(DEFAULT_PROMPT_EXPORT_PREFS);
  });

  it('persists Execution subsection customization, Sub-State ordering, and inline [TAG] rules accurately', () => {
    const storage = createMemoryStorage();
    const prefs = createSavedExportRecipe(
      DEFAULT_PROMPT_EXPORT_PREFS,
      'Custom Execution Split',
      {
        ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
        dimensionMode: 'separated_subsections',
        executionSubHeaderStyle: 'brackets',
        executionSectionOrder: ['dialogue', 'tag:LIGHT', 'visuals'],
        executionSectionRules: {
          dialogue: {included: true, renameTo: 'Lines'},
          audio: {included: false},
        },
        subStateOrder: ['DIALOGUE', 'CAM', 'ACT'],
        inlineTagRules: {
          LIGHT: {
            included: true,
            tagStyle: 'colon_label',
            customLabel: 'Rim Light',
            subsectionTarget: 'own_section',
          },
        },
      },
      () => 1_700_000_010_000
    );

    savePromptExportPrefs(prefs, storage);
    const reloaded = loadPromptExportPrefs(storage);
    const saved = reloaded.savedRecipes[0].options;
    expect(saved.executionSubHeaderStyle).toBe('brackets');
    expect(saved.executionSectionOrder).toEqual(['dialogue', 'tag:LIGHT', 'visuals']);
    expect(saved.executionSectionRules.dialogue?.renameTo).toBe('Lines');
    expect(saved.executionSectionRules.audio?.included).toBe(false);
    expect(saved.subStateOrder).toEqual(['DIALOGUE', 'CAM', 'ACT']);
    expect(saved.inlineTagRules.LIGHT).toEqual({
      included: true,
      tagStyle: 'colon_label',
      customLabel: 'Rim Light',
      subsectionTarget: 'own_section',
    });

    // Sanitizes corrupt values gracefully and compares equality reliably
    const normalizedDefault = normalizeDeterministicOptions(
      {
        executionSubHeaderStyle: 'bogus',
        executionSectionOrder: ['TAG:vfx', 'Dialogue', 'dialogue'],
        inlineTagRules: {
          light: {included: true, tagStyle: 'strip', customLabel: '', subsectionTarget: 'visuals'},
        },
      },
      DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions
    );
    expect(normalizedDefault.executionSubHeaderStyle).toBe(
      DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions.executionSubHeaderStyle
    );
    expect(normalizedDefault.executionSectionOrder).toEqual(['tag:VFX', 'dialogue']);
    expect(
      deterministicOptionsEqual(
        {
          ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
          inlineTagRules: {
            LIGHT: {included: true, tagStyle: 'strip', customLabel: '', subsectionTarget: 'visuals'},
          },
        },
        DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions
      )
    ).toBe(true);
    expect(
      deterministicOptionsEqual(saved, DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions)
    ).toBe(false);
  });

  it('migrates legacy v1 preset IDs and fields cleanly without losing user choices', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      PROMPT_EXPORT_PREFS_STORAGE_KEY,
      JSON.stringify({
        activeTab: 'deterministic',
        deterministicPresetId: 'timecoded_av',
        deterministicOptions: {
          layout: 'timecoded',
          stagingMode: 'labeled_header',
          includeIntent: false,
          dialogueFormat: 'colon_quoted',
          noSubtitlesGuard: true,
          cameraFormat: 'compact_label',
          audioFormat: 'labeled_sfx',
          onScreenTextFormat: 'labeled',
          referenceMode: 'keep',
          expandAestheticTokens: true,
          includeTimestamps: true,
          includeBlocking: false,
          includeLighting: false,
        },
        aiPresetId: 'visual_only',
        aiCustomInstructions: 'Keep under 350 chars.',
      })
    );

    const migrated = loadPromptExportPrefs(storage);
    expect(migrated.activeRecipeId).toBeNull();
    expect(migrated.deterministicOptions.layout).toBe('prose_beats');
    expect(migrated.deterministicOptions.headerStyle).toBe('brackets');
    expect(migrated.deterministicOptions.aestheticStyle).toBe('key_value');
    expect(migrated.deterministicOptions.dialogueFormat).toBe('colon_quoted');
    expect(migrated.deterministicOptions.noSubtitlesGuard).toBe(true);
    expect(migrated.deterministicOptions.excludedSubStateTags).toEqual(['BLOCK', 'LIGHT']);
    expect(migrated.deterministicOptions.blockRules.INTENT?.included).toBe(false);
    expect(migrated.savedRecipes).toEqual([]);
  });

  it('builds deterministic export filenames with slug, timestamp, and style suffix', () => {
    const file = buildPromptExportFile('Rainy Rooftop Handoff', 'Prompt body', 'shot_by_shot', {
      exportedAt: '2026-12-07T09:15:30',
    });

    expect(file.filename).toBe('rainy-rooftop-handoff-20261207-091530-shot-by-shot.txt');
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
