import {
  extractMetadata,
  inferSceneTopologyFromDocument,
  parseAuteurScript,
  type SceneTopology,
} from '../../core/index.ts';
import {
  normalizeAssistantFocus,
  type AssistantFocus,
} from '../../services/auteurKnowledge.ts';
import {
  estimateTraceCost,
  type PricingModelId,
} from '../aiPricing.ts';
import {getGeminiModelOption} from '../aiSettings.ts';
import type {ReferenceAssetRecord, ScriptRecord} from '../library/dbTypes.ts';
import type {ScriptSnapshot} from '../scriptSnapshots.ts';
import {formatTopologyLabel} from './targeting.ts';
import type {AiSessionsStorageStats} from './sessionBackup.ts';
import type {ResolvedAiSessionSummary} from './sessionStore.ts';
import type {AiChatMessage} from './types.ts';

export type UsageTimeRange = '7d' | 'this_month' | '30d' | '90d' | 'all';
export type UsageScopeFilter = 'all' | 'current_script';

export interface UsageTimelineBucket {
  key: string;
  label: string;
  fullLabel: string;
  startMs: number;
  endMs: number;
  cachedTokens: number;
  nonCachedInputTokens: number;
  toolUseTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
  totalCostUsd: number;
  cacheSavingsUsd: number;
  turnCount: number;
  quickScanCount: number;
  cacheHitRate: number | null;
}

export interface UsageModelBreakdownItem {
  model: PricingModelId;
  label: string;
  shortLabel: string;
  eventCount: number;
  turnCount: number;
  quickScanCount: number;
  totalTokens: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalCostUsd: number;
  cacheSavingsUsd: number;
  cacheHitRate: number | null;
  tokenShare: number;
  costShare: number;
}

export interface UsageFocusBreakdownItem {
  focus: AssistantFocus;
  eventCount: number;
  turnCount: number;
  quickScanCount: number;
  totalTokens: number;
  totalCostUsd: number;
  tokenShare: number;
  costShare: number;
}

export interface UsageScriptBreakdownItem {
  scriptSessionKey: string;
  scriptTitle: string;
  scriptStatus: ResolvedAiSessionSummary['scriptStatus'];
  sessionCount: number;
  eventCount: number;
  totalTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalCostUsd: number;
  cacheHitRate: number | null;
  lastUsedAt: number;
}

export interface UsageToolCountItem {
  name: string;
  count: number;
  errorCount: number;
  share: number;
}

export interface UsageSkillCountItem {
  id: string;
  name: string;
  count: number;
  share: number;
}

export interface AiUsageReport {
  range: UsageTimeRange;
  scope: UsageScopeFilter;
  modelFilter: PricingModelId | null;
  totalSessionsInScope: number;
  activeSessionsInRange: number;
  turnCount: number;
  quickScanCount: number;
  totalEvents: number;
  totalTokens: number;
  inputTokens: number;
  cachedTokens: number;
  nonCachedInputTokens: number;
  toolUseTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalCostUsd: number;
  measuredCostUsd: number;
  legacyEstimatedCostUsd: number;
  strippedLegacySessionsCount: number;
  inputCostUsd: number;
  cachedCostUsd: number;
  outputCostUsd: number;
  thoughtCostUsd: number;
  avgCostPerEventUsd: number;
  avgTokensPerEvent: number;
  cacheEligibleInputTokens: number;
  cacheMissedTokens: number;
  cacheHitRate: number | null;
  cacheSavingsUsd: number;
  thoughtOfOutputShare: number | null;
  thoughtOfTotalShare: number | null;
  avgLatencyMs: number | null;
  p50LatencyMs: number | null;
  measuredLatencyCount: number;
  activeDaysCount: number;
  peakBucketLabel: string | null;
  peakBucketTokens: number;
  timeline: UsageTimelineBucket[];
  models: UsageModelBreakdownItem[];
  focuses: UsageFocusBreakdownItem[];
  topScripts: UsageScriptBreakdownItem[];
  topTools: UsageToolCountItem[];
  topSkills: UsageSkillCountItem[];
}

export interface StudioActivityBucket {
  key: string;
  label: string;
  fullLabel: string;
  startMs: number;
  endMs: number;
  scriptsUpdated: number;
  snapshotsSaved: number;
  manualSnapshots: number;
  autoSnapshots: number;
}

export interface StudioTopologyItem {
  topology: SceneTopology;
  label: string;
  count: number;
  share: number;
  macroStates: number;
}

export interface StudioStorageBreakdown {
  scriptsBytes: number;
  snapshotsBytes: number;
  aiChatsBytes: number;
  aiTracesBytes: number;
  assetsBytes: number;
  totalBytes: number;
}

export interface StudioScriptRow {
  id: string;
  title: string;
  folder: string | null;
  pinned: boolean;
  archived: boolean;
  isBranch: boolean;
  macroBlocks: number;
  macroStates: number;
  subStates: number;
  words: number;
  snapshotCount: number;
  topology: SceneTopology;
  topologyLabel: string;
  updatedAt: number;
  record: ScriptRecord;
}

