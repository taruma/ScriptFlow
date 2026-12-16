import {
  buildEvalReport,
  wrapPlainEnglishSpecForEval,
  type CompiledCinemaEval,
  type EvalAnswer,
  type EvalQuestionSpec,
  type EvalRunReport,
} from '../core/index.ts';
import {estimateTurnCost, formatEstimatedUsd} from '../ui/aiPricing.ts';
import {
  computeApiKeyFingerprint,
  resolveWireMediaResolution,
  type MediaResolutionSetting,
  type WireMediaResolution,
} from '../ui/aiSettings.ts';
import {
  aggregateBatchUsages,
  chunkQuestionEntries,
  createDecisionsClient,
  GEMINI_DECISION_MODEL_ID,
  MAX_DECISIONS_PER_BATCH,
  type DecisionResponseLike,
  type DecisionsClientLike,
} from './geminiDecisions.ts';
import {uploadFileToGeminiFilesApi, type GeminiUploadedFile} from './geminiFiles.ts';
import {
  classifyGeminiError,
  GeminiServiceError,
  type AgentMediaAttachment,
} from './geminiInteractions.ts';

export type EvalRunStage = 'uploading' | 'evaluating';

export type EvalResolution = Exclude<WireMediaResolution, 'ultra_high'>;

export interface EvalVideoCacheInfo {
  uri: string;
  name: string;
  mimeType: string;
  expiresAtMs: number;
  apiKeyFingerprint: string;
}

export interface EvalVideoInput {
  file?: File | null;
  cached?: EvalVideoCacheInfo | null;
  resolution: EvalResolution;
}

export interface SkippedEvalBriefAttachment {
  handle?: string;
  label: string;
  reason: 'youtube' | 'expired' | 'different_key';
}

export interface EvalTrace {
  startedAt: string;
  durationMs: number;
  model: typeof GEMINI_DECISION_MODEL_ID;
  resolution: EvalResolution;
  totalQuestions: number;
  batchCount: number;
  usedCachedFileUri: boolean;
  videoFileUri: string;
  videoFileName: string;
  videoMimeType: string;
  plainEnglishSpec: string;
  hasBriefContext?: boolean;
  briefMediaCount?: number;
  skippedBriefAttachments?: SkippedEvalBriefAttachment[];
  questions: Record<string, EvalQuestionSpec>;
  answers: Record<string, EvalAnswer>;
  usage?: Record<string, unknown>;
}

export interface RunCinemaEvalOptions {
  apiKey: string;
  apiKeyFingerprint?: string;
  compiled: CompiledCinemaEval;
  video: EvalVideoInput;
  briefContext?: string;
  briefAttachments?: readonly AgentMediaAttachment[];
  briefMediaResolution?: MediaResolutionSetting;
  onStageChange?: (stage: EvalRunStage) => void;
  signal?: AbortSignal;
  createClient?: (apiKey: string) => DecisionsClientLike<EvalQuestionSpec>;
  uploadVideo?: (options: {
    apiKey: string;
    file: File;
    signal?: AbortSignal;
  }) => Promise<GeminiUploadedFile>;
  now?: () => number;
}

export interface RunCinemaEvalOutput {
  report: EvalRunReport;
  trace: EvalTrace;
  videoCache: EvalVideoCacheInfo;
  usage?: Record<string, unknown>;
  estimatedCostUsd: number;
  costText: string;
  durationMs: number;
  skippedBriefAttachments?: SkippedEvalBriefAttachment[];
}

const CACHE_SAFETY_BUFFER_MS = 60_000;
const DEFAULT_GEMINI_FILE_TTL_MS = 48 * 60 * 60 * 1000;

function resolveExpiryMs(uploaded: GeminiUploadedFile, nowMs: number): number {
  if (uploaded.expirationTime) {
    const parsed = Date.parse(uploaded.expirationTime);
    if (Number.isFinite(parsed) && parsed > nowMs) {
      return parsed;
    }
  }
  return nowMs + DEFAULT_GEMINI_FILE_TTL_MS;
}

