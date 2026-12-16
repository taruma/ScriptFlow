import {useId, useState} from 'react';
import {Activity, ChevronDown, ChevronRight, TrendingDown, TrendingUp} from 'lucide-react';
import type {EvalDeltaSummary, EvalTelemetryModel} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';

interface EvalTelemetryStripProps {
  telemetry: EvalTelemetryModel;
  deltaSummary: EvalDeltaSummary | null;
  selectedMomentNumber: number | null;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onSelectMoment: (momentNumber: number) => void;
}

export function EvalTelemetryStrip({
  telemetry,
  deltaSummary,
  selectedMomentNumber,
  collapsed = false,
  onToggleCollapse,
  onSelectMoment,
}: EvalTelemetryStripProps) {
  const labels = UI_LABELS.eval.results;
  const gradientId = useId().replace(/:/g, '');
  const [hoveredBin, setHoveredBin] = useState<number | null>(null);
  const [hoveredMoment, setHoveredMoment] = useState<number | null>(null);

  const {distribution, temporal} = telemetry;
  const maxBin = Math.max(1, ...distribution.histogramBins);
  const totalActive = Math.max(1, distribution.totalActive);

  const passPct = (distribution.passed / totalActive) * 100;
  const partialPct = (distribution.partial / totalActive) * 100;
  const failPct = (distribution.failed / totalActive) * 100;

  const meanStr = distribution.meanNoul !== null ? distribution.meanNoul.toFixed(2) : '—';
  const stdStr = distribution.stdDevNoul !== null ? distribution.stdDevNoul.toFixed(2) : '—';
  const confPct =
    distribution.meanModelConfidence !== null
      ? Math.round(distribution.meanModelConfidence * 100)
      : null;

  // Temporal SVG geometry (compact crisp viewBox)
  const svgW = 320;
  const svgH = 74;
  const padX = 14;
  const padTop = 8;
  const padBottom = 16;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBottom;

  const moments = temporal.moments;
  const getX = (idx: number) =>
    moments.length <= 1
      ? padX + plotW / 2
      : padX + (idx / (moments.length - 1)) * plotW;
  const getY = (val: number) => padTop + (1 - Math.max(0, Math.min(1, val))) * plotH;

  const validPoints = moments
    .map((m, idx) => ({m, idx}))
    .filter((pt) => pt.m.avgNoul !== null);

  const linePoints = validPoints
    .map(({m, idx}) => `${getX(idx).toFixed(1)},${getY(m.avgNoul as number).toFixed(1)}`)
    .join(' ');

  const areaPath =
    validPoints.length >= 2
      ? `M ${getX(validPoints[0].idx).toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        validPoints
          .map(({m, idx}) => `L ${getX(idx).toFixed(1)},${getY(m.avgNoul as number).toFixed(1)}`)
          .join(' ') +
        ` L ${getX(validPoints[validPoints.length - 1].idx).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : '';

  const baselinePoints = deltaSummary
    ? moments
        .map((m, idx) => ({m, idx}))
        .filter((pt) => pt.m.baselineAvgNoul !== null)
        .map(
          ({m, idx}) =>
            `${getX(idx).toFixed(1)},${getY(m.baselineAvgNoul as number).toFixed(1)}`
        )
        .join(' ')
    : '';

  const activeHoveredMoment =
    hoveredMoment !== null
      ? moments.find((m) => m.momentNumber === hoveredMoment) ?? null
      : null;

  const slope = temporal.slopePerMoment;
  const slopeSign = slope !== null && slope > 0 ? '+' : '';
  const slopeColor =
    slope === null
      ? 'text-text-faint'
      : slope >= 0.02
        ? 'text-emerald-600 dark:text-emerald-400'
        : slope <= -0.02
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-text-muted';

  if (collapsed && onToggleCollapse) {
    return (
      <section className="rounded-2xl border border-border-main bg-surface overflow-hidden">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={labels.telemetryToggleAria}
          className="w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-left hover:bg-surface-subtle/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-text-faint shrink-0" />
            <Activity className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-text-muted">
              {labels.telemetrySummaryTitle}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
            <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-semibold text-text-main">
              {labels.telemetryMeanLabel(meanStr, stdStr)}
            </span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {labels.telemetryPassBucket(distribution.passed)}
            </span>
            <span className="text-rose-600 dark:text-rose-400">
              {labels.telemetryFailBucket(distribution.failed)}
            </span>
            {slope !== null && (
              <span className={`font-bold ${slopeColor}`}>
                {labels.telemetrySlopeLabel(`${slopeSign}${slope.toFixed(2)}`)}
              </span>
            )}
          </div>
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-2">
      {onToggleCollapse && (
        <div className="flex items-center justify-between px-0.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={labels.telemetryToggleAria}
            className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-text-faint hover:text-text-main cursor-pointer"
          >
            <ChevronDown className="h-3 w-3" />
            <span>{labels.telemetrySummaryTitle}</span>
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
      {/* 1. Probability Density & Confidence Distribution */}
      <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-text-muted">
              {labels.telemetryDistributionTitle}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
            <span
              title={labels.tooltipMeanStd}
              className="rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 font-semibold text-text-main cursor-help"
            >
              {labels.telemetryMeanLabel(meanStr, stdStr)}
            </span>
            {confPct !== null && (
              <span
                title={labels.tooltipModelConf}
                className="rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 text-text-muted cursor-help"
              >
                {labels.telemetryConfLabel(confPct)}
              </span>
            )}
            {distribution.bimodalCellCount > 0 && (
              <span
                title={labels.tooltipBimodal}
                className="rounded-md border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300 cursor-help"
              >
                {labels.telemetryBimodalBadge(distribution.bimodalCellCount)}
              </span>
            )}
          </div>
        </div>

        {/* 3-Band Stacked Proportion Bar */}
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted flex">
            {passPct > 0 && (
              <div
                style={{width: `${passPct}%`}}
                className="h-full bg-emerald-500 auteur-eval-width-fill"
              />
            )}
            {partialPct > 0 && (
              <div
                style={{width: `${partialPct}%`, animationDelay: '45ms'}}
                className="h-full bg-amber-500 auteur-eval-width-fill"
              />
            )}
            {failPct > 0 && (
              <div
                style={{width: `${failPct}%`, animationDelay: '90ms'}}
                className="h-full bg-rose-500 auteur-eval-width-fill"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-text-muted">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {labels.telemetryPassBucket(distribution.passed)}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {labels.telemetryPartialBucket(distribution.partial)}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                {labels.telemetryFailBucket(distribution.failed)}
              </span>
            </div>
            <span className="text-text-faint tabular-nums">
              {hoveredBin !== null
                ? labels.telemetryBinTooltip(
                    (hoveredBin / 10).toFixed(1),
                    ((hoveredBin + 1) / 10).toFixed(1),
                    distribution.histogramBins[hoveredBin] ?? 0
                  )
                : '0.0 → 1.0'}
            </span>
          </div>
        </div>

        {/* 10-Bin Probability Density Histogram */}
        <div
          className="relative h-14 pt-1 flex items-end gap-1 rounded-xl border border-border-subtle bg-app/60 px-2 pb-1.5"
          aria-label={labels.telemetryHistogramAria}
          title={labels.tooltipHistogramThresholds}
          onMouseLeave={() => setHoveredBin(null)}
        >
          {/* Threshold lines at 0.40 and 0.70 */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-[40%] w-px border-l border-dashed border-rose-500/35"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-[70%] w-px border-l border-dashed border-emerald-500/40"
          />

          {distribution.histogramBins.map((count, binIdx) => {
            const heightPct = count === 0 ? 6 : Math.max(14, Math.round((count / maxBin) * 100));
            const barColor =
              binIdx >= 7
                ? 'bg-emerald-500/85 hover:bg-emerald-400'
                : binIdx >= 4
                  ? 'bg-amber-500/85 hover:bg-amber-400'
                  : 'bg-rose-500/85 hover:bg-rose-400';

            return (
              <div
                key={binIdx}
                onMouseEnter={() => setHoveredBin(binIdx)}
                title={labels.telemetryBinTooltip(
                  (binIdx / 10).toFixed(1),
                  ((binIdx + 1) / 10).toFixed(1),
                  count
                )}
                className="flex-1 h-full flex items-end cursor-crosshair group"
              >
                <div
                  style={{
                    height: `${heightPct}%`,
                    animationDelay: `${binIdx * 24}ms`,
                  }}
                  className={`w-full rounded-t-sm transition-colors auteur-eval-bar-rise ${
                    count === 0 ? 'bg-border-subtle/50' : barColor
                  } ${hoveredBin === binIdx ? 'ring-1 ring-text-main/50' : ''}`}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Temporal Adherence Curve */}
      <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {slope !== null && slope < -0.02 ? (
              <TrendingDown className="h-3.5 w-3.5 text-rose-500 shrink-0" />
            ) : (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            )}
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-text-muted">
              {labels.telemetryTemporalTitle}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
            {activeHoveredMoment ? (
              <span className="rounded-md border border-border-main bg-surface-subtle px-1.5 py-0.5 font-semibold text-text-main">
                {`${activeHoveredMoment.macroStateId} · ${
                  activeHoveredMoment.avgNoul !== null
                    ? activeHoveredMoment.avgNoul.toFixed(2)
                    : '—'
                } (${activeHoveredMoment.passed}/${activeHoveredMoment.activeCount})`}
              </span>
            ) : (
              <>
                {temporal.earlyAvg !== null && temporal.lateAvg !== null && (
                  <span className="rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 text-text-muted">
                    {labels.telemetryDriftEarlyLate(
                      Math.round(temporal.earlyAvg * 100),
                      Math.round(temporal.lateAvg * 100)
                    )}
                  </span>
                )}
                {slope !== null && (
                  <span
                    title={labels.tooltipTemporalDrift}
                    className={`rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 font-bold cursor-help ${slopeColor}`}
                  >
                    {labels.telemetrySlopeLabel(`${slopeSign}${slope.toFixed(2)}`)}
                  </span>
                )}
                {baselinePoints && (
                  <span className="inline-flex items-center gap-1 text-text-faint">
                    <span className="inline-block w-3 border-t border-dashed border-text-faint" />
                    {labels.telemetryBaselineLegend}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-app/60 px-2 py-1">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-[76px] overflow-visible select-none"
            onMouseLeave={() => setHoveredMoment(null)}
          >
            <defs>
              <linearGradient id={`area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgb(16 185 129)" stopOpacity="0.28" />
                <stop offset="65%" stopColor="rgb(245 158 11)" stopOpacity="0.12" />
                <stop offset="100%" stopColor="rgb(244 63 94)" stopOpacity="0.03" />
              </linearGradient>
            </defs>

            {/* Reference threshold lines (0.70 and 0.40) */}
            <line
              x1={padX}
              x2={svgW - padX}
              y1={getY(0.7)}
              y2={getY(0.7)}
              stroke="rgb(16 185 129)"
              strokeOpacity="0.32"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <line
              x1={padX}
              x2={svgW - padX}
              y1={getY(0.4)}
              y2={getY(0.4)}
              stroke="rgb(244 63 94)"
              strokeOpacity="0.32"
              strokeDasharray="3 3"
              strokeWidth="1"
            />

            {/* Baseline Ghost Curve */}
            {baselinePoints && (
              <polyline
                fill="none"
                stroke="currentColor"
                className="text-text-faint"
                strokeOpacity="0.55"
                strokeWidth="1.25"
                strokeDasharray="3 3"
                points={baselinePoints}
              />
            )}

            {/* Area Fill & Current Trajectory */}
            {areaPath && <path d={areaPath} fill={`url(#area-${gradientId})`} />}
            {linePoints && (
              <polyline
                fill="none"
                stroke="rgb(56 189 248)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="auteur-eval-line-draw"
                points={linePoints}
              />
            )}

            {/* Moment Anchors & X-axis Labels */}
            {moments.map((m, idx) => {
              const cx = getX(idx);
              const cy = m.avgNoul !== null ? getY(m.avgNoul) : padTop + plotH;
              const isSelected = selectedMomentNumber === m.momentNumber;
              const isHovered = hoveredMoment === m.momentNumber;
              const dotFill =
                m.band === 'pass'
                  ? 'rgb(16 185 129)'
                  : m.band === 'partial'
                    ? 'rgb(245 158 11)'
                    : m.band === 'fail'
                      ? 'rgb(244 63 94)'
                      : 'rgb(148 163 184)';

              return (
                <g
                  key={m.momentNumber}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredMoment(m.momentNumber)}
                  onClick={() => onSelectMoment(m.momentNumber)}
                >
                  <rect
                    x={cx - 12}
                    y={padTop}
                    width={24}
                    height={plotH + padBottom}
                    fill="transparent"
                  />
                  {m.avgNoul !== null && (
                    <>
                      {(isSelected || isHovered) && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={6.5}
                          fill={dotFill}
                          fillOpacity={0.22}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 4.2 : isHovered ? 4 : 3}
                        fill={dotFill}
                        stroke="var(--surface)"
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                  <text
                    x={cx}
                    y={svgH - 2}
                    textAnchor="middle"
                    className={`font-mono text-[8.5px] ${
                      isSelected
                        ? 'fill-text-main font-bold'
                        : 'fill-text-faint'
                    }`}
                  >
                    {`M${m.momentNumber}`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>
      </div>
    </div>
  );
}
