import { useEffect, useState } from 'react';

export const BOOT_MIN_DURATION_MS = 2400;
export const BOOT_PROGRESS_DURATION_MS = BOOT_MIN_DURATION_MS - 180; // 2220ms
export const RELOAD_COMPLETED_AT_KEY = 'fikralab.boot.reloadCompletedAt';
export const BOOT_SOUND_MUTED_KEY = 'fikralab.boot.soundMuted';
export const RELOAD_REQUEST_EVENT = 'fikralab:request-desktop-reload';

type BootSoundPhase = 'start' | 'stage' | 'complete';

let sharedAudioCtx: AudioContext | null = null;
let listenersInstalled = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function isBootSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(BOOT_SOUND_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setBootSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOOT_SOUND_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage failures
  }
}

export function unlockBootAudio(): void {
  if (isBootSoundMuted()) return;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function installBootAudioUnlockListeners(): () => void {
  if (typeof window === 'undefined' || listenersInstalled) {
    return () => {};
  }
  listenersInstalled = true;
  const handleUnlock = () => {
    unlockBootAudio();
  };
  window.addEventListener('pointerdown', handleUnlock, { passive: true });
  window.addEventListener('keydown', handleUnlock, { passive: true });
  return () => {
    window.removeEventListener('pointerdown', handleUnlock);
    window.removeEventListener('keydown', handleUnlock);
    listenersInstalled = false;
  };
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startAt: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine'
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startAt);
  osc.stop(startAt + durationSec + 0.02);
}

function scheduleNoiseShimmer(ctx: AudioContext, startAt: number, durationSec = 0.34): void {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    data[i] = (Math.random() * 2 - 1) * 0.45;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(3.2, startAt);
  filter.frequency.setValueAtTime(1600, startAt);
  filter.frequency.exponentialRampToValueAtTime(3600, startAt + durationSec);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(0.032, startAt + 0.045);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  source.start(startAt);
  source.stop(startAt + durationSec + 0.02);
}

export function playBootSound(phase: BootSoundPhase): void {
  if (typeof window === 'undefined' || isBootSoundMuted()) return;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  const trigger = () => {
    const now = ctx.currentTime;
    if (phase === 'start') {
      // Soft bandpass-filtered noise shimmer (1600Hz -> 3600Hz, 0.34s)
      scheduleNoiseShimmer(ctx, now, 0.34);
      // Ascending glassy notes: C5 -> E5 -> G5 -> D6 spaced 65ms apart
      const notes = [523.25, 659.25, 783.99, 1174.66];
      notes.forEach((freq, idx) => {
        scheduleTone(ctx, freq, now + idx * 0.065, 0.28, 0.036, 'sine');
      });
      return;
    }

    if (phase === 'stage') {
      // Soft sine chime at 783.99Hz (G5)
      scheduleTone(ctx, 783.99, now, 0.34, 0.034, 'sine');
      return;
    }

    if (phase === 'complete') {
      // Crisp chord resolve: E5 (659.25) + B5 (987.77) + E6 (1318.51)
      const chord = [659.25, 987.77, 1318.51];
      chord.forEach((freq, idx) => {
        scheduleTone(ctx, freq, now + idx * 0.016, 0.52, 0.032, 'sine');
      });
    }
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          trigger();
        }
      })
      .catch(() => {});
    return;
  }

  if (ctx.state === 'running') {
    trigger();
  }
}

export function markReloadCompleted(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(RELOAD_COMPLETED_AT_KEY, String(Date.now()));
  } catch {
    // ignore storage failures
  }
}

export function wasRecentlyReloaded(maxAgeMs = 6000): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(RELOAD_COMPLETED_AT_KEY);
    if (!raw) return false;
    window.sessionStorage.removeItem(RELOAD_COMPLETED_AT_KEY);
    const ts = Number(raw);
    if (!Number.isFinite(ts) || ts <= 0) return false;
    const elapsed = Date.now() - ts;
    return elapsed >= 0 && elapsed <= maxAgeMs;
  } catch {
    return false;
  }
}

export function triggerDesktopReload(): void {
  if (typeof window === 'undefined') return;
  unlockBootAudio();
  window.dispatchEvent(new CustomEvent(RELOAD_REQUEST_EVENT));
}

export function useSmoothReloadProgress(active: boolean, reducedMotion = false): number {
  const [progress, setProgress] = useState<number>(() => (active ? 4 : 0));

  useEffect(() => {
    if (!active) {
      setProgress(0);
      return;
    }

    if (reducedMotion) {
      setProgress(100);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();
    setProgress(4);

    const tick = (now: number) => {
      const rawT = Math.min(1, Math.max(0, (now - startTime) / BOOT_PROGRESS_DURATION_MS));
      const eased =
        rawT < 0.5
          ? 16 * rawT * rawT * rawT * rawT * rawT
          : 1 - Math.pow(-2 * rawT + 2, 5) / 2;
      const nextPct = Math.min(100, Math.max(4, Math.round(4 + eased * 96)));
      setProgress(nextPct);

      if (rawT < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [active, reducedMotion]);

  return progress;
}
