import type {KeyValueStorageLike} from '../aiSettings.ts';
import type {
  TimelineCardDensity,
  TimelinePrefs,
  TimelineSpacingMode,
  TimelineZoomMode,
} from './types.ts';

export const TIMELINE_PREFS_STORAGE_PREFIX = 'auteur-timeline-prefs-v1:';
export const DEFAULT_TIMELINE_DURATION_SEC = 10;
export const DEFAULT_TIMELINE_WPM = 175;
export const DEFAULT_TIMELINE_SPACING_MODE: TimelineSpacingMode = 'audio';
export const DEFAULT_TIMELINE_CARD_DENSITY: TimelineCardDensity = 'pills';
export const DEFAULT_CAROUSEL_HEIGHT_PX = 216;
export const MIN_CAROUSEL_HEIGHT_PX = 150;
export const MAX_CAROUSEL_HEIGHT_PX = 900;
export const MAX_CAROUSEL_HEIGHT_RATIO = 0.75;
export const MIN_SCORE_CANVAS_HEIGHT_PX = 140;
export const TIMELINE_DURATION_PRESETS = [8, 10, 15, 20, 25, 30] as const;
export const TIMELINE_WPM_PRESETS = [120, 150, 180] as const;
export const TIMELINE_ZOOM_MODES: readonly TimelineZoomMode[] = ['fit', 'normal', 'detail'];

export const DEFAULT_TIMELINE_PREFS: TimelinePrefs = {
  targetDurationSec: null,
  wpmBaseline: DEFAULT_TIMELINE_WPM,
  zoomMode: 'fit',
  spacingMode: DEFAULT_TIMELINE_SPACING_MODE,
  cardDensity: DEFAULT_TIMELINE_CARD_DENSITY,
  carouselHeightPx: null,
};

function getDefaultStorage(): KeyValueStorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function resolveStorage(storage?: KeyValueStorageLike | null): KeyValueStorageLike | null {
  return storage === undefined ? getDefaultStorage() : storage;
}

function normalizeZoomMode(value: unknown): TimelineZoomMode {
  if (value === 'fit' || value === 'normal' || value === 'detail') return value;
  if (value === '1x') return 'normal';
  if (value === '1.5x' || value === '2x') return 'detail';
  return 'fit';
}

function isValidSpacingMode(value: unknown): value is TimelineSpacingMode {
  return value === 'natural' || value === 'audio' || value === 'even';
}

function isValidCardDensity(value: unknown): value is TimelineCardDensity {
  return value === 'pills' || value === 'cards';
}

export function clampCarouselHeight(px: number, containerHeightPx?: number): number {
  if (!Number.isFinite(px)) return DEFAULT_CAROUSEL_HEIGHT_PX;
  const effectiveMax =
    typeof containerHeightPx === 'number' &&
    Number.isFinite(containerHeightPx) &&
    containerHeightPx > 0
      ? Math.max(
          MIN_CAROUSEL_HEIGHT_PX,
          Math.min(
            MAX_CAROUSEL_HEIGHT_PX,
            Math.floor(containerHeightPx * MAX_CAROUSEL_HEIGHT_RATIO),
            Math.floor(containerHeightPx - MIN_SCORE_CANVAS_HEIGHT_PX)
          )
        )
      : MAX_CAROUSEL_HEIGHT_PX;
  return Math.min(effectiveMax, Math.max(MIN_CAROUSEL_HEIGHT_PX, Math.round(px)));
}

export function loadTimelinePrefs(
  scriptKey: string,
  storage?: KeyValueStorageLike | null
): TimelinePrefs {
  const store = resolveStorage(storage);
  if (!store || !scriptKey) return {...DEFAULT_TIMELINE_PREFS};

  try {
    const raw = store.getItem(`${TIMELINE_PREFS_STORAGE_PREFIX}${scriptKey}`);
    if (!raw) return {...DEFAULT_TIMELINE_PREFS};
    const parsed = JSON.parse(raw) as Partial<TimelinePrefs> | null;
    if (!parsed || typeof parsed !== 'object') return {...DEFAULT_TIMELINE_PREFS};

    const targetDurationSec =
      typeof parsed.targetDurationSec === 'number' &&
      Number.isFinite(parsed.targetDurationSec) &&
      parsed.targetDurationSec >= 0.5 &&
      parsed.targetDurationSec <= 3600
        ? Math.round(parsed.targetDurationSec * 100) / 100
        : null;

    const wpmBaseline =
      typeof parsed.wpmBaseline === 'number' &&
      Number.isFinite(parsed.wpmBaseline) &&
      parsed.wpmBaseline >= 60 &&
      parsed.wpmBaseline <= 320
        ? Math.round(parsed.wpmBaseline)
        : DEFAULT_TIMELINE_WPM;

    const zoomMode = normalizeZoomMode(parsed.zoomMode);
    const spacingMode = isValidSpacingMode(parsed.spacingMode)
      ? parsed.spacingMode
      : DEFAULT_TIMELINE_SPACING_MODE;
    const cardDensity = isValidCardDensity(parsed.cardDensity)
      ? parsed.cardDensity
      : DEFAULT_TIMELINE_CARD_DENSITY;
    const carouselHeightPx =
      typeof parsed.carouselHeightPx === 'number'
        ? clampCarouselHeight(parsed.carouselHeightPx)
        : null;

    return {
      targetDurationSec,
      wpmBaseline,
      zoomMode,
      spacingMode,
      cardDensity,
      carouselHeightPx,
    };
  } catch {
    return {...DEFAULT_TIMELINE_PREFS};
  }
}

export function saveTimelinePrefs(
  scriptKey: string,
  prefs: TimelinePrefs,
  storage?: KeyValueStorageLike | null
): void {
  const store = resolveStorage(storage);
  if (!store || !scriptKey) return;

  try {
    store.setItem(`${TIMELINE_PREFS_STORAGE_PREFIX}${scriptKey}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}
