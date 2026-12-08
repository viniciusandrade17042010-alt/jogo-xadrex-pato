import { DuckMood } from '../types/chess';

type DuckClipKey = 'single' | 'call' | 'panicked';

const DUCK_CLIP_URLS: Record<DuckClipKey, string> = {
  single: `${import.meta.env.BASE_URL}sounds/duck_single.mp3`,
  call: `${import.meta.env.BASE_URL}sounds/duck_call.mp3`,
  panicked: `${import.meta.env.BASE_URL}sounds/duck_panicked.mp3`,
};

class SoundController {
  private ctx: AudioContext | null = null;
  private duckBuffers: Partial<Record<DuckClipKey, AudioBuffer>> = {};
  private loadingClips = false;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.loadingClips) {
      this.preloadDuckClips(this.ctx);
    }
    return this.ctx;
  }

  private preloadDuckClips(ctx: AudioContext): void {
    this.loadingClips = true;
    (Object.keys(DUCK_CLIP_URLS) as DuckClipKey[]).forEach((key) => {
      if (this.duckBuffers[key]) return;
      fetch(DUCK_CLIP_URLS[key])
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('Audio load failed'))))
        .then((arr) => ctx.decodeAudioData(arr))
        .then((buf) => {
          this.duckBuffers[key] = buf;
        })
        .catch(() => {
          // Will retry via HTMLAudioElement fallback if needed
        });
    });
  }

  private playDuckClip(
    key: DuckClipKey,
    options?: {
      volume?: number;
      playbackRate?: number;
      delay?: number;
      maxDuration?: number;
    },
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const volume = options?.volume ?? 0.72;
    const playbackRate = options?.playbackRate ?? 1.0;
    const delay = options?.delay ?? 0;

    const buf = this.duckBuffers[key];
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = playbackRate;

      const gain = ctx.createGain();
      const startAt = ctx.currentTime + delay;
      gain.gain.setValueAtTime(volume, startAt);

      if (options?.maxDuration && options.maxDuration < buf.duration / playbackRate) {
        const endAt = startAt + options.maxDuration;
        gain.gain.setValueAtTime(volume, Math.max(startAt, endAt - 0.08));
        gain.gain.exponentialRampToValueAtTime(0.001, endAt);
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(startAt);
        src.stop(endAt + 0.02);
      } else {
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(startAt);
      }
      return;
    }

    // Immediate fallback via HTMLAudioElement while WebAudio buffers decode
    if (typeof Audio !== 'undefined') {
      const audio = new Audio(DUCK_CLIP_URLS[key]);
      audio.volume = Math.min(1, volume);
      audio.playbackRate = playbackRate;
      if (delay > 0) {
        window.setTimeout(() => {
          audio.play().catch(() => {});
        }, delay * 1000);
      } else {
        audio.play().catch(() => {});
      }
    }
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playMove(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.065);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCapture(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.11);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playCheck(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.12, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.24);
    });
  }

  public playBlocked(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(120, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private triggerNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    volume: number,
  ): void {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.32));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(1.4, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  public playDuckSlap(hitCount = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Sharp palm/fist smack transient
    this.triggerNoiseBurst(ctx, now, 0.09, 2500, 'bandpass', 0.5);
    this.triggerNoiseBurst(ctx, now, 0.05, 4200, 'highpass', 0.26);

    // 2. Heavy punch sub-thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);

    gain.gain.setValueAtTime(0.48, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    // 3. Real recorded duck startled squawk!
    const usePanicked = hitCount % 3 === 0 || hitCount > 65;
    this.playDuckClip(usePanicked ? 'panicked' : 'single', {
      volume: 0.78,
      playbackRate: 1.08 + Math.random() * 0.16,
      delay: 0.03,
      maxDuration: usePanicked ? 0.62 : undefined,
    });
  }

  public playDuckKO(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Massive finishing blow
    this.triggerNoiseBurst(ctx, now, 0.16, 1800, 'lowpass', 0.58);
    const punch = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punch.type = 'sawtooth';
    punch.frequency.setValueAtTime(240, now);
    punch.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    punchGain.gain.setValueAtTime(0.55, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    punch.connect(lp);
    lp.connect(punchGain);
    punchGain.connect(ctx.destination);
    punch.start(now);
    punch.stop(now + 0.31);

    // Slow, defeated final real duck quack
    this.playDuckClip('single', {
      volume: 0.85,
      playbackRate: 0.64,
      delay: 0.05,
    });
  }

  public playArrested(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Heavy iron jail cell slam + metallic clang
    this.triggerNoiseBurst(ctx, now, 0.22, 1100, 'lowpass', 0.45);
    [290, 465, 780, 1180].forEach((freq, idx) => {
      const bar = ctx.createOscillator();
      const barGain = ctx.createGain();
      bar.type = idx % 2 === 0 ? 'square' : 'triangle';
      bar.frequency.setValueAtTime(freq, now);
      bar.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.55);
      barGain.gain.setValueAtTime(0.11 / (idx + 1), now);
      barGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      bar.connect(barGain);
      barGain.connect(ctx.destination);
      bar.start(now);
      bar.stop(now + 0.58);
    });

    // 2. Classic two-tone police siren
    const siren = ctx.createOscillator();
    const sirenGain = ctx.createGain();
    siren.type = 'sawtooth';

    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.setValueAtTime(950, now + 0.2);
    sirenFilter.Q.setValueAtTime(1.8, now + 0.2);

    const startS = now + 0.22;
    for (let i = 0; i < 4; i++) {
      const t = startS + i * 0.42;
      siren.frequency.setValueAtTime(i % 2 === 0 ? 780 : 590, t);
    }
    sirenGain.gain.setValueAtTime(0.001, startS);
    sirenGain.gain.linearRampToValueAtTime(0.16, startS + 0.08);
    sirenGain.gain.setValueAtTime(0.14, startS + 1.35);
    sirenGain.gain.exponentialRampToValueAtTime(0.001, startS + 1.72);

    siren.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(ctx.destination);
    siren.start(startS);
    siren.stop(startS + 1.75);
  }

  public playTableFlip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Explosive arm swipe whoosh + table smash impact
    this.triggerNoiseBurst(ctx, now, 0.18, 850, 'bandpass', 0.36);
    this.triggerNoiseBurst(ctx, now + 0.06, 0.38, 1300, 'lowpass', 0.46);

    // 2. Deep sub-bass table slam
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sawtooth';
    thump.frequency.setValueAtTime(165, now + 0.04);
    thump.frequency.exponentialRampToValueAtTime(32, now + 0.36);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(420, now + 0.04);

    thumpGain.gain.setValueAtTime(0.5, now + 0.04);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    thump.connect(lowpass);
    lowpass.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now + 0.04);
    thump.stop(now + 0.4);

    // 3. Heavy secondary board crash as the wooden board slams upside-down
    this.triggerNoiseBurst(ctx, now + 0.34, 0.28, 950, 'lowpass', 0.44);
    const slam2 = ctx.createOscillator();
    const slam2Gain = ctx.createGain();
    slam2.type = 'triangle';
    slam2.frequency.setValueAtTime(125, now + 0.34);
    slam2.frequency.exponentialRampToValueAtTime(35, now + 0.58);
    slam2Gain.gain.setValueAtTime(0.42, now + 0.34);
    slam2Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    slam2.connect(slam2Gain);
    slam2Gain.connect(ctx.destination);
    slam2.start(now + 0.34);
    slam2.stop(now + 0.61);

    // 4. Chaotic barrage of 22 wooden piece clacks & bounces
    for (let i = 0; i < 22; i++) {
      const t = now + 0.06 + i * 0.038 + (i % 4) * 0.014;
      const clack = ctx.createOscillator();
      const clackGain = ctx.createGain();
      clack.type = i % 2 === 0 ? 'triangle' : 'square';
      const baseF = 210 + ((i * 97) % 320);
      clack.frequency.setValueAtTime(baseF, t);
      clack.frequency.exponentialRampToValueAtTime(baseF * 0.4, t + 0.055);
      clackGain.gain.setValueAtTime(0.18 * (1 - i * 0.032), t);
      clackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      clack.connect(clackGain);
      clackGain.connect(ctx.destination);
      clack.start(t);
      clack.stop(t + 0.07);
    }

    // 5. Pub glass & bottle rattle clinks
    [0.14, 0.29, 0.48].forEach((offset, idx) => {
      const clink = ctx.createOscillator();
      const clinkGain = ctx.createGain();
      clink.type = 'sine';
      clink.frequency.setValueAtTime(2200 + idx * 420, now + offset);
      clinkGain.gain.setValueAtTime(0.08, now + offset);
      clinkGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      clink.connect(clinkGain);
      clinkGain.connect(ctx.destination);
      clink.start(now + offset);
      clink.stop(now + offset + 0.17);
    });

    // 6. Real panicked duck quack burst
    this.playDuckClip('panicked', {
      volume: 0.78,
      playbackRate: 1.08,
      delay: 0.14,
    });
  }

  public playDuckQuack(mood: DuckMood): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (mood === 'happy') {
      this.playDuckClip('call', { volume: 0.72, playbackRate: 1.04 });
    } else if (mood === 'scared') {
      this.playDuckClip('panicked', { volume: 0.76, playbackRate: 1.12 });
    } else if (mood === 'sad') {
      this.playDuckClip('single', { volume: 0.66, playbackRate: 0.82 });
    } else if (mood === 'confident') {
      this.playDuckClip('call', {
        volume: 0.68,
        playbackRate: 0.96,
        maxDuration: 0.78,
      });
    } else {
      this.playDuckClip('single', { volume: 0.66, playbackRate: 1.0 });
    }
  }
}

export const soundFX = new SoundController();
