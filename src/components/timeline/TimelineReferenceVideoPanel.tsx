import {memo, useCallback, useEffect, useRef, useState} from 'react';
import {
  Check,
  Film,
  Replace,
  SlidersHorizontal,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  formatTimelineClock,
  type TimelineReferenceMedia,
} from '../../ui/timeline/index.ts';

export interface TimelineReferenceVideoPanelProps {
  media: TimelineReferenceMedia | null;
  currentTimeSec: number;
  isPlaying: boolean;
  playbackRate: number;
  timelineDurationSec: number;
  isStandalone?: boolean;
  widthPx?: number | null;
  onLoadLocalFile: (file: File) => void;
  onDurationDetected: (durationSec: number) => void;
  onRemoveMedia: () => void;
  onMatchDuration: (durationSec: number) => void;
  onTogglePlay: () => void;
  onClose: () => void;
}

const VIDEO_FILE_EXTENSIONS = /\.(mp4|webm|mov|m4v|ogv)$/i;

function isSupportedVideoFile(file: File): boolean {
  if (file.type && file.type.startsWith('video/')) return true;
  return VIDEO_FILE_EXTENSIONS.test(file.name);
}

export const TimelineReferenceVideoPanel = memo(function TimelineReferenceVideoPanel({
  media,
  currentTimeSec,
  isPlaying,
  playbackRate,
  timelineDurationSec,
  isStandalone = false,
  widthPx = null,
  onLoadLocalFile,
  onDurationDetected,
  onRemoveMedia,
  onMatchDuration,
  onTogglePlay,
  onClose,
}: TimelineReferenceVideoPanelProps) {
  const labels = UI_LABELS.timeline;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragOver, setIsDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [isVideoOnly, setIsVideoOnly] = useState(false);

  const handleSelectedFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      if (!isSupportedVideoFile(file)) {
        setErrorMsg(labels.videoErrorUnsupported);
        return;
      }
      setErrorMsg(null);
      onLoadLocalFile(file);
    },
    [labels.videoErrorUnsupported, onLoadLocalFile]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    handleSelectedFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    handleSelectedFile(file);
  };

  // Sync volume & mute to native <video> element
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
    video.volume = Math.max(0, Math.min(1, volume));
  }, [isMuted, media, volume]);

  // Sync play/pause, playbackRate, and playhead time with Timeline transport
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !media) return;

    if (video.playbackRate !== playbackRate) {
      video.playbackRate = playbackRate;
    }

    const hasDuration = Number.isFinite(video.duration) && video.duration > 0;
    const clampedTarget = hasDuration
      ? Math.max(0, Math.min(currentTimeSec, video.duration))
      : Math.max(0, currentTimeSec);

    if (isPlaying) {
      if (hasDuration && currentTimeSec >= video.duration) {
        if (!video.paused) video.pause();
        return;
      }
      if (Math.abs(video.currentTime - clampedTarget) > 0.28) {
        video.currentTime = clampedTarget;
      }
      if (video.paused) {
        void video.play().catch(() => {
          // Browser autoplay/gesture guards fail silently when unmuted without gesture
        });
      }
    } else {
      if (!video.paused) {
        video.pause();
      }
      if (Math.abs(video.currentTime - clampedTarget) > 0.04) {
        video.currentTime = clampedTarget;
      }
    }
  }, [currentTimeSec, isPlaying, media, playbackRate]);

  const detectedDuration = media?.durationSec ?? null;
  const isDurationMatched =
    detectedDuration !== null &&
    detectedDuration > 0 &&
    Math.abs(timelineDurationSec - detectedDuration) < 0.15;

  return (
    <aside
      aria-label={labels.videoPanelHeading}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={
        !isStandalone && widthPx !== null
          ? {width: widthPx, maxWidth: 'min(50vw, calc(100% - 240px))'}
          : undefined
      }
      className={`${
        isStandalone
          ? 'flex-1 min-w-0'
          : widthPx !== null
            ? 'shrink-0'
            : 'w-[320px] xl:w-[380px] shrink-0'
      } border-t border-border-main bg-surface flex flex-col min-h-0 transition-colors ${
        isDragOver ? 'ring-2 ring-inset ring-emerald-500/60 bg-emerald-500/5' : ''
      }`}
    >
      {/* Header Bar */}
      <div className="h-8 shrink-0 border-b border-border-subtle px-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Film className="h-3.5 w-3.5 text-text-muted shrink-0" />
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-text-main truncate">
            {labels.videoPanelHeading}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {media && (
            <button
              type="button"
              onClick={() => setIsVideoOnly((v) => !v)}
              aria-pressed={!isVideoOnly}
              aria-label={
                isVideoOnly ? labels.videoShowDetailsAria : labels.videoHideDetailsAria
              }
              title={isVideoOnly ? labels.videoShowDetailsTitle : labels.videoOnlyTitle}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                !isVideoOnly
                  ? 'border-border-main bg-surface-muted text-text-main shadow-2xs'
                  : 'border-transparent text-text-muted hover:text-text-main hover:bg-surface-subtle'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={labels.videoPanelCloseAria}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-text-muted hover:text-text-main hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Body */}
      <div
        className={
          media && isVideoOnly
            ? 'flex-1 min-h-0 flex flex-col bg-black overflow-hidden'
            : 'flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-2.5 flex flex-col gap-2'
        }
      >
        {!media ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex-1 min-h-[120px] rounded-xl border border-dashed p-4 flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition-colors ${
              isDragOver
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-border-main bg-surface-subtle/50 hover:bg-surface-subtle hover:border-text-faint'
            }`}
          >
            <div className="h-8 w-8 rounded-full border border-border-main bg-surface flex items-center justify-center text-text-muted">
              <Upload className="h-3.5 w-3.5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-text-main">{labels.videoDropTitle}</p>
              <p className="text-[10.5px] leading-snug text-text-muted">
                {labels.videoDropSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="mt-0.5 inline-flex h-7 items-center gap-1.5 rounded-lg border border-border-main bg-surface px-3 text-[11px] font-semibold text-text-main shadow-2xs hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <Film className="h-3.5 w-3.5 text-text-muted" />
              <span>{labels.videoBrowseButton}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Synced Local Video Preview */}
            <div
              className={`flex-1 min-h-[120px] overflow-hidden bg-black flex items-center justify-center ${
                isVideoOnly ? '' : 'rounded-xl border border-border-main shadow-2xs'
              }`}
            >
              <video
                ref={videoRef}
                src={media.objectUrl}
                playsInline
                preload="auto"
                muted={isMuted}
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  if (Number.isFinite(dur) && dur > 0) {
                    onDurationDetected(dur);
                  }
                }}
                onClick={onTogglePlay}
                className="h-full w-full object-contain cursor-pointer"
              />
            </div>

            {!isVideoOnly && (
              <>
                {/* Metadata & Actions */}
                <div className="shrink-0 rounded-xl border border-border-subtle bg-surface-subtle/50 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  title={media.fileName}
                  className="text-[11.5px] font-semibold text-text-main truncate"
                >
                  {media.fileName}
                </span>
                {detectedDuration !== null && (
                  <span className="shrink-0 rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-text-muted border border-border-subtle">
                    {formatTimelineClock(detectedDuration)}
                  </span>
                )}
              </div>

              {/* Audio Mute & Volume */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? labels.videoUnmuteAria : labels.videoMuteAria}
                  title={isMuted ? labels.videoUnmuteAria : labels.videoMuteAria}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-muted hover:text-text-main transition-colors cursor-pointer"
                >
                  {isMuted || volume <= 0.01 ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={isMuted ? 0 : Math.round(volume * 100)}
                  aria-label={labels.videoVolumeAria}
                  data-native-undo="true"
                  onChange={(e) => {
                    const nextVol = Number(e.target.value) / 100;
                    setVolume(nextVol);
                    if (nextVol > 0 && isMuted) setIsMuted(false);
                  }}
                  className="flex-1 h-1.5 accent-emerald-600 dark:accent-emerald-400 cursor-pointer"
                />
              </div>

              {/* Match Duration + Replace + Remove */}
              <div className="flex items-center justify-between gap-1.5 border-t border-border-subtle pt-2">
                {detectedDuration !== null && detectedDuration > 0 ? (
                  isDurationMatched ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-2 py-1 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Check className="h-3 w-3 shrink-0" />
                      <span>{labels.videoMatchedBadge}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onMatchDuration(detectedDuration)}
                      title={labels.videoMatchDurationTitle(detectedDuration)}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-border-main bg-surface px-2 text-[10.5px] font-semibold text-text-main hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      <span>{labels.videoMatchDuration(detectedDuration)}</span>
                    </button>
                  )
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-6 items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 text-[10.5px] font-medium text-text-muted hover:text-text-main hover:border-border-main transition-colors cursor-pointer"
                  >
                    <Replace className="h-3 w-3" />
                    <span>{labels.videoReplaceButton}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveMedia}
                    aria-label={labels.videoRemoveAria}
                    title={labels.videoRemoveTitle}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-muted hover:text-red-600 dark:hover:text-red-400 hover:border-border-main transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
              </>
            )}
          </>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-300"
          >
            {errorMsg}
          </p>
        )}

        {(!media || !isVideoOnly) && (
          <p className="text-[10.5px] leading-snug text-text-faint">{labels.videoSyncHint}</p>
        )}
      </div>
    </aside>
  );
});
