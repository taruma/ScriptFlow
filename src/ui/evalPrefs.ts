import type {EvalCustomQuestion} from '../core/index.ts';
import type {EvalResolution} from '../services/geminiEval.ts';

export const EVAL_PREFS_STORAGE_KEY = 'auteur-eval-prefs-v1';
const MAX_SCRIPT_PREFS = 80;

export interface ScriptEvalPrefs {
  resolution: EvalResolution;
  muteAudio: boolean;
  mutedQuestionKeys: string[];
  customQuestions: EvalCustomQuestion[];
  baselineRunId: string | null;
  updatedAt: number;
}

export const DEFAULT_SCRIPT_EVAL_PREFS: ScriptEvalPrefs = {
  resolution: 'medium',
  muteAudio: false,
  mutedQuestionKeys: [],
  customQuestions: [],
  baselineRunId: null,
  updatedAt: 0,
};

function sanitizeCustomQuestion(raw: unknown): EvalCustomQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  const type =
    obj.type === 'choice' || obj.type === 'score' || obj.type === 'noul' ? obj.type : 'noul';
  const label = typeof obj.label === 'string' ? obj.label.trim() : '';
  const instructions = typeof obj.instructions === 'string' ? obj.instructions.trim() : '';
  if (!label && !instructions) return null;

  return {
    id: obj.id.trim(),
    label: label || instructions.slice(0, 60),
    type,
    instructions: instructions || label,
    ...(typeof obj.trueDescription === 'string' ? {trueDescription: obj.trueDescription} : {}),
    ...(typeof obj.falseDescription === 'string' ? {falseDescription: obj.falseDescription} : {}),
    ...(obj.choiceCriteria && typeof obj.choiceCriteria === 'object' && !Array.isArray(obj.choiceCriteria)
      ? {choiceCriteria: obj.choiceCriteria as Record<string, string>}
      : {}),
    ...(Array.isArray(obj.scoreCriteria)
      ? {
          scoreCriteria: obj.scoreCriteria.filter(
            (s): s is string => typeof s === 'string' && s.trim().length > 0
          ),
        }
      : {}),
    ...(typeof obj.momentNumber === 'number' && Number.isInteger(obj.momentNumber)
      ? {momentNumber: obj.momentNumber}
      : {}),
    enabled: obj.enabled !== false,
  };
}

export function sanitizeScriptEvalPrefs(raw: unknown): ScriptEvalPrefs {
  if (!raw || typeof raw !== 'object') return {...DEFAULT_SCRIPT_EVAL_PREFS};
  const obj = raw as Record<string, unknown>;
  const resolution: EvalResolution =
    obj.resolution === 'low' || obj.resolution === 'high' ? obj.resolution : 'medium';
  const muteAudio = obj.muteAudio === true;
  const mutedQuestionKeys = Array.isArray(obj.mutedQuestionKeys)
    ? Array.from(
        new Set(obj.mutedQuestionKeys.filter((k): k is string => typeof k === 'string' && k.length > 0))
      )
    : [];
  const customQuestions = Array.isArray(obj.customQuestions)
    ? obj.customQuestions
        .map(sanitizeCustomQuestion)
        .filter((item): item is EvalCustomQuestion => item !== null)
    : [];
  const baselineRunId =
    typeof obj.baselineRunId === 'string' && obj.baselineRunId.trim()
      ? obj.baselineRunId.trim()
      : null;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0;

  return {
    resolution,
    muteAudio,
    mutedQuestionKeys,
    customQuestions,
    baselineRunId,
    updatedAt,
  };
}

function readAllPrefsMap(): Record<string, ScriptEvalPrefs> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(EVAL_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, ScriptEvalPrefs> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (k.trim()) {
        out[k] = sanitizeScriptEvalPrefs(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function loadScriptEvalPrefs(scriptSessionKey: string): ScriptEvalPrefs {
  const cleanKey = scriptSessionKey.trim();
  if (!cleanKey) return {...DEFAULT_SCRIPT_EVAL_PREFS};
  const map = readAllPrefsMap();
  return map[cleanKey] ? {...map[cleanKey]} : {...DEFAULT_SCRIPT_EVAL_PREFS};
}

export function saveScriptEvalPrefs(
  scriptSessionKey: string,
  prefs: ScriptEvalPrefs,
  now: () => number = Date.now
): ScriptEvalPrefs {
  const cleanKey = scriptSessionKey.trim();
  const next = sanitizeScriptEvalPrefs({...prefs, updatedAt: now()});
  if (!cleanKey) return next;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return next;
    const map = readAllPrefsMap();
    map[cleanKey] = next;
    const entries = Object.entries(map).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
    const trimmed = Object.fromEntries(entries.slice(0, MAX_SCRIPT_PREFS));
    window.localStorage.setItem(EVAL_PREFS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or restricted environment errors
  }
  return next;
}
