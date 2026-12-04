import {useMemo, useState} from 'react';
import {
  Archive,
  BookOpen,
  FileText,
  HardDrive,
  History,
  Layers,
  Pin,
  Sparkles,
} from 'lucide-react';
import {
  formatBackupByteSize,
  formatCompactTokens,
  type StudioUsageReport,
} from '../../../ui/aiSessions.ts';
import type {ScriptRecord} from '../../../ui/scriptLibraryDb.ts';
import {formatRelativeUpdatedTime} from '../../../ui/scriptLibraryView.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import {UI_TOKENS} from '../../../ui/tokens/ui.ts';
import {STORAGE_SERIES_COLOR, TOPOLOGY_PALETTE} from './chartPalette.ts';
import {StudioActivityChart} from './StudioActivityChart.tsx';
import {UsageDonutChart, type DonutSegment} from './UsageDonutChart.tsx';

type StudioSortKey = 'macroStates' | 'snapshots' | 'words' | 'recent';

export interface StudioUsagePanelProps {
  report: StudioUsageReport;
  onOpenCustomScript?: (record: ScriptRecord) => void;
  onOpenCleanup: () => void;
}

export function StudioUsagePanel({
  report,
  onOpenCustomScript,
  onOpenCleanup,
}: StudioUsagePanelProps) {
  const labels = UI_LABELS.ai.usage;
  const [scriptSort, setScriptSort] = useState<StudioSortKey>('macroStates');

  const topologySegments: DonutSegment[] = useMemo(
    () =>
      report.topologyBreakdown.map((item, idx) => ({
        key: item.topology,
        label: item.label,
        value: item.count,
        formattedValue: `${item.count}`,
        secondaryValue: `${item.macroStates} S#`,
        color: TOPOLOGY_PALETTE[idx % TOPOLOGY_PALETTE.length],
      })),
    [report.topologyBreakdown]
  );

  const storageSegments: DonutSegment[] = useMemo(
    () => [
      {
        key: 'scripts',
        label: labels.studioStorageLabels.scripts,
        value: report.storage.scriptsBytes,
        formattedValue: formatBackupByteSize(report.storage.scriptsBytes),
        color: STORAGE_SERIES_COLOR.scripts,
      },
      {
        key: 'snapshots',
        label: labels.studioStorageLabels.snapshots,
        value: report.storage.snapshotsBytes,
        formattedValue: formatBackupByteSize(report.storage.snapshotsBytes),
        color: STORAGE_SERIES_COLOR.snapshots,
      },
      {
        key: 'aiChats',
        label: labels.studioStorageLabels.aiChats,
        value: report.storage.aiChatsBytes,
        formattedValue: formatBackupByteSize(report.storage.aiChatsBytes),
        color: STORAGE_SERIES_COLOR.aiChats,
      },
      {
        key: 'aiTraces',
        label: labels.studioStorageLabels.aiTraces,
        value: report.storage.aiTracesBytes,
        formattedValue: formatBackupByteSize(report.storage.aiTracesBytes),
        color: STORAGE_SERIES_COLOR.aiTraces,
      },
      {
        key: 'assets',
        label: labels.studioStorageLabels.assets,
        value: report.storage.assetsBytes,
        formattedValue: formatBackupByteSize(report.storage.assetsBytes),
        color: STORAGE_SERIES_COLOR.assets,
      },
    ],
    [report.storage, labels.studioStorageLabels]
  );

  const sortedScriptRows = useMemo(() => {
    const list = [...report.scriptRows];
    list.sort((a, b) => {
      if (scriptSort === 'snapshots') {
        return b.snapshotCount - a.snapshotCount || b.macroStates - a.macroStates;
      }
      if (scriptSort === 'words') {
        return b.words - a.words || b.macroStates - a.macroStates;
      }
      if (scriptSort === 'recent') {
        return b.updatedAt - a.updatedAt;
      }
      return b.macroStates - a.macroStates || b.words - a.words;
    });
    return list;
  }, [report.scriptRows, scriptSort]);

  if (report.totalScripts === 0 && report.storage.totalBytes === 0) {
    return (
      <div className="rounded-2xl border border-border-main bg-surface p-8 text-center space-y-2 shadow-2xs">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-border-main bg-surface-subtle text-text-muted">
          <BookOpen className="h-4.5 w-4.5" />
        </div>
        <h3 className="font-serif text-sm font-bold text-text-main">{labels.studioEmptyTitle}</h3>
        <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
          {labels.studioEmptyDesc}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 4 Studio KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Scripts */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.studioKpiScriptsTitle}
            </span>
            <FileText className="h-3.5 w-3.5 text-[var(--phase-logic-text)] shrink-0" />
          </div>
          <div>
            <div className="font-mono text-xl font-bold text-text-main tabular-nums">
              {report.totalScripts}
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted truncate">
              {labels.studioKpiScriptsSub(
                report.activeScripts,
                report.archivedScripts,
                report.pinnedScripts,
                report.branchedScripts
              )}
            </p>
          </div>
          <div className="font-mono text-[10px] text-text-faint tabular-nums">
            {report.folderCount} folders · {report.uniqueTagCount} tags
          </div>
        </div>

        {/* KPI 2: Written Scale */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.studioKpiScaleTitle}
            </span>
            <Layers className="h-3.5 w-3.5 text-[var(--phase-aesthetic-text)] shrink-0" />
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-xl font-bold text-text-main tabular-nums">
                {report.totalMacroStates.toLocaleString()}
              </span>
              <span className="text-[11px] font-medium text-text-muted">Macro-States</span>
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted truncate">
              {labels.studioKpiScaleSub(
                report.totalSubStates,
                formatCompactTokens(report.totalWords),
                report.totalMacroBlocks
              )}
            </p>
          </div>
          <div className="font-mono text-[10px] text-text-faint tabular-nums">
            avg {report.avgMacroStatesPerScript.toFixed(1)} S# / script
          </div>
        </div>

        {/* KPI 3: Version Snapshots */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.studioKpiSnapshotsTitle}
            </span>
            <History className="h-3.5 w-3.5 text-[var(--phase-intent-text)] shrink-0" />
          </div>
          <div>
            <div className="font-mono text-xl font-bold text-text-main tabular-nums">
              {report.totalSnapshots.toLocaleString()}
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted truncate">
              {labels.studioKpiSnapshotsSub(
                report.manualSnapshots,
                report.autoSnapshots,
                report.pinnedSnapshots
              )}
            </p>
          </div>
          <div className="font-mono text-[10px] text-text-faint tabular-nums">
            {report.aiSnapshots} AI checkpoints
          </div>
        </div>

        {/* KPI 4: Local Storage */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.studioKpiStorageTitle}
            </span>
            <HardDrive className="h-3.5 w-3.5 text-[var(--phase-continuity-text)] shrink-0" />
          </div>
          <div>
            <div className="font-mono text-xl font-bold text-text-main tabular-nums">
              {formatBackupByteSize(report.storage.totalBytes)}
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted truncate">
              {labels.studioKpiStorageSub(
                formatBackupByteSize(report.storage.aiTracesBytes),
                report.assetCount
              )}
            </p>
          </div>
          {report.storage.aiTracesBytes > 0 ? (
            <button
              type="button"
              onClick={onOpenCleanup}
              className="inline-flex items-center gap-1 self-start text-[10.5px] font-medium text-[var(--phase-intent-text)] hover:underline cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              <span>{labels.studioCleanupTracesButton}</span>
            </button>
          ) : (
            <div className="font-mono text-[10px] text-text-faint">IndexedDB</div>
          )}
        </div>
      </div>

      {/* Studio Activity Rhythm Chart */}
      <StudioActivityChart timeline={report.activityTimeline} />

      {/* Topology Mix + Local Storage Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
          <h3 className="font-serif text-[13.5px] font-bold text-text-main">
            {labels.studioTopologyTitle}
          </h3>
          <UsageDonutChart
            segments={topologySegments}
            centerValue={`${report.totalScripts}`}
            centerLabel={labels.studioTopologyCenterLabel}
          />
        </section>

        <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-[13.5px] font-bold text-text-main">
              {labels.studioStorageTitle}
            </h3>
            {report.storage.aiTracesBytes > 0 && (
              <button
                type="button"
                onClick={onOpenCleanup}
                className={`${UI_TOKENS.ai.pillButton} !text-[10.5px] !py-0.5`}
              >
                <Sparkles className="h-3 w-3 text-amber-500" />
                <span>{labels.studioCleanupTracesButton}</span>
              </button>
            )}
          </div>
          <UsageDonutChart
            segments={storageSegments}
            centerValue={formatBackupByteSize(report.storage.totalBytes)}
            centerLabel={labels.studioStorageCenterLabel}
          />
        </section>
      </div>

      {/* Library Craft Ledger */}
      {sortedScriptRows.length > 0 && (
        <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-[13.5px] font-bold text-text-main">
              {labels.studioLedgerTitle}
            </h3>

            <div
              role="tablist"
              aria-label={labels.sortGroupAria}
              className={UI_TOKENS.button.segmentedGroup}
            >
              {(
                [
                  {id: 'macroStates', label: labels.studioSortMacroStates},
                  {id: 'snapshots', label: labels.studioSortSnapshots},
                  {id: 'words', label: labels.studioSortWords},
                  {id: 'recent', label: labels.studioSortRecent},
                ] as const
              ).map((tab) => {
                const active = scriptSort === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setScriptSort(tab.id)}
                    className={
                      active
                        ? `${UI_TOKENS.button.segmentedItemActive} !text-[10.5px] !py-0.5 !px-2`
                        : `${UI_TOKENS.button.segmentedItem} !text-[10.5px] !py-0.5 !px-2`
                    }
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-border-subtle border border-border-subtle rounded-xl overflow-hidden">
            {sortedScriptRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface hover:bg-surface-subtle/70 transition-colors text-xs"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {row.pinned && (
                    <Pin className="h-3 w-3 text-[var(--phase-continuity-text)] shrink-0" />
                  )}
                  {row.archived && (
                    <Archive className="h-3 w-3 text-text-faint shrink-0" />
                  )}
                  <span className="font-medium text-text-main truncate">{row.title}</span>
                  {row.folder && (
                    <span className="rounded border border-border-subtle bg-surface-subtle px-1.5 py-0.25 text-[10px] text-text-muted shrink-0">
                      {row.folder}
                    </span>
                  )}
                  <span className="hidden sm:inline rounded border border-border-subtle bg-surface-subtle px-1.5 py-0.25 text-[10px] text-text-faint shrink-0">
                    {row.topologyLabel}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0 font-mono text-[10.5px] text-text-muted tabular-nums">
                  <span>{row.macroStates} S#</span>
                  <span>{row.subStates} S#.#</span>
                  <span className="hidden sm:inline">{row.words.toLocaleString()} w</span>
                  <span>{row.snapshotCount} snap</span>
                  <span className="hidden md:inline text-text-faint">
                    {formatRelativeUpdatedTime(row.updatedAt)}
                  </span>
                  {onOpenCustomScript && (
                    <button
                      type="button"
                      onClick={() => onOpenCustomScript(row.record)}
                      className="font-sans rounded-lg border border-border-main bg-surface px-2 py-0.5 text-[10.5px] font-medium text-text-body hover:bg-surface-subtle hover:text-text-main cursor-pointer"
                    >
                      {labels.studioOpenScriptButton}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
