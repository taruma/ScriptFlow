import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  compileEvalForPreset,
  computeEvalBaselineDelta,
  resolveEvalItemTrack,
  type AuteurDocument,
  type CompiledCinemaEval,
  type EvalCategory,
  type EvalCustomQuestion,
  type EvalDeltaSummary,
  type ExtractedMetadata,
} from '../core/index.ts';
import {
  runCinemaEval,
  type EvalResolution,
  type EvalRunStage,
  type EvalVideoCacheInfo,
} from '../services/geminiEval.ts';
import {
  EMPTY_DRAFT_BRIEF,
  collectPendingBriefAttachments,
  formatSceneBriefContext,
  getNextReferenceHandle,
  hasDraftBriefContent,
  isDraftBriefActive,
  type DraftBriefState,
  type ReferenceAttachment,
  type ReferenceEntry,
  type ReferenceKind,
} from './aiAssistant.ts';
import type {MediaResolutionSetting} from './aiSettings.ts';
import {
  findDuplicateBriefEntryByHash,
  rehydrateBriefReferencesFromAssetLibrary,
} from './assetLibrary.ts';
import {
  buildEvalHistoryBackupExport,
  buildEvalRunJsonExport,
  computeSimpleScriptHash,
  createEvalHistoryId,
  MAX_AUTO_EVAL_HISTORY,
  parseEvalHistoryImport,
  sortEvalHistory,
  type EvalHistoryRecord,
} from './evalHistory.ts';
import {
  loadScriptEvalPrefs,
  saveScriptEvalPrefs,
  type ScriptEvalPrefs,
} from './evalPrefs.ts';
import {triggerTextFileDownload} from './scriptFileIO.ts';
import {scriptLibraryDb} from './scriptLibraryDb.ts';
import {
  resolveMacroStateIntervals,
  type ResolvedTimelineIntervals,
} from './timeline/index.ts';

export type EvalRunStatus = 'idle' | 'uploading' | 'evaluating' | 'error';
export type EvalRightTab = 'checklist' | 'results';

export type EvalBriefReferencePatch = Partial<
  Pick<ReferenceEntry, 'handle' | 'label' | 'note' | 'assetId' | 'contentHash' | 'attachment'>
>;

export interface EvalBriefNewReferenceDraft {
  kind: ReferenceKind;
  label: string;
  note?: string;
  assetId?: string;
  contentHash?: string;
  attachment?: ReferenceAttachment;
}

function revokeBriefLocalMediaUrls(targetBrief: DraftBriefState): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  for (const entry of targetBrief.references) {
    if (entry.attachment?.localMediaUrl) {
      URL.revokeObjectURL(entry.attachment.localMediaUrl);
    }
  }
}

function countNonEmptyBriefReferences(brief: DraftBriefState): number {
  let count = 0;
  for (const entry of brief.references) {
    if (
      entry.handle.trim().length > 0 ||
      entry.label.trim().length > 0 ||
      (entry.note?.trim().length ?? 0) > 0 ||
      Boolean(entry.attachment) ||
      Boolean(entry.omittedAttachmentTag?.trim())
    ) {
      count += 1;
    }
  }
  return count;
}

export interface UseEvalSessionOptions {
  doc: AuteurDocument;
  metadata: ExtractedMetadata;
  rawText: string;
  sceneTitle: string;
  scriptSessionKey: string;
}

