import {useMemo, useState} from 'react';

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  formattedValue: string;
  secondaryValue?: string;
  color: string;
  active?: boolean;
}

export interface UsageDonutChartProps {
  segments: readonly DonutSegment[];
  centerValue: string;
  centerLabel: string;
  size?: number;
  strokeWidth?: number;
  onSelectKey?: (key: string) => void;
  emptyLabel?: string;
}

/**
 * Interactive SVG ring chart with hover slice emphasis, bidirectional legend sync,
 * and a dynamic center readout displaying the hovered slice or aggregate total.
 */
export function UsageDonutChart({
  segments,
  centerValue,
  centerLabel,
  size = 152,
  strokeWidth = 18,
  onSelectKey,
  emptyLabel = 'No data',
}: UsageDonutChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const visibleSegments = useMemo(
    () => segments.filter((seg) => Number.isFinite(seg.value) && seg.value > 0),
    [segments]
  );

  const total = useMemo(
    () => visibleSegments.reduce((sum, seg) => sum + seg.value, 0),
    [visibleSegments]
  );

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  const gapPx = visibleSegments.length > 1 ? 2.5 : 0;

  const arcs = useMemo(() => {
    if (total <= 0) return [];
    let offset = 0;
    return visibleSegments.map((seg) => {
      const share = seg.value / total;
      const rawLength = share * circumference;
      const dashLength = Math.max(2, rawLength - gapPx);
      const dashOffset = -offset;
      offset += rawLength;
      return {
        ...seg,
        share,
        dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
        dashOffset,
      };
    });
  }, [visibleSegments, total, circumference, gapPx]);

  const hoveredArc = useMemo(
    () => arcs.find((arc) => arc.key === hoveredKey) ?? null,
    [arcs, hoveredKey]
  );

  const displayValue = hoveredArc ? hoveredArc.formattedValue : centerValue;
  const displayLabel = hoveredArc
    ? `${hoveredArc.label} · ${Math.round(hoveredArc.share * 100)}%`
    : centerLabel;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div
        className="relative shrink-0 select-none"
        style={{width: size, height: size}}
        onMouseLeave={() => setHoveredKey(null)}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="overflow-visible -rotate-90"
          role="img"
          aria-label={centerLabel}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--border-main)"
            strokeOpacity={0.55}
            strokeWidth={strokeWidth}
          />
          {arcs.map((arc) => {
            const isHovered = hoveredKey === arc.key;
            const isDimmed = hoveredKey !== null && !isHovered;
            return (
              <circle
                key={arc.key}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={isHovered || arc.active ? strokeWidth + 3.5 : strokeWidth}
                strokeDasharray={arc.dashArray}
                strokeDashoffset={arc.dashOffset}
                strokeLinecap="butt"
                opacity={isDimmed ? 0.35 : 1}
                style={{
                  transition: 'opacity 150ms ease, stroke-width 150ms ease',
                  cursor: onSelectKey ? 'pointer' : 'default',
                }}
                onMouseEnter={() => setHoveredKey(arc.key)}
                onClick={() => onSelectKey?.(arc.key)}
              />
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="font-mono text-sm font-bold text-text-main tabular-nums leading-tight truncate max-w-full">
            {total > 0 ? displayValue : '0'}
          </span>
          <span className="text-[10px] font-medium text-text-muted leading-tight mt-0.5 line-clamp-2 max-w-full">
            {total > 0 ? displayLabel : emptyLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 min-w-0 w-full space-y-1">
        {segments.map((seg) => {
          const sharePct =
            total > 0 && seg.value > 0 ? Math.max(1, Math.round((seg.value / total) * 100)) : 0;
          const isHovered = hoveredKey === seg.key;
          const isDimmed = hoveredKey !== null && !isHovered;
          const Tag = onSelectKey ? 'button' : 'div';
          return (
            <Tag
              key={seg.key}
              {...(onSelectKey
                ? {
                    type: 'button' as const,
                    onClick: () => onSelectKey(seg.key),
                  }
                : {})}
              onMouseEnter={() => {
                if (seg.value > 0) setHoveredKey(seg.key);
              }}
              onMouseLeave={() => setHoveredKey(null)}
              className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition-colors ${
                onSelectKey ? 'cursor-pointer' : ''
              } ${
                seg.active
                  ? 'bg-surface-muted ring-1 ring-border-main'
                  : isHovered
                    ? 'bg-surface-subtle'
                    : ''
              } ${isDimmed ? 'opacity-55' : 'opacity-100'}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{backgroundColor: seg.color}}
                />
                <span className="text-[11.5px] font-medium text-text-body truncate">
                  {seg.label}
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0 font-mono text-[11px] tabular-nums">
                <span className="font-semibold text-text-main">{seg.formattedValue}</span>
                {seg.secondaryValue && (
                  <span className="text-[10px] text-text-muted">{seg.secondaryValue}</span>
                )}
                <span className="w-8 text-right text-[10px] text-text-faint">
                  {seg.value > 0 ? `${sharePct}%` : '0%'}
                </span>
              </span>
            </Tag>
          );
        })}
      </div>
    </div>
  );
}
