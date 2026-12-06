import {memo, useEffect, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  Columns2,
  Gauge,
  HelpCircle,
  PanelBottomClose,
  PanelBottomOpen,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Scan,
  StretchHorizontal,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {attachCaptureOutsideDismiss} from '../../ui/outsideDismiss.ts';
import {
  formatTimelineClock,
  TIMELINE_WPM_PRESETS,
  TIMELINE_ZOOM_MODES,
  type TimelineModel,
  type TimelinePaceLevel,
  type TimelineSpacingMode,
  type TimelineZoomMode,
} from '../../ui/timeline/index.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';

export type TimelinePlaybackRate = 0.5 | 1 | 1.5;

const SPEED_OPTIONS: readonly TimelinePlaybackRate[] = [0.5, 1, 1.5];

export interface TimelineTransportHudProps {
  model: TimelineModel;
  currentTimeSec: number;
  isPlaying: boolean;
  isLooping: boolean;
  playbackRate: TimelinePlaybackRate;
  zoomMode: TimelineZoomMode;
  isCarouselOpen: boolean;
  onTogglePlay: () => void;
  onResetPlayhead: () => void;
  onToggleLoop: () => void;
  onChangePlaybackRate: (nextRate: TimelinePlaybackRate) => void;
  onChangeDuration: (nextDurationSec: number | null) => void;
  onChangeWpm: (nextWpm: number) => void;
  onChangeSpacingMode: (nextMode: TimelineSpacingMode) => void;
  onChangeZoomMode: (nextZoom: TimelineZoomMode) => void;
  onToggleCarousel: () => void;
}

type OpenHudPopover = 'spacingHelp' | 'paceHelp' | 'speedMenu' | null;

function getPaceBadgeClass(level: TimelinePaceLevel): string {
  switch (level) {
    case 'comfortable':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'brisk':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300';
    case 'tight':
      return 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300';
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
  isCarouselOpen,
  onTogglePlay,
  onResetPlayhead,
  onToggleLoop,
  onChangePlaybackRate,
  onChangeDuration,
  onChangeWpm,
  onChangeSpacingMode,
  onChangeZoomMode,
  onToggleCarousel,
}: TimelineTransportHudProps) {
  const labels = UI_LABELS.timeline;
  const [durationDraft, setDurationDraft] = useState<string>(() =>
    String(Math.round(model.totalDurationSec * 10) / 10)
  );
  const [openPopover, setOpenPopover] = useState<OpenHudPopover>(null);

  const spacingHelpRef = useRef<HTMLDivElement | null>(null);
  const paceHelpRef = useRef<HTMLDivElement | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDurationDraft(String(Math.round(model.totalDurationSec * 10) / 10));
  }, [model.totalDurationSec]);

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
        : labels.clockModes.unscriptedEven
      : labels.clockModes[model.clockMode];
  const clockModeText = `${baseClockLabel}${
    model.isScaledFromScript ? ` ${labels.clockModeScaledSuffix}` : ''
  }`;

  const paceText = labels.paceLabels[model.globalPace.level];
  const paceSummary = labels.globalPaceTooltip(
    model.globalPace.totalWords,
    model.globalPace.avgSecondsPerShot,
    model.globalPace.cutCount,
    model.globalPace.tightDialogueCount
  );

  return (
    <div className="relative z-30 shrink-0 border-b border-border-main bg-surface/95 backdrop-blur px-3 py-1.5">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
        {/* Left Column: Row 1 (Spacing + State Count + Global Pace) / Row 2 (Timing Mode Badge) */}
        <div className="flex flex-col items-start gap-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {model.clockMode === 'unscripted' && (
              <div ref={spacingHelpRef} className="relative flex items-center gap-1">
                <div
                  role="group"
                  aria-label={labels.spacingGroupAria}
                  className="inline-flex items-center rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
                >
                  {(['natural', 'even'] as const).map((mode) => {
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
                            ? 'rounded-md bg-surface px-2 py-0.5 text-[11px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                            : 'rounded-md px-2 py-0.5 text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer'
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
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    openPopover === 'spacingHelp'
                      ? 'bg-surface-muted text-text-main'
                      : 'text-text-faint hover:text-text-main hover:bg-surface-subtle'
                  }`}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>

                {openPopover === 'spacingHelp' && (
                  <div className="absolute top-full left-0 mt-1.5 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border-main bg-surface p-3 shadow-xl z-50 text-left space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-text-faint">
                      {labels.spacingHelpHeading}
                    </p>
                    <div className="space-y-1.5 text-[11.5px] leading-snug text-text-body">
                      <p>
                        <span className="font-semibold text-text-main">
                          {labels.spacingLabels.natural}:
                        </span>{' '}
                        {labels.spacingHelpNaturalDesc}
                      </p>
                      <p>
                        <span className="font-semibold text-text-main">
                          {labels.spacingLabels.even}:
                        </span>{' '}
                        {labels.spacingHelpEvenDesc}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {model.macroStates.length > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-text-muted whitespace-nowrap px-1">
                {labels.stateCount(model.macroStates.length)}
              </span>
            )}

            <div ref={paceHelpRef} className="relative">
              <button
                type="button"
                title={paceSummary}
                aria-expanded={openPopover === 'paceHelp'}
                aria-label={labels.paceHelpAria}
                onClick={() =>
                  setOpenPopover((p) => (p === 'paceHelp' ? null : 'paceHelp'))
                }
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap cursor-pointer transition-opacity hover:opacity-90 ${getPaceBadgeClass(
                  model.globalPace.level
                )}`}
              >
                <Gauge className="h-3 w-3 shrink-0" />
                <span>{paceText}</span>
              </button>

              {openPopover === 'paceHelp' && (
                <div className="absolute top-full left-0 mt-1.5 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border-main bg-surface p-3 shadow-xl z-50 text-left space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-text-faint">
                      {labels.paceHelpHeading}
                    </p>
                    <span className="font-mono text-[10px] text-text-muted">
                      {model.wpmBaseline} WPM base
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted border-b border-border-subtle pb-1.5">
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

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center rounded-md border border-border-subtle bg-surface-subtle/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-text-muted whitespace-nowrap">
              {clockModeText}
            </span>
          </div>
        </div>

        {/* Center Column: Row 1 (Play/Reset/Loop/Speed + Clock) / Row 2 (Duration + WPM Pace) */}
        <div className="flex flex-col items-center gap-1 lg:justify-self-center">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-border-main bg-surface p-0.5">
              <button
                type="button"
                onClick={onTogglePlay}
                disabled={model.macroStates.length === 0}
                aria-label={isPlaying ? labels.pauseAria : labels.playAria}
                title={isPlaying ? labels.pauseTitle : labels.playTitle}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                  model.macroStates.length === 0
                    ? 'opacity-40 cursor-not-allowed text-text-muted'
                    : isPlaying
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 cursor-pointer'
                      : 'text-text-main hover:bg-surface-subtle cursor-pointer'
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
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-text-muted hover:text-text-main hover:bg-surface-subtle transition-colors disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={onToggleLoop}
                aria-pressed={isLooping}
                aria-label={labels.loopAria}
                title={labels.loopTitle}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer ${
                  isLooping
                    ? 'bg-surface-muted text-text-main ring-1 ring-border-main'
                    : 'text-text-muted hover:text-text-main hover:bg-surface-subtle'
                }`}
              >
                <Repeat className="h-3 w-3" />
              </button>

              {/* Fixed-width 3-option Speed Dropdown (0.5x | 1.0x | 1.5x) */}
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
                  className="inline-flex h-6 w-[54px] items-center justify-center gap-0.5 rounded-md font-mono text-[10.5px] font-semibold tabular-nums text-text-body hover:text-text-main hover:bg-surface-subtle transition-colors cursor-pointer"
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
            </div>

            <span className="font-mono text-[11.5px] font-medium tabular-nums text-text-main whitespace-nowrap">
              {formatTimelineClock(currentTimeSec)} / {formatTimelineClock(model.totalDurationSec)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="flex items-center gap-1">
              <label
                title={labels.durationTitle}
                className="inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface px-2 py-0.5 text-[11px] text-text-muted"
              >
                <span className="font-medium">{labels.durationLabel}</span>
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
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      setDurationDraft(String(Math.round(model.totalDurationSec * 10) / 10));
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-12 bg-transparent text-right font-mono text-[11px] font-semibold tabular-nums text-text-main focus:outline-none"
                />
                <span className="font-mono text-[10.5px] text-text-faint">{labels.durationUnit}</span>
              </label>

              {model.isScaledFromScript && model.scriptedDurationSec !== null && (
                <button
                  type="button"
                  onClick={() => onChangeDuration(null)}
                  aria-label={labels.resetDurationAria}
                  title={labels.resetDurationTitle(model.scriptedDurationSec)}
                  className="inline-flex h-6 items-center gap-1 rounded-md border border-border-main bg-surface px-1.5 text-[10.5px] font-medium text-text-muted hover:text-text-main transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label={labels.wpmGroupAria}
              className="inline-flex items-center gap-0.5 rounded-lg border border-border-main bg-surface p-0.5"
            >
              <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-faint">
                {labels.wpmLabel}
              </span>
              {TIMELINE_WPM_PRESETS.map((wpm) => {
                const active = model.wpmBaseline === wpm;
                return (
                  <button
                    key={wpm}
                    type="button"
                    aria-pressed={active}
                    title={labels.wpmOptionTitle(wpm)}
                    onClick={() => onChangeWpm(wpm)}
                    className={
                      active
                        ? 'rounded-md bg-surface-muted px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                        : 'rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                    }
                  >
                    {labels.wpmOptionLabel(wpm)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: 3-Mode Zoom (Words + Icons) & Cue Cards Toggle */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 lg:justify-self-end">
          <div
            role="group"
            aria-label={labels.zoomGroupAria}
            className={UI_TOKENS.button.segmentedGroup}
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
                      ? 'inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 text-[11px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                      : 'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                  }
                >
                  <ZoomIcon mode={mode} />
                  <span>{labels.zoomLabels[mode]}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleCarousel}
            aria-pressed={isCarouselOpen}
            aria-label={labels.cueCardsToggleAria}
            title={labels.cueCardsToggleTitle}
            className={
              isCarouselOpen ? UI_TOKENS.button.filePillActive : UI_TOKENS.button.filePill
            }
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
