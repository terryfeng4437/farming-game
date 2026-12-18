import * as THREE from 'three';

export type BurstParticleKind = 'dirt' | 'water' | 'wood' | 'stone' | 'gold';
export type FloatingTextVariant = 'default' | 'gold' | 'water' | 'warn';

interface ScaleTween {
  object: THREE.Object3D;
  kind: 'popIn' | 'hitSquash';
  baseScale: THREE.Vector3;
  baseRotZ: number;
  elapsed: number;
  duration: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  gravity: number;
  life: number;
  maxLife: number;
}

interface FloatingEmote {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  velocityY: number;
  driftX: number;
  life: number;
  maxLife: number;
}

interface RecentFloatRecord {
  x: number;
  y: number;
  expiresAt: number;
}

export class FeedbackSystem {
  public readonly group = new THREE.Group();

  private readonly floatingContainer: HTMLElement;
  private readonly tweens: ScaleTween[] = [];
  private readonly particles: BurstParticle[] = [];
  private readonly emotes: FloatingEmote[] = [];
  private readonly recentFloats: RecentFloatRecord[] = [];
  private readonly emoteTextures = new Map<string, THREE.CanvasTexture>();

  // Camera micro-shake state
  private shakeTimer = 0;
  private shakeDuration = 0.14;
  private shakeIntensity = 0;
  private readonly shakeOffset = new THREE.Vector3();

  // Shared low-poly geometries & materials (reused across all bursts for smooth 60fps)
  private readonly dirtGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  private readonly dirtMat = new THREE.MeshStandardMaterial({ color: 0x6f4728, roughness: 0.95 });

  private readonly waterGeo = new THREE.SphereGeometry(0.068, 6, 6);
  private readonly waterMat = new THREE.MeshStandardMaterial({
    color: 0x73d3ff,
    emissive: 0x1e86c8,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.82,
    roughness: 0.2,
  });

  private readonly woodGeo = new THREE.BoxGeometry(0.12, 0.06, 0.16);
  private readonly woodMat = new THREE.MeshStandardMaterial({ color: 0xb57f4b, roughness: 0.88 });

  private readonly stoneGeo = new THREE.DodecahedronGeometry(0.085, 0);
  private readonly stoneMat = new THREE.MeshStandardMaterial({ color: 0xc8cdd1, roughness: 0.85 });

  private readonly goldGeo = new THREE.OctahedronGeometry(0.088, 0);
  private readonly goldMat = new THREE.MeshStandardMaterial({
    color: 0xffe466,
    emissive: 0xffb319,
    emissiveIntensity: 0.72,
    roughness: 0.22,
  });

  constructor(floatingContainer: HTMLElement) {
    this.floatingContainer = floatingContainer;
    this.group.name = 'FeedbackSystem';
  }

  /** Q-bouncy pop-in animation (0.1 -> 1.15 -> 1.0) for planting, crop growth, and building placement */
  public playPopIn(object: THREE.Object3D, duration = 0.25): void {
    this.cancelTweenFor(object);
    const baseScale = object.scale.clone();
    object.scale.copy(baseScale).multiplyScalar(0.1);
    this.tweens.push({
      object,
      kind: 'popIn',
      baseScale,
      baseRotZ: object.rotation.z,
      elapsed: 0,
      duration,
    });
  }

  /** 0.15s squash-and-stretch + micro-wobble when striking trees, rocks, or soil */
  public playHitSquash(object: THREE.Object3D, duration = 0.16): void {
    this.cancelTweenFor(object);
    const baseScale = object.scale.clone();
    this.tweens.push({
      object,
      kind: 'hitSquash',
      baseScale,
      baseRotZ: object.rotation.z,
      elapsed: 0,
      duration,
    });
  }

