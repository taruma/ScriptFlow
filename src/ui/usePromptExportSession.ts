import {useCallback, useEffect, useRef, useState} from 'react';
import {
  runGeminiPromptExportRewrite,
  type AiExportSourceMode,
  type AiExportStylePresetId,
} from '../services/geminiPromptExport.ts';
import {estimateTurnCost, formatEstimatedUsd} from './aiPricing.ts';
import type {GeminiModelId, ReasoningLevel} from './aiSettings.ts';
import {
  MAX_AUTO_PROMPT_EXPORT_HISTORY,
  createPromptExportHistoryId,
  toPromptExportHistoryUsage,
} from './promptExportHistory.ts';
import type {AiRewriteConfig} from './promptExportPrefs.ts';
import {scriptLibraryDb} from './scriptLibraryDb.ts';

export interface AiRewriteRunMeta {
  model: GeminiModelId;
  reasoningLevel: ReasoningLevel;
  durationMs: number;
  costText: string | null;
}

export interface StartAiRewriteParams {
  apiKey: string;
  model: GeminiModelId;
  reasoningLevel: ReasoningLevel;
  sourceText: string;
  sceneTitle: string;
  sourceMode: AiExportSourceMode;
  presetId: AiExportStylePresetId;
  systemContext: string;
  rewriteInstructions: string;
  snapshotPresetId?: string;
  snapshotPresetName?: string;
  snapshotPresetModified: boolean;
  snapshotConfig: AiRewriteConfig;
  snapshotInputText: string;
}

export interface UsePromptExportSessionOptions {
  rawText: string;
  scriptSessionKey: string;
}

export interface PromptExportSessionState {
  manualDeterministicOverride: string | null;
  setManualDeterministicOverride: (next: string | null) => void;
  aiOutputText: string;
  setAiOutputText: (next: string) => void;
  aiThoughtSummary: string;
  aiElapsedMs: number;
  isStreamingAi: boolean;
  aiError: string | null;
  aiLastRunMeta: AiRewriteRunMeta | null;
  historyCount: number;
  setHistoryCount: (count: number) => void;
  historyRefreshNonce: number;
  bumpHistoryRefresh: () => void;
  refreshHistoryCount: () => Promise<void>;
  runAiRewrite: (params: StartAiRewriteParams) => Promise<void>;
  stopAiRewrite: () => void;
}

/**
 * Holds per-script in-memory Export View state (manual Rule-Based overrides,
 * active AI rewrite output/reasoning/telemetry, and background streaming controller)
 * so switching Live <-> Source <-> Export preserves work on the same script
 * and resets cleanly whenever `rawText` or `scriptSessionKey` changes.
 */
