import {useState} from 'react';
import {BarChart3, PanelRightOpen, X} from 'lucide-react';
import {
  makeTrackCellKey,
  type EvalDeltaSummary,
  type EvalDynamicTrack,
  type EvalTelemetryModel,
  type EvalTrackMomentCell,
} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {formatTimelineClock} from '../../ui/timeline/index.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {
  formatDeltaBadge,
  getBandBadgeClasses,
  getBandFillClass,
  getDeltaTileClasses,
  getTrackAccentClasses,
} from './evalStyles.ts';
import type {EvalResultsFilter} from './EvalResultsPanel.tsx';

export type EvalHeatmapMode = 'avg' | 'min' | 'delta';

interface EvalExecutionMatrixProps {
  telemetry: EvalTelemetryModel;
  deltaSummary: EvalDeltaSummary | null;
  filterMode: EvalResultsFilter;
  beatStartSecByMoment: ReadonlyMap<number, number>;
  selectedTrackId: string | null;
  selectedMomentNumber: number | null;
  heatmapMode?: EvalHeatmapMode;
  onChangeHeatmapMode?: (mode: EvalHeatmapMode) => void;
  inspectorCollapsed?: boolean;
  onOpenInspector?: () => void;
  onSelectTrack: (trackId: string) => void;
  onSelectMoment: (momentNumber: number) => void;
  onSelectCell: (trackId: string, momentNumber: number) => void;
  onExcludeTrack?: (trackId: string) => void;
  onExcludeMoment?: (momentNumber: number) => void;
  matchesItemFilter: (key: string) => boolean;
}