export interface StudioUsageReport {
  range: UsageTimeRange;
  totalScripts: number;
  activeScripts: number;
  archivedScripts: number;
  pinnedScripts: number;
  branchedScripts: number;
  folderCount: number;
  uniqueTagCount: number;
  totalMacroBlocks: number;
  totalMacroStates: number;
  totalSubStates: number;
  totalWords: number;
  avgMacroStatesPerScript: number;
  totalSnapshots: number;
  manualSnapshots: number;
  autoSnapshots: number;
  pinnedSnapshots: number;
  aiSnapshots: number;
  assetCount: number;
  storage: StudioStorageBreakdown;
  activityTimeline: StudioActivityBucket[];
  topologyBreakdown: StudioTopologyItem[];
  scriptRows: StudioScriptRow[];
}

const DAY_MS = 86_400_000;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function measureUtf8Bytes(text: string): number {
  try {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text).length;
    }
  } catch {
    // Fallback to UTF-16 length when TextEncoder is unavailable
  }
  return text.length;
}

export function formatCompactTokens(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  if (tokens < 1_000) return `${Math.round(tokens)}`;
  if (tokens < 10_000) return `${(tokens / 1_000).toFixed(2).replace(/\.?0+$/, '')}K`;
  if (tokens < 1_000_000) return `${(tokens / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  if (tokens < 100_000_000) return `${(tokens / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (tokens < 1_000_000_000) return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  return `${(tokens / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')}B`;
}

export function formatExactTokens(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  return Math.round(tokens).toLocaleString();
}

export function formatCompactDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1_000) return `${Math.max(1, Math.round(ms))}ms`;
  const seconds = ms / 1_000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const remSec = Math.round(seconds % 60);
  return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
}

export function getPricingModelLabels(model: PricingModelId): {
  label: string;
  shortLabel: string;
} {
  if (model === 'gemini-decision-2') {
    return {label: 'Quick Scan (Decision 2)', shortLabel: 'Decision 2'};
  }
  if (model === 'gemini-decision-1') {
    return {label: 'Quick Scan (Decision 1)', shortLabel: 'Decision 1'};
  }
  const opt = getGeminiModelOption(model);
  return {label: opt.label, shortLabel: opt.shortLabel};
}

interface TimeBucketSpec {
  key: string;
  label: string;
  fullLabel: string;
  startMs: number;
  endMs: number;
}

