import {memo, useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  History,
  Loader2,
  Settings2,
  ShieldAlert,
  Square,
  Terminal,
} from 'lucide-react';
import {copyTextToClipboard} from '../../../ui/clipboard.ts';
import type {AuteurLensPresetId, LintRuleOverrides} from '../../../core/index.ts';
import type {QuickScanResult} from '../../../services/geminiDecisions.ts';
import type {
  DraftSuggestion,
  PatchSuggestion,
  QuestionSuggestion,
  TitleSuggestion,
} from '../../../services/scriptTools.ts';
import {
  shouldShowSettingsLinkForError,
  type AiChatMessage,
  type AiLoadedSkillItem,
  type AiToolCallItem,
  type AuditQuickCheckId,
  type ChatMessageAttachment,
  type QuestionAnswerDraft,
} from '../../../ui/aiAssistant.ts';
import {estimateTraceCost, formatEstimatedUsd} from '../../../ui/aiPricing.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import {
  AuditReviewSuggestionCard,
  DraftSuggestionCard,
  PatchSuggestionCard,
  QuestionSuggestionCard,
  TitleSuggestionCard,
} from '../../AiSuggestionCards.tsx';
import type {AiInspectableTrace} from '../../AiTraceModal.tsx';
import {MarkdownContent} from '../../MarkdownContent.tsx';
import {QuickScanCard} from '../../QuickScanCard.tsx';
import {ChatAttachmentChipList} from './ChatAttachmentChipList.tsx';
import {ReasoningAccordion} from './ReasoningAccordion.tsx';

const EMPTY_TOOL_CALLS: readonly AiToolCallItem[] = [];
const EMPTY_LOADED_SKILLS: readonly AiLoadedSkillItem[] = [];
const EMPTY_IDS: string[] = [];

export interface AiThreadMessageProps {
  msg: AiChatMessage;
  previousMessage?: AiChatMessage;
  rawText: string;
  ruleOverrides?: LintRuleOverrides;
  currentSnapshotHash: string;
  readOnly: boolean;
  isEmpty: boolean;
  isRunning: boolean;
  canProceedToWrite?: boolean;
  showThinkingSummary: boolean;
  showEstimatedCost: boolean;
  showDebugTrace: boolean;
  onInspectTrace: (trace: AiInspectableTrace) => void;
  onJumpToTarget: (targetId: string) => void;
  onDeepAuditFromQuickScan: (
    selectedLenses: AuteurLensPresetId[],
    result: QuickScanResult,
    targetBeatIndex?: number
  ) => void;
  onQuickScan: () => void | Promise<void>;
  onDismissQuickScan: (messageId: string) => void;
  onApplyPatch: (
    messageId: string,
    suggestion: PatchSuggestion,
    kind: 'patch' | 'fix'
  ) => void | Promise<void>;
  onApplyAuditFixesBatch: (
    messageId: string,
    batchPatch: PatchSuggestion,
    includedFixIds: string[]
  ) => void | Promise<void>;
  onApplyDraft: (messageId: string, suggestion: DraftSuggestion) => void | Promise<void>;
  onApplyTitle: (messageId: string, suggestion: TitleSuggestion) => void | Promise<void>;
  onSubmitQuestionAnswers: (
    messageId: string,
    suggestion: QuestionSuggestion,
    answers: Record<string, QuestionAnswerDraft>
  ) => void;
  onSkipQuestion: (messageId: string, suggestion: QuestionSuggestion) => void;
  onDismissSuggestion: (messageId: string, suggestionId: string) => void;
  onQuickAudit: (checkId: AuditQuickCheckId) => void;
  onProceedToWrite?: () => void;
  onOpenSettings: () => void;
  onInspectAttachment?: (item: ChatMessageAttachment) => void;
}

