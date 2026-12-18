import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import type { ProduceId } from '../config/items';

interface AnimalSpec {
  id: string;
  url: string;
  homeX: number;
  homeZ: number;
  radius: number;
  targetHeight: number;
  speed: number;
  bounceAmp: number;
  bounceFreq: number;
  produce?: ProduceId;
  shyFlee?: boolean;
}

export interface AnimalAgent {
  id: string;
  /** Moves & rotates in the world */
  group: THREE.Group;
  /** Normalized model inside group: bounce / hop / sway applied here */
  body: THREE.Group;
  home: THREE.Vector3;
  radius: number;
  speed: number;
  bounceAmp: number;
  bounceFreq: number;
  targetHeight: number;
  state: 'idle' | 'walk';
  stateTimer: number;
  target: THREE.Vector3;
  walkPhase: number;
  hopTimer: number;
  mixer: THREE.AnimationMixer | null;
  walkAction: THREE.AnimationAction | null;
  idleAction: THREE.AnimationAction | null;
  produce?: ProduceId;
  shyFlee?: boolean;
  bubble: THREE.Sprite | null;
  collected: boolean;
}

function createProduceBubble(produce: ProduceId): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Speech-bubble circle with a little tail
  ctx.fillStyle = 'rgba(255, 252, 240, 0.97)';
  ctx.strokeStyle = '#d9a75b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 56, 44, 0, Math.PI * 2);
  ctx.moveTo(52, 96);
  ctx.lineTo(64, 120);
  ctx.lineTo(76, 96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = '52px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(produce === 'egg' ? '🥚' : '🥛', 64, 58);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(0.62, 0.62, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export class AnimalSystem {
  public readonly group = new THREE.Group();
  public readonly agents: AnimalAgent[] = [];
  private readonly assetManager: AssetManager;
  private elapsed = 0;

  constructor(assetManager: AssetManager) {
    this.assetManager = assetManager;
    this.group.name = 'AnimalSystem';
  }

  public getRequiredAssetUrls(): string[] {
    return [
      'assets/farm/Chicken.glb',
      'assets/farm/Pig.glb',
      'assets/farm/Sheep.glb',
      'assets/farm/Cow.glb',
      'assets/animals_fbx/ShibaInu.fbx',
      'assets/animals_fbx/Deer.fbx',
      'assets/animals_fbx/Stag.fbx',
      'assets/animals_fbx/Fox.fbx',
      'assets/animals_fbx/Alpaca.fbx',
    ];
  }

  public async build(): Promise<void> {
    const specs: AnimalSpec[] = [
      // Chickens near the Chicken Coop (NE) — lay eggs daily
      { id: 'chicken_1', url: 'assets/farm/Chicken.glb', homeX: 8.6, homeZ: -8.0, radius: 2.4, targetHeight: 0.62, speed: 1.05, bounceAmp: 0.08, bounceFreq: 11, produce: 'egg' },
      { id: 'chicken_2', url: 'assets/farm/Chicken.glb', homeX: 11.4, homeZ: -8.8, radius: 2.2, targetHeight: 0.58, speed: 1.15, bounceAmp: 0.08, bounceFreq: 12, produce: 'egg' },
      { id: 'chicken_3', url: 'assets/farm/Chicken.glb', homeX: 6.8, homeZ: -11.6, radius: 2.0, targetHeight: 0.6, speed: 1.0, bounceAmp: 0.075, bounceFreq: 11, produce: 'egg' },
      // Pigs near the Water Trough (SW)
      { id: 'pig_1', url: 'assets/farm/Pig.glb', homeX: -12.6, homeZ: 7.8, radius: 2.6, targetHeight: 0.95, speed: 1.0, bounceAmp: 0.05, bounceFreq: 8 },
      { id: 'pig_2', url: 'assets/farm/Pig.glb', homeX: -14.6, homeZ: 5.0, radius: 2.2, targetHeight: 0.9, speed: 0.95, bounceAmp: 0.05, bounceFreq: 8 },
      // Sheep in the north meadow
      { id: 'sheep_1', url: 'assets/farm/Sheep.glb', homeX: 0.8, homeZ: -13.4, radius: 3.0, targetHeight: 1.05, speed: 0.9, bounceAmp: 0.06, bounceFreq: 7.5 },
      { id: 'sheep_2', url: 'assets/farm/Sheep.glb', homeX: 4.2, homeZ: -14.4, radius: 2.8, targetHeight: 1.02, speed: 0.95, bounceAmp: 0.06, bounceFreq: 7.8 },
      // Cows on the west pasture — give milk daily (kept clear of the campfire)
      { id: 'cow_1', url: 'assets/farm/Cow.glb', homeX: -15.4, homeZ: -2.6, radius: 2.0, targetHeight: 1.48, speed: 0.8, bounceAmp: 0.04, bounceFreq: 6, produce: 'milk' },
      { id: 'cow_2', url: 'assets/farm/Cow.glb', homeX: -15.2, homeZ: -5.4, radius: 1.8, targetHeight: 1.42, speed: 0.78, bounceAmp: 0.04, bounceFreq: 6, produce: 'milk' },
      // Friendly Shiba Inu
      { id: 'shiba', url: 'assets/animals_fbx/ShibaInu.fbx', homeX: 6.4, homeZ: 11.6, radius: 3.0, targetHeight: 0.92, speed: 1.65, bounceAmp: 0.07, bounceFreq: 10 },
      // Wild Woods wildlife (Deer, Stag, Fox shyly trot away a few steps when player approaches)
      { id: 'woods_deer', url: 'assets/animals_fbx/Deer.fbx', homeX: -6.5, homeZ: -41.5, radius: 5.5, targetHeight: 1.55, speed: 1.8, bounceAmp: 0.06, bounceFreq: 9, shyFlee: true },
      { id: 'woods_stag', url: 'assets/animals_fbx/Stag.fbx', homeX: 5.8, homeZ: -44.0, radius: 5.0, targetHeight: 1.85, speed: 1.75, bounceAmp: 0.06, bounceFreq: 8.5, shyFlee: true },
      { id: 'woods_fox', url: 'assets/animals_fbx/Fox.fbx', homeX: -1.5, homeZ: -36.5, radius: 4.8, targetHeight: 0.78, speed: 2.2, bounceAmp: 0.07, bounceFreq: 11, shyFlee: true },
      { id: 'woods_alpaca', url: 'assets/animals_fbx/Alpaca.fbx', homeX: 9.2, homeZ: -41.0, radius: 4.5, targetHeight: 1.55, speed: 1.15, bounceAmp: 0.05, bounceFreq: 7.5 },
    ];

    await Promise.all(
      specs.map(async (spec) => {
        try {
          const { scene, animations } = await this.assetManager.loadNormalized(
            spec.url,
            spec.targetHeight,
            'height'
          );

          const holder = new THREE.Group();
          holder.name = spec.id;
          holder.add(scene);

          const startAngle = Math.random() * Math.PI * 2;
          const startR = Math.random() * spec.radius * 0.6;
          holder.position.set(
            spec.homeX + Math.cos(startAngle) * startR,
            0,
            spec.homeZ + Math.sin(startAngle) * startR
          );
          holder.rotation.y = Math.random() * Math.PI * 2;

          let mixer: THREE.AnimationMixer | null = null;
          let walkAction: THREE.AnimationAction | null = null;
          let idleAction: THREE.AnimationAction | null = null;

          if (animations.length > 0) {
            mixer = new THREE.AnimationMixer(scene);
            const walkClip = animations.find((c) => /walk|trot|gallop|run/i.test(c.name));
            const idleClip = animations.find((c) => /idle|eat/i.test(c.name)) ?? animations[0];
            if (walkClip) walkAction = mixer.clipAction(walkClip);
            if (idleClip) {
              idleAction = mixer.clipAction(idleClip);
              idleAction.play();
            }
          }

          // Tag every animal so players can pet pigs, sheep, Shiba Inu too (plus collect egg/milk from chickens/cows)
          holder.userData.animalId = spec.id;
          holder.traverse((c) => {
            c.userData.animalId = spec.id;
          });

          let bubble: THREE.Sprite | null = null;
          if (spec.produce) {
            bubble = createProduceBubble(spec.produce);
            bubble.position.set(0, spec.targetHeight + 0.5, 0);
            holder.add(bubble);
          }

          this.group.add(holder);
          this.agents.push({
            id: spec.id,
            group: holder,
            body: scene,
            home: new THREE.Vector3(spec.homeX, 0, spec.homeZ),
            radius: spec.radius,
            speed: spec.speed,
            bounceAmp: spec.bounceAmp,
            bounceFreq: spec.bounceFreq,
            targetHeight: spec.targetHeight,
            state: 'idle',
            stateTimer: 1.0 + Math.random() * 2.8,
            target: holder.position.clone(),
            walkPhase: Math.random() * Math.PI * 2,
            hopTimer: 0,
            mixer,
            walkAction,
            idleAction,
            produce: spec.produce,
            shyFlee: spec.shyFlee,
            bubble,
            collected: false,
          });
        } catch (err) {
          console.warn(`Failed to spawn animal ${spec.url}:`, err);
        }
      })
    );
  }

  /** Objects for raycasting: all animals (chickens/cows give produce; pets & livestock can be petted). */
  public getInteractiveObjects(): THREE.Object3D[] {
    return this.agents.map((a) => a.group);
  }

  public getAgentById(id: string): AnimalAgent | null {
    return this.agents.find((a) => a.id === id) ?? null;
  }

  public findNearestProduceAnimal(pos: THREE.Vector3, maxDist: number): AnimalAgent | null {
    let best: AnimalAgent | null = null;
    let bestD = maxDist;
    for (const a of this.agents) {
      if (!a.produce || a.collected) continue;
      const d = a.group.position.distanceTo(pos);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  /** Apply per-day collected flags (from economy state). */
  public syncCollected(collectedIds: readonly string[]): void {
    for (const a of this.agents) {
      if (!a.produce) continue;
      a.collected = collectedIds.includes(a.id);
      if (a.bubble) a.bubble.visible = !a.collected;
    }
  }

  /** Happy hop + pause wandering when interacted with. */
  public celebrate(agent: AnimalAgent, facingX: number, facingZ: number): void {
    agent.hopTimer = 0.55;
    this.setAgentState(agent, 'idle');
    agent.stateTimer = 2.2;
    agent.group.rotation.y = Math.atan2(facingX - agent.group.position.x, facingZ - agent.group.position.z);
  }

  private setAgentState(agent: AnimalAgent, next: 'idle' | 'walk'): void {
    if (agent.state === next) return;
    agent.state = next;

    if (agent.mixer && agent.walkAction && agent.idleAction) {
      if (next === 'walk') {
        agent.idleAction.fadeOut(0.25);
        agent.walkAction.reset().fadeIn(0.25).play();
      } else {
        agent.walkAction.fadeOut(0.25);
        agent.idleAction.reset().fadeIn(0.25).play();
      }
    }
  }

  public update(dt: number, playerPos?: THREE.Vector3): void {
    this.elapsed += dt;

    for (const agent of this.agents) {
      if (agent.mixer) {
        agent.mixer.update(dt);
      }

      // Shy forest wildlife (Deer / Stag / Fox) playfully trots a few steps away if player gets close
      if (agent.shyFlee && playerPos && agent.hopTimer <= 0) {
        const dx = agent.group.position.x - playerPos.x;
        const dz = agent.group.position.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4.2 && dist > 0.05) {
          const fleeX = agent.group.position.x + (dx / dist) * 5.2;
          const fleeZ = agent.group.position.z + (dz / dist) * 5.2;
          // Keep within generous forest bounds around home
          const hdx = fleeX - agent.home.x;
          const hdz = fleeZ - agent.home.z;
          const hdist = Math.hypot(hdx, hdz);
          const maxR = agent.radius + 4.0;
          agent.target.set(
            hdist > maxR ? agent.home.x + (hdx / hdist) * maxR : fleeX,
            0,
            hdist > maxR ? agent.home.z + (hdz / hdist) * maxR : fleeZ
          );
          this.setAgentState(agent, 'walk');
          agent.stateTimer = 2.4;
        }
      }

      agent.stateTimer -= dt;
      let bodyY = agent.body.position.y;

      if (agent.state === 'idle') {
        bodyY = THREE.MathUtils.lerp(bodyY, 0, Math.min(1, dt * 8));
        agent.body.rotation.z = THREE.MathUtils.lerp(agent.body.rotation.z, 0, Math.min(1, dt * 8));

        if (agent.stateTimer <= 0 && agent.hopTimer <= 0) {
          for (let attempt = 0; attempt < 8; attempt++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.sqrt(Math.random()) * agent.radius;
            const tx = agent.home.x + Math.cos(angle) * dist;
            const tz = agent.home.z + Math.sin(angle) * dist;
            if (Math.abs(tx) < 8.8 && Math.abs(tz) < 8.8) continue; // keep out of the 8x8 farm
            agent.target.set(tx, 0, tz);
            break;
          }
          this.setAgentState(agent, 'walk');
          agent.stateTimer = 4 + Math.random() * 3;
        }
      } else {
        const dx = agent.target.x - agent.group.position.x;
        const dz = agent.target.z - agent.group.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.25 || agent.stateTimer <= 0) {
          this.setAgentState(agent, 'idle');
          agent.stateTimer = 1.6 + Math.random() * 3.4;
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - agent.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          agent.group.rotation.y += diff * Math.min(1, dt * 5.0);

          const step = Math.min(dist, agent.speed * dt);
          agent.group.position.x += (dx / dist) * step;
          agent.group.position.z += (dz / dist) * step;

          if (!agent.walkAction) {
            agent.walkPhase += dt * agent.bounceFreq;
            bodyY = Math.abs(Math.sin(agent.walkPhase)) * agent.bounceAmp;
            agent.body.rotation.z = Math.sin(agent.walkPhase) * 0.06;
          }
        }
      }

      // Happy hop overrides the bounce
      if (agent.hopTimer > 0) {
        agent.hopTimer = Math.max(0, agent.hopTimer - dt);
        const t = 1 - agent.hopTimer / 0.55;
        bodyY = Math.sin(t * Math.PI) * 0.45;
        agent.body.rotation.z = Math.sin(t * Math.PI * 4) * 0.12;
      }
      agent.body.position.y = bodyY;

      if (agent.bubble && agent.bubble.visible) {
        agent.bubble.position.y =
          agent.targetHeight + 0.5 + Math.sin(this.elapsed * 3 + agent.home.x) * 0.08;
      }
    }
  }
}
