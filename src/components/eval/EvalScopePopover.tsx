import type {EvalDynamicTrack, EvalMomentRow} from '../../core/index.ts';
import {isAudioTrackId} from '../../ui/evalScope.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {getTrackAccentClasses} from './evalStyles.ts';

interface EvalScopePopoverProps {
  tracks: readonly EvalDynamicTrack[];
  momentRows: readonly EvalMomentRow[];
  ignoreAudio: boolean;
  excludedTrackIds: readonly string[];
  excludedMomentNumbers: readonly number[];
  hiddenScopeCount: number;
  onToggleTrack: (trackId: string, solo?: boolean) => void;
  onSelectAllTracks: () => void;
  onExcludeAllTracks: () => void;
  onToggleMoment: (momentNumber: number, solo?: boolean) => void;
  onSelectAllMoments: () => void;
  onExcludeAllMoments: () => void;
  onRestoreAll: () => void;
}

export function EvalScopePopover({
  tracks,
  momentRows,
  ignoreAudio,
  excludedTrackIds,
  excludedMomentNumbers,
  hiddenScopeCount,
  onToggleTrack,
  onSelectAllTracks,
  onExcludeAllTracks,
  onToggleMoment,
  onSelectAllMoments,
  onExcludeAllMoments,
  onRestoreAll,
}: EvalScopePopoverProps) {
  const labels = UI_LABELS.eval.rightPane;

  const selectableTrackIds = tracks
    .filter((tr) => !(ignoreAudio && isAudioTrackId(tr.trackId)))
    .map((tr) => tr.trackId);
  const allTracksSelected =
    selectableTrackIds.length > 0 &&
    selectableTrackIds.every((id) => !excludedTrackIds.includes(id));
  const noTracksSelected =
    selectableTrackIds.length > 0 &&
    selectableTrackIds.every((id) => excludedTrackIds.includes(id));

  const allMomentsSelected =
    momentRows.length > 0 &&
    momentRows.every((row) => !excludedMomentNumbers.includes(row.momentNumber));
  const noMomentsSelected =
    momentRows.length > 0 &&
    momentRows.every((row) => excludedMomentNumbers.includes(row.momentNumber));

  return (
    <div className="absolute right-0 md:left-0 md:right-auto top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border-main bg-surface shadow-xl p-3 space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
        <span className="text-[10px] font-black uppercase tracking-[0.16em] text-text-faint">
          {labels.scopeFilterButton(0)}
        </span>
        {hiddenScopeCount > 0 && (
          <button
            type="button"
            onClick={onRestoreAll}
            className="text-[10.5px] font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
          >
            {labels.scopeRestoreAll}
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-text-faint">
            {labels.scopeTracksHeading}
          </span>
          {selectableTrackIds.length > 0 && (
            <div className="flex items-center gap-1.5 text-[10px] font-semibold">
              <button
                type="button"
                disabled={allTracksSelected}
                onClick={onSelectAllTracks}
                title={labels.scopeTracksAllTitle}
                className="text-text-muted hover:text-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {labels.scopeSelectAll}
              </button>
              <span aria-hidden="true" className="text-border-main">
                ·
              </span>
              <button
                type="button"
                disabled={noTracksSelected}
                onClick={onExcludeAllTracks}
                title={labels.scopeTracksNoneTitle}
                className="text-text-muted hover:text-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {labels.scopeSelectNone}
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tracks.map((track) => {
            const audioMuted = ignoreAudio && isAudioTrackId(track.trackId);
            const excluded = audioMuted || excludedTrackIds.includes(track.trackId);
            const accent = getTrackAccentClasses(track.group, track.label);
            return (
              <button
                key={track.trackId}
                type="button"
                disabled={audioMuted}
                aria-pressed={!excluded}
                onClick={(e) => onToggleTrack(track.trackId, e.altKey)}
                title={audioMuted ? labels.scopeNoAudioHint : labels.scopeTip}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                  excluded
                    ? 'border-border-subtle bg-surface-muted/50 text-text-faint line-through opacity-55 hover:opacity-85'
                    : 'border-violet-500/35 bg-violet-500/8 text-text-main hover:bg-violet-500/14'
                } ${audioMuted ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${accent.dotClass}`} />
                <span>{track.group === 'tag' ? `[${track.label}]` : track.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {momentRows.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-faint">
              {labels.scopeMomentsHeading}
            </span>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold">
              <button
                type="button"
                disabled={allMomentsSelected}
                onClick={onSelectAllMoments}
                title={labels.scopeMomentsAllTitle}
                className="text-text-muted hover:text-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {labels.scopeSelectAll}
              </button>
              <span aria-hidden="true" className="text-border-main">
                ·
              </span>
              <button
                type="button"
                disabled={noMomentsSelected}
                onClick={onExcludeAllMoments}
                title={labels.scopeMomentsNoneTitle}
                className="text-text-muted hover:text-text-main disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {labels.scopeSelectNone}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {momentRows.map((row) => {
              const excluded = excludedMomentNumbers.includes(row.momentNumber);
              return (
                <button
                  key={row.momentNumber}
                  type="button"
                  aria-pressed={!excluded}
                  onClick={(e) => onToggleMoment(row.momentNumber, e.altKey)}
                  title={labels.scopeTip}
                  className={`rounded-lg border px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                    excluded
                      ? 'border-border-subtle bg-surface-muted/50 text-text-faint line-through opacity-55 hover:opacity-85'
                      : 'border-violet-500/35 bg-violet-500/8 text-text-main hover:bg-violet-500/14'
                  }`}
                >
                  {row.macroStateId}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="pt-1 border-t border-border-subtle/70 text-[10px] text-text-faint leading-snug">
        {labels.scopeTip}
      </p>
    </div>
  );
}
