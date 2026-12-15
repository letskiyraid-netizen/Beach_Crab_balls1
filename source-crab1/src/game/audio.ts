/**
 * Весь звук синтезируется на лету через Web Audio — ни одного аудиофайла.
 * Контекст создаётся только после первого действия игрока (требование мобильных браузеров).
 */

const N = {
  C3: 130.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880.0,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
  G6: 1567.98,
  A6: 1760.0,
};

/** Нота «попа» растёт с уровнем мяча. */
const MERGE_NOTES = [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6, N.D6, N.E6, N.G6, N.A6];

// C – G – Am – F: спокойная «пляжная» прогрессия.
const CHORDS = [
  [N.C4, N.E4, N.G4, N.C5],
  [N.B3, N.D4, N.G4, N.B4],
  [N.A3, N.C4, N.E4, N.A4],
  [N.A3, N.C4, N.F4, N.A4],
];
const BASS = [N.C3, N.G3, N.A3, N.F3];
const ARP = [0, 1, 2, 3, 2, 1, 2, 1];
const BPM = 92;
const EIGHTH = 60 / BPM / 2;

export type AmbientMode = 'surf-gulls' | 'waves' | 'breeze' | 'off';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private background: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private stepIdx = 0;
  private lastBounce = 0;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientTimer: number | null = null;
  ambientMode: AmbientMode = 'surf-gulls';
  sfxVolume = 115;
  backgroundVolume = 130;

  muted = false;
  musicOn = true;

  /** Вызывать из обработчика нажатия — иначе браузер не включит звук. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(ctx.destination);
        this.sfx = ctx.createGain();
        this.sfx.gain.value = this.sfxVolume / 100;
        this.sfx.connect(this.master);
        this.background = ctx.createGain();
        this.background.gain.value = this.backgroundVolume / 100;
        this.background.connect(this.master);
        this.music = ctx.createGain();
        this.music.gain.value = 0.75;
        this.music.connect(this.background);

        const len = Math.floor(ctx.sampleRate * 1.5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noise = buf;

        this.startAmbient();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      /* звук не критичен для игры */
    }
  }

  setSfxVolume(value: number): void {
    this.sfxVolume = Math.max(0, Math.min(150, Math.round(value)));
    if (this.sfx && this.ctx) this.sfx.gain.setTargetAtTime(this.sfxVolume / 100, this.ctx.currentTime, 0.025);
  }

  setBackgroundVolume(value: number): void {
    this.backgroundVolume = Math.max(0, Math.min(150, Math.round(value)));
    if (this.background && this.ctx) this.background.gain.setTargetAtTime(this.backgroundVolume / 100, this.ctx.currentTime, 0.025);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
  }

  dispose(): void {
    this.stopMusic();
    this.stopAmbient();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }

  /* ---------- эффекты ---------- */

  playDrop(): void {
    const t = this.ctx?.currentTime;
    if (t === undefined) return;
    this.tone('sine', 240, t, 0.14, 0.3, this.sfx, 110);
    this.noiseBurst(t, 0.07, 0.18, 700, 'lowpass', this.sfx);
  }

  /** tier — уровень мяча, который получился в результате слияния. */
  playMerge(tier: number): void {
    const t = this.ctx?.currentTime;
    if (t === undefined) return;
    const f = MERGE_NOTES[Math.min(MERGE_NOTES.length - 1, Math.max(0, tier - 2))];
    this.tone('triangle', f, t, 0.3, 0.28, this.sfx);
    this.tone('sine', f * 2, t, 0.18, 0.1, this.sfx);
    this.noiseBurst(t, 0.14, 0.16, 2200, 'bandpass', this.sfx);
    if (tier >= 7) this.tone('sine', 85, t, 0.3, 0.25, this.sfx, 50);
  }

  playRainbow(): void {
    const t = this.ctx?.currentTime;
    if (t === undefined) return;
    [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6].forEach((f, i) => {
      this.tone('triangle', f, t + i * 0.07, 0.5, 0.22, this.sfx);
    });
    this.noiseBurst(t, 0.5, 0.22, 3000, 'highpass', this.sfx);
    this.tone('sine', 90, t, 0.5, 0.3, this.sfx, 45);
  }

  playBounce(speed: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (t - this.lastBounce < 0.06) return;
    this.lastBounce = t;
    this.tone('sine', 160, t, 0.07, Math.min(0.2, speed / 120), this.sfx, 90);
  }

  playGameOver(): void {
    const t = this.ctx?.currentTime;
    if (t === undefined) return;
    [N.G4, 329.63, N.C4].forEach((f, i) => {
      this.tone('sawtooth', f, t + i * 0.3, 0.32, 0.14, this.sfx, undefined, 1200);
    });
    this.tone('sine', N.C3, t + 0.9, 0.9, 0.22, this.sfx);
  }

  playClick(): void {
    const t = this.ctx?.currentTime;
    if (t === undefined) return;
    this.tone('sine', 880, t, 0.05, 0.1, this.sfx);
  }

  private lastWarn = 0;

  /** Мягкий сигнал, пока мяч торчит над красной линией (не чаще, чем раз в 0,45 с). */
  playWarn(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (t - this.lastWarn < 0.45) return;
    this.lastWarn = t;
    this.tone('triangle', 740, t, 0.09, 0.12, this.sfx);
  }

  /** Короткая фанфара: рекорд побит прямо во время игры. */
  playRecord(): void {
    const t = this.ctx?.currentTime;
    if (t === undefined) return;
    [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => {
      this.tone('triangle', f, t + i * 0.09, 0.4, 0.2, this.sfx);
    });
  }

  setAmbientMode(mode: AmbientMode): void {
    if (this.ambientMode === mode) return;
    this.ambientMode = mode;
    if (this.ctx) this.startAmbient();
  }

  /* ---------- музыка ---------- */

  startMusic(): void {
    if (!this.ctx || this.timer !== null || !this.musicOn) return;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  stopMusic(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // если вкладка «спала» — не догоняем пропущенные ноты разом
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.3) {
      this.playStep(this.stepIdx, this.nextTime);
      this.stepIdx = (this.stepIdx + 1) % 32;
      this.nextTime += EIGHTH;
    }
  }

  private playStep(i: number, t: number): void {
    const bar = Math.floor(i / 8);
    const pos = i % 8;
    const chord = CHORDS[bar];
    this.tone('triangle', chord[ARP[pos]], t, 0.32, 0.16, this.music, undefined, 2200);
    if (pos === 0 || pos === 4) this.tone('sine', BASS[bar], t, 0.5, 0.2, this.music);
    if (pos % 2 === 1) this.noiseBurst(t, 0.05, 0.04, 7000, 'highpass', this.music);
  }

  /* ---------- «прибой»: шум с медленной волной громкости ---------- */

  private stopAmbient(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    try { this.ambientSource?.stop(); } catch { /* already stopped */ }
    try { this.ambientLfo?.stop(); } catch { /* already stopped */ }
    this.ambientSource?.disconnect();
    this.ambientLfo?.disconnect();
    this.ambientGain?.disconnect();
    this.ambientSource = null;
    this.ambientLfo = null;
    this.ambientGain = null;
  }

  /** Фоновая атмосфера отделена от игровых эффектов и мелодии. */
  private startAmbient(): void {
    const ctx = this.ctx;
    if (!ctx || !this.background || !this.noise) return;
    this.stopAmbient();
    if (this.ambientMode === 'off') return;

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = this.ambientMode === 'breeze' ? 'highpass' : 'lowpass';
    filter.frequency.value = this.ambientMode === 'breeze' ? 850 : 680;
    const g = ctx.createGain();
    // Заметно более выразительная атмосфера; общий уровень регулируется отдельным ползунком.
    const level = this.ambientMode === 'breeze' ? 0.05 : 0.095;
    g.gain.value = level;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = this.ambientMode === 'breeze' ? 0.035 : 0.075;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = this.ambientMode === 'breeze' ? 0.018 : 0.065;
    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.background);
    src.start();
    lfo.start();
    this.ambientSource = src;
    this.ambientLfo = lfo;
    this.ambientGain = g;

    if (this.ambientMode === 'surf-gulls' || this.ambientMode === 'breeze') {
      const interval = this.ambientMode === 'surf-gulls' ? 6200 : 10500;
      this.ambientTimer = window.setInterval(() => this.playGullCall(), interval);
      window.setTimeout(() => this.playGullCall(), 1800);
    }
  }

  /** Чайка создаётся Web Audio синтезом; короткие редкие крики не перекрывают игру. */
  private playGullCall(): void {
    const ctx = this.ctx;
    const dest = this.background;
    if (!ctx || !dest || this.muted || document.hidden) return;
    const now = ctx.currentTime;
    const call = (offset: number, start: number, end: number, duration: number, volume: number) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'sine';
        filter.type = 'bandpass';
        filter.frequency.value = 1250;
        filter.Q.value = 1.4;
        osc.frequency.setValueAtTime(start, now + offset);
        osc.frequency.exponentialRampToValueAtTime(end, now + offset + duration * 0.55);
        osc.frequency.exponentialRampToValueAtTime(start * 0.92, now + offset + duration);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.linearRampToValueAtTime(volume, now + offset + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(now + offset);
        osc.stop(now + offset + duration + 0.02);
      } catch { /* audio is optional */ }
    };
    call(0, 980, 1450, 0.34, 0.075);
    call(0.42, 1250, 820, 0.42, 0.062);
    if (this.ambientMode === 'surf-gulls') call(1.05, 900, 1320, 0.3, 0.05);
  }

  /* ---------- строительные блоки ---------- */

  private tone(
    type: OscillatorType,
    freq: number,
    t0: number,
    dur: number,
    vol: number,
    dest: GainNode | null,
    glideTo?: number,
    lowpass?: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !dest) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      if (lowpass) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = lowpass;
        osc.connect(f);
        f.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch {
      /* ignore */
    }
  }

  private noiseBurst(
    t0: number,
    dur: number,
    vol: number,
    freq: number,
    type: BiquadFilterType,
    dest: GainNode | null,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !dest || !this.noise) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start(t0, Math.random() * 0.5);
      src.stop(t0 + dur + 0.03);
    } catch {
      /* ignore */
    }
  }
}
