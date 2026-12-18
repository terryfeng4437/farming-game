import * as THREE from 'three';

interface SwayEntry {
  obj: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
  strength: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  life: number;
  maxLife: number;
  vx: number;
  vz: number;
  active: boolean;
}

interface Firefly {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  radius: number;
  speed: number;
}

interface LakeRipple {
  ring: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  active: boolean;
}

interface SunMote {
  mesh: THREE.Mesh;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  phase: number;
  speed: number;
}

const CHIMNEY_POINTS: Array<[number, number, number]> = [
  [-13.0, 6.2, -12.0], // Home Farm Barn / Farmhouse roof
  [35.5, 6.0, -12.5],  // Town Cottage NW
  [48.5, 6.0, -12.5],  // Town Cottage NE
  [53.5, 6.0, 2.5],    // Town Cottage E
  [42.5, 6.0, 13.5],   // Town Cottage S
];

export class WorldAmbientAnimator {
  public readonly group = new THREE.Group();

  private readonly swayList: SwayEntry[] = [];
  private readonly smokePuffs: SmokePuff[] = [];
  private readonly fireflies: Firefly[] = [];
  private readonly lakeRipples: LakeRipple[] = [];
  private readonly sunMotes: SunMote[] = [];

  private readonly fireflyGroup = new THREE.Group();
  private readonly sunMoteGroup = new THREE.Group();

  private lowQuality = false;
  private elapsed = 0;
  private smokeTimer = 0.4;
  private chimneyCursor = 0;
  private lakeRippleTimer = 1.6;

  constructor() {
    this.group.name = 'WorldAmbientAnimator';
    this.initSmokePool();
    this.initFireflies();
    this.initLakeRipples();
    this.initSunMotes();
  }

  public registerSwayTargets(targets: ReadonlyArray<{ obj: THREE.Object3D; strength: number }>): void {
    for (const item of targets) {
      this.swayList.push({
        obj: item.obj,
        baseRotX: item.obj.rotation.x,
        baseRotZ: item.obj.rotation.z,
        phase: item.obj.position.x * 0.43 + item.obj.position.z * 0.37,
        strength: item.strength,
      });
    }
  }

  public setLowQuality(low: boolean): void {
    this.lowQuality = low;
    const maxFlies = low ? 12 : this.fireflies.length;
    this.fireflies.forEach((f, idx) => {
      f.mesh.visible = idx < maxFlies;
    });
    const maxMotes = low ? 10 : this.sunMotes.length;
    this.sunMotes.forEach((m, idx) => {
      m.mesh.visible = idx < maxMotes;
    });
  }