export interface UseEvalSessionResult {
  compiled: CompiledCinemaEval;
  currentScriptHash: string;
  timelineIntervals: ResolvedTimelineIntervals;
  beatStartSecByMoment: Map<number, number>;
  prefs: ScriptEvalPrefs;
  brief: DraftBriefState;
  briefHasContent: boolean;
  briefIsActive: boolean;
  briefRefCount: number;
  activeBriefContext: string;
  activeBriefMediaCount: number;
  setBriefEnabled: (enabled: boolean) => void;
  addBriefReference: () => void;
  addBriefReferenceEntry: (draft: EvalBriefNewReferenceDraft) => void;
  updateBriefReference: (refId: string, patch: EvalBriefReferencePatch) => void;
  removeBriefReference: (refId: string) => void;
  updateBriefSpecs: (specs: string) => void;
  updateBriefSubtext: (subtext: string) => void;
  clearBrief: () => void;
  replaceBrief: (nextBrief: DraftBriefState) => void;
  rightTab: EvalRightTab;
  setRightTab: (tab: EvalRightTab) => void;
  videoFile: File | null;
  videoObjectUrl: string | null;
  videoDurationSec: number | null;
  setVideoDurationSec: (sec: number | null) => void;
  activeVideoCache: EvalVideoCacheInfo | null;
  setVideoFile: (file: File) => void;
  clearVideoFile: () => void;
  setResolution: (resolution: EvalResolution) => void;
  setMuteAudio: (muteAudio: boolean) => void;
  toggleMuteQuestion: (key: string) => void;
  toggleMuteCategory: (category: EvalCategory) => void;
  toggleMuteTrack: (trackId: string) => void;
  addCustomQuestion: (question: Omit<EvalCustomQuestion, 'id'>) => void;
  updateCustomQuestion: (id: string, patch: Partial<EvalCustomQuestion>) => void;
  deleteCustomQuestion: (id: string) => void;
  status: EvalRunStatus;
  stage: EvalRunStage | null;
  errorMessage: string | null;
  clearError: () => void;
  runEval: (params: {
    apiKey: string;
    apiKeyFingerprint: string;
    takeLabel?: string;
    briefMediaResolution?: MediaResolutionSetting;
  }) => Promise<EvalHistoryRecord | null>;
  cancelEval: () => void;
  allHistoryRuns: EvalHistoryRecord[];
  scriptHistoryRuns: EvalHistoryRecord[];
  activeRun: EvalHistoryRecord | null;
  baselineRun: EvalHistoryRecord | null;
  deltaSummary: EvalDeltaSummary | null;
  selectRun: (id: string | null) => void;
  setBaselineRunId: (id: string | null) => void;
  togglePinRun: (id: string) => Promise<void>;
  renameRun: (id: string, takeLabel: string) => Promise<void>;
  deleteRun: (id: string) => Promise<void>;
  clearUnpinnedHistory: () => Promise<number>;
  exportRunJson: (record?: EvalHistoryRecord | null) => boolean;
  exportHistoryBackup: () => boolean;
  importHistoryBackup: (rawJson: string) => Promise<{ok: true; importedCount: number} | {ok: false; error: string}>;
}

