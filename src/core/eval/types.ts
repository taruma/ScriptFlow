export type EvalPresetId = 'cinema_v1';

export type EvalQuestionType = 'noul' | 'choice' | 'score';

export type EvalCategory =
  | 'score'
  | 'choice'
  | 'gate'
  | 'aesthetic'
  | 'logic'
  | 'consistency'
  | 'CAM'
  | 'ACT'
  | 'AUDIO'
  | 'OTHER'
  | 'LINK'
  | 'custom';

export type EvalMatrixColumn = 'CAM' | 'ACT' | 'AUDIO' | 'OTHER' | 'LINK';

export type EvalNoulBand = 'pass' | 'partial' | 'fail';

export type EvalMuteReason = 'audio_muted' | 'user_muted';

export interface EvalNoulQuestionSpec {
  type: 'noul';
  instructions: string;
  criteria: {
    true_description: string;
    false_description: string;
  };
}

export interface EvalChoiceQuestionSpec {
  type: 'choice';
  instructions: string;
  criteria: Record<string, string>;
}

export interface EvalScoreQuestionSpec {
  type: 'score';
  instructions: string;
  criteria: string[];
}

export type EvalQuestionSpec =
  | EvalNoulQuestionSpec
  | EvalChoiceQuestionSpec
  | EvalScoreQuestionSpec;

export interface EvalQuestionMeta {
  key: string;
  category: EvalCategory;
  label: string;
  macroStateId?: string;
  momentNumber?: number;
  subStateId?: string;
  subtype?: string;
  isAudio: boolean;
  isCustom: boolean;
  customId?: string;
  muted: boolean;
  muteReason?: EvalMuteReason;
}

export interface EvalCustomQuestion {
  id: string;
  label: string;
  type: EvalQuestionType;
  instructions: string;
  trueDescription?: string;
  falseDescription?: string;
  choiceCriteria?: Record<string, string>;
  scoreCriteria?: string[];
  momentNumber?: number;
  enabled: boolean;
}

export type EvalEligibilityStatus = 'eligible' | 'empty' | 'audio_only';

export interface EvalEligibilityResult {
  status: EvalEligibilityStatus;
  reason?: string;
  beatCount: number;
  visualSubStateCount: number;
  audioSubStateCount: number;
}

export type EvalCameraTransition =
  | 'ESTABLISH'
  | 'CUT'
  | 'HOLD'
  | 'RECALL'
  | 'MONTAGE'
  | 'NONE';

export interface EvalMidLineCamera {
  subStateId: string;
  slot: string | null;
  cameraLabel: string;
  resolvedFraming: string;
}

export interface ResolvedMomentCamera {
  momentNumber: number;
  macroStateId: string;
  slot: string | null;
  cameraLabel: string;
  transition: EvalCameraTransition;
  resolvedFraming: string;
  plainEnglishCameraLine: string;
  midLineCameras: EvalMidLineCamera[];
}

export interface EvalCompileOptions {
  muteAudio?: boolean;
  mutedQuestionKeys?: readonly string[];
  customQuestions?: readonly EvalCustomQuestion[];
}

export interface CompiledEvalItem {
  key: string;
  question: EvalQuestionSpec;
  meta: EvalQuestionMeta;
}

export interface CompiledCinemaEval {
  presetId: EvalPresetId;
  eligibility: EvalEligibilityResult;
  plainEnglishSpec: string;
  resolvedCameras: ResolvedMomentCamera[];
  items: CompiledEvalItem[];
  activeQuestions: Record<string, EvalQuestionSpec>;
  totalCompiledCount: number;
  activeCount: number;
  mutedCount: number;
  hasDialogue: boolean;
  hasFoley: boolean;
  hasScore: boolean;
}

export type EvalAnswer =
  | {
      type: 'noul';
      noul: number;
      confidence: number;
    }
  | {
      type: 'choice';
      choice: string;
      confidence: number;
      probabilities?: Record<string, number>;
    }
  | {
      type: 'score';
      score: number;
      confidence: number;
      probabilities?: number[];
    };

export interface EvalScorecardResult {
  key: string;
  label: string;
  instructions: string;
  criteria: string[];
  score: number;
  maxScore: number;
  confidence: number;
  probabilities?: number[];
}

export interface EvalFailureModeResult {
  key: string;
  label: string;
  instructions: string;
  choice: string;
  choiceDescription: string;
  confidence: number;
  criteria: Record<string, string>;
  probabilities?: Record<string, number>;
}

export interface EvalSceneMatchResult {
  key: string;
  label: string;
  instructions: string;
  trueDescription: string;
  falseDescription: string;
  noul: number;
  confidence: number;
  band: EvalNoulBand;
}

export interface EvalCheckedNoulItem {
  key: string;
  category: EvalCategory;
  label: string;
  macroStateId?: string;
  momentNumber?: number;
  subStateId?: string;
  subtype?: string;
  isAudio: boolean;
  isCustom: boolean;
  instructions: string;
  trueDescription: string;
  falseDescription: string;
  muted: boolean;
  muteReason?: EvalMuteReason;
  noul: number | null;
  confidence: number | null;
  band: EvalNoulBand | null;
}

