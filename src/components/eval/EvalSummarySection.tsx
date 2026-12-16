import {Award, CheckCircle2, ChevronDown, ChevronRight, ShieldAlert} from 'lucide-react';
import type {EvalDeltaSummary, EvalRunReport} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {formatDeltaBadge, getScoreBarClasses} from './evalStyles.ts';

interface EvalSummarySectionProps {
  report: EvalRunReport;
  deltaSummary: EvalDeltaSummary | null;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function EvalSummarySection({
  report,
  deltaSummary,
  collapsed = false,
  onToggleCollapse,
}: EvalSummarySectionProps) {
  const sumLabels = UI_LABELS.eval.summary;
  const resLabels = UI_LABELS.eval.results;

  const failureMode = report.primaryFailureMode;
  const scorecards = report.scorecards;
  if (!failureMode && scorecards.length === 0) return null;

  const passPct =
    report.counts.passRate !== null ? Math.round(report.counts.passRate * 100) : null;
  const overallScore = scorecards.find((s) => s.key === 'score_overall_adherence');

  const topAlternatives = failureMode?.probabilities
    ? Object.entries(failureMode.probabilities)
        .filter(([k]) => k !== failureMode.choice)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
    : [];

  if (collapsed && onToggleCollapse) {
    return (
      <section className="rounded-2xl border border-border-main bg-surface overflow-hidden">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={resLabels.summaryToggleAria}
          className="w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-left hover:bg-surface-subtle/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-text-faint shrink-0" />
            <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-text-muted">
              {resLabels.summarySectionTitle}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
            {failureMode && (
              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-semibold text-text-main">
                {`${failureMode.choice} (${Math.round(failureMode.confidence * 100)}%)`}
              </span>
            )}
            {overallScore && (
              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-bold text-text-main">
                {`${overallScore.score.toFixed(2)}/${overallScore.maxScore}`}
              </span>
            )}
            {passPct !== null && (
              <span className="text-text-muted">
                {sumLabels.passRateLabel(
                  report.counts.passed,
                  report.counts.totalActiveNoul,
                  passPct
                )}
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
            aria-label={resLabels.summaryToggleAria}
            className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-text-faint hover:text-text-main cursor-pointer"
          >
            <ChevronDown className="h-3 w-3" />
            <span>{resLabels.summarySectionTitle}</span>
          </button>
        </div>
      )}

      <div className="@container">
        <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
          {/* Primary Failure Mode Card */}
          {failureMode && (
            <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-2 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {failureMode.choice === 'no_major_failure' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    )}
                    <span className={UI_TOKENS.layout.sectionTitleMini}>
                      {sumLabels.failureModeTitle}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {report.sceneMatch?.band === 'pass' && (
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {sumLabels.sceneMatchPassBadge(Math.round(report.sceneMatch.noul * 100))}
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-text-faint">
                      {sumLabels.confidenceLabel(Math.round(failureMode.confidence * 100))}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-lg border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-xs font-bold text-text-main">
                    {failureMode.choice}
                  </span>
                </div>

                <p className="text-[11px] leading-relaxed text-text-muted">
                  {failureMode.choiceDescription}
                </p>
              </div>

              {topAlternatives.length > 0 && (
                <div className="pt-2 border-t border-border-subtle/70 space-y-1">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-text-faint">
                    {resLabels.summaryAlternativesLabel}
                  </div>
                  <div className="space-y-1">
                    {topAlternatives.map(([altKey, prob]) => (
                      <div
                        key={altKey}
                        className="flex items-center justify-between gap-2 font-mono text-[10px] text-text-muted"
                      >
                        <span className="truncate">{altKey}</span>
                        <span className="tabular-nums shrink-0">{`${Math.round(prob * 100)}%`}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Adherence Scorecards (0-3) */}
          <section className="rounded-2xl border border-border-main bg-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className={UI_TOKENS.layout.sectionTitleMini}>
                  {sumLabels.scorecardsTitle}
                </span>
              </div>
              {passPct !== null && (
                <span className="font-mono text-[10px] font-semibold text-text-muted">
                  {sumLabels.passRateLabel(
                    report.counts.passed,
                    report.counts.totalActiveNoul,
                    passPct
                  )}
                </span>
              )}
            </div>

            {scorecards.length === 0 ? (
              <p className="text-xs text-text-faint">{sumLabels.noScorecards}</p>
            ) : (
              <div className="space-y-2">
                {scorecards.map((sc, idx) => {
                  const pct =
                    sc.maxScore > 0 ? Math.min(100, (sc.score / sc.maxScore) * 100) : 0;
                  const delta = formatDeltaBadge(deltaSummary?.scoreDeltas[sc.key]);
                  return (
                    <div key={sc.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-text-main">{sc.label}</span>
                        <div className="flex items-center gap-1.5 font-mono tabular-nums">
                          {delta && (
                            <span className={`text-[10px] font-bold ${delta.className}`}>
                              {delta.text}
                            </span>
                          )}
                          <span className="font-bold text-text-main">
                            {`${sc.score.toFixed(2)} / ${sc.maxScore}`}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                        <div
                          style={{
                            width: `${pct}%`,
                            animationDelay: `${idx * 35}ms`,
                          }}
                          className={`h-full rounded-full auteur-eval-width-fill ${getScoreBarClasses(
                            sc.score,
                            sc.maxScore
                          )}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
