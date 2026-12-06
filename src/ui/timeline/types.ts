import type {CameraTransitionKind, SubStateKind} from '../../core/index.ts';
import type {GraphDimension} from '../canvas/index.ts';

export type TimelineClockMode = 'unscripted' | 'anchored' | 'timecoded';

export type TimelineTimeSource = 'explicit' | 'interpolated' | 'assumed' | 'scaled';

export type TimelinePaceLevel = 'comfortable' | 'brisk' | 'tight';

export type TimelineZoomMode = 'fit' | '1x' | '1.5x' | '2x';

export interface TimelinePrefs {
  /** User-adjusted target duration in seconds (`null` uses scripted or default 10s) */
  targetDurationSec: number | null;
  /** Baseline speaking pace in words per minute */
  wpmBaseline: number;
  /** Horizontal timeline zoom posture */
  zoomMode: TimelineZoomMode;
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
  /** Seconds spilling past the parent Macro-State's right boundary */
  overhangSec: number;
  paceLevel: TimelinePaceLevel;
}

export interface TimelineSubStateItem {
  id: string;
  macroStateIndex: number;
  subStateIndex: number;
  dimension: GraphDimension;
  kind: SubStateKind;
  tag?: string;
  /** Short badge label (e.g. `CAM 01`, `ACT`, `Miller`) */
  displayLabel: string;
  /** Formatted 1-2 line card body */
  previewText: string;
  /** Full formatted text for Cue Card Carousel */
  fullText: string;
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
  activeSubStateId: string | null;
}

export interface TimelineGlobalPace {
  level: TimelinePaceLevel;
  totalWords: number;
  avgSecondsPerShot: number;
  cutCount: number;
  tightDialogueCount: number;
  briskDialogueCount: number;
}

export interface TimelineModel {
  clockMode: TimelineClockMode;
  scriptedDurationSec: number | null;
  totalDurationSec: number;
  isScaledFromScript: boolean;
  wpmBaseline: number;
  activeTracks: GraphDimension[];
  macroStates: TimelineMacroStateColumn[];
  shotChambers: TimelineShotChamber[];
  gaps: TimelineGap[];
  globalPace: TimelineGlobalPace;
}
