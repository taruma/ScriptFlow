import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  Download,
  FileCode2,
  FileText,
  Film,
  History,
  KeyRound,
  Loader2,
  Pin,
  Play,
  Upload,
  VolumeX,
} from 'lucide-react';
import type {CompiledCinemaEval, EvalDeltaSummary} from '../../core/index.ts';
import type {EvalResolution, EvalRunStage, EvalVideoCacheInfo} from '../../services/geminiEval.ts';
import type {EvalHistoryRecord} from '../../ui/evalHistory.ts';
import {
  clampEvalVideoHeight,
  DEFAULT_EVAL_SIDEBAR_WIDTH,
  DEFAULT_EVAL_VIDEO_HEIGHT,
  EVAL_LAYOUT_KEYBOARD_LARGE_STEP,
  EVAL_LAYOUT_KEYBOARD_STEP,
  MAX_EVAL_VIDEO_HEIGHT,
  MIN_EVAL_VIDEO_HEIGHT,
} from '../../ui/evalLayout.ts';
import type {ScriptEvalPrefs} from '../../ui/evalPrefs.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import type {EvalRunStatus} from '../../ui/useEvalSession.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {formatDeltaBadge, getBandBadgeClasses} from './evalStyles.ts';

interface EvalLeftPaneProps {
  sidebarWidth?: number;
  videoHeight?: number;
  onChangeVideoHeight?: (heightPx: number, persist: boolean) => void;
  onResetVideoHeight?: () => void;
  compiled: CompiledCinemaEval;
  prefs: ScriptEvalPrefs;
  hasApiKey: boolean;
  activeKeyLabel: string | null;
  onOpenAiSettings: () => void;
  onSwitchToLive: () => void;
  briefHasContent?: boolean;
  briefIsActive?: boolean;
  briefRefCount?: number;
  onOpenBrief?: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoFile: File | null;
  videoObjectUrl: string | null;
  activeVideoCache: EvalVideoCacheInfo | null;
  onSelectVideoFile: (file: File) => void;
  onClearVideoFile: () => void;
  onLoadedVideoDuration: (sec: number | null) => void;
  onSetResolution: (resolution: EvalResolution) => void;
  onSetMuteAudio: (muteAudio: boolean) => void;
  takeLabel: string;
  onChangeTakeLabel: (label: string) => void;
  status: EvalRunStatus;
  stage: EvalRunStage | null;
  errorMessage: string | null;
  onRunEval: () => void;
  onCancelEval: () => void;
  historyRuns: readonly EvalHistoryRecord[];
  allHistoryRuns?: readonly EvalHistoryRecord[];
  activeRun: EvalHistoryRecord | null;
  baselineRun: EvalHistoryRecord | null;
  deltaSummary: EvalDeltaSummary | null;
  onSelectRun?: (id: string) => void;
  onChangeBaselineRunId: (id: string | null) => void;
  onOpenHistory: () => void;
  onOpenTrace: () => void;
  onExportRunJson: () => void;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function formatRunTimestamp(ms: number): string {
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function EvalLeftPane({
  sidebarWidth = DEFAULT_EVAL_SIDEBAR_WIDTH,
  videoHeight = DEFAULT_EVAL_VIDEO_HEIGHT,
  onChangeVideoHeight,
  onResetVideoHeight,
  compiled,
  prefs,
  hasApiKey,
  activeKeyLabel,
  onOpenAiSettings,
  onSwitchToLive,
  briefHasContent = false,
  briefIsActive = false,
  briefRefCount = 0,
  onOpenBrief,
  videoRef,
  videoFile,
  videoObjectUrl,
  activeVideoCache,
  onSelectVideoFile,
  onClearVideoFile,
  onLoadedVideoDuration,
  onSetResolution,
  onSetMuteAudio,
  takeLabel,
  onChangeTakeLabel,
  status,
  stage,
  errorMessage,
  onRunEval,
  onCancelEval,
  historyRuns,
  allHistoryRuns,
  activeRun,
  baselineRun,
  deltaSummary,
  onSelectRun,
  onChangeBaselineRunId,
  onOpenHistory,
  onOpenTrace,
  onExportRunJson,
}: EvalLeftPaneProps) {
  const labels = UI_LABELS.eval;
  const paneRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeVerticalCleanupRef = useRef<(() => void) | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizingVideo, setIsResizingVideo] = useState(false);

  useEffect(() => {
    return () => {
      activeVerticalCleanupRef.current?.();
      activeVerticalCleanupRef.current = null;
    };
  }, []);

  const handleVideoResizePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!event.isPrimary) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!onChangeVideoHeight) return;

      event.preventDefault();
      activeVerticalCleanupRef.current?.();

      const handleEl = event.currentTarget;
      const activePointerId = event.pointerId;
      const startY = event.clientY;
      const startHeight = videoHeight;
      const containerHeight = paneRef.current?.clientHeight;

      try {
        handleEl.setPointerCapture?.(activePointerId);
      } catch {
        // Ignore capture errors
      }

      let latestHeight = startHeight;
      document.body.classList.add('auteur-split-dragging');
      setIsResizingVideo(true);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== activePointerId) return;
        latestHeight = clampEvalVideoHeight(
          startHeight + (moveEvent.clientY - startY),
          containerHeight
        );
        onChangeVideoHeight(latestHeight, false);
      };

      const cleanup = (persist: boolean) => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerCancel);
        handleEl.removeEventListener('lostpointercapture', handleLostCapture);
        try {
          if (handleEl.hasPointerCapture?.(activePointerId)) {
            handleEl.releasePointerCapture(activePointerId);
          }
        } catch {
          // Ignore release errors
        }
        document.body.classList.remove('auteur-split-dragging');
        setIsResizingVideo(false);
        if (activeVerticalCleanupRef.current === forceCleanup) {
          activeVerticalCleanupRef.current = null;
        }
        if (persist) {
          onChangeVideoHeight(latestHeight, true);
        }
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== activePointerId) return;
        cleanup(true);
      };
      const handlePointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== activePointerId) return;
        cleanup(true);
      };
      const handleLostCapture = (lostEvent: PointerEvent) => {
        if (lostEvent.pointerId !== activePointerId) return;
        cleanup(true);
      };
      const forceCleanup = () => cleanup(false);

      activeVerticalCleanupRef.current = forceCleanup;
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerCancel);
      handleEl.addEventListener('lostpointercapture', handleLostCapture);
    },
    [videoHeight, onChangeVideoHeight]
  );

  const handleVideoResizeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!onChangeVideoHeight) return;
      const step = event.shiftKey ? EVAL_LAYOUT_KEYBOARD_LARGE_STEP : EVAL_LAYOUT_KEYBOARD_STEP;
      const containerHeight = paneRef.current?.clientHeight;
      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault();
          onChangeVideoHeight(clampEvalVideoHeight(videoHeight - step, containerHeight), true);
          break;
        case 'ArrowDown':
          event.preventDefault();
          onChangeVideoHeight(clampEvalVideoHeight(videoHeight + step, containerHeight), true);
          break;
        case 'Home':
          event.preventDefault();
          onChangeVideoHeight(MIN_EVAL_VIDEO_HEIGHT, true);
          break;
        case 'End':
          event.preventDefault();
          onChangeVideoHeight(
            clampEvalVideoHeight(MAX_EVAL_VIDEO_HEIGHT, containerHeight),
            true
          );
          break;
        case 'Enter':
        case '0':
          event.preventDefault();
          onResetVideoHeight?.();
          break;
      }
    },
    [videoHeight, onChangeVideoHeight, onResetVideoHeight]
  );

  const isRunning = status === 'uploading' || status === 'evaluating';
  const isEligible = compiled.eligibility.status === 'eligible';

  // Determine cloud cache status from live cache OR active historical run
  const nowMs = Date.now();
  const effectiveCacheUri = activeVideoCache?.uri ?? activeRun?.videoMeta.geminiFileUri;
  const effectiveExpiresAt =
    activeVideoCache?.expiresAtMs ?? activeRun?.videoMeta.geminiFileExpiresAtMs ?? 0;
  const hasValidCloudCache = Boolean(
    effectiveCacheUri && effectiveExpiresAt > nowMs + 60_000
  );
  const cacheHoursLeft = hasValidCloudCache
    ? Math.max(0.1, (effectiveExpiresAt - nowMs) / (60 * 60 * 1000))
    : 0;

  const canRun =
    isEligible &&
    hasApiKey &&
    compiled.activeCount > 0 &&
    !isRunning &&
    (Boolean(videoFile) || hasValidCloudCache);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) {
      return;
    }
    onSelectVideoFile(file);
  };

  const passPct =
    activeRun && activeRun.report.counts.passRate !== null
      ? Math.round(activeRun.report.counts.passRate * 100)
      : null;

  const totalTokens =
    typeof activeRun?.usage?.total_tokens === 'number'
      ? activeRun.usage.total_tokens
      : typeof activeRun?.usage?.totalTokens === 'number'
        ? activeRun.usage.totalTokens
        : typeof activeRun?.usage?.total_input_tokens === 'number'
          ? activeRun.usage.total_input_tokens
          : 0;

  const isCrossScriptRecent =
    historyRuns.length === 0 && Boolean(allHistoryRuns && allHistoryRuns.length > 0);
  const recentHistoryList = (
    historyRuns.length > 0 ? historyRuns : allHistoryRuns ?? []
  ).slice(0, 5);
  const totalSavedCount = allHistoryRuns ? allHistoryRuns.length : historyRuns.length;

  const paneStyle = {
    '--eval-sidebar-width': `${sidebarWidth}px`,
    '--eval-video-height': `${videoHeight}px`,
  } as CSSProperties;

  return (
    <div
      ref={paneRef}
      style={paneStyle}
      className={`${UI_TOKENS.layout.leftPanelBase} w-full lg:w-[var(--eval-sidebar-width)] lg:shrink-0 border-b lg:border-b-0 lg:border-r lg:h-full overflow-y-auto lg:overflow-hidden flex flex-col`}
    >
      {/* Pinned Header: Descriptive Title, Subtitle & AI Settings Shortcut */}
      <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-2.5 shrink-0">
        <div className="min-w-0">
          <h1 className="text-[13.5px] font-bold tracking-tight text-text-main leading-snug truncate">
            {labels.studioTitle}
          </h1>
          <p className="text-[11px] text-text-muted leading-snug truncate">
            {labels.studioSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAiSettings}
          title={
            hasApiKey && activeKeyLabel
              ? labels.apiKey.settingsButtonTitleConfigured(activeKeyLabel)
              : labels.apiKey.settingsButtonTitleMissing
          }
          className={UI_TOKENS.button.compactPill}
        >
          <KeyRound
            className={`h-3 w-3 shrink-0 ${hasApiKey ? 'text-violet-500' : 'text-amber-500'}`}
          />
          <span>{labels.apiKey.settingsButton}</span>
          {hasApiKey && activeKeyLabel && (
            <span className="max-w-[90px] truncate rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
              {activeKeyLabel}
            </span>
          )}
        </button>
      </div>

      {/* Pinned & Vertically Adjustable Video Clip Area */}
      <section className="px-4 pt-3 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className={UI_TOKENS.layout.sectionTitleMini}>
            {labels.video.sectionTitle}
          </span>
          {videoFile && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[11px] font-semibold text-text-muted hover:text-text-main cursor-pointer"
              >
                {labels.video.replaceButton}
              </button>
              <span className="text-border-main">·</span>
              <button
                type="button"
                onClick={onClearVideoFile}
                aria-label={labels.video.clearButton}
                className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
              >
                {labels.video.clearButton}
              </button>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,.mp4,.webm,.mov,.m4v"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        {videoObjectUrl && videoFile ? (
          <div className="h-[var(--eval-video-height)] rounded-2xl border border-border-main bg-app p-2 flex flex-col gap-1.5 overflow-hidden">
            <video
              ref={videoRef}
              src={videoObjectUrl}
              controls
              playsInline
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                onLoadedVideoDuration(Number.isFinite(dur) && dur > 0 ? dur : null);
              }}
              className="flex-1 min-h-0 w-full rounded-xl bg-black object-contain"
            />
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-text-muted">
              <span className="inline-flex items-center gap-1.5 truncate font-medium text-text-main max-w-[200px]">
                <Film className="h-3.5 w-3.5 text-violet-500 shrink-0" />
                <span className="truncate">{videoFile.name}</span>
              </span>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span>{formatFileSize(videoFile.size)}</span>
                <span
                  className={`rounded px-1.5 py-0.5 ${
                    hasValidCloudCache
                      ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                      : 'bg-surface-muted text-text-faint'
                  }`}
                >
                  {hasValidCloudCache
                    ? labels.video.cachedBadge(cacheHoursLeft)
                    : labels.video.willUploadBadge}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`h-[var(--eval-video-height)] rounded-2xl border-2 border-dashed px-4 py-3 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-1.5 overflow-hidden ${
              isDragging
                ? 'border-violet-500 bg-violet-500/10'
                : 'border-border-main bg-surface-subtle hover:bg-surface-muted/60'
            }`}
          >
            <Upload className="h-5 w-5 text-text-faint shrink-0" />
            <div className="space-y-0.5 max-w-xs">
              <p className="text-xs font-bold text-text-main">
                {activeRun ? labels.video.remountPrompt : labels.video.dropzoneTitle}
              </p>
              <p className="text-[11px] text-text-muted leading-snug line-clamp-2">
                {activeRun
                  ? labels.video.historicalClipNotice
                  : labels.video.dropzoneSubtitle}
              </p>
            </div>
            {activeRun && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono text-text-muted">
                <span className="truncate max-w-[140px]">{activeRun.videoMeta.fileName}</span>
                <span>·</span>
                <span>{formatFileSize(activeRun.videoMeta.sizeBytes)}</span>
                <span
                  className={`rounded px-1.5 py-0.5 ${
                    hasValidCloudCache
                      ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                      : 'bg-surface-muted text-text-faint'
                  }`}
                >
                  {hasValidCloudCache
                    ? labels.video.cachedBadge(cacheHoursLeft)
                    : labels.video.cachedExpiredBadge}
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Vertical Resize Handle between Video Clip and Controls/Scorecards */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={labels.layout.resizeVideoAria}
        aria-valuemin={MIN_EVAL_VIDEO_HEIGHT}
        aria-valuemax={MAX_EVAL_VIDEO_HEIGHT}
        aria-valuenow={videoHeight}
        title={labels.layout.resizeVideoTitle}
        tabIndex={0}
        onPointerDown={handleVideoResizePointerDown}
        onDoubleClick={() => onResetVideoHeight?.()}
        onKeyDown={handleVideoResizeKeyDown}
        className="group/vsplit relative h-3.5 px-4 flex items-center justify-center cursor-row-resize select-none touch-none focus:outline-none shrink-0"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none h-1 w-10 rounded-full transition-colors ${
            isResizingVideo
              ? 'bg-violet-500/80'
              : 'bg-border-main group-hover/vsplit:bg-violet-500/55 group-focus-visible/vsplit:bg-violet-500/75'
          }`}
        />
      </div>

      {/* Scrollable Lower Region: Guards, Compact Run Controls & Scorecards */}
      <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto auteur-pane-scroll px-4 pb-4 space-y-3">
        {/* Script Eligibility Notice */}
        {!isEligible && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-text-main">
                  {compiled.eligibility.status === 'audio_only'
                    ? labels.eligibility.audioOnlyTitle
                    : labels.eligibility.emptyTitle}
                </p>
                <p className="text-[11px] leading-relaxed text-text-muted">
                  {compiled.eligibility.status === 'audio_only'
                    ? labels.eligibility.audioOnlyBody
                    : labels.eligibility.emptyBody}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSwitchToLive}
              className={UI_TOKENS.button.actionPill}
            >
              {labels.eligibility.goToLive}
            </button>
          </div>
        )}

        {/* API Key Prompt */}
        {!hasApiKey && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2.5">
            <p className="text-[11px] text-text-body leading-snug">{labels.apiKey.missingBanner}</p>
            <button
              type="button"
              onClick={onOpenAiSettings}
              className={UI_TOKENS.button.compactPill}
            >
              <KeyRound className="h-3 w-3 text-violet-500" />
              <span>{labels.apiKey.configureButton}</span>
            </button>
          </div>
        )}

        {/* Compact Run Controls Bar */}
        <section className="rounded-2xl border border-border-main bg-surface-subtle/60 p-3 space-y-2.5">
          {/* Compact Video Resolution + Mute Audio Toggle Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              title={labels.controls.resolutionTitle}
              className="inline-flex items-center gap-1.5"
            >
              <span className="text-[11px] font-semibold text-text-muted">
                {labels.controls.resolutionLabel}
              </span>
              <div className="inline-flex items-center rounded-lg border border-border-main bg-surface-muted p-0.5 shadow-2xs">
                {(
                  [
                    {id: 'low', text: labels.controls.resolutionLow},
                    {id: 'medium', text: labels.controls.resolutionMedium},
                    {id: 'high', text: labels.controls.resolutionHigh},
                  ] as const
                ).map((opt) => {
                  const active = prefs.resolution === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetResolution(opt.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-surface font-semibold text-text-main shadow-xs'
                          : 'font-medium text-text-muted hover:text-text-main'
                      }`}
                    >
                      {opt.text}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={prefs.muteAudio}
              onClick={() => onSetMuteAudio(!prefs.muteAudio)}
              title={labels.controls.muteAudioHint}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                prefs.muteAudio
                  ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : 'border-border-main bg-surface text-text-muted hover:text-text-main hover:bg-surface-subtle'
              }`}
            >
              <VolumeX className="h-3 w-3 shrink-0" />
              <span>
                {prefs.muteAudio ? labels.controls.audioMutedChip : labels.controls.muteAudioChip}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              data-native-undo="true"
              aria-label={labels.controls.takeLabelLabel}
              value={takeLabel}
              onChange={(e) => onChangeTakeLabel(e.target.value)}
              placeholder={labels.controls.takeLabelPlaceholder}
              className="flex-1 min-w-0 rounded-xl border border-border-main bg-surface px-3 py-1.5 text-xs text-text-main placeholder:text-text-faint focus:outline-none focus:ring-1 focus:ring-border-main"
            />
            {onOpenBrief && (
              <button
                type="button"
                onClick={onOpenBrief}
                title={
                  briefIsActive
                    ? labels.brief.buttonTitleActive
                    : briefHasContent
                      ? labels.brief.buttonTitlePaused
                      : labels.brief.buttonTitleEmpty
                }
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  briefIsActive
                    ? 'border-violet-500/40 bg-violet-500/12 text-violet-700 dark:text-violet-300'
                    : briefHasContent
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-border-main bg-surface text-text-muted hover:text-text-main hover:bg-surface-subtle'
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {briefIsActive
                    ? briefRefCount > 0
                      ? labels.brief.buttonWithCount(briefRefCount)
                      : labels.brief.buttonLabel
                    : briefHasContent
                      ? labels.brief.buttonPaused
                      : labels.brief.buttonLabel}
                </span>
                {briefIsActive && briefRefCount === 0 && (
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <>
                <button
                  type="button"
                  disabled
                  className={`${UI_TOKENS.button.primary} !py-1.5 flex-1 inline-flex items-center justify-center gap-2 opacity-80`}
                >
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {stage === 'uploading'
                      ? labels.controls.runUploading
                      : labels.controls.runEvaluating(compiled.activeCount)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onCancelEval}
                  className={`${UI_TOKENS.button.secondary} !py-1.5`}
                >
                  {labels.controls.cancelButton}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!canRun}
                onClick={onRunEval}
                className={`${UI_TOKENS.button.primary} !py-1.5 flex-1 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed`}
              >
                <Play className="h-3.5 w-3.5" />
                <span>{labels.controls.runButton}</span>
              </button>
            )}
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span className="break-words">{errorMessage}</span>
            </div>
          )}

          {/* Utility Row */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border-subtle">
            <button
              type="button"
              onClick={onOpenHistory}
              className={UI_TOKENS.button.compactPill}
            >
              <History className="h-3 w-3 text-text-muted" />
              <span>{labels.controls.historyButton(historyRuns.length)}</span>
            </button>
            <button
              type="button"
              onClick={onOpenTrace}
              className={UI_TOKENS.button.compactPill}
            >
              <FileCode2 className="h-3 w-3 text-text-muted" />
              <span>{labels.controls.traceButton}</span>
            </button>
            {activeRun && (
              <button
                type="button"
                onClick={onExportRunJson}
                className={UI_TOKENS.button.compactPill}
              >
                <Download className="h-3 w-3 text-text-muted" />
                <span>{labels.controls.exportJsonButton}</span>
              </button>
            )}
          </div>

          {historyRuns.length > 1 && activeRun && (
            <label className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold text-text-muted shrink-0">
                {labels.controls.baselineSelectLabel}
              </span>
              <select
                data-native-undo="true"
                value={prefs.baselineRunId ?? ''}
                onChange={(e) => onChangeBaselineRunId(e.target.value || null)}
                className="flex-1 min-w-0 rounded-lg border border-border-main bg-surface px-2 py-1 text-[11px] text-text-main focus:outline-none"
              >
                <option value="">{labels.controls.baselineNoneOption}</option>
                {historyRuns
                  .filter((r) => r.id !== activeRun.id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {labels.controls.baselineOptionLabel(
                        r.takeLabel || 'Take',
                        r.videoMeta.fileName,
                        new Date(r.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      )}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </section>

        {/* Active Run Receipt */}
        {activeRun && (
          <div className="space-y-2.5">
            {/* Off-Script / Wrong-Clip Gate Warning */}
            {activeRun.report.sceneMatch && activeRun.report.sceneMatch.band !== 'pass' && (
              <section
                role="status"
                className={`rounded-2xl border p-3.5 space-y-1 ${
                  activeRun.report.sceneMatch.band === 'fail'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {activeRun.report.sceneMatch.band === 'fail'
                        ? labels.sceneMatch.offScriptTitle
                        : labels.sceneMatch.weakTitle}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] font-bold">
                    {`${Math.round(activeRun.report.sceneMatch.noul * 100)}%`}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-90">
                  {activeRun.report.sceneMatch.band === 'fail'
                    ? labels.sceneMatch.offScriptBody(
                        Math.round(activeRun.report.sceneMatch.noul * 100)
                      )
                    : labels.sceneMatch.weakBody(
                        Math.round(activeRun.report.sceneMatch.noul * 100)
                      )}
                </p>
              </section>
            )}

            {/* Compact Run Receipt Card */}
            <section className="rounded-2xl border border-border-main bg-surface p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-text-main truncate max-w-[150px]">
                    {activeRun.takeLabel || 'Active Run'}
                  </span>
                  {activeRun.report.sceneMatch?.band === 'pass' && (
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {labels.summary.sceneMatchPassBadge(
                        Math.round(activeRun.report.sceneMatch.noul * 100)
                      )}
                    </span>
                  )}
                  {activeRun.trace?.hasBriefContext && (
                    <span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                      {labels.brief.receiptBadge(activeRun.trace.briefMediaCount ?? 0)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  {(() => {
                    const passDelta = formatDeltaBadge(
                      deltaSummary?.passRateDelta !== null &&
                        deltaSummary?.passRateDelta !== undefined
                        ? deltaSummary.passRateDelta * 100
                        : undefined,
                      0
                    );
                    return passDelta ? (
                      <span className={`font-bold ${passDelta.className}`}>
                        {`${passDelta.text}%`}
                      </span>
                    ) : null;
                  })()}
                  {passPct !== null && (
                    <span className="font-semibold text-text-muted">
                      {labels.summary.passRateLabel(
                        activeRun.report.counts.passed,
                        activeRun.report.counts.totalActiveNoul,
                        passPct
                      )}
                    </span>
                  )}
                </div>
              </div>

              <div
                title={activeRun.videoMeta.fileName}
                className="flex items-center justify-between gap-2 text-[10.5px] text-text-muted"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Film className="h-3 w-3 text-violet-500 shrink-0" />
                  <span className="truncate font-mono text-text-body">
                    {activeRun.videoMeta.fileName}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[10px] text-text-faint tabular-nums">
                  {`${formatFileSize(activeRun.videoMeta.sizeBytes)} · ${formatRunTimestamp(activeRun.createdAt)}`}
                </span>
              </div>

              <div className="pt-1.5 border-t border-border-subtle flex items-center gap-1.5 text-[10px] font-mono text-text-faint">
                <Clock className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {labels.summary.telemetryLine(
                    activeRun.trace?.totalQuestions ?? activeRun.report.counts.totalActiveNoul,
                    activeRun.durationMs,
                    totalTokens,
                    activeRun.costText,
                    activeRun.resolution
                  )}
                </span>
              </div>
            </section>
          </div>
        )}

        {/* Recent History Quick Switcher */}
        {recentHistoryList.length > 0 && (
          <section className="rounded-2xl border border-border-main bg-surface p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <History className="h-3.5 w-3.5 text-text-faint shrink-0" />
                <h2 className={`${UI_TOKENS.layout.sectionTitleMini} truncate`}>
                  {isCrossScriptRecent
                    ? labels.controls.recentHistoryCrossScriptTitle
                    : labels.controls.recentHistoryTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-[10.5px] font-semibold text-text-muted hover:text-text-main cursor-pointer shrink-0"
              >
                {labels.controls.recentHistoryAllLink(totalSavedCount)}
              </button>
            </div>

            <div className="space-y-1.5">
              {recentHistoryList.map((run) => {
                const isActive = activeRun?.id === run.id;
                const isBaseline = baselineRun?.id === run.id;
                const runPassPct =
                  run.report.counts.passRate !== null
                    ? Math.round(run.report.counts.passRate * 100)
                    : null;
                const runPassBand =
                  run.report.counts.passRate === null
                    ? null
                    : run.report.counts.passRate >= 0.7
                      ? 'pass'
                      : run.report.counts.passRate >= 0.4
                        ? 'partial'
                        : 'fail';
                const overallScore = run.report.scorecards.find(
                  (s) => s.key === 'score_overall_adherence'
                );

                return (
                  <button
                    key={run.id}
                    type="button"
                    disabled={!onSelectRun}
                    onClick={() => onSelectRun?.(run.id)}
                    title={`${run.takeLabel || 'Take'} — ${run.videoMeta.fileName}`}
                    className={`w-full rounded-xl border px-2.5 py-2 text-left transition-colors space-y-1 ${
                      isActive
                        ? 'border-violet-500/50 bg-violet-500/8'
                        : 'border-border-subtle bg-surface-subtle/50 hover:bg-surface-subtle'
                    } ${onSelectRun ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {run.pinned && (
                          <Pin className="h-3 w-3 text-amber-500 shrink-0" />
                        )}
                        <span className="text-[11px] font-bold text-text-main truncate">
                          {run.takeLabel || 'Take'}
                        </span>
                        {isActive && (
                          <span className="rounded bg-violet-500/15 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 shrink-0">
                            {labels.controls.recentHistoryActiveBadge}
                          </span>
                        )}
                        {isBaseline && (
                          <span className="rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 shrink-0">
                            {labels.controls.recentHistoryBaselineBadge}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 font-mono text-[10px] shrink-0">
                        {overallScore && (
                          <span className="text-text-muted tabular-nums">
                            {`${overallScore.score.toFixed(1)}/3`}
                          </span>
                        )}
                        {runPassPct !== null && (
                          <span
                            className={`rounded border px-1.5 py-0.5 font-bold tabular-nums ${getBandBadgeClasses(
                              runPassBand
                            )}`}
                          >
                            {`${runPassPct}%`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px] text-text-muted">
                      <span className="inline-flex items-center gap-1 min-w-0 font-mono">
                        <Film className="h-2.5 w-2.5 text-text-faint shrink-0" />
                        <span className="truncate">{run.videoMeta.fileName}</span>
                        {isCrossScriptRecent && (
                          <span className="text-text-faint truncate">
                            {`· ${run.scriptTitleSnapshot}`}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono text-[9.5px] text-text-faint tabular-nums">
                        {`${run.resolution} · ${formatRunTimestamp(run.createdAt)}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
