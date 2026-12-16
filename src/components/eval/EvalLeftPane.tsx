import {useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  Film,
  History,
  KeyRound,
  Loader2,
  Play,
  Trash2,
  Upload,
  VolumeX,
} from 'lucide-react';
import type {CompiledCinemaEval, EvalDeltaSummary} from '../../core/index.ts';
import type {EvalResolution, EvalRunStage, EvalVideoCacheInfo} from '../../services/geminiEval.ts';
import type {EvalHistoryRecord} from '../../ui/evalHistory.ts';
import type {ScriptEvalPrefs} from '../../ui/evalPrefs.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import type {EvalRunStatus} from '../../ui/useEvalSession.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {formatDeltaBadge, getScoreBarClasses} from './evalStyles.ts';

interface EvalLeftPaneProps {
  compiled: CompiledCinemaEval;
  prefs: ScriptEvalPrefs;
  hasApiKey: boolean;
  activeKeyLabel: string | null;
  onOpenAiSettings: () => void;
  onSwitchToLive: () => void;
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
  activeRun: EvalHistoryRecord | null;
  baselineRun: EvalHistoryRecord | null;
  deltaSummary: EvalDeltaSummary | null;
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

export function EvalLeftPane({
  compiled,
  prefs,
  hasApiKey,
  activeKeyLabel,
  onOpenAiSettings,
  onSwitchToLive,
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
  activeRun,
  deltaSummary,
  onChangeBaselineRunId,
  onOpenHistory,
  onOpenTrace,
  onExportRunJson,
}: EvalLeftPaneProps) {
  const labels = UI_LABELS.eval;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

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

  return (
    <div
      className={`${UI_TOKENS.layout.leftPanelBase} w-full lg:w-[38%] lg:min-w-[340px] lg:max-w-[480px] border-b lg:border-b-0 lg:border-r h-full overflow-y-auto auteur-pane-scroll`}
    >
      <div className="p-4 space-y-4">
        {/* Title, Subtitle & AI Settings Shortcut */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-text-main">{labels.studioTitle}</h1>
            <p className="text-[11px] text-text-muted">{labels.studioSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onOpenAiSettings}
            title={
              hasApiKey && activeKeyLabel
                ? labels.apiKey.settingsButtonTitleConfigured(activeKeyLabel)
                : labels.apiKey.settingsButtonTitleMissing
            }
            className={UI_TOKENS.button.actionPill}
          >
            <KeyRound
              className={`h-3.5 w-3.5 shrink-0 ${hasApiKey ? 'text-violet-500' : 'text-amber-500'}`}
            />
            <span>{labels.apiKey.settingsButton}</span>
            {hasApiKey && activeKeyLabel && (
              <span className="max-w-[90px] truncate rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                {activeKeyLabel}
              </span>
            )}
          </button>
        </div>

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
              className={UI_TOKENS.button.actionPill}
            >
              <KeyRound className="h-3.5 w-3.5 text-violet-500" />
              <span>{labels.apiKey.configureButton}</span>
            </button>
          </div>
        )}

        {/* Video Clip Dropzone / Player */}
        <section className="space-y-2">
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
            <div className="rounded-2xl border border-border-main bg-app overflow-hidden space-y-2 p-2">
              <video
                ref={videoRef}
                src={videoObjectUrl}
                controls
                playsInline
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  onLoadedVideoDuration(Number.isFinite(dur) && dur > 0 ? dur : null);
                }}
                className="w-full max-h-56 rounded-xl bg-black object-contain"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-text-muted">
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
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer space-y-2 ${
                isDragging
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-border-main bg-surface-subtle hover:bg-surface-muted/60'
              }`}
            >
              <Upload className="h-6 w-6 mx-auto text-text-faint" />
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-text-main">
                  {activeRun ? labels.video.remountPrompt : labels.video.dropzoneTitle}
                </p>
                <p className="text-[11px] text-text-muted leading-snug">
                  {activeRun
                    ? labels.video.historicalClipNotice
                    : labels.video.dropzoneSubtitle}
                </p>
              </div>
              {activeRun && (
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-[10px] font-mono text-text-muted">
                  <span>{activeRun.videoMeta.fileName}</span>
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

        {/* Run Controls Bar */}
        <section className="rounded-2xl border border-border-main bg-surface-subtle/60 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-text-muted">
              {labels.controls.resolutionLabel}
            </span>
            <div className={UI_TOKENS.button.segmentedGroup}>
              {(
                [
                  {id: 'low', text: labels.controls.resolutionLow},
                  {id: 'medium', text: labels.controls.resolutionMedium},
                  {id: 'high', text: labels.controls.resolutionHigh},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetResolution(opt.id)}
                  className={
                    prefs.resolution === opt.id
                      ? UI_TOKENS.button.segmentedCompactItemActive
                      : UI_TOKENS.button.segmentedCompactItem
                  }
                >
                  {opt.text}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-text-main">
                <VolumeX className="h-3.5 w-3.5 text-text-muted" />
                <span>{labels.controls.muteAudioLabel}</span>
              </div>
              <p className="text-[10px] text-text-faint">{labels.controls.muteAudioHint}</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.muteAudio}
              onChange={(e) => onSetMuteAudio(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-500 cursor-pointer shrink-0"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-text-muted">
              {labels.controls.takeLabelLabel}
            </span>
            <input
              type="text"
              data-native-undo="true"
              value={takeLabel}
              onChange={(e) => onChangeTakeLabel(e.target.value)}
              placeholder={labels.controls.takeLabelPlaceholder}
              className="w-full rounded-xl border border-border-main bg-surface px-3 py-1.5 text-xs text-text-main placeholder:text-text-faint focus:outline-none focus:ring-1 focus:ring-border-main"
            />
          </label>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <>
                <button
                  type="button"
                  disabled
                  className={`${UI_TOKENS.button.primary} flex-1 inline-flex items-center justify-center gap-2 opacity-80`}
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
                  className={UI_TOKENS.button.secondary}
                >
                  {labels.controls.cancelButton}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!canRun}
                onClick={onRunEval}
                className={`${UI_TOKENS.button.primary} flex-1 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed`}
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
              className={UI_TOKENS.button.actionPill}
            >
              <History className="h-3.5 w-3.5 text-text-muted" />
              <span>{labels.controls.historyButton(historyRuns.length)}</span>
            </button>
            <button
              type="button"
              onClick={onOpenTrace}
              className={UI_TOKENS.button.actionPill}
            >
              <FileCode2 className="h-3.5 w-3.5 text-text-muted" />
              <span>{labels.controls.traceButton}</span>
            </button>
            {activeRun && (
              <button
                type="button"
                onClick={onExportRunJson}
                className={UI_TOKENS.button.actionPill}
              >
                <Download className="h-3.5 w-3.5 text-text-muted" />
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
                      {`${r.takeLabel || 'Take'} (${new Date(r.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })})`}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </section>

        {/* Active Run Summary Cards */}
        {activeRun && (
          <div className="space-y-3">
            {/* Primary Failure Mode */}
            {activeRun.report.primaryFailureMode && (
              <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={UI_TOKENS.layout.sectionTitleMini}>
                    {labels.summary.failureModeTitle}
                  </span>
                  <span className="font-mono text-[10px] text-text-faint">
                    {labels.summary.confidenceLabel(
                      Math.round(activeRun.report.primaryFailureMode.confidence * 100)
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {activeRun.report.primaryFailureMode.choice === 'no_major_failure' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Trash2 className="h-4 w-4 text-rose-500 shrink-0 hidden" />
                  )}
                  <span className="rounded-lg bg-surface-muted px-2 py-0.5 font-mono text-xs font-bold text-text-main">
                    {activeRun.report.primaryFailureMode.choice}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-text-muted">
                  {activeRun.report.primaryFailureMode.choiceDescription}
                </p>
              </section>
            )}

            {/* 5 Adherence Scorecards */}
            <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={UI_TOKENS.layout.sectionTitleMini}>
                  {labels.summary.scorecardsTitle}
                </span>
                {passPct !== null && (
                  <span className="font-mono text-[10px] font-semibold text-text-muted">
                    {labels.summary.passRateLabel(
                      activeRun.report.counts.passed,
                      activeRun.report.counts.totalActiveNoul,
                      passPct
                    )}
                  </span>
                )}
              </div>

              {activeRun.report.scorecards.length === 0 ? (
                <p className="text-xs text-text-faint">{labels.summary.noScorecards}</p>
              ) : (
                <div className="space-y-2.5">
                  {activeRun.report.scorecards.map((sc) => {
                    const pct = sc.maxScore > 0 ? Math.min(100, (sc.score / sc.maxScore) * 100) : 0;
                    const delta = formatDeltaBadge(deltaSummary?.scoreDeltas[sc.key]);
                    return (
                      <div key={sc.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-text-main">{sc.label}</span>
                          <div className="flex items-center gap-1.5 font-mono">
                            {delta && (
                              <span className={`text-[10px] font-bold ${delta.className}`}>
                                {delta.text}
                              </span>
                            )}
                            <span className="font-bold text-text-main">
                              {`${sc.score.toFixed(2)} / ${sc.maxScore}`}
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${getScoreBarClasses(
                              sc.score,
                              sc.maxScore
                            )}`}
                            style={{width: `${pct}%`}}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Compact Telemetry Footer */}
              <div className="pt-2 border-t border-border-subtle flex items-center gap-1.5 text-[10px] font-mono text-text-faint">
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
      </div>
    </div>
  );
}
