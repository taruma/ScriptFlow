import {useEffect} from 'react';
import {Activity, Award, BarChart3, Compass, HelpCircle, ShieldCheck, X} from 'lucide-react';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';

interface EvalResultsGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function EvalResultsGuideModal({isOpen, onClose}: EvalResultsGuideModalProps) {
  const labels = UI_LABELS.eval.resultsGuideModal;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={UI_TOKENS.modal.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={labels.title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-surface w-full max-w-4xl max-h-[88dvh] rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border-subtle bg-surface-subtle shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/12 text-violet-500"
            >
              <HelpCircle className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-[15px] font-bold tracking-tight text-text-main leading-tight">
                {labels.title}
              </h2>
              <p className="text-[11px] text-text-muted truncate">{labels.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={labels.closeButton}
            className={UI_TOKENS.button.iconClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-5 space-y-4 bg-app">
          {/* Section 1: Score Bands */}
          <section className="rounded-2xl border border-border-main bg-surface p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
              <h3 className="text-xs font-bold text-text-main">{labels.bandsTitle}</h3>
            </div>
            <p className="text-[11.5px] text-text-muted leading-relaxed">{labels.bandsIntro}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {labels.bands.map((band) => {
                const badgeClasses =
                  band.id === 'pass'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : band.id === 'partial'
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300';
                const dotClass =
                  band.id === 'pass'
                    ? 'bg-emerald-500'
                    : band.id === 'partial'
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                return (
                  <div
                    key={band.id}
                    className={`rounded-xl border p-3 space-y-1 ${badgeClasses}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                        {band.name}
                      </span>
                      <span className="font-mono text-[10.5px] font-bold">{band.range}</span>
                    </div>
                    <p className="text-[11px] opacity-90 leading-snug">{band.detail}</p>
                  </div>
                );
              })}
            </div>

            <p className="rounded-xl border border-border-subtle bg-surface-subtle/60 px-3 py-2 text-[11px] text-text-muted leading-relaxed">
              {labels.confNote}
            </p>
          </section>

          {/* Sections 2-5 in responsive grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Verdict & Scorecards */}
            <section className="rounded-2xl border border-border-main bg-surface p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-500 shrink-0" />
                <h3 className="text-xs font-bold text-text-main">{labels.verdictTitle}</h3>
              </div>
              <ul className="space-y-2">
                {labels.verdictItems.map((item) => (
                  <li key={item.label} className="text-[11px] text-text-muted leading-relaxed">
                    <span className="font-semibold text-text-main">{item.label}: </span>
                    {item.text}
                  </li>
                ))}
              </ul>
            </section>

            {/* Telemetry & Drift */}
            <section className="rounded-2xl border border-border-main bg-surface p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-500 shrink-0" />
                <h3 className="text-xs font-bold text-text-main">{labels.telemetryTitle}</h3>
              </div>
              <ul className="space-y-2">
                {labels.telemetryItems.map((item) => (
                  <li key={item.label} className="text-[11px] text-text-muted leading-relaxed">
                    <span className="font-semibold text-text-main">{item.label}: </span>
                    {item.text}
                  </li>
                ))}
              </ul>
            </section>

            {/* Staging & Matrix */}
            <section className="rounded-2xl border border-border-main bg-surface p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-violet-500 shrink-0" />
                <h3 className="text-xs font-bold text-text-main">{labels.matrixTitle}</h3>
              </div>
              <ul className="space-y-2">
                {labels.matrixItems.map((item) => (
                  <li key={item.label} className="text-[11px] text-text-muted leading-relaxed">
                    <span className="font-semibold text-text-main">{item.label}: </span>
                    {item.text}
                  </li>
                ))}
              </ul>
            </section>

            {/* Interactive Triage */}
            <section className="rounded-2xl border border-border-main bg-surface p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-emerald-500 shrink-0" />
                <h3 className="text-xs font-bold text-text-main">{labels.triageTitle}</h3>
              </div>
              <ul className="space-y-2">
                {labels.triageItems.map((item) => (
                  <li key={item.label} className="text-[11px] text-text-muted leading-relaxed">
                    <span className="font-semibold text-text-main">{item.label}: </span>
                    {item.text}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3 border-t border-border-subtle bg-surface shrink-0">
          <button type="button" onClick={onClose} className={UI_TOKENS.button.secondary}>
            {labels.closeButton}
          </button>
        </div>
      </div>
    </div>
  );
}
