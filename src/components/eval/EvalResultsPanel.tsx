import {useMemo, useState} from 'react';
import {ArrowUpRight, Play} from 'lucide-react';
import type {
  EvalCheckedNoulItem,
  EvalDeltaSummary,
  EvalMatrixColumn,
  EvalMomentRow,
  EvalRunReport,
} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {formatTimelineClock} from '../../ui/timeline/index.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {formatDeltaBadge, getBandBadgeClasses} from './evalStyles.ts';

export type EvalResultsFilter = 'all' | 'flagged' | 'failed' | 'custom';

interface EvalResultsPanelProps {
  report: EvalRunReport;
  deltaSummary: EvalDeltaSummary | null;
  filterMode: EvalResultsFilter;
  beatStartSecByMoment: ReadonlyMap<number, number>;
  hasVideoMounted: boolean;
  onSeekVideo: (seconds: number) => void;
  onJumpToTarget: (targetId: string) => void;
}

const MATRIX_COLS: readonly EvalMatrixColumn[] = ['CAM', 'ACT', 'AUDIO', 'OTHER', 'LINK'];

type InspectorSelection =
  | {kind: 'staging'; itemKey: string}
  | {kind: 'moment'; momentNumber: number; column?: EvalMatrixColumn};

function matchesFilter(item: EvalCheckedNoulItem, filterMode: EvalResultsFilter): boolean {
  if (item.muted) return filterMode === 'all';
  if (filterMode === 'flagged') {
    return item.noul !== null && item.noul < 0.7;
  }
  if (filterMode === 'failed') {
    return item.noul !== null && item.noul < 0.4;
  }
  return true;
}

