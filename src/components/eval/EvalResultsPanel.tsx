import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  buildEvalTelemetry,
  filterEvalReport,
  makeTrackCellKey,
  resolveEvalItemTrack,
  type EvalCheckedNoulItem,
  type EvalDeltaSummary,
  type EvalRunReport,
  type EvalStagingGroupId,
} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {EvalDiagnosticInspector} from './EvalDiagnosticInspector.tsx';
import {EvalExecutionMatrix, type EvalHeatmapMode} from './EvalExecutionMatrix.tsx';
import {EvalStagingSection} from './EvalStagingSection.tsx';
import {EvalSummarySection} from './EvalSummarySection.tsx';
import {EvalTelemetryStrip} from './EvalTelemetryStrip.tsx';

export type EvalResultsFilter = 'all' | 'flagged' | 'failed' | 'regressed' | 'custom';

interface EvalResultsPanelProps {
  report: EvalRunReport;
  deltaSummary: EvalDeltaSummary | null;
  filterMode: EvalResultsFilter;
  ignoreAudio?: boolean;
  excludedTrackIds?: readonly string[];
  excludedMomentNumbers?: readonly number[];
  onExcludeTrack?: (trackId: string) => void;
  onExcludeMoment?: (momentNumber: number) => void;
  beatStartSecByMoment: ReadonlyMap<number, number>;
  hasVideoMounted: boolean;
  resetSignal?: number;
  onViewModifiedChange?: (modified: boolean) => void;
  onToggleMuteQuestion: (key: string) => void;
  onSeekVideo: (seconds: number) => void;
  onJumpToTarget: (targetId: string) => void;
}

type InspectorScope =
  | {kind: 'staging-item'; itemKey: string}
  | {kind: 'staging-group'; groupId: EvalStagingGroupId}
  | {kind: 'track'; trackId: string}
  | {kind: 'moment'; momentNumber: number}
  | {kind: 'cell'; trackId: string; momentNumber: number}
  | null;

function itemMatchesFilter(
  item: EvalCheckedNoulItem,
  filterMode: EvalResultsFilter,
  deltaSummary: EvalDeltaSummary | null
): boolean {
  if (item.muted) return filterMode === 'all';
  if (filterMode === 'flagged') {
    return item.noul !== null && item.noul < 0.7;
  }
  if (filterMode === 'failed') {
    return item.noul !== null && item.noul < 0.4;
  }
  if (filterMode === 'regressed') {
    const d = deltaSummary?.itemDeltas[item.key];
    return typeof d === 'number' && d <= -0.05;
  }
  return true;
}

