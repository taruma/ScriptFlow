import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {AuteurLensPresetId, LintRuleOverrides} from '../../../core/index.ts';
import {
  normalizeAssistantFocus,
  type AskQuestionMode,
  type AssistantFocus,
} from '../../../services/auteurKnowledge.ts';
import {
  AUDIT_LENS_PRESET_IDS,
  buildQuickScanEscalationPrompt,
  runQuickScan,
  type QuickScanResult,
} from '../../../services/geminiDecisions.ts';
import {
  GeminiServiceError,
  buildPriorSessionRecap,
  runGeminiAgentTurn,
  type AgentMediaAttachment,
  type PendingQuestionPause,
  type PendingToolResultStep,
} from '../../../services/geminiInteractions.ts';
import type {
  DraftSuggestion,
  PatchSuggestion,
  QuestionSuggestion,
  StagedSuggestion,
  TitleSuggestion,
} from '../../../services/scriptTools.ts';
import {
  buildAuditQuickPrompt,
  buildQuestionToolResultPayload,
  buildScopedRefinePrompt,
  collectPendingBriefAttachments,
  focusToLegacyMode,
  formatQuestionAnswersPrompt,
  getLatestActiveQuickScan,
  hasAnyOmittedOrExpiredMessageAttachments,
  isReferenceAttachmentExpired,
  isSuggestionStale,
  partitionAgentAttachmentsForKey,
  type AiChatMessage,
  type AiTargetScope,
  type AuditQuickCheckId,
  type ChatMessageAttachment,
  type DraftBriefState,
  type QuestionAnswerDraft,
  type SkippedCloudFileNotice,
} from '../../../ui/aiAssistant.ts';
import {
  computeApiKeyFingerprint,
  type MediaResolutionSetting,
} from '../../../ui/aiSettings.ts';
import {
  AI_SESSION_SCHEMA_VERSION,
  compactSessionForStorage,
  createAiSessionId,
  deriveAiSessionTitle,
  parseScriptSessionKey,
  type AiSessionRecord,
} from '../../../ui/aiSessions.ts';
import {
  appendTextDeltaInMessages,
  appendThoughtSummaryDeltaInMessages,
  applyBatchFixesReceiptToMessages,
  applyPatchReceiptToMessages,
  completeAssistantTurnInMessages,
  completeQuickScanInMessages,
  dismissQuickScanInMessages,
  failAssistantTurnInMessages,
  failQuickScanInMessages,
  markQuestionAnsweredInMessages,
  markSuggestionAppliedInMessages,
  markSuggestionDismissedInMessages,
  recordSkillLoadedInMessages,
  recordToolCallResultInMessages,
  recordToolCallStartInMessages,
  resetAssistantTurnForRetryInMessages,
  revertQuestionResponseInMessages,
  stageSuggestionInMessages,
} from '../../../ui/ai/messageReducers.ts';
import type {GeminiModelId, QuickScanSensitivity, ReasoningLevel} from '../../../ui/aiSettings.ts';
import type {AiSkillsState} from '../../../ui/aiSkillsStore.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import {collectActiveAiPatches, type ActiveAiPatchItem} from '../../../ui/patchIndicators.ts';
import type {QuickScanRulesState} from '../../../ui/quickScanRulesStore.ts';

const EMPTY_ACTIVE_PATCHES: ActiveAiPatchItem[] = [];

export interface AiLivePatchActionHandlers {
  applyPatchById: (patchId: string) => void;
  dismissPatchById: (patchId: string) => void;
  auditQuickScanBeat?: (beatIndex: number) => void;
}

export interface CrossScriptSourceInfo {
  originalSessionId: string;
  originalScriptTitle: string;
  originalScriptSessionKey: string;
  originalScriptId: string;
  originalScriptKind: 'custom' | 'example';
}

export interface SubmitPromptOptions {
  overrideFocus?: AssistantFocus;
  displayText?: string;
  scopeLabel?: string;
  askQuestionMode?: AskQuestionMode;
  composerAttachments?: {
    messageAttachments: ChatMessageAttachment[];
    agentAttachments: AgentMediaAttachment[];
    onRestoreOnFailure?: () => void;
  };
}

export interface UseAiChatOrchestratorOptions {
  isOpen: boolean;
  scriptSessionKey: string;
  rawText: string;
  sceneTitle?: string;
  ruleOverrides?: LintRuleOverrides;
  focus: AssistantFocus;
  isEmpty: boolean;
  currentSnapshotHash: string;
  currentDiagnosticsFingerprint: string;
  activeTarget: AiTargetScope;
  brief: DraftBriefState;
  briefIsActive: boolean;
  briefSummaryLabel: string | undefined;
  activeReferenceHandles: readonly string[];
  activeBriefContext: string | undefined;
  hasApiKey: boolean;
  apiKey: string;
  hasQuickScanApiKey?: boolean;
  quickScanApiKey?: string;
  model: GeminiModelId;
  reasoningLevel: ReasoningLevel;
  quickScanSensitivity: QuickScanSensitivity;
  mediaResolution?: MediaResolutionSetting;
  skillsState: AiSkillsState;
  quickScanRulesState: QuickScanRulesState;
  onApplyPatchSuggestion: (
    suggestion: PatchSuggestion,
    kind: 'patch' | 'fix',
    options?: {batchCount?: number}
  ) => Promise<boolean> | boolean;
  onApplyDraftSuggestion: (suggestion: DraftSuggestion) => Promise<boolean> | boolean;
  onApplyTitleSuggestion: (suggestion: TitleSuggestion) => Promise<boolean> | boolean;
  onActivePatchesChange?: (patches: ActiveAiPatchItem[]) => void;
  onActiveQuickScanChange?: (quickScan: QuickScanResult | null) => void;
  onRegisterLivePatchActions?: (actions: AiLivePatchActionHandlers | null) => void;
  onHasActiveInteractionChange: (active: boolean) => void;
  onLastInteractionKeyFingerprintChange?: (fingerprint: string | undefined) => void;
  onLastTurnSnapshotHashChange: (hash: string | undefined) => void;
  onLastTurnRawTextChange: (rawText: string | undefined) => void;
  onLastTurnSceneTitleChange: (sceneTitle: string | undefined) => void;
  onLastTurnDiagnosticsFingerprintChange: (fingerprint: string | undefined) => void;
  onLastTurnBriefContextChange: (briefContext: string | undefined) => void;
  onOpenSettings: () => void;
  onStreamStart: () => void;
  onResetChatUi: () => void;
  onScriptSwitchReset: () => void;
  onDraftApplied: () => void;
  onPersistSession?: (record: AiSessionRecord) => void | Promise<unknown>;
  onHydrateUiState?: (state: {
    focus: AssistantFocus;
    selectedTargetKey: string;
    brief: DraftBriefState;
  }) => void;
}

export interface AiChatOrchestrator {
  messages: AiChatMessage[];
  isStreaming: boolean;
  activeSessionId: string | null;
  crossScriptSource: CrossScriptSourceInfo | null;
  isChatChainKeyMismatch: boolean;
  dismissCrossScriptSource: () => void;
  hydrateSession: (session: AiSessionRecord, options: {isCrossScript: boolean}) => void;
  submitPrompt: (rawUserPrompt: string, options?: SubmitPromptOptions) => Promise<void>;
  handleStopRun: () => void;
  handleResetChat: () => void;
  handleQuickAudit: (checkId: AuditQuickCheckId) => void;
  handleQuickScan: () => Promise<void>;
  handleDismissQuickScan: (messageId: string) => void;
  handleDeepAuditFromQuickScan: (
    selectedLenses: AuteurLensPresetId[],
    result: QuickScanResult,
    targetBeatIndex?: number
  ) => void;
  handleApplyPatch: (
    messageId: string,
    suggestion: PatchSuggestion,
    kind: 'patch' | 'fix'
  ) => Promise<void>;
  handleApplyAuditFixesBatch: (
    messageId: string,
    batchPatch: PatchSuggestion,
    includedFixIds: string[]
  ) => Promise<void>;
  handleApplyDraft: (messageId: string, suggestion: DraftSuggestion) => Promise<void>;
  handleApplyTitle: (messageId: string, suggestion: TitleSuggestion) => Promise<void>;
  handleSubmitQuestionAnswers: (
    messageId: string,
    suggestion: QuestionSuggestion,
    answers: Record<string, QuestionAnswerDraft>
  ) => void;
  handleSkipQuestion: (messageId: string, suggestion: QuestionSuggestion) => void;
  markSuggestionApplied: (messageId: string, suggestionId: string) => void;
  markSuggestionDismissed: (messageId: string, suggestionId: string) => void;
}