export function EvalResultsPanel({
  report,
  deltaSummary,
  filterMode,
  beatStartSecByMoment,
  hasVideoMounted,
  onSeekVideo,
  onJumpToTarget,
}: EvalResultsPanelProps) {
  const labels = UI_LABELS.eval.results;
  const [selection, setSelection] = useState<InspectorSelection | null>(() => {
    const firstRow = report.momentRows[0];
    return firstRow ? {kind: 'moment', momentNumber: firstRow.momentNumber} : null;
  });

  const stagingAndConsistency = useMemo(
    () =>
      [...report.stagingItems, ...report.consistencyItems].filter((it) =>
        matchesFilter(it, filterMode)
      ),
    [report.stagingItems, report.consistencyItems, filterMode]
  );

  const visibleMomentRows = useMemo(() => {
    if (filterMode === 'all') return report.momentRows;
    if (filterMode === 'custom') return [];
    return report.momentRows.filter((row) =>
      row.items.some((it) => matchesFilter(it, filterMode))
    );
  }, [report.momentRows, filterMode]);

  const inspectedData = useMemo((): {
    title: string;
    subtitle: string;
    momentNumber?: number;
    targetId?: string;
    items: EvalCheckedNoulItem[];
  } | null => {
    if (!selection) return null;
    if (selection.kind === 'staging') {
      const item = report.allItemsByKey[selection.itemKey];
      if (!item) return null;
      return {
        title: item.label,
        subtitle: item.category.toUpperCase(),
        items: [item],
      };
    }

    const row: EvalMomentRow | undefined =
      report.momentRows.find((r) => r.momentNumber === selection.momentNumber) ??
      report.momentRows[0];
    if (!row) return null;

    const filteredItems = selection.column
      ? row.items.filter((it) => it.category === selection.column)
      : row.items;

    return {
      title: selection.column
        ? `${row.macroStateId} · ${selection.column}`
        : `${row.macroStateId} · ${row.cameraLabel} (${row.transition})`,
      subtitle: row.framingSummary,
      momentNumber: row.momentNumber,
      targetId: row.macroStateId,
      items: filteredItems,
    };
  }, [report.allItemsByKey, report.momentRows, selection]);

  const customResults = report.customResults;

  if (filterMode === 'custom') {
    return (
      <div className="space-y-3">
        <h3 className={UI_TOKENS.layout.sectionTitleMini}>{labels.customResultsTitle}</h3>
        {customResults.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-main bg-surface p-6 text-center text-xs text-text-muted">
            {labels.noMatchFilter}
          </div>
        ) : (
          <div className="space-y-2">
            {customResults.map((cr) => (
              <div
                key={cr.key}
                className="rounded-xl border border-border-main bg-surface p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-text-main">{cr.label}</span>
                  {cr.answer?.type === 'noul' && (
                    <span className="font-mono text-xs font-bold text-text-main">
                      {cr.answer.noul.toFixed(2)}
                    </span>
                  )}
                  {cr.answer?.type === 'score' && (
                    <span className="font-mono text-xs font-bold text-text-main">
                      {cr.answer.score.toFixed(2)}
                    </span>
                  )}
                  {cr.answer?.type === 'choice' && (
                    <span className="rounded bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-text-main">
                      {cr.answer.choice}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-text-muted">{cr.instructions}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. Staging & Consistency Summary Strip */}
      {stagingAndConsistency.length > 0 && (
        <section className="space-y-2">
          <h3 className={UI_TOKENS.layout.sectionTitleMini}>{labels.stagingStripTitle}</h3>
          <div className="flex flex-wrap gap-1.5">
            {stagingAndConsistency.map((item) => {
              const delta = formatDeltaBadge(deltaSummary?.itemDeltas[item.key]);
              const isSelected =
                selection?.kind === 'staging' && selection.itemKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelection({kind: 'staging', itemKey: item.key})}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${getBandBadgeClasses(
                    item.band,
                    item.muted
                  )} ${isSelected ? 'ring-2 ring-text-main/40' : ''}`}
                >
                  <span className="truncate max-w-[180px]">{item.label}</span>
                  <span className="font-mono font-bold">
                    {item.muted ? 'muted' : item.noul !== null ? item.noul.toFixed(2) : '—'}
                  </span>
                  {delta && (
                    <span className={`font-mono text-[10px] font-bold ${delta.className}`}>
                      {delta.text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Moment-by-Moment Heatmap Matrix */}
      <section className="space-y-2">
        <h3 className={UI_TOKENS.layout.sectionTitleMini}>{labels.matrixTitle}</h3>

        {visibleMomentRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-main bg-surface p-6 text-center text-xs text-text-muted">
            {labels.noMatchFilter}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border-main bg-surface">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-subtle text-[10px] font-bold uppercase tracking-wider text-text-faint">
                  <th className="py-2 px-3">{labels.matrixMomentCol}</th>
                  {MATRIX_COLS.map((col) => (
                    <th key={col} className="py-2 px-2 text-center font-mono">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {visibleMomentRows.map((row) => {
                  const isRowSelected =
                    selection?.kind === 'moment' &&
                    selection.momentNumber === row.momentNumber &&
                    !selection.column;
                  const estStartSec = beatStartSecByMoment.get(row.momentNumber);

                  return (
                    <tr
                      key={row.momentNumber}
                      className={`transition-colors ${
                        isRowSelected ? 'bg-surface-muted/70' : 'hover:bg-surface-subtle/60'
                      }`}
                    >
                      <td className="py-2 px-3 align-middle">
                        <button
                          type="button"
                          onClick={() =>
                            setSelection({kind: 'moment', momentNumber: row.momentNumber})
                          }
                          className="flex flex-col items-start text-left cursor-pointer group"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-text-main group-hover:underline">
                              {row.macroStateId}
                            </span>
                            {estStartSec !== undefined && (
                              <span className="font-mono text-[10px] text-text-faint">
                                {formatTimelineClock(estStartSec)}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-text-muted truncate max-w-[160px]">
                            {`${row.cameraLabel} · ${row.transition}`}
                          </span>
                        </button>
                      </td>

                      {MATRIX_COLS.map((col) => {
                        const cell = row.cells[col];
                        const isCellSelected =
                          selection?.kind === 'moment' &&
                          selection.momentNumber === row.momentNumber &&
                          selection.column === col;

                        if (cell.totalCount === 0) {
                          return (
                            <td key={col} className="py-2 px-1.5 text-center text-text-faint/50">
                              —
                            </td>
                          );
                        }

                        const cellDelta = formatDeltaBadge(
                          deltaSummary?.cellDeltas[`${row.momentNumber}:${col}`]
                        );
                        const allCellMuted = cell.activeCount === 0 && cell.mutedCount > 0;

                        return (
                          <td key={col} className="py-1.5 px-1.5 text-center align-middle">
                            <button
                              type="button"
                              onClick={() =>
                                setSelection({
                                  kind: 'moment',
                                  momentNumber: row.momentNumber,
                                  column: col,
                                })
                              }
                              className={`inline-flex min-w-[54px] flex-col items-center justify-center rounded-lg border px-2 py-1 font-mono transition-all cursor-pointer ${getBandBadgeClasses(
                                cell.band,
                                allCellMuted
                              )} ${isCellSelected ? 'ring-2 ring-text-main' : ''}`}
                            >
                              <span className="text-[11px] font-bold leading-none">
                                {allCellMuted
                                  ? 'muted'
                                  : cell.avgNoul !== null
                                    ? cell.avgNoul.toFixed(2)
                                    : '—'}
                              </span>
                              {(cell.totalCount > 1 || cellDelta) && (
                                <span className="mt-0.5 flex items-center gap-1 text-[9px] opacity-80">
                                  {cell.totalCount > 1 && <span>{`n=${cell.totalCount}`}</span>}
                                  {cellDelta && (
                                    <span className={`font-bold ${cellDelta.className}`}>
                                      {cellDelta.text}
                                    </span>
                                  )}
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Custom Question Results (when present under 'All') */}
      {filterMode === 'all' && customResults.length > 0 && (
        <section className="space-y-2">
          <h3 className={UI_TOKENS.layout.sectionTitleMini}>{labels.customResultsTitle}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {customResults.map((cr) => (
              <div
                key={cr.key}
                className="rounded-xl border border-border-main bg-surface p-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-medium text-text-main truncate">{cr.label}</span>
                {cr.answer?.type === 'noul' && (
                  <span className="font-mono text-xs font-bold text-text-main shrink-0">
                    {cr.answer.noul.toFixed(2)}
                  </span>
                )}
                {cr.answer?.type === 'score' && (
                  <span className="font-mono text-xs font-bold text-text-main shrink-0">
                    {cr.answer.score.toFixed(2)}
                  </span>
                )}
                {cr.answer?.type === 'choice' && (
                  <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-main shrink-0">
                    {cr.answer.choice}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Selected-Moment / Check Inspector */}
      <section className="rounded-2xl border border-border-main bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-surface-subtle border-b border-border-subtle">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-text-faint">
              {labels.inspectorTitle}
            </div>
            {inspectedData && (
              <div className="text-xs font-bold text-text-main truncate">
                {inspectedData.title}
              </div>
            )}
          </div>

          {inspectedData?.momentNumber !== undefined && (
            <div className="flex items-center gap-1.5 shrink-0">
              {(() => {
                const startSec = beatStartSecByMoment.get(inspectedData.momentNumber);
                if (startSec === undefined) return null;
                return (
                  <button
                    type="button"
                    disabled={!hasVideoMounted}
                    onClick={() => onSeekVideo(startSec)}
                    title={!hasVideoMounted ? labels.seekVideoDisabledTitle : undefined}
                    className={`${UI_TOKENS.button.actionPill} disabled:opacity-45 disabled:cursor-not-allowed`}
                  >
                    <Play className="h-3 w-3 text-emerald-500" />
                    <span>{labels.seekVideoButton(formatTimelineClock(startSec))}</span>
                  </button>
                );
              })()}
              {inspectedData.targetId && (
                <button
                  type="button"
                  onClick={() => onJumpToTarget(inspectedData.targetId!)}
                  className={UI_TOKENS.button.actionPill}
                >
                  <span>{labels.jumpToLiveButton}</span>
                  <ArrowUpRight className="h-3 w-3 text-sky-500" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="p-3.5 space-y-2.5">
          {!inspectedData ? (
            <p className="text-xs text-text-faint text-center py-3">{labels.inspectorEmpty}</p>
          ) : (
            inspectedData.items.map((item) => {
              const delta = formatDeltaBadge(deltaSummary?.itemDeltas[item.key]);
              const confPct =
                item.confidence !== null ? Math.round(item.confidence * 100) : null;
              return (
                <div
                  key={item.key}
                  className="rounded-xl border border-border-subtle bg-app p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-muted">
                        {item.subStateId ?? item.category}
                      </span>
                      <span className="text-xs font-semibold text-text-main break-words">
                        {item.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {delta && (
                        <span className={`font-mono text-[11px] font-bold ${delta.className}`}>
                          {`${delta.text} vs base`}
                        </span>
                      )}
                      {confPct !== null && (
                        <span className="font-mono text-[10px] text-text-faint">
                          {`${confPct}% conf`}
                        </span>
                      )}
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${getBandBadgeClasses(
                          item.band,
                          item.muted
                        )}`}
                      >
                        {item.muted
                          ? 'muted'
                          : item.noul !== null
                            ? item.noul.toFixed(2)
                            : '—'}
                      </span>
                      {item.macroStateId && (
                        <button
                          type="button"
                          onClick={() => onJumpToTarget(item.subStateId ?? item.macroStateId!)}
                          title={labels.jumpToLiveButton}
                          className={UI_TOKENS.button.iconGhost}
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-text-body">{item.instructions}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px] text-text-muted">
                    <div>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        True:{' '}
                      </span>
                      {item.trueDescription}
                    </div>
                    <div>
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        False:{' '}
                      </span>
                      {item.falseDescription}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
