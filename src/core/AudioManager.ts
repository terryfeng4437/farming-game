const SOUND_BANK = {
  footstep: [
    'assets/audio/impact/footstep_grass_000.ogg',
    'assets/audio/impact/footstep_grass_001.ogg',
    'assets/audio/impact/footstep_grass_002.ogg',
    'assets/audio/impact/footstep_grass_003.ogg',
    'assets/audio/impact/footstep_grass_004.ogg',
  ],
  till: [
    'assets/audio/impact/impactSoft_heavy_000.ogg',
    'assets/audio/impact/impactSoft_heavy_001.ogg',
    'assets/audio/impact/impactSoft_heavy_002.ogg',
    'assets/audio/impact/impactSoft_heavy_003.ogg',
    'assets/audio/impact/impactSoft_heavy_004.ogg',
  ],
  chop: [
    'assets/audio/impact/impactWood_heavy_000.ogg',
    'assets/audio/impact/impactWood_heavy_001.ogg',
    'assets/audio/impact/impactWood_heavy_002.ogg',
    'assets/audio/impact/impactWood_heavy_003.ogg',
    'assets/audio/impact/impactWood_heavy_004.ogg',
    'assets/audio/impact/impactWood_medium_000.ogg',
    'assets/audio/impact/impactWood_medium_001.ogg',
  ],
  mine: [
    'assets/audio/impact/impactMining_000.ogg',
    'assets/audio/impact/impactMining_001.ogg',
    'assets/audio/impact/impactMining_002.ogg',
    'assets/audio/impact/impactMining_003.ogg',
    'assets/audio/impact/impactMining_004.ogg',
  ],
  craft: [
    'assets/audio/impact/impactMetal_medium_000.ogg',
    'assets/audio/impact/impactMetal_medium_001.ogg',
    'assets/audio/impact/impactMetal_medium_002.ogg',
  ],
  cook: [
    'assets/audio/impact/impactPlate_light_000.ogg',
    'assets/audio/impact/impactPlate_light_001.ogg',
    'assets/audio/impact/impactPlate_light_002.ogg',
  ],
  eat: [
    'assets/audio/ui/maximize_001.ogg',
    'assets/audio/ui/maximize_002.ogg',
    'assets/audio/ui/maximize_003.ogg',
  ],
  plant: ['assets/audio/ui/pluck_001.ogg', 'assets/audio/ui/pluck_002.ogg'],
  harvest: [
    'assets/audio/ui/drop_001.ogg',
    'assets/audio/ui/drop_002.ogg',
    'assets/audio/ui/drop_003.ogg',
    'assets/audio/ui/drop_004.ogg',
  ],
  water: [
    'assets/audio/ui/glass_001.ogg',
    'assets/audio/ui/glass_002.ogg',
    'assets/audio/ui/glass_003.ogg',
    'assets/audio/ui/glass_004.ogg',
  ],
  success: [
    'assets/audio/ui/confirmation_001.ogg',
    'assets/audio/ui/confirmation_002.ogg',
    'assets/audio/ui/confirmation_003.ogg',
    'assets/audio/ui/confirmation_004.ogg',
  ],
  error: [
    'assets/audio/ui/error_001.ogg',
    'assets/audio/ui/error_002.ogg',
    'assets/audio/ui/error_003.ogg',
    'assets/audio/ui/error_004.ogg',
  ],
  click: [
    'assets/audio/ui/click_001.ogg',
    'assets/audio/ui/click_002.ogg',
    'assets/audio/ui/click_003.ogg',
    'assets/audio/ui/click_004.ogg',
    'assets/audio/ui/click_005.ogg',
  ],
  switch: [
    'assets/audio/ui/switch_001.ogg',
    'assets/audio/ui/switch_002.ogg',
    'assets/audio/ui/switch_003.ogg',
    'assets/audio/ui/switch_004.ogg',
  ],
} as const;

