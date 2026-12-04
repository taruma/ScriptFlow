import {useEffect, useMemo, useState} from 'react';
import {BarChart3, BookOpen} from 'lucide-react';
import type {PricingModelId} from '../../../ui/aiPricing.ts';
import {
  computeAiSessionsStorageStats,
  computeAiUsageReport,
  computeStudioUsageReport,
  type AiSessionRecord,
  type ResolvedAiSessionSummary,
  type UsageScopeFilter,
  type UsageTimeRange,
} from '../../../ui/aiSessions.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import {
  scriptLibraryDb,
  type ReferenceAssetRecord,
  type ScriptRecord,
} from '../../../ui/scriptLibraryDb.ts';
import type {ScriptSnapshot} from '../../../ui/scriptSnapshots.ts';
import {UI_TOKENS} from '../../../ui/tokens/ui.ts';
import {AiUsagePanel} from './AiUsagePanel.tsx';
import {StudioUsagePanel} from './StudioUsagePanel.tsx';

export type UsageSubTab = 'ai' | 'studio';

export interface UsageDashboardViewProps {
  sessions: readonly AiSessionRecord[];
  resolvedSessions: readonly ResolvedAiSessionSummary[];
  customScripts: readonly ScriptRecord[];
  refreshNonce?: number;
  onJumpToScriptSessions: (scriptSessionKey: string, scriptTitle: string) => void;
  onSwitchToSessions: () => void;
  onOpenCustomScript?: (record: ScriptRecord) => void;
  onOpenCleanup: () => void;
}

export function UsageDashboardView({
  sessions,
  resolvedSessions,
  customScripts,
  refreshNonce = 0,
  onJumpToScriptSessions,
  onSwitchToSessions,
  onOpenCustomScript,
  onOpenCleanup,
}: UsageDashboardViewProps) {
  const labels = UI_LABELS.ai.usage;

  const [subTab, setSubTab] = useState<UsageSubTab>('ai');
  const [range, setRange] = useState<UsageTimeRange>('30d');
  const [scope, setScope] = useState<UsageScopeFilter>('all');
  const [modelFilter, setModelFilter] = useState<PricingModelId | null>(null);

  const [snapshots, setSnapshots] = useState<ScriptSnapshot[]>([]);
  const [assets, setAssets] = useState<ReferenceAssetRecord[]>([]);
  const [isLoadingStudio, setIsLoadingStudio] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingStudio(true);
    void Promise.all([
      scriptLibraryDb.listAllSnapshots(),
      scriptLibraryDb.listReferenceAssets(),
    ])
      .then(([loadedSnapshots, loadedAssets]) => {
        if (!cancelled) {
          setSnapshots(loadedSnapshots);
          setAssets(loadedAssets);
        }
      })
      .catch((error) => {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[UsageDashboardView] Failed to load studio telemetry:', error);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingStudio(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshNonce, customScripts]);

  const aiStorageStats = useMemo(() => computeAiSessionsStorageStats(sessions), [sessions]);

  const aiReport = useMemo(
    () =>
      computeAiUsageReport({
        resolvedSessions,
        range,
        scope,
        modelFilter,
      }),
    [resolvedSessions, range, scope, modelFilter]
  );

  const studioReport = useMemo(
    () =>
      computeStudioUsageReport({
        customScripts,
        snapshots,
        assets,
        aiStorageStats,
        range,
      }),
    [customScripts, snapshots, assets, aiStorageStats, range]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-app/50">
      {/* Control Strip */}
      <div className="px-4 py-2.5 border-b border-border-subtle bg-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label={labels.subTabGroupAria}
          className={UI_TOKENS.button.segmentedGroup}
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'ai'}
            onClick={() => setSubTab('ai')}
            className={
              subTab === 'ai'
                ? UI_TOKENS.button.segmentedItemActive
                : UI_TOKENS.button.segmentedItem
            }
          >
            <BarChart3 className="h-3.5 w-3.5 text-[var(--phase-logic-text)]" />
            <span>{labels.subTabAi}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'studio'}
            onClick={() => setSubTab('studio')}
            className={
              subTab === 'studio'
                ? UI_TOKENS.button.segmentedItemActive
                : UI_TOKENS.button.segmentedItem
            }
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--phase-intent-text)]" />
            <span>{labels.subTabStudio}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'ai' && (
            <div
              role="tablist"
              aria-label={labels.scopeGroupAria}
              className={UI_TOKENS.button.segmentedGroup}
            >
              {(
                [
                  {id: 'all', label: labels.scopeAll},
                  {id: 'current_script', label: labels.scopeCurrent},
                ] as const
              ).map((opt) => {
                const active = scope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setScope(opt.id)}
                    className={
                      active
                        ? `${UI_TOKENS.button.segmentedItemActive} !text-[11px]`
                        : `${UI_TOKENS.button.segmentedItem} !text-[11px]`
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <div
            role="tablist"
            aria-label={labels.rangeGroupAria}
            className={UI_TOKENS.button.segmentedGroup}
          >
            {(['7d', '30d', '90d', 'all'] as const).map((r) => {
              const active = range === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(r)}
                  className={
                    active
                      ? `${UI_TOKENS.button.segmentedItemActive} !text-[11px] font-mono`
                      : `${UI_TOKENS.button.segmentedItem} !text-[11px] font-mono`
                  }
                >
                  {labels.ranges[r]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable Dashboard Content */}
      <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll p-4 md:p-5">
        {subTab === 'ai' ? (
          <AiUsagePanel
            report={aiReport}
            modelFilter={modelFilter}
            onToggleModelFilter={setModelFilter}
            onJumpToScriptSessions={onJumpToScriptSessions}
            onSwitchToSessions={onSwitchToSessions}
          />
        ) : isLoadingStudio ? (
          <div className="rounded-2xl border border-border-main bg-surface p-8 text-center text-xs text-text-muted">
            {labels.loadingStudio}
          </div>
        ) : (
          <StudioUsagePanel
            report={studioReport}
            onOpenCustomScript={onOpenCustomScript}
            onOpenCleanup={onOpenCleanup}
          />
        )}
      </div>
    </div>
  );
}
