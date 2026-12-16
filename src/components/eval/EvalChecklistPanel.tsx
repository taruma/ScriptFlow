import {useMemo, useState} from 'react';
import {ChevronDown, ChevronRight, Edit3, Trash2, VolumeX} from 'lucide-react';
import {
  resolveEvalItemTrack,
  type CompiledCinemaEval,
  type CompiledEvalItem,
  type EvalCategory,
  type EvalCustomQuestion,
  type EvalResolvedTrackMeta,
} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';
import {getTrackAccentClasses} from './evalStyles.ts';

interface EvalChecklistPanelProps {
  compiled: CompiledCinemaEval;
  customQuestions: readonly EvalCustomQuestion[];
  filterMode: 'all' | 'custom';
  onToggleMuteQuestion: (key: string) => void;
  onToggleMuteCategory: (category: EvalCategory) => void;
  onToggleMuteTrack?: (trackId: string) => void;
  onEditCustomQuestion: (question: EvalCustomQuestion) => void;
  onDeleteCustomQuestion: (id: string) => void;
}

function trackSortRank(track: EvalResolvedTrackMeta): number {
  if (track.trackId === 'CAM') return 0;
  if (track.trackId === 'ACT') return 1;
  if (track.trackId === 'DIALOGUE') return 2;
  if (track.trackId === 'FOLEY') return 3;
  if (track.trackId === 'SCORE') return 4;
  if (track.trackId === 'AUDIO') return 5;
  if (track.group === 'link') return 90;
  return 20;
}

