import * as THREE from 'three';

/** Configurable day/night pacing constants */
export const DAY_START_HOUR = 6.0; // 06:00
export const DAY_END_HOUR = 21.0; // 21:00 (stops gently without penalty)
/** Real-world seconds for a full day (06:00 -> 21:00): 210s = 3.5 minutes */
export const REAL_SECONDS_PER_DAY = 210;
export const GAME_HOURS_PER_REAL_SECOND = (DAY_END_HOUR - DAY_START_HOUR) / REAL_SECONDS_PER_DAY;

interface LightingKeyframe {
  hour: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  skyBg: THREE.Color;
  fogColor: THREE.Color;
}

const KEYFRAMES: LightingKeyframe[] = [
  // 06:00 - Dawn: warm golden-white, long east shadows
  {
    hour: 6.0,
    sunColor: new THREE.Color(0xffd7a3),
    sunIntensity: 1.35,
    sunPos: new THREE.Vector3(28, 12, 16),
    hemiSky: new THREE.Color(0xffe9c8),
    hemiGround: new THREE.Color(0x628b47),
    hemiIntensity: 0.82,
    fillColor: new THREE.Color(0xd5e4ff),
    fillIntensity: 0.35,
    skyBg: new THREE.Color(0xd7e7f5),
    fogColor: new THREE.Color(0xe6e3d2),
  },
  // 09:00 - Bright Morning
  {
    hour: 9.0,
    sunColor: new THREE.Color(0xfff1d4),
    sunIntensity: 1.78,
    sunPos: new THREE.Vector3(20, 26, 16),
    hemiSky: new THREE.Color(0xfff7e2),
    hemiGround: new THREE.Color(0x6ea34e),
    hemiIntensity: 0.94,
    fillColor: new THREE.Color(0xcfe8ff),
    fillIntensity: 0.4,
    skyBg: new THREE.Color(0xc5e6f8),
    fogColor: new THREE.Color(0xdbeed8),
  },
  // 13:00 - Noon: crisp sunny daylight
  {
    hour: 13.0,
    sunColor: new THREE.Color(0xfff9ea),
    sunIntensity: 1.95,
    sunPos: new THREE.Vector3(6, 34, 14),
    hemiSky: new THREE.Color(0xffffff),
    hemiGround: new THREE.Color(0x74ab52),
    hemiIntensity: 1.0,
    fillColor: new THREE.Color(0xd6eeff),
    fillIntensity: 0.42,
    skyBg: new THREE.Color(0xbce3fa),
    fogColor: new THREE.Color(0xd7eedc),
  },
  // 16:00 - Golden Afternoon start
  {
    hour: 16.0,
    sunColor: new THREE.Color(0xffe0ad),
    sunIntensity: 1.72,
    sunPos: new THREE.Vector3(-14, 22, 16),
    hemiSky: new THREE.Color(0xffe8c2),
    hemiGround: new THREE.Color(0x6c9449),
    hemiIntensity: 0.88,
    fillColor: new THREE.Color(0xffd6b8),
    fillIntensity: 0.38,
    skyBg: new THREE.Color(0xd8e0e8),
    fogColor: new THREE.Color(0xe7dec4),
  },
  // 17:45 - Cozy Sunset: warm tangerine-orange glow, long west shadows
  {
    hour: 17.75,
    sunColor: new THREE.Color(0xff8e47),
    sunIntensity: 1.48,
    sunPos: new THREE.Vector3(-28, 10, 14),
    hemiSky: new THREE.Color(0xffb882),
    hemiGround: new THREE.Color(0x5b643b),
    hemiIntensity: 0.78,
    fillColor: new THREE.Color(0xc88cb8),
    fillIntensity: 0.36,
    skyBg: new THREE.Color(0xe89b72),
    fogColor: new THREE.Color(0xe3a782),
  },
  // 19:15 - Twilight transition
  {
    hour: 19.25,
    sunColor: new THREE.Color(0x9cb4ef),
    sunIntensity: 0.82,
    sunPos: new THREE.Vector3(-18, 22, -12),
    hemiSky: new THREE.Color(0x6b7cb8),
    hemiGround: new THREE.Color(0x364945),
    hemiIntensity: 0.72,
    fillColor: new THREE.Color(0x7c96d6),
    fillIntensity: 0.38,
    skyBg: new THREE.Color(0x3a436e),
    fogColor: new THREE.Color(0x414a70),
  },
  // 21:00 - Cozy Moonlight Night (farm & soil stay clearly readable)
  {
    hour: 21.0,
    sunColor: new THREE.Color(0x9eb8f7),
    sunIntensity: 0.76,
    sunPos: new THREE.Vector3(-10, 26, -14),
    hemiSky: new THREE.Color(0x5c6fa8),
    hemiGround: new THREE.Color(0x2f433f),
    hemiIntensity: 0.68,
    fillColor: new THREE.Color(0x7692d4),
    fillIntensity: 0.36,
    skyBg: new THREE.Color(0x242c4d),
    fogColor: new THREE.Color(0x2c3659),
  },
];

