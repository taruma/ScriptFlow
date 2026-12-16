import {lazy, Suspense, useCallback, useRef, useState} from 'react';
import type {EvalCustomQuestion} from '../../core/index.ts';
import {
  computeApiKeyFingerprint,
  DEFAULT_SAVED_KEY_LABEL,
  getActiveQuickScanApiKey,
  hasConfiguredQuickScanApiKey,
  resolveSavedKeyLabelForRole,
  useAiSettings,
} from '../../ui/aiSettings.ts';
import type {UseEvalSessionResult} from '../../ui/useEvalSession.ts';
import {ConfirmDialog, type ConfirmDialogRequest} from '../ConfirmDialog.tsx';
import {EvalCustomQuestionModal} from './EvalCustomQuestionModal.tsx';
import {EvalHistoryModal} from './EvalHistoryModal.tsx';
import {EvalLeftPane} from './EvalLeftPane.tsx';
import {EvalRightPane} from './EvalRightPane.tsx';
import {EvalTraceModal} from './EvalTraceModal.tsx';

const AiSettingsModal = lazy(() =>
  import('../AiSettingsModal.tsx').then((mod) => ({default: mod.AiSettingsModal}))
);

export interface AuteurEvalViewProps {
  scriptSessionKey: string;
  evalSession: UseEvalSessionResult;
  onSwitchToLive: () => void;
  onJumpToTarget: (targetId: string) => void;
  onToast: (message: string) => void;
}

export function AuteurEvalView({
  scriptSessionKey,
  evalSession,
  onSwitchToLive,
  onJumpToTarget,
  onToast,
}: AuteurEvalViewProps) {
  const aiSettings = useAiSettings();
  const activeApiKey = getActiveQuickScanApiKey(aiSettings.settings);
  const hasQuickScanKey = hasConfiguredQuickScanApiKey(aiSettings.settings);
  const activeKeyLabel =
    resolveSavedKeyLabelForRole(aiSettings.settings, 'quickScan') ??
    (hasQuickScanKey ? DEFAULT_SAVED_KEY_LABEL : null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [takeLabel, setTakeLabel] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isTraceOpen, setIsTraceOpen] = useState(false);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [editingCustomQuestion, setEditingCustomQuestion] =
    useState<EvalCustomQuestion | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmDialogRequest | null>(null);

  const handleRunEval = useCallback(async () => {
    if (!activeApiKey) {
      setIsSettingsOpen(true);
      return;
    }
    const saved = await evalSession.runEval({
      apiKey: activeApiKey,
      apiKeyFingerprint: computeApiKeyFingerprint(activeApiKey),
      takeLabel,
    });
    if (saved) {
      setTakeLabel('');
      onToast(`Eval complete: ${saved.report.counts.passed}/${saved.report.counts.totalActiveNoul} passed (${saved.costText}).`);
    }
  }, [activeApiKey, evalSession, onToast, takeLabel]);

  const handleSeekVideo = useCallback((seconds: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, seconds);
    el.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }, []);

  const momentNumbers = evalSession.compiled.resolvedCameras.map((c) => c.momentNumber);

  return (
    <div className="flex h-full w-full flex-col lg:flex-row overflow-hidden bg-app text-text-main">
      <EvalLeftPane
        compiled={evalSession.compiled}
        prefs={evalSession.prefs}
        hasApiKey={hasQuickScanKey}
        activeKeyLabel={activeKeyLabel}
        onOpenAiSettings={() => setIsSettingsOpen(true)}
        onSwitchToLive={onSwitchToLive}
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
        activeRun={evalSession.activeRun}
        baselineRun={evalSession.baselineRun}
        deltaSummary={evalSession.deltaSummary}
        onChangeBaselineRunId={evalSession.setBaselineRunId}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenTrace={() => setIsTraceOpen(true)}
        onExportRunJson={() => {
          evalSession.exportRunJson();
        }}
      />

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
        onToggleMuteQuestion={evalSession.toggleMuteQuestion}
        onToggleMuteCategory={evalSession.toggleMuteCategory}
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
        onExportRunJson={() => {
          evalSession.exportRunJson();
        }}
        onToast={onToast}
        onClose={() => setIsTraceOpen(false)}
      />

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
