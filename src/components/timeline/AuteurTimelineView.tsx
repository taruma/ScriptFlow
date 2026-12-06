import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {AuteurDocument, ExtractedMetadata} from '../../core/index.ts';
import type {GraphDimension} from '../../ui/canvas/index.ts';
import {UI_LABELS} from '../../ui/labels.ts';
import {
  buildTimelineModel,
  clampCarouselHeight,
  DEFAULT_CAROUSEL_HEIGHT_PX,
  DEFAULT_TIMELINE_CARD_DENSITY,
  DEFAULT_TIMELINE_METRONOME,
  DEFAULT_TIMELINE_WPM,
  findActiveTimelineCursor,
  getMetronomeStepIndex,
  loadTimelinePrefs,
  playMetronomeClick,
  playStateCueChime,
  saveTimelinePrefs,
  type TimelineCardDensity,
  type TimelineMetronomeSettings,
  type TimelinePrefs,
  type TimelineReferenceMedia,
  type TimelineSpacingMode,
  type TimelineSubStateItem,
  type TimelineZoomMode,
} from '../../ui/timeline/index.ts';
import {isEditableElement} from '../../ui/useGlobalEditorShortcuts.ts';
import {TimelineCueCarousel} from './TimelineCueCarousel.tsx';
import {TimelineOutlineSidebar} from './TimelineOutlineSidebar.tsx';
import {TimelineReferenceVideoPanel} from './TimelineReferenceVideoPanel.tsx';
import {TimelineScoreCanvas} from './TimelineScoreCanvas.tsx';
import {
  TimelineTransportHud,
  type TimelinePlaybackRate,
} from './TimelineTransportHud.tsx';

export interface AuteurTimelineViewProps {
  doc: AuteurDocument;
  metadata: ExtractedMetadata;
  scriptSessionKey: string;
}

