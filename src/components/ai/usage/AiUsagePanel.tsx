import {useMemo, useState} from 'react';
import {
  Activity,
  ArrowUpRight,
  Cpu,
  DatabaseZap,
  DollarSign,
  FilterX,
  Info,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  formatCacheHitPercent,
  formatEstimatedUsd,
  formatUsdBreakdown,
  type PricingModelId,
} from '../../../ui/aiPricing.ts';
import {
  formatCompactDurationMs,
  formatCompactTokens,
  formatExactTokens,
  getPricingModelLabels,
  type AiUsageReport,
} from '../../../ui/aiSessions.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import {UI_TOKENS} from '../../../ui/tokens/ui.ts';
import {
  FOCUS_SERIES_COLOR,
  MODEL_SERIES_COLOR,
  TOKEN_SERIES_COLOR,
  TOKEN_SERIES_ORDER,
} from './chartPalette.ts';
import {UsageDonutChart, type DonutSegment} from './UsageDonutChart.tsx';
import {UsageTimelineChart} from './UsageTimelineChart.tsx';

type ScriptSortKey = 'tokens' | 'spend' | 'turns';

export interface AiUsagePanelProps {
  report: AiUsageReport;
  modelFilter: PricingModelId | null;
  onToggleModelFilter: (model: PricingModelId | null) => void;
  onJumpToScriptSessions: (scriptSessionKey: string, scriptTitle: string) => void;
  onSwitchToSessions: () => void;
}

