import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {AiSettingsModal} from '../../src/components/AiSettingsModal.tsx';
import {
  AI_API_KEY_STORAGE_KEY,
  AI_SETTINGS_STORAGE_KEY,
  clearApiKey,
  computeApiKeyFingerprint,
  DEFAULT_AI_SETTINGS,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_MEDIA_RESOLUTION,
  DEFAULT_REASONING_LEVEL,
  GEMINI_MODEL_OPTIONS,
  LEGACY_SELECTABLE_GEMINI_MODEL_OPTIONS,
  PRIMARY_GEMINI_MODEL_OPTIONS,
  clampReasoningLevelForModel,
  getActiveChatApiKey,
  getActiveQuickScanApiKey,
  getGeminiModelOption,
  getSupportedReasoningLevels,
  hasConfiguredApiKey,
  hasConfiguredQuickScanApiKey,
  isDefaultAiPreferences,
  isGeminiModelId,
  isKnownGeminiModelId,
  isReasoningLevelSupportedByModel,
  LEGACY_GEMINI_MODEL_OPTIONS,
  loadStoredAiSettings,
  MEDIA_RESOLUTION_OPTIONS,
  REASONING_LEVEL_OPTIONS,
  resetAiPreferencesToDefault,
  resolveTwoClickConfirm,
  resolveWireMediaResolution,
  sanitizeAiSettings,
  saveStoredAiSettings,
  switchApiKeyStorageMode,
} from '../../src/ui/aiSettings.ts';
import {createMemoryStorage} from './aiTestFixtures.ts';

