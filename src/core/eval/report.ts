import type {
  CompiledCinemaEval,
  EvalAnswer,
  EvalCategory,
  EvalCheckedNoulItem,
  EvalCustomResult,
  EvalDeltaSummary,
  EvalFailureModeResult,
  EvalMatrixColumn,
  EvalMomentCell,
  EvalMomentRow,
  EvalNoulBand,
  EvalRunReport,
  EvalSceneMatchResult,
  EvalScorecardResult,
} from './types.ts';

const MATRIX_COLUMNS: readonly EvalMatrixColumn[] = ['CAM', 'ACT', 'AUDIO', 'OTHER', 'LINK'];

export function classifyNoulProbability(probability: number): EvalNoulBand {
  if (probability >= 0.7) return 'pass';
  if (probability >= 0.4) return 'partial';
  return 'fail';
}

function avgNumbers(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Number((sum / values.length).toFixed(4));
}

function roundDelta(val: number): number {
  return Number(val.toFixed(4));
}

function emptyMatrixCell(column: EvalMatrixColumn): EvalMomentCell {
  return {
    column,
    totalCount: 0,
    activeCount: 0,
    mutedCount: 0,
    avgNoul: null,
    minNoul: null,
    band: null,
    itemKeys: [],
  };
}

export function buildEvalReport(
  compiled: CompiledCinemaEval,
  answers: Readonly<Record<string, EvalAnswer>>,
  options: {muteAudio?: boolean} = {}
): EvalRunReport {
  const scorecards: EvalScorecardResult[] = [];
  let primaryFailureMode: EvalFailureModeResult | null = null;
  let sceneMatch: EvalSceneMatchResult | null = null;
  const stagingItems: EvalCheckedNoulItem[] = [];
  const consistencyItems: EvalCheckedNoulItem[] = [];
  const customResults: EvalCustomResult[] = [];
  const allItemsByKey: Record<string, EvalCheckedNoulItem> = {};

  const momentItemsByNumber = new Map<number, EvalCheckedNoulItem[]>();
  const categoryValues = new Map<EvalCategory, number[]>();

  let passed = 0;
  let partial = 0;
  let failed = 0;
  let mutedCount = 0;
  let totalActiveNoul = 0;

  for (const item of compiled.items) {
    const {key, question, meta} = item;
    const ans = answers[key];

    if (meta.isCustom) {
      if (!meta.muted) {
        customResults.push({
          key,
          customId: meta.customId ?? key,
          label: meta.label,
          type: question.type,
          ...(meta.momentNumber !== undefined ? {momentNumber: meta.momentNumber} : {}),
          instructions: question.instructions,
          answer: ans ?? null,
        });
      }
      continue;
    }

    if (question.type === 'score' && meta.category === 'score') {
      if (ans && ans.type === 'score') {
        scorecards.push({
          key,
          label: meta.label,
          instructions: question.instructions,
          criteria: question.criteria,
          score: ans.score,
          maxScore: Math.max(1, question.criteria.length - 1),
          confidence: ans.confidence,
          ...(ans.probabilities ? {probabilities: ans.probabilities} : {}),
        });
      }
      continue;
    }

    if (question.type === 'choice' && meta.category === 'choice') {
      if (ans && ans.type === 'choice') {
        primaryFailureMode = {
          key,
          label: meta.label,
          instructions: question.instructions,
          choice: ans.choice,
          choiceDescription: question.criteria[ans.choice] ?? ans.choice,
          confidence: ans.confidence,
          criteria: question.criteria,
          ...(ans.probabilities ? {probabilities: ans.probabilities} : {}),
        };
      }
      continue;
    }

    if (question.type === 'noul' && meta.category === 'gate') {
      if (!meta.muted && ans && ans.type === 'noul') {
        sceneMatch = {
          key,
          label: meta.label,
          instructions: question.instructions,
          trueDescription: question.criteria.true_description,
          falseDescription: question.criteria.false_description,
          noul: ans.noul,
          confidence: ans.confidence,
          band: classifyNoulProbability(ans.noul),
        };
      }
      continue;
    }

    if (question.type === 'noul') {
      const noulVal = !meta.muted && ans && ans.type === 'noul' ? ans.noul : null;
      const confVal = !meta.muted && ans && ans.type === 'noul' ? ans.confidence : null;
      const band = noulVal !== null ? classifyNoulProbability(noulVal) : null;

      if (meta.muted) {
        mutedCount += 1;
      } else if (noulVal !== null && band !== null) {
        totalActiveNoul += 1;
        if (band === 'pass') passed += 1;
        else if (band === 'partial') partial += 1;
        else failed += 1;

        const bucket = categoryValues.get(meta.category) ?? [];
        bucket.push(noulVal);
        categoryValues.set(meta.category, bucket);
      }

      const checked: EvalCheckedNoulItem = {
        key,
        category: meta.category,
        label: meta.label,
        ...(meta.macroStateId !== undefined ? {macroStateId: meta.macroStateId} : {}),
        ...(meta.momentNumber !== undefined ? {momentNumber: meta.momentNumber} : {}),
        ...(meta.subStateId !== undefined ? {subStateId: meta.subStateId} : {}),
        ...(meta.subtype !== undefined ? {subtype: meta.subtype} : {}),
        isAudio: meta.isAudio,
        isCustom: false,
        instructions: question.instructions,
        trueDescription: question.criteria.true_description,
        falseDescription: question.criteria.false_description,
        muted: meta.muted,
        ...(meta.muteReason ? {muteReason: meta.muteReason} : {}),
        noul: noulVal,
        confidence: confVal,
        band,
      };

      allItemsByKey[key] = checked;

      if (meta.category === 'aesthetic' || meta.category === 'logic') {
        stagingItems.push(checked);
      } else if (meta.category === 'consistency') {
        consistencyItems.push(checked);
      } else if (meta.momentNumber !== undefined) {
        const list = momentItemsByNumber.get(meta.momentNumber) ?? [];
        list.push(checked);
        momentItemsByNumber.set(meta.momentNumber, list);
      }
    }
  }

  const momentRows: EvalMomentRow[] = compiled.resolvedCameras.map((cam) => {
    const rowItems = momentItemsByNumber.get(cam.momentNumber) ?? [];
    const cells: Record<EvalMatrixColumn, EvalMomentCell> = {
      CAM: emptyMatrixCell('CAM'),
      ACT: emptyMatrixCell('ACT'),
      AUDIO: emptyMatrixCell('AUDIO'),
      OTHER: emptyMatrixCell('OTHER'),
      LINK: emptyMatrixCell('LINK'),
    };

    for (const col of MATRIX_COLUMNS) {
      const colItems = rowItems.filter((it) => it.category === col);
      const activeProbs = colItems
        .filter((it) => !it.muted && it.noul !== null)
        .map((it) => it.noul as number);
      const colMutedCount = colItems.filter((it) => it.muted).length;
      const avg = avgNumbers(activeProbs);
      const min = activeProbs.length > 0 ? Math.min(...activeProbs) : null;
      cells[col] = {
        column: col,
        totalCount: colItems.length,
        activeCount: activeProbs.length,
        mutedCount: colMutedCount,
        avgNoul: avg,
        minNoul: min,
        band: avg !== null ? classifyNoulProbability(avg) : null,
        itemKeys: colItems.map((it) => it.key),
      };
    }

    const rowActiveProbs = rowItems
      .filter((it) => !it.muted && it.noul !== null)
      .map((it) => it.noul as number);
    const overallAvgNoul = avgNumbers(rowActiveProbs);

    return {
      momentNumber: cam.momentNumber,
      macroStateId: cam.macroStateId,
      cameraLabel: cam.cameraLabel,
      transition: cam.transition,
      framingSummary: cam.resolvedFraming,
      cells,
      overallAvgNoul,
      overallBand: overallAvgNoul !== null ? classifyNoulProbability(overallAvgNoul) : null,
      items: rowItems,
    };
  });

  const categoryAverages: Partial<Record<EvalCategory, number | null>> = {};
  for (const [cat, vals] of categoryValues.entries()) {
    categoryAverages[cat] = avgNumbers(vals);
  }

  const passRate =
    totalActiveNoul > 0 ? Number((passed / totalActiveNoul).toFixed(4)) : null;

  return {
    presetId: compiled.presetId,
    muteAudio: options.muteAudio ?? false,
    plainEnglishSpec: compiled.plainEnglishSpec,
    scorecards,
    primaryFailureMode,
    sceneMatch,
    stagingItems,
    consistencyItems,
    momentRows,
    customResults,
    categoryAverages,
    counts: {
      totalActiveNoul,
      passed,
      partial,
      failed,
      muted: mutedCount,
      passRate,
    },
    allItemsByKey,
  };
}