export function AiUsagePanel({
  report,
  modelFilter,
  onToggleModelFilter,
  onJumpToScriptSessions,
  onSwitchToSessions,
}: AiUsagePanelProps) {
  const labels = UI_LABELS.ai.usage;
  const [scriptSort, setScriptSort] = useState<ScriptSortKey>('tokens');

  const tokenSegments: DonutSegment[] = useMemo(() => {
    const labelMap = {
      cachedTokens: labels.timelineSeriesCached,
      nonCachedInputTokens: labels.timelineSeriesFresh,
      toolUseTokens: labels.timelineSeriesToolUse,
      outputTokens: labels.timelineSeriesOutput,
      thoughtTokens: labels.timelineSeriesThought,
    } as const;
    return TOKEN_SERIES_ORDER.map((key) => ({
      key,
      label: labelMap[key],
      value: report[key],
      formattedValue: formatCompactTokens(report[key]),
      color: TOKEN_SERIES_COLOR[key],
    }));
  }, [report, labels]);

  const modelSegments: DonutSegment[] = useMemo(
    () =>
      report.models.map((m) => ({
        key: m.model,
        label: m.shortLabel,
        value: m.totalTokens,
        formattedValue: formatCompactTokens(m.totalTokens),
        secondaryValue: formatEstimatedUsd(m.totalCostUsd),
        color: MODEL_SERIES_COLOR[m.model],
        active: modelFilter === m.model,
      })),
    [report.models, modelFilter]
  );

  const sortedScripts = useMemo(() => {
    const list = [...report.topScripts];
    list.sort((a, b) => {
      if (scriptSort === 'spend') return b.totalCostUsd - a.totalCostUsd || b.totalTokens - a.totalTokens;
      if (scriptSort === 'turns') return b.eventCount - a.eventCount || b.totalTokens - a.totalTokens;
      return b.totalTokens - a.totalTokens || b.totalCostUsd - a.totalCostUsd;
    });
    return list.slice(0, 8);
  }, [report.topScripts, scriptSort]);

  const maxScriptMetric = useMemo(() => {
    if (sortedScripts.length === 0) return 1;
    return sortedScripts.reduce((max, s) => {
      const val =
        scriptSort === 'spend'
          ? s.totalCostUsd
          : scriptSort === 'turns'
            ? s.eventCount
            : s.totalTokens;
      return Math.max(max, val);
    }, 0) || 1;
  }, [sortedScripts, scriptSort]);

  const hasAnyActivity =
    report.totalEvents > 0 || report.strippedLegacySessionsCount > 0;

  if (!hasAnyActivity) {
    return (
      <div className="rounded-2xl border border-border-main bg-surface p-8 text-center space-y-3 shadow-2xs">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-border-main bg-surface-subtle text-text-muted">
          <Activity className="h-4.5 w-4.5" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="font-serif text-sm font-bold text-text-main">{labels.emptyAiTitle}</h3>
          <p className="text-xs text-text-muted leading-relaxed">{labels.emptyAiDesc}</p>
        </div>
        <div>
          <button
            type="button"
            onClick={onSwitchToSessions}
            className={UI_TOKENS.button.actionPill}
          >
            <span>{labels.emptyAiSessionsButton}</span>
          </button>
        </div>
      </div>
    );
  }

  const outAndThought = report.outputTokens + report.thoughtTokens;
  const cacheHitPct = formatCacheHitPercent(report.cacheHitRate);
  const thoughtSharePct =
    report.thoughtOfOutputShare !== null
      ? `${Math.round(report.thoughtOfOutputShare * 100)}%`
      : '0%';

  return (
    <div className="space-y-4">
      {/* Active Model Filter Chip */}
      {modelFilter && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border-main bg-surface px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{backgroundColor: MODEL_SERIES_COLOR[modelFilter]}}
            />
            <span className="font-medium text-text-main truncate">
              {labels.filteredModelBanner(getPricingModelLabels(modelFilter).label)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onToggleModelFilter(null)}
            className="inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-text-body hover:text-text-main cursor-pointer shrink-0"
          >
            <FilterX className="h-3 w-3" />
            <span>{labels.clearFilterButton}</span>
          </button>
        </div>
      )}

      {/* 4 Hero KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Total Tokens */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.kpiTotalTokensTitle}
            </span>
            <Cpu className="h-3.5 w-3.5 text-[var(--phase-logic-text)] shrink-0" />
          </div>
          <div>
            <div
              title={formatExactTokens(report.totalTokens)}
              className="font-mono text-xl font-bold text-text-main tabular-nums tracking-tight"
            >
              {formatCompactTokens(report.totalTokens)}
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted font-mono tabular-nums truncate">
              {labels.kpiTotalTokensSub(
                formatCompactTokens(report.inputTokens),
                formatCompactTokens(report.cachedTokens),
                formatCompactTokens(outAndThought)
              )}
            </p>
          </div>
          {/* Mini inline token composition bar */}
          <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden flex">
            {report.totalTokens > 0 &&
              TOKEN_SERIES_ORDER.map((key) => {
                const pct = (report[key] / report.totalTokens) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={key}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: TOKEN_SERIES_COLOR[key],
                    }}
                  />
                );
              })}
          </div>
        </div>

        {/* KPI 2: Estimated Spend */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.kpiSpendTitle}
            </span>
            <DollarSign className="h-3.5 w-3.5 text-[var(--phase-execution-text)] shrink-0" />
          </div>
          <div>
            <div className="font-mono text-xl font-bold text-text-main tabular-nums tracking-tight">
              {formatEstimatedUsd(report.totalCostUsd)}
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted font-mono tabular-nums truncate">
              {labels.kpiSpendSub(
                report.turnCount,
                report.quickScanCount,
                formatUsdBreakdown(report.avgCostPerEventUsd)
              )}
            </p>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-text-faint tabular-nums">
            <span>{report.activeSessionsInRange} sessions</span>
            <span>{labels.tokenAnatomyRateNote(formatCompactTokens(report.avgTokensPerEvent))}</span>
          </div>
        </div>

        {/* KPI 3: Context Cache */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.kpiCacheTitle}
            </span>
            <DatabaseZap className="h-3.5 w-3.5 text-[var(--phase-aesthetic-text)] shrink-0" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-text-main tabular-nums tracking-tight">
                {cacheHitPct || '—'}
              </span>
              {report.cacheSavingsUsd > 0 && (
                <span className="rounded-md border border-[var(--phase-aesthetic-border)] bg-[var(--phase-aesthetic-bg)] px-1.5 py-0.25 font-mono text-[10px] font-semibold text-[var(--phase-aesthetic-text)] tabular-nums">
                  -{formatUsdBreakdown(report.cacheSavingsUsd)}
                </span>
              )}
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted font-mono tabular-nums truncate">
              {report.cacheHitRate !== null
                ? labels.kpiCacheSub(
                    formatUsdBreakdown(report.cacheSavingsUsd),
                    formatCompactTokens(report.cachedTokens),
                    formatCompactTokens(report.cacheMissedTokens)
                  )
                : labels.kpiCacheUnavailable}
            </p>
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${report.cacheHitRate !== null ? Math.round(report.cacheHitRate * 100) : 0}%`,
                backgroundColor: 'var(--phase-aesthetic-text)',
              }}
            />
          </div>
        </div>

        {/* KPI 4: Reasoning & Pace */}
        <div className="rounded-2xl border border-border-main bg-surface p-3.5 shadow-2xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.kpiReasoningTitle}
            </span>
            <Sparkles className="h-3.5 w-3.5 text-[var(--phase-continuity-text)] shrink-0" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-text-main tabular-nums tracking-tight">
                {formatCompactTokens(report.thoughtTokens)}
              </span>
              <span className="font-mono text-[10.5px] text-text-muted tabular-nums">
                / {formatCompactDurationMs(report.avgLatencyMs)} avg
              </span>
            </div>
            <p className="mt-1 text-[10.5px] text-text-muted font-mono tabular-nums truncate">
              {labels.kpiReasoningSub(
                thoughtSharePct,
                formatCompactDurationMs(report.p50LatencyMs)
              )}
            </p>
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${
                  report.thoughtOfOutputShare !== null
                    ? Math.round(report.thoughtOfOutputShare * 100)
                    : 0
                }%`,
                backgroundColor: 'var(--phase-continuity-text)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Interactive Timeline Chart */}
      <UsageTimelineChart
        timeline={report.timeline}
        activeDaysCount={report.activeDaysCount}
        peakBucketLabel={report.peakBucketLabel}
        peakBucketTokens={report.peakBucketTokens}
      />

      {/* Row 2: Token Anatomy + Model Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-[13.5px] font-bold text-text-main">
              {labels.tokenAnatomyTitle}
            </h3>
            <span className="font-mono text-[10.5px] text-text-muted tabular-nums">
              {formatUsdBreakdown(report.measuredCostUsd)}
            </span>
          </div>
          <UsageDonutChart
            segments={tokenSegments}
            centerValue={formatCompactTokens(report.totalTokens)}
            centerLabel={labels.tokenAnatomyCenterLabel}
          />
        </section>

        <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-[13.5px] font-bold text-text-main">
              {labels.modelMixTitle}
            </h3>
            <span className="text-[10.5px] text-text-faint">{labels.modelMixClickHint}</span>
          </div>
          <UsageDonutChart
            segments={modelSegments}
            centerValue={formatCompactTokens(
              report.models.reduce((sum, m) => sum + m.totalTokens, 0)
            )}
            centerLabel={labels.modelMixCenterLabel}
            onSelectKey={(key) => {
              const typed = key as PricingModelId;
              onToggleModelFilter(modelFilter === typed ? null : typed);
            }}
          />
        </section>
      </div>

      {/* Row 3: Workflow by Focus + Top Scripts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
          <h3 className="font-serif text-[13.5px] font-bold text-text-main">
            {labels.focusBreakdownTitle}
          </h3>
          <div className="space-y-3">
            {report.focuses.map((item) => {
              const pct = Math.round(item.tokenShare * 100);
              return (
                <div key={item.focus} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-medium text-text-main">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{backgroundColor: FOCUS_SERIES_COLOR[item.focus]}}
                      />
                      <span>{labels.focusLabels[item.focus]}</span>
                      <span className="font-mono text-[10px] text-text-faint tabular-nums">
                        {item.eventCount} {item.eventCount === 1 ? 'run' : 'runs'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-text-body tabular-nums">
                      {formatCompactTokens(item.totalTokens)} ·{' '}
                      <span className="text-text-muted">
                        {formatEstimatedUsd(item.totalCostUsd)}
                      </span>{' '}
                      <span className="text-text-faint">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${item.totalTokens > 0 ? Math.max(2, pct) : 0}%`,
                        backgroundColor: FOCUS_SERIES_COLOR[item.focus],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-[13.5px] font-bold text-text-main">
              {labels.topScriptsTitle}
            </h3>
            <div
              role="tablist"
              aria-label={labels.sortGroupAria}
              className={UI_TOKENS.button.segmentedGroup}
            >
              {(
                [
                  {id: 'tokens', label: labels.sortTokens},
                  {id: 'spend', label: labels.sortSpend},
                  {id: 'turns', label: labels.sortTurns},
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

          <div className="space-y-2">
            {sortedScripts.map((script) => {
              const metricVal =
                scriptSort === 'spend'
                  ? script.totalCostUsd
                  : scriptSort === 'turns'
                    ? script.eventCount
                    : script.totalTokens;
              const barPct = Math.max(4, Math.round((metricVal / maxScriptMetric) * 100));
              return (
                <button
                  key={script.scriptSessionKey}
                  type="button"
                  title={labels.scriptJumpTitle}
                  onClick={() =>
                    onJumpToScriptSessions(script.scriptSessionKey, script.scriptTitle)
                  }
                  className="group w-full text-left rounded-xl border border-border-subtle bg-surface-subtle/50 hover:bg-surface-subtle hover:border-border-main px-2.5 py-2 transition-colors cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0 text-xs font-medium text-text-main">
                      <span className="truncate">{script.scriptTitle}</span>
                      {script.scriptStatus === 'deleted' && (
                        <span className="rounded border border-border-subtle bg-surface px-1 py-0.25 text-[9.5px] text-text-faint italic shrink-0">
                          {labels.scriptDeletedSuffix}
                        </span>
                      )}
                      <ArrowUpRight className="h-3 w-3 text-text-faint opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </span>
                    <span className="font-mono text-[10.5px] text-text-body tabular-nums shrink-0">
                      {formatCompactTokens(script.totalTokens)} ·{' '}
                      <span className="text-text-muted">
                        {formatEstimatedUsd(script.totalCostUsd)}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${barPct}%`,
                          backgroundColor: 'var(--phase-logic-text)',
                        }}
                      />
                    </div>
                    <span className="font-mono text-[9.5px] text-text-faint tabular-nums shrink-0">
                      {labels.scriptSessionsCount(script.sessionCount)} · {script.eventCount}R
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Row 4: Tools & Skills Activity */}
      <section className="rounded-2xl border border-border-main bg-surface p-4 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <Wrench className="h-3.5 w-3.5 text-text-muted shrink-0" />
          <h3 className="font-serif text-[13.5px] font-bold text-text-main">
            {labels.toolsSkillsTitle}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.toolsHeading}
            </div>
            {report.topTools.length === 0 ? (
              <p className="text-xs text-text-faint">{labels.noToolsInRange}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {report.topTools.slice(0, 10).map((tool) => (
                  <span
                    key={tool.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border-main bg-surface-subtle px-2 py-1 text-[11px]"
                  >
                    <span className="font-mono text-text-main">{tool.name}</span>
                    <span className="font-mono text-[10px] font-semibold text-text-muted tabular-nums">
                      {tool.count}
                    </span>
                    {tool.errorCount > 0 && (
                      <span className="rounded bg-[var(--phase-execution-bg)] px-1 py-0.25 font-mono text-[9.5px] text-[var(--phase-execution-text)] tabular-nums">
                        {labels.toolErrorsBadge(tool.errorCount)}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-text-faint">
              {labels.skillsHeading}
            </div>
            {report.topSkills.length === 0 ? (
              <p className="text-xs text-text-faint">{labels.noSkillsInRange}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {report.topSkills.slice(0, 10).map((skill) => (
                  <span
                    key={skill.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border-main bg-surface-subtle px-2 py-1 text-[11px]"
                  >
                    <span className="font-medium text-text-main">{skill.name}</span>
                    <span className="font-mono text-[10px] font-semibold text-text-muted tabular-nums">
                      {skill.count}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Legacy Notice + Rate Card Disclaimer */}
      <div className="space-y-1.5 px-1">
        {report.strippedLegacySessionsCount > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-2 text-[11px] text-text-muted">
            <Info className="h-3.5 w-3.5 text-text-faint shrink-0 mt-0.5" />
            <span>
              {labels.legacyStrippedNotice(
                report.strippedLegacySessionsCount,
                formatEstimatedUsd(report.legacyEstimatedCostUsd)
              )}
            </span>
          </div>
        )}
        <p className="text-[10.5px] text-text-faint">{labels.estimateDisclaimer}</p>
      </div>
    </div>
  );
}
