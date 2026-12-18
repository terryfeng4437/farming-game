export interface SoundscapeContext {
  rainFactor: number; // 0..1
  hour: number; // 6..21
  isIndoors: boolean;
  playerX: number;
  playerZ: number;
}

interface MediaChannel {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  failed: boolean;
  started: boolean;
}

const AMBIENT_URLS = {
  bgm: 'assets/audio/ambient/bgm_day.mp3',
  rain: 'assets/audio/ambient/rain_loop.mp3',
  birds: 'assets/audio/ambient/birds_loop.mp3',
} as const;

// C-major pentatonic cozy progression (C4, D4, E4, G4, A4, C5, D5, E5)
const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

/**
 * Adaptive BGM & Environmental Soundscape engine.
 * Streams optional MP3 loops from assets/audio/ambient/ through Web Audio filters & gain nodes,
 * and gracefully falls back to gentle Web Audio procedural synthesis if any file is unavailable.
 */
export class SoundscapeManager {
  private ctx: AudioContext | null = null;
  private unlocked = false;

  private muted = false;
  private bgmVolume = 0.55;
  private ambientVolume = 0.65;

  private bgmBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;

  private bgmChannel: MediaChannel | null = null;
  private rainChannel: MediaChannel | null = null;
  private birdsChannel: MediaChannel | null = null;

  // Procedural fallback / supplementary ambient channels
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private synthRainFilter: BiquadFilterNode | null = null;
  private synthRainGain: GainNode | null = null;
  private lakeWaterGain: GainNode | null = null;
  private fireGain: GainNode | null = null;

  // Timers for procedural melody, crickets & bird fallback
  private bgmNoteTimer = 0.8;
  private bgmStep = 0;
  private cricketTimer = 1.4;
  private birdSynthTimer = 2.0;
  private fireCrackleTimer = 0.25;

  // Smoothed targets
  private lastContext: SoundscapeContext = {
    rainFactor: 0,
    hour: 7,
    isIndoors: false,
    playerX: 0,
    playerZ: 9.6,
  };

  constructor(initialMuted = false, initialBgm01 = 0.55, initialAmbient01 = 0.65) {
    this.muted = initialMuted;
    this.bgmVolume = Math.max(0, Math.min(1, initialBgm01));
    this.ambientVolume = Math.max(0, Math.min(1, initialAmbient01));
  }

  public setVolumes(bgm01: number, ambient01: number, muted: boolean): void {
    this.bgmVolume = Math.max(0, Math.min(1, bgm01));
    this.ambientVolume = Math.max(0, Math.min(1, ambient01));
    this.muted = muted;
    this.applyBusVolumes();
  }

  private applyBusVolumes(): void {
    if (!this.ctx || !this.bgmBus || !this.ambientBus) return;
    const now = this.ctx.currentTime;
    const bgmTarget = this.muted ? 0 : this.bgmVolume * 0.42;
    const ambTarget = this.muted ? 0 : this.ambientVolume * 0.52;
    this.bgmBus.gain.setTargetAtTime(bgmTarget, now, 0.12);
    this.ambientBus.gain.setTargetAtTime(ambTarget, now, 0.12);
  }