function normalizeEvalAnswer(raw: unknown): EvalAnswer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type === 'noul' && typeof obj.noul === 'number' && Number.isFinite(obj.noul)) {
    const noul = Math.max(0, Math.min(1, obj.noul));
    const confidence =
      typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)
        ? Math.max(0, Math.min(1, obj.confidence))
        : Math.max(noul, 1 - noul);
    return {type: 'noul', noul, confidence};
  }
  if (obj.type === 'choice' && typeof obj.choice === 'string' && obj.choice.trim()) {
    const confidence =
      typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)
        ? Math.max(0, Math.min(1, obj.confidence))
        : 0;
    let probabilities: Record<string, number> | undefined;
    if (obj.probabilities && typeof obj.probabilities === 'object' && !Array.isArray(obj.probabilities)) {
      probabilities = {};
      for (const [k, v] of Object.entries(obj.probabilities as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          probabilities[k] = v;
        }
      }
    }
    return {
      type: 'choice',
      choice: obj.choice.trim(),
      confidence,
      ...(probabilities ? {probabilities} : {}),
    };
  }
  if (obj.type === 'score' && typeof obj.score === 'number' && Number.isFinite(obj.score)) {
    const confidence =
      typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)
        ? Math.max(0, Math.min(1, obj.confidence))
        : 0;
    const probabilities = Array.isArray(obj.probabilities)
      ? obj.probabilities.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      : undefined;
    return {
      type: 'score',
      score: obj.score,
      confidence,
      ...(probabilities ? {probabilities} : {}),
    };
  }
  return null;
}

function isRetriableMissingFileError(error: unknown, classifiedStatus?: number): boolean {
  if (classifiedStatus === 404 || classifiedStatus === 400 || classifiedStatus === 403) {
    const text =
      error instanceof Error
        ? error.message.toLowerCase()
        : typeof error === 'string'
          ? error.toLowerCase()
          : '';
    return (
      classifiedStatus === 404 ||
      text.includes('file') ||
      text.includes('uri') ||
      text.includes('not found') ||
      text.includes('expired') ||
      text.includes('permission')
    );
  }
  return false;
}

async function runDecisionsBatches(
  client: DecisionsClientLike<EvalQuestionSpec>,
  batches: Array<Record<string, EvalQuestionSpec>>,
  input: Array<Record<string, unknown>>,
  signal?: AbortSignal
): Promise<{
  answers: Record<string, EvalAnswer>;
  usage?: Record<string, unknown>;
}> {
  const answers: Record<string, EvalAnswer> = {};
  const batchUsages: Array<Record<string, unknown> | undefined> = [];

  for (const batchQuestions of batches) {
    if (signal?.aborted) {
      throw new GeminiServiceError('aborted', 'Evaluation cancelled.');
    }
    const response: DecisionResponseLike = await client.decisions.create(
      {
        model: GEMINI_DECISION_MODEL_ID,
        input,
        questions: batchQuestions,
      },
      signal ? {signal} : undefined
    );

    if (response.usage) {
      batchUsages.push(response.usage);
    }

    for (const [key, rawAns] of Object.entries(response.answers ?? {})) {
      const normalized = normalizeEvalAnswer(rawAns);
      if (normalized) {
        answers[key] = normalized;
      }
    }
  }

  return {
    answers,
    usage: aggregateBatchUsages(batchUsages),
  };
}

