/**
 * 8-Bit Retro Sound Synthesizer using Web Audio API
 */

class RetroSynth {
  private ctx: AudioContext | null = null;
  private soundEnabled: boolean = true;

  private init() {
    if (!this.ctx) {
      // @ts-ignore
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    // Resume context if suspended (browser security autoplays)
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setMute(mute: boolean) {
    this.soundEnabled = !mute;
    if (!mute) {
      this.init();
    }
  }

  public isMuted(): boolean {
    return !this.soundEnabled;
  }

  private playTone(
    freqs: number[],
    durations: number[],
    type: OscillatorType = 'square',
    volume: number = 0.1,
    glide: boolean = false
  ) {
    if (!this.soundEnabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc.type = type;
    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    // Initial frequency
    osc.frequency.setValueAtTime(freqs[0], now);

    let timeAccumulator = now;
    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      const d = durations[i];
      if (glide && i > 0) {
        osc.frequency.exponentialRampToValueAtTime(f, timeAccumulator + d);
      } else {
        osc.frequency.setValueAtTime(f, timeAccumulator);
      }
      timeAccumulator += d;
    }

    // Volume envelope (ADSR style fade out)
    gainNode.gain.setValueAtTime(volume, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, timeAccumulator);

    osc.start(now);
    osc.stop(timeAccumulator + 0.05);
  }

  /**
   * Retro ascending jump sweep sound
   */
  public playJump() {
    // Square wave sweep from 150Hz to 600Hz
    this.playTone([120, 650], [0.03, 0.12], 'triangle', 0.12, true);
  }

  /**
   * Retro double jump sweep sound
   */
  public playDoubleJump() {
    this.playTone([200, 850], [0.02, 0.15], 'square', 0.08, true);
  }

  /**
   * Two-pulse high pitch coin chime
   */
  public playCoin() {
    this.playTone([987.77, 1318.51], [0.08, 0.25], 'sine', 0.1, false);
  }

  /**
   * Exploding downward noise sound for game over
   */
  public playGameOver() {
    if (!this.soundEnabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const noiseGain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.linearRampToValueAtTime(40, now + 0.35);

    osc.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    noiseGain.gain.setValueAtTime(0.2, now);
    noiseGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);

    osc.start(now);
    osc.stop(now + 0.45);
  }

  /**
   * Celebratory chiptune arpeggio for high scores
   */
  public playHighScore() {
    const tones = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    const dur = 0.08;
    this.playTone(tones, [dur, dur, dur, 0.25], 'square', 0.08, false);
  }
}

export const synth = new RetroSynth();