export const AuteurTimelineView = memo(function AuteurTimelineView({
  doc,
  metadata,
  scriptSessionKey,
}: AuteurTimelineViewProps) {
  const labels = UI_LABELS.timeline;

  const [prefs, setPrefs] = useState<TimelinePrefs>(() =>
    loadTimelinePrefs(scriptSessionKey)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<TimelinePlaybackRate>(1);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [focusedBeatIndex, setFocusedBeatIndex] = useState<number>(1);
  const [selectedSubStateId, setSelectedSubStateId] = useState<string | null>(null);
  const [isCarouselOpen, setIsCarouselOpen] = useState(true);
  const [isOutlineOpen, setIsOutlineOpen] = useState(true);
  const [isVideoOpen, setIsVideoOpen] = useState(false);
  const [videoWidthPx, setVideoWidthPx] = useState<number | null>(null);
  const [isResizingVideoWidth, setIsResizingVideoWidth] = useState(false);
  const [referenceMedia, setReferenceMedia] = useState<TimelineReferenceMedia | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const [metronome, setMetronome] = useState<TimelineMetronomeSettings>(
    DEFAULT_TIMELINE_METRONOME
  );
  const [soloTrack, setSoloTrack] = useState<GraphDimension | null>(null);
  const [mutedTracks, setMutedTracks] = useState<Set<GraphDimension>>(() => new Set());
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const [canvasFocusTarget, setCanvasFocusTarget] = useState<{
    seq: number;
    beatIndex: number;
    subStateId: string | null;
  } | null>(null);

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const carouselHostRef = useRef<HTMLDivElement | null>(null);
  const resizeStartRef = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
  } | null>(null);
  const videoResizeStartRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);

  useEffect(() => {
    setPrefs(loadTimelinePrefs(scriptSessionKey));
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setFocusedBeatIndex(1);
    setSelectedSubStateId(null);
    setSoloTrack(null);
    setMutedTracks(new Set());
    setCanvasFocusTarget(null);
  }, [scriptSessionKey]);

  const updatePrefs = useCallback(
    (patch: Partial<TimelinePrefs>) => {
      setPrefs((prev) => {
        const next = {...prev, ...patch};
        saveTimelinePrefs(scriptSessionKey, next);
        return next;
      });
    },
    [scriptSessionKey]
  );

  const videoLockedDurationSec =
    referenceMedia?.durationSec && referenceMedia.durationSec > 0
      ? Math.min(3600, Math.max(0.5, Math.round(referenceMedia.durationSec * 10) / 10))
      : null;

  const model = useMemo(
    () =>
      buildTimelineModel(doc, metadata, {
        targetDurationSec: videoLockedDurationSec ?? prefs.targetDurationSec,
        wpmBaseline: DEFAULT_TIMELINE_WPM,
        spacingMode: prefs.spacingMode,
      }),
    [doc, metadata, prefs.spacingMode, prefs.targetDurationSec, videoLockedDurationSec]
  );

  useEffect(() => {
    setCurrentTimeSec((prev) => Math.min(prev, model.totalDurationSec));
    if (
      model.macroStates.length > 0 &&
      !model.macroStates.some((col) => col.beatIndex === focusedBeatIndex)
    ) {
      setFocusedBeatIndex(model.macroStates[0].beatIndex);
    }
  }, [focusedBeatIndex, model.macroStates, model.totalDurationSec]);

  const timeRef = useRef(currentTimeSec);
  timeRef.current = currentTimeSec;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    if (!isPlaying || model.macroStates.length === 0) return;

    let rafId = 0;
    let lastTimestamp = performance.now();

    const step = (now: number) => {
      const dtSec = ((now - lastTimestamp) / 1000) * playbackRate;
      lastTimestamp = now;

      let nextTime = timeRef.current + dtSec;
      if (nextTime >= model.totalDurationSec) {
        if (isLooping) {
          nextTime = nextTime % Math.max(0.5, model.totalDurationSec);
          setCurrentTimeSec(nextTime);
          rafId = requestAnimationFrame(step);
        } else {
          setCurrentTimeSec(model.totalDurationSec);
          setIsPlaying(false);
        }
        return;
      }

      setCurrentTimeSec(nextTime);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isLooping, isPlaying, model.macroStates.length, model.totalDurationSec, playbackRate]);

  const cursor = useMemo(
    () => findActiveTimelineCursor(model, currentTimeSec),
    [currentTimeSec, model]
  );

  useEffect(() => {
    if (isPlaying && cursor.beatIndex !== null) {
      setFocusedBeatIndex(cursor.beatIndex);
      setSelectedSubStateId(null);
    }
  }, [cursor.beatIndex, isPlaying]);

  const lastMetronomeStepRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying || metronome.mode === 'off') {
      lastMetronomeStepRef.current = null;
      return;
    }
    const step = getMetronomeStepIndex(currentTimeSec, metronome.mode);
    if (lastMetronomeStepRef.current !== step) {
      lastMetronomeStepRef.current = step;
      playMetronomeClick(step % 4 === 0, {
        tone: metronome.tone,
        volume: metronome.volume,
      });
    }
  }, [currentTimeSec, isPlaying, metronome.mode, metronome.tone, metronome.volume]);

  const lastCueBeatRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying || !metronome.cueOnStateChange || cursor.beatIndex === null) {
      lastCueBeatRef.current = isPlaying ? cursor.beatIndex : null;
      return;
    }
    if (lastCueBeatRef.current !== cursor.beatIndex) {
      lastCueBeatRef.current = cursor.beatIndex;
      const col = model.macroStates.find((c) => c.beatIndex === cursor.beatIndex);
      if (col) {
        playStateCueChime(col.isCutFromPrevious, {
          tone: metronome.tone,
          volume: metronome.volume,
        });
      }
    }
  }, [
    cursor.beatIndex,
    isPlaying,
    metronome.cueOnStateChange,
    metronome.tone,
    metronome.volume,
    model.macroStates,
  ]);

  const handleTogglePlay = useCallback(() => {
    if (model.macroStates.length === 0) return;
    setSelectedSubStateId(null);
    setIsPlaying((prev) => {
      if (!prev && timeRef.current >= model.totalDurationSec - 0.02) {
        setCurrentTimeSec(0);
      }
      return !prev;
    });
  }, [model.macroStates.length, model.totalDurationSec]);

  const handleResetPlayhead = useCallback(() => {
    setIsPlaying(false);
    setSelectedSubStateId(null);
    timeRef.current = 0;
    setCurrentTimeSec(0);
    if (model.macroStates.length > 0) {
      setFocusedBeatIndex(model.macroStates[0].beatIndex);
    }
  }, [model.macroStates]);

  const handleSeek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(model.totalDurationSec, sec));
      setSelectedSubStateId(null);
      timeRef.current = clamped;
      setCurrentTimeSec(clamped);
      const targetCursor = findActiveTimelineCursor(model, clamped);
      if (targetCursor.beatIndex !== null) {
        setFocusedBeatIndex(targetCursor.beatIndex);
      }
    },
    [model]
  );

  const handleSelectBeat = useCallback(
    (beatIndex: number) => {
      const col = model.macroStates.find((entry) => entry.beatIndex === beatIndex);
      if (!col) return;
      setSelectedSubStateId(null);
      setFocusedBeatIndex(col.beatIndex);
      timeRef.current = col.startSec;
      setCurrentTimeSec(col.startSec);
    },
    [model.macroStates]
  );

  const handleSelectSubState = useCallback(
    (beatIndex: number, subState: TimelineSubStateItem) => {
      const nextTime = Math.min(
        subState.endSec,
        subState.startSec + Math.min(0.01, (subState.endSec - subState.startSec) * 0.25)
      );
      setFocusedBeatIndex(beatIndex);
      setSelectedSubStateId(isPlayingRef.current ? null : subState.id);
      timeRef.current = nextTime;
      setCurrentTimeSec(nextTime);
    },
    []
  );

  const handleFocusBeatFromCarousel = useCallback(
    (beatIndex: number) => {
      handleSelectBeat(beatIndex);
      setCanvasFocusTarget((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        beatIndex,
        subStateId: null,
      }));
    },
    [handleSelectBeat]
  );

  const handleFocusSubStateFromCarousel = useCallback(
    (beatIndex: number, subState: TimelineSubStateItem) => {
      handleSelectSubState(beatIndex, subState);
      setCanvasFocusTarget((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        beatIndex,
        subStateId: subState.id,
      }));
    },
    [handleSelectSubState]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;

      const active = document.activeElement;
      if (
        isEditableElement(active) ||
        (active instanceof Element &&
          (active.closest('[data-ai-sidebar="true"]') ||
            active.closest('[data-native-undo="true"]')))
      ) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePlay();
      } else if (event.key === 'ArrowLeft' && model.macroStates.length > 0) {
        event.preventDefault();
        const idx = model.macroStates.findIndex((c) => c.beatIndex === focusedBeatIndex);
        const prevCol = model.macroStates[Math.max(0, idx - 1)];
        if (prevCol) handleFocusBeatFromCarousel(prevCol.beatIndex);
      } else if (event.key === 'ArrowRight' && model.macroStates.length > 0) {
        event.preventDefault();
        const idx = model.macroStates.findIndex((c) => c.beatIndex === focusedBeatIndex);
        const nextCol =
          model.macroStates[Math.min(model.macroStates.length - 1, idx + 1)];
        if (nextCol) handleFocusBeatFromCarousel(nextCol.beatIndex);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [focusedBeatIndex, handleFocusBeatFromCarousel, handleTogglePlay, model.macroStates]);

  const handleToggleTrackSolo = useCallback((dim: GraphDimension) => {
    setSoloTrack((prev) => (prev === dim ? null : dim));
  }, []);

  const handleToggleTrackMute = useCallback((dim: GraphDimension) => {
    setSoloTrack(null);
    setMutedTracks((prev) => {
      const next = new Set(prev);
      if (next.has(dim)) {
        next.delete(dim);
      } else {
        next.add(dim);
      }
      return next;
    });
  }, []);

  const handleShowAllTracks = useCallback(() => {
    setSoloTrack(null);
    setMutedTracks(new Set());
  }, []);

  const handleChangeMetronome = useCallback(
    (patch: Partial<TimelineMetronomeSettings>) => {
      setMetronome((prev) => ({...prev, ...patch}));
    },
    []
  );

  const handleResetView = useCallback(() => {
    updatePrefs({
      cardDensity: DEFAULT_TIMELINE_CARD_DENSITY,
      zoomMode: 'fit',
      carouselHeightPx: null,
    });
    setIsOutlineOpen(true);
    setIsCarouselOpen(true);
    setVideoWidthPx(null);
    setMetronome(DEFAULT_TIMELINE_METRONOME);
    setPlaybackRate(1);
    setIsLooping(false);
    setSoloTrack(null);
    setMutedTracks(new Set());
  }, [updatePrefs]);

  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
  }, []);

  const handleLoadLocalVideo = useCallback((file: File) => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    activeObjectUrlRef.current = objectUrl;
    setReferenceMedia({
      kind: 'local',
      objectUrl,
      fileName: file.name,
      durationSec: null,
    });
    setIsVideoOpen(true);
  }, []);

  const handleVideoDurationDetected = useCallback((durationSec: number) => {
    if (!Number.isFinite(durationSec) || durationSec <= 0) return;
    setReferenceMedia((prev) =>
      prev ? {...prev, durationSec} : prev
    );
  }, []);

  const handleRemoveVideo = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    setReferenceMedia(null);
  }, []);

  const cardDensity: TimelineCardDensity =
    prefs.cardDensity ?? DEFAULT_TIMELINE_CARD_DENSITY;

  const carouselHeightPx: number | null = prefs.carouselHeightPx ?? null;

  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const currentRenderedHeight =
      carouselHeightPx ??
      Math.round(
        carouselHostRef.current?.getBoundingClientRect().height ?? DEFAULT_CAROUSEL_HEIGHT_PX
      );
    setIsResizingSplit(true);
    resizeStartRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startHeight: currentRenderedHeight,
    };
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const deltaY = start.startY - e.clientY;
    const containerHeight = splitContainerRef.current?.getBoundingClientRect().height;
    updatePrefs({
      carouselHeightPx: clampCarouselHeight(start.startHeight + deltaY, containerHeight),
    });
  };

  const handleSplitPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeStartRef.current) return;
    resizeStartRef.current = null;
    setIsResizingSplit(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleVideoWidthPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const panelEl = e.currentTarget.nextElementSibling as HTMLElement | null;
    const currentRenderedWidth =
      videoWidthPx ?? Math.round(panelEl?.getBoundingClientRect().width ?? 340);
    setIsResizingVideoWidth(true);
    videoResizeStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startWidth: currentRenderedWidth,
    };
  };

  const handleVideoWidthPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = videoResizeStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const deltaX = start.startX - e.clientX;
    const rowWidth = carouselHostRef.current?.getBoundingClientRect().width ?? 1000;
    const pageHalfWidth =
      typeof window !== 'undefined' ? Math.floor(window.innerWidth * 0.5) : 720;
    const maxWidth = Math.max(220, Math.min(pageHalfWidth, Math.floor(rowWidth - 240)));
    const clamped = Math.min(maxWidth, Math.max(220, Math.round(start.startWidth + deltaX)));
    setVideoWidthPx(clamped);
  };

  const handleVideoWidthPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!videoResizeStartRef.current) return;
    videoResizeStartRef.current = null;
    setIsResizingVideoWidth(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const effectiveActiveIds = useMemo(
    () =>
      selectedSubStateId
        ? [selectedSubStateId, ...cursor.activeSubStateIds]
        : cursor.activeSubStateIds,
    [cursor.activeSubStateIds, selectedSubStateId]
  );

  const isBottomPaneOpen = isCarouselOpen || isVideoOpen;

  return (
    <div className="relative z-0 flex h-full w-full flex-col bg-app text-text-main overflow-hidden">
      <TimelineTransportHud
        model={model}
        currentTimeSec={currentTimeSec}
        isPlaying={isPlaying}
        isLooping={isLooping}
        playbackRate={playbackRate}
        zoomMode={prefs.zoomMode}
        cardDensity={cardDensity}
        metronome={metronome}
        isOutlineOpen={isOutlineOpen}
        isCarouselOpen={isCarouselOpen}
        isVideoOpen={isVideoOpen}
        hasReferenceVideo={referenceMedia !== null}
        isDurationLockedByVideo={videoLockedDurationSec !== null}
        onTogglePlay={handleTogglePlay}
        onResetPlayhead={handleResetPlayhead}
        onToggleLoop={() => setIsLooping((v) => !v)}
        onChangePlaybackRate={setPlaybackRate}
        onChangeDuration={(targetDurationSec) => updatePrefs({targetDurationSec})}
        onChangeSpacingMode={(spacingMode: TimelineSpacingMode) => updatePrefs({spacingMode})}
        onChangeZoomMode={(zoomMode: TimelineZoomMode) => updatePrefs({zoomMode})}
        onChangeCardDensity={(nextDensity: TimelineCardDensity) =>
          updatePrefs({cardDensity: nextDensity})
        }
        onChangeMetronome={handleChangeMetronome}
        onToggleOutline={() => setIsOutlineOpen((v) => !v)}
        onToggleCarousel={() => setIsCarouselOpen((v) => !v)}
        onToggleVideo={() => setIsVideoOpen((v) => !v)}
        onResetView={handleResetView}
      />

      {model.macroStates.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-2xl border border-border-main bg-surface px-6 py-5 text-center shadow-xs">
            <h2 className="font-serif text-base font-bold text-text-main">
              {labels.emptyTitle}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
              {labels.emptyBody}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {isOutlineOpen && (
            <TimelineOutlineSidebar
              model={model}
              activeSubStateIds={cursor.activeSubStateIds}
              selectedSubStateId={selectedSubStateId}
              focusedBeatIndex={focusedBeatIndex}
              isPlaying={isPlaying}
              onSelectSubState={handleFocusSubStateFromCarousel}
              onClose={() => setIsOutlineOpen(false)}
            />
          )}

          <div ref={splitContainerRef} className="flex flex-1 min-w-0 flex-col overflow-hidden">
            <TimelineScoreCanvas
              model={model}
              zoomMode={prefs.zoomMode}
              cardDensity={cardDensity}
              currentTimeSec={currentTimeSec}
              isPlaying={isPlaying}
              focusedBeatIndex={focusedBeatIndex}
              activeSubStateIds={effectiveActiveIds}
              focusTarget={canvasFocusTarget}
              soloTrack={soloTrack}
              mutedTracks={mutedTracks}
              onSeek={handleSeek}
              onSelectBeat={handleSelectBeat}
              onSelectSubState={handleSelectSubState}
              onToggleTrackSolo={handleToggleTrackSolo}
              onToggleTrackMute={handleToggleTrackMute}
              onShowAllTracks={handleShowAllTracks}
            />

            {isBottomPaneOpen && (
              <>
                <div
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label={labels.resizeSplitAria}
                  title={labels.resizeSplitTitle}
                  onPointerDown={handleSplitPointerDown}
                  onPointerMove={handleSplitPointerMove}
                  onPointerUp={handleSplitPointerUp}
                  onPointerCancel={handleSplitPointerUp}
                  onDoubleClick={() => updatePrefs({carouselHeightPx: null})}
                  className={`group relative h-2 shrink-0 cursor-row-resize touch-none flex items-center justify-center bg-surface-subtle/60 hover:bg-surface-muted transition-colors ${
                    isResizingSplit ? 'bg-surface-muted' : ''
                  }`}
                >
                  <span className="h-0.5 w-10 rounded-full bg-border-main group-hover:bg-text-muted transition-colors" />
                </div>

                <div
                  ref={carouselHostRef}
                  style={
                    carouselHeightPx !== null
                      ? {height: carouselHeightPx, maxHeight: '75%'}
                      : undefined
                  }
                  className={
                    carouselHeightPx !== null
                      ? 'shrink-0 flex min-h-0 overflow-hidden'
                      : 'flex-1 min-h-0 flex overflow-hidden'
                  }
                >
                  {isCarouselOpen && (
                    <div className="flex-1 min-w-0 flex min-h-0">
                      <TimelineCueCarousel
                        model={model}
                        focusedBeatIndex={focusedBeatIndex}
                        activeSubStateIds={cursor.activeSubStateIds}
                        selectedSubStateId={selectedSubStateId}
                        heightPx={null}
                        onSelectBeat={handleFocusBeatFromCarousel}
                        onSelectSubState={handleFocusSubStateFromCarousel}
                      />
                    </div>
                  )}

                  {isCarouselOpen && isVideoOpen && (
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={labels.videoResizeAria}
                      title={labels.videoResizeTitle}
                      onPointerDown={handleVideoWidthPointerDown}
                      onPointerMove={handleVideoWidthPointerMove}
                      onPointerUp={handleVideoWidthPointerUp}
                      onPointerCancel={handleVideoWidthPointerUp}
                      onDoubleClick={() => setVideoWidthPx(null)}
                      className={`group relative w-2 shrink-0 cursor-col-resize touch-none border-t border-l border-border-main flex items-center justify-center bg-surface-subtle/60 hover:bg-surface-muted transition-colors ${
                        isResizingVideoWidth ? 'bg-surface-muted' : ''
                      }`}
                    >
                      <span className="w-0.5 h-10 rounded-full bg-border-main group-hover:bg-text-muted transition-colors" />
                    </div>
                  )}

                  {isVideoOpen && (
                    <TimelineReferenceVideoPanel
                      media={referenceMedia}
                      currentTimeSec={currentTimeSec}
                      isPlaying={isPlaying}
                      playbackRate={playbackRate}
                      isStandalone={!isCarouselOpen}
                      widthPx={videoWidthPx}
                      onLoadLocalFile={handleLoadLocalVideo}
                      onDurationDetected={handleVideoDurationDetected}
                      onRemoveMedia={handleRemoveVideo}
                      onTogglePlay={handleTogglePlay}
                      onClose={() => setIsVideoOpen(false)}
                    />
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