function buildEvalBriefMediaBlocks(options: {
  attachments?: readonly AgentMediaAttachment[];
  mediaResolution?: MediaResolutionSetting;
  keyFingerprint: string;
  nowMs: number;
}): {
  mediaBlocks: Array<Record<string, unknown>>;
  attachedMediaCount: number;
  skipped: SkippedEvalBriefAttachment[];
} {
  const mediaBlocks: Array<Record<string, unknown>> = [];
  const skipped: SkippedEvalBriefAttachment[] = [];
  let attachedMediaCount = 0;

  for (const att of options.attachments ?? []) {
    const labelText = [
      att.handle || `@${att.kind}`,
      att.label ? `(${att.label})` : '',
      att.note ? `— ${att.note}` : '',
    ]
      .filter((part) => part.length > 0)
      .join(' ');
    const displayLabel = att.label.trim() || att.fileName?.trim() || att.handle || `@${att.kind}`;

    if (att.source === 'youtube') {
      const handle = att.handle?.trim() || '@video';
      skipped.push({
        ...(handle ? {handle} : {}),
        label: displayLabel,
        reason: 'youtube',
      });
      mediaBlocks.push({
        type: 'text',
        text: `[Reference ${labelText} — YouTube URL omitted from Video Evaluation; use text descriptor only]`,
      });
      continue;
    }

    if (att.source === 'inline' && typeof att.inlineText === 'string') {
      const fileHeader = att.fileName ? ` · ${att.fileName}` : '';
      mediaBlocks.push({
        type: 'text',
        text: `[Reference ${labelText}${fileHeader}]\n${att.inlineText}`,
      });
      attachedMediaCount += 1;
      continue;
    }

    if (att.source === 'inline' && att.inlineBase64) {
      const resolution = resolveWireMediaResolution(options.mediaResolution, att.kind, 'decisions');
      mediaBlocks.push({
        type: 'text',
        text: `[Reference Media (CONTEXT ONLY, NOT the candidate video): ${labelText}]`,
      });
      mediaBlocks.push({
        type: att.kind === 'image' ? 'image' : att.kind,
        data: att.inlineBase64,
        mime_type: att.mimeType,
        ...(resolution ? {resolution} : {}),
      });
      attachedMediaCount += 1;
      continue;
    }

    if (att.source === 'files_api' && att.uri) {
      const expiresAtMs =
        typeof att.expirationTime === 'string' && att.expirationTime.trim().length > 0
          ? Date.parse(att.expirationTime)
          : NaN;
      const isExpired = Number.isFinite(expiresAtMs) && expiresAtMs <= options.nowMs;
      const isKeyMismatch = Boolean(
        att.uploadedByKeyFingerprint &&
          options.keyFingerprint &&
          att.uploadedByKeyFingerprint !== options.keyFingerprint
      );
      if (isExpired || isKeyMismatch) {
        const reason: SkippedEvalBriefAttachment['reason'] = isExpired ? 'expired' : 'different_key';
        skipped.push({
          ...(att.handle ? {handle: att.handle} : {}),
          label: displayLabel,
          reason,
        });
        mediaBlocks.push({
          type: 'text',
          text:
            reason === 'expired'
              ? `[Reference ${labelText} — Files API media expired (48h) and skipped for Video Evaluation; use text descriptor only]`
              : `[Reference ${labelText} — Files API media uploaded with another API key and skipped for Video Evaluation; use text descriptor only]`,
        });
        continue;
      }

      const resolution = resolveWireMediaResolution(options.mediaResolution, att.kind, 'decisions');
      mediaBlocks.push({
        type: 'text',
        text: `[Reference Media (CONTEXT ONLY, NOT the candidate video): ${labelText}]`,
      });
      mediaBlocks.push({
        type: att.kind === 'image' ? 'image' : att.kind,
        uri: att.uri,
        mime_type: att.mimeType,
        ...(resolution ? {resolution} : {}),
      });
      attachedMediaCount += 1;
    }
  }

  return {mediaBlocks, attachedMediaCount, skipped};
}

/**
 * Executes a Cinema Eval pass over a generated video + compiled plain-English
 * scene specification using Gemini Decisions API (`gemini-decision-2`), handling
 * cached Gemini File URI reuse, automatic re-upload fallback on expiry, batching,
 * and cost telemetry.
 */
