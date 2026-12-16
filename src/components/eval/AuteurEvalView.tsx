import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type {EvalCustomQuestion} from '../../core/index.ts';
import {
  computeApiKeyFingerprint,
  DEFAULT_SAVED_KEY_LABEL,
  getActiveQuickScanApiKey,
  hasConfiguredQuickScanApiKey,
  resolveSavedKeyLabelForRole,
  useAiSettings,
} from '../../ui/aiSettings.ts';
import {
  clampEvalSidebarWidth,
  DEFAULT_EVAL_SIDEBAR_WIDTH,
  DEFAULT_EVAL_VIDEO_HEIGHT,
  EVAL_LAYOUT_KEYBOARD_LARGE_STEP,
  EVAL_LAYOUT_KEYBOARD_STEP,
  loadStoredEvalLayout,
  MAX_EVAL_SIDEBAR_WIDTH,
  MIN_EVAL_SIDEBAR_WIDTH,
  saveStoredEvalLayout,
  type EvalLayoutState,
} from '../../ui/evalLayout.ts';
import {loadLatestAiBriefForScript} from '../../ui/evalBriefBridge.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import type {UseEvalSessionResult} from '../../ui/useEvalSession.ts';
import {ConfirmDialog, type ConfirmDialogRequest} from '../ConfirmDialog.tsx';
import {EvalCustomQuestionModal} from './EvalCustomQuestionModal.tsx';
import {EvalHistoryModal} from './EvalHistoryModal.tsx';
import {EvalLeftPane} from './EvalLeftPane.tsx';
import {EvalResultsGuideModal} from './EvalResultsGuideModal.tsx';
import {EvalRightPane} from './EvalRightPane.tsx';
import {EvalTraceModal} from './EvalTraceModal.tsx';

const AiSettingsModal = lazy(() =>
  import('../AiSettingsModal.tsx').then((mod) => ({default: mod.AiSettingsModal}))
);

const AiBriefModal = lazy(() =>
  import('../AiBriefModal.tsx').then((mod) => ({default: mod.AiBriefModal}))
);

export interface AuteurEvalViewProps {
  scriptSessionKey: string;
  evalSession: UseEvalSessionResult;
  onSwitchToLive: () => void;
  onJumpToTarget: (targetId: string) => void;
  onOpenAssetLibrary?: () => void;
  onToast: (message: string) => void;
}

