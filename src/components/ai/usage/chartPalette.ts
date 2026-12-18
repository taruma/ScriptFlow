import type {AssistantFocus} from '../../../services/auteurKnowledge.ts';
import type {PricingModelId} from '../../../ui/aiPricing.ts';

export type TokenSeriesKey =
  | 'cachedTokens'
  | 'nonCachedInputTokens'
  | 'toolUseTokens'
  | 'outputTokens'
  | 'thoughtTokens';

export const TOKEN_SERIES_ORDER: readonly TokenSeriesKey[] = [
  'cachedTokens',
  'nonCachedInputTokens',
  'toolUseTokens',
  'outputTokens',
  'thoughtTokens',
] as const;

export const TOKEN_SERIES_COLOR: Record<TokenSeriesKey, string> = {
  cachedTokens: 'var(--phase-aesthetic-text)',
  nonCachedInputTokens: 'var(--phase-logic-text)',
  toolUseTokens: 'var(--phase-opening-text)',
  outputTokens: 'var(--phase-intent-text)',
  thoughtTokens: 'var(--phase-continuity-text)',
};

export const SPEND_SERIES_COLOR = 'var(--phase-execution-text)';

export const MODEL_SERIES_COLOR: Record<PricingModelId, string> = {
  'gemini-helium': 'var(--phase-aesthetic-text)',
  'gemini-4-hydrogen': 'var(--phase-opening-text)',
  'gemini-4-neon': 'var(--phase-logic-text)',
  'gemini-4-carbon': 'var(--phase-continuity-text)',
  'gemini-3.8-flash': 'var(--phase-intent-text)',
  'gemini-3.5-flash-lite': 'var(--phase-slate-text)',
  'gemini-decision-2': 'var(--phase-execution-text)',
  'gemini-decision-1': 'var(--phase-slate-text)',
};

export const FOCUS_SERIES_COLOR: Record<AssistantFocus, string> = {
  plan: 'var(--phase-logic-text)',
  write: 'var(--phase-aesthetic-text)',
  audit: 'var(--phase-intent-text)',
};

export const STORAGE_SERIES_COLOR = {
  scripts: 'var(--phase-logic-text)',
  snapshots: 'var(--phase-intent-text)',
  aiChats: 'var(--phase-aesthetic-text)',
  aiTraces: 'var(--phase-execution-text)',
  assets: 'var(--phase-continuity-text)',
} as const;

export const TOPOLOGY_PALETTE = [
  'var(--phase-logic-text)',
  'var(--phase-aesthetic-text)',
  'var(--phase-intent-text)',
  'var(--phase-continuity-text)',
  'var(--phase-execution-text)',
  'var(--phase-opening-text)',
  'var(--phase-slate-text)',
] as const;

export const STUDIO_ACTIVITY_COLORS = {
  snapshotsSaved: 'var(--phase-intent-text)',
  scriptsUpdated: 'var(--phase-logic-text)',
} as const;
