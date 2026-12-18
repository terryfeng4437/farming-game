import * as THREE from 'three';

export type WeatherType = 'sunny' | 'rainy';

export interface WeatherState {
  current: WeatherType;
  tomorrow: WeatherType;
}

interface RainSplash {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  active: boolean;
}

const RAIN_PROBABILITY = 0.3;
const MAX_RAIN_DROPS = 440;
const LOW_QUALITY_DROPS = 220;
const RAIN_SPAN = 34; // 34x34 area wrapped smoothly around player
const RAIN_HEIGHT = 18;

export class WeatherSystem {
  public readonly group = new THREE.Group();

  private current: WeatherType = 'sunny';
  private tomorrow: WeatherType = 'sunny';
  private sunnyStreak = 1;
  private rainyStreak = 0;
  /** Smooth 0 (sunny) -> 1 (rainy) blend factor for lighting, streaks, and audio */
  private rainFactor = 0;
  private activeDropCount = MAX_RAIN_DROPS;

  private readonly rainLines: THREE.LineSegments;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly dropBaseX = new Float32Array(MAX_RAIN_DROPS);
  private readonly dropBaseY = new Float32Array(MAX_RAIN_DROPS);
  private readonly dropBaseZ = new Float32Array(MAX_RAIN_DROPS);
  private readonly dropSpeed = new Float32Array(MAX_RAIN_DROPS);
  private readonly rainPositions = new Float32Array(MAX_RAIN_DROPS * 6);

  private readonly splashes: RainSplash[] = [];
  private splashTimer = 0;

  constructor() {
    this.group.name = 'WeatherSystem';
    this.tomorrow = this.rollWeather();

    // Build slanted rain streaks using LineSegments (single draw call, 60 FPS friendly)
    for (let i = 0; i < MAX_RAIN_DROPS; i++) {
      this.dropBaseX[i] = (Math.random() - 0.5) * RAIN_SPAN;
      this.dropBaseY[i] = Math.random() * RAIN_HEIGHT;
      this.dropBaseZ[i] = (Math.random() - 0.5) * RAIN_SPAN;
      this.dropSpeed[i] = 15 + Math.random() * 6;
    }

    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    rainGeo.setDrawRange(0, this.activeDropCount * 2);

    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcfe8ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);

