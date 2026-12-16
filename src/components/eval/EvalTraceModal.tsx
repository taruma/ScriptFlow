import {useEffect, useState} from 'react';
import {Check, Copy, Download, X} from 'lucide-react';
import {wrapPlainEnglishSpecForEval, type CompiledCinemaEval} from '../../core/index.ts';
import type {EvalHistoryRecord} from '../../ui/evalHistory.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';

interface EvalTraceModalProps {
  isOpen: boolean;
  compiled: CompiledCinemaEval;
  activeRun: EvalHistoryRecord | null;
  liveBriefContext?: string;
  liveBriefMediaCount?: number;
  onExportRunJson: () => void;
  onToast: (message: string) => void;
  onClose: () => void;
}

type TraceTab = 'spec' | 'questions' | 'answers' | 'meta';

export function EvalTraceModal({
  isOpen,
  compiled,
  activeRun,
  liveBriefContext,
  liveBriefMediaCount = 0,
  onExportRunJson,
  onToast,
  onClose,
}: EvalTraceModalProps) {
  const labels = UI_LABELS.eval.traceModal;
  const [tab, setTab] = useState<TraceTab>('spec');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const specText =
    activeRun?.trace?.plainEnglishSpec ??
    wrapPlainEnglishSpecForEval(compiled.plainEnglishSpec, {
      ...(liveBriefContext?.trim() ? {briefContext: liveBriefContext.trim()} : {}),
      ...(liveBriefMediaCount > 0 ? {hasReferenceMedia: true} : {}),
    });
  const questionsText = JSON.stringify(
    activeRun?.trace?.questions ?? compiled.activeQuestions,
    null,
    2
  );
  const answersText = activeRun?.trace?.answers
    ? JSON.stringify(activeRun.trace.answers, null, 2)
    : labels.noAnswersYet;
  const metaText = activeRun
    ? JSON.stringify(
        {
          id: activeRun.id,
          createdAt: new Date(activeRun.createdAt).toISOString(),
          takeLabel: activeRun.takeLabel,
          presetId: activeRun.presetId,
          resolution: activeRun.resolution,
          muteAudio: activeRun.muteAudio,
          durationMs: activeRun.durationMs,
          costText: activeRun.costText,
          estimatedCostUsd: activeRun.estimatedCostUsd,
          usage: activeRun.usage ?? null,
          videoMeta: activeRun.videoMeta,
          usedCachedFileUri: activeRun.trace?.usedCachedFileUri ?? false,
          batchCount: activeRun.trace?.batchCount ?? null,
          totalQuestions: activeRun.trace?.totalQuestions ?? compiled.activeCount,
          hasBriefContext: activeRun.trace?.hasBriefContext ?? false,
          briefMediaCount: activeRun.trace?.briefMediaCount ?? 0,
          ...(activeRun.trace?.skippedBriefAttachments?.length
            ? {skippedBriefAttachments: activeRun.trace.skippedBriefAttachments}
            : {}),
        },
        null,
        2
      )
    : JSON.stringify(
        {
          presetId: compiled.presetId,
          eligibility: compiled.eligibility,
          totalCompiledCount: compiled.totalCompiledCount,
          activeCount: compiled.activeCount,
          mutedCount: compiled.mutedCount,
          hasBriefContext: Boolean(liveBriefContext?.trim()) || liveBriefMediaCount > 0,
          briefMediaCount: liveBriefMediaCount,
        },
        null,
        2
      );

  const currentContent =
    tab === 'spec'
      ? specText
      : tab === 'questions'
        ? questionsText
        : tab === 'answers'
          ? answersText
          : metaText;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentContent);
      setCopied(true);
      onToast(labels.copiedToast);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className={UI_TOKENS.modal.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={labels.title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-surface w-full max-w-4xl max-h-[88dvh] rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-border-subtle bg-surface-subtle shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-serif text-[15px] font-bold tracking-tight text-text-main">
              {labels.title}
            </h2>
            <div className={UI_TOKENS.button.segmentedGroup}>
              {(
                [
                  {id: 'spec', text: labels.tabSpec},
                  {id: 'questions', text: labels.tabQuestions},
                  {id: 'answers', text: labels.tabAnswers},
                  {id: 'meta', text: labels.tabMeta},
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={
                    tab === item.id
                      ? UI_TOKENS.button.segmentedItemActive
                      : UI_TOKENS.button.segmentedItem
                  }
                >
                  {item.text}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={labels.closeButton}
            className={UI_TOKENS.button.iconClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-4 bg-app">
          <pre className="whitespace-pre-wrap break-words rounded-xl border border-border-main bg-surface p-4 font-mono text-[11px] leading-relaxed text-text-body select-text">
            {currentContent}
          </pre>
        </div>

        <div className="px-5 py-3 border-t border-border-subtle bg-surface-subtle flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleCopy} className={UI_TOKENS.button.actionPill}>
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{labels.copyButton}</span>
            </button>
            {activeRun && (
              <button
                type="button"
                onClick={onExportRunJson}
                className={UI_TOKENS.button.actionPill}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{labels.downloadButton}</span>
              </button>
            )}
          </div>
          <button type="button" onClick={onClose} className={UI_TOKENS.button.secondary}>
            {labels.closeButton}
          </button>
        </div>
      </div>
    </div>
  );
}
