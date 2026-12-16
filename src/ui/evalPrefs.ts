import type {EvalCustomQuestion} from '../core/index.ts';
import type {EvalResolution} from '../services/geminiEval.ts';
import {
  type DraftBriefState,
  type ReferenceAttachment,
  type ReferenceEntry,
  type ReferenceKind,
  type ReferenceSourceKind,
} from './aiAssistant.ts';
import {stripBriefMediaForStorage} from './aiSessions.ts';

export const EVAL_PREFS_STORAGE_KEY = 'auteur-eval-prefs-v1';
const MAX_SCRIPT_PREFS = 80;

export interface ScriptEvalPrefs {
  resolution: EvalResolution;
  muteAudio: boolean;
  mutedQuestionKeys: string[];
  customQuestions: EvalCustomQuestion[];
  baselineRunId: string | null;
  brief?: DraftBriefState;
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

function sanitizeEvalBriefAttachment(raw: unknown): ReferenceAttachment | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const source: ReferenceSourceKind | null =
    obj.source === 'inline' || obj.source === 'files_api' || obj.source === 'youtube'
      ? obj.source
      : null;
  if (!source) return undefined;
  const mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.trim() : '';
  const fingerprint = typeof obj.fingerprint === 'string' ? obj.fingerprint.trim() : '';
  if (!mimeType || !fingerprint) return undefined;

  return {
    source,
    mimeType,
    fingerprint,
    ...(typeof obj.fileName === 'string' && obj.fileName.trim() ? {fileName: obj.fileName} : {}),
    ...(typeof obj.sizeBytes === 'number' && Number.isFinite(obj.sizeBytes)
      ? {sizeBytes: obj.sizeBytes}
      : {}),
    ...(typeof obj.width === 'number' && Number.isFinite(obj.width) ? {width: obj.width} : {}),
    ...(typeof obj.height === 'number' && Number.isFinite(obj.height) ? {height: obj.height} : {}),
    ...(typeof obj.inlineBase64 === 'string' && obj.inlineBase64.length > 0
      ? {inlineBase64: obj.inlineBase64}
      : {}),
    ...(typeof obj.previewUrl === 'string' && obj.previewUrl.length > 0
      ? {previewUrl: obj.previewUrl}
      : {}),
    ...(typeof obj.inlineText === 'string' ? {inlineText: obj.inlineText} : {}),
    ...(typeof obj.sectionTag === 'string' && obj.sectionTag.trim()
      ? {sectionTag: obj.sectionTag}
      : {}),
    ...(typeof obj.uri === 'string' && obj.uri.trim() ? {uri: obj.uri.trim()} : {}),
    ...(typeof obj.filesApiName === 'string' && obj.filesApiName.trim()
      ? {filesApiName: obj.filesApiName}
      : {}),
    ...(typeof obj.expirationTime === 'string' && obj.expirationTime.trim()
      ? {expirationTime: obj.expirationTime}
      : {}),
    ...(typeof obj.uploadedByKeyFingerprint === 'string' && obj.uploadedByKeyFingerprint.trim()
      ? {uploadedByKeyFingerprint: obj.uploadedByKeyFingerprint}
      : {}),
    ...(obj.processingMode === 'static' || obj.processingMode === 'agentic'
      ? {processingMode: obj.processingMode}
      : {}),
    ...(typeof obj.contentHash === 'string' && obj.contentHash.trim()
      ? {contentHash: obj.contentHash}
      : {}),
  };
}

function sanitizeEvalBriefEntry(raw: unknown): ReferenceEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  if (!id) return null;
  const kind: ReferenceKind =
    obj.kind === 'image' || obj.kind === 'video' || obj.kind === 'audio' || obj.kind === 'text'
      ? obj.kind
      : 'text';
  const handle = typeof obj.handle === 'string' ? obj.handle : '';
  const label = typeof obj.label === 'string' ? obj.label : '';
  const attachment = sanitizeEvalBriefAttachment(obj.attachment);

  return {
    id,
    handle,
    kind,
    label,
    ...(typeof obj.note === 'string' ? {note: obj.note} : {}),
    ...(typeof obj.assetId === 'string' && obj.assetId.trim() ? {assetId: obj.assetId.trim()} : {}),
    ...(typeof obj.contentHash === 'string' && obj.contentHash.trim()
      ? {contentHash: obj.contentHash.trim()}
      : {}),
    ...(attachment ? {attachment} : {}),
    ...(typeof obj.omittedAttachmentTag === 'string' && obj.omittedAttachmentTag.trim()
      ? {omittedAttachmentTag: obj.omittedAttachmentTag}
      : {}),
  };
}

export function sanitizeEvalBrief(raw: unknown): DraftBriefState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const enabled = obj.enabled !== false;
  const specs = typeof obj.specs === 'string' ? obj.specs : '';
  const subtext = typeof obj.subtext === 'string' ? obj.subtext : '';
  const references = Array.isArray(obj.references)
    ? obj.references
        .map(sanitizeEvalBriefEntry)
        .filter((entry): entry is ReferenceEntry => entry !== null)
    : [];

  if (enabled && references.length === 0 && !specs.trim() && !subtext.trim()) {
    return undefined;
  }

  return {
    enabled,
    references,
    specs,
    subtext,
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
  const brief = sanitizeEvalBrief(obj.brief);
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0;

  return {
    resolution,
    muteAudio,
    mutedQuestionKeys,
    customQuestions,
    baselineRunId,
    ...(brief ? {brief} : {}),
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
  const timestamp = now();
  const compactedBrief = prefs.brief ? stripBriefMediaForStorage(prefs.brief, timestamp).brief : undefined;
  const next = sanitizeScriptEvalPrefs({
    ...prefs,
    ...(compactedBrief ? {brief: compactedBrief} : {}),
    updatedAt: timestamp,
  });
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
