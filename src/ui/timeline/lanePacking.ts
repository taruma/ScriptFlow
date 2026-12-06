import type {TimelineCardDensity, TimelineSubStateItem} from './types.ts';

export interface PackedTrackPlacement {
  item: TimelineSubStateItem;
  left: number;
  width: number;
  laneIndex: number;
}

export interface PackedTrackResult {
  placements: PackedTrackPlacement[];
  laneCount: number;
}

export interface PackTrackLanesOptions {
  isCamera: boolean;
  cardDensity?: TimelineCardDensity;
  macroBoundsByBeat?: ReadonlyMap<number, {startSec: number; endSec: number}>;
}

/**
 * Packs Sub-State cards or pills on a single track into non-overlapping horizontal lanes.
 * Trailing items are clamped inside their parent Macro-State boundaries so a narrow slot
 * never spills past a CUT divider into the next Macro-State's column.
 */
export function packTrackLanes(
  items: readonly TimelineSubStateItem[],
  pxPerSecond: number,
  options: PackTrackLanesOptions
): PackedTrackResult {
  if (items.length === 0) return {placements: [], laneCount: 1};

  const {isCamera, cardDensity = 'pills', macroBoundsByBeat} = options;
  const sorted = [...items].sort((a, b) =>
    a.startSec !== b.startSec
      ? a.startSec - b.startSec
      : a.macroStateIndex !== b.macroStateIndex
        ? a.macroStateIndex - b.macroStateIndex
        : a.subStateIndex - b.subStateIndex
  );

  const laneRightEdges: number[] = [];
  const placements: PackedTrackPlacement[] = [];
  const minW = isCamera
    ? cardDensity === 'pills'
      ? 24
      : 32
    : cardDensity === 'pills'
      ? 28
      : 44;

  for (const item of sorted) {
    const bounds = macroBoundsByBeat?.get(item.macroStateIndex);
    const colStartX = bounds ? bounds.startSec * pxPerSecond + 3 : 0;
    const colEndX = bounds ? bounds.endSec * pxPerSecond - 3 : Infinity;

    const rawLeft = item.startSec * pxPerSecond + 3;
    const naturalW = (item.endSec - item.startSec) * pxPerSecond - 6;

    let left = rawLeft;
    let width = Math.max(minW, naturalW);

    if (Number.isFinite(colEndX)) {
      const minFitW = Math.min(12, Math.max(4, colEndX - colStartX));
      left = Math.min(
        Math.max(rawLeft, colStartX),
        Math.max(colStartX, colEndX - minFitW)
      );
      width = Math.max(minFitW, Math.min(width, colEndX - left));
    }

    let assignedLane = -1;
    for (let lane = 0; lane < laneRightEdges.length; lane++) {
      if (laneRightEdges[lane] <= left - 3) {
        assignedLane = lane;
        break;
      }
    }
    if (assignedLane === -1) {
      assignedLane = laneRightEdges.length;
      laneRightEdges.push(0);
    }
    laneRightEdges[assignedLane] = left + width;

    placements.push({item, left, width, laneIndex: assignedLane});
  }

  return {placements, laneCount: Math.max(1, laneRightEdges.length)};
}