    // Lightweight pooled ground/lake splash rings
    const splashGeo = new THREE.RingGeometry(0.06, 0.14, 12);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe6f6ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(splashGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.splashes.push({ mesh, life: 0, maxLife: 0.45, active: false });
    }
  }

  private rollWeather(): WeatherType {
    // Prevent endless dry or wet streaks while keeping ~30% natural rain pacing
    if (this.rainyStreak >= 2) return 'sunny';
    if (this.sunnyStreak >= 4) return 'rainy';
    const chance =
      this.sunnyStreak >= 2
        ? Math.min(0.85, RAIN_PROBABILITY + (this.sunnyStreak - 1) * 0.18)
        : RAIN_PROBABILITY;
    return Math.random() < chance ? 'rainy' : 'sunny';
  }

  public getWeather(): WeatherType {
    return this.current;
  }

  public getTomorrowWeather(): WeatherType {
    return this.tomorrow;
  }

  public isRainy(): boolean {
    return this.current === 'rainy';
  }

  public getRainFactor(): number {
    return this.rainFactor;
  }

  public setLowQuality(low: boolean): void {
    this.activeDropCount = low ? LOW_QUALITY_DROPS : MAX_RAIN_DROPS;
    this.rainLines.geometry.setDrawRange(0, this.activeDropCount * 2);
  }

  public advanceDay(): WeatherType {
    this.current = this.tomorrow;
    if (this.current === 'rainy') {
      this.rainyStreak += 1;
      this.sunnyStreak = 0;
    } else {
      this.sunnyStreak += 1;
      this.rainyStreak = 0;
    }
    this.tomorrow = this.rollWeather();
    this.rainFactor = this.current === 'rainy' ? 1 : 0;
    return this.current;
  }

  public toggleWeather(): WeatherType {
    this.current = this.current === 'sunny' ? 'rainy' : 'sunny';
    return this.current;
  }

  public resetToDay1(): void {
    this.current = 'sunny';
    this.sunnyStreak = 1;
    this.rainyStreak = 0;
    this.tomorrow = this.rollWeather();
    this.rainFactor = 0;
  }

  public serialize(): WeatherState {
    return {
      current: this.current,
      tomorrow: this.tomorrow,
    };
  }

  public deserialize(raw?: Partial<WeatherState> | null): void {
    this.current = raw?.current === 'rainy' ? 'rainy' : 'sunny';
    this.tomorrow =
      raw?.tomorrow === 'rainy' || raw?.tomorrow === 'sunny'
        ? raw.tomorrow
        : this.rollWeather();
    this.rainFactor = this.current === 'rainy' ? 1 : 0;
  }

  public update(dt: number, playerPos: THREE.Vector3, isIndoors: boolean): void {
    const target = this.current === 'rainy' ? 1 : 0;
    const rate = dt * 0.9;
    if (this.rainFactor < target) {
      this.rainFactor = Math.min(target, this.rainFactor + rate);
    } else if (this.rainFactor > target) {
      this.rainFactor = Math.max(target, this.rainFactor - rate);
    }

    // Strictly hide rain streaks & splashes when indoors so rain never leaks inside!
    const visible = !isIndoors && this.rainFactor > 0.015;
    this.group.visible = visible;
    if (!visible) return;

    this.rainMat.opacity = 0.42 * this.rainFactor;

    const half = RAIN_SPAN * 0.5;
    const windDx = -2.2;
    const windDz = 0.85;
    const streakLen = 0.68;

    for (let i = 0; i < this.activeDropCount; i++) {
      let y = this.dropBaseY[i] - this.dropSpeed[i] * dt;
      let x = this.dropBaseX[i] + windDx * dt;
      let z = this.dropBaseZ[i] + windDz * dt;

      if (y < 0.05) {
        y = RAIN_HEIGHT + (Math.random() - 0.5) * 2.5;
        x = (Math.random() - 0.5) * RAIN_SPAN;
        z = (Math.random() - 0.5) * RAIN_SPAN;
      }

      // Wrap X/Z smoothly within [-half, half] around player
      if (x < -half) x += RAIN_SPAN;
      else if (x > half) x -= RAIN_SPAN;
      if (z < -half) z += RAIN_SPAN;
      else if (z > half) z -= RAIN_SPAN;

      this.dropBaseX[i] = x;
      this.dropBaseY[i] = y;
      this.dropBaseZ[i] = z;

      const wx = playerPos.x + x;
      const wz = playerPos.z + z;
      const idx = i * 6;
      this.rainPositions[idx] = wx;
      this.rainPositions[idx + 1] = y;
      this.rainPositions[idx + 2] = wz;
      this.rainPositions[idx + 3] = wx - windDx * (streakLen / 16);
      this.rainPositions[idx + 4] = y + streakLen;
      this.rainPositions[idx + 5] = wz - windDz * (streakLen / 16);
    }

    (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Spawn occasional ground/lake splash ripples
    this.splashTimer -= dt;
    if (this.splashTimer <= 0 && this.rainFactor > 0.35) {
      this.splashTimer = 0.055 + Math.random() * 0.07;
      const slot = this.splashes.find((s) => !s.active);
      if (slot) {
        const sx = playerPos.x + (Math.random() - 0.5) * 24;
        const sz = playerPos.z + (Math.random() - 0.5) * 24;
        // Raise slightly over Sunset Lake water plane (-47.5, 0)
        const distLake = Math.hypot(sx + 47.5, sz);
        const sy = distLake < 13.0 ? 0.12 : 0.045;
        slot.mesh.position.set(sx, sy, sz);
        slot.mesh.scale.setScalar(0.4);
        slot.mesh.visible = true;
        slot.life = 0;
        slot.maxLife = 0.36 + Math.random() * 0.22;
        slot.active = true;
      }
    }

    for (const s of this.splashes) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const p = s.life / s.maxLife;
      const scale = 0.45 + p * 2.1;
      s.mesh.scale.setScalar(scale);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.45 * this.rainFactor;
    }
  }
}