export async function runCinemaEval(
  options: RunCinemaEvalOptions
): Promise<RunCinemaEvalOutput> {
  const getNow = options.now ?? Date.now;
  const startedMs = getNow();
  const startedAt = new Date(startedMs).toISOString();
  const apiKey = options.apiKey.trim();

  if (!apiKey) {
    throw new GeminiServiceError(
      'missing_api_key',
      'Add your Gemini API key in AI Settings to run Eval.'
    );
  }

  if (options.signal?.aborted) {
    throw new GeminiServiceError('aborted', 'Evaluation cancelled.');
  }

  if (options.compiled.eligibility.status !== 'eligible') {
    throw new GeminiServiceError(
      'api_error',
      options.compiled.eligibility.reason ?? 'Script is not eligible for Cinema Eval.'
    );
  }

  const questionEntries = Object.keys(options.compiled.activeQuestions);
  if (questionEntries.length === 0) {
    throw new GeminiServiceError(
      'api_error',
      'All Eval questions are muted. Unmute at least one question before running.'
    );
  }

  const keyFingerprint = options.apiKeyFingerprint ?? computeApiKeyFingerprint(apiKey);
  const cached = options.video.cached ?? null;
  const cacheStillValid = Boolean(
    cached &&
      cached.uri &&
      cached.apiKeyFingerprint === keyFingerprint &&
      cached.expiresAtMs > startedMs + CACHE_SAFETY_BUFFER_MS
  );

  if (!cacheStillValid && !options.video.file) {
    throw new GeminiServiceError(
      'file_unavailable',
      'Attach a local video clip (or ensure cached clip has not expired) before running Eval.'
    );
  }

  const uploadFn =
    options.uploadVideo ??
    ((uploadOpts: {apiKey: string; file: File; signal?: AbortSignal}) =>
      uploadFileToGeminiFilesApi({
        apiKey: uploadOpts.apiKey,
        file: uploadOpts.file,
        signal: uploadOpts.signal,
      }));

  let videoCache: EvalVideoCacheInfo;
  let usedCachedFileUri = false;

  const uploadFresh = async (): Promise<EvalVideoCacheInfo> => {
    const file = options.video.file;
    if (!file) {
      throw new GeminiServiceError('file_unavailable', 'No local video file available to upload.');
    }
    options.onStageChange?.('uploading');
    const uploaded = await uploadFn({
      apiKey,
      file,
      signal: options.signal,
    });
    if (options.signal?.aborted) {
      throw new GeminiServiceError('aborted', 'Evaluation cancelled.');
    }
    const nowAfterUpload = getNow();
    return {
      uri: uploaded.uri,
      name: uploaded.name,
      mimeType: uploaded.mimeType || file.type || 'video/mp4',
      expiresAtMs: resolveExpiryMs(uploaded, nowAfterUpload),
      apiKeyFingerprint: keyFingerprint,
    };
  };

  if (cacheStillValid && cached) {
    videoCache = cached;
    usedCachedFileUri = true;
  } else {
    videoCache = await uploadFresh();
  }

  const batches = chunkQuestionEntries(
    options.compiled.activeQuestions,
    MAX_DECISIONS_PER_BATCH
  );
  const client = (options.createClient ?? ((k) => createDecisionsClient<EvalQuestionSpec>(k)))(
    apiKey
  );

  const trimmedBriefContext = options.briefContext?.trim() || '';
  const {mediaBlocks, attachedMediaCount, skipped} = buildEvalBriefMediaBlocks({
    attachments: options.briefAttachments,
    mediaResolution: options.briefMediaResolution,
    keyFingerprint,
    nowMs: startedMs,
  });
  const hasBriefContext = trimmedBriefContext.length > 0 || attachedMediaCount > 0;

  const groundedPlainEnglishSpec = wrapPlainEnglishSpecForEval(options.compiled.plainEnglishSpec, {
    ...(trimmedBriefContext.length > 0 ? {briefContext: trimmedBriefContext} : {}),
    ...(attachedMediaCount > 0 ? {hasReferenceMedia: true} : {}),
  });

  const buildInput = (vc: EvalVideoCacheInfo): Array<Record<string, unknown>> => {
    if (mediaBlocks.length === 0) {
      return [
        {
          type: 'video',
          uri: vc.uri,
          mime_type: vc.mimeType,
          resolution: options.video.resolution,
        },
        {
          type: 'text',
          text: groundedPlainEnglishSpec,
        },
      ];
    }
    return [
      {
        type: 'text',
        text: '=== CANDIDATE GENERATED VIDEO TO EVALUATE (ATTACHED VIDEO) ===\nEvaluate all questions strictly against this candidate video clip.',
      },
      {
        type: 'video',
        uri: vc.uri,
        mime_type: vc.mimeType,
        resolution: options.video.resolution,
      },
      {
        type: 'text',
        text: groundedPlainEnglishSpec,
      },
      {
        type: 'text',
        text: '=== REFERENCE MEDIA ATTACHMENTS (CONTEXT & IDENTIFICATION ONLY — DO NOT EVALUATE AS THE CANDIDATE VIDEO) ===',
      },
      ...mediaBlocks,
    ];
  };

  options.onStageChange?.('evaluating');

  let batchResult: {answers: Record<string, EvalAnswer>; usage?: Record<string, unknown>};
  try {
    batchResult = await runDecisionsBatches(
      client,
      batches,
      buildInput(videoCache),
      options.signal
    );
  } catch (err) {
    const classified = classifyGeminiError(err, options.signal);
    if (
      usedCachedFileUri &&
      options.video.file &&
      classified.code !== 'aborted' &&
      isRetriableMissingFileError(err, classified.status)
    ) {
      // Cached remote file expired or belonged to another environment — re-upload once transparently.
      videoCache = await uploadFresh();
      usedCachedFileUri = false;
      options.onStageChange?.('evaluating');
      try {
        batchResult = await runDecisionsBatches(
          client,
          batches,
          buildInput(videoCache),
          options.signal
        );
      } catch (retryErr) {
        const retryClassified = classifyGeminiError(retryErr, options.signal);
        throw new GeminiServiceError(retryClassified.code, retryClassified.message, {
          status: retryClassified.status,
          cause: retryClassified.causeError ?? retryErr,
        });
      }
    } else {
      throw new GeminiServiceError(classified.code, classified.message, {
        status: classified.status,
        cause: classified.causeError ?? err,
      });
    }
  }

  const finishedMs = getNow();
  const durationMs = Math.max(0, finishedMs - startedMs);
  const report = buildEvalReport(options.compiled, batchResult.answers, {
    muteAudio: options.compiled.items.some((it) => it.meta.muteReason === 'audio_muted'),
  });

  const costEstimate = estimateTurnCost(GEMINI_DECISION_MODEL_ID, batchResult.usage, startedMs);
  const estimatedCostUsd = costEstimate?.totalCostUsd ?? 0;
  const costText = formatEstimatedUsd(estimatedCostUsd);

  const trace: EvalTrace = {
    startedAt,
    durationMs,
    model: GEMINI_DECISION_MODEL_ID,
    resolution: options.video.resolution,
    totalQuestions: questionEntries.length,
    batchCount: batches.length,
    usedCachedFileUri,
    videoFileUri: videoCache.uri,
    videoFileName: videoCache.name,
    videoMimeType: videoCache.mimeType,
    plainEnglishSpec: groundedPlainEnglishSpec,
    ...(hasBriefContext ? {hasBriefContext: true} : {}),
    ...(attachedMediaCount > 0 ? {briefMediaCount: attachedMediaCount} : {}),
    ...(skipped.length > 0 ? {skippedBriefAttachments: skipped} : {}),
    questions: options.compiled.activeQuestions,
    answers: batchResult.answers,
    ...(batchResult.usage ? {usage: batchResult.usage} : {}),
  };

  return {
    report,
    trace,
    videoCache,
    ...(batchResult.usage ? {usage: batchResult.usage} : {}),
    estimatedCostUsd,
    costText,
    durationMs,
    ...(skipped.length > 0 ? {skippedBriefAttachments: skipped} : {}),
  };
}
