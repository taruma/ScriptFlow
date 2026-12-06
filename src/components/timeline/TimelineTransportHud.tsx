import {memo, useEffect, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  Columns2,
  Film,
  HelpCircle,
  Lock,
  PanelBottomClose,
  PanelBottomOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Scan,
  SlidersHorizontal,
  StretchHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {attachCaptureOutsideDismiss} from '../../ui/outsideDismiss.ts';
import {
  formatTimelineClock,
  playMetronomeClick,
  playStateCueChime,
  TIMELINE_DURATION_PRESETS,
  TIMELINE_ZOOM_MODES,
  type TimelineCardDensity,
  type TimelineMetronomeMode,
  type TimelineMetronomeSettings,
  type TimelineMetronomeTone,
  type TimelineModel,
  type TimelinePaceLevel,
  type TimelineSpacingMode,
  type TimelineZoomMode,
} from '../../ui/timeline/index.ts';

export type TimelinePlaybackRate = 0.5 | 1 | 1.5;

const SPEED_OPTIONS: readonly TimelinePlaybackRate[] = [0.5, 1, 1.5];
const METRONOME_OPTIONS: readonly TimelineMetronomeMode[] = ['off', '1s', '4/4'];
const METRONOME_TONES: readonly TimelineMetronomeTone[] = ['wood', 'click', 'soft'];

export interface TimelineTransportHudProps {
  model: TimelineModel;
  currentTimeSec: number;
  isPlaying: boolean;
  isLooping: boolean;
  playbackRate: TimelinePlaybackRate;
  zoomMode: TimelineZoomMode;
  cardDensity: TimelineCardDensity;
  metronome: TimelineMetronomeSettings;
  isOutlineOpen: boolean;
  isCarouselOpen: boolean;
  isVideoOpen: boolean;
  hasReferenceVideo: boolean;
  isDurationLockedByVideo?: boolean;
  onTogglePlay: () => void;
  onResetPlayhead: () => void;
  onToggleLoop: () => void;
  onChangePlaybackRate: (nextRate: TimelinePlaybackRate) => void;
  onChangeDuration: (nextDurationSec: number | null) => void;
  onChangeSpacingMode: (nextMode: TimelineSpacingMode) => void;
  onChangeZoomMode: (nextZoom: TimelineZoomMode) => void;
  onChangeCardDensity: (nextDensity: TimelineCardDensity) => void;
  onChangeMetronome: (patch: Partial<TimelineMetronomeSettings>) => void;
  onToggleOutline: () => void;
  onToggleCarousel: () => void;
  onToggleVideo: () => void;
  onResetView: () => void;
}

type OpenHudPopover =
  | 'spacingHelp'
  | 'paceHelp'
  | 'speedMenu'
  | 'durationMenu'
  | 'metronomeMenu'
  | 'viewMenu'
  | null;

function getPaceIndicatorStyle(level: TimelinePaceLevel): {
  dot: string;
  text: string;
} {
  switch (level) {
    case 'comfortable':
      return {
        dot: 'bg-emerald-500',
        text: 'text-emerald-700 dark:text-emerald-300',
      };
    case 'brisk':
      return {
        dot: 'bg-amber-500',
        text: 'text-amber-700 dark:text-amber-300',
      };
    case 'tight':
      return {
        dot: 'bg-red-500',
        text: 'text-red-700 dark:text-red-300',
      };
  }
}

function ZoomIcon({mode}: {mode: TimelineZoomMode}) {
  switch (mode) {
    case 'fit':
      return <Scan className="h-3 w-3 shrink-0" />;
    case 'normal':
      return <Columns2 className="h-3 w-3 shrink-0" />;
    case 'detail':
      return <StretchHorizontal className="h-3 w-3 shrink-0" />;
  }
}

export const TimelineTransportHud = memo(function TimelineTransportHud({
  model,
  currentTimeSec,
  isPlaying,
  isLooping,
  playbackRate,
  zoomMode,
  cardDensity,
  metronome,
  isOutlineOpen,
  isCarouselOpen,
  isVideoOpen,
  hasReferenceVideo,
  isDurationLockedByVideo = false,
  onTogglePlay,
  onResetPlayhead,
  onToggleLoop,
  onChangePlaybackRate,
  onChangeDuration,
  onChangeSpacingMode,
  onChangeZoomMode,
  onChangeCardDensity,
  onChangeMetronome,
  onToggleOutline,
  onToggleCarousel,
  onToggleVideo,
  onResetView,
}: TimelineTransportHudProps) {
  const labels = UI_LABELS.timeline;
  const [durationDraft, setDurationDraft] = useState<string>(() =>
    String(Math.round(model.totalDurationSec * 10) / 10)
  );
  const [openPopover, setOpenPopover] = useState<OpenHudPopover>(null);

  const spacingHelpRef = useRef<HTMLDivElement | null>(null);
  const paceHelpRef = useRef<HTMLDivElement | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);
  const durationMenuRef = useRef<HTMLDivElement | null>(null);
  const metronomeMenuRef = useRef<HTMLDivElement | null>(null);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDurationDraft(String(Math.round(model.totalDurationSec * 10) / 10));
  }, [model.totalDurationSec]);

  useEffect(() => {
    if (isDurationLockedByVideo && openPopover === 'durationMenu') {
      setOpenPopover(null);
    }
  }, [isDurationLockedByVideo, openPopover]);

  useEffect(() => {
    if (!openPopover || typeof document === 'undefined') return;
    const getActiveRef = () => {
      switch (openPopover) {
        case 'spacingHelp':
          return spacingHelpRef.current;
        case 'paceHelp':
          return paceHelpRef.current;
        case 'speedMenu':
          return speedMenuRef.current;
        case 'durationMenu':
          return durationMenuRef.current;
        case 'metronomeMenu':
          return metronomeMenuRef.current;
        case 'viewMenu':
          return viewMenuRef.current;
      }
    };
    return attachCaptureOutsideDismiss(document, getActiveRef, () =>
      setOpenPopover(null)
    );
  }, [openPopover]);

  const commitDurationDraft = () => {
    const parsed = Number.parseFloat(durationDraft);
    if (!Number.isFinite(parsed) || parsed < 0.5) {
      setDurationDraft(String(Math.round(model.totalDurationSec * 10) / 10));
      return;
    }
    const clamped = Math.min(3600, Math.max(0.5, Math.round(parsed * 10) / 10));
    setDurationDraft(String(clamped));
    onChangeDuration(clamped);
  };

  const baseClockLabel =
    model.clockMode === 'unscripted'
      ? model.spacingMode === 'natural'
        ? labels.clockModes.unscriptedNatural
        : model.spacingMode === 'audio'
          ? labels.clockModes.unscriptedAudio
          : labels.clockModes.unscriptedEven
      : labels.clockModes[model.clockMode];
  const clockModeText = `${baseClockLabel}${
    model.isScaledFromScript ? ` ${labels.clockModeScaledSuffix}` : ''
  }`;

  const paceText = labels.paceLabels[model.globalPace.level];
  const paceIndicator = getPaceIndicatorStyle(model.globalPace.level);
  const paceSummary = labels.globalPaceTooltip(
    model.globalPace.totalWords,
    model.globalPace.avgSecondsPerShot,
    model.globalPace.cutCount,
    model.globalPace.tightDialogueCount
  );

  return (
    <div className="relative z-30 shrink-0 border-b border-border-main bg-surface/95 backdrop-blur px-3 py-1.5">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 min-h-[32px]">
        {/* Left Zone: Outline Toggle + Spacing Mode + Help + Quiet Mode Metadata */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onToggleOutline}
            aria-pressed={isOutlineOpen}
            aria-label={labels.sidebarToggleAria}
            title={labels.sidebarToggleTitle}
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              isOutlineOpen
                ? 'border-border-main bg-surface-muted text-text-main shadow-2xs'
                : 'border-border-main bg-surface text-text-muted hover:text-text-main hover:bg-surface-subtle'
            }`}
          >
            {isOutlineOpen ? (
              <PanelLeftClose className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            )}
          </button>

          {model.clockMode === 'unscripted' ? (
            <>
              <div ref={spacingHelpRef} className="relative flex items-center gap-1.5 shrink-0">
                <div
                  role="group"
                  aria-label={labels.spacingGroupAria}
                  className="inline-flex h-7 items-center rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
                >
                  {(['audio', 'natural', 'even'] as const).map((mode) => {
                    const active = model.spacingMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        title={labels.spacingTitles[mode]}
                        onClick={() => onChangeSpacingMode(mode)}
                        className={
                          active
                            ? 'h-6 rounded-md bg-surface px-2 text-[11px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                            : 'h-6 rounded-md px-2 text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                        }
                      >
                        {labels.spacingLabels[mode]}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-expanded={openPopover === 'spacingHelp'}
                  aria-label={labels.spacingHelpAria}
                  title={labels.spacingHelpTitle}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'spacingHelp' ? null : 'spacingHelp'))
                  }
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer ${
                    openPopover === 'spacingHelp'
                      ? 'bg-surface-muted text-text-main'
                      : 'text-text-faint hover:text-text-main hover:bg-surface-subtle'
                  }`}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>

                {openPopover === 'spacingHelp' && (
                  <div className="absolute top-full left-0 mt-1.5 w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-border-main bg-surface p-3 shadow-xl z-50 text-left space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-text-faint">
                      {labels.spacingHelpHeading}
                    </p>
                    <div className="space-y-2 text-[11.5px] leading-snug text-text-body">
                      <div className="space-y-1">
                        <p>
                          <span className="font-semibold text-text-main">
                            {labels.spacingLabels.audio}:
                          </span>{' '}
                          {labels.spacingHelpAudioDesc}
                        </p>
                        <code className="block rounded bg-surface-subtle px-2 py-1 font-mono text-[10px] text-text-muted break-words">
                          {labels.spacingHelpAudioFormula}
                        </code>
                      </div>
                      <div className="space-y-1">
                        <p>
                          <span className="font-semibold text-text-main">
                            {labels.spacingLabels.natural}:
                          </span>{' '}
                          {labels.spacingHelpNaturalDesc}
                        </p>
                        <code className="block rounded bg-surface-subtle px-2 py-1 font-mono text-[10px] text-text-muted break-words">
                          {labels.spacingHelpNaturalFormula}
                        </code>
                      </div>
                      <p>
                        <span className="font-semibold text-text-main">
                          {labels.spacingLabels.even}:
                        </span>{' '}
                        {labels.spacingHelpEvenDesc}
                      </p>
                    </div>
                    <p className="border-t border-border-subtle pt-2 font-mono text-[10.5px] text-text-muted">
                      {labels.spacingHelpAutoNote(model.autoDurationSec)}
                    </p>
                  </div>
                )}
              </div>

              <span className="hidden xl:inline font-mono text-[10.5px] text-text-faint whitespace-nowrap truncate">
                {clockModeText}
              </span>
            </>
          ) : (
            <span className="font-mono text-[10.5px] font-medium text-text-muted whitespace-nowrap truncate">
              {clockModeText}
            </span>
          )}

          {model.macroStates.length > 0 && (
            <span className="hidden 2xl:inline font-mono text-[10.5px] tabular-nums text-text-faint whitespace-nowrap">
              · {labels.stateCount(model.macroStates.length)}
            </span>
          )}
        </div>

        {/* Center Zone: Transport + Clock / Inline Duration + Unified Pace & WPM Popover */}
        <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-self-center">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={model.macroStates.length === 0}
              aria-label={isPlaying ? labels.pauseAria : labels.playAria}
              title={isPlaying ? labels.pauseTitle : labels.playTitle}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                model.macroStates.length === 0
                  ? 'opacity-40 cursor-not-allowed bg-surface-muted text-text-muted'
                  : isPlaying
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-2xs cursor-pointer'
                    : 'bg-text-main text-surface hover:opacity-90 shadow-2xs cursor-pointer'
              }`}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onResetPlayhead}
              disabled={model.macroStates.length === 0}
              aria-label={labels.resetPlayheadAria}
              title={labels.resetPlayheadTitle}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-text-muted hover:text-text-main hover:bg-surface-subtle transition-colors disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleLoop}
              aria-pressed={isLooping}
              aria-label={labels.loopAria}
              title={labels.loopTitle}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                isLooping
                  ? 'bg-surface-muted text-text-main'
                  : 'text-text-muted hover:text-text-main hover:bg-surface-subtle'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>

            <div ref={speedMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={openPopover === 'speedMenu'}
                aria-label={labels.speedAria}
                title={labels.speedTitle(playbackRate)}
                onClick={() =>
                  setOpenPopover((p) => (p === 'speedMenu' ? null : 'speedMenu'))
                }
                className="inline-flex h-7 items-center justify-center gap-0.5 rounded-lg px-1.5 font-mono text-[11px] font-semibold tabular-nums text-text-body hover:text-text-main hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <span>{labels.speedOptionLabel(playbackRate)}</span>
                <ChevronDown className="h-2.5 w-2.5 text-text-faint shrink-0" />
              </button>

              {openPopover === 'speedMenu' && (
                <div
                  role="menu"
                  aria-label={labels.speedMenuAria}
                  className="absolute top-full left-0 mt-1.5 w-24 rounded-xl border border-border-main bg-surface py-1 shadow-xl z-50"
                >
                  {SPEED_OPTIONS.map((rate) => {
                    const selected = playbackRate === rate;
                    return (
                      <button
                        key={rate}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          onChangePlaybackRate(rate);
                          setOpenPopover(null);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                          selected
                            ? 'bg-surface-muted font-semibold text-text-main'
                            : 'text-text-body hover:bg-surface-subtle hover:text-text-main'
                        }`}
                      >
                        <span>{labels.speedOptionLabel(rate)}</span>
                        {selected && <Check className="h-3 w-3 text-emerald-500" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div ref={metronomeMenuRef} className="relative">
              {(() => {
                const audioActive =
                  metronome.mode !== 'off' || metronome.cueOnStateChange;
                const activeBadge =
                  metronome.mode !== 'off'
                    ? labels.metronomeShortLabels[metronome.mode]
                    : metronome.cueOnStateChange
                      ? labels.metronomeCueShort
                      : null;
                const statusTitle =
                  metronome.mode !== 'off'
                    ? labels.metronomeLabels[metronome.mode]
                    : metronome.cueOnStateChange
                      ? labels.metronomeStateCueLabel
                      : labels.metronomeLabels.off;

                return (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={openPopover === 'metronomeMenu'}
                    aria-label={labels.metronomeAria}
                    title={labels.metronomeTitle(statusTitle)}
                    onClick={() =>
                      setOpenPopover((p) =>
                        p === 'metronomeMenu' ? null : 'metronomeMenu'
                      )
                    }
                    className={`inline-flex h-7 items-center justify-center gap-1 rounded-lg px-1.5 font-mono text-[10.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                      audioActive
                        ? 'bg-surface-muted text-text-main ring-1 ring-border-main'
                        : 'text-text-muted hover:text-text-main hover:bg-surface-subtle'
                    }`}
                  >
                    {audioActive ? (
                      <>
                        <Volume2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        {activeBadge && <span>{activeBadge}</span>}
                      </>
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                );
              })()}

              {openPopover === 'metronomeMenu' && (
                <div
                  role="dialog"
                  aria-label={labels.metronomeMenuAria}
                  className="absolute top-full left-0 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-border-main bg-surface p-3 shadow-xl z-50 text-left space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-text-faint">
                      {labels.metronomeHeading}
                    </p>
                    <span className="font-mono text-[10px] tabular-nums text-text-muted">
                      {Math.round(metronome.volume * 100)}%
                    </span>
                  </div>

                  {/* Cadence: Off | 1s Tick | 4/4 Beat */}
                  <div
                    role="group"
                    aria-label={labels.metronomeMenuAria}
                    className="grid grid-cols-3 gap-0.5 rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
                  >
                    {METRONOME_OPTIONS.map((mode) => {
                      const active = metronome.mode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            onChangeMetronome({mode});
                            if (mode !== 'off') {
                              playMetronomeClick(true, {
                                tone: metronome.tone,
                                volume: metronome.volume,
                              });
                            }
                          }}
                          className={
                            active
                              ? 'h-6 rounded-md bg-surface px-1.5 text-[10.5px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                              : 'h-6 rounded-md px-1.5 text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                          }
                        >
                          {labels.metronomeLabels[mode]}
                        </button>
                      );
                    })}
                  </div>

                  {/* Tone: Wood | Click | Soft */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-text-muted">
                      {labels.metronomeToneLabel}
                    </span>
                    <div
                      role="group"
                      aria-label={labels.metronomeToneLabel}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
                    >
                      {METRONOME_TONES.map((tone) => {
                        const active = metronome.tone === tone;
                        return (
                          <button
                            key={tone}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              onChangeMetronome({tone});
                              playMetronomeClick(true, {
                                tone,
                                volume: metronome.volume,
                              });
                            }}
                            className={
                              active
                                ? 'rounded-md bg-surface px-2 py-0.5 text-[10.5px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                                : 'rounded-md px-2 py-0.5 text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                            }
                          >
                            {labels.metronomeTones[tone]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-text-muted shrink-0">
                      {labels.metronomeVolumeLabel}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(metronome.volume * 100)}
                      aria-label={labels.metronomeVolumeAria}
                      onChange={(e) =>
                        onChangeMetronome({
                          volume: Number(e.target.value) / 100,
                        })
                      }
                      onPointerUp={() => {
                        if (metronome.volume > 0.01) {
                          playMetronomeClick(true, {
                            tone: metronome.tone,
                            volume: metronome.volume,
                          });
                        }
                      }}
                      className="flex-1 h-1.5 accent-emerald-600 dark:accent-emerald-400 cursor-pointer"
                    />
                  </div>

                  {/* Macro-State / CUT Cue Chime */}
                  <label className="flex items-start gap-2 border-t border-border-subtle pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={metronome.cueOnStateChange}
                      onChange={(e) => {
                        const next = e.target.checked;
                        onChangeMetronome({cueOnStateChange: next});
                        if (next) {
                          playStateCueChime(true, {
                            tone: metronome.tone,
                            volume: metronome.volume,
                          });
                        }
                      }}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-border-main accent-emerald-600 dark:accent-emerald-400 cursor-pointer"
                    />
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block text-[11px] font-semibold text-text-main leading-tight">
                        {labels.metronomeStateCueLabel}
                      </span>
                      <span className="block text-[10px] text-text-faint leading-snug">
                        {labels.metronomeStateCueDesc}
                      </span>
                    </span>
                  </label>
                </div>
              )}
            </div>
          </div>

          <span aria-hidden="true" className="h-4 w-px bg-border-main/80 shrink-0" />

          {/* Clock + Duration Preset Popover */}
          <div className="flex items-center gap-1">
            <span className="font-mono text-[12px] font-semibold tabular-nums text-text-main whitespace-nowrap">
              {formatTimelineClock(currentTimeSec)}
            </span>
            <span aria-hidden="true" className="font-mono text-[11px] text-text-faint">
              /
            </span>
            <div ref={durationMenuRef} className="relative">
              <button
                type="button"
                disabled={isDurationLockedByVideo}
                aria-haspopup="dialog"
                aria-expanded={!isDurationLockedByVideo && openPopover === 'durationMenu'}
                aria-label={labels.durationAria}
                title={
                  isDurationLockedByVideo
                    ? labels.durationLockedByVideoTitle(model.totalDurationSec)
                    : labels.durationTitle
                }
                onClick={() => {
                  if (isDurationLockedByVideo) return;
                  setOpenPopover((p) => (p === 'durationMenu' ? null : 'durationMenu'));
                }}
                className={`h-7 inline-flex items-center gap-1 rounded-lg border px-2 font-mono text-[12px] font-semibold tabular-nums transition-colors ${
                  isDurationLockedByVideo
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-not-allowed'
                    : openPopover === 'durationMenu'
                      ? 'border-border-main bg-surface text-text-main cursor-pointer'
                      : 'border-border-subtle bg-surface-subtle/60 text-text-main hover:border-border-main hover:bg-surface cursor-pointer'
                }`}
              >
                <span>
                  {!isDurationLockedByVideo && model.isAutoDuration ? '~' : ''}
                  {Math.round(model.totalDurationSec * 10) / 10}
                  {labels.durationUnit}
                </span>
                {isDurationLockedByVideo ? (
                  <Lock className="h-3 w-3 shrink-0" />
                ) : (
                  <ChevronDown className="h-3 w-3 text-text-faint shrink-0" />
                )}
              </button>

              {!isDurationLockedByVideo && openPopover === 'durationMenu' && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-border-main bg-surface p-3 shadow-xl z-50 text-left space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-text-faint">
                      {labels.durationPopoverHeading}
                    </p>
                    {!isDurationLockedByVideo &&
              model.isScaledFromScript &&
              model.scriptedDurationSec !== null && (
                      <button
                        type="button"
                        onClick={() => onChangeDuration(null)}
                        aria-label={labels.resetDurationAria}
                        title={labels.resetDurationTitle(model.scriptedDurationSec)}
                        className="font-mono text-[10px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        {labels.durationResetShort(model.scriptedDurationSec)}
                      </button>
                    )}
                  </div>

                  {model.clockMode === 'unscripted' && (
                    <button
                      type="button"
                      aria-pressed={model.isAutoDuration}
                      onClick={() => onChangeDuration(null)}
                      className={`w-full h-7 rounded-lg border px-2 font-mono text-[11px] tabular-nums flex items-center justify-between transition-colors cursor-pointer ${
                        model.isAutoDuration
                          ? 'border-border-main bg-surface-muted font-semibold text-text-main ring-1 ring-border-main'
                          : 'border-border-subtle bg-surface-subtle/60 text-text-body hover:border-border-main hover:text-text-main'
                      }`}
                    >
                      <span>{labels.durationAutoLabel(model.autoDurationSec)}</span>
                      <span className="text-[9.5px] uppercase tracking-wider text-text-faint">
                        {labels.durationAutoBadge}
                      </span>
                    </button>
                  )}

                  <div className="grid grid-cols-3 gap-1.5">
                    {TIMELINE_DURATION_PRESETS.map((sec) => {
                      const active =
                        !model.isAutoDuration && Math.abs(model.totalDurationSec - sec) < 0.05;
                      return (
                        <button
                          key={sec}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeDuration(sec)}
                          className={`h-7 rounded-lg border font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-border-main bg-surface-muted font-semibold text-text-main ring-1 ring-border-main'
                              : 'border-border-subtle bg-surface-subtle/60 text-text-body hover:border-border-main hover:text-text-main'
                          }`}
                        >
                          {labels.durationPresetLabel(sec)}
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-border-subtle pt-2 flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-text-muted shrink-0">
                      {labels.durationCustomLabel}
                    </span>
                    <label className="flex-1 inline-flex h-7 items-center rounded-lg border border-border-main bg-surface-subtle/50 px-2 focus-within:bg-surface">
                      <input
                        type="number"
                        min={0.5}
                        max={3600}
                        step={0.5}
                        value={durationDraft}
                        data-native-undo="true"
                        aria-label={labels.durationAria}
                        onChange={(e) => setDurationDraft(e.target.value)}
                        onBlur={commitDurationDraft}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitDurationDraft();
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setDurationDraft(String(Math.round(model.totalDurationSec * 10) / 10));
                            setOpenPopover(null);
                          }
                        }}
                        className="w-full min-w-0 bg-transparent text-right font-mono text-[11.5px] font-semibold tabular-nums text-text-main focus:outline-none"
                      />
                      <span className="ml-0.5 font-mono text-[10.5px] text-text-faint">
                        {labels.durationUnit}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={commitDurationDraft}
                      className="h-7 rounded-lg border border-border-main bg-surface px-2 text-[11px] font-semibold text-text-main hover:bg-surface-subtle cursor-pointer"
                    >
                      {labels.durationApplyLabel}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {!isDurationLockedByVideo &&
              model.isScaledFromScript &&
              model.scriptedDurationSec !== null && (
              <button
                type="button"
                onClick={() => onChangeDuration(null)}
                aria-label={labels.resetDurationAria}
                title={labels.resetDurationTitle(model.scriptedDurationSec)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle/60 hover:border-border-main text-text-muted hover:text-text-main transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
          </div>

          <span aria-hidden="true" className="h-4 w-px bg-border-main/80 shrink-0" />

          {/* Unified Pace Status Popover */}
          <div ref={paceHelpRef} className="relative">
            <button
              type="button"
              title={paceSummary}
              aria-expanded={openPopover === 'paceHelp'}
              aria-label={labels.paceHelpAria}
              onClick={() =>
                setOpenPopover((p) => (p === 'paceHelp' ? null : 'paceHelp'))
              }
              className={`h-7 inline-flex items-center gap-1.5 rounded-lg border px-2 transition-colors cursor-pointer ${
                openPopover === 'paceHelp'
                  ? 'border-border-main bg-surface-subtle text-text-main'
                  : 'border-transparent hover:border-border-main hover:bg-surface-subtle/80'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${paceIndicator.dot}`}
              />
              <span className={`text-[11px] font-semibold whitespace-nowrap ${paceIndicator.text}`}>
                {labels.paceTriggerCount(paceText, model.globalPace.tightDialogueCount)}
              </span>
              <ChevronDown className="h-3 w-3 text-text-faint shrink-0" />
            </button>

            {openPopover === 'paceHelp' && (
              <div className="absolute top-full right-0 lg:left-1/2 lg:-translate-x-1/2 mt-1.5 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border-main bg-surface p-3 shadow-xl z-50 text-left space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-text-faint">
                    {labels.paceHelpHeading}
                  </p>
                  <span className={`text-[10.5px] font-semibold ${paceIndicator.text}`}>
                    {labels.paceTriggerCount(paceText, model.globalPace.tightDialogueCount)}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted border-b border-border-subtle pb-2">
                  {paceSummary}
                </p>
                <div className="space-y-1.5 text-[11px] leading-snug text-text-body">
                  <p>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {labels.paceLabels.comfortable}:
                    </span>{' '}
                    {labels.paceHelpComfortableDesc}
                  </p>
                  <p>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {labels.paceLabels.brisk}:
                    </span>{' '}
                    {labels.paceHelpBriskDesc}
                  </p>
                  <p>
                    <span className="font-semibold text-red-600 dark:text-red-400">
                      {labels.paceLabels.tight}:
                    </span>{' '}
                    {labels.paceHelpTightDesc}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Zone: Simplified Option A — View Popover + Video + Cue Cards */}
        <div className="flex items-center justify-end gap-1.5 lg:justify-self-end">
          <div ref={viewMenuRef} className="relative">
            <button
              type="button"
              aria-expanded={openPopover === 'viewMenu'}
              aria-label={labels.viewMenuAria}
              onClick={() =>
                setOpenPopover((p) => (p === 'viewMenu' ? null : 'viewMenu'))
              }
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                openPopover === 'viewMenu'
                  ? 'border-border-main bg-surface-muted text-text-main shadow-2xs'
                  : 'border-border-main bg-surface text-text-muted hover:text-text-main hover:bg-surface-subtle'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-text-muted shrink-0" />
              <span>{labels.viewMenuLabel}</span>
              <ChevronDown className="h-3 w-3 text-text-faint shrink-0" />
            </button>

            {openPopover === 'viewMenu' && (
              <div className="absolute top-full right-0 mt-1.5 w-64 rounded-xl border border-border-main bg-surface p-3 shadow-xl z-50 text-left space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-text-faint">
                  {labels.viewMenuHeading}
                </p>

                {/* Clip Style: Compact | Cards */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-text-muted">
                    {labels.viewDensityLabel}
                  </span>
                  <div
                    role="group"
                    aria-label={labels.densityGroupAria}
                    className="inline-flex h-7 items-center rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
                  >
                    {(['pills', 'cards'] as const).map((density) => {
                      const active = cardDensity === density;
                      return (
                        <button
                          key={density}
                          type="button"
                          aria-pressed={active}
                          title={labels.densityTitles[density]}
                          onClick={() => onChangeCardDensity(density)}
                          className={
                            active
                              ? 'inline-flex h-6 items-center rounded-md bg-surface px-2 text-[11px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                              : 'inline-flex h-6 items-center rounded-md px-2 text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                          }
                        >
                          {labels.densityLabels[density]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Zoom: Fit | Normal | Detail */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-text-muted">
                    {labels.viewZoomLabel}
                  </span>
                  <div
                    role="group"
                    aria-label={labels.zoomGroupAria}
                    className="inline-flex h-7 items-center rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
                  >
                    {TIMELINE_ZOOM_MODES.map((mode) => {
                      const active = zoomMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          title={labels.zoomTitles[mode]}
                          onClick={() => onChangeZoomMode(mode)}
                          className={
                            active
                              ? 'inline-flex h-6 items-center gap-1 rounded-md bg-surface px-1.5 text-[10.5px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                              : 'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                          }
                        >
                          <ZoomIcon mode={mode} />
                          <span>{labels.zoomLabels[mode]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Reset View Action */}
                <div className="border-t border-border-subtle pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetView();
                      setOpenPopover(null);
                    }}
                    title={labels.resetViewTitle}
                    aria-label={labels.resetViewAria}
                    className="w-full inline-flex h-7 items-center justify-center gap-1.5 rounded-lg border border-border-main bg-surface-subtle/60 px-2.5 text-[11px] font-medium text-text-muted hover:text-text-main hover:bg-surface-subtle transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3 shrink-0" />
                    <span>{labels.resetViewAction}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleVideo}
            aria-pressed={isVideoOpen}
            aria-label={labels.videoToggleAria}
            title={labels.videoToggleTitle}
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
              isVideoOpen
                ? 'border-border-main bg-surface-muted text-text-main shadow-2xs'
                : 'border-border-main bg-surface text-text-muted hover:text-text-main hover:bg-surface-subtle'
            }`}
          >
            <Film className="h-3.5 w-3.5 text-text-muted shrink-0" />
            <span>{labels.videoToggle}</span>
            {hasReferenceVideo && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCarousel}
            aria-pressed={isCarouselOpen}
            aria-label={labels.cueCardsToggleAria}
            title={labels.cueCardsToggleTitle}
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
              isCarouselOpen
                ? 'border-border-main bg-surface-muted text-text-main shadow-2xs'
                : 'border-border-main bg-surface text-text-muted hover:text-text-main hover:bg-surface-subtle'
            }`}
          >
            {isCarouselOpen ? (
              <PanelBottomClose className="h-3.5 w-3.5 text-text-muted" />
            ) : (
              <PanelBottomOpen className="h-3.5 w-3.5 text-text-muted" />
            )}
            <span>{labels.cueCardsToggle}</span>
          </button>
        </div>
      </div>
    </div>
  );
});
