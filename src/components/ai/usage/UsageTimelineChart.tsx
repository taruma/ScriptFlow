import {useMemo, useState} from 'react';
import {Pin, X} from 'lucide-react';
import {
  formatCacheHitPercent,
  formatEstimatedUsd,
  formatUsdBreakdown,
} from '../../../ui/aiPricing.ts';
import {
  formatCompactTokens,
  formatExactTokens,
  type UsageTimelineBucket,
} from '../../../ui/aiSessions.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import {UI_TOKENS} from '../../../ui/tokens/ui.ts';
import {
  SPEND_SERIES_COLOR,
  TOKEN_SERIES_COLOR,
  TOKEN_SERIES_ORDER,
  type TokenSeriesKey,
} from './chartPalette.ts';

type TimelineMetric = 'tokens' | 'spend';

export interface UsageTimelineChartProps {
  timeline: readonly UsageTimelineBucket[];
  activeDaysCount: number;
  peakBucketLabel: string | null;
  peakBucketTokens: number;
}

const CHART_WIDTH = 760;
const CHART_HEIGHT = 214;
const PAD_LEFT = 52;
const PAD_RIGHT = 14;
const PAD_TOP = 14;
const PAD_BOTTOM = 28;
const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exp = Math.floor(Math.log10(value));
  const pow = Math.pow(10, exp);
  const norm = value / pow;
  if (norm <= 1.2) return 1.2 * pow;
  if (norm <= 1.5) return 1.5 * pow;
  if (norm <= 2) return 2 * pow;
  if (norm <= 2.5) return 2.5 * pow;
  if (norm <= 3) return 3 * pow;
  if (norm <= 5) return 5 * pow;
  if (norm <= 7.5) return 7.5 * pow;
  return 10 * pow;
}

