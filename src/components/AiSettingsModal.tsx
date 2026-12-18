import {useEffect, useRef, useState} from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {getGeminiModelPricing} from '../ui/aiPricing.ts';
import {
  createNextSavedKeyEntry,
  DEFAULT_SAVED_KEY_ID,
  DEFAULT_SAVED_KEY_LABEL,
  getReasoningLevelOption,
  getSelectableGeminiModelOption,
  isDefaultAiPreferences,
  isReasoningLevelSupportedByModel,
  LEGACY_SELECTABLE_GEMINI_MODEL_OPTIONS,
  MEDIA_RESOLUTION_OPTIONS,
  PRIMARY_GEMINI_MODEL_OPTIONS,
  QUICK_SCAN_SENSITIVITY_OPTIONS,
  REASONING_LEVEL_OPTIONS,
  resolveTwoClickConfirm,
  type AiSettings,
  type GeminiModelId,
  type MediaResolutionSetting,
  type QuickScanSensitivity,
  type ReasoningLevel,
  type SavedApiKeyEntry,
} from '../ui/aiSettings.ts';
import {UI_LABELS} from '../ui/labels.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';
import {ConfirmDialog, type ConfirmDialogRequest} from './ConfirmDialog.tsx';

export interface AiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AiSettings;
  hasApiKey: boolean;
  onUpdateSettings: (patch: Partial<AiSettings>) => void;
  onSetApiKey: (apiKey: string) => void;
  onAddSavedKey?: (initial?: Partial<Pick<SavedApiKeyEntry, 'label' | 'apiKey'>>) => string;
  onUpdateSavedKey?: (
    id: string,
    patch: Partial<Pick<SavedApiKeyEntry, 'label' | 'apiKey'>>
  ) => void;
  onRemoveSavedKey?: (id: string) => void;
  onSetPrimaryKey?: (id: string) => void;
  onSetQuickScanKey?: (id: string | null) => void;
  onSetSessionOnly: (sessionOnly: boolean) => void;
  onClearApiKey: () => void;
  onResetDefaults: () => void;
}

function formatCompactRate(usdPer1M: number): string {
  return Number.isInteger(usdPer1M) ? `$${usdPer1M}` : `$${usdPer1M.toFixed(2)}`;
}

function maskKeySuffix(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length === 0) return UI_LABELS.ai.settingsModal.emptyKeyTag;
  if (trimmed.length <= 8) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

interface CompactToggleSwitchProps {
  checked: boolean;
  ariaLabel: string;
  onToggle: () => void;
}