export function usePromptExportSession({
  rawText,
  scriptSessionKey,
}: UsePromptExportSessionOptions): PromptExportSessionState {
  const [manualDeterministicOverride, setManualDeterministicOverride] = useState<string | null>(
    null
  );
  const [aiOutputText, setAiOutputText] = useState('');
  const [aiThoughtSummary, setAiThoughtSummary] = useState('');
  const [aiElapsedMs, setAiElapsedMs] = useState(0);
  const [isStreamingAi, setIsStreamingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLastRunMeta, setAiLastRunMeta] = useState<AiRewriteRunMeta | null>(null);
  const [historyCount, setHistoryCount] = useState(0);
  const [historyRefreshNonce, setHistoryRefreshNonce] = useState(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const aiStreamStartRef = useRef<number>(0);
  const signatureRef = useRef<string>(`${scriptSessionKey}\0${rawText}`);

  useEffect(() => {
    const nextSignature = `${scriptSessionKey}\0${rawText}`;
    if (signatureRef.current === nextSignature) return;
    signatureRef.current = nextSignature;

    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreamingAi(false);
    setManualDeterministicOverride(null);
    setAiOutputText('');
    setAiThoughtSummary('');
    setAiElapsedMs(0);
    setAiError(null);
    setAiLastRunMeta(null);
  }, [scriptSessionKey, rawText]);

  useEffect(() => {
    if (!isStreamingAi) return;
    const interval = window.setInterval(() => {
      setAiElapsedMs(Math.max(0, Date.now() - aiStreamStartRef.current));
    }, 100);
    return () => window.clearInterval(interval);
  }, [isStreamingAi]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const refreshHistoryCount = useCallback(async () => {
    try {
      const runs = await scriptLibraryDb.listPromptExportHistory();
      setHistoryCount(runs.length);
    } catch {
      // Ignore storage read failures
    }
  }, []);

  const bumpHistoryRefresh = useCallback(() => {
    setHistoryRefreshNonce((n) => n + 1);
  }, []);

  const stopAiRewrite = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreamingAi(false);
  }, []);

  const runAiRewrite = useCallback(
    async (params: StartAiRewriteParams) => {
      if (params.sourceText.trim().length === 0 || isStreamingAi) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const runSignature = signatureRef.current;
      const snapshotTitle = params.sceneTitle.trim() || 'Untitled Scene';
      const snapshotKey = scriptSessionKey.trim() || 'standalone';

      setAiError(null);
      setAiLastRunMeta(null);
      setAiOutputText('');
      setAiThoughtSummary('');
      aiStreamStartRef.current = Date.now();
      setAiElapsedMs(0);
      setIsStreamingAi(true);

      try {
        const result = await runGeminiPromptExportRewrite({
          apiKey: params.apiKey,
          model: params.model,
          reasoningLevel: params.reasoningLevel,
          sourceText: params.sourceText,
          sceneTitle: params.sceneTitle,
          sourceMode: params.sourceMode,
          presetId: params.presetId,
          systemContext: params.systemContext,
          rewriteInstructions: params.rewriteInstructions,
          signal: controller.signal,
          onThoughtSummaryDelta: (delta) => {
            if (controller.signal.aborted || signatureRef.current !== runSignature) return;
            setAiThoughtSummary((prev) => prev + delta);
          },
          onTextDelta: (delta) => {
            if (controller.signal.aborted || signatureRef.current !== runSignature) return;
            setAiOutputText((prev) => prev + delta);
          },
        });

        if (controller.signal.aborted || signatureRef.current !== runSignature) return;

        setAiOutputText(result.text);
        if (result.thoughtSummary.length > 0) {
          setAiThoughtSummary(result.thoughtSummary);
        }

        const costEstimate = result.usage ? estimateTurnCost(result.model, result.usage) : null;
        const costText =
          costEstimate && costEstimate.usage.totalTokens > 0
            ? formatEstimatedUsd(costEstimate.totalCostUsd)
            : null;

        setAiLastRunMeta({
          model: result.model,
          reasoningLevel: params.reasoningLevel,
          durationMs: result.durationMs,
          costText,
        });

        if (result.text.trim().length > 0) {
          try {
            await scriptLibraryDb.savePromptExportHistoryRun(
              {
                id: createPromptExportHistoryId(),
                schemaVersion: 1,
                createdAt: Date.now(),
                scriptSessionKey: snapshotKey,
                scriptTitleSnapshot: snapshotTitle,
                ...(params.snapshotPresetId ? {presetId: params.snapshotPresetId} : {}),
                ...(params.snapshotPresetName ? {presetName: params.snapshotPresetName} : {}),
                ...(params.snapshotPresetModified ? {presetWasModified: true} : {}),
                model: params.model,
                reasoningLevel: params.reasoningLevel,
                config: params.snapshotConfig,
                inputText: params.snapshotInputText,
                outputText: result.text,
                thoughtSummary: result.thoughtSummary,
                durationMs: result.durationMs,
                ...(costText ? {costText} : {}),
                ...(costEstimate && costEstimate.usage.totalTokens > 0
                  ? {
                      estimatedCostUsd: costEstimate.totalCostUsd,
                      usage: toPromptExportHistoryUsage(costEstimate.usage),
                    }
                  : {}),
              },
              {maxAuto: MAX_AUTO_PROMPT_EXPORT_HISTORY}
            );
            const updatedList = await scriptLibraryDb.listPromptExportHistory();
            setHistoryCount(updatedList.length);
            setHistoryRefreshNonce((n) => n + 1);
          } catch (persistError) {
            if (typeof console !== 'undefined' && typeof console.warn === 'function') {
              console.warn('[PromptExportHistory] Failed to save rewrite run.', persistError);
            }
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to rewrite prompt.';
        if (!controller.signal.aborted && signatureRef.current === runSignature) {
          setAiError(message);
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (signatureRef.current === runSignature) {
          setIsStreamingAi(false);
        }
      }
    },
    [isStreamingAi, scriptSessionKey]
  );

  return {
    manualDeterministicOverride,
    setManualDeterministicOverride,
    aiOutputText,
    setAiOutputText,
    aiThoughtSummary,
    aiElapsedMs,
    isStreamingAi,
    aiError,
    aiLastRunMeta,
    historyCount,
    setHistoryCount,
    historyRefreshNonce,
    bumpHistoryRefresh,
    refreshHistoryCount,
    runAiRewrite,
    stopAiRewrite,
  };
}
