const SOUND_PREF_KEY = 'rongdhonu_admin_order_sound_v1';

export function isOrderSoundAlertEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(SOUND_PREF_KEY);
    if (val === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setOrderSoundAlertEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {}
}

/**
 * Plays a crisp, pleasant two-tone notification chime using Web Audio API.
 * Safe in headless/SSR/autoplay-restricted environments (never throws).
 */
export function playNewOrderChime(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 784, start: 0, duration: 0.16 },     // G5
      { freq: 1046.5, start: 0.14, duration: 0.28 }, // C6
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    setTimeout(() => {
      try {
        void ctx.close().catch(() => {});
      } catch {}
    }, 650);

    return true;
  } catch {
    return false;
  }
}
