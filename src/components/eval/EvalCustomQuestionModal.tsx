import {useEffect, useState} from 'react';
import {Plus, Trash2, X} from 'lucide-react';
import type {EvalCustomQuestion, EvalQuestionType} from '../../core/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {UI_TOKENS} from '../../ui/tokens/ui.ts';

interface EvalCustomQuestionModalProps {
  isOpen: boolean;
  initialQuestion?: EvalCustomQuestion | null;
  momentNumbers: readonly number[];
  onSave: (draft: Omit<EvalCustomQuestion, 'id'>, existingId?: string) => void;
  onClose: () => void;
}

interface ChoiceDraftRow {
  key: string;
  desc: string;
}

export function EvalCustomQuestionModal({
  isOpen,
  initialQuestion,
  momentNumbers,
  onSave,
  onClose,
}: EvalCustomQuestionModalProps) {
  const labels = UI_LABELS.eval.customModal;
  const [label, setLabel] = useState('');
  const [type, setType] = useState<EvalQuestionType>('noul');
  const [momentNumber, setMomentNumber] = useState<string>('');
  const [instructions, setInstructions] = useState('');
  const [trueDesc, setTrueDesc] = useState('');
  const [falseDesc, setFalseDesc] = useState('');
  const [choiceRows, setChoiceRows] = useState<ChoiceDraftRow[]>([
    {key: 'yes_clean', desc: 'Executed cleanly as intended.'},
    {key: 'no_broken', desc: 'Missing or broken in the video.'},
  ]);
  const [scoreLevels, setScoreLevels] = useState<string[]>([
    'Fails completely.',
    'Partially realized with clear flaws.',
    'Mostly realized with minor slips.',
    'Completely and faithfully realized.',
  ]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuestion) {
      setLabel(initialQuestion.label);
      setType(initialQuestion.type);
      setMomentNumber(
        initialQuestion.momentNumber !== undefined ? String(initialQuestion.momentNumber) : ''
      );
      setInstructions(initialQuestion.instructions);
      setTrueDesc(initialQuestion.trueDescription ?? '');
      setFalseDesc(initialQuestion.falseDescription ?? '');
      const cEntries = Object.entries(initialQuestion.choiceCriteria ?? {});
      if (cEntries.length >= 2) {
        setChoiceRows(cEntries.map(([key, desc]) => ({key, desc})));
      }
      if (initialQuestion.scoreCriteria && initialQuestion.scoreCriteria.length >= 2) {
        setScoreLevels(initialQuestion.scoreCriteria);
      }
    } else {
      setLabel('');
      setType('noul');
      setMomentNumber('');
      setInstructions('');
      setTrueDesc('Satisfied accurately in the generated video.');
      setFalseDesc('Missing, contradicted, or inaccurately realized in the video.');
      setChoiceRows([
        {key: 'clean', desc: 'Executed cleanly as intended.'},
        {key: 'flawed', desc: 'Partially missing or flawed.'},
      ]);
      setScoreLevels([
        'Fails completely.',
        'Partially realized with clear flaws.',
        'Mostly realized with minor slips.',
        'Completely and faithfully realized.',
      ]);
    }
  }, [isOpen, initialQuestion]);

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

  const canSave = instructions.trim().length > 0 || label.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const parsedMoment = momentNumber.trim() ? Number.parseInt(momentNumber, 10) : undefined;
    const choiceCriteria: Record<string, string> = {};
    for (const row of choiceRows) {
      const cleanKey = row.key
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_');
      if (cleanKey && row.desc.trim()) {
        choiceCriteria[cleanKey] = row.desc.trim();
      }
    }

    onSave(
      {
        label: label.trim() || instructions.trim().slice(0, 60),
        type,
        instructions: instructions.trim() || label.trim(),
        ...(type === 'noul'
          ? {trueDescription: trueDesc.trim(), falseDescription: falseDesc.trim()}
          : {}),
        ...(type === 'choice' ? {choiceCriteria} : {}),
        ...(type === 'score'
          ? {scoreCriteria: scoreLevels.map((s) => s.trim()).filter(Boolean)}
          : {}),
        ...(parsedMoment !== undefined && Number.isInteger(parsedMoment)
          ? {momentNumber: parsedMoment}
          : {}),
        enabled: initialQuestion?.enabled ?? true,
      },
      initialQuestion?.id
    );
    onClose();
  };

  return (
    <div
      className={UI_TOKENS.modal.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={initialQuestion ? labels.editTitle : labels.addTitle}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-surface w-full max-w-2xl max-h-[88dvh] rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border-subtle bg-surface-subtle shrink-0">
          <h2 className="font-serif text-[15px] font-bold tracking-tight text-text-main">
            {initialQuestion ? labels.editTitle : labels.addTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.cancelButton}
            className={UI_TOKENS.button.iconClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0">
          <div className="flex-1 overflow-y-auto auteur-pane-scroll p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-text-muted">
                  {labels.labelField}
                </span>
                <input
                  type="text"
                  data-native-undo="true"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={labels.labelPlaceholder}
                  className="w-full rounded-xl border border-border-main bg-app px-3 py-2 text-xs text-text-main placeholder:text-text-faint focus:outline-none focus:ring-1 focus:ring-border-main"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-text-muted">
                  {labels.typeField}
                </span>
                <select
                  data-native-undo="true"
                  value={type}
                  onChange={(e) => setType(e.target.value as EvalQuestionType)}
                  className="w-full rounded-xl border border-border-main bg-app px-3 py-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-border-main"
                >
                  <option value="noul">{labels.typeNoul}</option>
                  <option value="choice">{labels.typeChoice}</option>
                  <option value="score">{labels.typeScore}</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-text-muted">
                {labels.momentField}
              </span>
              <select
                data-native-undo="true"
                value={momentNumber}
                onChange={(e) => setMomentNumber(e.target.value)}
                className="w-full rounded-xl border border-border-main bg-app px-3 py-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-border-main"
              >
                <option value="">{labels.momentNone}</option>
                {momentNumbers.map((num) => (
                  <option key={num} value={String(num)}>
                    {`S${num} — Moment ${num}`}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-text-muted">
                {labels.instructionsField}
              </span>
              <textarea
                data-native-undo="true"
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={labels.instructionsPlaceholder}
                className="w-full rounded-xl border border-border-main bg-app px-3 py-2 text-xs text-text-main placeholder:text-text-faint focus:outline-none focus:ring-1 focus:ring-border-main"
              />
            </label>

            {type === 'noul' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-text-muted">
                    {labels.trueDescField}
                  </span>
                  <textarea
                    data-native-undo="true"
                    rows={2}
                    value={trueDesc}
                    onChange={(e) => setTrueDesc(e.target.value)}
                    className="w-full rounded-xl border border-border-main bg-app px-3 py-2 text-xs text-text-main focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-text-muted">
                    {labels.falseDescField}
                  </span>
                  <textarea
                    data-native-undo="true"
                    rows={2}
                    value={falseDesc}
                    onChange={(e) => setFalseDesc(e.target.value)}
                    className="w-full rounded-xl border border-border-main bg-app px-3 py-2 text-xs text-text-main focus:outline-none"
                  />
                </label>
              </div>
            )}

            {type === 'choice' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-text-muted">
                    {labels.choiceRowsLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setChoiceRows((prev) => [
                        ...prev,
                        {key: `option_${prev.length + 1}`, desc: ''},
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-main hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{labels.addChoiceRow}</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {choiceRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        data-native-undo="true"
                        value={row.key}
                        onChange={(e) =>
                          setChoiceRows((prev) =>
                            prev.map((r, i) => (i === idx ? {...r, key: e.target.value} : r))
                          )
                        }
                        className="w-36 rounded-lg border border-border-main bg-app px-2.5 py-1.5 font-mono text-[11px] text-text-main focus:outline-none"
                      />
                      <input
                        type="text"
                        data-native-undo="true"
                        value={row.desc}
                        onChange={(e) =>
                          setChoiceRows((prev) =>
                            prev.map((r, i) => (i === idx ? {...r, desc: e.target.value} : r))
                          )
                        }
                        className="flex-1 rounded-lg border border-border-main bg-app px-2.5 py-1.5 text-xs text-text-main focus:outline-none"
                      />
                      {choiceRows.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setChoiceRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className={UI_TOKENS.button.iconGhost}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {type === 'score' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-text-muted">
                    {labels.scoreLevelsLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setScoreLevels((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-main hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{labels.addScoreLevel}</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {scoreLevels.map((lvl, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 text-center font-mono text-[11px] font-bold text-text-muted">
                        {idx}
                      </span>
                      <input
                        type="text"
                        data-native-undo="true"
                        value={lvl}
                        onChange={(e) =>
                          setScoreLevels((prev) =>
                            prev.map((s, i) => (i === idx ? e.target.value : s))
                          )
                        }
                        className="flex-1 rounded-lg border border-border-main bg-app px-2.5 py-1.5 text-xs text-text-main focus:outline-none"
                      />
                      {scoreLevels.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setScoreLevels((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className={UI_TOKENS.button.iconGhost}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-border-subtle bg-surface-subtle flex items-center justify-end gap-2 shrink-0">
            <button type="button" onClick={onClose} className={UI_TOKENS.button.secondary}>
              {labels.cancelButton}
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className={`${UI_TOKENS.button.primary} disabled:opacity-50`}
            >
              {labels.saveButton}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