function ChecklistItemRow({
  item,
  onToggleMute,
  customQuestion,
  onEditCustom,
  onDeleteCustom,
}: {
  item: CompiledEvalItem;
  onToggleMute: (key: string) => void;
  customQuestion?: EvalCustomQuestion;
  onEditCustom?: (q: EvalCustomQuestion) => void;
  onDeleteCustom?: (id: string) => void;
}) {
  const labels = UI_LABELS.eval.checklist;
  const [expanded, setExpanded] = useState(false);
  const {key, question, meta} = item;
  const track = meta.momentNumber !== undefined && !meta.isCustom ? resolveEvalItemTrack(meta) : null;
  const trackAccent = track ? getTrackAccentClasses(track.group, track.label) : null;

  return (
    <div
      className={`rounded-xl border px-3 py-2 transition-colors ${
        meta.muted
          ? 'border-border-subtle bg-surface-subtle/50 opacity-65'
          : 'border-border-main bg-surface'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-muted">
              {meta.subStateId ?? meta.macroStateId ?? meta.category}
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
              {meta.label}
            </span>
            {meta.muted && (
              <span className="inline-flex items-center gap-1 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-text-faint">
                <VolumeX className="h-2.5 w-2.5" />
                <span>
                  {meta.muteReason === 'audio_muted'
                    ? labels.mutedAudioBadge
                    : labels.mutedUserBadge}
                </span>
              </span>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-text-body">{question.instructions}</p>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-[10px] font-medium text-text-faint hover:text-text-main cursor-pointer"
          >
            {expanded ? labels.hideCriteria : labels.showCriteria}
          </button>

          {expanded && (
            <div className="mt-1.5 rounded-lg border border-border-subtle bg-app p-2 text-[11px] space-y-1">
              {question.type === 'noul' && (
                <>
                  <p className="text-text-muted">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {labels.trueLabel}{' '}
                    </span>
                    {question.criteria.true_description}
                  </p>
                  <p className="text-text-muted">
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      {labels.falseLabel}{' '}
                    </span>
                    {question.criteria.false_description}
                  </p>
                </>
              )}
              {question.type === 'score' && (
                <ol className="list-decimal list-inside space-y-0.5 text-text-muted">
                  {question.criteria.map((c, idx) => (
                    <li key={idx}>
                      <span className="font-mono font-semibold">{idx}:</span> {c}
                    </li>
                  ))}
                </ol>
              )}
              {question.type === 'choice' && (
                <ul className="space-y-0.5 text-text-muted">
                  {Object.entries(question.criteria).map(([ck, cd]) => (
                    <li key={ck}>
                      <span className="font-mono font-semibold">{ck}:</span> {cd}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {customQuestion && onEditCustom && onDeleteCustom && (
            <>
              <button
                type="button"
                onClick={() => onEditCustom(customQuestion)}
                aria-label={labels.editCustom}
                className={UI_TOKENS.button.iconGhost}
              >
                <Edit3 className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteCustom(customQuestion.id)}
                aria-label={labels.deleteCustom}
                className={`${UI_TOKENS.button.iconGhost} hover:text-rose-500`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}

          {meta.muteReason !== 'audio_muted' && (
            <button
              type="button"
              onClick={() => onToggleMute(key)}
              className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                meta.muted
                  ? 'border-border-main bg-surface text-text-main hover:bg-surface-subtle'
                  : 'border-border-subtle bg-surface-subtle text-text-muted hover:text-text-main'
              }`}
            >
              {meta.muted ? labels.unmuteLabel : labels.muteLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EvalChecklistPanel({
  compiled,
  customQuestions,
  filterMode,
  onToggleMuteQuestion,
  onToggleMuteCategory,
  onToggleMuteTrack,
  onEditCustomQuestion,
  onDeleteCustomQuestion,
}: EvalChecklistPanelProps) {
  const labels = UI_LABELS.eval.checklist;
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    gate: false,
    scores: false,
    choice: false,
    staging: true,
    consistency: true,
    moments: true,
    custom: true,
  });

  const toggleSection = (id: string) =>
    setOpenSections((prev) => ({...prev, [id]: !prev[id]}));

  const gateItems = compiled.items.filter((it) => it.meta.category === 'gate');
  const scoreItems = compiled.items.filter((it) => it.meta.category === 'score');
  const choiceItems = compiled.items.filter((it) => it.meta.category === 'choice');
  const stagingItems = compiled.items.filter(
    (it) => it.meta.category === 'aesthetic' || it.meta.category === 'logic'
  );
  const consistencyItems = compiled.items.filter(
    (it) => it.meta.category === 'consistency'
  );
  const momentItems = compiled.items.filter(
    (it) => it.meta.momentNumber !== undefined && !it.meta.isCustom
  );
  const dynamicMomentTracks = useMemo(() => {
    const map = new Map<
      string,
      {track: EvalResolvedTrackMeta; items: CompiledEvalItem[]}
    >();
    for (const it of momentItems) {
      const track = resolveEvalItemTrack(it.meta);
      const entry = map.get(track.trackId) ?? {track, items: []};
      entry.items.push(it);
      map.set(track.trackId, entry);
    }
    return Array.from(map.values()).sort((a, b) => {
      const diff = trackSortRank(a.track) - trackSortRank(b.track);
      if (diff !== 0) return diff;
      return a.track.label.localeCompare(b.track.label);
    });
  }, [momentItems]);
  const customItems = compiled.items.filter((it) => it.meta.isCustom);
  const customById = new Map(customQuestions.map((cq) => [cq.id, cq]));

  const renderSection = (
    id: string,
    title: string,
    sectionItems: CompiledEvalItem[],
    extraHeader?: React.ReactNode
  ) => {
    if (sectionItems.length === 0 && id !== 'custom') return null;
    const isOpen = openSections[id] ?? true;
    const activeInGroup = sectionItems.filter((it) => !it.meta.muted).length;

    return (
      <section className="rounded-2xl border border-border-main bg-surface-subtle/40 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-surface border-b border-border-subtle">
          <button
            type="button"
            onClick={() => toggleSection(id)}
            className="flex items-center gap-1.5 text-left cursor-pointer"
          >
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-text-faint" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-text-faint" />
            )}
            <span className="text-xs font-bold text-text-main">{title}</span>
            <span className="font-mono text-[10px] text-text-faint">
              ({activeInGroup}/{sectionItems.length})
            </span>
          </button>
          {extraHeader}
        </div>

        {isOpen && (
          <div className="p-3 space-y-2">
            {sectionItems.length === 0 ? (
              <p className="text-xs text-text-faint py-2 text-center">
                {labels.noCustomQuestions}
              </p>
            ) : (
              sectionItems.map((it) => (
                <ChecklistItemRow
                  key={it.key}
                  item={it}
                  onToggleMute={onToggleMuteQuestion}
                  customQuestion={
                    it.meta.customId ? customById.get(it.meta.customId) : undefined
                  }
                  onEditCustom={onEditCustomQuestion}
                  onDeleteCustom={onDeleteCustomQuestion}
                />
              ))
            )}
          </div>
        )}
      </section>
    );
  };

  if (filterMode === 'custom') {
    return (
      <div className="space-y-4">
        {renderSection('custom', labels.customHeader, customItems)}
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {renderSection('custom', labels.customHeader, customItems)}
      {renderSection('gate', labels.gateHeader, gateItems)}
      {renderSection('scores', labels.scoreRubricsHeader, scoreItems)}
      {renderSection('choice', labels.failureModeHeader, choiceItems)}
      {renderSection('staging', labels.stagingHeader, stagingItems)}
      {renderSection('consistency', labels.consistencyHeader, consistencyItems)}
      {renderSection(
        'moments',
        labels.momentsHeader,
        momentItems,
        <div className="flex flex-wrap items-center gap-1">
          {dynamicMomentTracks.map(({track, items}) => {
            const allMuted = items.every((it) => it.meta.muted);
            const accent = getTrackAccentClasses(track.group, track.label);
            const displayTag = track.group === 'tag' ? `[${track.label}]` : track.label;
            return (
              <button
                key={track.trackId}
                type="button"
                onClick={() => {
                  if (onToggleMuteTrack) {
                    onToggleMuteTrack(track.trackId);
                  } else {
                    const fallbackCat =
                      track.group === 'tag'
                        ? 'OTHER'
                        : (track.trackId as EvalCategory);
                    onToggleMuteCategory(fallbackCat);
                  }
                }}
                aria-label={labels.muteColumnAria(displayTag)}
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                  allMuted
                    ? 'border-border-subtle bg-surface-muted text-text-faint line-through opacity-75'
                    : 'border-border-main bg-surface-subtle text-text-body hover:bg-surface-muted'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${accent.dotClass}`} />
                <span>{displayTag}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