export interface EvalMomentCell {
  column: EvalMatrixColumn;
  totalCount: number;
  activeCount: number;
  mutedCount: number;
  avgNoul: number | null;
  minNoul: number | null;
  band: EvalNoulBand | null;
  itemKeys: string[];
}

export interface EvalMomentRow {
  momentNumber: number;
  macroStateId: string;
  cameraLabel: string;
  transition: EvalCameraTransition;
  framingSummary: string;
  cells: Record<EvalMatrixColumn, EvalMomentCell>;
  overallAvgNoul: number | null;
  overallBand: EvalNoulBand | null;
  items: EvalCheckedNoulItem[];
}

export interface EvalCustomResult {
  key: string;
  customId: string;
  label: string;
  type: EvalQuestionType;
  momentNumber?: number;
  instructions: string;
  answer: EvalAnswer | null;
}

export interface EvalReportCounts {
  totalActiveNoul: number;
  passed: number;
  partial: number;
  failed: number;
  muted: number;
  passRate: number | null;
}

export interface EvalRunReport {
  presetId: EvalPresetId;
  muteAudio: boolean;
  plainEnglishSpec: string;
  scorecards: EvalScorecardResult[];
  primaryFailureMode: EvalFailureModeResult | null;
  sceneMatch?: EvalSceneMatchResult | null;
  stagingItems: EvalCheckedNoulItem[];
  consistencyItems: EvalCheckedNoulItem[];
  momentRows: EvalMomentRow[];
  customResults: EvalCustomResult[];
  categoryAverages: Partial<Record<EvalCategory, number | null>>;
  counts: EvalReportCounts;
  allItemsByKey: Record<string, EvalCheckedNoulItem>;
}

export interface EvalDeltaSummary {
  baselineLabel: string;
  passRateDelta: number | null;
  sceneMatchDelta?: number | null;
  scoreDeltas: Record<string, number>;
  itemDeltas: Record<string, number>;
  cellDeltas: Record<string, number>;
}

export type EvalTrackGroup = 'core' | 'tag' | 'link';

export interface EvalResolvedTrackMeta {
  trackId: string;
  label: string;
  group: EvalTrackGroup;
  tagKey?: string;
}

export interface EvalDynamicTrack {
  trackId: string;
  label: string;
  group: EvalTrackGroup;
  tagKey?: string;
  totalCount: number;
  activeCount: number;
  mutedCount: number;
  passed: number;
  partial: number;
  failed: number;
  avgNoul: number | null;
  minNoul: number | null;
  maxNoul: number | null;
  stdDev: number | null;
  passRate: number | null;
  deltaAvgNoul: number | null;
}

export interface EvalTrackMomentCell {
  trackId: string;
  momentNumber: number;
  items: EvalCheckedNoulItem[];
  totalCount: number;
  activeCount: number;
  mutedCount: number;
  avgNoul: number | null;
  minNoul: number | null;
  maxNoul: number | null;
  band: EvalNoulBand | null;
  deltaAvgNoul: number | null;
  hasBimodalSplit: boolean;
}

export interface EvalTemporalMomentPoint {
  momentNumber: number;
  macroStateId: string;
  cameraLabel: string;
  transition: EvalCameraTransition;
  activeCount: number;
  passed: number;
  partial: number;
  failed: number;
  avgNoul: number | null;
  minNoul: number | null;
  band: EvalNoulBand | null;
  deltaAvgNoul: number | null;
  baselineAvgNoul: number | null;
}

export interface EvalTemporalSummary {
  moments: EvalTemporalMomentPoint[];
  earlyAvg: number | null;
  lateAvg: number | null;
  driftDelta: number | null;
  slopePerMoment: number | null;
}

export type EvalStagingGroupId = 'aesthetic' | 'logic' | 'consistency';

export interface EvalStagingGroupSummary {
  id: EvalStagingGroupId;
  items: EvalCheckedNoulItem[];
  totalCount: number;
  activeCount: number;
  mutedCount: number;
  passed: number;
  partial: number;
  failed: number;
  avgNoul: number | null;
  minNoul: number | null;
  deltaAvgNoul: number | null;
}

export interface EvalDistributionSummary {
  totalActive: number;
  passed: number;
  partial: number;
  failed: number;
  muted: number;
  meanNoul: number | null;
  stdDevNoul: number | null;
  meanModelConfidence: number | null;
  bimodalCellCount: number;
  histogramBins: number[];
}

export interface EvalTelemetryModel {
  tracks: EvalDynamicTrack[];
  cellsByKey: Record<string, EvalTrackMomentCell>;
  stagingGroups: EvalStagingGroupSummary[];
  temporal: EvalTemporalSummary;
  distribution: EvalDistributionSummary;
}
