export const DEFAULT_EVAL_SIDEBAR_WIDTH = 390;
export const MIN_EVAL_SIDEBAR_WIDTH = 310;
export const MAX_EVAL_SIDEBAR_WIDTH = 680;
export const MIN_EVAL_RIGHT_PANE_WIDTH = 360;

export const DEFAULT_EVAL_VIDEO_HEIGHT = 200;
export const MIN_EVAL_VIDEO_HEIGHT = 128;
export const MAX_EVAL_VIDEO_HEIGHT = 460;
export const MIN_EVAL_BOTTOM_PANE_HEIGHT = 180;

export const EVAL_LAYOUT_KEYBOARD_STEP = 16;
export const EVAL_LAYOUT_KEYBOARD_LARGE_STEP = 36;

export interface EvalLayoutState {
  sidebarWidth: number;
  videoHeight: number;
}

const EVAL_LAYOUT_STORAGE_KEY = 'auteur-eval-layout-v1';

export function clampEvalSidebarWidth(value: number, viewportWidthPx?: number): number {
  if (!Number.isFinite(value)) return DEFAULT_EVAL_SIDEBAR_WIDTH;
  const viewportCap =
    typeof viewportWidthPx === 'number' && Number.isFinite(viewportWidthPx) && viewportWidthPx > 0
      ? Math.max(MIN_EVAL_SIDEBAR_WIDTH, viewportWidthPx - MIN_EVAL_RIGHT_PANE_WIDTH)
      : MAX_EVAL_SIDEBAR_WIDTH;
  const maxWidth = Math.min(MAX_EVAL_SIDEBAR_WIDTH, viewportCap);
  return Math.round(Math.max(MIN_EVAL_SIDEBAR_WIDTH, Math.min(maxWidth, value)));
}

export function clampEvalVideoHeight(value: number, sidebarHeightPx?: number): number {
  if (!Number.isFinite(value)) return DEFAULT_EVAL_VIDEO_HEIGHT;
  // Reserve room for header (~62px) and minimum scrollable controls pane below
  const containerCap =
    typeof sidebarHeightPx === 'number' && Number.isFinite(sidebarHeightPx) && sidebarHeightPx > 0
      ? Math.max(MIN_EVAL_VIDEO_HEIGHT, sidebarHeightPx - 68 - MIN_EVAL_BOTTOM_PANE_HEIGHT)
      : MAX_EVAL_VIDEO_HEIGHT;
  const maxHeight = Math.min(MAX_EVAL_VIDEO_HEIGHT, containerCap);
  return Math.round(Math.max(MIN_EVAL_VIDEO_HEIGHT, Math.min(maxHeight, value)));
}

export function loadStoredEvalLayout(): EvalLayoutState {
  const defaults: EvalLayoutState = {
    sidebarWidth: DEFAULT_EVAL_SIDEBAR_WIDTH,
    videoHeight: DEFAULT_EVAL_VIDEO_HEIGHT,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(EVAL_LAYOUT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<EvalLayoutState>;
    return {
      sidebarWidth: clampEvalSidebarWidth(
        typeof parsed.sidebarWidth === 'number' ? parsed.sidebarWidth : DEFAULT_EVAL_SIDEBAR_WIDTH
      ),
      videoHeight: clampEvalVideoHeight(
        typeof parsed.videoHeight === 'number' ? parsed.videoHeight : DEFAULT_EVAL_VIDEO_HEIGHT
      ),
    };
  } catch {
    return defaults;
  }
}

export function saveStoredEvalLayout(layout: EvalLayoutState): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: EvalLayoutState = {
      sidebarWidth: clampEvalSidebarWidth(layout.sidebarWidth),
      videoHeight: clampEvalVideoHeight(layout.videoHeight),
    };
    if (
      normalized.sidebarWidth === DEFAULT_EVAL_SIDEBAR_WIDTH &&
      normalized.videoHeight === DEFAULT_EVAL_VIDEO_HEIGHT
    ) {
      window.localStorage.removeItem(EVAL_LAYOUT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(EVAL_LAYOUT_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}