export function computeEvalBaselineDelta(
  current: EvalRunReport,
  baseline: EvalRunReport,
  baselineLabel: string
): EvalDeltaSummary {
  const scoreDeltas: Record<string, number> = {};
  const baselineScores = new Map(baseline.scorecards.map((s) => [s.key, s.score]));
  for (const sc of current.scorecards) {
    const prev = baselineScores.get(sc.key);
    if (prev !== undefined) {
      scoreDeltas[sc.key] = roundDelta(sc.score - prev);
    }
  }

  const itemDeltas: Record<string, number> = {};
  for (const [key, item] of Object.entries(current.allItemsByKey)) {
    const prev = baseline.allItemsByKey[key];
    if (item.noul !== null && prev && prev.noul !== null) {
      itemDeltas[key] = roundDelta(item.noul - prev.noul);
    }
  }

  const cellDeltas: Record<string, number> = {};
  const baseRowsByMoment = new Map(baseline.momentRows.map((r) => [r.momentNumber, r]));
  for (const row of current.momentRows) {
    const prevRow = baseRowsByMoment.get(row.momentNumber);
    if (!prevRow) continue;
    for (const col of MATRIX_COLUMNS) {
      const curAvg = row.cells[col].avgNoul;
      const prevAvg = prevRow.cells[col].avgNoul;
      if (curAvg !== null && prevAvg !== null) {
        cellDeltas[`${row.momentNumber}:${col}`] = roundDelta(curAvg - prevAvg);
      }
    }
  }

  const passRateDelta =
    current.counts.passRate !== null && baseline.counts.passRate !== null
      ? roundDelta(current.counts.passRate - baseline.counts.passRate)
      : null;

  const sceneMatchDelta =
    current.sceneMatch && baseline.sceneMatch
      ? roundDelta(current.sceneMatch.noul - baseline.sceneMatch.noul)
      : null;

  return {
    baselineLabel,
    passRateDelta,
    sceneMatchDelta,
    scoreDeltas,
    itemDeltas,
    cellDeltas,
  };
}
