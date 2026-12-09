import type {CameraTransitionKind, SubStateKind} from '../../core/index.ts';
import type {GraphDimension} from '../canvas/index.ts';

export type TimelineClockMode = 'unscripted' | 'anchored' | 'timecoded';

export type TimelineSpacingMode = 'natural' | 'audio' | 'even';

export type TimelineMetronomeMode = 'off' | '1s' | '4/4';

export type TimelineMetronomeTone = 'wood' | 'click' | 'soft';

export interface TimelineMetronomeSettings {
  mode: TimelineMetronomeMode;
  tone: TimelineMetronomeTone;
  volume: number; // 0..1
  cueOnStateChange: boolean;
}

export type TimelineTrackGroup = 'visual' | 'audio';

export type TimelineTimeSource = 'explicit' | 'interpolated' | 'assumed' | 'scaled';

export type TimelinePaceLevel = 'comfortable' | 'brisk' | 'tight';

export type TimelineZoomMode = 'fit' | 'normal';

export interface TimelinePrefs {
  /** User-adjusted target duration in seconds (`null` uses scripted or default 10s) */
  targetDurationSec: number | null;
  /** Baseline speaking pace in words per minute */
  wpmBaseline: number;
  /** Horizontal timeline zoom posture */
  zoomMode: TimelineZoomMode;
  /** Untimed Macro-State distribution (`audio`, `natural`, or `even`) */
  spacingMode: TimelineSpacingMode;
  /** Height of the bottom Cue Card Carousel pane in pixels (`null` = responsive 50/50 split) */
  carouselHeightPx?: number | null;
}

export interface TimelineDialogueMetrics {
  wordCount: number;
  /** Estimated speaking duration in seconds at `wpmBaseline` */
  estimatedSec: number;
  /** Time allocated to this Sub-State inside its Macro-State column */
  allocatedSec: number;
  /** Implied WPM if spoken completely inside `allocatedSec` */
  impliedWpm: number;
  /** `estimatedSec / allocatedSec` ratio */
  utilization: number;
  /** Seconds exceeding `allocatedSec` (`max(0, estimatedSec - allocatedSec)`) */
  overhangSec: number;
  paceLevel: TimelinePaceLevel;
}

export interface TimelineDialogueDisplay {
  speaker: string;
  verb?: string;
  language?: string;
  extensions: string[];
  delivery: string[];
  line: string;
}

export interface TimelineSubStateItem {
  id: string;
  macroStateIndex: number;
  subStateIndex: number;
  dimension: GraphDimension;
  trackGroup: TimelineTrackGroup;
  kind: SubStateKind;
  tag?: string;
  /** Short badge label (e.g. `CAM 01`, `ACT`, `Miller`) */
  displayLabel: string;
  /** Formatted 1-2 line card body */
  previewText: string;
  /** Full formatted text for Cue Card Carousel */
  fullText: string;
  /** Clean body prose stripped of redundant leading [TAG] prefixes */
  cleanBody: string;
  /** Structured screenplay parts for spoken/sung/rapped dialogue */
  dialogueDisplay?: TimelineDialogueDisplay;
  /** Unedited raw Sub-State token */
  raw: string;
  startSec: number;
  endSec: number;
  /** 0..1 relative start inside parent Macro-State */
  startFrac: number;
  /** 0..1 relative end inside parent Macro-State */
  endFrac: number;
  /** Mid-line `[AT ...]` anchor in seconds if explicitly present */
  anchoredSec?: number;
  /** Normalized camera slot (`CAM 01`, `CAM POV`, or `null` for unnumbered `[CAM]`) when `dimension === 'camera'` */
  cameraSlot?: string | null;
  /** Trimmed camera descriptor (`''` for bare hold/recall) when `dimension === 'camera'` */
  cameraDescriptor?: string;
  dialogueMetrics?: TimelineDialogueMetrics;
}

export interface TimelineMacroStateColumn {
  id: string;
  beatIndex: number;
  rawLine: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  timeSource: TimelineTimeSource;
  timestampLabel?: string;
  cameraSlot: string | null;
  cameraDescriptor: string;
  cameraTransition: CameraTransitionKind;
  isCutFromPrevious: boolean;
  connectsFromPrevious: boolean;
  cameraSubStates: TimelineSubStateItem[];
  visualSubStates: TimelineSubStateItem[];
  audioSubStates: TimelineSubStateItem[];
  /** Combined non-camera Sub-States ordered by `subStateIndex` */
  cascadeSubStates: TimelineSubStateItem[];
  worstDialoguePace: TimelinePaceLevel | null;
}

export interface TimelineShotChamber {
  id: string;
  slot: string;
  startBeatIndex: number;
  endBeatIndex: number;
  startSec: number;
  endSec: number;
}

export interface TimelineGap {
  afterBeatIndex: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  isOverlap: boolean;
}

export interface TimelineCursor {
  beatIndex: number | null;
  /** All simultaneously active Sub-State IDs across Visual and Audio tracks */
  activeSubStateIds: string[];
  /** Primary active Sub-State ID (first Audio or Visual match) */
  activeSubStateId: string | null;
}

export interface TimelineGlobalPace {
  level: TimelinePaceLevel;
  totalWords: number;
  overallWpm: number;
  avgSecondsPerShot: number;
  shotCount: number;
  cutCount: number;
  comfortableDialogueCount: number;
  briskDialogueCount: number;
  tightDialogueCount: number;
  visualSubStateCount: number;
  audioSubStateCount: number;
}

export interface TimelineModel {
  clockMode: TimelineClockMode;
  spacingMode: TimelineSpacingMode;
  scriptedDurationSec: number | null;
  autoDurationSec: number;
  isAutoDuration: boolean;
  totalDurationSec: number;
  isScaledFromScript: boolean;
  wpmBaseline: number;
  visualTracks: GraphDimension[];
  audioTracks: GraphDimension[];
  activeTracks: GraphDimension[];
  macroStates: TimelineMacroStateColumn[];
  shotChambers: TimelineShotChamber[];
  gaps: TimelineGap[];
  globalPace: TimelineGlobalPace;
}

/** Session-only reference media attached to Timeline View for live sync comparison. */
export type TimelineReferenceMedia = {
  kind: 'local';
  objectUrl: string;
  fileName: string;
  durationSec: number | null;
};