function CompactToggleSwitch({checked, ariaLabel, onToggle}: CompactToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
        checked
          ? 'border-btn-primary-bg bg-btn-primary-bg'
          : 'border-border-main bg-surface-muted'
      }`}
    >
      <span
        className={`inline-block h-3 w-3 rounded-full transition-transform ${
          checked ? 'translate-x-[15px] bg-btn-primary-text' : 'translate-x-0.5 bg-text-muted'
        }`}
      />
    </button>
  );
}

interface KeyRowActionControlsProps {
  entryLabel: string;
  isDeleteArmed: boolean;
  showEditButton: boolean;
  showDoneEditButton: boolean;
  onStartEdit: () => void;
  onFinishEdit: () => void;
  onRemoveClick: () => void;
}

function KeyRowActionControls({
  entryLabel,
  isDeleteArmed,
  showEditButton,
  showDoneEditButton,
  onStartEdit,
  onFinishEdit,
  onRemoveClick,
}: KeyRowActionControlsProps) {
  const labels = UI_LABELS.ai.settingsModal;

  return (
    <div className="flex items-center gap-1 shrink-0">
      {showEditButton && (
        <button
          type="button"
          onClick={onStartEdit}
          aria-label={labels.editKeyAria(entryLabel)}
          title={labels.editKeyAria(entryLabel)}
          className="rounded-lg p-1 text-text-faint hover:text-text-main hover:bg-surface-muted transition-colors cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}

      {showDoneEditButton && (
        <button
          type="button"
          onClick={onFinishEdit}
          aria-label={labels.finishEditKeyAria(entryLabel)}
          title={labels.finishEditKeyAria(entryLabel)}
          className="rounded-lg border border-border-main bg-surface-subtle p-1 text-text-body hover:text-text-main hover:bg-surface-hover transition-colors cursor-pointer"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={onRemoveClick}
        aria-label={
          isDeleteArmed
            ? labels.confirmRemoveKeyAria(entryLabel)
            : labels.removeKeyAria(entryLabel)
        }
        title={
          isDeleteArmed
            ? labels.confirmRemoveKeyTitle(entryLabel)
            : labels.removeKeyAria(entryLabel)
        }
        className={
          isDeleteArmed
            ? 'inline-flex items-center gap-1 rounded-lg bg-red-500 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-red-600 transition-colors cursor-pointer'
            : 'rounded-lg p-1 text-text-faint hover:text-red-600 dark:hover:text-red-400 hover:bg-surface-muted transition-colors cursor-pointer'
        }
      >
        <Trash2 className={isDeleteArmed ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        {isDeleteArmed && <span>{labels.confirmRemoveKeyButton}</span>}
      </button>
    </div>
  );
}

export function AiSettingsModal(props: AiSettingsModalProps) {
  if (!props.isOpen) return null;
  return <AiSettingsModalContent {...props} />;
}

function AiSettingsModalContent({
  onClose,
  settings,
  hasApiKey,
  onUpdateSettings,
  onSetApiKey,
  onAddSavedKey,
  onUpdateSavedKey,
  onRemoveSavedKey,
  onSetPrimaryKey,
  onSetQuickScanKey,
  onSetSessionOnly,
  onClearApiKey,
  onResetDefaults,
}: Omit<AiSettingsModalProps, 'isOpen'>) {
  const [revealedKeyIds, setRevealedKeyIds] = useState<Record<string, boolean>>({});
  const [editingKeyIds, setEditingKeyIds] = useState<Record<string, boolean>>({});
  const [pendingFocusKeyId, setPendingFocusKeyId] = useState<string | null>(null);
  const [pendingRemoveKeyId, setPendingRemoveKeyId] = useState<string | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmDialogRequest | null>(null);
  const firstKeyInputRef = useRef<HTMLInputElement | null>(null);
  const keyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const labels = UI_LABELS.ai.settingsModal;

  const isAlreadyDefault = isDefaultAiPreferences(settings);
  const selectedModelOption = getSelectableGeminiModelOption(settings.model);
  const selectedReasoning = getReasoningLevelOption(settings.reasoningLevel);
  const selectedSensitivity =
    QUICK_SCAN_SENSITIVITY_OPTIONS.find((s) => s.id === settings.quickScanSensitivity) ??
    QUICK_SCAN_SENSITIVITY_OPTIONS[1];
  const selectedMediaResolution =
    MEDIA_RESOLUTION_OPTIONS.find((m) => m.id === settings.mediaResolution) ??
    MEDIA_RESOLUTION_OPTIONS[0];

  const configuredKeysCount = settings.savedKeys.filter((k) => k.apiKey.trim().length > 0).length;
  const effectivePrimaryEntry =
    settings.savedKeys.find((k) => k.id === settings.primaryKeyId) ?? settings.savedKeys[0];
  const effectivePrimaryId = effectivePrimaryEntry?.id ?? '';
  const explicitQuickScanEntry = settings.quickScanKeyId
    ? settings.savedKeys.find((k) => k.id === settings.quickScanKeyId)
    : undefined;
  const effectiveQuickScanEntry = explicitQuickScanEntry ?? effectivePrimaryEntry;
  const effectiveQuickScanId = effectiveQuickScanEntry?.id ?? '';
  const isScanSplitFromChat =
    Boolean(effectivePrimaryId && effectiveQuickScanId) &&
    effectiveQuickScanId !== effectivePrimaryId;
  const showActiveSplitNotice =
    isScanSplitFromChat &&
    configuredKeysCount > 0 &&
    Boolean(effectivePrimaryEntry?.apiKey.trim() || effectiveQuickScanEntry?.apiKey.trim());

  const primaryKeyLabel = effectivePrimaryEntry?.label.trim() || DEFAULT_SAVED_KEY_LABEL;
  const quickScanKeyLabel = effectiveQuickScanEntry?.label.trim() || primaryKeyLabel;

  useEffect(() => {
    if (!hasApiKey && settings.savedKeys.length === 0) {
      firstKeyInputRef.current?.focus();
    }
    // Intentionally run only on modal mount so nested dialogs never steal focus back to the key box
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Let nested ConfirmDialog handle Escape first without closing AI Settings underneath
      if (confirmRequest) return;
      event.preventDefault();
      if (pendingRemoveKeyId) {
        setPendingRemoveKeyId(null);
        return;
      }
      onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [confirmRequest, pendingRemoveKeyId, onClose]);

  useEffect(() => {
    if (!pendingRemoveKeyId) return;
    if (!settings.savedKeys.some((entry) => entry.id === pendingRemoveKeyId)) {
      setPendingRemoveKeyId(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setPendingRemoveKeyId((current) => (current === pendingRemoveKeyId ? null : current));
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [pendingRemoveKeyId, settings.savedKeys]);

  useEffect(() => {
    if (!pendingFocusKeyId) return;
    const target = keyInputRefs.current[pendingFocusKeyId];
    if (target) {
      target.scrollIntoView?.({block: 'nearest'});
      target.focus();
      setPendingFocusKeyId(null);
    }
  }, [pendingFocusKeyId, settings.savedKeys, editingKeyIds]);

  const toggleRevealKey = (id: string) => {
    setRevealedKeyIds((prev) => ({...prev, [id]: !prev[id]}));
  };

  const handleStartEditKey = (id: string) => {
    setPendingRemoveKeyId(null);
    setEditingKeyIds((prev) => ({...prev, [id]: true}));
    setPendingFocusKeyId(id);
  };

  const handleFinishEditKey = (id: string) => {
    setEditingKeyIds((prev) => {
      if (!prev[id]) return prev;
      const next = {...prev};
      delete next[id];
      return next;
    });
    setRevealedKeyIds((prev) => {
      if (!prev[id]) return prev;
      const next = {...prev};
      delete next[id];
      return next;
    });
  };

  const handleAddKey = () => {
    setPendingRemoveKeyId(null);
    if (settings.savedKeys.length === 0) {
      if (onAddSavedKey) {
        onAddSavedKey({label: DEFAULT_SAVED_KEY_LABEL, apiKey: settings.apiKey});
        const secondPreview = createNextSavedKeyEntry([
          {id: DEFAULT_SAVED_KEY_ID, label: DEFAULT_SAVED_KEY_LABEL, apiKey: settings.apiKey},
        ]);
        const secondId = onAddSavedKey({label: secondPreview.label, apiKey: ''});
        const focusId = secondId || secondPreview.id;
        setEditingKeyIds((prev) => ({...prev, [focusId]: true}));
        setPendingFocusKeyId(focusId);
        return;
      }
    }
    const predicted = createNextSavedKeyEntry(settings.savedKeys);
    if (onAddSavedKey) {
      const createdId = onAddSavedKey();
      const focusId = createdId || predicted.id;
      setEditingKeyIds((prev) => ({...prev, [focusId]: true}));
      setPendingFocusKeyId(focusId);
      return;
    }
    onUpdateSettings({
      savedKeys: [...settings.savedKeys, predicted],
      primaryKeyId: settings.primaryKeyId || predicted.id,
    });
    setEditingKeyIds((prev) => ({...prev, [predicted.id]: true}));
    setPendingFocusKeyId(predicted.id);
  };

  const handleRowRemoveClick = (id: string) => {
    const step = resolveTwoClickConfirm(pendingRemoveKeyId, id);
    setPendingRemoveKeyId(step.nextArmedId);
    if (!step.confirmed) {
      return;
    }
    setRevealedKeyIds((prev) => {
      if (!prev[id]) return prev;
      const next = {...prev};
      delete next[id];
      return next;
    });
    setEditingKeyIds((prev) => {
      if (!prev[id]) return prev;
      const next = {...prev};
      delete next[id];
      return next;
    });
    onRemoveSavedKey?.(id);
  };

  const handleClearAll = () => {
    setPendingRemoveKeyId(null);
    setRevealedKeyIds({});
    setEditingKeyIds({});
    onClearApiKey();
    firstKeyInputRef.current?.focus();
  };

  const handleRequestClearAll = () => {
    setPendingRemoveKeyId(null);
    setConfirmRequest({
      title: labels.clearAllConfirmTitle,
      description: labels.clearAllConfirmDesc(configuredKeysCount),
      confirmLabel: labels.clearAllConfirmAction,
      tone: 'danger',
      icon: 'warning',
      onConfirm: handleClearAll,
    });
  };

  const handleRequestResetDefaults = () => {
    setPendingRemoveKeyId(null);
    setConfirmRequest({
      title: labels.resetDefaultsConfirmTitle,
      description: labels.resetDefaultsConfirmDesc,
      confirmLabel: labels.resetDefaultsConfirmAction,
      tone: 'danger',
      icon: 'warning',
      onConfirm: onResetDefaults,
    });
  };

  const isStarterMode = settings.savedKeys.length === 0;
  const displayedKeys: SavedApiKeyEntry[] = isStarterMode
    ? [{id: DEFAULT_SAVED_KEY_ID, label: DEFAULT_SAVED_KEY_LABEL, apiKey: settings.apiKey}]
    : settings.savedKeys;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={labels.dialogAria}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !confirmRequest) {
            onClose();
          }
        }}
        className={UI_TOKENS.modal.overlay}
      >
        <div className="bg-surface w-full max-w-[900px] max-h-[90dvh] rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
          {/* Compact Header */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-border-subtle bg-surface-subtle shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-main bg-surface text-text-main"
              >
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-[15px] font-bold tracking-tight text-text-main leading-tight">
                  {labels.title}
                </h2>
                <p className="text-[11px] text-text-muted truncate">{labels.subtitle}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={labels.closeAria}
              className={UI_TOKENS.button.iconClose}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Flexible-Height 2-Column Body: Everyday Controls (Left) + Setup & Display (Right) */}
          <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll px-5 py-4">
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.16fr)_minmax(0,0.94fr)] gap-4">
              {/* Left Column: Primary Everyday Controls (Chat & Token Quality + Scan & Eval) */}
              <div className="flex flex-col gap-3.5 min-w-0">
                {/* Card 1: Chat Model & Token Quality (unified cost/quality driver section) */}
                <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                    <span className="text-[11.5px] font-semibold tracking-tight text-text-main">
                      {labels.chatSectionHeading}
                    </span>
                    <span className="text-[10.5px] text-text-muted truncate">
                      {labels.chatSectionMeta}
                    </span>
                  </div>

                  {/* Gemini Models (3-col: Helium -> Neon -> Carbon, plus compact Legacy row) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                        {labels.modelLabel}
                      </span>
                      <span className="font-mono text-[10px] text-text-faint">
                        {labels.modelMetaHint}
                      </span>
                    </div>

                    <div role="radiogroup" aria-label={labels.modelGroupAria} className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PRIMARY_GEMINI_MODEL_OPTIONS.map((option) => {
                          const selected = settings.model === option.id;
                          const pricing = getGeminiModelPricing(option.id);
                          const rateText = `${formatCompactRate(pricing.inputPer1M)} / ${formatCompactRate(
                            pricing.outputPer1M
                          )}`;

                          return (
                            <button
                              key={option.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              title={`${option.id} — ${option.description}`}
                              onClick={() => onUpdateSettings({model: option.id as GeminiModelId})}
                              className={`flex flex-col justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'border-btn-primary-bg bg-surface-muted'
                                  : 'border-border-main bg-surface hover:bg-surface-subtle'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs font-semibold text-text-main truncate">
                                    {option.shortLabel}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                                      selected
                                        ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                                        : 'border-border-main bg-surface'
                                    }`}
                                  >
                                    {selected && <Check className="h-2.5 w-2.5" />}
                                  </span>
                                </div>
                                <p className="text-[10.5px] leading-snug text-text-muted">
                                  {option.compactDesc}
                                </p>
                              </div>

                              <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-border-subtle/70 font-mono text-[10px] text-text-faint tabular-nums">
                                <span>{rateText}</span>
                                {pricing.isPromoRate && (
                                  <span className="rounded px-1 py-0.25 text-[9px] auteur-phase-aesthetic">
                                    {labels.modelPromoBadge}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {LEGACY_SELECTABLE_GEMINI_MODEL_OPTIONS.length > 0 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <span className="text-[9.5px] font-semibold uppercase tracking-wider text-text-faint">
                              {labels.legacyModelLabel}
                            </span>
                            <span className="text-[10px] text-text-faint">
                              {labels.legacyModelHint}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            {LEGACY_SELECTABLE_GEMINI_MODEL_OPTIONS.map((option) => {
                              const selected = settings.model === option.id;
                              const pricing = getGeminiModelPricing(option.id);
                              const rateText = `${formatCompactRate(pricing.inputPer1M)} / ${formatCompactRate(
                                pricing.outputPer1M
                              )}`;

                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={selected}
                                  title={`${option.id} — ${option.description}`}
                                  onClick={() =>
                                    onUpdateSettings({model: option.id as GeminiModelId})
                                  }
                                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                                    selected
                                      ? 'border-btn-primary-bg bg-surface-muted'
                                      : 'border-border-subtle bg-surface-subtle/40 hover:bg-surface-subtle'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      aria-hidden="true"
                                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                                        selected
                                          ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                                          : 'border-border-main bg-surface'
                                      }`}
                                    >
                                      {selected && <Check className="h-2.5 w-2.5" />}
                                    </span>
                                    <span className="text-[11.5px] font-semibold text-text-main shrink-0">
                                      {option.label}
                                    </span>
                                    <span className="rounded px-1 py-0.25 text-[9px] font-medium auteur-phase-slate shrink-0">
                                      {labels.legacyModelBadge}
                                    </span>
                                    <span className="text-[10.5px] text-text-muted truncate hidden sm:inline">
                                      {option.compactDesc}
                                    </span>
                                  </div>
                                  <span className="font-mono text-[10px] text-text-faint tabular-nums shrink-0">
                                    {rateText}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reasoning Level Segmented Control (5 levels; Helium supports all 5) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted shrink-0">
                        {labels.reasoningLabel}
                      </span>
                      <span className="text-[11px] text-text-muted truncate">
                        {selectedReasoning.description}
                      </span>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label={labels.reasoningGroupAria}
                      className={`${UI_TOKENS.button.segmentedGroup} grid grid-cols-5 w-full`}
                    >
                      {REASONING_LEVEL_OPTIONS.map((option) => {
                        const supported = isReasoningLevelSupportedByModel(
                          settings.model,
                          option.id
                        );
                        const selected = supported && settings.reasoningLevel === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-disabled={!supported}
                            disabled={!supported}
                            title={
                              supported
                                ? option.description
                                : labels.reasoningUnsupportedHint(
                                    option.label,
                                    selectedModelOption.label
                                  )
                            }
                            onClick={() => {
                              if (!supported) return;
                              onUpdateSettings({reasoningLevel: option.id as ReasoningLevel});
                            }}
                            className={`${
                              selected
                                ? UI_TOKENS.button.segmentedItemActive
                                : UI_TOKENS.button.segmentedItem
                            } justify-center py-1 ${
                              !supported ? 'opacity-35 cursor-not-allowed hover:text-text-muted' : ''
                            }`}
                          >
                            <span className="truncate">{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Input Media Quality (Gemini media_resolution) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted shrink-0">
                        {labels.mediaResolutionLabel}
                      </span>
                      <span
                        title={labels.mediaResolutionHint}
                        className="text-[11px] text-text-muted truncate"
                      >
                        {selectedMediaResolution.description}
                      </span>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label={labels.mediaResolutionGroupAria}
                      className={`${UI_TOKENS.button.segmentedGroup} grid grid-cols-5 w-full`}
                    >
                      {MEDIA_RESOLUTION_OPTIONS.map((option) => {
                        const selected = settings.mediaResolution === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            title={option.description}
                            onClick={() =>
                              onUpdateSettings({
                                mediaResolution: option.id as MediaResolutionSetting,
                              })
                            }
                            className={`${
                              selected
                                ? UI_TOKENS.button.segmentedItemActive
                                : UI_TOKENS.button.segmentedItem
                            } justify-center py-1`}
                          >
                            <span>{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Card 2: Scan & Eval (Dedicated Gemini Decision Engine section) */}
                <section className="rounded-2xl border border-border-subtle bg-surface-subtle/55 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold tracking-tight text-text-main">
                      {labels.scanSectionHeading}
                    </span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-muted truncate">
                        {labels.scanEngineBadge}
                      </span>
                      {configuredKeysCount > 0 && (
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium truncate max-w-[110px] ${
                            isScanSplitFromChat
                              ? 'auteur-phase-aesthetic'
                              : 'border-border-subtle bg-surface text-text-muted'
                          }`}
                        >
                          {labels.scanRoutedKeyBadge(quickScanKeyLabel)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted shrink-0">
                        {labels.sensitivitySubLabel}
                      </span>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label={labels.quickScanSensitivityGroupAria}
                      className={`${UI_TOKENS.button.segmentedGroup} grid grid-cols-3 w-full`}
                    >
                      {QUICK_SCAN_SENSITIVITY_OPTIONS.map((option) => {
                        const selected = settings.quickScanSensitivity === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            title={option.description}
                            onClick={() =>
                              onUpdateSettings({
                                quickScanSensitivity: option.id as QuickScanSensitivity,
                              })
                            }
                            className={`${
                              selected
                                ? UI_TOKENS.button.segmentedItemActive
                                : UI_TOKENS.button.segmentedItem
                            } justify-center py-1`}
                          >
                            <span>{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[10.5px] leading-snug text-text-muted">
                      {selectedSensitivity.description}
                    </p>
                  </div>
                </section>
              </div>

              {/* Right Column: Secondary Setup & Preferences (BYOK Key Vault + Display Toggles) */}
              <div className="flex flex-col gap-3.5 min-w-0">
                {/* Card 3: Set-and-Forget BYOK Keyring & Role Routing */}
                <section className="flex-1 flex flex-col gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle/40 p-3.5">
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <span className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-tight text-text-main">
                      <KeyRound className="h-3.5 w-3.5 text-text-faint" />
                      <span>{labels.apiKeyLabel}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                        configuredKeysCount > 0
                          ? 'auteur-phase-aesthetic'
                          : 'border-border-main bg-surface text-text-faint'
                      }`}
                    >
                      {configuredKeysCount > 0 && <Check className="h-2.5 w-2.5" />}
                      <span>
                        {configuredKeysCount === 0
                          ? labels.keyMissingBadge
                          : configuredKeysCount === 1
                            ? labels.keyConfiguredBadge
                            : labels.keysConfiguredBadge(configuredKeysCount)}
                      </span>
                    </span>
                  </div>

                  {/* Role Assignment: Chat vs. Scan */}
                  {!isStarterMode && (
                    <div className="shrink-0 pb-2.5 border-b border-border-subtle/80 space-y-1.5">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1 min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-text-muted truncate">
                            {labels.chatKeyLabel}
                          </span>
                          <select
                            value={effectivePrimaryId}
                            aria-label={labels.chatKeyAria}
                            onChange={(e) => onSetPrimaryKey?.(e.target.value)}
                            className={`${UI_TOKENS.input.field} py-1 text-[11.5px] cursor-pointer`}
                          >
                            {settings.savedKeys.map((entry, idx) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.label.trim() || `Key ${idx + 1}`} (
                                {maskKeySuffix(entry.apiKey)})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1 min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-text-muted truncate">
                            {labels.quickScanKeyLabel}
                          </span>
                          <select
                            value={settings.quickScanKeyId ?? ''}
                            aria-label={labels.quickScanKeyAria}
                            onChange={(e) =>
                              onSetQuickScanKey?.(e.target.value ? e.target.value : null)
                            }
                            className={`${UI_TOKENS.input.field} py-1 text-[11.5px] cursor-pointer`}
                          >
                            <option value="">
                              {labels.quickScanSameAsChat(primaryKeyLabel)}
                            </option>
                            {settings.savedKeys.map((entry, idx) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.label.trim() || `Key ${idx + 1}`} (
                                {maskKeySuffix(entry.apiKey)})
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {showActiveSplitNotice && (
                        <p className="text-[10.5px] leading-snug text-text-muted">
                          {labels.scanSplitRoutingActive(quickScanKeyLabel, primaryKeyLabel)}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Saved Keys List (min-h floor guarantees active editing never squishes; max-h bounds extra rows cleanly) */}
                  <div className="flex-1 min-h-[132px] max-h-[260px] space-y-1.5 overflow-y-auto auteur-pane-scroll pr-0.5">
                    {displayedKeys.map((entry, idx) => {
                      const isRevealed = Boolean(revealedKeyIds[entry.id]);
                      const entryLabel = entry.label.trim() || `Key ${idx + 1}`;
                      const isSingleEmptyKey =
                        settings.savedKeys.length === 1 && entry.apiKey.trim().length === 0;
                      const isEditing =
                        isStarterMode || Boolean(editingKeyIds[entry.id]) || isSingleEmptyKey;
                      const isDeleteArmed = pendingRemoveKeyId === entry.id;

                      if (!isEditing) {
                        return (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface px-2.5 py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => handleStartEditKey(entry.id)}
                              title={labels.editKeyAria(entryLabel)}
                              className="flex items-center justify-between gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                            >
                              <span className="text-xs font-semibold text-text-main truncate group-hover:underline">
                                {entryLabel}
                              </span>
                              <span className="font-mono text-[10.5px] text-text-faint shrink-0">
                                {maskKeySuffix(entry.apiKey)}
                              </span>
                            </button>

                            <KeyRowActionControls
                              entryLabel={entryLabel}
                              isDeleteArmed={isDeleteArmed}
                              showEditButton={true}
                              showDoneEditButton={false}
                              onStartEdit={() => handleStartEditKey(entry.id)}
                              onFinishEdit={() => handleFinishEditKey(entry.id)}
                              onRemoveClick={() => handleRowRemoveClick(entry.id)}
                            />
                          </div>
                        );
                      }

                      return (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-border-main bg-surface p-2 space-y-1.5"
                        >
                          {!isStarterMode && (
                            <div className="flex items-center justify-between gap-1.5">
                              <input
                                type="text"
                                data-native-undo="true"
                                autoComplete="off"
                                spellCheck={false}
                                value={entry.label}
                                onChange={(e) => {
                                  if (isDeleteArmed) {
                                    setPendingRemoveKeyId(null);
                                  }
                                  onUpdateSavedKey?.(entry.id, {label: e.target.value});
                                }}
                                placeholder={labels.keyNamePlaceholder}
                                aria-label={labels.keyNameAria(idx)}
                                className={`${UI_TOKENS.input.field} flex-1 min-w-0 py-1 text-xs font-medium`}
                              />

                              <KeyRowActionControls
                                entryLabel={entryLabel}
                                isDeleteArmed={isDeleteArmed}
                                showEditButton={false}
                                showDoneEditButton={
                                  settings.savedKeys.length > 1 || entry.apiKey.trim().length > 0
                                }
                                onStartEdit={() => handleStartEditKey(entry.id)}
                                onFinishEdit={() => handleFinishEditKey(entry.id)}
                                onRemoveClick={() => handleRowRemoveClick(entry.id)}
                              />
                            </div>
                          )}

                          <div key="secret-input-row" className="relative">
                            <input
                              ref={(el) => {
                                if (idx === 0) {
                                  firstKeyInputRef.current = el;
                                }
                                keyInputRefs.current[entry.id] = el;
                              }}
                              type={isRevealed ? 'text' : 'password'}
                              data-native-undo="true"
                              autoComplete="off"
                              spellCheck={false}
                              value={entry.apiKey}
                              onChange={(e) => {
                                if (isStarterMode) {
                                  if (e.target.value.trim().length > 0) {
                                    // Keep the newly promoted key row open for editing until user finishes
                                    setEditingKeyIds((prev) =>
                                      prev[entry.id] ? prev : {...prev, [entry.id]: true}
                                    );
                                  }
                                  onSetApiKey(e.target.value);
                                } else {
                                  if (isDeleteArmed) {
                                    setPendingRemoveKeyId(null);
                                  }
                                  onUpdateSavedKey?.(entry.id, {apiKey: e.target.value});
                                }
                              }}
                              placeholder={labels.apiKeyPlaceholder}
                              aria-label={labels.keyValueAria(entryLabel)}
                              className={`${UI_TOKENS.input.field} py-1.5 pr-8 font-mono`}
                            />
                            <button
                              type="button"
                              onClick={() => toggleRevealKey(entry.id)}
                              aria-label={isRevealed ? labels.hideKeyAria : labels.showKeyAria}
                              title={isRevealed ? labels.hideKeyAria : labels.showKeyAria}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-text-faint hover:text-text-main hover:bg-surface-muted transition-colors cursor-pointer"
                            >
                              {isRevealed ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Keyring actions: + Add key | Clear All */}
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleAddKey}
                      aria-label={labels.addKeyAria}
                      className={`${UI_TOKENS.button.secondary} inline-flex items-center gap-1 px-2.5 py-1 text-[11px]`}
                    >
                      <Plus className="h-3 w-3" />
                      <span>{labels.addKeyButton}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRequestClearAll}
                      disabled={settings.savedKeys.length === 0 && !hasApiKey}
                      aria-label={labels.clearKeyAria}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-text-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-surface-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{labels.clearKeyButton}</span>
                    </button>
                  </div>

                  {/* Clean single-line Privacy & Session-only footer */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle/80 text-[11px] text-text-muted shrink-0">
                    <div
                      title={labels.privacyNote}
                      className="flex items-center gap-1.5 min-w-0"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--phase-aesthetic-text)]" />
                      <span className="truncate">{labels.privacyBadgeShort}</span>
                    </div>

                    <div
                      title={labels.sessionOnlyDesc}
                      className="flex items-center gap-2 shrink-0"
                    >
                      <span className="text-[11px] font-medium text-text-body">
                        {labels.sessionOnlyLabel}
                      </span>
                      <CompactToggleSwitch
                        checked={settings.sessionOnly}
                        ariaLabel={labels.sessionOnlyAria}
                        onToggle={() => onSetSessionOnly(!settings.sessionOnly)}
                      />
                    </div>
                  </div>
                </section>

                {/* Card 4: Display & Diagnostics Toggles */}
                <section className="shrink-0 rounded-2xl border border-border-subtle bg-surface-subtle/40 p-3 space-y-2">
                  <span className="block text-[11.5px] font-semibold tracking-tight text-text-main">
                    {labels.displaySectionLabel}
                  </span>
                  <div className="rounded-xl border border-border-subtle bg-surface divide-y divide-border-subtle">
                    {(
                      [
                        {
                          key: 'showThinkingSummary',
                          label: labels.thinkingSummaryLabel,
                          desc: labels.thinkingSummaryDesc,
                          aria: labels.thinkingSummaryAria,
                          checked: settings.showThinkingSummary,
                        },
                        {
                          key: 'showEstimatedCost',
                          label: labels.estimatedCostLabel,
                          desc: labels.estimatedCostDesc,
                          aria: labels.estimatedCostAria,
                          checked: settings.showEstimatedCost,
                        },
                        {
                          key: 'showDebugTrace',
                          label: labels.debugTraceLabel,
                          desc: labels.debugTraceDesc,
                          aria: labels.debugTraceAria,
                          checked: settings.showDebugTrace,
                        },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.key}
                        title={item.desc}
                        className="flex items-center justify-between gap-3 px-3 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-text-main leading-tight">
                            {item.label}
                          </div>
                          <div className="text-[10.5px] leading-snug text-text-muted truncate">
                            {item.desc}
                          </div>
                        </div>
                        <CompactToggleSwitch
                          checked={item.checked}
                          ariaLabel={item.aria}
                          onToggle={() => onUpdateSettings({[item.key]: !item.checked})}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>

          {/* Compact Footer: Reset to defaults (left) + Done (right) */}
          <div className="px-5 py-2.5 border-t border-border-subtle bg-surface-subtle flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              disabled={isAlreadyDefault}
              onClick={handleRequestResetDefaults}
              title={labels.resetDefaultsTitle}
              aria-label={labels.resetDefaultsAria}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-text-muted hover:text-text-main hover:bg-surface-muted transition-colors disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-text-muted disabled:cursor-not-allowed cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{labels.resetDefaultsButton}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`${UI_TOKENS.button.primary} py-1.5`}
            >
              {labels.doneButton}
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
    </>
  );
}
