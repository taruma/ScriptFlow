import {describe, expect, it} from 'vitest';
import {exportPromptDeterministic} from '../../src/core/index.ts';
import {
  AI_EXPORT_STYLE_PRESETS,
  buildDefaultAiSystemContext,
  buildPromptExportRewritePrompt,
  runGeminiPromptExportRewrite,
} from '../../src/services/geminiPromptExport.ts';
import type {
  InteractionStreamEventLike,
  InteractionsClientLike,
} from '../../src/services/geminiInteractions.ts';
import {
  AUTEUR_PROMPT_EXPORT_PACK_FORMAT,
  analyzePromptExportPackImport,
  applyPromptExportPackImport,
  buildPromptExportPackExport,
  createDefaultPromptExportPackSelection,
  inspectRecipeDetails,
  parsePromptExportPack,
  summarizePromptExportPackImportImpact,
} from '../../src/ui/promptExportPack.ts';
import {
  BUILTIN_EXPORT_RECIPES,
  DEFAULT_AI_REWRITE_CONFIG,
  DEFAULT_EXPORT_VIEW_UI_PREFS,
  DEFAULT_PROMPT_EXPORT_PREFS,
  EXPORT_VIEW_UI_PREFS_STORAGE_KEY,
  GEMINI_4_EXPORT_MODEL_OPTIONS,
  PROMPT_EXPORT_PREFS_STORAGE_KEY,
  aiConfigsEqual,
  applyAiRewriteConfigToPrefs,
  buildPromptExportFile,
  clearAllSavedExportPresets,
  createSavedAiExportPreset,
  createSavedExportRecipe,
  deleteSavedAiExportPreset,
  deleteSavedExportRecipe,
  deterministicOptionsEqual,
  getBuiltinAiRewriteConfig,
  getBuiltinExportRecipe,
  loadExportViewUiPrefs,
  loadPromptExportPrefs,
  normalizeDeterministicOptions,
  saveExportViewUiPrefs,
  savePromptExportPrefs,
  updateSavedAiExportPreset,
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
        defaultInlineTagTarget: 'bogus',
        numberingStyle: 'bogus',
        customNumberingPrefix: 123,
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
    expect(normalizedDefault.defaultInlineTagTarget).toBe('own_section');
    expect(normalizedDefault.numberingStyle).toBe('custom');
    expect(normalizedDefault.customNumberingPrefix).toBe('Seq');
    expect(normalizedDefault.executionSectionOrder).toEqual(['tag:VFX', 'dialogue']);
    expect(
      deterministicOptionsEqual(
        {
          ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
          inlineTagRules: {
            LIGHT: {
              included: true,
              tagStyle: 'strip',
              customLabel: '',
              subsectionTarget: 'own_section',
            },
          },
        },
        DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions
      )
    ).toBe(true);
    expect(
      deterministicOptionsEqual(
        {
          ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
          inlineTagRules: {
            LIGHT: {
              included: true,
              tagStyle: 'strip',
              customLabel: '',
              subsectionTarget: 'visuals',
            },
          },
        },
        DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions
      )
    ).toBe(false);
    expect(
      deterministicOptionsEqual(saved, DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions)
    ).toBe(false);
    expect(
      deterministicOptionsEqual(
        {
          ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
          customNumberingPrefix: 'Beat',
        },
        DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions
      )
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
        aiModel: 'gemini-3.8-flash',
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
    expect(migrated.aiSourceMode).toBe('full_script');
    expect(migrated.aiPresetId).toBe('cinematic_prose');
    expect(migrated.aiModel).toBe('gemini-helium');
    expect(migrated.aiReasoningLevel).toBe('high');
    expect(migrated.aiRewriteInstructions).toBe('Keep under 350 chars.');
    expect(migrated.aiSystemContext).toContain('Source Format (Auteur Script v0.4.0)');
    expect(GEMINI_4_EXPORT_MODEL_OPTIONS.every((m) => m.family === 'gemini-4')).toBe(true);
    expect(GEMINI_4_EXPORT_MODEL_OPTIONS.map((m) => m.id)).toEqual([
      'gemini-helium',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-4-hydrogen',
    ]);
  });

  it('supports Saved AI Preset CRUD and equality checks while keeping Model & Thinking outside presets', () => {
    const storage = createMemoryStorage();
    const customConfig = {
      ...DEFAULT_AI_REWRITE_CONFIG,
      sourceMode: 'full_script' as const,
      templateId: 'creative_brief' as const,
      rewriteInstructions: 'Distill core premise and constraints.',
      systemContext: 'Custom role frame.',
    };

    const prefsWithCarbonHigh = {
      ...DEFAULT_PROMPT_EXPORT_PREFS,
      aiModel: 'gemini-4-carbon' as const,
      aiReasoningLevel: 'high' as const,
    };

    let prefs = createSavedAiExportPreset(
      prefsWithCarbonHigh,
      'Scene Brief',
      customConfig,
      () => 1_700_000_020_000
    );
    expect(prefs.savedAiPresets).toHaveLength(1);
    expect(prefs.activeAiPresetId).toBe('ai-preset-scene-brief');
    expect(prefs.aiModel).toBe('gemini-4-carbon');
    expect(prefs.aiReasoningLevel).toBe('high');

    // Switching to another built-in preset updates source/instructions/system without changing Model/Thinking
    const switchedToProse = applyAiRewriteConfigToPrefs(
      prefs,
      getBuiltinAiRewriteConfig('cinematic_prose'),
      null
    );
    expect(switchedToProse.aiSourceMode).toBe('full_script');
    expect(switchedToProse.aiPresetId).toBe('cinematic_prose');
    expect(switchedToProse.aiModel).toBe('gemini-4-carbon');
    expect(switchedToProse.aiReasoningLevel).toBe('high');

    prefs = updateSavedAiExportPreset(
      prefs,
      prefs.savedAiPresets[0].id,
      {...customConfig, rewriteInstructions: 'Updated brief instructions.'},
      () => 1_700_000_025_000
    );
    savePromptExportPrefs(prefs, storage);
    const reloaded = loadPromptExportPrefs(storage);
    expect(reloaded.savedAiPresets[0].config.rewriteInstructions).toBe(
      'Updated brief instructions.'
    );
    expect(aiConfigsEqual(reloaded.savedAiPresets[0].config, customConfig)).toBe(false);

    const afterDelete = deleteSavedAiExportPreset(reloaded, reloaded.savedAiPresets[0].id);
    expect(afterDelete.savedAiPresets).toHaveLength(0);
    expect(afterDelete.activeAiPresetId).toBeNull();
  });

  it('exports unified Prompt Export Packs, inspects contents, selectively imports with Merge/Replace, and clears saved presets', () => {
    // 1. Seed current library with 1 Recipe + 1 AI Preset
    let current = createSavedExportRecipe(
      DEFAULT_PROMPT_EXPORT_PREFS,
      'Base Shotlist',
      {
        ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
        headerStyle: 'brackets',
        prefixText: '35mm Kodak.',
        inlineTagRules: {LIGHT: {included: true, tagStyle: 'colon_label', customLabel: 'Rim'}},
      },
      () => 1_700_000_030_000
    );
    current = createSavedAiExportPreset(
      current,
      'Prose Preset',
      {
        ...DEFAULT_AI_REWRITE_CONFIG,
        sourceMode: 'full_script',
        templateId: 'cinematic_prose',
      },
      () => 1_700_000_031_000
    );

    const exported = buildPromptExportPackExport(current, {
      exportedAt: '2026-12-08T14:30:00Z',
    });
    expect(exported.pack.format).toBe(AUTEUR_PROMPT_EXPORT_PACK_FORMAT);
    expect(exported.filename).toMatch(/^auteur-prompt-export-pack-20261208-143000-[a-f0-9]{8}\.json$/);
    expect(exported.pack.recipes).toHaveLength(1);
    expect(exported.pack.aiPresets).toHaveLength(1);

    // 2. Inspect Recipe details for UI preview
    const details = inspectRecipeDetails(current.savedRecipes[0].options);
    expect(details.headerStyle).toContain('Brackets');
    expect(details.executionSummary).toContain('Custom (Seq 1:)');
    expect(details.inlineTagRulesSummary).toEqual([
      'Default: Own subsection',
      '[LIGHT]: Label: "Rim:"',
    ]);
    expect(details.prefixText).toBe('35mm Kodak.');

    // 3. Reject invalid JSON & malformed pack gracefully
    expect(parsePromptExportPack('{bad').ok).toBe(false);
    expect(parsePromptExportPack('{"format":"wrong","packVersion":1}').ok).toBe(false);

    // 4. Construct an incoming pack with: 1 duplicate, 1 conflict, 1 brand new item
    const incomingRaw = JSON.stringify({
      format: AUTEUR_PROMPT_EXPORT_PACK_FORMAT,
      packVersion: 1,
      exportedAt: '2026-12-08T14:40:00Z',
      recipes: [
        current.savedRecipes[0], // exact duplicate
        {
          id: 'recipe-base-shotlist-v2', // conflict: same name with different options
          name: 'Base Shotlist',
          options: {
            ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
            headerStyle: 'plain_colon',
            suffixText: 'No subtitles.',
          },
          createdAt: 10,
          updatedAt: 20,
        },
        {
          id: 'recipe-fresh-cut',
          name: 'Fresh Cut',
          options: {
            ...DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions,
            dimensionMode: 'separated_subsections',
          },
          createdAt: 30,
          updatedAt: 30,
        },
      ],
      aiPresets: [
        {
          id: 'ai-preset-tight-carbon',
          name: 'Tight Carbon',
          config: {
            ...DEFAULT_AI_REWRITE_CONFIG,
            model: 'gemini-4-carbon',
            reasoningLevel: 'high',
            rewriteInstructions: 'Compress into 2 punchy lines.',
          },
          createdAt: 40,
          updatedAt: 40,
        },
      ],
    });

    const parsed = parsePromptExportPack(incomingRaw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const analysis = analyzePromptExportPackImport(parsed.pack, current);
    expect(analysis.counts).toEqual({
      newRecipes: 1,
      conflictRecipes: 1,
      duplicateRecipes: 1,
      newAiPresets: 1,
      conflictAiPresets: 0,
      duplicateAiPresets: 0,
    });

    const defaultSelection = createDefaultPromptExportPackSelection(analysis);
    expect(defaultSelection.recipeIds).toEqual(['recipe-base-shotlist-v2', 'recipe-fresh-cut']);
    expect(defaultSelection.aiPresetIds).toEqual(['ai-preset-tight-carbon']);

    // 5. Merge with rename conflict strategy + selective subset (skip Fresh Cut, import conflict as copy)
    const selectiveIds = {
      recipeIds: ['recipe-base-shotlist-v2'],
      aiPresetIds: ['ai-preset-tight-carbon'],
    };
    const mergeImpact = summarizePromptExportPackImportImpact(
      analysis,
      selectiveIds,
      current,
      'merge',
      'rename'
    );
    expect(mergeImpact).toEqual({
      addedRecipes: 1,
      updatedRecipes: 0,
      removedRecipes: 0,
      addedAiPresets: 1,
      updatedAiPresets: 0,
      removedAiPresets: 0,
    });

    const afterMergeCopy = applyPromptExportPackImport(current, analysis, selectiveIds, {
      mode: 'merge',
      conflictStrategy: 'rename',
      now: () => 1_700_000_050_000,
    });
    expect(afterMergeCopy.savedRecipes.map((r) => r.name)).toEqual([
      'Base Shotlist',
      'Base Shotlist (Imported)',
    ]);
    expect(afterMergeCopy.savedAiPresets.map((p) => p.name)).toEqual([
      'Prose Preset',
      'Tight Carbon',
    ]);

    // 6. Replace mode wipes old saved items cleanly and activates imported selection
    const afterReplace = applyPromptExportPackImport(
      current,
      analysis,
      {recipeIds: ['recipe-fresh-cut'], aiPresetIds: []},
      {mode: 'replace', now: () => 1_700_000_060_000}
    );
    expect(afterReplace.savedRecipes.map((r) => r.name)).toEqual(['Fresh Cut']);
    expect(afterReplace.activeRecipeId).toBe('recipe-fresh-cut');
    expect(afterReplace.savedAiPresets).toEqual([]);
    expect(afterReplace.activeAiPresetId).toBeNull();

    // 7. Reset all saved wipes both Recipes & AI Presets and restores built-in defaults
    const cleared = clearAllSavedExportPresets(afterMergeCopy);
    expect(cleared.savedRecipes).toEqual([]);
    expect(cleared.savedAiPresets).toEqual([]);
    expect(cleared.activeRecipeId).toBeNull();
    expect(cleared.activeAiPresetId).toBeNull();
    expect(
      deterministicOptionsEqual(
        cleared.deterministicOptions,
        DEFAULT_PROMPT_EXPORT_PREFS.deterministicOptions
      )
    ).toBe(true);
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
  it('separates editable System Context from Rewrite Instructions and composes cleanly', () => {
    const defaultFullContext = buildDefaultAiSystemContext('full_script');
    expect(defaultFullContext).toContain('Source Format (Auteur Script v0.4.0)');
    expect(defaultFullContext).toContain('`[OPENING]` establishes the starting frame');
    expect(defaultFullContext).toContain('sequential state deltas');
    expect(defaultFullContext).toContain('`HOLD`');
    expect(defaultFullContext).toContain('says/sings/raps (O.S. / V.O. / delivery)');

    const composed = buildPromptExportRewritePrompt(SAMPLE_SCRIPT, {
      sourceMode: 'full_script',
      presetId: 'cinematic_prose',
      systemContext: 'You are a custom film adapter.',
      rewriteInstructions: 'Output 1 punchy sentence.',
      sceneTitle: 'Rainy Alley',
    });

    expect(composed.systemInstruction).toBe(
      'You are a custom film adapter.\n\nRewrite Instructions:\nOutput 1 punchy sentence.'
    );
    expect(composed.input).toContain('Scene Title: Rainy Alley');
    expect(composed.input).toContain('[EXECUTION]');

    const ruleBasedPrompt = buildPromptExportRewritePrompt('## EXECUTION\nShot 1: Close-up.', {
      sourceMode: 'rule_based',
      presetId: 'refine_flow',
    });
    expect(ruleBasedPrompt.systemInstruction).toContain(
      'Source Format (Pre-Formatted Rule-Based Draft)'
    );
    expect(ruleBasedPrompt.systemInstruction).not.toContain('Auteur Script v0.4.0');
    expect(ruleBasedPrompt.input).toContain('Refine this curated prompt draft');
    expect(AI_EXPORT_STYLE_PRESETS.map((p) => [p.id, p.label, p.sourceMode])).toEqual([
      ['creative_brief', 'Brief', 'full_script'],
      ['refine_flow', 'Refine', 'rule_based'],
      ['cinematic_prose', 'Prose', 'full_script'],
    ]);
    expect(DEFAULT_AI_REWRITE_CONFIG.templateId).toBe('creative_brief');
    expect(AI_EXPORT_STYLE_PRESETS[0]?.instruction).toContain('3-paragraph');
    expect(AI_EXPORT_STYLE_PRESETS[0]?.instruction).toContain('I want to...');
  });

  it('fails fast with missing_api_key when no API key is configured', async () => {
    await expect(
      runGeminiPromptExportRewrite({
        apiKey: '  ',
        model: 'gemini-4-hydrogen',
        sourceText: SAMPLE_SCRIPT,
        presetId: 'cinematic_prose',
      })
    ).rejects.toMatchObject({
      name: 'GeminiServiceError',
      code: 'missing_api_key',
    });
  });

  it('streams text deltas from step.delta, captures usage telemetry, and falls back to interaction.completed steps', async () => {
    const capturedParams: Array<Record<string, unknown>> = [];
    const streamedChunks: string[] = [];
    const thoughtChunks: string[] = [];

    const mockClient: InteractionsClientLike = {
      interactions: {
        create: async (params) => {
          capturedParams.push(params);
          const events: InteractionStreamEventLike[] = [
            {
              event_type: 'step.delta',
              delta: {type: 'thought_summary', content: {type: 'text', text: 'Mapping lighting '}},
            },
            {
              event_type: 'content.delta',
              delta: {type: 'thought_summary', text: 'and pacing.'},
            },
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
              interaction: {
                id: 'int-export-1',
                status: 'completed',
                usage: {total_input_tokens: 150, total_output_tokens: 40, total_tokens: 190},
              },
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
      sourceText: SAMPLE_SCRIPT,
      sourceMode: 'full_script',
      presetId: 'cinematic_prose',
      onThoughtSummaryDelta: (delta) => thoughtChunks.push(delta),
      onTextDelta: (delta) => streamedChunks.push(delta),
      createClient: () => mockClient,
    });

    expect(capturedParams).toHaveLength(1);
    expect(capturedParams[0].model).toBe('gemini-4-neon');
    expect(capturedParams[0].stream).toBe(true);
    expect(thoughtChunks).toEqual(['Mapping lighting ', 'and pacing.']);
    expect(result.thoughtSummary).toBe('Mapping lighting and pacing.');
    expect(streamedChunks).toEqual(['A rain-slicked alley. ', 'Maya turns toward the door.']);
    expect(result.text).toBe('A rain-slicked alley. Maya turns toward the door.');
    expect(result.model).toBe('gemini-4-neon');
    expect(result.usage).toEqual({
      total_input_tokens: 150,
      total_output_tokens: 40,
      total_tokens: 190,
    });
    expect(result.systemInstruction).toContain('Source Format (Auteur Script v0.4.0)');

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
      sourceText: SAMPLE_SCRIPT,
      presetId: 'creative_brief',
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
        sourceText: SAMPLE_SCRIPT,
        presetId: 'cinematic_prose',
        signal: controller.signal,
      })
    ).rejects.toMatchObject({
      name: 'GeminiServiceError',
      code: 'aborted',
    });
  });

  it('persists Export View UI layout prefs and sanitizes invalid or corrupt values', () => {
    const storage = createMemoryStorage();
    expect(loadExportViewUiPrefs(storage)).toEqual(DEFAULT_EXPORT_VIEW_UI_PREFS);

    saveExportViewUiPrefs(
      {
        isRulesPanelOpen: false,
        isAiPanelOpen: true,
        middleTab: 'ai_rewrite',
        previewFormat: 'markdown',
        activeBuiltinRecipeId: 'shot_list',
      },
      storage
    );
    expect(loadExportViewUiPrefs(storage)).toEqual({
      isRulesPanelOpen: false,
      isAiPanelOpen: true,
      middleTab: 'ai_rewrite',
      previewFormat: 'markdown',
      activeBuiltinRecipeId: 'shot_list',
    });

    storage.setItem(
      EXPORT_VIEW_UI_PREFS_STORAGE_KEY,
      JSON.stringify({
        isRulesPanelOpen: 'bad',
        isAiPanelOpen: 123,
        middleTab: 'unknown_tab',
        previewFormat: 'html',
        activeBuiltinRecipeId: 'unknown_recipe',
      })
    );
    expect(loadExportViewUiPrefs(storage)).toEqual(DEFAULT_EXPORT_VIEW_UI_PREFS);

    storage.setItem(EXPORT_VIEW_UI_PREFS_STORAGE_KEY, '{broken');
    expect(loadExportViewUiPrefs(storage)).toEqual(DEFAULT_EXPORT_VIEW_UI_PREFS);
  });

  it('ships Split by Type, Shot List, and Chronological built-in Rule-Based recipes with distinct outputs', () => {
    expect(BUILTIN_EXPORT_RECIPES.map((r) => [r.id, r.label])).toEqual([
      ['default', 'Split by Type'],
      ['shot_list', 'Shot List'],
      ['chronological', 'Chronological'],
    ]);

    const defaultOut = exportPromptDeterministic(SAMPLE_SCRIPT, getBuiltinExportRecipe('default').options).text;
    const shotListOut = exportPromptDeterministic(SAMPLE_SCRIPT, getBuiltinExportRecipe('shot_list').options).text;
    const chronologicalOut = exportPromptDeterministic(
      SAMPLE_SCRIPT,
      getBuiltinExportRecipe('chronological').options
    ).text;

    expect(defaultOut).toContain('## SEQUENCE');
    expect(shotListOut).toContain('SHOT LIST:');
    expect(shotListOut).toContain('AESTHETIC:');
    expect(shotListOut).toContain('Shot 1:');
    expect(shotListOut.indexOf('SHOT LIST:')).toBeLessThan(shotListOut.indexOf('AESTHETIC:'));
    expect(chronologicalOut).toContain('[EXECUTION]');
    expect(chronologicalOut).not.toContain('SEQUENCE');
    expect(chronologicalOut).toContain('1. ');
    expect(chronologicalOut).not.toContain('### DIALOGUE');
  });
});
