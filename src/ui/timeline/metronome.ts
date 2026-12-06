import type {
  TimelineMetronomeMode,
  TimelineMetronomeSettings,
  TimelineMetronomeTone,
} from './types.ts';

export const DEFAULT_TIMELINE_METRONOME: TimelineMetronomeSettings = {
  mode: 'off',
  tone: 'wood',
  volume: 0.6,
  cueOnStateChange: false,
};

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Returns the discrete metronome tick index for a given playback time and cadence.
 * - `'1s'`: 1 tick per second (`0s, 1s, 2s...`)
 * - `'4/4'`: 120 BPM quarter-note pulse (`0.0s, 0.5s, 1.0s...`, beat 1 accented every 4 beats)
 */
export function getMetronomeStepIndex(
  timeSec: number,
  mode: Exclude<TimelineMetronomeMode, 'off'>
): number {
  const safe = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
  return mode === '1s' ? Math.floor(safe + 1e-4) : Math.floor(safe * 2 + 1e-4);
}

/**
 * Synthesizes a customizable pacing click (`wood` | `click` | `soft`) via Web Audio API.
 * Safe no-op in non-browser or headless test environments.
 */
export function playMetronomeClick(
  accent: boolean,
  options?: {tone?: TimelineMetronomeTone; volume?: number}
): void {
  const volume = Math.min(1, Math.max(0, options?.volume ?? DEFAULT_TIMELINE_METRONOME.volume));
  if (volume <= 0.005) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const tone = options?.tone ?? DEFAULT_TIMELINE_METRONOME.tone;
  const profile =
    tone === 'click'
      ? {type: 'sine' as const, accentHz: 1450, beatHz: 1020, decaySec: 0.018}
      : tone === 'soft'
        ? {type: 'sine' as const, accentHz: 520, beatHz: 380, decaySec: 0.038}
        : {type: 'triangle' as const, accentHz: 980, beatHz: 720, decaySec: 0.026};

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const basePeak = accent ? 0.22 : 0.13;
    const peakGain = Math.max(0.002, basePeak * volume);

    osc.type = profile.type;
    osc.frequency.setValueAtTime(accent ? profile.accentHz : profile.beatHz, now);

    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + profile.decaySec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + profile.decaySec + 0.006);
  } catch {
    // Ignore audio synthesis errors on locked/restricted contexts
  }
}

/**
 * Synthesizes a soft low-register chime when the playhead crosses into a new Macro-State
 * (`isCut` rises slightly so camera cuts stand out audibly during script read-throughs).
 */
export function playStateCueChime(
  isCut: boolean,
  options?: {tone?: TimelineMetronomeTone; volume?: number}
): void {
  const volume = Math.min(1, Math.max(0, options?.volume ?? DEFAULT_TIMELINE_METRONOME.volume));
  if (volume <= 0.005) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const tone = options?.tone ?? DEFAULT_TIMELINE_METRONOME.tone;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = tone === 'wood' ? 'triangle' : 'sine';
    if (isCut) {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.032);
    } else {
      osc.frequency.setValueAtTime(540, now);
    }

    const peakGain = Math.max(0.002, 0.14 * volume);
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.062);
  } catch {
    // Ignore audio synthesis errors on locked/restricted contexts
  }
}