export function useAiChatOrchestrator({
  isOpen,
  scriptSessionKey,
  rawText,
  sceneTitle,
  ruleOverrides,
  focus,
  isEmpty,
  currentSnapshotHash,
  currentDiagnosticsFingerprint,
  activeTarget,
  brief,
  briefIsActive,
  briefSummaryLabel,
  activeReferenceHandles,
  activeBriefContext,
  hasApiKey,
  apiKey,
  hasQuickScanApiKey,
  quickScanApiKey,
  model,
  reasoningLevel,
  quickScanSensitivity,
  mediaResolution = 'default',
  skillsState,
  quickScanRulesState,
  onApplyPatchSuggestion,
  onApplyDraftSuggestion,
  onApplyTitleSuggestion,
  onActivePatchesChange,
  onActiveQuickScanChange,
  onRegisterLivePatchActions,
  onHasActiveInteractionChange,
  onLastInteractionKeyFingerprintChange,
  onLastTurnSnapshotHashChange,
  onLastTurnRawTextChange,
  onLastTurnSceneTitleChange,
  onLastTurnDiagnosticsFingerprintChange,
  onLastTurnBriefContextChange,
  onOpenSettings,
  onStreamStart,
  onResetChatUi,
  onScriptSwitchReset,
  onDraftApplied,
  onPersistSession,
  onHydrateUiState,
}: UseAiChatOrchestratorOptions): AiChatOrchestrator {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [crossScriptSource, setCrossScriptSource] = useState<CrossScriptSourceInfo | null>(null);
  const [persistGeneration, setPersistGeneration] = useState<number>(0);

  const messagesRef = useRef<AiChatMessage[]>(messages);
  messagesRef.current = messages;

  const activeSessionIdRef = useRef<string | null>(null);
  const activeSessionCreatedAtRef = useRef<number | null>(null);
  const activeSessionMetaRef = useRef<{
    title?: string;
    titleIsCustom?: boolean;
    pinned?: boolean;
    hasOmittedMedia?: boolean;
    forkedFromSessionId?: string;
    forkedFromScriptTitle?: string;
  } | null>(null);
  const needsRecapBridgeRef = useRef<boolean>(false);
  const crossScriptSourceRef = useRef<CrossScriptSourceInfo | null>(null);
  const dirtyPersistRef = useRef<boolean>(false);
  const skipNextBriefPersistRef = useRef<boolean>(false);

  const lastInteractionIdRef = useRef<string | undefined>(undefined);
  const lastInteractionKeyFingerprintRef = useRef<string | undefined>(undefined);
  const [lastInteractionIdState, setLastInteractionIdState] = useState<string | undefined>(undefined);
  const [lastInteractionKeyFingerprintState, setLastInteractionKeyFingerprintState] = useState<
    string | undefined
  >(undefined);
  const lastTurnSnapshotHashRef = useRef<string | undefined>(undefined);
  const lastTurnRawTextRef = useRef<string | undefined>(undefined);
  const lastTurnSceneTitleRef = useRef<string | undefined>(undefined);
  const lastTurnDiagnosticsFingerprintRef = useRef<string | undefined>(undefined);
  const lastTurnBriefContextRef = useRef<string | undefined>(undefined);
  const lastAppliedAssistantRef = useRef<{hash: string; rawText: string} | null>(null);
  const sentAttachmentFingerprintsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRunIdRef = useRef<number>(0);
  const lastSessionKeyRef = useRef<string>(scriptSessionKey);
  const pendingQuestionRef = useRef<
    (PendingQuestionPause & {messageId: string; suggestion: QuestionSuggestion}) | null
  >(null);

  const latestContextRef = useRef({
    scriptSessionKey,
    sceneTitle,
    focus,
    selectedTargetKey: activeTarget.key,
    model,
    brief,
  });
  latestContextRef.current = {
    scriptSessionKey,
    sceneTitle,
    focus,
    selectedTargetKey: activeTarget.key,
    model,
    brief,
  };

  const onPersistSessionRef = useRef(onPersistSession);
  onPersistSessionRef.current = onPersistSession;

  const buildPersistSnapshot = useCallback(
    (snapshotMessages: readonly AiChatMessage[]): AiSessionRecord => {
      const ctx = latestContextRef.current;
      const now = Date.now();
      const sessionId = activeSessionIdRef.current ?? createAiSessionId();
      activeSessionIdRef.current = sessionId;
      const createdAt = activeSessionCreatedAtRef.current ?? now;
      activeSessionCreatedAtRef.current = createdAt;
      const parsedKey = parseScriptSessionKey(ctx.scriptSessionKey);
      const meta = activeSessionMetaRef.current;
      const title =
        meta?.titleIsCustom && meta.title?.trim()
          ? meta.title.trim()
          : deriveAiSessionTitle(snapshotMessages, ctx.sceneTitle);

      return compactSessionForStorage({
        id: sessionId,
        schemaVersion: AI_SESSION_SCHEMA_VERSION,
        title,
        ...(meta?.titleIsCustom ? {titleIsCustom: true} : {}),
        ...(meta?.pinned ? {pinned: true} : {}),
        createdAt,
        updatedAt: Math.max(now, createdAt),
        scriptSessionKey: ctx.scriptSessionKey,
        scriptId: parsedKey.id,
        scriptKind: parsedKey.kind,
        scriptTitleSnapshot: ctx.sceneTitle?.trim() || 'Untitled Scene',
        focus: ctx.focus,
        selectedTargetKey: ctx.selectedTargetKey || 'whole',
        model: ctx.model,
        messageCount: snapshotMessages.length,
        turnCount: snapshotMessages.filter((m) => m.role === 'user').length,
        estimatedCostUsd: 0,
        ...(meta?.hasOmittedMedia ? {hasOmittedMedia: true} : {}),
        ...(meta?.forkedFromSessionId ? {forkedFromSessionId: meta.forkedFromSessionId} : {}),
        ...(meta?.forkedFromScriptTitle
          ? {forkedFromScriptTitle: meta.forkedFromScriptTitle}
          : {}),
        messages: [...snapshotMessages],
        brief: ctx.brief,
        continuity: {
          ...(lastInteractionIdRef.current
            ? {lastInteractionId: lastInteractionIdRef.current}
            : {}),
          ...(lastInteractionKeyFingerprintRef.current
            ? {lastInteractionKeyFingerprint: lastInteractionKeyFingerprintRef.current}
            : {}),
          ...(lastTurnSnapshotHashRef.current !== undefined
            ? {lastTurnSnapshotHash: lastTurnSnapshotHashRef.current}
            : {}),
          ...(lastTurnRawTextRef.current !== undefined
            ? {lastTurnRawText: lastTurnRawTextRef.current}
            : {}),
          ...(lastTurnSceneTitleRef.current !== undefined
            ? {lastTurnSceneTitle: lastTurnSceneTitleRef.current}
            : {}),
          ...(lastTurnDiagnosticsFingerprintRef.current !== undefined
            ? {lastTurnDiagnosticsFingerprint: lastTurnDiagnosticsFingerprintRef.current}
            : {}),
          ...(lastTurnBriefContextRef.current !== undefined
            ? {lastTurnBriefContext: lastTurnBriefContextRef.current}
            : {}),
          ...(sentAttachmentFingerprintsRef.current.size > 0
            ? {sentAttachmentFingerprints: Array.from(sentAttachmentFingerprintsRef.current)}
            : {}),
          ...(pendingQuestionRef.current ? {pendingQuestion: pendingQuestionRef.current} : {}),
        },
      });
    },
    []
  );

  const markDirtyForPersist = useCallback(() => {
    dirtyPersistRef.current = true;
    setPersistGeneration((prev) => prev + 1);
  }, []);

  const flushPersistIfNeeded = useCallback(() => {
    if (!dirtyPersistRef.current || messagesRef.current.length === 0) return;
    dirtyPersistRef.current = false;
    const snapshot = buildPersistSnapshot(messagesRef.current);
    setActiveSessionId(snapshot.id);
    void onPersistSessionRef.current?.(snapshot);
  }, [buildPersistSnapshot]);

  useEffect(() => {
    if (isStreaming || !dirtyPersistRef.current || messages.length === 0) return;
    dirtyPersistRef.current = false;
    const snapshot = buildPersistSnapshot(messages);
    setActiveSessionId(snapshot.id);
    void onPersistSessionRef.current?.(snapshot);
  }, [persistGeneration, isStreaming, messages, buildPersistSnapshot]);

  useEffect(() => {
    if (skipNextBriefPersistRef.current) {
      skipNextBriefPersistRef.current = false;
      return;
    }
    if (!isStreaming && messagesRef.current.length > 0) {
      markDirtyForPersist();
    }
  }, [brief, isStreaming, markDirtyForPersist]);

  const activePatches = useMemo(
    () => (isOpen ? collectActiveAiPatches(messages, currentSnapshotHash) : EMPTY_ACTIVE_PATCHES),
    [isOpen, messages, currentSnapshotHash]
  );

  const activeQuickScan = useMemo(
    () => (isOpen ? getLatestActiveQuickScan(messages, currentSnapshotHash) : null),
    [isOpen, messages, currentSnapshotHash]
  );

  useEffect(() => {
    onActivePatchesChange?.(isOpen ? activePatches : EMPTY_ACTIVE_PATCHES);
  }, [isOpen, activePatches, onActivePatchesChange]);

  useEffect(() => {
    return () => {
      onActivePatchesChange?.(EMPTY_ACTIVE_PATCHES);
    };
  }, [onActivePatchesChange]);

  useEffect(() => {
    onActiveQuickScanChange?.(isOpen ? activeQuickScan : null);
  }, [isOpen, activeQuickScan, onActiveQuickScanChange]);

  useEffect(() => {
    return () => {
      onActiveQuickScanChange?.(null);
    };
  }, [onActiveQuickScanChange]);

  const handleStopRun = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const dismissCrossScriptSource = useCallback(() => {
    crossScriptSourceRef.current = null;
    setCrossScriptSource(null);
  }, []);

  const handleResetChat = useCallback(() => {
    flushPersistIfNeeded();
    activeRunIdRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    dirtyPersistRef.current = false;
    activeSessionIdRef.current = null;
    activeSessionCreatedAtRef.current = null;
    activeSessionMetaRef.current = null;
    setActiveSessionId(null);
    needsRecapBridgeRef.current = false;
    crossScriptSourceRef.current = null;
    setCrossScriptSource(null);
    pendingQuestionRef.current = null;
    lastInteractionIdRef.current = undefined;
    lastInteractionKeyFingerprintRef.current = undefined;
    setLastInteractionIdState(undefined);
    setLastInteractionKeyFingerprintState(undefined);
    lastTurnSnapshotHashRef.current = undefined;
    lastTurnRawTextRef.current = undefined;
    lastTurnSceneTitleRef.current = undefined;
    lastTurnDiagnosticsFingerprintRef.current = undefined;
    lastTurnBriefContextRef.current = undefined;
    lastAppliedAssistantRef.current = null;
    sentAttachmentFingerprintsRef.current.clear();
    onHasActiveInteractionChange(false);
    onLastInteractionKeyFingerprintChange?.(undefined);
    onLastTurnSnapshotHashChange(undefined);
    onLastTurnRawTextChange(undefined);
    onLastTurnSceneTitleChange(undefined);
    onLastTurnDiagnosticsFingerprintChange(undefined);
    onLastTurnBriefContextChange(undefined);
    onResetChatUi();
    messagesRef.current = [];
    setMessages([]);
  }, [
    flushPersistIfNeeded,
    onHasActiveInteractionChange,
    onLastInteractionKeyFingerprintChange,
    onLastTurnSnapshotHashChange,
    onLastTurnRawTextChange,
    onLastTurnSceneTitleChange,
    onLastTurnDiagnosticsFingerprintChange,
    onLastTurnBriefContextChange,
    onResetChatUi,
  ]);

  const hydrateSession = useCallback(
    (session: AiSessionRecord, options: {isCrossScript: boolean}) => {
      flushPersistIfNeeded();
      activeRunIdRef.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setIsStreaming(false);
      dirtyPersistRef.current = false;
      skipNextBriefPersistRef.current = true;

      const normalizedMessages = session.messages.map((msg) => ({...msg, isStreaming: false}));
      messagesRef.current = normalizedMessages;
      setMessages(normalizedMessages);

      if (options.isCrossScript) {
        activeSessionIdRef.current = null;
        activeSessionCreatedAtRef.current = null;
        activeSessionMetaRef.current = session.hasOmittedMedia
          ? {hasOmittedMedia: true}
          : null;
        setActiveSessionId(null);

        needsRecapBridgeRef.current = true;
        const sourceInfo: CrossScriptSourceInfo = {
          originalSessionId: session.id,
          originalScriptTitle: session.scriptTitleSnapshot || 'Untitled Scene',
          originalScriptSessionKey: session.scriptSessionKey,
          originalScriptId: session.scriptId,
          originalScriptKind: session.scriptKind,
        };
        crossScriptSourceRef.current = sourceInfo;
        setCrossScriptSource(sourceInfo);

        pendingQuestionRef.current = null;
        lastInteractionIdRef.current = undefined;
        lastInteractionKeyFingerprintRef.current = undefined;
        setLastInteractionIdState(undefined);
        setLastInteractionKeyFingerprintState(undefined);
        lastTurnSnapshotHashRef.current = undefined;
        lastTurnRawTextRef.current = undefined;
        lastTurnSceneTitleRef.current = undefined;
        lastTurnDiagnosticsFingerprintRef.current = undefined;
        lastTurnBriefContextRef.current = undefined;
        lastAppliedAssistantRef.current = null;
        sentAttachmentFingerprintsRef.current.clear();
        onHasActiveInteractionChange(false);
        onLastInteractionKeyFingerprintChange?.(undefined);
        onLastTurnSnapshotHashChange(undefined);
        onLastTurnRawTextChange(undefined);
        onLastTurnSceneTitleChange(undefined);
        onLastTurnDiagnosticsFingerprintChange(undefined);
        onLastTurnBriefContextChange(undefined);
      } else {
        activeSessionIdRef.current = session.id;
        activeSessionCreatedAtRef.current = session.createdAt;
        activeSessionMetaRef.current = {
          title: session.title,
          titleIsCustom: session.titleIsCustom,
          pinned: session.pinned,
          hasOmittedMedia: session.hasOmittedMedia,
          forkedFromSessionId: session.forkedFromSessionId,
          forkedFromScriptTitle: session.forkedFromScriptTitle,
        };
        setActiveSessionId(session.id);

        const c = session.continuity ?? {};
        needsRecapBridgeRef.current = !c.lastInteractionId && normalizedMessages.length > 0;
        crossScriptSourceRef.current = null;
        setCrossScriptSource(null);

        pendingQuestionRef.current = c.pendingQuestion ?? null;
        lastInteractionIdRef.current = c.lastInteractionId;
        lastInteractionKeyFingerprintRef.current = c.lastInteractionKeyFingerprint;
        setLastInteractionIdState(c.lastInteractionId);
        setLastInteractionKeyFingerprintState(c.lastInteractionKeyFingerprint);
        lastTurnSnapshotHashRef.current = c.lastTurnSnapshotHash;
        lastTurnRawTextRef.current = c.lastTurnRawText;
        lastTurnSceneTitleRef.current = c.lastTurnSceneTitle;
        lastTurnDiagnosticsFingerprintRef.current = c.lastTurnDiagnosticsFingerprint;
        lastTurnBriefContextRef.current = c.lastTurnBriefContext;
        lastAppliedAssistantRef.current = null;
        sentAttachmentFingerprintsRef.current = new Set(c.sentAttachmentFingerprints ?? []);

        onHasActiveInteractionChange(Boolean(c.lastInteractionId));
        onLastInteractionKeyFingerprintChange?.(c.lastInteractionKeyFingerprint);
        onLastTurnSnapshotHashChange(c.lastTurnSnapshotHash);
        onLastTurnRawTextChange(c.lastTurnRawText);
        onLastTurnSceneTitleChange(c.lastTurnSceneTitle);
        onLastTurnDiagnosticsFingerprintChange(c.lastTurnDiagnosticsFingerprint);
        onLastTurnBriefContextChange(c.lastTurnBriefContext);
      }

      onHydrateUiState?.({
        focus: normalizeAssistantFocus(session.focus),
        selectedTargetKey: session.selectedTargetKey || 'whole',
        brief: session.brief,
      });
    },
    [
      flushPersistIfNeeded,
      onHasActiveInteractionChange,
      onHydrateUiState,
      onLastInteractionKeyFingerprintChange,
      onLastTurnBriefContextChange,
      onLastTurnDiagnosticsFingerprintChange,
      onLastTurnRawTextChange,
      onLastTurnSceneTitleChange,
      onLastTurnSnapshotHashChange,
    ]
  );

  // Reset in-memory chat, interaction chain, and brief tray automatically when switching scripts
  useEffect(() => {
    if (lastSessionKeyRef.current !== scriptSessionKey) {
      lastSessionKeyRef.current = scriptSessionKey;
      handleResetChat();
      onScriptSwitchReset();
    }
  }, [scriptSessionKey, handleResetChat, onScriptSwitchReset]);

  // Abort any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  interface ExecuteAgentTurnParams {
    userMessage?: AiChatMessage;
    prompt: string;
    fallbackPromptOnExpired?: string;
    activeFocus: AssistantFocus;
    legacyMode: ReturnType<typeof focusToLegacyMode>;
    effectiveAskMode: AskQuestionMode;
    briefAttachments: readonly AgentMediaAttachment[];
    composerAttachments?: readonly AgentMediaAttachment[];
    onRestoreAttachmentsOnFailure?: () => void;
    onRestoreQuestionOnFailure?: () => void;
    priorMessagesOverride?: readonly AiChatMessage[];
    previousInteractionId?: string;
    resumeFunctionResults?: readonly PendingToolResultStep[];
  }

  const executeAgentTurn = useCallback(
    async ({
      userMessage,
      prompt,
      fallbackPromptOnExpired,
      activeFocus,
      legacyMode,
      effectiveAskMode,
      briefAttachments,
      composerAttachments = [],
      onRestoreAttachmentsOnFailure,
      onRestoreQuestionOnFailure,
      priorMessagesOverride,
      previousInteractionId,
      resumeFunctionResults,
    }: ExecuteAgentTurnParams) => {
      const assistantMessageId = `msg-a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const turnSnapshotHash = currentSnapshotHash;
      const turnRawText = rawText;
      const turnSceneTitle = sceneTitle;
      const turnDiagnosticsFingerprint = currentDiagnosticsFingerprint;
      const turnBriefContext = activeBriefContext ?? '';
      const priorMessagesForRecap = priorMessagesOverride ?? messagesRef.current;

      const initialAssistantMessage: AiChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        mode: legacyMode,
        focus: activeFocus,
        text: '',
        thoughtSummary: '',
        toolCalls: [],
        loadedSkills: [],
        suggestions: [],
        dismissedSuggestionIds: [],
        appliedSuggestionIds: [],
        isStreaming: true,
      };

      onStreamStart();
      setMessages((prev) =>
        userMessage ? [...prev, userMessage, initialAssistantMessage] : [...prev, initialAssistantMessage]
      );
      setIsStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const runId = ++activeRunIdRef.current;

      const runSingleAttempt = (
        attemptPrevId: string | undefined,
        attemptResumeResults: readonly PendingToolResultStep[] | undefined,
        attemptRecap: string | undefined,
        attemptPrompt: string,
        attemptAttachments: readonly AgentMediaAttachment[]
      ) => {
        const applied = attemptPrevId ? lastAppliedAssistantRef.current : null;
        const appliedMatchesLive = Boolean(applied && applied.hash === currentSnapshotHash);
        const effectivePrevHash = attemptPrevId
          ? applied && !appliedMatchesLive
            ? applied.hash
            : lastTurnSnapshotHashRef.current
          : undefined;
        const effectivePrevRawText = attemptPrevId
          ? applied && !appliedMatchesLive
            ? applied.rawText
            : lastTurnRawTextRef.current
          : undefined;

        return runGeminiAgentTurn({
          apiKey,
          model,
          reasoningLevel,
          mediaResolution,
          mode: legacyMode,
          focus: activeFocus,
          prompt: attemptPrompt,
          rawText,
          sceneTitle,
          ruleOverrides,
          previousInteractionId: attemptPrevId,
          previousSnapshotHash: effectivePrevHash,
          previousRawText: effectivePrevRawText,
          previousSceneTitle: attemptPrevId ? lastTurnSceneTitleRef.current : undefined,
          previousDiagnosticsFingerprint: attemptPrevId
            ? lastTurnDiagnosticsFingerprintRef.current
            : undefined,
          previousBriefContext: attemptPrevId ? lastTurnBriefContextRef.current : undefined,
          ...(appliedMatchesLive && applied ? {appliedAssistantHash: applied.hash} : {}),
          foundationalCraftOverride: skillsState.foundationalCraftOverride ?? undefined,
          skillOverrides: skillsState.skillOverrides,
          customSkills: skillsState.customSkills,
          toolProtocolOverride: skillsState.toolProtocolOverride ?? undefined,
          enforceToolLinterGate: skillsState.enforceToolLinterGate,
          toolOverrides: skillsState.toolOverrides,
          referenceHandles: activeReferenceHandles,
          briefContext: activeBriefContext,
          askQuestionMode: effectiveAskMode,
          attachments: attemptAttachments,
          ...(attemptResumeResults ? {resumeFunctionResults: attemptResumeResults} : {}),
          ...(attemptRecap ? {priorSessionRecap: attemptRecap} : {}),
          signal: controller.signal,
          callbacks: {
            onThoughtSummaryDelta: (delta) => {
              if (activeRunIdRef.current !== runId) return;
              setMessages((prev) =>
                appendThoughtSummaryDeltaInMessages(prev, assistantMessageId, delta)
              );
            },
            onTextDelta: (delta) => {
              if (activeRunIdRef.current !== runId) return;
              setMessages((prev) => appendTextDeltaInMessages(prev, assistantMessageId, delta));
            },
            onToolCallStart: (call) => {
              if (activeRunIdRef.current !== runId) return;
              setMessages((prev) => recordToolCallStartInMessages(prev, assistantMessageId, call));
            },
            onToolCallResult: (trace) => {
              if (activeRunIdRef.current !== runId) return;
              setMessages((prev) =>
                recordToolCallResultInMessages(prev, assistantMessageId, trace)
              );
            },
            onSkillLoaded: (skillEvent) => {
              if (activeRunIdRef.current !== runId) return;
              setMessages((prev) =>
                recordSkillLoadedInMessages(prev, assistantMessageId, skillEvent)
              );
            },
            onSuggestionStaged: (suggestion: StagedSuggestion) => {
              if (activeRunIdRef.current !== runId) return;
              setMessages((prev) =>
                stageSuggestionInMessages(prev, assistantMessageId, suggestion)
              );
            },
          },
        });
      };

      const activeChatKeyFingerprint = computeApiKeyFingerprint(apiKey);
      const initialRawAttachments: readonly AgentMediaAttachment[] = [
        ...briefAttachments,
        ...composerAttachments,
      ];
      let sentBriefAttachmentsForAttempt: readonly AgentMediaAttachment[] = briefAttachments;
      let skippedCloudFilesForTurn: SkippedCloudFileNotice[] = [];

      try {
        let bridgedKind: 'expired_chain' | 'cross_script' | 'key_switch' | undefined;
        let attemptPrevId = previousInteractionId;
        let attemptResumeResults = resumeFunctionResults;
        let attemptPrompt = prompt;
        let attemptRecap: string | undefined;

        const hasExpiredBriefFiles = latestContextRef.current.brief.references.some((ref) =>
          Boolean(ref.attachment && isReferenceAttachmentExpired(ref.attachment))
        );
        const hasExpiredOrOmittedMessageMedia =
          hasAnyOmittedOrExpiredMessageAttachments(priorMessagesForRecap);

        const isKeySwitchBridge = Boolean(
          attemptPrevId &&
            lastInteractionKeyFingerprintRef.current &&
            activeChatKeyFingerprint &&
            lastInteractionKeyFingerprintRef.current !== activeChatKeyFingerprint
        );

        let candidateAttachments: readonly AgentMediaAttachment[] = initialRawAttachments;

        if (needsRecapBridgeRef.current && priorMessagesForRecap.length > 0) {
          attemptPrevId = undefined;
          attemptResumeResults = undefined;
          if (!attemptPrompt.trim() && fallbackPromptOnExpired) {
            attemptPrompt = fallbackPromptOnExpired;
          }
          const isCrossScriptBridge = Boolean(crossScriptSourceRef.current);
          const partitioned = partitionAgentAttachmentsForKey(
            candidateAttachments,
            activeChatKeyFingerprint
          );
          candidateAttachments = partitioned.validAttachments;
          skippedCloudFilesForTurn = partitioned.skippedCloudFiles;
          const validFp = new Set(candidateAttachments.map((a) => a.fingerprint));
          sentBriefAttachmentsForAttempt = briefAttachments.filter((b) => validFp.has(b.fingerprint));

          attemptRecap = buildPriorSessionRecap(priorMessagesForRecap, {
            originalScriptTitle:
              crossScriptSourceRef.current?.originalScriptTitle ??
              activeSessionMetaRef.current?.forkedFromScriptTitle,
            currentScriptTitle: sceneTitle,
            isCrossScript: isCrossScriptBridge,
            bridgeReason: isCrossScriptBridge ? 'cross_script' : 'expired_chain',
            hasOmittedMedia:
              Boolean(activeSessionMetaRef.current?.hasOmittedMedia) ||
              hasExpiredBriefFiles ||
              hasExpiredOrOmittedMessageMedia ||
              skippedCloudFilesForTurn.length > 0,
          });
          bridgedKind = isCrossScriptBridge ? 'cross_script' : 'expired_chain';
        } else if (isKeySwitchBridge && priorMessagesForRecap.length > 0) {
          attemptPrevId = undefined;
          attemptResumeResults = undefined;
          if (!attemptPrompt.trim() && fallbackPromptOnExpired) {
            attemptPrompt = fallbackPromptOnExpired;
          }
          const fullBriefAttachments = collectPendingBriefAttachments(
            latestContextRef.current.brief,
            new Set(),
            false
          );
          const partitioned = partitionAgentAttachmentsForKey(
            [...fullBriefAttachments, ...composerAttachments],
            activeChatKeyFingerprint
          );
          candidateAttachments = partitioned.validAttachments;
          skippedCloudFilesForTurn = partitioned.skippedCloudFiles;
          const validFp = new Set(candidateAttachments.map((a) => a.fingerprint));
          sentBriefAttachmentsForAttempt = fullBriefAttachments.filter((b) =>
            validFp.has(b.fingerprint)
          );

          attemptRecap = buildPriorSessionRecap(priorMessagesForRecap, {
            originalScriptTitle: sceneTitle,
            currentScriptTitle: sceneTitle,
            isCrossScript: false,
            bridgeReason: 'key_switch',
            hasOmittedMedia:
              Boolean(activeSessionMetaRef.current?.hasOmittedMedia) ||
              hasExpiredBriefFiles ||
              hasExpiredOrOmittedMessageMedia ||
              skippedCloudFilesForTurn.length > 0,
          });
          bridgedKind = 'key_switch';
        } else {
          const partitioned = partitionAgentAttachmentsForKey(
            candidateAttachments,
            activeChatKeyFingerprint
          );
          candidateAttachments = partitioned.validAttachments;
          skippedCloudFilesForTurn = partitioned.skippedCloudFiles;
          const validFp = new Set(candidateAttachments.map((a) => a.fingerprint));
          sentBriefAttachmentsForAttempt = briefAttachments.filter((b) => validFp.has(b.fingerprint));
        }

        let result;
        try {
          result = await runSingleAttempt(
            attemptPrevId,
            attemptResumeResults,
            attemptRecap,
            attemptPrompt,
            candidateAttachments
          );
        } catch (firstErr) {
          const sentFilesApiThisAttempt = candidateAttachments.some(
            (att) => att.source === 'files_api'
          );
          const canRecoverViaRecap =
            firstErr instanceof GeminiServiceError &&
            Boolean(attemptPrevId) &&
            !controller.signal.aborted &&
            (firstErr.code === 'interaction_expired' ||
              (firstErr.code === 'file_unavailable' && !sentFilesApiThisAttempt));

          if (canRecoverViaRecap) {
            const retryBriefAttachments = collectPendingBriefAttachments(
              latestContextRef.current.brief,
              new Set(),
              false
            );
            const retryPartitioned = partitionAgentAttachmentsForKey(
              [...retryBriefAttachments, ...composerAttachments],
              activeChatKeyFingerprint
            );
            const retryAttachments = retryPartitioned.validAttachments;
            skippedCloudFilesForTurn = retryPartitioned.skippedCloudFiles;
            lastInteractionIdRef.current = undefined;
            lastInteractionKeyFingerprintRef.current = undefined;
            setLastInteractionIdState(undefined);
            setLastInteractionKeyFingerprintState(undefined);
            pendingQuestionRef.current = null;
            needsRecapBridgeRef.current = priorMessagesForRecap.length > 0;
            sentAttachmentFingerprintsRef.current.clear();
            onHasActiveInteractionChange(false);
            onLastInteractionKeyFingerprintChange?.(undefined);
            setMessages((prev) => resetAssistantTurnForRetryInMessages(prev, assistantMessageId));
            bridgedKind = 'expired_chain';

            const expiredRecap = buildPriorSessionRecap(priorMessagesForRecap, {
              originalScriptTitle: sceneTitle,
              currentScriptTitle: sceneTitle,
              isCrossScript: false,
              bridgeReason: 'expired_chain',
              hasOmittedMedia:
                Boolean(activeSessionMetaRef.current?.hasOmittedMedia) ||
                hasExpiredBriefFiles ||
                hasExpiredOrOmittedMessageMedia ||
                skippedCloudFilesForTurn.length > 0 ||
                firstErr.code === 'file_unavailable',
            });
            const retryPrompt = attemptPrompt.trim()
              ? attemptPrompt
              : (fallbackPromptOnExpired ?? 'Continue from our previous discussion.');
            const retryValidFp = new Set(retryAttachments.map((a) => a.fingerprint));
            sentBriefAttachmentsForAttempt = retryBriefAttachments.filter((b) =>
              retryValidFp.has(b.fingerprint)
            );
            result = await runSingleAttempt(
              undefined,
              undefined,
              expiredRecap,
              retryPrompt,
              retryAttachments
            );
          } else {
            throw firstErr;
          }
        }

        if (activeRunIdRef.current !== runId) return;

        needsRecapBridgeRef.current = false;

        if (result.interactionId) {
          if (bridgedKind) {
            sentAttachmentFingerprintsRef.current.clear();
          }
          lastInteractionIdRef.current = result.interactionId;
          lastInteractionKeyFingerprintRef.current = activeChatKeyFingerprint;
          setLastInteractionIdState(result.interactionId);
          setLastInteractionKeyFingerprintState(activeChatKeyFingerprint);
          onHasActiveInteractionChange(true);
          onLastInteractionKeyFingerprintChange?.(activeChatKeyFingerprint);
          for (const att of sentBriefAttachmentsForAttempt) {
            sentAttachmentFingerprintsRef.current.add(att.fingerprint);
          }
        }

        if (result.pendingQuestion) {
          const pausedSuggestion = result.stagedSuggestions.find(
            (s): s is QuestionSuggestion =>
              s.kind === 'question' && s.id === result.pendingQuestion!.suggestionId
          );
          if (pausedSuggestion) {
            pendingQuestionRef.current = {
              ...result.pendingQuestion,
              messageId: assistantMessageId,
              suggestion: pausedSuggestion,
            };
          }
        }

        lastTurnSnapshotHashRef.current = turnSnapshotHash;
        lastTurnRawTextRef.current = turnRawText;
        lastTurnSceneTitleRef.current = turnSceneTitle;
        lastTurnDiagnosticsFingerprintRef.current = turnDiagnosticsFingerprint;
        lastTurnBriefContextRef.current = turnBriefContext;
        lastAppliedAssistantRef.current = null;
        onLastTurnSnapshotHashChange(turnSnapshotHash);
        onLastTurnRawTextChange(turnRawText);
        onLastTurnSceneTitleChange(turnSceneTitle);
        onLastTurnDiagnosticsFingerprintChange(turnDiagnosticsFingerprint);
        onLastTurnBriefContextChange(turnBriefContext);

        setMessages((prev) =>
          completeAssistantTurnInMessages(prev, assistantMessageId, {
            text: result.text,
            thoughtSummary: result.thoughtSummary,
            hitToolRoundLimit: result.hitToolRoundLimit,
            trace: result.trace,
            bridgedFromHistory: bridgedKind,
            ...(skippedCloudFilesForTurn.length > 0
              ? {skippedCloudFiles: skippedCloudFilesForTurn}
              : {}),
          })
        );
        markDirtyForPersist();
      } catch (err) {
        if (activeRunIdRef.current !== runId) return;
        onRestoreAttachmentsOnFailure?.();
        onRestoreQuestionOnFailure?.();
        const serviceErr =
          err instanceof GeminiServiceError
            ? err
            : new GeminiServiceError(
                'api_error',
                err instanceof Error ? err.message : 'Unexpected Gemini error.'
              );

        setMessages((prev) =>
          failAssistantTurnInMessages(prev, assistantMessageId, {
            code: serviceErr.code,
            message: serviceErr.message,
            trace: serviceErr.trace,
          })
        );
        markDirtyForPersist();
      } finally {
        if (activeRunIdRef.current === runId) {
          abortControllerRef.current = null;
          setIsStreaming(false);
        }
      }
    },
    [
      activeBriefContext,
      activeReferenceHandles,
      apiKey,
      currentDiagnosticsFingerprint,
      currentSnapshotHash,
      markDirtyForPersist,
      mediaResolution,
      model,
      onHasActiveInteractionChange,
      onLastInteractionKeyFingerprintChange,
      onLastTurnBriefContextChange,
      onLastTurnDiagnosticsFingerprintChange,
      onLastTurnRawTextChange,
      onLastTurnSceneTitleChange,
      onLastTurnSnapshotHashChange,
      onStreamStart,
      rawText,
      reasoningLevel,
      ruleOverrides,
      sceneTitle,
      skillsState.customSkills,
      skillsState.enforceToolLinterGate,
      skillsState.foundationalCraftOverride,
      skillsState.skillOverrides,
      skillsState.toolOverrides,
      skillsState.toolProtocolOverride,
    ]
  );

  const submitPrompt = useCallback(
    async (rawUserPrompt: string, options?: SubmitPromptOptions) => {
      const activeFocus = options?.overrideFocus ?? focus;
      const legacyMode = focusToLegacyMode(activeFocus, isEmpty);
      const isAskQuestionDisabled =
        skillsState.toolOverrides?.ask_question?.activationMode === 'disabled';
      const effectiveAskMode: AskQuestionMode =
        activeFocus === 'audit' || isAskQuestionDisabled
          ? 'off'
          : (options?.askQuestionMode ?? 'auto');
      const trimmed = rawUserPrompt.trim();
      if (!trimmed || isStreaming) return;

      if (!hasApiKey) {
        onOpenSettings();
        return;
      }

      const useTargetScope =
        !options?.displayText &&
        !isEmpty &&
        activeFocus === 'write' &&
        activeTarget.kind !== 'whole';

      const effectivePrompt = useTargetScope
        ? buildScopedRefinePrompt(trimmed, activeTarget)
        : trimmed;

      const scopeLabel = options?.scopeLabel ?? (useTargetScope ? activeTarget.label : undefined);
      const briefSummary = briefIsActive ? briefSummaryLabel : undefined;
      const pendingBriefAttachments = collectPendingBriefAttachments(
        brief,
        sentAttachmentFingerprintsRef.current,
        Boolean(lastInteractionIdRef.current)
      );
      const composerMessageAttachments = options?.composerAttachments?.messageAttachments ?? [];
      const composerAgentAttachments = options?.composerAttachments?.agentAttachments ?? [];

      const userMessageId = `msg-u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const userMessage: AiChatMessage = {
        id: userMessageId,
        role: 'user',
        mode: legacyMode,
        focus: activeFocus,
        text: options?.displayText ?? trimmed,
        ...(scopeLabel ? {scopeLabel} : {}),
        ...(briefSummary ? {briefSummary} : {}),
        ...(composerMessageAttachments.length > 0
          ? {attachments: composerMessageAttachments}
          : {}),
      };

      // Safe composer escape hatch: resolve any paused/dismissed ask_question call_id cleanly
      let previousInteractionId = lastInteractionIdRef.current;
      let resumeFunctionResults: PendingToolResultStep[] | undefined;
      let priorMessagesOverride: AiChatMessage[] | undefined;
      let onRestoreQuestionOnFailure: (() => void) | undefined;
      const pending = pendingQuestionRef.current;
      if (pending) {
        pendingQuestionRef.current = null;
        const dismissedMessages = markQuestionAnsweredInMessages(
          messagesRef.current,
          pending.messageId,
          pending.suggestionId,
          {
            status: 'dismissed',
            answers: {},
          }
        );
        priorMessagesOverride = dismissedMessages;
        setMessages((prev) =>
          markQuestionAnsweredInMessages(prev, pending.messageId, pending.suggestionId, {
            status: 'dismissed',
            answers: {},
          })
        );
        if (
          pending.interactionId &&
          pending.interactionId === lastInteractionIdRef.current &&
          pendingBriefAttachments.length === 0 &&
          composerAgentAttachments.length === 0
        ) {
          const dismissPayload = {
            ...buildQuestionToolResultPayload(pending.suggestion, {}, 'dismissed'),
            userOverridePrompt: effectivePrompt,
          };
          resumeFunctionResults = [
            ...pending.siblingFunctionResults,
            {
              type: 'function_result',
              name: 'ask_question',
              call_id: pending.callId,
              result: dismissPayload,
            },
          ];
          onRestoreQuestionOnFailure = () => {
            if (lastInteractionIdRef.current === pending.interactionId) {
              pendingQuestionRef.current = pending;
            }
            setMessages((prev) =>
              revertQuestionResponseInMessages(prev, pending.messageId, pending.suggestionId)
            );
          };
        } else {
          previousInteractionId = undefined;
          if (dismissedMessages.length > 0) {
            needsRecapBridgeRef.current = true;
          }
        }
      }

      await executeAgentTurn({
        userMessage,
        prompt: effectivePrompt,
        activeFocus,
        legacyMode,
        effectiveAskMode,
        briefAttachments: pendingBriefAttachments,
        composerAttachments: composerAgentAttachments,
        onRestoreAttachmentsOnFailure: options?.composerAttachments?.onRestoreOnFailure,
        onRestoreQuestionOnFailure,
        priorMessagesOverride,
        previousInteractionId,
        resumeFunctionResults,
      });
    },
    [
      focus,
      isEmpty,
      brief,
      briefIsActive,
      briefSummaryLabel,
      isStreaming,
      hasApiKey,
      activeTarget,
      skillsState.toolOverrides,
      onOpenSettings,
      executeAgentTurn,
    ]
  );

  const handleQuickAudit = useCallback(
    (checkId: AuditQuickCheckId) => {
      const displayLabel =
        checkId === 'all'
          ? UI_LABELS.ai.auditQuickAll
          : UI_LABELS.ai.auditQuickLensShort[checkId];
      void submitPrompt(buildAuditQuickPrompt(checkId), {
        overrideFocus: 'audit',
        displayText: `Audit: ${displayLabel}`,
      });
    },
    [submitPrompt]
  );

  const handleQuickScan = useCallback(async () => {
    if (isStreaming || isEmpty) return;

    const resolvedQuickScanKey = (quickScanApiKey ?? apiKey).trim();
    const quickScanKeyReady = hasQuickScanApiKey ?? hasApiKey;
    if (!quickScanKeyReady || resolvedQuickScanKey.length === 0) {
      onOpenSettings();
      return;
    }

    const userMsgId = `msg-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const assistantMsgId = `msg-a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const runId = ++activeRunIdRef.current;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);
    onStreamStart();

    const briefForTurn = briefIsActive ? activeBriefContext : undefined;
    const allBriefAttachments = briefIsActive
      ? collectPendingBriefAttachments(brief, new Set(), false)
      : undefined;

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        mode: 'check',
        focus: 'audit',
        text: UI_LABELS.ai.quickScanButton,
        ...(briefIsActive && briefSummaryLabel ? {briefSummary: briefSummaryLabel} : {}),
      },
      {
        id: assistantMsgId,
        role: 'assistant',
        mode: 'check',
        focus: 'audit',
        text: '',
        isStreaming: true,
      },
    ]);

    try {
      const {result, trace} = await runQuickScan({
        apiKey: resolvedQuickScanKey,
        rawText,
        sensitivity: quickScanSensitivity,
        mediaResolution,
        targetKeyFingerprint: computeApiKeyFingerprint(resolvedQuickScanKey),
        lintRuleOverrides: ruleOverrides,
        ruleOverrides: quickScanRulesState.ruleOverrides,
        customRules: quickScanRulesState.customRules,
        briefContext: briefForTurn,
        attachments: allBriefAttachments,
        signal: controller.signal,
      });

      if (activeRunIdRef.current !== runId) return;

      setMessages((prev) => completeQuickScanInMessages(prev, assistantMsgId, result, trace));
      markDirtyForPersist();
    } catch (error) {
      if (activeRunIdRef.current !== runId) return;

      const normalized =
        error instanceof GeminiServiceError
          ? error
          : new GeminiServiceError(
              'api_error',
              error instanceof Error ? error.message : 'Quick Scan request failed.'
            );

      setMessages((prev) =>
        failQuickScanInMessages(prev, assistantMsgId, {
          code: normalized.code,
          message: normalized.message,
        })
      );
      markDirtyForPersist();
    } finally {
      if (activeRunIdRef.current === runId) {
        abortControllerRef.current = null;
        setIsStreaming(false);
      }
    }
  }, [
    isStreaming,
    isEmpty,
    hasApiKey,
    briefIsActive,
    activeBriefContext,
    brief,
    briefSummaryLabel,
    apiKey,
    hasQuickScanApiKey,
    quickScanApiKey,
    quickScanSensitivity,
    mediaResolution,
    rawText,
    ruleOverrides,
    quickScanRulesState.ruleOverrides,
    quickScanRulesState.customRules,
    onOpenSettings,
    onStreamStart,
    markDirtyForPersist,
  ]);

  const handleDismissQuickScan = useCallback((messageId: string) => {
    setMessages((prev) => dismissQuickScanInMessages(prev, messageId));
    markDirtyForPersist();
  }, [markDirtyForPersist]);

  const handleDeepAuditFromQuickScan = useCallback(
    (
      selectedLenses: AuteurLensPresetId[],
      result: QuickScanResult,
      targetBeatIndex?: number
    ) => {
      if (isStreaming) return;
      const {prompt, displayText} = buildQuickScanEscalationPrompt({
        result,
        selectedLenses,
        targetBeatIndex,
      });
      void submitPrompt(prompt, {
        overrideFocus: 'audit',
        displayText,
      });
    },
    [isStreaming, submitPrompt]
  );

  const markSuggestionApplied = useCallback((messageId: string, suggestionId: string) => {
    setMessages((prev) => markSuggestionAppliedInMessages(prev, messageId, suggestionId));
    markDirtyForPersist();
  }, [markDirtyForPersist]);

  const markSuggestionDismissed = useCallback((messageId: string, suggestionId: string) => {
    if (pendingQuestionRef.current?.suggestionId === suggestionId) {
      setMessages((prev) =>
        markQuestionAnsweredInMessages(prev, messageId, suggestionId, {
          status: 'dismissed',
          answers: {},
        })
      );
      markDirtyForPersist();
      return;
    }
    setMessages((prev) => markSuggestionDismissedInMessages(prev, messageId, suggestionId));
    markDirtyForPersist();
  }, [markDirtyForPersist]);

  const resumeQuestionResponse = useCallback(
    (
      messageId: string,
      suggestion: QuestionSuggestion,
      answers: Record<string, QuestionAnswerDraft>,
      status: 'answered' | 'skipped'
    ) => {
      if (isStreaming) return;
      const updatedMessagesForRecap = markQuestionAnsweredInMessages(
        messagesRef.current,
        messageId,
        suggestion.id,
        {
          status,
          answers,
        }
      );
      setMessages((prev) =>
        markQuestionAnsweredInMessages(prev, messageId, suggestion.id, {
          status,
          answers,
        })
      );

      const isAskQuestionDisabled =
        skillsState.toolOverrides?.ask_question?.activationMode === 'disabled';
      const followupAskMode: AskQuestionMode =
        focus === 'audit' || isAskQuestionDisabled ? 'off' : 'followup';

      const pending = pendingQuestionRef.current;
      if (pending && pending.suggestionId === suggestion.id && pending.interactionId) {
        pendingQuestionRef.current = null;
        const payload = buildQuestionToolResultPayload(suggestion, answers, status);
        const resumeFunctionResults: PendingToolResultStep[] = [
          ...pending.siblingFunctionResults,
          {
            type: 'function_result',
            name: 'ask_question',
            call_id: pending.callId,
            result: payload,
          },
        ];
        const fallbackPromptOnExpired =
          status === 'skipped'
            ? 'Skip & Proceed (Your call) — please proceed using strong Auteur craft defaults.'
            : formatQuestionAnswersPrompt(suggestion, answers).promptText;
        void executeAgentTurn({
          prompt: '',
          fallbackPromptOnExpired,
          activeFocus: focus,
          legacyMode: focusToLegacyMode(focus, isEmpty),
          effectiveAskMode: followupAskMode,
          briefAttachments: [],
          priorMessagesOverride: updatedMessagesForRecap,
          onRestoreQuestionOnFailure: () => {
            if (lastInteractionIdRef.current === pending.interactionId) {
              pendingQuestionRef.current = pending;
            }
            setMessages((prev) =>
              revertQuestionResponseInMessages(prev, messageId, suggestion.id)
            );
          },
          previousInteractionId: pending.interactionId,
          resumeFunctionResults,
        });
        return;
      }

      if (status === 'skipped') {
        void submitPrompt(
          'Skip & Proceed (Your call) — please proceed using strong Auteur craft defaults.',
          {askQuestionMode: followupAskMode}
        );
        return;
      }

      const formatted = formatQuestionAnswersPrompt(suggestion, answers);
      void submitPrompt(formatted.promptText, {
        displayText: formatted.displayText,
        askQuestionMode: followupAskMode,
      });
    },
    [
      executeAgentTurn,
      focus,
      isEmpty,
      isStreaming,
      skillsState.toolOverrides,
      submitPrompt,
    ]
  );

  const handleSubmitQuestionAnswers = useCallback(
    (
      messageId: string,
      suggestion: QuestionSuggestion,
      answers: Record<string, QuestionAnswerDraft>
    ) => {
      resumeQuestionResponse(messageId, suggestion, answers, 'answered');
    },
    [resumeQuestionResponse]
  );

  const handleSkipQuestion = useCallback(
    (messageId: string, suggestion: QuestionSuggestion) => {
      resumeQuestionResponse(messageId, suggestion, {}, 'skipped');
    },
    [resumeQuestionResponse]
  );

  const handleApplyPatch = useCallback(
    async (messageId: string, suggestion: PatchSuggestion, kind: 'patch' | 'fix') => {
      if (isSuggestionStale(suggestion.baseSnapshotHash, currentSnapshotHash)) {
        return;
      }
      const ok = await onApplyPatchSuggestion(suggestion, kind);
      if (!ok) return;

      lastAppliedAssistantRef.current = {
        hash: suggestion.nextSnapshotHash,
        rawText: suggestion.candidateRawText,
      };
      setMessages((prev) =>
        applyPatchReceiptToMessages(prev, messageId, suggestion, kind, ruleOverrides)
      );
      markDirtyForPersist();
    },
    [currentSnapshotHash, markDirtyForPersist, onApplyPatchSuggestion, ruleOverrides]
  );

  // Sync live-editor Apply / Dismiss popover actions directly into the sidebar state & Audit rebase flow
  useEffect(() => {
    if (!onRegisterLivePatchActions) return;
    if (!isOpen) {
      onRegisterLivePatchActions(null);
      return;
    }
    const handlers: AiLivePatchActionHandlers = {
      applyPatchById: (patchId: string) => {
        const target = activePatches.find((item) => item.id === patchId);
        if (!target || target.isStreaming) return;
        void handleApplyPatch(
          target.messageId,
          target.suggestion,
          target.sourceKind === 'audit_fix' ? 'fix' : 'patch'
        );
      },
      dismissPatchById: (patchId: string) => {
        const target = activePatches.find((item) => item.id === patchId);
        if (!target || target.sourceKind !== 'patch') return;
        markSuggestionDismissed(target.messageId, target.id);
      },
      auditQuickScanBeat: (beatIndex: number) => {
        if (!activeQuickScan) return;
        const beat = activeQuickScan.suspectBeats.find((b) => b.beatIndex === beatIndex);
        if (!beat) return;
        const lenses = Array.from(
          new Set(
            beat.items
              .map((item) => item.lens)
              .filter((lens): lens is AuteurLensPresetId => lens !== 'brief')
          )
        );
        handleDeepAuditFromQuickScan(
          lenses.length > 0 ? lenses : [...AUDIT_LENS_PRESET_IDS],
          activeQuickScan,
          beatIndex
        );
      },
    };
    onRegisterLivePatchActions(handlers);
    return () => {
      onRegisterLivePatchActions(null);
    };
  }, [
    isOpen,
    activePatches,
    activeQuickScan,
    handleApplyPatch,
    handleDeepAuditFromQuickScan,
    markSuggestionDismissed,
    onRegisterLivePatchActions,
  ]);

  const handleApplyAuditFixesBatch = useCallback(
    async (messageId: string, batchPatch: PatchSuggestion, includedFixIds: string[]) => {
      if (
        includedFixIds.length === 0 ||
        isSuggestionStale(batchPatch.baseSnapshotHash, currentSnapshotHash)
      ) {
        return;
      }
      const ok = await onApplyPatchSuggestion(batchPatch, 'fix', {
        batchCount: includedFixIds.length,
      });
      if (!ok) return;

      lastAppliedAssistantRef.current = {
        hash: batchPatch.nextSnapshotHash,
        rawText: batchPatch.candidateRawText,
      };
      setMessages((prev) => applyBatchFixesReceiptToMessages(prev, messageId, includedFixIds));
      markDirtyForPersist();
    },
    [currentSnapshotHash, markDirtyForPersist, onApplyPatchSuggestion]
  );

  const handleApplyDraft = useCallback(
    async (messageId: string, suggestion: DraftSuggestion) => {
      const ok = await onApplyDraftSuggestion(suggestion);
      if (ok) {
        lastAppliedAssistantRef.current = {
          hash: suggestion.nextSnapshotHash,
          rawText: suggestion.candidateRawText,
        };
        markSuggestionApplied(messageId, suggestion.id);
        onDraftApplied();
      }
    },
    [onApplyDraftSuggestion, markSuggestionApplied, onDraftApplied]
  );

  const handleApplyTitle = useCallback(
    async (messageId: string, suggestion: TitleSuggestion) => {
      const ok = await onApplyTitleSuggestion(suggestion);
      if (ok) {
        markSuggestionApplied(messageId, suggestion.id);
      }
    },
    [onApplyTitleSuggestion, markSuggestionApplied]
  );

  const activeChatKeyFingerprint = computeApiKeyFingerprint(apiKey);
  const isChatChainKeyMismatch = Boolean(
    lastInteractionIdState &&
      lastInteractionKeyFingerprintState &&
      activeChatKeyFingerprint &&
      lastInteractionKeyFingerprintState !== activeChatKeyFingerprint
  );

  return {
    messages,
    isStreaming,
    activeSessionId,
    crossScriptSource,
    isChatChainKeyMismatch,
    dismissCrossScriptSource,
    hydrateSession,
    submitPrompt,
    handleStopRun,
    handleResetChat,
    handleQuickAudit,
    handleQuickScan,
    handleDismissQuickScan,
    handleDeepAuditFromQuickScan,
    handleApplyPatch,
    handleApplyAuditFixesBatch,
    handleApplyDraft,
    handleApplyTitle,
    handleSubmitQuestionAnswers,
    handleSkipQuestion,
    markSuggestionApplied,
    markSuggestionDismissed,
  };
}