  private initSmokePool(): void {
    const geo = new THREE.IcosahedronGeometry(0.24, 0);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf7f5f0,
        roughness: 1.0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.smokePuffs.push({
        mesh,
        mat,
        life: 0,
        maxLife: 4.0,
        vx: 0,
        vz: 0,
        active: false,
      });
    }
  }

  private initFireflies(): void {
    const geo = new THREE.SphereGeometry(0.085, 6, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff08a,
      transparent: true,
      opacity: 0.9,
    });

    // 10 around Home Farm perimeter + 12 in Wild Woods
    const total = 22;
    for (let i = 0; i < total; i++) {
      const inWoods = i >= 10;
      const angle = Math.random() * Math.PI * 2;
      const baseX = inWoods
        ? (Math.random() - 0.5) * 32
        : Math.cos(angle) * (11 + Math.random() * 10);
      const baseZ = inWoods
        ? -32 - Math.random() * 20
        : Math.sin(angle) * (11 + Math.random() * 10);
      const baseY = 0.8 + Math.random() * 1.9;

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(baseX, baseY, baseZ);
      this.fireflyGroup.add(mesh);
      this.fireflies.push({
        mesh,
        baseX,
        baseY,
        baseZ,
        phase: Math.random() * Math.PI * 2,
        radius: 0.65 + Math.random() * 1.2,
        speed: 0.65 + Math.random() * 0.75,
      });
    }
    this.fireflyGroup.visible = false;
    this.group.add(this.fireflyGroup);
  }

  private initLakeRipples(): void {
    const geo = new THREE.RingGeometry(0.14, 0.24, 18);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xebfbff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      this.group.add(ring);
      this.lakeRipples.push({
        ring,
        mat,
        life: 0,
        maxLife: 1.5,
        active: false,
      });
    }
  }

  private initSunMotes(): void {
    const geo = new THREE.SphereGeometry(0.055, 5, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff5be,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      this.sunMoteGroup.add(mesh);
      this.sunMotes.push({
        mesh,
        offsetX: (Math.random() - 0.5) * 24,
        offsetY: 0.7 + Math.random() * 4.5,
        offsetZ: (Math.random() - 0.5) * 24,
        phase: Math.random() * Math.PI * 2,
        speed: 0.45 + Math.random() * 0.55,
      });
    }
    this.sunMoteGroup.visible = false;
    this.group.add(this.sunMoteGroup);
  }

  public update(
    dt: number,
    hour: number,
    rainFactor: number,
    playerPos: THREE.Vector3
  ): void {
    this.elapsed += dt;

    // 1. Gentle wind sway on trees, bushes, flowers & grass (amplified slightly in rain)
    const windMult = 1 + rainFactor * 0.75;
    const windSpeed = 1.45 + rainFactor * 0.9;
    for (let i = 0; i < this.swayList.length; i++) {
      const s = this.swayList[i];
      const wave = Math.sin(this.elapsed * windSpeed + s.phase);
      const gust = Math.cos(this.elapsed * (windSpeed * 0.57) + s.phase * 1.3) * 0.45;
      const amt = s.strength * windMult;
      s.obj.rotation.z = s.baseRotZ + (wave + gust) * amt;
      s.obj.rotation.x = s.baseRotX + wave * amt * 0.45;
    }

    // 2. Chimney smoke puffs every ~1.2s (cycled across home barn & town cottages)
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = this.lowQuality ? 0.55 : 0.32;
      const puff = this.smokePuffs.find((p) => !p.active);
      if (puff) {
        const [cx, cy, cz] = CHIMNEY_POINTS[this.chimneyCursor % CHIMNEY_POINTS.length];
        this.chimneyCursor++;
        puff.mesh.position.set(
          cx + (Math.random() - 0.5) * 0.35,
          cy,
          cz + (Math.random() - 0.5) * 0.35
        );
        puff.mesh.scale.setScalar(0.5);
        puff.mesh.visible = true;
        puff.life = 0;
        puff.maxLife = 3.6 + Math.random() * 1.0;
        puff.vx = 0.25 + rainFactor * 0.35 + (Math.random() - 0.5) * 0.15;
        puff.vz = (Math.random() - 0.5) * 0.18;
        puff.active = true;
      }
    }

    for (const p of this.smokePuffs) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.mesh.position.y += dt * 0.95;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.z += p.vz * dt;
      const scale = 0.5 + t * 1.55;
      p.mesh.scale.setScalar(scale);
      p.mat.opacity = Math.sin(t * Math.PI) * 0.42;
    }

    // 3. Night fireflies (clear nights after 19:00)
    const showFireflies = hour >= 19.0 && rainFactor < 0.25;
    this.fireflyGroup.visible = showFireflies;
    if (showFireflies) {
      const limit = this.lowQuality ? 12 : this.fireflies.length;
      for (let i = 0; i < limit; i++) {
        const f = this.fireflies[i];
        const a = this.elapsed * f.speed + f.phase;
        f.mesh.position.set(
          f.baseX + Math.cos(a) * f.radius,
          f.baseY + Math.sin(a * 1.6) * 0.35,
          f.baseZ + Math.sin(a * 0.85) * f.radius
        );
        const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.elapsed * 3.8 + f.phase * 2));
        f.mesh.scale.setScalar(pulse);
      }
    }

    // 4. Sunset Lake occasional jumping-fish ripples
    this.lakeRippleTimer -= dt;
    if (this.lakeRippleTimer <= 0) {
      this.lakeRippleTimer = 2.2 + Math.random() * 2.2;
      const slot = this.lakeRipples.find((r) => !r.active);
      if (slot) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 2.5 + Math.random() * 7.8;
        slot.ring.position.set(-47.5 + Math.cos(ang) * rad, 0.115, Math.sin(ang) * rad);
        slot.ring.scale.setScalar(0.5);
        slot.ring.visible = true;
        slot.life = 0;
        slot.maxLife = 1.45 + Math.random() * 0.4;
        slot.active = true;
      }
    }

    for (const r of this.lakeRipples) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.ring.visible = false;
        continue;
      }
      const p = r.life / r.maxLife;
      r.ring.scale.setScalar(0.5 + p * 3.8);
      r.mat.opacity = (1 - p) * 0.58;
    }

    // 5. Warm sunny afternoon pollen / sun motes drifting near player
    const showMotes = hour >= 10.5 && hour <= 17.6 && rainFactor < 0.2;
    this.sunMoteGroup.visible = showMotes;
    if (showMotes) {
      const limit = this.lowQuality ? 10 : this.sunMotes.length;
      for (let i = 0; i < limit; i++) {
        const m = this.sunMotes[i];
        const a = this.elapsed * m.speed + m.phase;
        m.mesh.position.set(
          playerPos.x + m.offsetX + Math.sin(a) * 1.4,
          m.offsetY + Math.cos(a * 0.9) * 0.55,
          playerPos.z + m.offsetZ + Math.cos(a * 0.7) * 1.4
        );
      }
    }
  }
}