function getLocalDayStartMs(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

function getLocalMonthStartMs(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
}

function formatMonthDay(ms: number): string {
  const d = new Date(ms);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function formatMonthDayYear(ms: number): string {
  const d = new Date(ms);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function getRangeCutoffMs(range: UsageTimeRange, nowMs: number): number | null {
  const todayStart = getLocalDayStartMs(nowMs);
  switch (range) {
    case '7d':
      return todayStart - 6 * DAY_MS;
    case 'this_month':
      return getLocalMonthStartMs(nowMs);
    case '30d':
      return todayStart - 29 * DAY_MS;
    case '90d':
      return todayStart - 89 * DAY_MS;
    case 'all':
      return null;
  }
}

function buildTimeBuckets(
  range: UsageTimeRange,
  nowMs: number,
  earliestTimestampMs: number | null
): TimeBucketSpec[] {
  const todayStart = getLocalDayStartMs(nowMs);
  const todayEnd = todayStart + DAY_MS - 1;

  if (range === '7d') {
    const buckets: TimeBucketSpec[] = [];
    for (let i = 6; i >= 0; i--) {
      const startMs = todayStart - i * DAY_MS;
      const endMs = startMs + DAY_MS - 1;
      const d = new Date(startMs);
      buckets.push({
        key: `day-${startMs}`,
        label: SHORT_WEEKDAYS[d.getDay()],
        fullLabel: formatMonthDayYear(startMs),
        startMs,
        endMs,
      });
    }
    return buckets;
  }

  if (range === 'this_month') {
    const nowDate = new Date(nowMs);
    const year = nowDate.getFullYear();
    const month = nowDate.getMonth();
    const dayOfMonth = nowDate.getDate();
    const buckets: TimeBucketSpec[] = [];
    for (let day = 1; day <= dayOfMonth; day++) {
      const startMs = new Date(year, month, day, 0, 0, 0, 0).getTime();
      const endMs = new Date(year, month, day + 1, 0, 0, 0, 0).getTime() - 1;
      buckets.push({
        key: `day-${startMs}`,
        label: formatMonthDay(startMs),
        fullLabel: formatMonthDayYear(startMs),
        startMs,
        endMs,
      });
    }
    return buckets;
  }

  if (range === '30d') {
    const buckets: TimeBucketSpec[] = [];
    for (let i = 29; i >= 0; i--) {
      const startMs = todayStart - i * DAY_MS;
      const endMs = startMs + DAY_MS - 1;
      buckets.push({
        key: `day-${startMs}`,
        label: formatMonthDay(startMs),
        fullLabel: formatMonthDayYear(startMs),
        startMs,
        endMs,
      });
    }
    return buckets;
  }

  if (range === '90d') {
    // 13 x 7-day buckets ending at todayEnd (covers 91 days including full 90-day cutoff)
    const buckets: TimeBucketSpec[] = [];
    for (let w = 12; w >= 0; w--) {
      const endMs = todayEnd - w * 7 * DAY_MS;
      const startMs = endMs - 7 * DAY_MS + 1;
      buckets.push({
        key: `wk-${startMs}`,
        label: formatMonthDay(startMs),
        fullLabel: `${formatMonthDay(startMs)} – ${formatMonthDayYear(endMs)}`,
        startMs,
        endMs,
      });
    }
    return buckets;
  }

  // 'all' mode: pick daily, weekly, or monthly resolution based on span
  const earliestDayStart =
    earliestTimestampMs !== null && Number.isFinite(earliestTimestampMs)
      ? Math.min(todayStart, getLocalDayStartMs(earliestTimestampMs))
      : todayStart - 6 * DAY_MS;
  const spanDays = Math.max(1, Math.round((todayStart - earliestDayStart) / DAY_MS) + 1);

  if (spanDays <= 31) {
    const count = Math.max(7, spanDays);
    const buckets: TimeBucketSpec[] = [];
    for (let i = count - 1; i >= 0; i--) {
      const startMs = todayStart - i * DAY_MS;
      const endMs = startMs + DAY_MS - 1;
      buckets.push({
        key: `day-${startMs}`,
        label: formatMonthDay(startMs),
        fullLabel: formatMonthDayYear(startMs),
        startMs,
        endMs,
      });
    }
    return buckets;
  }

  if (spanDays <= 180) {
    const weekCount = Math.max(5, Math.ceil(spanDays / 7));
    const buckets: TimeBucketSpec[] = [];
    for (let w = weekCount - 1; w >= 0; w--) {
      const endMs = todayEnd - w * 7 * DAY_MS;
      const startMs = endMs - 7 * DAY_MS + 1;
      buckets.push({
        key: `wk-${startMs}`,
        label: formatMonthDay(startMs),
        fullLabel: `${formatMonthDay(startMs)} – ${formatMonthDayYear(endMs)}`,
        startMs,
        endMs,
      });
    }
    return buckets;
  }

  const startDate = new Date(earliestDayStart);
  const endDate = new Date(todayStart);
  const buckets: TimeBucketSpec[] = [];
  let year = startDate.getFullYear();
  let month = startDate.getMonth();
  while (
    year < endDate.getFullYear() ||
    (year === endDate.getFullYear() && month <= endDate.getMonth())
  ) {
    const startMs = new Date(year, month, 1, 0, 0, 0, 0).getTime();
    const nextMonthStart = new Date(year, month + 1, 1, 0, 0, 0, 0).getTime();
    const endMs = nextMonthStart - 1;
    const shortYear = String(year).slice(-2);
    buckets.push({
      key: `mo-${year}-${month}`,
      label: `${SHORT_MONTHS[month]} '${shortYear}`,
      fullLabel: `${SHORT_MONTHS[month]} ${year}`,
      startMs,
      endMs,
    });
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  return buckets;
}

function findBucketIndex(buckets: readonly TimeBucketSpec[], timestampMs: number): number {
  for (let i = 0; i < buckets.length; i++) {
    if (timestampMs >= buckets[i].startMs && timestampMs <= buckets[i].endMs) {
      return i;
    }
  }
  return -1;
}

interface ExtractedAiEvent {
  sessionId: string;
  scriptSessionKey: string;
  scriptTitle: string;
  scriptStatus: ResolvedAiSessionSummary['scriptStatus'];
  timestampMs: number;
  model: PricingModelId;
  focus: AssistantFocus;
  kind: 'turn' | 'quick_scan';
  durationMs: number | null;
  estimate: NonNullable<ReturnType<typeof estimateTraceCost>>;
  toolCalls: NonNullable<AiChatMessage['toolCalls']>;
  loadedSkills: NonNullable<AiChatMessage['loadedSkills']>;
}

function extractAssistantEvent(
  msg: AiChatMessage,
  summary: ResolvedAiSessionSummary,
  nowMs: number
): ExtractedAiEvent | null {
  if (msg.role !== 'assistant') return null;

  const source = msg.trace ?? msg.quickScanTrace ?? msg.usageSnapshot;
  if (!source) return null;

  const estimate = estimateTraceCost(source, nowMs);
  if (!estimate) return null;

  const parsedStartedAt = source.startedAt ? Date.parse(source.startedAt) : Number.NaN;
  const timestampMs = Number.isFinite(parsedStartedAt)
    ? parsedStartedAt
    : summary.session.updatedAt;

  const kind: 'turn' | 'quick_scan' =
    msg.quickScanTrace && !msg.trace
      ? 'quick_scan'
      : msg.usageSnapshot && !msg.trace && msg.usageSnapshot.kind === 'quick_scan'
        ? 'quick_scan'
        : 'turn';

  const rawFocus =
    msg.trace?.focus ?? msg.usageSnapshot?.focus ?? msg.focus ?? summary.session.focus;
  const focus = normalizeAssistantFocus(rawFocus);

  const rawDuration = msg.trace?.durationMs ?? msg.quickScanTrace?.durationMs ?? msg.usageSnapshot?.durationMs;
  const durationMs =
    typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0
      ? rawDuration
      : null;

  return {
    sessionId: summary.session.id,
    scriptSessionKey: summary.session.scriptSessionKey,
    scriptTitle: summary.resolvedScriptTitle,
    scriptStatus: summary.scriptStatus,
    timestampMs,
    model: estimate.model,
    focus,
    kind,
    durationMs,
    estimate,
    toolCalls: Array.isArray(msg.toolCalls) ? msg.toolCalls : [],
    loadedSkills: Array.isArray(msg.loadedSkills) ? msg.loadedSkills : [],
  };
}

export function computeAiUsageReport(options: {
  resolvedSessions: readonly ResolvedAiSessionSummary[];
  range: UsageTimeRange;
  scope: UsageScopeFilter;
  modelFilter?: PricingModelId | null;
  nowMs?: number;
}): AiUsageReport {
  const nowMs = options.nowMs ?? Date.now();
  const cutoffMs = getRangeCutoffMs(options.range, nowMs);
  const modelFilter = options.modelFilter ?? null;

  const scopedSessions =
    options.scope === 'current_script'
      ? options.resolvedSessions.filter((item) => item.scriptStatus === 'current')
      : options.resolvedSessions;

  const eventsInRange: ExtractedAiEvent[] = [];
  let strippedLegacySessionsCount = 0;
  let legacyEstimatedCostUsd = 0;

  for (const summary of scopedSessions) {
    let sessionHadTokenEvent = false;
    for (const msg of summary.session.messages) {
      const event = extractAssistantEvent(msg, summary, nowMs);
      if (!event) continue;
      sessionHadTokenEvent = true;
      if (cutoffMs !== null && event.timestampMs < cutoffMs) {
        continue;
      }
      eventsInRange.push(event);
    }

    if (!sessionHadTokenEvent && summary.session.estimatedCostUsd > 0) {
      if (cutoffMs === null || summary.session.updatedAt >= cutoffMs) {
        strippedLegacySessionsCount += 1;
        legacyEstimatedCostUsd += summary.session.estimatedCostUsd;
      }
    }
  }

  // Model breakdown across all events in range + scope (so users can toggle models freely)
  const modelMap = new Map<
    PricingModelId,
    {
      eventCount: number;
      turnCount: number;
      quickScanCount: number;
      totalTokens: number;
      inputTokens: number;
      cachedTokens: number;
      cacheEligibleInputTokens: number;
      outputTokens: number;
      thoughtTokens: number;
      totalCostUsd: number;
      cacheSavingsUsd: number;
    }
  >();

  let allRangeTokens = 0;
  let allRangeCost = 0;

  for (const ev of eventsInRange) {
    allRangeTokens += ev.estimate.usage.totalTokens;
    allRangeCost += ev.estimate.totalCostUsd;
    const entry = modelMap.get(ev.model) ?? {
      eventCount: 0,
      turnCount: 0,
      quickScanCount: 0,
      totalTokens: 0,
      inputTokens: 0,
      cachedTokens: 0,
      cacheEligibleInputTokens: 0,
      outputTokens: 0,
      thoughtTokens: 0,
      totalCostUsd: 0,
      cacheSavingsUsd: 0,
    };
    entry.eventCount += 1;
    if (ev.kind === 'quick_scan') entry.quickScanCount += 1;
    else entry.turnCount += 1;
    entry.totalTokens += ev.estimate.usage.totalTokens;
    entry.inputTokens += ev.estimate.usage.inputTokens;
    entry.cachedTokens += ev.estimate.usage.cachedTokens;
    if (ev.estimate.cacheHitRate !== null) {
      entry.cacheEligibleInputTokens += ev.estimate.usage.inputTokens;
    }
    entry.outputTokens += ev.estimate.usage.outputTokens;
    entry.thoughtTokens += ev.estimate.usage.thoughtTokens;
    entry.totalCostUsd += ev.estimate.totalCostUsd;
    entry.cacheSavingsUsd += ev.estimate.cacheSavingsUsd;
    modelMap.set(ev.model, entry);
  }

  const models: UsageModelBreakdownItem[] = Array.from(modelMap.entries())
    .map(([model, stats]) => {
      const labels = getPricingModelLabels(model);
      return {
        model,
        label: labels.label,
        shortLabel: labels.shortLabel,
        eventCount: stats.eventCount,
        turnCount: stats.turnCount,
        quickScanCount: stats.quickScanCount,
        totalTokens: stats.totalTokens,
        inputTokens: stats.inputTokens,
        cachedTokens: stats.cachedTokens,
        outputTokens: stats.outputTokens,
        thoughtTokens: stats.thoughtTokens,
        totalCostUsd: stats.totalCostUsd,
        cacheSavingsUsd: stats.cacheSavingsUsd,
        cacheHitRate:
          stats.cacheEligibleInputTokens > 0
            ? Math.min(1, stats.cachedTokens / stats.cacheEligibleInputTokens)
            : null,
        tokenShare: allRangeTokens > 0 ? stats.totalTokens / allRangeTokens : 0,
        costShare: allRangeCost > 0 ? stats.totalCostUsd / allRangeCost : 0,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens || b.totalCostUsd - a.totalCostUsd);

  const filteredEvents = modelFilter
    ? eventsInRange.filter((ev) => ev.model === modelFilter)
    : eventsInRange;

  const earliestFilteredMs =
    filteredEvents.length > 0
      ? filteredEvents.reduce((min, ev) => Math.min(min, ev.timestampMs), filteredEvents[0].timestampMs)
      : null;

  const bucketSpecs = buildTimeBuckets(options.range, nowMs, earliestFilteredMs);
  const timelineAccum = bucketSpecs.map((spec) => ({
    ...spec,
    cachedTokens: 0,
    nonCachedInputTokens: 0,
    toolUseTokens: 0,
    outputTokens: 0,
    thoughtTokens: 0,
    totalTokens: 0,
    cacheEligibleInputTokens: 0,
    totalCostUsd: 0,
    cacheSavingsUsd: 0,
    turnCount: 0,
    quickScanCount: 0,
  }));

  let turnCount = 0;
  let quickScanCount = 0;
  let totalTokens = 0;
  let inputTokens = 0;
  let cachedTokens = 0;
  let nonCachedInputTokens = 0;
  let toolUseTokens = 0;
  let outputTokens = 0;
  let thoughtTokens = 0;
  let measuredCostUsd = 0;
  let inputCostUsd = 0;
  let cachedCostUsd = 0;
  let outputCostUsd = 0;
  let thoughtCostUsd = 0;
  let cacheEligibleInputTokens = 0;
  let cacheSavingsUsd = 0;

  const activeSessionIds = new Set<string>();
  const latencies: number[] = [];

  const focusMap = new Map<
    AssistantFocus,
    {eventCount: number; turnCount: number; quickScanCount: number; totalTokens: number; totalCostUsd: number}
  >([
    ['plan', {eventCount: 0, turnCount: 0, quickScanCount: 0, totalTokens: 0, totalCostUsd: 0}],
    ['write', {eventCount: 0, turnCount: 0, quickScanCount: 0, totalTokens: 0, totalCostUsd: 0}],
    ['audit', {eventCount: 0, turnCount: 0, quickScanCount: 0, totalTokens: 0, totalCostUsd: 0}],
  ]);

  const scriptMap = new Map<
    string,
    {
      scriptSessionKey: string;
      scriptTitle: string;
      scriptStatus: ResolvedAiSessionSummary['scriptStatus'];
      sessionIds: Set<string>;
      eventCount: number;
      totalTokens: number;
      cachedTokens: number;
      cacheEligibleInputTokens: number;
      outputTokens: number;
      thoughtTokens: number;
      totalCostUsd: number;
      lastUsedAt: number;
    }
  >();

  const toolMap = new Map<string, {count: number; errorCount: number}>();
  const skillMap = new Map<string, {name: string; count: number}>();

  for (const ev of filteredEvents) {
    activeSessionIds.add(ev.sessionId);
    if (ev.kind === 'quick_scan') quickScanCount += 1;
    else turnCount += 1;

    const u = ev.estimate.usage;
    totalTokens += u.totalTokens;
    inputTokens += u.inputTokens;
    cachedTokens += u.cachedTokens;
    nonCachedInputTokens += u.nonCachedInputTokens;
    toolUseTokens += u.toolUseTokens;
    outputTokens += u.outputTokens;
    thoughtTokens += u.thoughtTokens;

    measuredCostUsd += ev.estimate.totalCostUsd;
    inputCostUsd += ev.estimate.inputCostUsd;
    cachedCostUsd += ev.estimate.cachedCostUsd;
    outputCostUsd += ev.estimate.outputCostUsd;
    thoughtCostUsd += ev.estimate.thoughtCostUsd;
    cacheSavingsUsd += ev.estimate.cacheSavingsUsd;
    if (ev.estimate.cacheHitRate !== null) {
      cacheEligibleInputTokens += u.inputTokens;
    }

    if (ev.durationMs !== null) {
      latencies.push(ev.durationMs);
    }

    const bucketIdx = findBucketIndex(bucketSpecs, ev.timestampMs);
    if (bucketIdx >= 0) {
      const b = timelineAccum[bucketIdx];
      b.cachedTokens += u.cachedTokens;
      b.nonCachedInputTokens += u.nonCachedInputTokens;
      b.toolUseTokens += u.toolUseTokens;
      b.outputTokens += u.outputTokens;
      b.thoughtTokens += u.thoughtTokens;
      b.totalTokens += u.totalTokens;
      if (ev.estimate.cacheHitRate !== null) {
        b.cacheEligibleInputTokens += u.inputTokens;
      }
      b.totalCostUsd += ev.estimate.totalCostUsd;
      b.cacheSavingsUsd += ev.estimate.cacheSavingsUsd;
      if (ev.kind === 'quick_scan') b.quickScanCount += 1;
      else b.turnCount += 1;
    }

    const fEntry = focusMap.get(ev.focus);
    if (fEntry) {
      fEntry.eventCount += 1;
      if (ev.kind === 'quick_scan') fEntry.quickScanCount += 1;
      else fEntry.turnCount += 1;
      fEntry.totalTokens += u.totalTokens;
      fEntry.totalCostUsd += ev.estimate.totalCostUsd;
    }

    const sEntry = scriptMap.get(ev.scriptSessionKey) ?? {
      scriptSessionKey: ev.scriptSessionKey,
      scriptTitle: ev.scriptTitle,
      scriptStatus: ev.scriptStatus,
      sessionIds: new Set<string>(),
      eventCount: 0,
      totalTokens: 0,
      cachedTokens: 0,
      cacheEligibleInputTokens: 0,
      outputTokens: 0,
      thoughtTokens: 0,
      totalCostUsd: 0,
      lastUsedAt: ev.timestampMs,
    };
    sEntry.sessionIds.add(ev.sessionId);
    sEntry.eventCount += 1;
    sEntry.totalTokens += u.totalTokens;
    sEntry.cachedTokens += u.cachedTokens;
    if (ev.estimate.cacheHitRate !== null) {
      sEntry.cacheEligibleInputTokens += u.inputTokens;
    }
    sEntry.outputTokens += u.outputTokens;
    sEntry.thoughtTokens += u.thoughtTokens;
    sEntry.totalCostUsd += ev.estimate.totalCostUsd;
    if (ev.timestampMs > sEntry.lastUsedAt) {
      sEntry.lastUsedAt = ev.timestampMs;
    }
    scriptMap.set(ev.scriptSessionKey, sEntry);

    for (const call of ev.toolCalls) {
      const name = call.name.trim();
      if (!name) continue;
      const prev = toolMap.get(name) ?? {count: 0, errorCount: 0};
      prev.count += 1;
      if (call.status === 'error') prev.errorCount += 1;
      toolMap.set(name, prev);
    }

    for (const skill of ev.loadedSkills) {
      const id = skill.id.trim();
      if (!id) continue;
      const prev = skillMap.get(id) ?? {name: skill.name.trim() || id, count: 0};
      prev.count += 1;
      skillMap.set(id, prev);
    }
  }

  const timeline: UsageTimelineBucket[] = timelineAccum.map((b) => ({
    key: b.key,
    label: b.label,
    fullLabel: b.fullLabel,
    startMs: b.startMs,
    endMs: b.endMs,
    cachedTokens: b.cachedTokens,
    nonCachedInputTokens: b.nonCachedInputTokens,
    toolUseTokens: b.toolUseTokens,
    outputTokens: b.outputTokens,
    thoughtTokens: b.thoughtTokens,
    totalTokens: b.totalTokens,
    totalCostUsd: b.totalCostUsd,
    cacheSavingsUsd: b.cacheSavingsUsd,
    turnCount: b.turnCount,
    quickScanCount: b.quickScanCount,
    cacheHitRate:
      b.cacheEligibleInputTokens > 0
        ? Math.min(1, b.cachedTokens / b.cacheEligibleInputTokens)
        : null,
  }));

  let activeDaysCount = 0;
  let peakBucketLabel: string | null = null;
  let peakBucketTokens = 0;
  for (const b of timeline) {
    if (b.totalTokens > 0) {
      activeDaysCount += 1;
    }
    if (b.totalTokens > peakBucketTokens) {
      peakBucketTokens = b.totalTokens;
      peakBucketLabel = b.fullLabel;
    }
  }

  const totalEvents = turnCount + quickScanCount;
  const cacheMissedTokens = Math.max(0, cacheEligibleInputTokens - cachedTokens);
  const cacheHitRate =
    cacheEligibleInputTokens > 0
      ? Math.min(1, cachedTokens / cacheEligibleInputTokens)
      : null;

  const billableOutputTokens = outputTokens + thoughtTokens;
  const thoughtOfOutputShare =
    billableOutputTokens > 0 ? thoughtTokens / billableOutputTokens : null;
  const thoughtOfTotalShare = totalTokens > 0 ? thoughtTokens / totalTokens : null;

  let avgLatencyMs: number | null = null;
  let p50LatencyMs: number | null = null;
  if (latencies.length > 0) {
    const sum = latencies.reduce((acc, v) => acc + v, 0);
    avgLatencyMs = sum / latencies.length;
    const sortedLat = [...latencies].sort((a, b) => a - b);
    const mid = Math.floor(sortedLat.length / 2);
    p50LatencyMs =
      sortedLat.length % 2 === 0
        ? (sortedLat[mid - 1] + sortedLat[mid]) / 2
        : sortedLat[mid];
  }

  const effectiveLegacyCost = modelFilter ? 0 : legacyEstimatedCostUsd;
  const totalCostUsd = measuredCostUsd + effectiveLegacyCost;

  const focuses: UsageFocusBreakdownItem[] = (['plan', 'write', 'audit'] as const).map((focus) => {
    const stats = focusMap.get(focus)!;
    return {
      focus,
      eventCount: stats.eventCount,
      turnCount: stats.turnCount,
      quickScanCount: stats.quickScanCount,
      totalTokens: stats.totalTokens,
      totalCostUsd: stats.totalCostUsd,
      tokenShare: totalTokens > 0 ? stats.totalTokens / totalTokens : 0,
      costShare: measuredCostUsd > 0 ? stats.totalCostUsd / measuredCostUsd : 0,
    };
  });

  const topScripts: UsageScriptBreakdownItem[] = Array.from(scriptMap.values())
    .map((s) => ({
      scriptSessionKey: s.scriptSessionKey,
      scriptTitle: s.scriptTitle,
      scriptStatus: s.scriptStatus,
      sessionCount: s.sessionIds.size,
      eventCount: s.eventCount,
      totalTokens: s.totalTokens,
      cachedTokens: s.cachedTokens,
      outputTokens: s.outputTokens,
      thoughtTokens: s.thoughtTokens,
      totalCostUsd: s.totalCostUsd,
      cacheHitRate:
        s.cacheEligibleInputTokens > 0
          ? Math.min(1, s.cachedTokens / s.cacheEligibleInputTokens)
          : null,
      lastUsedAt: s.lastUsedAt,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens || b.totalCostUsd - a.totalCostUsd);

  const totalToolCalls = Array.from(toolMap.values()).reduce((sum, item) => sum + item.count, 0);
  const topTools: UsageToolCountItem[] = Array.from(toolMap.entries())
    .map(([name, item]) => ({
      name,
      count: item.count,
      errorCount: item.errorCount,
      share: totalToolCalls > 0 ? item.count / totalToolCalls : 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const totalSkillLoads = Array.from(skillMap.values()).reduce((sum, item) => sum + item.count, 0);
  const topSkills: UsageSkillCountItem[] = Array.from(skillMap.entries())
    .map(([id, item]) => ({
      id,
      name: item.name,
      count: item.count,
      share: totalSkillLoads > 0 ? item.count / totalSkillLoads : 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    range: options.range,
    scope: options.scope,
    modelFilter,
    totalSessionsInScope: scopedSessions.length,
    activeSessionsInRange: activeSessionIds.size,
    turnCount,
    quickScanCount,
    totalEvents,
    totalTokens,
    inputTokens,
    cachedTokens,
    nonCachedInputTokens,
    toolUseTokens,
    outputTokens,
    thoughtTokens,
    totalCostUsd,
    measuredCostUsd,
    legacyEstimatedCostUsd: effectiveLegacyCost,
    strippedLegacySessionsCount: modelFilter ? 0 : strippedLegacySessionsCount,
    inputCostUsd,
    cachedCostUsd,
    outputCostUsd,
    thoughtCostUsd,
    avgCostPerEventUsd: totalEvents > 0 ? measuredCostUsd / totalEvents : 0,
    avgTokensPerEvent: totalEvents > 0 ? totalTokens / totalEvents : 0,
    cacheEligibleInputTokens,
    cacheMissedTokens,
    cacheHitRate,
    cacheSavingsUsd,
    thoughtOfOutputShare,
    thoughtOfTotalShare,
    avgLatencyMs,
    p50LatencyMs,
    measuredLatencyCount: latencies.length,
    activeDaysCount,
    peakBucketLabel,
    peakBucketTokens,
    timeline,
    models,
    focuses,
    topScripts,
    topTools,
    topSkills,
  };
}

export function computeStudioUsageReport(options: {
  customScripts: readonly ScriptRecord[];
  snapshots: readonly ScriptSnapshot[];
  assets: readonly ReferenceAssetRecord[];
  aiStorageStats: AiSessionsStorageStats;
  range: UsageTimeRange;
  nowMs?: number;
}): StudioUsageReport {
  const nowMs = options.nowMs ?? Date.now();
  const cutoffMs = getRangeCutoffMs(options.range, nowMs);

  const snapshotCountByScript = new Map<string, number>();
  let manualSnapshots = 0;
  let autoSnapshots = 0;
  let pinnedSnapshots = 0;
  let aiSnapshots = 0;
  let snapshotsBytes = 0;

  for (const snap of options.snapshots) {
    snapshotCountByScript.set(snap.scriptId, (snapshotCountByScript.get(snap.scriptId) ?? 0) + 1);
    if (snap.trigger === 'manual') manualSnapshots += 1;
    else autoSnapshots += 1;
    if (snap.pinned) pinnedSnapshots += 1;
    if (snap.trigger === 'ai_draft' || snap.trigger === 'ai_patch' || snap.trigger === 'ai_fix') {
      aiSnapshots += 1;
    }
    snapshotsBytes += measureUtf8Bytes(snap.rawText) + 160;
  }

  let activeScripts = 0;
  let archivedScripts = 0;
  let pinnedScripts = 0;
  let branchedScripts = 0;
  const folders = new Set<string>();
  const tags = new Set<string>();

  let totalMacroBlocks = 0;
  let totalMacroStates = 0;
  let totalSubStates = 0;
  let totalWords = 0;
  let scriptsBytes = 0;

  const topologyMap = new Map<SceneTopology, {count: number; macroStates: number}>();
  const scriptRows: StudioScriptRow[] = [];

  for (const record of options.customScripts) {
    if (record.archived) archivedScripts += 1;
    else activeScripts += 1;
    if (record.pinned) pinnedScripts += 1;
    if (record.forkedFromId) branchedScripts += 1;
    const cleanFolder = record.folder?.trim() || null;
    if (cleanFolder) folders.add(cleanFolder);
    for (const tag of record.tags ?? []) {
      const cleanTag = tag.trim();
      if (cleanTag) tags.add(cleanTag);
    }

    const doc = parseAuteurScript(record.rawText);
    const meta = extractMetadata(doc);
    const topology = inferSceneTopologyFromDocument(doc, meta);
    const executionBeats = doc.execution?.beats ?? [];
    const macroBlocks = doc.stagingBlocks.length + (doc.execution !== null ? 1 : 0);
    const macroStates = executionBeats.length;
    let subStates = 0;
    for (const beat of executionBeats) {
      subStates += beat.subStates.length;
    }
    const trimmedText = record.rawText.trim();
    const words = trimmedText.length > 0 ? trimmedText.split(/\s+/).length : 0;

    totalMacroBlocks += macroBlocks;
    totalMacroStates += macroStates;
    totalSubStates += subStates;
    totalWords += words;
    scriptsBytes += measureUtf8Bytes(record.rawText) + 240;

    const topoEntry = topologyMap.get(topology) ?? {count: 0, macroStates: 0};
    topoEntry.count += 1;
    topoEntry.macroStates += macroStates;
    topologyMap.set(topology, topoEntry);

    scriptRows.push({
      id: record.id,
      title: record.title,
      folder: cleanFolder,
      pinned: Boolean(record.pinned),
      archived: Boolean(record.archived),
      isBranch: Boolean(record.forkedFromId),
      macroBlocks,
      macroStates,
      subStates,
      words,
      snapshotCount: snapshotCountByScript.get(record.id) ?? 0,
      topology,
      topologyLabel: formatTopologyLabel(topology),
      updatedAt: record.updatedAt,
      record,
    });
  }

  let assetsBytes = 0;
  for (const asset of options.assets) {
    const size =
      typeof asset.sizeBytes === 'number' && Number.isFinite(asset.sizeBytes) && asset.sizeBytes > 0
        ? asset.sizeBytes
        : asset.blob?.size ?? 0;
    assetsBytes += size;
  }

  const aiChatsBytes = options.aiStorageStats.conversationBytes;
  const aiTracesBytes = options.aiStorageStats.traceBytes;
  const totalBytes = scriptsBytes + snapshotsBytes + aiChatsBytes + aiTracesBytes + assetsBytes;

  // Find earliest timestamp for 'all' timeline resolution
  let earliestActivityMs: number | null = null;
  for (const record of options.customScripts) {
    if (cutoffMs !== null && record.updatedAt < cutoffMs) continue;
    if (earliestActivityMs === null || record.updatedAt < earliestActivityMs) {
      earliestActivityMs = record.updatedAt;
    }
  }
  for (const snap of options.snapshots) {
    if (cutoffMs !== null && snap.createdAt < cutoffMs) continue;
    if (earliestActivityMs === null || snap.createdAt < earliestActivityMs) {
      earliestActivityMs = snap.createdAt;
    }
  }

  const bucketSpecs = buildTimeBuckets(options.range, nowMs, earliestActivityMs);
  const activityTimeline: StudioActivityBucket[] = bucketSpecs.map((spec) => ({
    ...spec,
    scriptsUpdated: 0,
    snapshotsSaved: 0,
    manualSnapshots: 0,
    autoSnapshots: 0,
  }));

  for (const record of options.customScripts) {
    if (cutoffMs !== null && record.updatedAt < cutoffMs) continue;
    const idx = findBucketIndex(bucketSpecs, record.updatedAt);
    if (idx >= 0) {
      activityTimeline[idx].scriptsUpdated += 1;
    }
  }

  for (const snap of options.snapshots) {
    if (cutoffMs !== null && snap.createdAt < cutoffMs) continue;
    const idx = findBucketIndex(bucketSpecs, snap.createdAt);
    if (idx >= 0) {
      activityTimeline[idx].snapshotsSaved += 1;
      if (snap.trigger === 'manual') activityTimeline[idx].manualSnapshots += 1;
      else activityTimeline[idx].autoSnapshots += 1;
    }
  }

  const totalScripts = options.customScripts.length;
  const topologyBreakdown: StudioTopologyItem[] = Array.from(topologyMap.entries())
    .map(([topology, stats]) => ({
      topology,
      label: formatTopologyLabel(topology),
      count: stats.count,
      share: totalScripts > 0 ? stats.count / totalScripts : 0,
      macroStates: stats.macroStates,
    }))
    .sort((a, b) => b.count - a.count || b.macroStates - a.macroStates);

  return {
    range: options.range,
    totalScripts,
    activeScripts,
    archivedScripts,
    pinnedScripts,
    branchedScripts,
    folderCount: folders.size,
    uniqueTagCount: tags.size,
    totalMacroBlocks,
    totalMacroStates,
    totalSubStates,
    totalWords,
    avgMacroStatesPerScript: totalScripts > 0 ? totalMacroStates / totalScripts : 0,
    totalSnapshots: options.snapshots.length,
    manualSnapshots,
    autoSnapshots,
    pinnedSnapshots,
    aiSnapshots,
    assetCount: options.assets.length,
    storage: {
      scriptsBytes,
      snapshotsBytes,
      aiChatsBytes,
      aiTracesBytes,
      assetsBytes,
      totalBytes,
    },
    activityTimeline,
    topologyBreakdown,
    scriptRows,
  };
}