export interface DayTimeDisplay {
  hour: number;
  text: string;
  icon: string;
  phase: 'dawn' | 'day' | 'dusk' | 'night';
  isLateNight: boolean;
  nightLightFactor: number;
}

export class DayNightSystem {
  private hour = DAY_START_HOUR;

  private readonly scene: THREE.Scene;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fillLight: THREE.DirectionalLight;

  private readonly tmpColor = new THREE.Color();
  private readonly tmpPos = new THREE.Vector3();
  private readonly rainSkyDay = new THREE.Color(0x8ea2b8);
  private readonly rainFogDay = new THREE.Color(0x98aab8);
  private readonly rainSkyNight = new THREE.Color(0x1f2740);
  private readonly rainFogNight = new THREE.Color(0x252e4a);
  private readonly rainSunTint = new THREE.Color(0xb8cbe0);
  private readonly rainHemiSky = new THREE.Color(0x9db0c4);
  private readonly rainHemiGround = new THREE.Color(0x47663c);
  private rainFactor = 0;
  private shadowCenterX = 0;
  private shadowCenterZ = 0;

  constructor(
    scene: THREE.Scene,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    fillLight: THREE.DirectionalLight
  ) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;
    this.fillLight = fillLight;
    this.applyLighting();
  }

  public getHour(): number {
    return this.hour;
  }

  public setHour(nextHour: number): void {
    this.hour = THREE.MathUtils.clamp(nextHour, DAY_START_HOUR, DAY_END_HOUR);
    this.applyLighting();
  }

  public resetToMorning(): void {
    this.hour = DAY_START_HOUR;
    this.applyLighting();
  }

  /** Fast-forward by `deltaHours` (wraps back to 06:00 if already at 21:00 for easy testing) */
  public fastForward(deltaHours = 2): DayTimeDisplay {
    if (this.hour >= DAY_END_HOUR - 0.01) {
      this.hour = DAY_START_HOUR;
    } else {
      this.hour = Math.min(DAY_END_HOUR, this.hour + deltaHours);
    }
    this.applyLighting();
    return this.getDisplay();
  }

  /** 0 during day, smoothly 0 -> 1 between 17:30 and 19:15 for lanterns & campfire glow */
  public getNightLightFactor(): number {
    return THREE.MathUtils.smoothstep(this.hour, 17.4, 19.2);
  }

  public getDisplay(): DayTimeDisplay {
    const totalMinutes = Math.floor(this.hour * 60);
    const hh = Math.floor(totalMinutes / 60);
    const mm = Math.floor((totalMinutes % 60) / 5) * 5; // Clean 5-minute clock steps
    const text = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

    let phase: DayTimeDisplay['phase'] = 'day';
    let icon = '☀️';
    if (this.hour < 9.0) {
      phase = 'dawn';
      icon = '🌅';
    } else if (this.hour < 16.0) {
      phase = 'day';
      icon = '☀️';
    } else if (this.hour < 19.0) {
      phase = 'dusk';
      icon = '🌇';
    } else {
      phase = 'night';
      icon = '🌙';
    }

    return {
      hour: this.hour,
      text,
      icon,
      phase,
      isLateNight: this.hour >= DAY_END_HOUR - 0.01,
      nightLightFactor: this.getNightLightFactor(),
    };
  }

  public setShadowCenter(x: number, z: number): void {
    this.shadowCenterX = x;
    this.shadowCenterZ = z;
    this.sunLight.position.set(
      this.tmpPos.x + x,
      this.tmpPos.y,
      this.tmpPos.z + z
    );
    this.sunLight.target.position.set(x, 0, z);
    this.sunLight.target.updateMatrixWorld();
  }

  public setRainFactor(factor: number): void {
    const clamped = THREE.MathUtils.clamp(factor, 0, 1);
    if (Math.abs(clamped - this.rainFactor) < 0.001) return;
    this.rainFactor = clamped;
    this.applyLighting();
  }

  public update(dt: number, paused: boolean): void {
    if (!paused && this.hour < DAY_END_HOUR) {
      this.hour = Math.min(DAY_END_HOUR, this.hour + dt * GAME_HOURS_PER_REAL_SECOND);
      this.applyLighting();
    }
  }

  private applyLighting(): void {
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[KEYFRAMES.length - 1];

    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (this.hour >= KEYFRAMES[i].hour && this.hour <= KEYFRAMES[i + 1].hour) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(0.001, k1.hour - k0.hour);
    const rawT = THREE.MathUtils.clamp((this.hour - k0.hour) / span, 0, 1);
    const t = rawT * rawT * (3 - 2 * rawT); // Smoothstep easing

    this.sunLight.color.copy(k0.sunColor).lerp(k1.sunColor, t);
    this.sunLight.intensity = THREE.MathUtils.lerp(k0.sunIntensity, k1.sunIntensity, t);
    this.tmpPos.copy(k0.sunPos).lerp(k1.sunPos, t);
    this.sunLight.position.set(
      this.tmpPos.x + this.shadowCenterX,
      this.tmpPos.y,
      this.tmpPos.z + this.shadowCenterZ
    );
    this.sunLight.target.position.set(this.shadowCenterX, 0, this.shadowCenterZ);
    this.sunLight.target.updateMatrixWorld();

    this.hemiLight.color.copy(k0.hemiSky).lerp(k1.hemiSky, t);
    this.hemiLight.groundColor.copy(k0.hemiGround).lerp(k1.hemiGround, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, t);

    this.fillLight.color.copy(k0.fillColor).lerp(k1.fillColor, t);
    this.fillLight.intensity = THREE.MathUtils.lerp(k0.fillIntensity, k1.fillIntensity, t);

    this.tmpColor.copy(k0.skyBg).lerp(k1.skyBg, t);

    const rf = this.rainFactor;
    if (rf > 0.001) {
      const nightMix = this.getNightLightFactor();
      this.sunLight.color.lerp(this.rainSunTint, rf * 0.55);
      this.sunLight.intensity *= 1 - rf * 0.52;
      this.hemiLight.color.lerp(this.rainHemiSky, rf * 0.58);
      this.hemiLight.groundColor.lerp(this.rainHemiGround, rf * 0.45);
      this.hemiLight.intensity *= 1 - rf * 0.14;

      const targetRainSky = this.rainSkyDay.clone().lerp(this.rainSkyNight, nightMix);
      this.tmpColor.lerp(targetRainSky, rf * 0.72);
    }

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.tmpColor);
    } else {
      this.scene.background = this.tmpColor.clone();
    }

    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(k0.fogColor).lerp(k1.fogColor, t);
      if (rf > 0.001) {
        const nightMix = this.getNightLightFactor();
        const targetRainFog = this.rainFogDay.clone().lerp(this.rainFogNight, nightMix);
        this.scene.fog.color.lerp(targetRainFog, rf * 0.75);
      }
      this.scene.fog.near = THREE.MathUtils.lerp(40, 24, rf);
      this.scene.fog.far = THREE.MathUtils.lerp(88, 66, rf);
    }
  }
}
