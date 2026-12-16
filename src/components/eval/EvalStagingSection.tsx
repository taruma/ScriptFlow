import {ChevronDown, ChevronRight, Layers} from 'lucide-react';
import type {
  EvalDeltaSummary,
  EvalStagingGroupId,
  EvalStagingGroupSummary,
} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {formatDeltaBadge, getBandBadgeClasses, getBandFillClass} from './evalStyles.ts';
import type {EvalResultsFilter} from './EvalResultsPanel.tsx';

interface EvalStagingSectionProps {
  stagingGroups: readonly EvalStagingGroupSummary[];
  deltaSummary: EvalDeltaSummary | null;
  filterMode: EvalResultsFilter;
  selectedItemKey: string | null;
  selectedGroupId: EvalStagingGroupId | null;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onSelectItem: (itemKey: string) => void;
  onSelectGroup: (groupId: EvalStagingGroupId) => void;
  matchesItemFilter: (key: string) => boolean;
}

export function EvalStagingSection({
  stagingGroups,
  deltaSummary,
  filterMode,
  selectedItemKey,
  selectedGroupId,
  collapsed = false,
  onToggleCollapse,
  onSelectItem,
  onSelectGroup,
  matchesItemFilter,
}: EvalStagingSectionProps) {
  const labels = UI_LABELS.eval.results;

  const visibleGroups = stagingGroups
    .map((group) => ({
      ...group,
      visibleItems:
        filterMode === 'all'
          ? group.items
          : group.items.filter((it) => matchesItemFilter(it.key)),
    }))
    .filter((group) => group.visibleItems.length > 0);

  if (visibleGroups.length === 0) return null;

  return (
    <section className="rounded-2xl border border-border-main bg-surface overflow-hidden">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 ${
          collapsed ? 'py-2' : 'pt-3 pb-2 border-b border-border-subtle/70'
        }`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={labels.stagingToggleAria}
          className="flex items-center gap-1.5 text-left cursor-pointer group"
        >
          {onToggleCollapse &&
            (collapsed ? (
              <ChevronRight className="h-3.5 w-3.5 text-text-faint shrink-0" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-text-faint shrink-0" />
            ))}
          <Layers className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-text-muted group-hover:text-text-main">
              {labels.stagingStripTitle}
            </h3>
            {!collapsed && (
              <p className="text-[10px] text-text-faint">{labels.stagingSubtitle}</p>
            )}
          </div>
        </button>

        {collapsed && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
            {visibleGroups.map((g) => (
              <span
                key={g.id}
                className="rounded border border-border-subtle bg-surface-subtle px-1.5 py-0.5 text-text-muted"
              >
                {`${labels.stagingGroupLabels[g.id]} ${g.passed}/${g.activeCount}`}
              </span>
            ))}
          </div>
        )}
      </div>

      {!collapsed && (
        <div className="p-3 grid grid-cols-1 gap-2.5">
        {visibleGroups.map((group) => {
          const groupLabel = labels.stagingGroupLabels[group.id];
          const groupDelta = formatDeltaBadge(group.deltaAvgNoul);
          const groupPct =
            group.avgNoul !== null ? Math.round(group.avgNoul * 100) : 0;
          const groupBand =
            group.avgNoul === null
              ? null
              : group.avgNoul >= 0.7
                ? 'pass'
                : group.avgNoul >= 0.4
                  ? 'partial'
                  : 'fail';
          const isGroupSelected = selectedGroupId === group.id;

          return (
            <div
              key={group.id}
              className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                isGroupSelected
                  ? 'border-text-main/40 bg-surface-subtle/90'
                  : 'border-border-subtle bg-app/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectGroup(group.id)}
                  className="flex items-center gap-2 text-left cursor-pointer group"
                >
                  <span className="text-xs font-bold text-text-main group-hover:underline">
                    {groupLabel}
                  </span>
                  <span className="font-mono text-[10px] text-text-faint">
                    {`${group.passed}/${group.activeCount}`}
                  </span>
                  {group.avgNoul !== null && (
                    <span className="font-mono text-[11px] font-bold text-text-main">
                      {group.avgNoul.toFixed(2)}
                    </span>
                  )}
                  {groupDelta && (
                    <span className={`font-mono text-[10px] font-bold ${groupDelta.className}`}>
                      {groupDelta.text}
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <div className="w-20 h-1.5 rounded-full bg-surface-muted overflow-hidden">
                    <div
                      style={{width: `${groupPct}%`}}
                      className={`h-full rounded-full auteur-eval-width-fill ${getBandFillClass(
                        groupBand,
                        group.activeCount === 0
                      )}`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectGroup(group.id)}
                    className="text-[10px] font-medium text-text-faint hover:text-text-main cursor-pointer"
                  >
                    {labels.stagingGroupShowAll}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {group.visibleItems.map((item) => {
                  const delta = formatDeltaBadge(deltaSummary?.itemDeltas[item.key]);
                  const isSelected = selectedItemKey === item.key;
                  const shortLabel = item.label
                    .replace(/^Lookbook:\s*/i, '')
                    .replace(/^Character:\s*/i, 'Char: ');

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onSelectItem(item.key)}
                      title={item.label}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-all cursor-pointer ${getBandBadgeClasses(
                        item.band,
                        item.muted
                      )} ${isSelected ? 'ring-2 ring-text-main/50 shadow-xs' : ''}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${getBandFillClass(
                          item.band,
                          item.muted
                        )}`}
                      />
                      <span className="truncate max-w-[170px]">{shortLabel}</span>
                      <span className="font-mono text-[10px] font-bold tabular-nums">
                        {item.muted ? 'muted' : item.noul !== null ? item.noul.toFixed(2) : '—'}
                      </span>
                      {delta && (
                        <span className={`font-mono text-[9.5px] font-bold ${delta.className}`}>
                          {delta.text}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        </div>
      )}
    </section>
  );
}