type SoundCategory = keyof typeof SOUND_BANK;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();
  private muted = false;
  private masterVolume = 0.8;
  private lastFootstepTime = 0;

  constructor(initialMuted = false, initialVolume = 0.8) {
    this.muted = initialMuted;
    this.masterVolume = Math.max(0, Math.min(1, initialVolume));
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setMasterVolume(vol01: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol01));
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.playClick();
    }
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private async getBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(url);
    if (cached) return cached;

    const pending = this.loading.get(url);
    if (pending) return pending;

    const promise = (async () => {
      try {
        this.unlock();
        if (!this.ctx) return null;
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(arr);
        this.buffers.set(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(url);
      }
    })();

    this.loading.set(url, promise);
    return promise;
  }

  private playFromCategory(
    category: SoundCategory,
    volume = 0.45,
    rateMin = 0.94,
    rateMax = 1.06
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const list = SOUND_BANK[category];
    const url = list[Math.floor(Math.random() * list.length)];

    void this.getBuffer(url).then((buffer) => {
      if (!buffer || !this.ctx || this.muted) return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rateMin + Math.random() * (rateMax - rateMin);

      const gain = this.ctx.createGain();
      gain.gain.value = volume * this.masterVolume;

      source.connect(gain);
      gain.connect(this.ctx.destination);
      source.start();
    });
  }

  /** Soft synthesized water pouring shimmer layered with gentle glass drop */
  private playWaterSplashSynth(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const duration = 0.28;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const noiseBuffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / sampleCount) * Math.PI);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + duration);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16 * this.masterVolume, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  public playFootstep(): void {
    const now = performance.now();
    if (now - this.lastFootstepTime < 310) return;
    this.lastFootstepTime = now;
    this.playFromCategory('footstep', 0.24, 0.92, 1.08);
  }

  public playTill(): void {
    this.playFromCategory('till', 0.5, 0.92, 1.08);
  }

  public playChop(): void {
    this.playFromCategory('chop', 0.52, 0.92, 1.08);
  }

  public playMine(): void {
    this.playFromCategory('mine', 0.52, 0.92, 1.08);
  }

  public playAnimal(): void {
    this.playFromCategory('plant', 0.45, 0.98, 1.12);
    window.setTimeout(() => this.playFromCategory('plant', 0.35, 1.06, 1.18), 110);
  }

  public playCook(): void {
    this.playFromCategory('cook', 0.4, 0.92, 1.08);
    this.playWaterSplashSynth();
    window.setTimeout(() => this.playFromCategory('success', 0.38, 0.96, 1.08), 180);
  }

  public playEat(): void {
    this.playFromCategory('eat', 0.42, 0.92, 1.08);
    this.playFromCategory('plant', 0.3, 0.92, 1.08);
  }

  public playOrderComplete(): void {
    this.playFromCategory('success', 0.5, 0.96, 1.06);
    window.setTimeout(() => this.playFromCategory('harvest', 0.4, 1.0, 1.1), 160);
  }

  public playCraft(): void {
    this.playFromCategory('craft', 0.42, 0.92, 1.08);
    this.playFromCategory('success', 0.4, 0.96, 1.08);
  }

  public playPlant(): void {
    this.playFromCategory('plant', 0.42, 0.92, 1.08);
  }

  public playHarvest(): void {
    this.playFromCategory('harvest', 0.48, 0.92, 1.08);
    this.playFromCategory('plant', 0.22, 1.02, 1.14);
  }

  public playWater(): void {
    if (this.muted) return;
    this.unlock();
    this.playFromCategory('water', 0.16, 0.88, 1.04);
    this.playWaterSplashSynth();
  }

  public playSuccess(): void {
    this.playFromCategory('success', 0.44, 0.94, 1.06);
  }

  public playError(): void {
    this.playFromCategory('error', 0.36, 0.92, 1.06);
  }

  public playClick(): void {
    this.playFromCategory('click', 0.32, 0.92, 1.08);
  }

  public playSwitch(): void {
    this.playFromCategory('switch', 0.34, 0.92, 1.08);
  }

  public playSleep(): void {
    this.playFromCategory('success', 0.38, 0.78, 0.84);
  }

  /** Crisp shimmering high-pitched chime for Gold Star quality crits */
  public playGoldCrit(): void {
    if (this.muted) return;
    this.unlock();
    this.playFromCategory('success', 0.48, 1.26, 1.36);
    window.setTimeout(() => this.playFromCategory('water', 0.28, 1.38, 1.52), 75);
  }

  public playAlmanacUnlock(): void {
    if (this.muted) return;
    this.unlock();
    this.playFromCategory('success', 0.42, 1.12, 1.18);
  }
}
