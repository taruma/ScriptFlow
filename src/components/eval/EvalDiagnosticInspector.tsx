import {useEffect, useRef, useState} from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  PanelRightClose,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  resolveEvalItemTrack,
  type EvalCheckedNoulItem,
  type EvalDeltaSummary,
} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {formatTimelineClock} from '../../ui/timeline/index.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {
  formatDeltaBadge,
  getBandBadgeClasses,
  getBandFillClass,
  getTrackAccentClasses,
} from './evalStyles.ts';

interface EvalDiagnosticInspectorProps {
  title: string;
  subtitle?: string;
  items: readonly EvalCheckedNoulItem[];
  momentNumber?: number;
  targetId?: string;
  hasScope: boolean;
  deltaSummary: EvalDeltaSummary | null;
  beatStartSecByMoment: ReadonlyMap<number, number>;
  hasVideoMounted: boolean;
  isSideDrawer?: boolean;
  onCollapseDrawer?: () => void;
  onClearScope: () => void;
  onToggleMuteQuestion: (key: string) => void;
  onSeekVideo: (seconds: number) => void;
  onJumpToTarget: (targetId: string) => void;
}

export function EvalDiagnosticInspector({
  title,
  subtitle,
  items,
  momentNumber,
  targetId,
  hasScope,
  deltaSummary,
  beatStartSecByMoment,
  hasVideoMounted,
  isSideDrawer = false,
  onCollapseDrawer,
  onClearScope,
  onToggleMuteQuestion,
  onSeekVideo,
  onJumpToTarget,
}: EvalDiagnosticInspectorProps) {
  const labels = UI_LABELS.eval.results;
  const checklistLabels = UI_LABELS.eval.checklist;
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [title, items.length]);

  const toggleExpanded = (key: string) =>
    setExpandedKeys((prev) => ({...prev, [key]: !prev[key]}));

  const handleCopySummary = async () => {
    const lines = items.map((it) => {
      const track = it.momentNumber !== undefined ? resolveEvalItemTrack(it) : null;
      const prefix = it.subStateId ?? it.macroStateId ?? it.category.toUpperCase();
      const tag = track?.group === 'tag' ? ` [${track.label}]` : '';
      const score = it.muted ? 'muted' : it.noul !== null ? it.noul.toFixed(2) : '—';
      const delta = deltaSummary?.itemDeltas[it.key];
      const deltaStr =
        delta !== undefined && Math.abs(delta) >= 0.005
          ? ` (${delta > 0 ? '+' : ''}${delta.toFixed(2)})`
          : '';
      return `- ${prefix}${tag} ${it.label}: ${score}${deltaStr}`;
    });
    const text = [`### ${title}`, ...lines].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const estStartSec =
    momentNumber !== undefined ? beatStartSecByMoment.get(momentNumber) : undefined;

  return (
    <section
      className={
        isSideDrawer
          ? 'flex flex-col @[780px]:h-full bg-surface-subtle/25 overflow-hidden'
          : 'rounded-2xl border border-border-main bg-surface overflow-hidden'
      }
    >
      <div className="flex flex-col gap-2 px-3.5 py-2.5 bg-surface-subtle border-b border-border-subtle shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.18em] text-text-faint">
                {labels.inspectorTitle}
              </span>
              <span className="font-mono text-[10px] text-text-faint">
                ({items.length})
              </span>
            </div>
            <div className="text-xs font-bold text-text-main truncate">{title}</div>
            {subtitle && (
              <div className="text-[10.5px] text-text-muted truncate">{subtitle}</div>
            )}
          </div>

          {onCollapseDrawer && (
            <button
              type="button"
              onClick={onCollapseDrawer}
              title={labels.inspectorHideAria}
              aria-label={labels.inspectorHideAria}
              className={`${UI_TOKENS.button.iconGhost} hidden @[780px]:inline-flex shrink-0`}
            >
              <PanelRightClose className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleCopySummary}
              className={UI_TOKENS.button.actionPill}
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-500" />
              ) : (
                <Copy className="h-3 w-3 text-text-muted" />
              )}
              <span>{copied ? labels.inspectorCopied : labels.inspectorCopyButton}</span>
            </button>
          )}

          {hasScope && (
            <button
              type="button"
              onClick={onClearScope}
              className={UI_TOKENS.button.actionPill}
            >
              <span>{labels.inspectorShowAllMatching}</span>
            </button>
          )}

          {estStartSec !== undefined && (
            <button
              type="button"
              disabled={!hasVideoMounted}
              onClick={() => onSeekVideo(estStartSec)}
              title={!hasVideoMounted ? labels.seekVideoDisabledTitle : undefined}
              className={`${UI_TOKENS.button.actionPill} disabled:opacity-45 disabled:cursor-not-allowed`}
            >
              <Play className="h-3 w-3 text-emerald-500" />
              <span>{labels.seekVideoButton(formatTimelineClock(estStartSec))}</span>
            </button>
          )}

          {targetId && (
            <button
              type="button"
              onClick={() => onJumpToTarget(targetId)}
              className={UI_TOKENS.button.actionPill}
            >
              <span>{labels.jumpToLiveButton}</span>
              <ArrowUpRight className="h-3 w-3 text-sky-500" />
            </button>
          )}
        </div>
      </div>

      <div
        ref={scrollBodyRef}
        className={
          isSideDrawer
            ? 'flex-1 @[780px]:overflow-y-auto auteur-pane-scroll p-3 space-y-2'
            : 'p-3.5 space-y-2.5'
        }
      >
        {items.length === 0 ? (
          <p className="text-xs text-text-faint text-center py-4">{labels.noMatchFilter}</p>
        ) : (
          items.map((item) => {
            const delta = formatDeltaBadge(deltaSummary?.itemDeltas[item.key]);
            const confPct =
              item.confidence !== null ? Math.round(item.confidence * 100) : null;
            const noulPct = item.noul !== null ? Math.round(item.noul * 100) : 0;
            const track = item.momentNumber !== undefined ? resolveEvalItemTrack(item) : null;
            const trackAccent = track
              ? getTrackAccentClasses(track.group, track.label)
              : null;
            const isExpanded = Boolean(expandedKeys[item.key]);

            return (
              <div
                key={item.key}
                className={`rounded-xl border p-3 space-y-2 transition-colors ${
                  item.muted
                    ? 'border-border-subtle bg-surface-subtle/50 opacity-65'
                    : 'border-border-subtle bg-app/75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-muted">
                      {item.subStateId ?? item.macroStateId ?? item.category}
                    </span>
                    {track && trackAccent && (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${trackAccent.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${trackAccent.dotClass}`} />
                        {track.group === 'tag' ? `[${track.label}]` : track.label}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-text-main break-words">
                      {item.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {delta && (
                      <span className={`font-mono text-[10.5px] font-bold ${delta.className}`}>
                        {`${delta.text} vs base`}
                      </span>
                    )}
                    {confPct !== null && (
                      <span className="font-mono text-[10px] text-text-faint">
                        {`${confPct}% conf`}
                      </span>
                    )}
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${getBandBadgeClasses(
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
                    {item.muteReason !== 'audio_muted' && (
                      <button
                        type="button"
                        onClick={() => onToggleMuteQuestion(item.key)}
                        title={item.muted ? checklistLabels.unmuteLabel : checklistLabels.muteLabel}
                        className={UI_TOKENS.button.iconGhost}
                      >
                        {item.muted ? (
                          <Volume2 className="h-3.5 w-3.5 text-text-faint" />
                        ) : (
                          <VolumeX className="h-3.5 w-3.5 text-text-muted" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Probability Gauge Bar */}
                {!item.muted && item.noul !== null && (
                  <div className="h-1 w-full rounded-full bg-surface-muted overflow-hidden">
                    <div
                      style={{width: `${noulPct}%`}}
                      className={`h-full rounded-full auteur-eval-width-fill ${getBandFillClass(
                        item.band,
                        false
                      )}`}
                    />
                  </div>
                )}

                <p className="text-xs leading-relaxed text-text-body">{item.instructions}</p>

                <button
                  type="button"
                  onClick={() => toggleExpanded(item.key)}
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-text-faint hover:text-text-main cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                  <span>
                    {isExpanded ? checklistLabels.hideCriteria : checklistLabels.showCriteria}
                  </span>
                </button>

                {isExpanded && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px] text-text-muted border-t border-border-subtle/70">
                    <div>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {`${checklistLabels.trueLabel} `}
                      </span>
                      {item.trueDescription}
                    </div>
                    <div>
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {`${checklistLabels.falseLabel} `}
                      </span>
                      {item.falseDescription}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