export function UsageTimelineChart({
  timeline,
  activeDaysCount,
  peakBucketLabel,
  peakBucketTokens,
}: UsageTimelineChartProps) {
  const labels = UI_LABELS.ai.usage;
  const [metric, setMetric] = useState<TimelineMetric>('tokens');
  const [enabledSeries, setEnabledSeries] = useState<Record<TokenSeriesKey, boolean>>({
    cachedTokens: true,
    nonCachedInputTokens: true,
    toolUseTokens: true,
    outputTokens: true,
    thoughtTokens: true,
  });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  const seriesLabelMap: Record<TokenSeriesKey, string> = {
    cachedTokens: labels.timelineSeriesCached,
    nonCachedInputTokens: labels.timelineSeriesFresh,
    toolUseTokens: labels.timelineSeriesToolUse,
    outputTokens: labels.timelineSeriesOutput,
    thoughtTokens: labels.timelineSeriesThought,
  };

  const toggleSeries = (key: TokenSeriesKey) => {
    setEnabledSeries((prev) => {
      const next = {...prev, [key]: !prev[key]};
      // Always keep at least one series active
      if (!Object.values(next).some(Boolean)) {
        return prev;
      }
      return next;
    });
  };

  const bucketTotals = useMemo(
    () =>
      timeline.map((b) => {
        if (metric === 'spend') {
          return b.totalCostUsd;
        }
        let sum = 0;
        for (const key of TOKEN_SERIES_ORDER) {
          if (enabledSeries[key]) {
            sum += b[key];
          }
        }
        return sum;
      }),
    [timeline, metric, enabledSeries]
  );

  const maxValue = useMemo(() => {
    const rawMax = bucketTotals.reduce((m, v) => Math.max(m, v), 0);
    if (rawMax <= 0) return metric === 'spend' ? 0.01 : 1000;
    return niceCeil(rawMax);
  }, [bucketTotals, metric]);

  const yTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      ratio,
      value: maxValue * ratio,
      y: PAD_TOP + PLOT_HEIGHT * (1 - ratio),
    }));
  }, [maxValue]);

  const xLabelStride = useMemo(() => {
    if (timeline.length <= 8) return 1;
    if (timeline.length <= 15) return 2;
    if (timeline.length <= 31) return 5;
    return Math.ceil(timeline.length / 8);
  }, [timeline.length]);

  const stepWidth = timeline.length > 0 ? PLOT_WIDTH / timeline.length : PLOT_WIDTH;
  const barWidth = Math.max(4, Math.min(34, stepWidth * 0.62));

  const spendLinePoints = useMemo(() => {
    if (metric !== 'spend' || timeline.length === 0) return '';
    return timeline
      .map((b, i) => {
        const cx = PAD_LEFT + stepWidth * (i + 0.5);
        const y = PAD_TOP + PLOT_HEIGHT - (b.totalCostUsd / maxValue) * PLOT_HEIGHT;
        return `${cx.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [metric, timeline, stepWidth, maxValue]);

  const activeIndex = hoveredIndex ?? pinnedIndex;
  const activeBucket =
    activeIndex !== null && activeIndex >= 0 && activeIndex < timeline.length
      ? timeline[activeIndex]
      : null;

  const pinnedBucket =
    pinnedIndex !== null && pinnedIndex >= 0 && pinnedIndex < timeline.length
      ? timeline[pinnedIndex]
      : null;

  const formatYAxis = (val: number): string => {
    if (metric === 'spend') {
      if (val === 0) return '$0';
      if (val < 0.01) return `$${val.toFixed(4)}`;
      if (val < 1) return `$${val.toFixed(2)}`;
      return `$${val.toFixed(1)}`;
    }
    return formatCompactTokens(val);
  };

  return (
    <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-serif text-[13.5px] font-bold text-text-main">
              {labels.timelineTitle}
            </h3>
            <span className="rounded-md border border-border-subtle bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-text-muted tabular-nums">
              {labels.timelineActiveDays(activeDaysCount)}
            </span>
            {peakBucketLabel && peakBucketTokens > 0 && (
              <span className="font-mono text-[10px] text-text-faint tabular-nums">
                {labels.timelinePeakLabel(peakBucketLabel, formatCompactTokens(peakBucketTokens))}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {metric === 'tokens' && (
            <div className="flex items-center gap-1 flex-wrap">
              {TOKEN_SERIES_ORDER.map((key) => {
                const enabled = enabledSeries[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={enabled}
                    onClick={() => toggleSeries(key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10.5px] font-medium transition-all cursor-pointer ${
                      enabled
                        ? 'border-border-main bg-surface-subtle text-text-body hover:text-text-main'
                        : 'border-border-subtle bg-surface text-text-faint opacity-50 hover:opacity-80'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-xs shrink-0"
                      style={{backgroundColor: TOKEN_SERIES_COLOR[key]}}
                    />
                    <span>{seriesLabelMap[key]}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div
            role="tablist"
            aria-label={labels.timelineMetricAria}
            className={UI_TOKENS.button.segmentedGroup}
          >
            {(
              [
                {id: 'tokens', label: labels.timelineMetricTokens},
                {id: 'spend', label: labels.timelineMetricSpend},
              ] as const
            ).map((opt) => {
              const active = metric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMetric(opt.id)}
                  className={
                    active
                      ? `${UI_TOKENS.button.segmentedItemActive} !text-[11px] !py-0.5 !px-2`
                      : `${UI_TOKENS.button.segmentedItem} !text-[11px] !py-0.5 !px-2`
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div
        className="relative w-full select-none"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="w-full h-auto block overflow-visible"
          role="img"
          aria-label={labels.timelineTitle}
        >
          {/* Horizontal Blueprint Gridlines & Y Ticks */}
          {yTicks.map((tick) => (
            <g key={tick.ratio}>
              <line
                x1={PAD_LEFT}
                y1={tick.y}
                x2={CHART_WIDTH - PAD_RIGHT}
                y2={tick.y}
                stroke="var(--border-main)"
                strokeWidth={tick.ratio === 0 ? 1 : 0.75}
                strokeDasharray={tick.ratio === 0 ? undefined : '3 3'}
                strokeOpacity={tick.ratio === 0 ? 0.9 : 0.65}
              />
              <text
                x={PAD_LEFT - 7}
                y={tick.y + 3.5}
                textAnchor="end"
                fill="var(--text-faint)"
                style={{fontSize: 9.5, fontFamily: 'var(--font-mono, monospace)'}}
              >
                {formatYAxis(tick.value)}
              </text>
            </g>
          ))}

          {/* Bars & Hover Bands */}
          {timeline.map((bucket, idx) => {
            const xSlot = PAD_LEFT + idx * stepWidth;
            const xBar = xSlot + (stepWidth - barWidth) / 2;
            const isActive = activeIndex === idx;
            const isDimmed = activeIndex !== null && !isActive;

            let yCursor = PAD_TOP + PLOT_HEIGHT;

            return (
              <g
                key={bucket.key}
                style={{cursor: 'pointer'}}
                onMouseEnter={() => setHoveredIndex(idx)}
                onClick={() => setPinnedIndex((prev) => (prev === idx ? null : idx))}
              >
                {/* Invisible full-height hover hit band */}
                <rect
                  x={xSlot}
                  y={PAD_TOP}
                  width={stepWidth}
                  height={PLOT_HEIGHT}
                  fill={isActive ? 'var(--surface-muted)' : 'transparent'}
                  fillOpacity={isActive ? 0.55 : 0}
                  rx={4}
                />

                {metric === 'tokens' ? (
                  TOKEN_SERIES_ORDER.map((seriesKey) => {
                    if (!enabledSeries[seriesKey]) return null;
                    const value = bucket[seriesKey];
                    if (value <= 0) return null;
                    const segH = Math.max(1.5, (value / maxValue) * PLOT_HEIGHT);
                    yCursor -= segH;
                    return (
                      <rect
                        key={seriesKey}
                        x={xBar}
                        y={yCursor}
                        width={barWidth}
                        height={segH}
                        rx={1.5}
                        fill={TOKEN_SERIES_COLOR[seriesKey]}
                        opacity={isDimmed ? 0.42 : 0.94}
                        style={{transition: 'opacity 140ms ease, height 180ms ease, y 180ms ease'}}
                      />
                    );
                  })
                ) : bucket.totalCostUsd > 0 ? (
                  <rect
                    x={xBar}
                    y={PAD_TOP + PLOT_HEIGHT - Math.max(2, (bucket.totalCostUsd / maxValue) * PLOT_HEIGHT)}
                    width={barWidth}
                    height={Math.max(2, (bucket.totalCostUsd / maxValue) * PLOT_HEIGHT)}
                    rx={2.5}
                    fill={SPEND_SERIES_COLOR}
                    opacity={isDimmed ? 0.32 : isActive ? 0.92 : 0.65}
                    style={{transition: 'opacity 140ms ease'}}
                  />
                ) : null}

                {/* Pinned marker dot above bar */}
                {pinnedIndex === idx && (
                  <circle
                    cx={xSlot + stepWidth / 2}
                    cy={PAD_TOP + 4}
                    r={2.5}
                    fill="var(--text-main)"
                  />
                )}

                {/* X-axis label */}
                {(idx % xLabelStride === 0 || idx === timeline.length - 1) && (
                  <text
                    x={xSlot + stepWidth / 2}
                    y={CHART_HEIGHT - 8}
                    textAnchor="middle"
                    fill={isActive ? 'var(--text-main)' : 'var(--text-faint)'}
                    fontWeight={isActive ? 600 : 400}
                    style={{fontSize: 9.5, fontFamily: 'var(--font-mono, monospace)'}}
                  >
                    {bucket.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Spend Trend Line Overlay */}
          {metric === 'spend' && spendLinePoints && (
            <>
              <polyline
                fill="none"
                stroke={SPEND_SERIES_COLOR}
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={spendLinePoints}
                opacity={0.85}
                pointerEvents="none"
              />
              {activeIndex !== null && timeline[activeIndex] && (
                <circle
                  cx={PAD_LEFT + stepWidth * (activeIndex + 0.5)}
                  cy={
                    PAD_TOP +
                    PLOT_HEIGHT -
                    (timeline[activeIndex].totalCostUsd / maxValue) * PLOT_HEIGHT
                  }
                  r={4}
                  fill="var(--surface)"
                  stroke={SPEND_SERIES_COLOR}
                  strokeWidth={2}
                  pointerEvents="none"
                />
              )}
            </>
          )}
        </svg>

        {/* Floating Hover Tooltip */}
        {hoveredIndex !== null && activeBucket && (
          <div
            className={`pointer-events-none absolute top-2 z-20 w-56 rounded-xl border border-border-main bg-surface/95 backdrop-blur-xs p-2.5 shadow-lg text-[11px] ${
              hoveredIndex > timeline.length * 0.58 ? 'left-3' : 'right-3'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-border-subtle">
              <span className="font-semibold text-text-main truncate">{activeBucket.fullLabel}</span>
              <span className="font-mono text-[10px] text-text-muted tabular-nums shrink-0">
                {formatEstimatedUsd(activeBucket.totalCostUsd)}
              </span>
            </div>

            <div className="space-y-1 font-mono text-[10.5px] tabular-nums">
              {TOKEN_SERIES_ORDER.map((key) => {
                const val = activeBucket[key];
                if (val <= 0) return null;
                return (
                  <div key={key} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-text-muted font-sans">
                      <span
                        className="h-2 w-2 rounded-xs shrink-0"
                        style={{backgroundColor: TOKEN_SERIES_COLOR[key]}}
                      />
                      <span>{seriesLabelMap[key]}</span>
                    </span>
                    <span className="text-text-main font-medium">{formatExactTokens(val)}</span>
                  </div>
                );
              })}

              <div className="pt-1 mt-1 border-t border-border-subtle flex items-center justify-between text-[10px] text-text-muted">
                <span>
                  {activeBucket.turnCount}T / {activeBucket.quickScanCount}S
                </span>
                <span>
                  {activeBucket.cacheHitRate !== null
                    ? `${formatCacheHitPercent(activeBucket.cacheHitRate)} cache`
                    : `${formatCompactTokens(activeBucket.totalTokens)} tok`}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pinned Bucket Inspector Strip or Subtle Hint */}
      {pinnedBucket ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 font-semibold text-text-main">
              <Pin className="h-3 w-3 text-text-faint" />
              {pinnedBucket.fullLabel}
            </span>
            <span className="font-mono text-text-body tabular-nums">
              {formatExactTokens(pinnedBucket.totalTokens)} tok
            </span>
            <span className="font-mono text-text-muted tabular-nums">
              {formatUsdBreakdown(pinnedBucket.totalCostUsd)}
            </span>
            {pinnedBucket.cacheHitRate !== null && (
              <span className="font-mono text-[10.5px] text-[var(--phase-aesthetic-text)] tabular-nums">
                {formatCacheHitPercent(pinnedBucket.cacheHitRate)} cache · saved{' '}
                {formatUsdBreakdown(pinnedBucket.cacheSavingsUsd)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPinnedIndex(null)}
            className="inline-flex items-center gap-1 text-[10.5px] font-medium text-text-muted hover:text-text-main cursor-pointer"
          >
            <X className="h-3 w-3" />
            <span>{labels.timelinePinnedClear}</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-end text-[10px] text-text-faint">
          <span>{labels.timelinePinHint}</span>
        </div>
      )}
    </section>
  );
}