export const AiThreadMessage = memo(function AiThreadMessage({
  msg,
  previousMessage,
  rawText,
  ruleOverrides,
  currentSnapshotHash,
  readOnly,
  isEmpty,
  isRunning,
  canProceedToWrite = false,
  showThinkingSummary,
  showEstimatedCost,
  showDebugTrace,
  onInspectTrace,
  onJumpToTarget,
  onDeepAuditFromQuickScan,
  onQuickScan,
  onDismissQuickScan,
  onApplyPatch,
  onApplyAuditFixesBatch,
  onApplyDraft,
  onApplyTitle,
  onSubmitQuestionAnswers,
  onSkipQuestion,
  onDismissSuggestion,
  onQuickAudit,
  onProceedToWrite,
  onOpenSettings,
  onInspectAttachment,
}: AiThreadMessageProps) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedReply, setCopiedReply] = useState(false);

  useEffect(() => {
    if (!copiedPrompt) return;
    const timer = window.setTimeout(() => setCopiedPrompt(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedPrompt]);

  useEffect(() => {
    if (!copiedReply) return;
    const timer = window.setTimeout(() => setCopiedReply(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedReply]);

  if (msg.role === 'user') {
    const handleCopyPrompt = async () => {
      const ok = await copyTextToClipboard(msg.text);
      if (ok) {
        setCopiedPrompt(true);
      }
    };

    const hasBadges = Boolean(msg.scopeLabel || msg.briefSummary);

    return (
      <div className="flex justify-end items-end gap-1 group/usermsg">
        {msg.text.trim().length > 0 && (
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            title={UI_LABELS.ai.history.copyUserPromptTitle}
            aria-label={
              copiedPrompt
                ? UI_LABELS.ai.history.copiedUserPromptAria
                : UI_LABELS.ai.history.copyUserPromptAria
            }
            className="opacity-0 group-hover/usermsg:opacity-100 focus-visible:opacity-100 inline-flex items-center justify-center rounded-md p-1 text-text-faint hover:text-text-main hover:bg-surface-subtle transition-all cursor-pointer shrink-0"
          >
            {copiedPrompt ? (
              <Check className="h-3 w-3 text-[var(--phase-aesthetic-text)]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
        )}
        <div className="max-w-[88%] rounded-2xl rounded-br-sm border border-border-main bg-surface px-3 py-2 text-xs text-text-main shadow-2xs space-y-1">
          {hasBadges && (
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {msg.scopeLabel && (
                <span className="font-mono text-[10px] text-text-faint truncate">
                  {msg.scopeLabel}
                </span>
              )}
              {msg.briefSummary && (
                <span className="rounded border px-1.5 py-0.5 font-mono text-[10px] auteur-phase-aesthetic">
                  {msg.briefSummary}
                </span>
              )}
            </div>
          )}
          {msg.attachments && msg.attachments.length > 0 && (
            <ChatAttachmentChipList
              attachments={msg.attachments}
              onInspectAttachment={onInspectAttachment}
            />
          )}
          <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.text}</p>
        </div>
      </div>
    );
  }

  const dismissed = msg.dismissedSuggestionIds ?? EMPTY_IDS;
  const applied = msg.appliedSuggestionIds ?? EMPTY_IDS;
  const isQuickScanMsg =
    Boolean(msg.quickScan) ||
    Boolean(msg.quickScanTrace) ||
    Boolean(msg.quickScanErrorFallback) ||
    (Boolean(msg.isStreaming) &&
      msg.mode === 'check' &&
      !msg.thoughtSummary &&
      (!msg.toolCalls || msg.toolCalls.length === 0) &&
      !msg.text &&
      previousMessage?.role === 'user' &&
      previousMessage.text === UI_LABELS.ai.quickScanButton);
  const quickScanCost =
    msg.quickScanTrace && !msg.isStreaming ? estimateTraceCost(msg.quickScanTrace) : null;

  return (
    <div className="space-y-2">
      {msg.bridgedFromHistory && (
        <div className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[10px] text-text-muted">
          <History className="h-2.5 w-2.5 text-text-faint shrink-0" />
          <span>
            {msg.bridgedFromHistory === 'cross_script'
              ? UI_LABELS.ai.history.bridgedCrossScriptBadge
              : msg.bridgedFromHistory === 'key_switch'
                ? UI_LABELS.ai.history.bridgedKeySwitchBadge
                : UI_LABELS.ai.history.bridgedExpiredBadge}
          </span>
        </div>
      )}

      {msg.skippedCloudFiles && msg.skippedCloudFiles.length > 0 && (
        <div className="inline-flex items-start gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/5 px-2 py-1 text-[10px] text-amber-700 dark:text-amber-300">
          <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
          <span>{UI_LABELS.ai.history.skippedCloudTurnNotice(msg.skippedCloudFiles)}</span>
        </div>
      )}

      {!isQuickScanMsg && (
        <ReasoningAccordion
          isStreaming={Boolean(msg.isStreaming)}
          showThinkingSummary={showThinkingSummary}
          showEstimatedCost={showEstimatedCost}
          showDebugTrace={showDebugTrace}
          hasError={Boolean(msg.error)}
          thoughtSummary={msg.thoughtSummary ?? ''}
          toolCalls={msg.toolCalls ?? EMPTY_TOOL_CALLS}
          loadedSkills={msg.loadedSkills ?? EMPTY_LOADED_SKILLS}
          trace={msg.trace}
          onInspectTrace={onInspectTrace}
        />
      )}

      {isQuickScanMsg && msg.isStreaming && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-border-main bg-surface-subtle px-3 py-2 text-[11px] text-text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--phase-continuity-text)]" />
          <span>{UI_LABELS.ai.quickScan.runningLabel}</span>
        </div>
      )}

      {msg.quickScan && (
        <div className="space-y-1.5">
          <QuickScanCard
            result={msg.quickScan}
            currentSnapshotHash={currentSnapshotHash}
            dismissed={Boolean(msg.quickScanDismissed)}
            disabled={isRunning}
            onJumpToTarget={onJumpToTarget}
            onDeepAuditSelected={(lenses, res) => onDeepAuditFromQuickScan(lenses, res)}
            onRescan={onQuickScan}
            onDismiss={() => onDismissQuickScan(msg.id)}
          />
          {((showEstimatedCost && quickScanCost) || (showDebugTrace && msg.quickScanTrace)) && (
            <div className="flex items-center justify-end gap-1.5">
              {showEstimatedCost && quickScanCost && (
                <span
                  title={`${quickScanCost.model} · ${quickScanCost.usage.inputTokens.toLocaleString()} input tok · 0 output tok`}
                  className="inline-flex items-center rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-text-muted tabular-nums"
                >
                  {formatEstimatedUsd(quickScanCost.totalCostUsd)}
                </span>
              )}
              {showDebugTrace && msg.quickScanTrace && (
                <button
                  type="button"
                  onClick={() => onInspectTrace(msg.quickScanTrace!)}
                  title={UI_LABELS.ai.inspectTraceTitle}
                  aria-label={UI_LABELS.ai.inspectTraceAria}
                  className="inline-flex items-center gap-1 rounded-md border border-border-main bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-muted hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer"
                >
                  <Terminal className="h-2.5 w-2.5 text-text-faint" />
                  <span>{UI_LABELS.ai.inspectTraceButton}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {msg.text.trim().length > 0 && (
        <div className="relative group/assistantreply rounded-xl border border-border-subtle bg-surface px-3 py-2.5 shadow-2xs">
          {!msg.isStreaming && (
            <button
              type="button"
              onClick={async () => {
                const ok = await copyTextToClipboard(msg.text);
                if (ok) {
                  setCopiedReply(true);
                }
              }}
              title={UI_LABELS.ai.history.copyAssistantReplyTitle}
              aria-label={
                copiedReply
                  ? UI_LABELS.ai.history.copiedAssistantReplyAria
                  : UI_LABELS.ai.history.copyAssistantReplyAria
              }
              className={`absolute top-1.5 right-1.5 inline-flex items-center justify-center rounded-md border border-border-subtle bg-surface/90 backdrop-blur-xs p-1 text-text-faint hover:text-text-main hover:bg-surface-hover shadow-2xs transition-all cursor-pointer ${
                copiedReply
                  ? 'opacity-100'
                  : 'opacity-0 group-hover/assistantreply:opacity-100 focus-visible:opacity-100'
              }`}
            >
              {copiedReply ? (
                <Check className="h-3 w-3 text-[var(--phase-aesthetic-text)]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          )}
          <MarkdownContent content={msg.text} />
        </div>
      )}

      {msg.hitToolRoundLimit && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
          {UI_LABELS.ai.hitToolLimitNote}
        </div>
      )}

      {msg.suggestions && msg.suggestions.length > 0 && (
        <div className="space-y-2">
          {msg.suggestions.map((suggestion) => {
            const msgStreaming = Boolean(msg.isStreaming);
            if (suggestion.kind === 'patch') {
              return (
                <PatchSuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  currentSnapshotHash={currentSnapshotHash}
                  readOnly={readOnly}
                  isStreaming={msgStreaming}
                  isApplied={applied.includes(suggestion.id)}
                  isDismissed={dismissed.includes(suggestion.id)}
                  onApply={(s) => onApplyPatch(msg.id, s, 'patch')}
                  onDismiss={(id) => onDismissSuggestion(msg.id, id)}
                />
              );
            }
            if (suggestion.kind === 'draft') {
              return (
                <DraftSuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  readOnly={readOnly}
                  isStreaming={msgStreaming}
                  isApplied={applied.includes(suggestion.id)}
                  isDismissed={dismissed.includes(suggestion.id)}
                  onApply={(s) => onApplyDraft(msg.id, s)}
                  onDismiss={(id) => onDismissSuggestion(msg.id, id)}
                />
              );
            }
            if (suggestion.kind === 'title') {
              return (
                <TitleSuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  readOnly={readOnly}
                  isStreaming={msgStreaming}
                  isApplied={applied.includes(suggestion.id)}
                  isDismissed={dismissed.includes(suggestion.id)}
                  onApply={(s) => onApplyTitle(msg.id, s)}
                  onDismiss={(id) => onDismissSuggestion(msg.id, id)}
                />
              );
            }
            if (suggestion.kind === 'question') {
              const submittedResponse = msg.questionResponses?.[suggestion.id];
              return (
                <QuestionSuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  submittedResponse={submittedResponse}
                  isStreaming={msgStreaming}
                  isRunning={isRunning}
                  isAnswered={applied.includes(suggestion.id)}
                  isDismissed={dismissed.includes(suggestion.id)}
                  onSubmit={(s, answers) => onSubmitQuestionAnswers(msg.id, s, answers)}
                  onSkip={(s) => onSkipQuestion(msg.id, s)}
                  onDismiss={(id) => onDismissSuggestion(msg.id, id)}
                />
              );
            }
            return (
              <AuditReviewSuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                rawText={rawText}
                ruleOverrides={ruleOverrides}
                currentSnapshotHash={currentSnapshotHash}
                readOnly={readOnly}
                isStreaming={msgStreaming}
                appliedIds={applied}
                onJumpToTarget={onJumpToTarget}
                onApplyIssueFix={(patch) => onApplyPatch(msg.id, patch, 'fix')}
                onApplyAllFixes={(batchPatch, includedFixIds) =>
                  onApplyAuditFixesBatch(msg.id, batchPatch, includedFixIds)
                }
              />
            );
          })}
        </div>
      )}

      {canProceedToWrite && onProceedToWrite && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={isRunning}
            onClick={onProceedToWrite}
            title={UI_LABELS.ai.proceedToWriteTitle}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--phase-aesthetic-border)] bg-[var(--phase-aesthetic-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--phase-aesthetic-text)] hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span>{UI_LABELS.ai.proceedToWriteButton}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {msg.error &&
        (msg.error.code === 'aborted' ? (
          <div
            role="status"
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-1.5 text-[11px] text-text-muted"
          >
            <span className="inline-flex items-center gap-1.5">
              <Square className="h-2.5 w-2.5 fill-current text-text-faint" />
              <span>{UI_LABELS.ai.stoppedNote}</span>
            </span>
            {showDebugTrace && msg.trace && (
              <button
                type="button"
                onClick={() => onInspectTrace(msg.trace!)}
                title={UI_LABELS.ai.inspectTraceTitle}
                aria-label={UI_LABELS.ai.inspectTraceAria}
                className="inline-flex items-center gap-1 rounded-md border border-border-main bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-muted hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer"
              >
                <Terminal className="h-2.5 w-2.5 text-text-faint" />
                <span>{UI_LABELS.ai.inspectTraceButton}</span>
              </button>
            )}
          </div>
        ) : (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300 space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-medium leading-snug">{msg.error.message}</p>
                <p className="text-[11px] opacity-85">{UI_LABELS.ai.retryHint}</p>
              </div>
            </div>
            {(shouldShowSettingsLinkForError(msg.error.code) ||
              Boolean(msg.quickScanErrorFallback) ||
              (showDebugTrace && Boolean(msg.trace ?? msg.quickScanTrace))) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {msg.quickScanErrorFallback && !isEmpty && (
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => onQuickAudit('all')}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-text-main hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <ShieldAlert className="h-3 w-3" />
                    <span>{UI_LABELS.ai.quickScanFallbackButton}</span>
                  </button>
                )}
                {shouldShowSettingsLinkForError(msg.error.code) && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-text-main hover:bg-surface-subtle transition-colors cursor-pointer"
                  >
                    <Settings2 className="h-3 w-3" />
                    <span>{UI_LABELS.ai.openSettingsAction}</span>
                  </button>
                )}
                {showDebugTrace && (msg.trace ?? msg.quickScanTrace) && (
                  <button
                    type="button"
                    onClick={() => onInspectTrace((msg.trace ?? msg.quickScanTrace)!)}
                    title={UI_LABELS.ai.inspectTraceTitle}
                    aria-label={UI_LABELS.ai.inspectTraceAria}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-surface px-2 py-1 font-mono text-[10px] font-medium text-text-main hover:bg-surface-subtle transition-colors cursor-pointer"
                  >
                    <Terminal className="h-3 w-3 text-text-muted" />
                    <span>{UI_LABELS.ai.inspectTraceButton}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
    </div>
  );
});