export function EvalExecutionMatrix({
  telemetry,
  deltaSummary,
  filterMode,
  beatStartSecByMoment,
  selectedTrackId,
  selectedMomentNumber,
  heatmapMode: controlledHeatmapMode,
  onChangeHeatmapMode,
  inspectorCollapsed = false,
  onOpenInspector,
  onSelectTrack,
  onSelectMoment,
  onSelectCell,
  onExcludeTrack,
  onExcludeMoment,
  matchesItemFilter,
}: EvalExecutionMatrixProps) {
  const labels = UI_LABELS.eval.results;
  const [uncontrolledHeatmapMode, setUncontrolledHeatmapMode] = useState<EvalHeatmapMode>('avg');
  const [hoveredCell, setHoveredCell] = useState<EvalTrackMomentCell | null>(null);

  const heatmapMode = controlledHeatmapMode ?? uncontrolledHeatmapMode;
  const setHeatmapMode = onChangeHeatmapMode ?? setUncontrolledHeatmapMode;
  const effectiveMode: EvalHeatmapMode =
    heatmapMode === 'delta' && !deltaSummary ? 'avg' : heatmapMode;

  const visibleMoments =
    filterMode === 'all'
      ? telemetry.temporal.moments
      : telemetry.temporal.moments.filter((m) =>
          telemetry.tracks.some((track) => {
            const cell = telemetry.cellsByKey[makeTrackCellKey(track.trackId, m.momentNumber)];
            return cell ? cell.items.some((it) => matchesItemFilter(it.key)) : false;
          })
        );

  const visibleTracks =
    filterMode === 'all'
      ? telemetry.tracks
      : telemetry.tracks.filter((track) =>
          visibleMoments.some((m) => {
            const cell = telemetry.cellsByKey[makeTrackCellKey(track.trackId, m.momentNumber)];
            return cell ? cell.items.some((it) => matchesItemFilter(it.key)) : false;
          })
        );

  const momentCount = visibleMoments.length;
  const gridTemplateColumns = `116px repeat(${Math.max(1, momentCount)}, minmax(62px, 1fr)) 104px`;

  const renderTrackChip = (track: EvalDynamicTrack) => {
    const accent = getTrackAccentClasses(track.group, track.label);
    const isSelected = selectedTrackId === track.trackId && selectedMomentNumber === null;

    return (
      <div className="relative group/track">
        <button
          type="button"
          onClick={() => onSelectTrack(track.trackId)}
          title={`${track.label}: ${track.passed}/${track.activeCount} passed`}
          className={`w-full flex items-center gap-1.5 rounded-lg border pl-2 ${
            onExcludeTrack ? 'pr-5' : 'pr-2'
          } py-1.5 text-left transition-all cursor-pointer ${
            isSelected
              ? 'border-text-main bg-surface-muted ring-1 ring-text-main/30'
              : 'border-border-subtle bg-app/70 hover:bg-surface-subtle'
          }`}
        >
          <span className={`h-2 w-2 rounded-full shrink-0 ${accent.dotClass}`} />
          <span className="font-mono text-[10.5px] font-bold text-text-main truncate">
            {track.group === 'tag' ? `[${track.label}]` : track.label}
          </span>
        </button>

        {onExcludeTrack && (
          <button
            type="button"
            onClick={() => onExcludeTrack(track.trackId)}
            aria-label={labels.hideTrackAria(track.label)}
            title={labels.hideTrackAria(track.label)}
            className="absolute right-1 top-1/2 -translate-y-1/2 h-4 w-4 rounded flex items-center justify-center opacity-0 group-hover/track:opacity-100 focus-visible:opacity-100 text-text-faint hover:text-rose-500 hover:bg-surface transition-all cursor-pointer"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        )}
      </div>
    );
  };

  return (
    <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-3">
      {/* Header + Mode Switcher + Hover HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <BarChart3 className="h-3.5 w-3.5 text-violet-500 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-text-muted">
                {labels.matrixTitle}
              </h3>
              <span className="font-mono text-[10px] text-text-faint">
                {labels.matrixSubtitle(visibleTracks.length, visibleMoments.length)}
              </span>
            </div>
            <div className="text-[10px] font-mono text-text-faint min-h-[14px]">
              {hoveredCell ? (
                <span className="text-text-body">
                  {`M${hoveredCell.momentNumber} · ${hoveredCell.trackId.replace(/^TAG:/, '')} · ${
                    hoveredCell.activeCount
                  } ${hoveredCell.activeCount === 1 ? 'check' : 'checks'} · avg ${
                    hoveredCell.avgNoul !== null ? hoveredCell.avgNoul.toFixed(2) : '—'
                  }${
                    hoveredCell.minNoul !== null
                      ? ` · min ${hoveredCell.minNoul.toFixed(2)}`
                      : ''
                  }${hoveredCell.hasBimodalSplit ? ` · ${labels.matrixSplitBadge}` : ''}`}
                </span>
              ) : (
                labels.matrixHoverEmpty
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className={UI_TOKENS.button.segmentedGroup}>
            <button
              type="button"
              onClick={() => setHeatmapMode('avg')}
              title={labels.tooltipModeAvg}
              className={
                effectiveMode === 'avg'
                  ? UI_TOKENS.button.segmentedCompactItemActive
                  : UI_TOKENS.button.segmentedCompactItem
              }
            >
              {labels.matrixModeAvg}
            </button>
            <button
              type="button"
              onClick={() => setHeatmapMode('min')}
              title={labels.tooltipModeMin}
              className={
                effectiveMode === 'min'
                  ? UI_TOKENS.button.segmentedCompactItemActive
                  : UI_TOKENS.button.segmentedCompactItem
              }
            >
              {labels.matrixModeMin}
            </button>
            {deltaSummary && (
              <button
                type="button"
                onClick={() => setHeatmapMode('delta')}
                title={labels.tooltipModeDelta}
                className={
                  effectiveMode === 'delta'
                    ? UI_TOKENS.button.segmentedCompactItemActive
                    : UI_TOKENS.button.segmentedCompactItem
                }
              >
                {labels.matrixModeDelta}
              </button>
            )}
          </div>

          {inspectorCollapsed && onOpenInspector && (
            <button
              type="button"
              onClick={onOpenInspector}
              className={UI_TOKENS.button.compactPill}
            >
              <PanelRightOpen className="h-3 w-3 text-violet-500" />
              <span>{labels.inspectorShowButton}</span>
            </button>
          )}
        </div>
      </div>

      {visibleMoments.length === 0 || visibleTracks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-main bg-app/50 p-6 text-center text-xs text-text-muted">
          {labels.noMatchFilter}
        </div>
      ) : (
        <div
          className="overflow-x-auto auteur-pane-scroll rounded-xl border border-border-subtle bg-app/45 p-2"
          onMouseLeave={() => setHoveredCell(null)}
        >
          <div className="space-y-1.5 min-w-fit">
            {/* Column Headers (M1..Mn) */}
            <div className="grid items-end gap-1.5" style={{gridTemplateColumns}}>
              <div className="sticky left-0 z-10 bg-surface/95 backdrop-blur-xs rounded-md px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-text-faint">
                {labels.matrixMomentCol}
              </div>

              {visibleMoments.map((m) => {
                const isMomentSelected =
                  selectedMomentNumber === m.momentNumber && selectedTrackId === null;
                const estSec = beatStartSecByMoment.get(m.momentNumber);
                return (
                  <div key={m.momentNumber} className="relative group/moment">
                    <button
                      type="button"
                      onClick={() => onSelectMoment(m.momentNumber)}
                      title={`${m.macroStateId} · ${m.cameraLabel} (${m.transition})`}
                      className={`w-full rounded-lg border px-1.5 py-1 text-center transition-all cursor-pointer ${
                        isMomentSelected
                          ? 'border-text-main bg-surface ring-1 ring-text-main/30'
                          : 'border-transparent hover:border-border-subtle hover:bg-surface/70'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1 font-mono text-[10.5px] font-bold text-text-main">
                        <span>{m.macroStateId}</span>
                        {estSec !== undefined && (
                          <span className="text-[9px] font-normal text-text-faint">
                            {formatTimelineClock(estSec)}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[9px] text-text-faint max-w-[80px] mx-auto">
                        {m.cameraLabel}
                      </div>
                    </button>

                    {onExcludeMoment && (
                      <button
                        type="button"
                        onClick={() => onExcludeMoment(m.momentNumber)}
                        aria-label={labels.hideMomentAria(m.macroStateId)}
                        title={labels.hideMomentAria(m.macroStateId)}
                        className="absolute -top-1 -right-1 z-10 h-4 w-4 rounded-full border border-border-main bg-surface shadow-2xs flex items-center justify-center opacity-0 group-hover/moment:opacity-100 focus-visible:opacity-100 text-text-faint hover:text-rose-500 transition-all cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              <div className="px-2 py-1 text-right text-[9.5px] font-bold uppercase tracking-wider text-text-faint">
                {labels.matrixTotalCol}
              </div>
            </div>

            {/* Dynamic Track Rows */}
            {visibleTracks.map((track, rowIdx) => {
              const trackMarginalVal =
                effectiveMode === 'min'
                  ? track.minNoul
                  : effectiveMode === 'delta'
                    ? track.deltaAvgNoul
                    : track.avgNoul;
              const trackBarPct =
                track.avgNoul !== null ? Math.round(track.avgNoul * 100) : 0;
              const trackBand =
                track.avgNoul === null
                  ? null
                  : track.avgNoul >= 0.7
                    ? 'pass'
                    : track.avgNoul >= 0.4
                      ? 'partial'
                      : 'fail';
              const trackDelta = formatDeltaBadge(track.deltaAvgNoul);

              return (
                <div
                  key={track.trackId}
                  className="grid items-center gap-1.5"
                  style={{gridTemplateColumns}}
                >
                  <div className="sticky left-0 z-10 bg-surface/95 backdrop-blur-xs rounded-lg">
                    {renderTrackChip(track)}
                  </div>

                  {visibleMoments.map((m) => {
                    const cell =
                      telemetry.cellsByKey[makeTrackCellKey(track.trackId, m.momentNumber)];

                    if (!cell || cell.totalCount === 0) {
                      return (
                        <div
                          key={m.momentNumber}
                          title={labels.matrixEmptyCellTitle}
                          className="h-[42px] flex items-center justify-center"
                        >
                          <span className="h-1 w-1 rounded-full bg-border-main/60" />
                        </div>
                      );
                    }

                    const isSelected =
                      selectedTrackId === track.trackId &&
                      selectedMomentNumber === m.momentNumber;
                    const isTrackHighlighted =
                      selectedTrackId === track.trackId && selectedMomentNumber === null;
                    const isMomentHighlighted =
                      selectedMomentNumber === m.momentNumber && selectedTrackId === null;
                    const allMuted = cell.activeCount === 0 && cell.mutedCount > 0;

                    let displayText = '—';
                    let tileClass = getBandBadgeClasses(cell.band, allMuted);
                    if (allMuted) {
                      displayText = 'muted';
                    } else if (effectiveMode === 'min') {
                      displayText = cell.minNoul !== null ? cell.minNoul.toFixed(2) : '—';
                      const minBand =
                        cell.minNoul === null
                          ? null
                          : cell.minNoul >= 0.7
                            ? 'pass'
                            : cell.minNoul >= 0.4
                              ? 'partial'
                              : 'fail';
                      tileClass = getBandBadgeClasses(minBand, false);
                    } else if (effectiveMode === 'delta') {
                      const d = formatDeltaBadge(cell.deltaAvgNoul);
                      displayText = d ? d.text : '0.00';
                      tileClass = getDeltaTileClasses(cell.deltaAvgNoul);
                    } else {
                      displayText = cell.avgNoul !== null ? cell.avgNoul.toFixed(2) : '—';
                    }

                    return (
                      <button
                        key={m.momentNumber}
                        type="button"
                        onMouseEnter={() => setHoveredCell(cell)}
                        onClick={() => onSelectCell(track.trackId, m.momentNumber)}
                        className={`relative h-[42px] rounded-lg border px-1.5 py-1 flex flex-col justify-between transition-all cursor-pointer ${tileClass} ${
                          isSelected
                            ? 'ring-2 ring-text-main shadow-xs scale-[1.02]'
                            : isTrackHighlighted || isMomentHighlighted
                              ? 'ring-1 ring-text-main/35'
                              : 'hover:brightness-105'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 w-full">
                          <span className="font-mono text-[10.5px] font-bold leading-none tabular-nums">
                            {displayText}
                          </span>
                          {cell.hasBimodalSplit && (
                            <span
                              title={labels.matrixSplitBadge}
                              className="h-1.5 w-1.5 rounded-full bg-amber-400 ring-1 ring-rose-500/70 shrink-0"
                            />
                          )}
                        </div>

                        {/* Sub-State Micro-Pip Cluster */}
                        <div className="w-full h-2.5 flex items-end gap-[2px]">
                          {cell.items.map((it, pipIdx) => {
                            const pipHeightPct =
                              it.muted || it.noul === null
                                ? 28
                                : Math.max(24, Math.round(it.noul * 100));
                            return (
                              <span
                                key={it.key}
                                style={{
                                  height: `${pipHeightPct}%`,
                                  animationDelay: `${Math.min(180, (rowIdx * 4 + pipIdx) * 18)}ms`,
                                }}
                                className={`flex-1 max-w-[10px] rounded-[2px] auteur-eval-pip-pop ${getBandFillClass(
                                  it.band,
                                  it.muted
                                )}`}
                              />
                            );
                          })}
                        </div>
                      </button>
                    );
                  })}

                  {/* Right-Hand Track Marginal Bar */}
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track.trackId)}
                    className="rounded-lg border border-border-subtle bg-surface/80 px-2 py-1 text-right hover:bg-surface-subtle transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
                      <span className="text-text-faint">{`${track.passed}/${track.activeCount}`}</span>
                      <span className="font-bold text-text-main">
                        {effectiveMode === 'delta'
                          ? trackDelta?.text ?? '0.00'
                          : trackMarginalVal !== null
                            ? trackMarginalVal.toFixed(2)
                            : '—'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                      <div
                        style={{
                          width: `${trackBarPct}%`,
                          animationDelay: `${rowIdx * 30}ms`,
                        }}
                        className={`h-full rounded-full auteur-eval-width-fill ${getBandFillClass(
                          trackBand,
                          track.activeCount === 0
                        )}`}
                      />
                    </div>
                  </button>
                </div>
              );
            })}

            {/* Bottom Moment Fidelity Marginal Bars (Clip Flow) */}
            <div
              className="grid items-end gap-1.5 pt-1.5 border-t border-border-subtle/70"
              style={{gridTemplateColumns}}
            >
              <div
                title={labels.tooltipClipFlow}
                className="sticky left-0 z-10 bg-surface/95 backdrop-blur-xs px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-text-faint cursor-help"
              >
                {labels.matrixMomentMarginalLabel}
              </div>

              {visibleMoments.map((m, colIdx) => {
                const pct = m.avgNoul !== null ? Math.round(m.avgNoul * 100) : 0;
                const d = formatDeltaBadge(m.deltaAvgNoul);
                return (
                  <button
                    key={m.momentNumber}
                    type="button"
                    onClick={() => onSelectMoment(m.momentNumber)}
                    className="flex flex-col items-center gap-0.5 px-1 py-0.5 rounded-md hover:bg-surface/70 transition-colors cursor-pointer"
                  >
                    <div className="w-full h-5 rounded bg-surface-muted/80 flex items-end overflow-hidden p-[2px]">
                      <div
                        style={{
                          height: `${Math.max(10, pct)}%`,
                          animationDelay: `${colIdx * 28}ms`,
                        }}
                        className={`w-full rounded-[2px] auteur-eval-bar-rise ${getBandFillClass(
                          m.band,
                          m.activeCount === 0
                        )}`}
                      />
                    </div>
                    <div className="flex items-center gap-1 font-mono text-[9px] tabular-nums text-text-muted">
                      <span>{`${pct}%`}</span>
                      {d && <span className={d.className}>{d.text}</span>}
                    </div>
                  </button>
                );
              })}

              <div />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
