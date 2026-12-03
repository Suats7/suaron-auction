type SoundEffect = 'bid' | 'pass' | 'sold' | 'finish' | 'error';

class SoundEffects {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  play(effect: SoundEffect): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playTone = (
      freq: number,
      duration: number,
      type: OscillatorType,
      delay = 0,
      gainPeak = 0.08
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration);
    };

    switch (effect) {
      case 'bid':
        playTone(520, 0.09, 'triangle', 0, 0.07);
        playTone(720, 0.11, 'triangle', 0.06, 0.07);
        break;
      case 'pass':
        playTone(310, 0.12, 'sine', 0, 0.06);
        playTone(220, 0.14, 'sine', 0.07, 0.05);
        break;
      case 'sold':
        playTone(440, 0.12, 'triangle', 0, 0.08);
        playTone(554.37, 0.14, 'triangle', 0.07, 0.08);
        playTone(659.25, 0.24, 'triangle', 0.14, 0.09);
        break;
      case 'finish':
        playTone(523.25, 0.16, 'triangle', 0, 0.08);
        playTone(659.25, 0.16, 'triangle', 0.1, 0.08);
        playTone(783.99, 0.2, 'triangle', 0.2, 0.09);
        playTone(1046.5, 0.35, 'triangle', 0.32, 0.09);
        break;
      case 'error':
        playTone(180, 0.16, 'sawtooth', 0, 0.05);
        break;
    }
  }
}

export const soundFx = new SoundEffects();
