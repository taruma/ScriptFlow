import {memo, useEffect, useState} from 'react';
import {
  Gauge,
  PanelBottomClose,
  PanelBottomOpen,
  Pause,
  Play,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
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

export interface TimelineTransportHudProps {
  model: TimelineModel;
  currentTimeSec: number;
  isPlaying: boolean;
  isLooping: boolean;
  playbackRate: 0.5 | 1;
  zoomMode: TimelineZoomMode;
  isCarouselOpen: boolean;
  onTogglePlay: () => void;
  onResetPlayhead: () => void;
  onToggleLoop: () => void;
  onToggleSpeed: () => void;
  onChangeDuration: (nextDurationSec: number | null) => void;
  onChangeWpm: (nextWpm: number) => void;
  onChangeSpacingMode: (nextMode: TimelineSpacingMode) => void;
  onChangeZoomMode: (nextZoom: TimelineZoomMode) => void;
  onToggleCarousel: () => void;
}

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
  onToggleSpeed,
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

  useEffect(() => {
    setDurationDraft(String(Math.round(model.totalDurationSec * 10) / 10));
  }, [model.totalDurationSec]);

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
  const paceTitle = labels.globalPaceTooltip(
    model.globalPace.totalWords,
    model.globalPace.avgSecondsPerShot,
    model.globalPace.cutCount,
    model.globalPace.tightDialogueCount
  );

  return (
    <div className="shrink-0 border-b border-border-main bg-surface/95 px-3 py-1.5 backdrop-blur flex flex-wrap items-center justify-between gap-2">
      {/* Left: Clock Mode, Natural/Even Toggle, State Count & Global Pace Pill */}
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="inline-flex items-center rounded-md border border-border-main bg-surface-subtle px-2 py-0.5 font-mono text-[10.5px] font-semibold text-text-body whitespace-nowrap">
          {clockModeText}
        </span>

        {model.clockMode === 'unscripted' && (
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
                      ? 'rounded-md bg-surface px-1.5 py-0.5 text-[10.5px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                      : 'rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                  }
                >
                  {labels.spacingLabels[mode]}
                </button>
              );
            })}
          </div>
        )}

        {model.macroStates.length > 0 && (
          <span className="hidden xl:inline font-mono text-[11px] tabular-nums text-text-muted whitespace-nowrap">
            {labels.stateCount(model.macroStates.length)}
          </span>
        )}
        <span
          title={paceTitle}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${getPaceBadgeClass(
            model.globalPace.level
          )}`}
        >
          <Gauge className="h-3 w-3 shrink-0" />
          <span>{paceText}</span>
        </span>
      </div>

      {/* Center: Transport + Duration + WPM Simulation Parameters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-border-main bg-surface-subtle/70 p-0.5">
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
                  : 'text-text-main hover:bg-surface cursor-pointer'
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
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-text-muted hover:text-text-main hover:bg-surface transition-colors disabled:opacity-40 cursor-pointer"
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
                ? 'bg-surface text-text-main shadow-2xs ring-1 ring-border-main'
                : 'text-text-muted hover:text-text-main hover:bg-surface'
            }`}
          >
            <Repeat className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onToggleSpeed}
            aria-label={labels.speedAria}
            title={labels.speedTitle(playbackRate)}
            className="inline-flex h-6 px-1.5 items-center justify-center rounded-md font-mono text-[10.5px] font-semibold tabular-nums text-text-body hover:text-text-main hover:bg-surface transition-colors cursor-pointer"
          >
            {playbackRate}x
          </button>
        </div>

        <span className="font-mono text-[11px] font-medium tabular-nums text-text-main whitespace-nowrap">
          {formatTimelineClock(currentTimeSec)} / {formatTimelineClock(model.totalDurationSec)}
        </span>

        <span aria-hidden="true" className="hidden sm:inline-block h-4 w-px bg-border-main" />

        {/* Target Duration Control */}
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
            className="inline-flex h-6 items-center gap-1 rounded-md border border-border-main bg-surface-subtle px-1.5 text-[10.5px] font-medium text-text-muted hover:text-text-main transition-colors cursor-pointer"
          >
            <RotateCcw className="h-2.5 w-2.5" />
          </button>
        )}

        {/* WPM Pace Selector */}
        <div
          role="group"
          aria-label={labels.wpmGroupAria}
          className="hidden sm:inline-flex items-center gap-0.5 rounded-lg border border-border-main bg-surface-subtle/70 p-0.5"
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
                    ? 'rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                    : 'rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                }
              >
                {labels.wpmOptionLabel(wpm)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Zoom Mode + Cue Carousel Toggle */}
      <div className="flex items-center gap-1.5">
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
                onClick={() => onChangeZoomMode(mode)}
                className={
                  active
                    ? 'rounded-md bg-surface px-2 py-0.5 font-mono text-[10.5px] font-semibold text-text-main shadow-2xs ring-1 ring-border-main cursor-pointer'
                    : 'rounded-md px-2 py-0.5 font-mono text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer'
                }
              >
                {labels.zoomLabels[mode]}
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
          <span className="hidden lg:inline">{labels.cueCardsToggle}</span>
        </button>
      </div>
    </div>
  );
});
