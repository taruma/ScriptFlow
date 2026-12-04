import {useMemo, useState} from 'react';
import type {StudioActivityBucket} from '../../../ui/aiSessions.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import {STUDIO_ACTIVITY_COLORS} from './chartPalette.ts';

export interface StudioActivityChartProps {
  timeline: readonly StudioActivityBucket[];
}

const CHART_WIDTH = 760;
const CHART_HEIGHT = 186;
const PAD_LEFT = 36;
const PAD_RIGHT = 14;
const PAD_TOP = 14;
const PAD_BOTTOM = 26;
const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

export function StudioActivityChart({timeline}: StudioActivityChartProps) {
  const labels = UI_LABELS.ai.usage;
  const [showSnapshots, setShowSnapshots] = useState(true);
  const [showScripts, setShowScripts] = useState(true);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const maxCount = useMemo(() => {
    let raw = 0;
    for (const b of timeline) {
      if (showSnapshots) raw = Math.max(raw, b.snapshotsSaved);
      if (showScripts) raw = Math.max(raw, b.scriptsUpdated);
    }
    if (raw <= 0) return 4;
    if (raw <= 5) return 5;
    if (raw <= 10) return 10;
    return Math.ceil(raw / 5) * 5;
  }, [timeline, showSnapshots, showScripts]);

  const yTicks = useMemo(
    () =>
      [0, 0.5, 1].map((ratio) => ({
        ratio,
        value: Math.round(maxCount * ratio),
        y: PAD_TOP + PLOT_HEIGHT * (1 - ratio),
      })),
    [maxCount]
  );

  const xLabelStride = useMemo(() => {
    if (timeline.length <= 8) return 1;
    if (timeline.length <= 15) return 2;
    if (timeline.length <= 31) return 5;
    return Math.ceil(timeline.length / 8);
  }, [timeline.length]);

  const stepWidth = timeline.length > 0 ? PLOT_WIDTH / timeline.length : PLOT_WIDTH;
  const pairBarWidth = Math.max(3, Math.min(16, stepWidth * 0.28));
  const hoveredBucket =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < timeline.length
      ? timeline[hoveredIndex]
      : null;

  return (
    <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-serif text-[13.5px] font-bold text-text-main">
          {labels.studioActivityTitle}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={showSnapshots}
            onClick={() =>
              setShowSnapshots((prev) => (!prev ? true : showScripts ? false : true))
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10.5px] font-medium transition-all cursor-pointer ${
              showSnapshots
                ? 'border-border-main bg-surface-subtle text-text-body'
                : 'border-border-subtle bg-surface text-text-faint opacity-50'
            }`}
          >
            <span
              className="h-2 w-2 rounded-xs shrink-0"
              style={{backgroundColor: STUDIO_ACTIVITY_COLORS.snapshotsSaved}}
            />
            <span>{labels.studioSeriesSnapshots}</span>
          </button>

          <button
            type="button"
            aria-pressed={showScripts}
            onClick={() =>
              setShowScripts((prev) => (!prev ? true : showSnapshots ? false : true))
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10.5px] font-medium transition-all cursor-pointer ${
              showScripts
                ? 'border-border-main bg-surface-subtle text-text-body'
                : 'border-border-subtle bg-surface text-text-faint opacity-50'
            }`}
          >
            <span
              className="h-2 w-2 rounded-xs shrink-0"
              style={{backgroundColor: STUDIO_ACTIVITY_COLORS.scriptsUpdated}}
            />
            <span>{labels.studioSeriesScripts}</span>
          </button>
        </div>
      </div>

      <div className="relative w-full select-none" onMouseLeave={() => setHoveredIndex(null)}>
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="w-full h-auto block overflow-visible"
          role="img"
          aria-label={labels.studioActivityTitle}
        >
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
                {tick.value}
              </text>
            </g>
          ))}

          {timeline.map((bucket, idx) => {
            const xSlot = PAD_LEFT + idx * stepWidth;
            const center = xSlot + stepWidth / 2;
            const isHovered = hoveredIndex === idx;
            const isDimmed = hoveredIndex !== null && !isHovered;
            const bothVisible = showSnapshots && showScripts;

            const snapH =
              showSnapshots && bucket.snapshotsSaved > 0
                ? Math.max(2, (bucket.snapshotsSaved / maxCount) * PLOT_HEIGHT)
                : 0;
            const scriptH =
              showScripts && bucket.scriptsUpdated > 0
                ? Math.max(2, (bucket.scriptsUpdated / maxCount) * PLOT_HEIGHT)
                : 0;

            return (
              <g
                key={bucket.key}
                style={{cursor: 'pointer'}}
                onMouseEnter={() => setHoveredIndex(idx)}
              >
                <rect
                  x={xSlot}
                  y={PAD_TOP}
                  width={stepWidth}
                  height={PLOT_HEIGHT}
                  fill={isHovered ? 'var(--surface-muted)' : 'transparent'}
                  fillOpacity={isHovered ? 0.55 : 0}
                  rx={4}
                />

                {snapH > 0 && (
                  <rect
                    x={bothVisible ? center - pairBarWidth - 1 : center - pairBarWidth / 2}
                    y={PAD_TOP + PLOT_HEIGHT - snapH}
                    width={pairBarWidth}
                    height={snapH}
                    rx={2}
                    fill={STUDIO_ACTIVITY_COLORS.snapshotsSaved}
                    opacity={isDimmed ? 0.4 : 0.92}
                  />
                )}

                {scriptH > 0 && (
                  <rect
                    x={bothVisible ? center + 1 : center - pairBarWidth / 2}
                    y={PAD_TOP + PLOT_HEIGHT - scriptH}
                    width={pairBarWidth}
                    height={scriptH}
                    rx={2}
                    fill={STUDIO_ACTIVITY_COLORS.scriptsUpdated}
                    opacity={isDimmed ? 0.4 : 0.92}
                  />
                )}

                {(idx % xLabelStride === 0 || idx === timeline.length - 1) && (
                  <text
                    x={center}
                    y={CHART_HEIGHT - 6}
                    textAnchor="middle"
                    fill={isHovered ? 'var(--text-main)' : 'var(--text-faint)'}
                    fontWeight={isHovered ? 600 : 400}
                    style={{fontSize: 9.5, fontFamily: 'var(--font-mono, monospace)'}}
                  >
                    {bucket.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {hoveredIndex !== null && hoveredBucket && (
          <div
            className={`pointer-events-none absolute top-2 z-20 w-52 rounded-xl border border-border-main bg-surface/95 backdrop-blur-xs p-2.5 shadow-lg text-[11px] ${
              hoveredIndex > timeline.length * 0.58 ? 'left-3' : 'right-3'
            }`}
          >
            <div className="font-semibold text-text-main pb-1 mb-1 border-b border-border-subtle truncate">
              {hoveredBucket.fullLabel}
            </div>
            <div className="space-y-1 font-mono text-[10.5px] tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-text-muted font-sans">
                  <span
                    className="h-2 w-2 rounded-xs"
                    style={{backgroundColor: STUDIO_ACTIVITY_COLORS.snapshotsSaved}}
                  />
                  <span>{labels.studioSeriesSnapshots}</span>
                </span>
                <span className="text-text-main font-medium">{hoveredBucket.snapshotsSaved}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-text-muted font-sans">
                  <span
                    className="h-2 w-2 rounded-xs"
                    style={{backgroundColor: STUDIO_ACTIVITY_COLORS.scriptsUpdated}}
                  />
                  <span>{labels.studioSeriesScripts}</span>
                </span>
                <span className="text-text-main font-medium">{hoveredBucket.scriptsUpdated}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