export function EvalResultsPanel({
  report,
  deltaSummary,
  filterMode,
  ignoreAudio = false,
  excludedTrackIds,
  excludedMomentNumbers,
  onExcludeTrack,
  onExcludeMoment,
  beatStartSecByMoment,
  hasVideoMounted,
  resetSignal = 0,
  onViewModifiedChange,
  onToggleMuteQuestion,
  onSeekVideo,
  onJumpToTarget,
}: EvalResultsPanelProps) {
  const labels = UI_LABELS.eval.results;
  const [scope, setScope] = useState<InspectorScope>(null);
  const [summaryCollapsed, setSummaryCollapsed] = useState(false);
  const [telemetryCollapsed, setTelemetryCollapsed] = useState(false);
  const [stagingCollapsed, setStagingCollapsed] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [heatmapMode, setHeatmapMode] = useState<EvalHeatmapMode>('avg');
  const lastResetSignalRef = useRef(resetSignal);

  useEffect(() => {
    if (resetSignal === lastResetSignalRef.current) return;
    lastResetSignalRef.current = resetSignal;
    setScope(null);
    setSummaryCollapsed(false);
    setTelemetryCollapsed(false);
    setStagingCollapsed(false);
    setInspectorOpen(true);
    setHeatmapMode('avg');
  }, [resetSignal]);

  const effectiveHeatmapMode: EvalHeatmapMode =
    heatmapMode === 'delta' && !deltaSummary ? 'avg' : heatmapMode;

  useEffect(() => {
    onViewModifiedChange?.(
      scope !== null ||
        summaryCollapsed ||
        telemetryCollapsed ||
        stagingCollapsed ||
        !inspectorOpen ||
        effectiveHeatmapMode !== 'avg'
    );
  }, [
    onViewModifiedChange,
    scope,
    summaryCollapsed,
    telemetryCollapsed,
    stagingCollapsed,
    inspectorOpen,
    effectiveHeatmapMode,
  ]);

  const effectiveFilter: EvalResultsFilter =
    filterMode === 'regressed' && !deltaSummary ? 'all' : filterMode;

  const displayReport = useMemo(
    () =>
      filterEvalReport(report, {
        ignoreAudio,
        excludedTrackIds,
        excludedMomentNumbers,
      }),
    [report, ignoreAudio, excludedTrackIds, excludedMomentNumbers]
  );

  const telemetry = useMemo(
    () => buildEvalTelemetry(displayReport, deltaSummary),
    [displayReport, deltaSummary]
  );

  const effectiveScope = useMemo((): InspectorScope => {
    if (!scope) return null;
    if (
      scope.kind === 'track' &&
      !telemetry.tracks.some((t) => t.trackId === scope.trackId)
    ) {
      return null;
    }
    if (
      scope.kind === 'moment' &&
      !displayReport.momentRows.some((r) => r.momentNumber === scope.momentNumber)
    ) {
      return null;
    }
    if (
      scope.kind === 'cell' &&
      (!telemetry.tracks.some((t) => t.trackId === scope.trackId) ||
        !displayReport.momentRows.some((r) => r.momentNumber === scope.momentNumber))
    ) {
      return null;
    }
    if (scope.kind === 'staging-item' && !displayReport.allItemsByKey[scope.itemKey]) {
      return null;
    }
    return scope;
  }, [scope, telemetry.tracks, displayReport.momentRows, displayReport.allItemsByKey]);

  const matchesItemKey = useCallback(
    (key: string) => {
      const item = displayReport.allItemsByKey[key];
      if (!item) return false;
      return itemMatchesFilter(item, effectiveFilter, deltaSummary);
    },
    [displayReport.allItemsByKey, effectiveFilter, deltaSummary]
  );

  const selectedMomentNumber =
    effectiveScope?.kind === 'moment' || effectiveScope?.kind === 'cell'
      ? effectiveScope.momentNumber
      : null;
  const selectedTrackId =
    effectiveScope?.kind === 'track' || effectiveScope?.kind === 'cell'
      ? effectiveScope.trackId
      : null;
  const selectedStagingItemKey =
    effectiveScope?.kind === 'staging-item' ? effectiveScope.itemKey : null;
  const selectedStagingGroupId =
    effectiveScope?.kind === 'staging-group' ? effectiveScope.groupId : null;

  const inspectorData = useMemo((): {
    title: string;
    subtitle?: string;
    momentNumber?: number;
    targetId?: string;
    items: EvalCheckedNoulItem[];
  } => {
    const applyFilterAndSort = (raw: readonly EvalCheckedNoulItem[]) => {
      const filtered = raw.filter((it) =>
        itemMatchesFilter(it, effectiveFilter, deltaSummary)
      );
      if (effectiveFilter === 'flagged' || effectiveFilter === 'failed') {
        return [...filtered].sort((a, b) => (a.noul ?? 2) - (b.noul ?? 2));
      }
      if (effectiveFilter === 'regressed') {
        return [...filtered].sort(
          (a, b) =>
            (deltaSummary?.itemDeltas[a.key] ?? 0) -
            (deltaSummary?.itemDeltas[b.key] ?? 0)
        );
      }
      return [...filtered];
    };

    if (effectiveScope?.kind === 'staging-item') {
      const item = displayReport.allItemsByKey[effectiveScope.itemKey];
      return {
        title: item ? item.label : labels.inspectorScopeAll,
        subtitle: item ? item.category.toUpperCase() : undefined,
        items: item ? [item] : [],
      };
    }

    if (effectiveScope?.kind === 'staging-group') {
      const group = telemetry.stagingGroups.find((g) => g.id === effectiveScope.groupId);
      return {
        title: labels.stagingGroupLabels[effectiveScope.groupId],
        subtitle: labels.stagingSubtitle,
        items: group ? applyFilterAndSort(group.items) : [],
      };
    }

    if (effectiveScope?.kind === 'cell') {
      const cell =
        telemetry.cellsByKey[
          makeTrackCellKey(effectiveScope.trackId, effectiveScope.momentNumber)
        ];
      const row = displayReport.momentRows.find(
        (r) => r.momentNumber === effectiveScope.momentNumber
      );
      const trackLabel = effectiveScope.trackId.replace(/^TAG:/, '');
      return {
        title: `${row?.macroStateId ?? `S${effectiveScope.momentNumber}`} · ${trackLabel}`,
        subtitle: row?.framingSummary,
        momentNumber: effectiveScope.momentNumber,
        targetId: row?.macroStateId,
        items: cell ? applyFilterAndSort(cell.items) : [],
      };
    }

    if (effectiveScope?.kind === 'moment') {
      const row = displayReport.momentRows.find(
        (r) => r.momentNumber === effectiveScope.momentNumber
      );
      return {
        title: row
          ? `${row.macroStateId} · ${row.cameraLabel} (${row.transition})`
          : `S${effectiveScope.momentNumber}`,
        subtitle: row?.framingSummary,
        momentNumber: effectiveScope.momentNumber,
        targetId: row?.macroStateId,
        items: row ? applyFilterAndSort(row.items) : [],
      };
    }

    if (effectiveScope?.kind === 'track') {
      const track = telemetry.tracks.find((t) => t.trackId === effectiveScope.trackId);
      const allTrackItems = displayReport.momentRows.flatMap((r) =>
        r.items.filter((it) => resolveEvalItemTrack(it).trackId === effectiveScope.trackId)
      );
      return {
        title: track
          ? `${track.group === 'tag' ? `[${track.label}]` : track.label} · Across All Moments`
          : effectiveScope.trackId,
        subtitle: track
          ? `${track.passed}/${track.activeCount} passed · avg ${
              track.avgNoul !== null ? track.avgNoul.toFixed(2) : '—'
            }`
          : undefined,
        items: applyFilterAndSort(allTrackItems),
      };
    }

    const orderedAll: EvalCheckedNoulItem[] = [
      ...displayReport.stagingItems,
      ...displayReport.consistencyItems,
      ...displayReport.momentRows.flatMap((r) => r.items),
    ];

    return {
      title: labels.inspectorScopeAll,
      items: applyFilterAndSort(orderedAll),
    };
  }, [
    effectiveScope,
    displayReport.allItemsByKey,
    displayReport.momentRows,
    displayReport.stagingItems,
    displayReport.consistencyItems,
    telemetry.stagingGroups,
    telemetry.cellsByKey,
    telemetry.tracks,
    effectiveFilter,
    deltaSummary,
    labels,
  ]);

  const customResults = displayReport.customResults;

  if (effectiveFilter === 'custom') {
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
    <div className="@container flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col @[780px]:flex-row overflow-y-auto @[780px]:overflow-hidden auteur-pane-scroll">
        {/* Left Visualization Column (Verdict & Scorecards, Telemetry, Staging, Execution Matrix) */}
        <div className="flex-1 min-w-0 @[780px]:h-full @[780px]:overflow-y-auto auteur-pane-scroll p-4 space-y-3">
          {/* 0. Executive Verdict & Adherence Scorecards */}
          <EvalSummarySection
            report={displayReport}
            deltaSummary={deltaSummary}
            collapsed={summaryCollapsed}
            onToggleCollapse={() => setSummaryCollapsed((prev) => !prev)}
          />

          {/* 1. Collapsible Data-Science Telemetry Cockpit */}
          <div className="@container">
            <EvalTelemetryStrip
              telemetry={telemetry}
              deltaSummary={deltaSummary}
              selectedMomentNumber={selectedMomentNumber}
              collapsed={telemetryCollapsed}
              onToggleCollapse={() => setTelemetryCollapsed((prev) => !prev)}
              onSelectMoment={(momentNumber) => {
                setInspectorOpen(true);
                setScope((prev) =>
                  prev?.kind === 'moment' && prev.momentNumber === momentNumber
                    ? null
                    : {kind: 'moment', momentNumber}
                );
              }}
            />
          </div>

          {/* 2. Collapsible Staging Foundations (Scene-Wide Invariants, Separate from Execution) */}
        <EvalStagingSection
          stagingGroups={telemetry.stagingGroups}
          deltaSummary={deltaSummary}
          filterMode={effectiveFilter}
          selectedItemKey={selectedStagingItemKey}
          selectedGroupId={selectedStagingGroupId}
          collapsed={stagingCollapsed}
          onToggleCollapse={() => setStagingCollapsed((prev) => !prev)}
          onSelectItem={(itemKey) => {
            setInspectorOpen(true);
            setScope((prev) =>
              prev?.kind === 'staging-item' && prev.itemKey === itemKey
                ? null
                : {kind: 'staging-item', itemKey}
            );
          }}
          onSelectGroup={(groupId) => {
            setInspectorOpen(true);
            setScope((prev) =>
              prev?.kind === 'staging-group' && prev.groupId === groupId
                ? null
                : {kind: 'staging-group', groupId}
            );
          }}
          matchesItemFilter={matchesItemKey}
        />

        {/* 3. Interactive Execution Signal Matrix (Dynamic Tags × Chronological Moments) */}
        <EvalExecutionMatrix
          telemetry={telemetry}
          deltaSummary={deltaSummary}
          filterMode={effectiveFilter}
          beatStartSecByMoment={beatStartSecByMoment}
          selectedTrackId={selectedTrackId}
          selectedMomentNumber={selectedMomentNumber}
          heatmapMode={effectiveHeatmapMode}
          onChangeHeatmapMode={setHeatmapMode}
          inspectorCollapsed={!inspectorOpen}
          onOpenInspector={() => setInspectorOpen(true)}
          onSelectTrack={(trackId) => {
            setInspectorOpen(true);
            setScope((prev) =>
              prev?.kind === 'track' && prev.trackId === trackId
                ? null
                : {kind: 'track', trackId}
            );
          }}
          onSelectMoment={(momentNumber) => {
            setInspectorOpen(true);
            setScope((prev) =>
              prev?.kind === 'moment' && prev.momentNumber === momentNumber
                ? null
                : {kind: 'moment', momentNumber}
            );
          }}
          onSelectCell={(trackId, momentNumber) => {
            setInspectorOpen(true);
            setScope((prev) =>
              prev?.kind === 'cell' &&
              prev.trackId === trackId &&
              prev.momentNumber === momentNumber
                ? null
                : {kind: 'cell', trackId, momentNumber}
            );
          }}
          onExcludeTrack={onExcludeTrack}
          onExcludeMoment={onExcludeMoment}
          matchesItemFilter={matchesItemKey}
        />

        {/* 4. Custom Question Results (when present under 'All') */}
        {effectiveFilter === 'all' && customResults.length > 0 && (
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
      </div>

      {/* Right Pinned Diagnostic Inspector Drawer (Independent Scroll on Wide Panes) */}
      {inspectorOpen && (
        <aside className="shrink-0 w-full @[780px]:w-[340px] @[980px]:w-[385px] @[1160px]:w-[420px] border-t @[780px]:border-t-0 @[780px]:border-l border-border-main @[780px]:h-full flex flex-col overflow-hidden">
          <EvalDiagnosticInspector
            title={inspectorData.title}
            subtitle={inspectorData.subtitle}
            items={inspectorData.items}
            momentNumber={inspectorData.momentNumber}
            targetId={inspectorData.targetId}
            hasScope={effectiveScope !== null}
            deltaSummary={deltaSummary}
            beatStartSecByMoment={beatStartSecByMoment}
            hasVideoMounted={hasVideoMounted}
            isSideDrawer
            onCollapseDrawer={() => setInspectorOpen(false)}
            onClearScope={() => setScope(null)}
            onToggleMuteQuestion={onToggleMuteQuestion}
            onSeekVideo={onSeekVideo}
            onJumpToTarget={onJumpToTarget}
          />
        </aside>
      )}
      </div>
    </div>
  );
}