  private cancelTweenFor(object: THREE.Object3D): void {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      if (this.tweens[i].object === object) {
        const prev = this.tweens[i];
        prev.object.scale.copy(prev.baseScale);
        prev.object.rotation.z = prev.baseRotZ;
        this.tweens.splice(i, 1);
      }
    }
  }

  /** Subtle, restrained camera micro-shake on tool impact */
  public triggerCameraShake(intensity = 0.13, duration = 0.13): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = duration;
    this.shakeTimer = duration;
  }

  public getCameraShakeOffset(): Readonly<THREE.Vector3> {
    return this.shakeOffset;
  }

  /** Unified low-poly 3D particle burst */
  public spawnParticles(origin: THREE.Vector3, kind: BurstParticleKind, count?: number): void {
    const defaults: Record<BurstParticleKind, number> = {
      dirt: 7,
      water: 9,
      wood: 8,
      stone: 8,
      gold: 10,
    };
    const total = count ?? defaults[kind];

    const geo =
      kind === 'water'
        ? this.waterGeo
        : kind === 'wood'
          ? this.woodGeo
          : kind === 'stone'
            ? this.stoneGeo
            : kind === 'gold'
              ? this.goldGeo
              : this.dirtGeo;

    const mat =
      kind === 'water'
        ? this.waterMat
        : kind === 'wood'
          ? this.woodMat
          : kind === 'stone'
            ? this.stoneMat
            : kind === 'gold'
              ? this.goldMat
              : this.dirtMat;

    for (let i = 0; i < total; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      const spread = 0.15 + Math.random() * 0.4;

      const startY =
        kind === 'water'
          ? 0.65 + Math.random() * 0.35
          : kind === 'gold'
            ? 0.95 + Math.random() * 0.45
            : kind === 'wood'
              ? 0.85 + Math.random() * 0.6
              : 0.25 + Math.random() * 0.25;

      mesh.position.set(
        origin.x + Math.cos(angle) * spread,
        origin.y + startY,
        origin.z + Math.sin(angle) * spread
      );

      const speed =
        kind === 'gold'
          ? 1.4 + Math.random() * 1.4
          : kind === 'water'
            ? 1.1 + Math.random() * 1.1
            : 1.5 + Math.random() * 1.5;

      const vy =
        kind === 'gold'
          ? 2.2 + Math.random() * 1.6
          : kind === 'water'
            ? 1.4 + Math.random() * 1.1
            : 2.3 + Math.random() * 1.6;

      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * speed, vy, Math.sin(angle) * speed),
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11
        ),
        gravity: kind === 'gold' ? 3.8 : 9.4,
        life: 0,
        maxLife: kind === 'gold' ? 0.62 + Math.random() * 0.25 : 0.45 + Math.random() * 0.24,
      });
    }
  }

  /** Floating heart, sparkle, chat or music note sprite above animals / NPCs */
  public spawnAnimalEmote(worldPos: THREE.Vector3, emote: '❤️' | '🎵' | '💖' | '💬' = '❤️'): void {
    let tex = this.emoteTextures.get(emote);
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext('2d')!;
      ctx.font = '62px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emote, 48, 52);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.emoteTextures.set(emote, tex);
    }

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      opacity: 1,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(worldPos);
    sprite.scale.set(0.42, 0.42, 1);
    sprite.renderOrder = 15;
    this.group.add(sprite);

    this.emotes.push({
      sprite,
      mat,
      velocityY: 1.35,
      driftX: (Math.random() - 0.5) * 0.45,
      life: 0,
      maxLife: 0.92,
    });
  }

  /** Projects a 3D world point to screen and spawns a non-overlapping floating text that auto-cleans */
  public spawnWorldText(
    worldPos: THREE.Vector3,
    camera: THREE.Camera,
    text: string,
    variant: FloatingTextVariant = 'default'
  ): void {
    const projected = worldPos.clone().project(camera);
    const baseX = (projected.x * 0.5 + 0.5) * window.innerWidth;
    let y = (-projected.y * 0.5 + 0.5) * window.innerHeight;

    const now = performance.now();
    // Prune expired records
    for (let i = this.recentFloats.length - 1; i >= 0; i--) {
      if (this.recentFloats[i].expiresAt <= now) {
        this.recentFloats.splice(i, 1);
      }
    }

    // Offset vertically if another floating text recently spawned right here
    let adjusted = true;
    let guard = 0;
    while (adjusted && guard < 6) {
      adjusted = false;
      for (const r of this.recentFloats) {
        if (Math.abs(r.x - baseX) < 76 && Math.abs(r.y - y) < 28) {
          y -= 28;
          adjusted = true;
          break;
        }
      }
      guard++;
    }

    this.recentFloats.push({ x: baseX, y, expiresAt: now + 650 });

    const node = document.createElement('div');
    node.className = `floating-text ${variant === 'default' ? '' : variant}`;
    node.textContent = text;
    node.style.left = `${baseX}px`;
    node.style.top = `${y}px`;
    this.floatingContainer.appendChild(node);

    window.setTimeout(() => {
      node.remove();
    }, 1050);
  }

  public update(dt: number): void {
    // 1. Scale / squash-and-stretch tweens
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.elapsed += dt;
      const t = Math.min(1, tw.elapsed / tw.duration);

      if (tw.kind === 'popIn') {
        // 0.1 -> 1.15 (around t=0.68) -> 1.0
        let s: number;
        if (t < 0.68) {
          const p = t / 0.68;
          const easeOut = 1 - (1 - p) * (1 - p);
          s = 0.1 + easeOut * 1.05;
        } else {
          const p = (t - 0.68) / 0.32;
          s = 1.15 - p * 0.15;
        }
        tw.object.scale.copy(tw.baseScale).multiplyScalar(s);
      } else {
        // Hit squash & wobble
        const decay = 1 - t;
        const squash = Math.sin(t * Math.PI);
        const sy = 1 - squash * 0.16;
        const sxz = 1 + squash * 0.11;
        tw.object.scale.set(
          tw.baseScale.x * sxz,
          tw.baseScale.y * sy,
          tw.baseScale.z * sxz
        );
        tw.object.rotation.z = tw.baseRotZ + Math.sin(t * Math.PI * 4) * 0.11 * decay;
      }

      if (t >= 1) {
        tw.object.scale.copy(tw.baseScale);
        tw.object.rotation.z = tw.baseRotZ;
        this.tweens.splice(i, 1);
      }
    }

    // 2. Camera micro-shake
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / Math.max(0.001, this.shakeDuration);
      const amp = this.shakeIntensity * decay;
      this.shakeOffset.set(
        (Math.random() - 0.5) * 2 * amp,
        (Math.random() - 0.5) * 1.5 * amp,
        (Math.random() - 0.5) * 2 * amp
      );
      if (this.shakeTimer <= 0) {
        this.shakeIntensity = 0;
        this.shakeOffset.set(0, 0, 0);
      }
    }

    // 3. 3D Burst particles (auto-removed when expired)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      if (p.mesh.position.y < 0.04) {
        p.mesh.position.y = 0.04;
        p.velocity.y = Math.abs(p.velocity.y) * 0.28;
        p.velocity.x *= 0.55;
        p.velocity.z *= 0.55;
      }
      p.mesh.rotation.x += p.rotSpeed.x * dt;
      p.mesh.rotation.y += p.rotSpeed.y * dt;
      p.mesh.rotation.z += p.rotSpeed.z * dt;
      const remain = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, remain));
    }

    // 4. Floating animal emotes (auto-disposed material & removed from scene)
    for (let i = this.emotes.length - 1; i >= 0; i--) {
      const e = this.emotes[i];
      e.life += dt;
      if (e.life >= e.maxLife) {
        this.group.remove(e.sprite);
        e.mat.dispose();
        this.emotes.splice(i, 1);
        continue;
      }
      const t = e.life / e.maxLife;
      e.sprite.position.y += e.velocityY * dt * (1 - t * 0.45);
      e.sprite.position.x += e.driftX * dt;
      const scale = 0.42 + Math.sin(Math.min(1, t * 2) * Math.PI * 0.5) * 0.24;
      e.sprite.scale.set(scale, scale, 1);
      e.mat.opacity = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
    }
  }
}