  /** Call on first user gesture (click / keydown) to unlock AudioContext and fade in cleanly */
  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.initAudioGraph();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.unlocked) {
      this.unlocked = true;
      this.applyBusVolumes();
      this.tryStartMedia(this.bgmChannel);
      this.tryStartMedia(this.rainChannel);
      this.tryStartMedia(this.birdsChannel);
    }
  }

  private initAudioGraph(): void {
    if (!this.ctx) return;

    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = 0;
    this.bgmBus.connect(this.ctx.destination);

    this.ambientBus = this.ctx.createGain();
    this.ambientBus.gain.value = 0;
    this.ambientBus.connect(this.ctx.destination);

    // Hybrid streaming channels (fall back cleanly to synth if load fails)
    this.bgmChannel = this.createMediaChannel(AMBIENT_URLS.bgm, this.bgmBus, 18000);
    this.rainChannel = this.createMediaChannel(AMBIENT_URLS.rain, this.ambientBus, 12000);
    this.birdsChannel = this.createMediaChannel(AMBIENT_URLS.birds, this.ambientBus, 16000);

    // Build shared 4-second pink noise buffer for lake water, fire bed, and fallback rain
    this.pinkNoiseBuffer = this.createPinkNoiseBuffer(this.ctx, 4.0);
    this.initProceduralLoops();
  }

  private createMediaChannel(
    url: string,
    dest: AudioNode,
    initialCutoffHz: number
  ): MediaChannel | null {
    if (!this.ctx) return null;
    try {
      const audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';

      const source = this.ctx.createMediaElementSource(audio);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = initialCutoffHz;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      const channel: MediaChannel = {
        audio,
        source,
        filter,
        gain,
        failed: false,
        started: false,
      };

      audio.addEventListener('error', () => {
        channel.failed = true;
      });

      return channel;
    } catch {
      return null;
    }
  }

  private tryStartMedia(channel: MediaChannel | null): void {
    if (!channel || channel.failed || channel.started) return;
    channel.started = true;
    const playPromise = channel.audio.play();
    if (playPromise) {
      playPromise.catch(() => {
        // If browser rejects or file missing, gracefully fall back to synth without console noise
        channel.failed = true;
      });
    }
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private initProceduralLoops(): void {
    if (!this.ctx || !this.ambientBus || !this.pinkNoiseBuffer) return;

    // 1. Procedural fallback rain bed (only gains volume if rain_loop.mp3 failed)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.pinkNoiseBuffer;
    rainSrc.loop = true;
    this.synthRainFilter = this.ctx.createBiquadFilter();
    this.synthRainFilter.type = 'lowpass';
    this.synthRainFilter.frequency.value = 3200;
    this.synthRainGain = this.ctx.createGain();
    this.synthRainGain.gain.value = 0;
    rainSrc.connect(this.synthRainFilter);
    this.synthRainFilter.connect(this.synthRainGain);
    this.synthRainGain.connect(this.ambientBus);
    rainSrc.start();

    // 2. Lakeside gentle water lap
    const lakeSrc = this.ctx.createBufferSource();
    lakeSrc.buffer = this.pinkNoiseBuffer;
    lakeSrc.loop = true;
    const lakeFilter = this.ctx.createBiquadFilter();
    lakeFilter.type = 'bandpass';
    lakeFilter.frequency.value = 520;
    lakeFilter.Q.value = 0.85;
    this.lakeWaterGain = this.ctx.createGain();
    this.lakeWaterGain.gain.value = 0;
    lakeSrc.connect(lakeFilter);
    lakeFilter.connect(this.lakeWaterGain);
    this.lakeWaterGain.connect(this.ambientBus);
    lakeSrc.start();

    // 3. Campfire warm low ember bed
    const fireSrc = this.ctx.createBufferSource();
    fireSrc.buffer = this.pinkNoiseBuffer;
    fireSrc.loop = true;
    const fireFilter = this.ctx.createBiquadFilter();
    fireFilter.type = 'lowpass';
    fireFilter.frequency.value = 340;
    this.fireGain = this.ctx.createGain();
    this.fireGain.gain.value = 0;
    fireSrc.connect(fireFilter);
    fireFilter.connect(this.fireGain);
    this.fireGain.connect(this.ambientBus);
    fireSrc.start();
  }

  public update(dt: number, info: SoundscapeContext): void {
    this.lastContext = info;
    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const rf = info.rainFactor;
    const isNight = info.hour >= 19.0;
    const isDay = info.hour < 18.2;

    // 1. BGM mix: soften brightness & slightly lower volume in rain or late night
    const bgmGainTarget = (1 - rf * 0.28) * (isNight ? 0.68 : 1.0);
    const bgmCutoffTarget = info.isIndoors
      ? 9000
      : rf > 0.1
        ? 18000 - rf * 15000
        : isNight
          ? 6500
          : 18000;

    if (this.bgmChannel && !this.bgmChannel.failed) {
      this.bgmChannel.gain.gain.setTargetAtTime(bgmGainTarget, now, 0.35);
      this.bgmChannel.filter.frequency.setTargetAtTime(bgmCutoffTarget, now, 0.45);
    } else if (!this.muted && this.bgmVolume > 0.01) {
      this.updateProceduralBgm(dt, bgmGainTarget);
    }

    // 2. Rain mix: crisp outdoors, cozy muffled low-pass when indoors!
    const rainCutoff = info.isIndoors ? 580 : 12000;
    const rainGainTarget = rf * (info.isIndoors ? 0.48 : 0.85);
    if (this.rainChannel && !this.rainChannel.failed) {
      this.rainChannel.gain.gain.setTargetAtTime(rainGainTarget, now, 0.25);
      this.rainChannel.filter.frequency.setTargetAtTime(rainCutoff, now, 0.25);
      if (this.synthRainGain) this.synthRainGain.gain.setTargetAtTime(0, now, 0.2);
    } else if (this.synthRainGain && this.synthRainFilter) {
      this.synthRainGain.gain.setTargetAtTime(rainGainTarget * 0.9, now, 0.25);
      this.synthRainFilter.frequency.setTargetAtTime(info.isIndoors ? 480 : 3200, now, 0.25);
    }

    // 3. Birds mix: sunny daytime outdoors (extra lush in Wild Woods z < -22)
    const inWoods = info.playerZ < -22;
    const birdsTarget =
      !info.isIndoors && isDay ? Math.max(0, 1 - rf * 1.2) * (inWoods ? 0.85 : 0.52) : 0;
    if (this.birdsChannel && !this.birdsChannel.failed) {
      this.birdsChannel.gain.gain.setTargetAtTime(birdsTarget, now, 0.45);
    } else if (birdsTarget > 0.05 && !this.muted && this.ambientVolume > 0.01) {
      this.updateProceduralBirds(dt, birdsTarget);
    }

    // 4. Lakeside water proximity (Sunset Lake center (-47.5, 0))
    const distLake = Math.hypot(info.playerX + 47.5, info.playerZ);
    const lakeProx = info.isIndoors ? 0 : Math.max(0, 1 - Math.max(0, distLake - 13) / 16);
    if (this.lakeWaterGain) {
      this.lakeWaterGain.gain.setTargetAtTime(lakeProx * 0.65, now, 0.35);
    }

    // 5. Campfire proximity (Home Farm campfire (-11.8, -1.0) & Lake campfire (-32.2, -3.2))
    const distFarmFire = Math.hypot(info.playerX + 11.8, info.playerZ + 1.0);
    const distLakeFire = Math.hypot(info.playerX + 32.2, info.playerZ + 3.2);
    const minFireDist = Math.min(distFarmFire, distLakeFire);
    const fireProx = info.isIndoors ? 0 : Math.max(0, 1 - minFireDist / 11.5);
    if (this.fireGain) {
      this.fireGain.gain.setTargetAtTime(fireProx * 0.72, now, 0.25);
    }
    if (fireProx > 0.12 && !this.muted && this.ambientVolume > 0.01) {
      this.fireCrackleTimer -= dt;
      if (this.fireCrackleTimer <= 0) {
        this.fireCrackleTimer = 0.18 + Math.random() * 0.42;
        this.triggerFireCrackle(fireProx);
      }
    }

    // 6. Clear-night crickets (19:00+, sunny, outdoors)
    if (!info.isIndoors && isNight && rf < 0.25 && !this.muted && this.ambientVolume > 0.01) {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.cricketTimer = 1.6 + Math.random() * 2.4;
        this.triggerCricketChirp(1 - rf * 3);
      }
    }
  }

  /** Soft pentatonic kalimba/piano arpeggio fallback when bgm_day.mp3 is absent */
  private updateProceduralBgm(dt: number, level: number): void {
    if (!this.ctx || !this.bgmBus) return;
    this.bgmNoteTimer -= dt;
    if (this.bgmNoteTimer > 0) return;

    const pattern = [0, 2, 4, 5, 4, 2, 3, 1, 0, 4, 6, 5, 4, 2, 1, 0];
    const idx = pattern[this.bgmStep % pattern.length];
    this.bgmStep++;
    // Gentle breathing pauses between phrases
    const isPhraseEnd = this.bgmStep % 4 === 0;
    this.bgmNoteTimer = isPhraseEnd ? 1.45 + Math.random() * 0.5 : 0.72 + Math.random() * 0.22;

    const now = this.ctx.currentTime;
    const freq = PENTATONIC_HZ[idx];
    const osc = this.ctx.createOscillator();
    osc.type = this.bgmStep % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.lastContext.rainFactor > 0.2 ? 900 : 1600;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14 * level, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.bgmBus);
    osc.start(now);
    osc.stop(now + 1.55);
  }

  private updateProceduralBirds(dt: number, level: number): void {
    if (!this.ctx || !this.ambientBus) return;
    this.birdSynthTimer -= dt;
    if (this.birdSynthTimer > 0) return;
    this.birdSynthTimer = 2.6 + Math.random() * 3.5;

    const now = this.ctx.currentTime;
    const baseFreq = 2200 + Math.random() * 1100;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.24, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + 0.16);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.035 * level, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(env);
    env.connect(this.ambientBus);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private triggerFireCrackle(proximity: number): void {
    if (!this.ctx || !this.ambientBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(900 + Math.random() * 1400, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.035);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.06 * proximity, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

    osc.connect(env);
    env.connect(this.ambientBus);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  private triggerCricketChirp(intensity: number): void {
    if (!this.ctx || !this.ambientBus) return;
    const now = this.ctx.currentTime;
    const pulses = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(4150 + Math.random() * 220, t0);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.022 * intensity, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);

      osc.connect(env);
      env.connect(this.ambientBus);
      osc.start(t0);
      osc.stop(t0 + 0.08);
    }
  }
}