export function AuteurEvalView({
  scriptSessionKey,
  evalSession,
  onSwitchToLive,
  onJumpToTarget,
  onOpenAssetLibrary,
  onToast,
}: AuteurEvalViewProps) {
  const aiSettings = useAiSettings();
  const activeApiKey = getActiveQuickScanApiKey(aiSettings.settings);
  const hasQuickScanKey = hasConfiguredQuickScanApiKey(aiSettings.settings);
  const activeKeyLabel =
    resolveSavedKeyLabelForRole(aiSettings.settings, 'quickScan') ??
    (hasQuickScanKey ? DEFAULT_SAVED_KEY_LABEL : null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeResizeCleanupRef = useRef<(() => void) | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [layout, setLayout] = useState<EvalLayoutState>(() => loadStoredEvalLayout());
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const [takeLabel, setTakeLabel] = useState('');
  const [isBriefOpen, setIsBriefOpen] = useState(false);
  const [isImportingBrief, setIsImportingBrief] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isTraceOpen, setIsTraceOpen] = useState(false);
  const [isResultsGuideOpen, setIsResultsGuideOpen] = useState(false);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [editingCustomQuestion, setEditingCustomQuestion] =
    useState<EvalCustomQuestion | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmDialogRequest | null>(null);

  useEffect(() => {
    return () => {
      activeResizeCleanupRef.current?.();
      activeResizeCleanupRef.current = null;
    };
  }, []);

  const commitLayout = useCallback((updater: (prev: EvalLayoutState) => EvalLayoutState, persist = true) => {
    setLayout((prev) => {
      const next = updater(prev);
      if (persist) {
        saveStoredEvalLayout(next);
      }
      return next;
    });
  }, []);

  const handleSidebarResizePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!event.isPrimary) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const container = containerRef.current;
      if (!container) return;

      event.preventDefault();
      activeResizeCleanupRef.current?.();

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;

      const handleEl = event.currentTarget;
      const activePointerId = event.pointerId;
      try {
        handleEl.setPointerCapture?.(activePointerId);
      } catch {
        // Ignore pointer capture errors
      }

      let latestWidth = layout.sidebarWidth;
      document.body.classList.add('auteur-split-dragging');
      setIsResizingSidebar(true);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== activePointerId) return;
        latestWidth = clampEvalSidebarWidth(moveEvent.clientX - rect.left, rect.width);
        setLayout((prev) => ({...prev, sidebarWidth: latestWidth}));
      };

      const cleanup = (persist: boolean) => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerCancel);
        handleEl.removeEventListener('lostpointercapture', handleLostCapture);
        try {
          if (handleEl.hasPointerCapture?.(activePointerId)) {
            handleEl.releasePointerCapture(activePointerId);
          }
        } catch {
          // Ignore release errors
        }
        document.body.classList.remove('auteur-split-dragging');
        setIsResizingSidebar(false);
        if (activeResizeCleanupRef.current === forceCleanup) {
          activeResizeCleanupRef.current = null;
        }
        if (persist) {
          commitLayout((prev) => ({...prev, sidebarWidth: latestWidth}), true);
        }
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== activePointerId) return;
        cleanup(true);
      };
      const handlePointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== activePointerId) return;
        cleanup(true);
      };
      const handleLostCapture = (lostEvent: PointerEvent) => {
        if (lostEvent.pointerId !== activePointerId) return;
        cleanup(true);
      };
      const forceCleanup = () => cleanup(false);

      activeResizeCleanupRef.current = forceCleanup;
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerCancel);
      handleEl.addEventListener('lostpointercapture', handleLostCapture);
    },
    [layout.sidebarWidth, commitLayout]
  );

  const handleSidebarResizeDoubleClick = useCallback(() => {
    commitLayout((prev) => ({...prev, sidebarWidth: DEFAULT_EVAL_SIDEBAR_WIDTH}), true);
  }, [commitLayout]);

  const handleSidebarResizeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? EVAL_LAYOUT_KEYBOARD_LARGE_STEP : EVAL_LAYOUT_KEYBOARD_STEP;
      const viewportCap = containerRef.current?.getBoundingClientRect().width;
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          commitLayout(
            (prev) => ({
              ...prev,
              sidebarWidth: clampEvalSidebarWidth(prev.sidebarWidth - step, viewportCap),
            }),
            true
          );
          break;
        case 'ArrowRight':
          event.preventDefault();
          commitLayout(
            (prev) => ({
              ...prev,
              sidebarWidth: clampEvalSidebarWidth(prev.sidebarWidth + step, viewportCap),
            }),
            true
          );
          break;
        case 'Home':
          event.preventDefault();
          commitLayout((prev) => ({...prev, sidebarWidth: MIN_EVAL_SIDEBAR_WIDTH}), true);
          break;
        case 'End':
          event.preventDefault();
          commitLayout(
            (prev) => ({
              ...prev,
              sidebarWidth: clampEvalSidebarWidth(MAX_EVAL_SIDEBAR_WIDTH, viewportCap),
            }),
            true
          );
          break;
        case 'Enter':
        case '0':
          event.preventDefault();
          commitLayout((prev) => ({...prev, sidebarWidth: DEFAULT_EVAL_SIDEBAR_WIDTH}), true);
          break;
      }
    },
    [commitLayout]
  );

  const handleVideoHeightChange = useCallback(
    (nextHeight: number, persist: boolean) => {
      commitLayout((prev) => ({...prev, videoHeight: nextHeight}), persist);
    },
    [commitLayout]
  );

  const handleResetVideoHeight = useCallback(() => {
    commitLayout((prev) => ({...prev, videoHeight: DEFAULT_EVAL_VIDEO_HEIGHT}), true);
  }, [commitLayout]);

  const isLayoutModified =
    layout.sidebarWidth !== DEFAULT_EVAL_SIDEBAR_WIDTH ||
    layout.videoHeight !== DEFAULT_EVAL_VIDEO_HEIGHT;

  const handleResetLayout = useCallback(() => {
    commitLayout(
      () => ({
        sidebarWidth: DEFAULT_EVAL_SIDEBAR_WIDTH,
        videoHeight: DEFAULT_EVAL_VIDEO_HEIGHT,
      }),
      true
    );
  }, [commitLayout]);

  const handleRunEval = useCallback(async () => {
    if (!activeApiKey) {
      setIsSettingsOpen(true);
      return;
    }
    const saved = await evalSession.runEval({
      apiKey: activeApiKey,
      apiKeyFingerprint: computeApiKeyFingerprint(activeApiKey),
      takeLabel,
      briefMediaResolution: aiSettings.settings.mediaResolution,
    });
    if (saved) {
      setTakeLabel('');
      const skippedCount = saved.trace?.skippedBriefAttachments?.length ?? 0;
      const baseToast = `Eval complete: ${saved.report.counts.passed}/${saved.report.counts.totalActiveNoul} passed (${saved.costText}).`;
      onToast(
        skippedCount > 0
          ? `${baseToast} ${UI_LABELS.eval.brief.skippedAttachmentsToast(skippedCount)}`
          : baseToast
      );
    }
  }, [activeApiKey, aiSettings.settings.mediaResolution, evalSession, onToast, takeLabel]);

  const handleImportAiBrief = useCallback(async () => {
    if (isImportingBrief) return;
    setIsImportingBrief(true);
    try {
      const imported = await loadLatestAiBriefForScript(scriptSessionKey);
      if (!imported) {
        onToast(UI_LABELS.eval.brief.importEmptyToast);
        return;
      }
      const applyImported = () => {
        evalSession.replaceBrief(imported);
        onToast(UI_LABELS.eval.brief.importSuccessToast(imported.references.length));
      };
      if (evalSession.briefHasContent) {
        setConfirmRequest({
          title: UI_LABELS.eval.brief.importConfirmTitle,
          description: UI_LABELS.eval.brief.importConfirmDesc,
          confirmLabel: UI_LABELS.eval.brief.importConfirmAction,
          tone: 'primary',
          onConfirm: applyImported,
        });
      } else {
        applyImported();
      }
    } finally {
      setIsImportingBrief(false);
    }
  }, [evalSession, isImportingBrief, onToast, scriptSessionKey]);

  const handleSeekVideo = useCallback((seconds: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, seconds);
    el.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }, []);

  const momentNumbers = evalSession.compiled.resolvedCameras.map((c) => c.momentNumber);

  return (
    <div
      ref={containerRef}
      className="flex h-full w-full flex-col lg:flex-row overflow-hidden bg-app text-text-main"
    >
      <EvalLeftPane
        sidebarWidth={layout.sidebarWidth}
        videoHeight={layout.videoHeight}
        onChangeVideoHeight={handleVideoHeightChange}
        onResetVideoHeight={handleResetVideoHeight}
        compiled={evalSession.compiled}
        prefs={evalSession.prefs}
        hasApiKey={hasQuickScanKey}
        activeKeyLabel={activeKeyLabel}
        onOpenAiSettings={() => setIsSettingsOpen(true)}
        onSwitchToLive={onSwitchToLive}
        briefHasContent={evalSession.briefHasContent}
        briefIsActive={evalSession.briefIsActive}
        briefRefCount={evalSession.briefRefCount}
        onOpenBrief={() => setIsBriefOpen(true)}
        videoRef={videoRef}
        videoFile={evalSession.videoFile}
        videoObjectUrl={evalSession.videoObjectUrl}
        activeVideoCache={evalSession.activeVideoCache}
        onSelectVideoFile={evalSession.setVideoFile}
        onClearVideoFile={evalSession.clearVideoFile}
        onLoadedVideoDuration={evalSession.setVideoDurationSec}
        onSetResolution={evalSession.setResolution}
        onSetMuteAudio={evalSession.setMuteAudio}
        takeLabel={takeLabel}
        onChangeTakeLabel={setTakeLabel}
        status={evalSession.status}
        stage={evalSession.stage}
        errorMessage={evalSession.errorMessage}
        onRunEval={() => void handleRunEval()}
        onCancelEval={evalSession.cancelEval}
        historyRuns={evalSession.scriptHistoryRuns}
        allHistoryRuns={evalSession.allHistoryRuns}
        activeRun={evalSession.activeRun}
        baselineRun={evalSession.baselineRun}
        deltaSummary={evalSession.deltaSummary}
        onSelectRun={evalSession.selectRun}
        onChangeBaselineRunId={evalSession.setBaselineRunId}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenTrace={() => setIsTraceOpen(true)}
        onExportRunJson={() => {
          evalSession.exportRunJson();
        }}
      />

      {/* Desktop horizontal sidebar width splitter */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={UI_LABELS.eval.layout.resizeSidebarAria}
        aria-valuemin={MIN_EVAL_SIDEBAR_WIDTH}
        aria-valuemax={MAX_EVAL_SIDEBAR_WIDTH}
        aria-valuenow={layout.sidebarWidth}
        title={UI_LABELS.eval.layout.resizeSidebarTitle}
        tabIndex={0}
        onPointerDown={handleSidebarResizePointerDown}
        onDoubleClick={handleSidebarResizeDoubleClick}
        onKeyDown={handleSidebarResizeKeyDown}
        className="group/hsplit hidden lg:flex relative z-20 w-2 -ml-1 shrink-0 items-center justify-center cursor-col-resize select-none touch-none focus:outline-none"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none h-full w-[2px] transition-colors ${
            isResizingSidebar
              ? 'bg-violet-500/60'
              : 'bg-transparent group-hover/hsplit:bg-violet-500/40 group-focus-visible/hsplit:bg-violet-500/60'
          }`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute h-8 w-1 rounded-full transition-opacity ${
            isResizingSidebar
              ? 'opacity-100 bg-violet-500/80'
              : 'opacity-0 group-hover/hsplit:opacity-100 group-focus-visible/hsplit:opacity-100 bg-text-faint/80'
          }`}
        />
      </div>

      <EvalRightPane
        compiled={evalSession.compiled}
        currentScriptHash={evalSession.currentScriptHash}
        customQuestions={evalSession.prefs.customQuestions}
        rightTab={evalSession.rightTab}
        onChangeRightTab={evalSession.setRightTab}
        activeRun={evalSession.activeRun}
        deltaSummary={evalSession.deltaSummary}
        beatStartSecByMoment={evalSession.beatStartSecByMoment}
        hasVideoMounted={Boolean(evalSession.videoObjectUrl)}
        isLayoutModified={isLayoutModified}
        onResetLayout={handleResetLayout}
        onToggleMuteQuestion={evalSession.toggleMuteQuestion}
        onToggleMuteCategory={evalSession.toggleMuteCategory}
        onToggleMuteTrack={evalSession.toggleMuteTrack}
        onOpenResultsGuide={() => setIsResultsGuideOpen(true)}
        onOpenAddCustomQuestion={() => {
          setEditingCustomQuestion(null);
          setIsCustomModalOpen(true);
        }}
        onEditCustomQuestion={(q) => {
          setEditingCustomQuestion(q);
          setIsCustomModalOpen(true);
        }}
        onDeleteCustomQuestion={evalSession.deleteCustomQuestion}
        onSeekVideo={handleSeekVideo}
        onJumpToTarget={onJumpToTarget}
      />

      <EvalCustomQuestionModal
        isOpen={isCustomModalOpen}
        initialQuestion={editingCustomQuestion}
        momentNumbers={momentNumbers}
        onSave={(draft, existingId) => {
          if (existingId) {
            evalSession.updateCustomQuestion(existingId, draft);
          } else {
            evalSession.addCustomQuestion(draft);
          }
        }}
        onClose={() => {
          setIsCustomModalOpen(false);
          setEditingCustomQuestion(null);
        }}
      />

      <EvalHistoryModal
        isOpen={isHistoryOpen}
        runs={evalSession.allHistoryRuns}
        currentScriptSessionKey={scriptSessionKey}
        activeRunId={evalSession.activeRun?.id ?? null}
        baselineRunId={evalSession.prefs.baselineRunId}
        onSelectRun={evalSession.selectRun}
        onSetBaselineRun={evalSession.setBaselineRunId}
        onTogglePinRun={evalSession.togglePinRun}
        onRenameRun={evalSession.renameRun}
        onDeleteRun={evalSession.deleteRun}
        onClearUnpinned={evalSession.clearUnpinnedHistory}
        onExportRunJson={(rec) => {
          evalSession.exportRunJson(rec);
        }}
        onExportBackup={() => {
          evalSession.exportHistoryBackup();
        }}
        onImportBackup={evalSession.importHistoryBackup}
        onRequestConfirm={setConfirmRequest}
        onToast={onToast}
        onClose={() => setIsHistoryOpen(false)}
      />

      <EvalTraceModal
        isOpen={isTraceOpen}
        compiled={evalSession.compiled}
        activeRun={evalSession.activeRun}
        liveBriefContext={evalSession.briefIsActive ? evalSession.activeBriefContext : undefined}
        liveBriefMediaCount={evalSession.briefIsActive ? evalSession.activeBriefMediaCount : 0}
        onExportRunJson={() => {
          evalSession.exportRunJson();
        }}
        onToast={onToast}
        onClose={() => setIsTraceOpen(false)}
      />

      <EvalResultsGuideModal
        isOpen={isResultsGuideOpen}
        onClose={() => setIsResultsGuideOpen(false)}
      />

      {isBriefOpen && (
        <Suspense fallback={null}>
          <AiBriefModal
            isOpen={isBriefOpen}
            apiKey={activeApiKey}
            hasApiKey={hasQuickScanKey}
            brief={evalSession.brief}
            briefHasContent={evalSession.briefHasContent}
            copyOverrides={UI_LABELS.eval.brief.modal}
            hideYoutube
            disableEscapeClose={Boolean(confirmRequest)}
            importAction={{
              label: UI_LABELS.eval.brief.importButton,
              title: UI_LABELS.eval.brief.importTitle,
              busy: isImportingBrief,
              onImport: () => void handleImportAiBrief(),
            }}
            onClose={() => setIsBriefOpen(false)}
            onOpenSettings={() => {
              setIsBriefOpen(false);
              setIsSettingsOpen(true);
            }}
            onOpenAssetLibrary={onOpenAssetLibrary}
            onSetEnabled={evalSession.setBriefEnabled}
            onAddReference={evalSession.addBriefReference}
            onAddReferenceEntry={evalSession.addBriefReferenceEntry}
            onUpdateReference={evalSession.updateBriefReference}
            onRemoveReference={evalSession.removeBriefReference}
            onUpdateSpecs={evalSession.updateBriefSpecs}
            onUpdateSubtext={evalSession.updateBriefSubtext}
            onClearBrief={evalSession.clearBrief}
          />
        </Suspense>
      )}

      {isSettingsOpen && (
        <Suspense fallback={null}>
          <AiSettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            settings={aiSettings.settings}
            hasApiKey={aiSettings.hasApiKey}
            onUpdateSettings={aiSettings.updateSettings}
            onSetApiKey={aiSettings.setApiKey}
            onAddSavedKey={aiSettings.addSavedKey}
            onUpdateSavedKey={aiSettings.updateSavedKey}
            onRemoveSavedKey={aiSettings.removeSavedKey}
            onSetPrimaryKey={aiSettings.setPrimaryKey}
            onSetQuickScanKey={aiSettings.setQuickScanKey}
            onSetSessionOnly={aiSettings.setSessionOnly}
            onClearApiKey={aiSettings.clearStoredApiKey}
            onResetDefaults={aiSettings.resetPreferencesToDefault}
          />
        </Suspense>
      )}

      <ConfirmDialog
        request={confirmRequest}
        onClose={() => setConfirmRequest(null)}
      />
    </div>
  );
}