export function useEvalSession({
  doc,
  metadata,
  rawText,
  sceneTitle,
  scriptSessionKey,
}: UseEvalSessionOptions): UseEvalSessionResult {
  const [prefs, setPrefs] = useState<ScriptEvalPrefs>(() =>
    loadScriptEvalPrefs(scriptSessionKey)
  );
  const [brief, setBrief] = useState<DraftBriefState>(() => prefs.brief ?? EMPTY_DRAFT_BRIEF);
  const [rightTab, setRightTab] = useState<EvalRightTab>('checklist');

  const [videoFile, setVideoFileState] = useState<File | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);
  const [activeVideoCache, setActiveVideoCache] = useState<EvalVideoCacheInfo | null>(null);

  const [status, setStatus] = useState<EvalRunStatus>('idle');
  const [stage, setStage] = useState<EvalRunStage | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [allHistoryRuns, setAllHistoryRuns] = useState<EvalHistoryRecord[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const objectUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const prevScriptKeyRef = useRef<string>(scriptSessionKey);
  const briefRef = useRef<DraftBriefState>(brief);
  briefRef.current = brief;
  const briefRehydrateNonceRef = useRef<number>(0);

  const scheduleBriefRehydration = useCallback((targetBrief: DraftBriefState) => {
    const needsRehydration = targetBrief.references.some(
      (ref) => !ref.attachment && (Boolean(ref.assetId) || Boolean(ref.contentHash))
    );
    if (!needsRehydration) return;
    const nonce = ++briefRehydrateNonceRef.current;
    void rehydrateBriefReferencesFromAssetLibrary(targetBrief)
      .then(({brief: hydratedBrief, rehydratedCount}) => {
        if (rehydratedCount === 0 || briefRehydrateNonceRef.current !== nonce) return;
        const hydratedById = new Map(hydratedBrief.references.map((item) => [item.id, item]));
        setBrief((current) => {
          const next: DraftBriefState = {
            ...current,
            references: current.references.map((entry) => {
              if (entry.attachment) return entry;
              const restored = hydratedById.get(entry.id);
              return restored?.attachment
                ? {
                    ...entry,
                    assetId: restored.assetId ?? entry.assetId,
                    contentHash: restored.contentHash ?? entry.contentHash,
                    attachment: restored.attachment,
                    omittedAttachmentTag: undefined,
                  }
                : entry;
            }),
          };
          briefRef.current = next;
          return next;
        });
      })
      .catch(() => {
        // Keep omittedAttachmentTag gracefully if IndexedDB lookup fails
      });
  }, []);

  // Clean up blob object URLs on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (objectUrlRef.current && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      revokeBriefLocalMediaUrls(briefRef.current);
    };
  }, []);

  // Load persisted IndexedDB history on mount & rehydrate any brief asset refs
  useEffect(() => {
    scheduleBriefRehydration(briefRef.current);
    let cancelled = false;
    void scriptLibraryDb.listEvalHistory().then((runs) => {
      if (cancelled) return;
      setAllHistoryRuns(runs);
      const forScript = runs.filter((r) => r.scriptSessionKey === scriptSessionKey);
      if (forScript.length > 0) {
        setActiveRunId((prev) => prev ?? forScript[0].id);
        setRightTab('results');
      }
    });
    return () => {
      cancelled = true;
    };
    // Initial hydration only; subsequent switches handled in scriptSessionKey effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch active script context cleanly
  useEffect(() => {
    if (prevScriptKeyRef.current === scriptSessionKey) return;
    prevScriptKeyRef.current = scriptSessionKey;
    const nextPrefs = loadScriptEvalPrefs(scriptSessionKey);
    revokeBriefLocalMediaUrls(briefRef.current);
    const nextBrief = nextPrefs.brief ?? EMPTY_DRAFT_BRIEF;
    briefRef.current = nextBrief;
    setPrefs(nextPrefs);
    setBrief(nextBrief);
    scheduleBriefRehydration(nextBrief);
    setErrorMessage(null);
    const forScript = allHistoryRuns.filter((r) => r.scriptSessionKey === scriptSessionKey);
    if (forScript.length > 0) {
      setActiveRunId(forScript[0].id);
      setRightTab('results');
    } else {
      setActiveRunId(null);
      setRightTab('checklist');
    }
  }, [scriptSessionKey, allHistoryRuns, scheduleBriefRehydration]);

  const updatePrefs = useCallback(
    (updater: (prev: ScriptEvalPrefs) => ScriptEvalPrefs) => {
      setPrefs((prev) => saveScriptEvalPrefs(scriptSessionKey, updater(prev)));
    },
    [scriptSessionKey]
  );

  const commitBrief = useCallback(
    (updater: (prev: DraftBriefState) => DraftBriefState) => {
      const nextBrief = updater(briefRef.current);
      briefRef.current = nextBrief;
      setBrief(nextBrief);
      updatePrefs((prev) => ({...prev, brief: nextBrief}));
    },
    [updatePrefs]
  );

  const briefHasContent = useMemo(() => hasDraftBriefContent(brief), [brief]);
  const briefIsActive = useMemo(() => isDraftBriefActive(brief), [brief]);
  const briefRefCount = useMemo(() => countNonEmptyBriefReferences(brief), [brief]);
  const activeBriefContext = useMemo(() => formatSceneBriefContext(brief), [brief]);
  const activeBriefMediaCount = useMemo(
    () => collectPendingBriefAttachments(brief, new Set(), false).length,
    [brief]
  );

  const setBriefEnabled = useCallback(
    (enabled: boolean) => {
      commitBrief((prev) => ({...prev, enabled}));
    },
    [commitBrief]
  );

  const addBriefReference = useCallback(() => {
    commitBrief((prev) => ({
      ...prev,
      references: [
        ...prev.references,
        {
          id: `eval-ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          handle: getNextReferenceHandle(prev.references, 'text'),
          kind: 'text',
          label: '',
          note: '',
        },
      ],
    }));
  }, [commitBrief]);

  const addBriefReferenceEntry = useCallback(
    (draft: EvalBriefNewReferenceDraft) => {
      commitBrief((prev) => {
        const draftHash = draft.contentHash ?? draft.attachment?.contentHash;
        if (draftHash && findDuplicateBriefEntryByHash(prev.references, draftHash)) {
          return prev;
        }
        return {
          ...prev,
          references: [
            ...prev.references,
            {
              id: `eval-ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              handle: getNextReferenceHandle(prev.references, draft.kind),
              kind: draft.kind,
              label: draft.label,
              note: draft.note ?? '',
              ...(draft.assetId ? {assetId: draft.assetId} : {}),
              ...(draftHash ? {contentHash: draftHash} : {}),
              ...(draft.attachment ? {attachment: draft.attachment} : {}),
            },
          ],
        };
      });
    },
    [commitBrief]
  );

  const updateBriefReference = useCallback(
    (refId: string, patch: EvalBriefReferencePatch) => {
      commitBrief((prev) => ({
        ...prev,
        references: prev.references.map((entry) =>
          entry.id === refId ? {...entry, ...patch} : entry
        ),
      }));
    },
    [commitBrief]
  );

  const removeBriefReference = useCallback(
    (refId: string) => {
      commitBrief((prev) => {
        const target = prev.references.find((entry) => entry.id === refId);
        if (
          target?.attachment?.localMediaUrl &&
          typeof URL !== 'undefined' &&
          typeof URL.revokeObjectURL === 'function'
        ) {
          URL.revokeObjectURL(target.attachment.localMediaUrl);
        }
        return {
          ...prev,
          references: prev.references.filter((entry) => entry.id !== refId),
        };
      });
    },
    [commitBrief]
  );

  const updateBriefSpecs = useCallback(
    (specs: string) => {
      commitBrief((prev) => ({...prev, specs}));
    },
    [commitBrief]
  );

  const updateBriefSubtext = useCallback(
    (subtext: string) => {
      commitBrief((prev) => ({...prev, subtext}));
    },
    [commitBrief]
  );

  const clearBrief = useCallback(() => {
    briefRehydrateNonceRef.current += 1;
    commitBrief((prev) => {
      revokeBriefLocalMediaUrls(prev);
      return EMPTY_DRAFT_BRIEF;
    });
  }, [commitBrief]);

  const replaceBrief = useCallback(
    (nextBrief: DraftBriefState) => {
      const normalized: DraftBriefState = {
        enabled: nextBrief.enabled !== false,
        references: Array.isArray(nextBrief.references) ? nextBrief.references : [],
        specs: typeof nextBrief.specs === 'string' ? nextBrief.specs : '',
        subtext: typeof nextBrief.subtext === 'string' ? nextBrief.subtext : '',
      };
      commitBrief((prev) => {
        revokeBriefLocalMediaUrls(prev);
        return normalized;
      });
      scheduleBriefRehydration(normalized);
    },
    [commitBrief, scheduleBriefRehydration]
  );

  const compiled = useMemo(
    () =>
      compileEvalForPreset('cinema_v1', doc, metadata, {
        muteAudio: prefs.muteAudio,
        mutedQuestionKeys: prefs.mutedQuestionKeys,
        customQuestions: prefs.customQuestions,
      }),
    [doc, metadata, prefs.muteAudio, prefs.mutedQuestionKeys, prefs.customQuestions]
  );

  const currentScriptHash = useMemo(() => computeSimpleScriptHash(rawText), [rawText]);

  const timelineIntervals = useMemo(
    () =>
      resolveMacroStateIntervals(
        doc.execution?.beats ?? [],
        videoDurationSec !== null && Number.isFinite(videoDurationSec) && videoDurationSec > 0
          ? videoDurationSec
          : null,
        {spacingMode: 'natural'}
      ),
    [doc.execution?.beats, videoDurationSec]
  );

  const beatStartSecByMoment = useMemo(() => {
    const map = new Map<number, number>();
    for (const iv of timelineIntervals.intervals) {
      map.set(iv.beatIndex, iv.startSec);
    }
    return map;
  }, [timelineIntervals]);

  const setVideoFile = useCallback((file: File) => {
    if (objectUrlRef.current && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const nextUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : null;
    objectUrlRef.current = nextUrl;
    setVideoFileState(file);
    setVideoObjectUrl(nextUrl);
    setVideoDurationSec(null);
    setActiveVideoCache(null);
    setErrorMessage(null);
  }, []);

  const clearVideoFile = useCallback(() => {
    if (objectUrlRef.current && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setVideoFileState(null);
    setVideoObjectUrl(null);
    setVideoDurationSec(null);
    setActiveVideoCache(null);
  }, []);

  const setResolution = useCallback(
    (resolution: EvalResolution) => {
      updatePrefs((prev) => ({...prev, resolution}));
    },
    [updatePrefs]
  );

  const setMuteAudio = useCallback(
    (muteAudio: boolean) => {
      updatePrefs((prev) => ({...prev, muteAudio}));
    },
    [updatePrefs]
  );

  const toggleMuteQuestion = useCallback(
    (key: string) => {
      updatePrefs((prev) => {
        const customMatch = prev.customQuestions.find((cq) => `custom_${cq.id}` === key);
        if (customMatch) {
          return {
            ...prev,
            customQuestions: prev.customQuestions.map((cq) =>
              cq.id === customMatch.id ? {...cq, enabled: !cq.enabled} : cq
            ),
          };
        }
        const exists = prev.mutedQuestionKeys.includes(key);
        const nextMuted = exists
          ? prev.mutedQuestionKeys.filter((k) => k !== key)
          : [...prev.mutedQuestionKeys, key];
        return {...prev, mutedQuestionKeys: nextMuted};
      });
    },
    [updatePrefs]
  );

  const toggleMuteCategory = useCallback(
    (category: EvalCategory) => {
      const catKeys = compiled.items
        .filter((it) => it.meta.category === category && !it.meta.isCustom)
        .map((it) => it.key);
      if (catKeys.length === 0) return;

      updatePrefs((prev) => {
        const set = new Set(prev.mutedQuestionKeys);
        const allCurrentlyMuted = catKeys.every((k) => set.has(k));
        if (allCurrentlyMuted) {
          for (const k of catKeys) set.delete(k);
        } else {
          for (const k of catKeys) set.add(k);
        }
        return {...prev, mutedQuestionKeys: Array.from(set)};
      });
    },
    [compiled.items, updatePrefs]
  );

  const toggleMuteTrack = useCallback(
    (trackId: string) => {
      const trackKeys = compiled.items
        .filter(
          (it) =>
            it.meta.momentNumber !== undefined &&
            !it.meta.isCustom &&
            resolveEvalItemTrack(it.meta).trackId === trackId
        )
        .map((it) => it.key);
      if (trackKeys.length === 0) return;

      updatePrefs((prev) => {
        const set = new Set(prev.mutedQuestionKeys);
        const allCurrentlyMuted = trackKeys.every((k) => set.has(k));
        if (allCurrentlyMuted) {
          for (const k of trackKeys) set.delete(k);
        } else {
          for (const k of trackKeys) set.add(k);
        }
        return {...prev, mutedQuestionKeys: Array.from(set)};
      });
    },
    [compiled.items, updatePrefs]
  );

  const addCustomQuestion = useCallback(
    (question: Omit<EvalCustomQuestion, 'id'>) => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      updatePrefs((prev) => ({
        ...prev,
        customQuestions: [...prev.customQuestions, {...question, id}],
      }));
    },
    [updatePrefs]
  );

  const updateCustomQuestion = useCallback(
    (id: string, patch: Partial<EvalCustomQuestion>) => {
      updatePrefs((prev) => ({
        ...prev,
        customQuestions: prev.customQuestions.map((cq) =>
          cq.id === id ? {...cq, ...patch} : cq
        ),
      }));
    },
    [updatePrefs]
  );

  const deleteCustomQuestion = useCallback(
    (id: string) => {
      updatePrefs((prev) => ({
        ...prev,
        customQuestions: prev.customQuestions.filter((cq) => cq.id !== id),
      }));
    },
    [updatePrefs]
  );

  const scriptHistoryRuns = useMemo(
    () => allHistoryRuns.filter((r) => r.scriptSessionKey === scriptSessionKey),
    [allHistoryRuns, scriptSessionKey]
  );

  const activeRun = useMemo(() => {
    if (!activeRunId) return null;
    return allHistoryRuns.find((r) => r.id === activeRunId) ?? null;
  }, [allHistoryRuns, activeRunId]);

  const baselineRun = useMemo(() => {
    if (!prefs.baselineRunId) return null;
    if (prefs.baselineRunId === activeRunId) return null;
    return allHistoryRuns.find((r) => r.id === prefs.baselineRunId) ?? null;
  }, [allHistoryRuns, prefs.baselineRunId, activeRunId]);

  const deltaSummary = useMemo(() => {
    if (!activeRun || !baselineRun) return null;
    const label =
      baselineRun.takeLabel ||
      new Date(baselineRun.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
    return computeEvalBaselineDelta(activeRun.report, baselineRun.report, label);
  }, [activeRun, baselineRun]);

  const runEval = useCallback(
    async ({
      apiKey,
      apiKeyFingerprint,
      takeLabel,
      briefMediaResolution,
    }: {
      apiKey: string;
      apiKeyFingerprint: string;
      takeLabel?: string;
      briefMediaResolution?: MediaResolutionSetting;
    }): Promise<EvalHistoryRecord | null> => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setErrorMessage(null);
      setStatus('uploading');
      setStage('uploading');

      // Use live clip cache first, or fall back to active historical run's cached URI when re-running without replacing clip
      let cachedForRun: EvalVideoCacheInfo | null = activeVideoCache;
      if (
        !cachedForRun &&
        !videoFile &&
        activeRun?.videoMeta.geminiFileUri &&
        activeRun.videoMeta.geminiFileExpiresAtMs &&
        activeRun.videoMeta.apiKeyFingerprint
      ) {
        cachedForRun = {
          uri: activeRun.videoMeta.geminiFileUri,
          name: activeRun.videoMeta.geminiFileName ?? '',
          mimeType: activeRun.videoMeta.mimeType,
          expiresAtMs: activeRun.videoMeta.geminiFileExpiresAtMs,
          apiKeyFingerprint: activeRun.videoMeta.apiKeyFingerprint,
        };
      }

      try {
        const currentBrief = briefRef.current;
        const briefActive = isDraftBriefActive(currentBrief);
        const briefContext = briefActive ? formatSceneBriefContext(currentBrief) : undefined;
        const briefAttachments = briefActive
          ? collectPendingBriefAttachments(currentBrief, new Set(), false)
          : undefined;

        const result = await runCinemaEval({
          apiKey,
          apiKeyFingerprint,
          compiled,
          video: {
            file: videoFile,
            cached: cachedForRun,
            resolution: prefs.resolution,
          },
          ...(briefContext ? {briefContext} : {}),
          ...(briefAttachments && briefAttachments.length > 0 ? {briefAttachments} : {}),
          ...(briefMediaResolution ? {briefMediaResolution} : {}),
          signal: controller.signal,
          onStageChange: (nextStage) => {
            setStage(nextStage);
            setStatus(nextStage === 'uploading' ? 'uploading' : 'evaluating');
          },
        });

        setActiveVideoCache(result.videoCache);

        const defaultTakeNumber = scriptHistoryRuns.length + 1;
        const cleanTake = takeLabel?.trim() || `Take ${defaultTakeNumber}`;
        const now = Date.now();
        const record: EvalHistoryRecord = {
          id: createEvalHistoryId(),
          schemaVersion: 1,
          createdAt: now,
          scriptSessionKey,
          scriptTitleSnapshot: sceneTitle || 'Untitled Scene',
          scriptHash: currentScriptHash,
          takeLabel: cleanTake,
          presetId: compiled.presetId,
          resolution: prefs.resolution,
          muteAudio: prefs.muteAudio,
          mutedQuestionKeys: [...prefs.mutedQuestionKeys],
          customQuestions: prefs.customQuestions.map((cq) => ({...cq})),
          videoMeta: {
            fileName: videoFile?.name ?? activeRun?.videoMeta.fileName ?? 'cloud-clip.mp4',
            sizeBytes: videoFile?.size ?? activeRun?.videoMeta.sizeBytes ?? 0,
            mimeType: result.videoCache.mimeType,
            ...(videoDurationSec !== null ? {durationSec: videoDurationSec} : {}),
            geminiFileUri: result.videoCache.uri,
            geminiFileName: result.videoCache.name,
            geminiFileExpiresAtMs: result.videoCache.expiresAtMs,
            apiKeyFingerprint: result.videoCache.apiKeyFingerprint,
          },
          report: result.report,
          trace: result.trace,
          ...(result.usage ? {usage: result.usage} : {}),
          estimatedCostUsd: result.estimatedCostUsd,
          costText: result.costText,
          durationMs: result.durationMs,
        };

        const saved = await scriptLibraryDb.saveEvalHistoryRun(record, {
          maxAuto: MAX_AUTO_EVAL_HISTORY,
        });
        const refreshed = await scriptLibraryDb.listEvalHistory();
        setAllHistoryRuns(refreshed);
        setActiveRunId(saved.id);
        setRightTab('results');
        setStatus('idle');
        setStage(null);
        return saved;
      } catch (err) {
        if (controller.signal.aborted) {
          setStatus('idle');
          setStage(null);
          return null;
        }
        const msg = err instanceof Error ? err.message : 'Evaluation failed.';
        setErrorMessage(msg);
        setStatus('error');
        setStage(null);
        return null;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      activeRun,
      activeVideoCache,
      compiled,
      currentScriptHash,
      prefs.customQuestions,
      prefs.muteAudio,
      prefs.mutedQuestionKeys,
      prefs.resolution,
      sceneTitle,
      scriptHistoryRuns.length,
      scriptSessionKey,
      videoDurationSec,
      videoFile,
    ]
  );

  const cancelEval = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setStatus('idle');
    setStage(null);
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
    if (status === 'error') {
      setStatus('idle');
    }
  }, [status]);

  const selectRun = useCallback((id: string | null) => {
    setActiveRunId(id);
    if (id) {
      setRightTab('results');
    }
  }, []);

  const setBaselineRunId = useCallback(
    (id: string | null) => {
      updatePrefs((prev) => ({...prev, baselineRunId: id}));
    },
    [updatePrefs]
  );

  const togglePinRun = useCallback(async (id: string) => {
    const existing = allHistoryRuns.find((r) => r.id === id);
    if (!existing) return;
    await scriptLibraryDb.updateEvalHistoryMeta(id, {pinned: !existing.pinned});
    const refreshed = await scriptLibraryDb.listEvalHistory();
    setAllHistoryRuns(refreshed);
  }, [allHistoryRuns]);

  const renameRun = useCallback(async (id: string, takeLabel: string) => {
    await scriptLibraryDb.updateEvalHistoryMeta(id, {takeLabel: takeLabel.trim()});
    const refreshed = await scriptLibraryDb.listEvalHistory();
    setAllHistoryRuns(refreshed);
  }, []);

  const deleteRun = useCallback(
    async (id: string) => {
      await scriptLibraryDb.deleteEvalHistoryRun(id);
      const refreshed = await scriptLibraryDb.listEvalHistory();
      setAllHistoryRuns(refreshed);
      if (activeRunId === id) {
        const nextForScript = refreshed.find((r) => r.scriptSessionKey === scriptSessionKey);
        setActiveRunId(nextForScript?.id ?? null);
      }
      if (prefs.baselineRunId === id) {
        setBaselineRunId(null);
      }
    },
    [activeRunId, prefs.baselineRunId, scriptSessionKey, setBaselineRunId]
  );

  const clearUnpinnedHistory = useCallback(async () => {
    const count = await scriptLibraryDb.clearUnpinnedEvalHistory();
    const refreshed = await scriptLibraryDb.listEvalHistory();
    setAllHistoryRuns(sortEvalHistory(refreshed));
    if (activeRunId && !refreshed.some((r) => r.id === activeRunId)) {
      const nextForScript = refreshed.find((r) => r.scriptSessionKey === scriptSessionKey);
      setActiveRunId(nextForScript?.id ?? null);
    }
    return count;
  }, [activeRunId, scriptSessionKey]);

  const exportRunJson = useCallback(
    (record?: EvalHistoryRecord | null) => {
      const target = record ?? activeRun;
      if (!target) return false;
      const built = buildEvalRunJsonExport(target);
      return triggerTextFileDownload(built.filename, built.content, built.mimeType);
    },
    [activeRun]
  );

  const exportHistoryBackup = useCallback(() => {
    const built = buildEvalHistoryBackupExport(allHistoryRuns);
    return triggerTextFileDownload(built.filename, built.content, built.mimeType);
  }, [allHistoryRuns]);

  const importHistoryBackup = useCallback(
    async (
      rawJson: string
    ): Promise<{ok: true; importedCount: number} | {ok: false; error: string}> => {
      const parsed = parseEvalHistoryImport(rawJson);
      if (!parsed.ok) return parsed;
      await scriptLibraryDb.bulkPutEvalHistory(parsed.runs);
      const refreshed = await scriptLibraryDb.listEvalHistory();
      setAllHistoryRuns(refreshed);
      return {ok: true, importedCount: parsed.runs.length};
    },
    []
  );

  return {
    compiled,
    currentScriptHash,
    timelineIntervals,
    beatStartSecByMoment,
    prefs,
    brief,
    briefHasContent,
    briefIsActive,
    briefRefCount,
    activeBriefContext,
    activeBriefMediaCount,
    setBriefEnabled,
    addBriefReference,
    addBriefReferenceEntry,
    updateBriefReference,
    removeBriefReference,
    updateBriefSpecs,
    updateBriefSubtext,
    clearBrief,
    replaceBrief,
    rightTab,
    setRightTab,
    videoFile,
    videoObjectUrl,
    videoDurationSec,
    setVideoDurationSec,
    activeVideoCache,
    setVideoFile,
    clearVideoFile,
    setResolution,
    setMuteAudio,
    toggleMuteQuestion,
    toggleMuteCategory,
    toggleMuteTrack,
    addCustomQuestion,
    updateCustomQuestion,
    deleteCustomQuestion,
    status,
    stage,
    errorMessage,
    clearError,
    runEval,
    cancelEval,
    allHistoryRuns,
    scriptHistoryRuns,
    activeRun,
    baselineRun,
    deltaSummary,
    selectRun,
    setBaselineRunId,
    togglePinRun,
    renameRun,
    deleteRun,
    clearUnpinnedHistory,
    exportRunJson,
    exportHistoryBackup,
    importHistoryBackup,
  };
}
