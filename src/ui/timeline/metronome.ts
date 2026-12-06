import type {TimelineMetronomeMode} from './types.ts';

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
 * Synthesizes a clean 28ms woodblock-style metronome click via Web Audio API.
 * Safe no-op in non-browser or headless test environments.
 */
export function playMetronomeClick(accent: boolean): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = accent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(accent ? 1100 : 780, now);

    gain.gain.setValueAtTime(accent ? 0.14 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.032);
  } catch {
    // Ignore audio synthesis errors on locked/restricted contexts
  }
}