describe('aiSettings BYOK persistence and Gemini model catalog', () => {
  it('exposes the supported Gemini model catalog and default settings', () => {
    expect(PRIMARY_GEMINI_MODEL_OPTIONS.map((m) => m.id)).toEqual([
      'gemini-helium',
      'gemini-4-neon',
      'gemini-4-carbon',
    ]);
    expect(LEGACY_SELECTABLE_GEMINI_MODEL_OPTIONS.map((m) => m.id)).toEqual([
      'gemini-4-hydrogen',
    ]);
    expect(GEMINI_MODEL_OPTIONS.map((m) => m.id)).toEqual([
      'gemini-helium',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-4-hydrogen',
    ]);
    expect(LEGACY_GEMINI_MODEL_OPTIONS.map((m) => m.id)).toEqual([
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
    ]);
    expect(DEFAULT_GEMINI_MODEL).toBe('gemini-helium');
    expect(REASONING_LEVEL_OPTIONS.map((r) => r.id)).toEqual([
      'minimal',
      'low',
      'medium',
      'high',
      'xhigh',
    ]);
    expect(DEFAULT_REASONING_LEVEL).toBe('high');
    expect(getSupportedReasoningLevels('gemini-helium')).toEqual([
      'minimal',
      'low',
      'medium',
      'high',
      'xhigh',
    ]);
    expect(getSupportedReasoningLevels('gemini-4-neon')).toEqual([
      'low',
      'medium',
      'high',
      'xhigh',
    ]);
    expect(getSupportedReasoningLevels('gemini-4-carbon')).toEqual([
      'low',
      'medium',
      'high',
    ]);
    expect(getSupportedReasoningLevels('gemini-4-hydrogen')).toEqual([
      'low',
      'medium',
      'high',
      'xhigh',
    ]);
    expect(isReasoningLevelSupportedByModel('gemini-helium', 'minimal')).toBe(true);
    expect(isReasoningLevelSupportedByModel('gemini-4-neon', 'minimal')).toBe(false);
    expect(isReasoningLevelSupportedByModel('gemini-4-hydrogen', 'minimal')).toBe(false);
    expect(isReasoningLevelSupportedByModel('gemini-4-carbon', 'minimal')).toBe(false);
    expect(isReasoningLevelSupportedByModel('gemini-4-carbon', 'xhigh')).toBe(false);
    expect(clampReasoningLevelForModel('gemini-4-neon', 'minimal')).toBe('low');
    expect(clampReasoningLevelForModel('gemini-4-hydrogen', 'minimal')).toBe('low');
    expect(clampReasoningLevelForModel('gemini-4-carbon', 'minimal')).toBe('low');
    expect(clampReasoningLevelForModel('gemini-4-carbon', 'xhigh')).toBe('high');
    expect(clampReasoningLevelForModel('gemini-helium', 'minimal')).toBe('minimal');
    expect(MEDIA_RESOLUTION_OPTIONS.map((m) => m.id)).toEqual([
      'default',
      'low',
      'medium',
      'high',
      'ultra_high',
    ]);
    expect(DEFAULT_MEDIA_RESOLUTION).toBe('default');
    expect(DEFAULT_AI_SETTINGS).toEqual({
      model: 'gemini-helium',
      reasoningLevel: 'high',
      quickScanSensitivity: 'balanced',
      mediaResolution: 'default',
      apiKey: '',
      savedKeys: [],
      primaryKeyId: '',
      quickScanKeyId: null,
      sessionOnly: false,
      showThinkingSummary: true,
      showEstimatedCost: true,
      showDebugTrace: false,
    });
  });

  it('stores API key in localStorage by default and moves it cleanly when toggling sessionOnly', () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const adapters = {local, session};

    const saved = saveStoredAiSettings(
      {
        ...DEFAULT_AI_SETTINGS,
        model: 'gemini-4-neon',
        reasoningLevel: 'high',
        quickScanSensitivity: 'strict',
        apiKey: '  AIza-test-key-123  ',
        sessionOnly: false,
        showThinkingSummary: false,
        showEstimatedCost: false,
        showDebugTrace: true,
      },
      adapters
    );

    expect(saved.apiKey).toBe('AIza-test-key-123');
    expect(saved.savedKeys).toEqual([
      {id: 'key-1', label: 'Primary Key', apiKey: 'AIza-test-key-123'},
    ]);
    expect(saved.showEstimatedCost).toBe(false);
    expect(saved.showDebugTrace).toBe(true);
    expect(hasConfiguredApiKey(saved)).toBe(true);
    expect(local.getItem(AI_API_KEY_STORAGE_KEY)).toBe('AIza-test-key-123');
    expect(session.getItem(AI_API_KEY_STORAGE_KEY)).toBeNull();
    expect(loadStoredAiSettings(adapters)).toEqual(saved);

    // Toggle to sessionOnly = true: moves key from localStorage to sessionStorage
    const sessionMode = switchApiKeyStorageMode(saved, true, adapters);
    expect(sessionMode.sessionOnly).toBe(true);
    expect(sessionMode.apiKey).toBe('AIza-test-key-123');
    expect(local.getItem(AI_API_KEY_STORAGE_KEY)).toBeNull();
    expect(session.getItem(AI_API_KEY_STORAGE_KEY)).toBe('AIza-test-key-123');
    expect(loadStoredAiSettings(adapters)).toEqual(sessionMode);

    // Toggle back to sessionOnly = false: moves key back to localStorage
    const persistentMode = switchApiKeyStorageMode(sessionMode, false, adapters);
    expect(persistentMode.sessionOnly).toBe(false);
    expect(local.getItem(AI_API_KEY_STORAGE_KEY)).toBe('AIza-test-key-123');
    expect(session.getItem(AI_API_KEY_STORAGE_KEY)).toBeNull();
    expect(loadStoredAiSettings(adapters)).toEqual(persistentMode);
  });

  it('persists named multi-key keyrings, modular Chat vs Quick Scan routing, and sessionOnly migration', () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const adapters = {local, session};

    const multi = saveStoredAiSettings(
      {
        ...DEFAULT_AI_SETTINGS,
        mediaResolution: 'low',
        savedKeys: [
          {id: 'key-1', label: 'Paid Work', apiKey: '  AIza-paid-key  '},
          {id: 'key-2', label: 'Free Decision', apiKey: '  AIza-free-key  '},
        ],
        primaryKeyId: 'key-1',
        quickScanKeyId: 'key-2',
      },
      adapters
    );

    expect(getActiveChatApiKey(multi)).toBe('AIza-paid-key');
    expect(getActiveQuickScanApiKey(multi)).toBe('AIza-free-key');
    expect(hasConfiguredApiKey(multi)).toBe(true);
    expect(hasConfiguredQuickScanApiKey(multi)).toBe(true);
    expect(loadStoredAiSettings(adapters)).toEqual(multi);

    // Secrets must NEVER appear inside AI_SETTINGS_STORAGE_KEY (non-secret prefs store)
    const rawPrefs = local.getItem(AI_SETTINGS_STORAGE_KEY) ?? '';
    expect(rawPrefs).not.toContain('AIza-paid-key');
    expect(rawPrefs).not.toContain('AIza-free-key');

    // Moving to sessionOnly migrates the full named keyring cleanly
    const sessionMulti = switchApiKeyStorageMode(multi, true, adapters);
    expect(local.getItem(AI_API_KEY_STORAGE_KEY)).toBeNull();
    expect(session.getItem(AI_API_KEY_STORAGE_KEY)).toContain('Free Decision');
    expect(loadStoredAiSettings(adapters)).toEqual(sessionMulti);

    // When quickScanKeyId is null, Quick Scan seamlessly shares Chat key
    const shared = saveStoredAiSettings({...sessionMulti, quickScanKeyId: null}, adapters);
    expect(getActiveQuickScanApiKey(shared)).toBe('AIza-paid-key');
  });

  it('clears API key from both localStorage and sessionStorage via clearApiKey', () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const adapters = {local, session};

    local.setItem(AI_API_KEY_STORAGE_KEY, 'key-local');
    session.setItem(AI_API_KEY_STORAGE_KEY, 'key-session');

    clearApiKey(adapters);
    expect(local.getItem(AI_API_KEY_STORAGE_KEY)).toBeNull();
    expect(session.getItem(AI_API_KEY_STORAGE_KEY)).toBeNull();
  });

  it('sanitizes unknown model IDs, invalid reasoning levels, and corrupt persisted JSON safely', () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const adapters = {local, session};

    expect(
      sanitizeAiSettings({
        model: 'gemini-1.5-pro',
        reasoningLevel: 'ultra',
        mediaResolution: 'invalid_res',
        apiKey: '  secret ',
        sessionOnly: 'yes',
        showThinkingSummary: 123,
        showEstimatedCost: 'nope',
        showDebugTrace: 'true',
      })
    ).toEqual({
      model: 'gemini-helium',
      reasoningLevel: 'high',
      quickScanSensitivity: 'balanced',
      mediaResolution: 'default',
      apiKey: 'secret',
      savedKeys: [{id: 'key-1', label: 'Primary Key', apiKey: 'secret'}],
      primaryKeyId: 'key-1',
      quickScanKeyId: null,
      sessionOnly: false,
      showThinkingSummary: true,
      showEstimatedCost: true,
      showDebugTrace: false,
    });

    // Legacy gemini-4-argon preference migrates cleanly to the middle tier (gemini-4-neon)
    expect(sanitizeAiSettings({model: 'gemini-4-argon', reasoningLevel: 'high'}).model).toBe(
      'gemini-4-neon'
    );

    // gemini-4-hydrogen remains selectable as a legacy model and clamps Helium-only minimal level
    expect(
      sanitizeAiSettings({model: 'gemini-4-hydrogen', reasoningLevel: 'minimal'})
    ).toMatchObject({
      model: 'gemini-4-hydrogen',
      reasoningLevel: 'low',
    });
    expect(isGeminiModelId('gemini-4-hydrogen')).toBe(true);
    expect(isGeminiModelId('gemini-helium')).toBe(true);

    // Retired Gemini 3.x selections migrate cleanly to gemini-helium while remaining known for historical display
    expect(sanitizeAiSettings({model: 'gemini-3.8-flash', reasoningLevel: 'medium'}).model).toBe(
      'gemini-helium'
    );
    expect(
      sanitizeAiSettings({model: 'gemini-3.5-flash-lite', reasoningLevel: 'low'}).model
    ).toBe('gemini-helium');
    expect(isGeminiModelId('gemini-3.8-flash')).toBe(false);
    expect(isGeminiModelId('gemini-3.5-flash-lite')).toBe(false);
    expect(isKnownGeminiModelId('gemini-3.8-flash')).toBe(true);
    expect(isKnownGeminiModelId('gemini-3.5-flash-lite')).toBe(true);
    expect(getGeminiModelOption('gemini-3.8-flash').label).toBe('Gemini 3.8 Flash');
    expect(getGeminiModelOption('gemini-3.5-flash-lite').label).toBe('Gemini 3.5 Flash-Lite');

    expect(
      sanitizeAiSettings({
        model: 'gemini-4-carbon',
        reasoningLevel: 'high',
        apiKey: '',
        sessionOnly: true,
        showThinkingSummary: false,
        showDebugTrace: true,
      }).showDebugTrace
    ).toBe(true);

    local.setItem(AI_SETTINGS_STORAGE_KEY, '{broken json');
    expect(loadStoredAiSettings(adapters)).toEqual(DEFAULT_AI_SETTINGS);
  });

  it('resets model, reasoning level, media quality, and display toggles to defaults without clearing keys or routing', () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const adapters = {local, session};

    expect(isDefaultAiPreferences(DEFAULT_AI_SETTINGS)).toBe(true);

    const customized = saveStoredAiSettings(
      {
        ...DEFAULT_AI_SETTINGS,
        model: 'gemini-4-carbon',
        reasoningLevel: 'high',
        quickScanSensitivity: 'lenient',
        mediaResolution: 'high',
        savedKeys: [
          {id: 'key-1', label: 'Primary', apiKey: 'AIza-keep-me-intact'},
          {id: 'key-2', label: 'Free Tier', apiKey: 'AIza-free-keep'},
        ],
        primaryKeyId: 'key-1',
        quickScanKeyId: 'key-2',
        sessionOnly: true,
        showThinkingSummary: false,
        showEstimatedCost: false,
        showDebugTrace: true,
      },
      adapters
    );

    expect(isDefaultAiPreferences(customized)).toBe(false);

    const reset = resetAiPreferencesToDefault(customized, adapters);
    expect(isDefaultAiPreferences(reset)).toBe(true);
    expect(reset).toEqual({
      model: 'gemini-helium',
      reasoningLevel: 'high',
      quickScanSensitivity: 'balanced',
      mediaResolution: 'default',
      apiKey: 'AIza-keep-me-intact',
      savedKeys: [
        {id: 'key-1', label: 'Primary', apiKey: 'AIza-keep-me-intact'},
        {id: 'key-2', label: 'Free Tier', apiKey: 'AIza-free-keep'},
      ],
      primaryKeyId: 'key-1',
      quickScanKeyId: 'key-2',
      sessionOnly: true,
      showThinkingSummary: true,
      showEstimatedCost: true,
      showDebugTrace: false,
    });
    expect(local.getItem(AI_API_KEY_STORAGE_KEY)).toBeNull();
    expect(loadStoredAiSettings(adapters)).toEqual(reset);
  });

  it('resolves wire media resolution and non-secret key fingerprints according to Gemini API rules', () => {
    expect(resolveWireMediaResolution('default', 'image', 'interactions')).toBeUndefined();
    expect(resolveWireMediaResolution('low', 'image', 'interactions')).toBe('low');
    expect(resolveWireMediaResolution('high', 'video', 'interactions')).toBe('high');
    expect(resolveWireMediaResolution('ultra_high', 'image', 'interactions')).toBe('ultra_high');
    expect(resolveWireMediaResolution('ultra_high', 'video', 'interactions')).toBe('high');
    expect(resolveWireMediaResolution('ultra_high', 'document', 'interactions')).toBe('high');
    expect(resolveWireMediaResolution('high', 'audio', 'interactions')).toBeUndefined();
    expect(resolveWireMediaResolution('high', 'document', 'decisions')).toBeUndefined();
    expect(resolveWireMediaResolution('ultra_high', 'video', 'decisions')).toBe('high');

    expect(computeApiKeyFingerprint('')).toBe('');
    expect(computeApiKeyFingerprint('   ')).toBe('');
    const fp1 = computeApiKeyFingerprint('AIza-key-one');
    const fp2 = computeApiKeyFingerprint('AIza-key-two');
    expect(fp1).toMatch(/^key_[0-9a-f]{16}$/);
    expect(fp1).not.toBe(fp2);
    expect(fp1).not.toContain('AIza');
    expect(computeApiKeyFingerprint('  AIza-key-one  ')).toBe(fp1);
  });

  it('renders Chat and Scan routing selectors alongside compact key cards and requires two clicks for inline key deletion', () => {
    // First click arms deletion without confirming
    const step1 = resolveTwoClickConfirm(null, 'key-1');
    expect(step1).toEqual({nextArmedId: 'key-1', confirmed: false});

    // Clicking a different row moves arming to the new row without confirming
    const switched = resolveTwoClickConfirm(step1.nextArmedId, 'key-2');
    expect(switched).toEqual({nextArmedId: 'key-2', confirmed: false});

    // Second click on the same armed row confirms deletion and clears armed state
    const confirmed = resolveTwoClickConfirm(switched.nextArmedId, 'key-2');
    expect(confirmed).toEqual({nextArmedId: null, confirmed: true});

    const html = renderToStaticMarkup(
      createElement(AiSettingsModal, {
        isOpen: true,
        onClose: () => {},
        settings: {
          ...DEFAULT_AI_SETTINGS,
          savedKeys: [
            {id: 'key-1', label: 'Paid', apiKey: 'AIza-paid-1234'},
            {id: 'key-2', label: 'Free', apiKey: 'AIza-free-5678'},
          ],
          primaryKeyId: 'key-1',
          quickScanKeyId: 'key-2',
        },
        hasApiKey: true,
        onUpdateSettings: () => {},
        onSetApiKey: () => {},
        onSetSessionOnly: () => {},
        onClearApiKey: () => {},
        onResetDefaults: () => {},
      })
    );

    expect(html).toContain('AI Settings');
    expect(html).toContain('Chat Model &amp; Token Quality');
    expect(html).toContain('Scan &amp; Eval');
    expect(html).toContain('Chat, Export &amp; Uploads');
    expect(html).toContain('Quick Scan (Decisions 2)');
    expect(html).toContain('Same as Chat (Paid)');
    expect(html).toContain('via Free');
    expect(html).toContain('••••1234');
    expect(html).toContain('••••5678');
    expect(html).toContain('Display &amp; Diagnostics');
    expect(html).toContain('Input Media Quality');
    expect(html).toContain('Clear All');
    expect(html).toContain('Reset to defaults');
    expect(html).toContain('Helium');
    expect(html).toContain('Gemini 4 Hydrogen');
    expect(html).toContain('Legacy');
    expect(html).toContain('Minimal');
    expect(html).toContain('XHigh');
    expect(html).toContain('Scan routed to &quot;Free&quot;');
    // Flexible modal height prevents Card 3 from crushing into Card 4 when split routing is active
    expect(html).toContain('max-h-[90dvh]');
    expect(html).not.toContain('h-[min(668px,90dvh)]');
    expect(html).toContain('max-h-[260px]');

    // Multiple unedited empty slots stay compact without prematurely claiming live split routing
    const emptyMultiHtml = renderToStaticMarkup(
      createElement(AiSettingsModal, {
        isOpen: true,
        onClose: () => {},
        settings: {
          ...DEFAULT_AI_SETTINGS,
          savedKeys: [
            {id: 'key-1', label: 'Primary Key', apiKey: ''},
            {id: 'key-2', label: 'Key 2', apiKey: ''},
            {id: 'key-3', label: 'Key 3', apiKey: ''},
            {id: 'key-4', label: 'Key 4', apiKey: ''},
          ],
          primaryKeyId: 'key-3',
          quickScanKeyId: 'key-4',
        },
        hasApiKey: false,
        onUpdateSettings: () => {},
        onSetApiKey: () => {},
        onSetSessionOnly: () => {},
        onClearApiKey: () => {},
        onResetDefaults: () => {},
      })
    );

    expect(emptyMultiHtml).toContain('Key 3');
    expect(emptyMultiHtml).toContain('Key 4');
    expect(emptyMultiHtml).toContain('empty');
    expect(emptyMultiHtml).toContain('min-h-[132px]');
    expect(emptyMultiHtml).not.toContain('Scan routed to');

    // Starter mode renders an unobstructed key input ready for first-time paste
    const starterHtml = renderToStaticMarkup(
      createElement(AiSettingsModal, {
        isOpen: true,
        onClose: () => {},
        settings: DEFAULT_AI_SETTINGS,
        hasApiKey: false,
        onUpdateSettings: () => {},
        onSetApiKey: () => {},
        onSetSessionOnly: () => {},
        onClearApiKey: () => {},
        onResetDefaults: () => {},
      })
    );
    expect(starterHtml).toContain('AIza...');
    expect(starterHtml).toContain('min-h-[132px]');
  });
});
