import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import type { CircleCollider } from '../world/FarmWorld';

export type HeldToolVisual = 'none' | 'hoe' | 'bucket' | 'axe' | 'pickaxe';

interface PendingMoveAction {
  target: THREE.Vector3;
  stopDistance: number;
  onArrive: () => void;
}

export class PlayerController {
  public readonly group = new THREE.Group();
  public readonly position = this.group.position;

  private readonly assetManager: AssetManager;
  private readonly audio: AudioManager;
  private readonly keys = new Set<string>();

  private modelGroup: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private isWalkingAnim = false;

  private readonly handPivot = new THREE.Group();
  private readonly toolMeshes = new Map<string, THREE.Group>();
  private currentTool: HeldToolVisual = 'hoe';
  private currentToolUpgraded = false;

  private actionAnimTimer = 0;
  private actionAnimType: 'swing' | 'pour' = 'swing';
  private walkPhase = 0;
  private pendingAction: PendingMoveAction | null = null;

  private readonly moveSpeed = 6.8;
  private mapBoundX = 56.0;
  private mapBoundZ = 56.0;
  private readonly playerRadius = 0.55;

  constructor(assetManager: AssetManager, audio: AudioManager) {
    this.assetManager = assetManager;
    this.audio = audio;
    this.group.name = 'Player';
    this.group.position.set(0, 0, 9.6);
    this.group.rotation.y = Math.PI; // Facing north toward the farm

    this.handPivot.name = 'RightHandPivot';
    this.handPivot.position.set(-0.38, 0.86, 0.28);
    this.group.add(this.handPivot);

    this.bindKeyboard();
  }

  public getRequiredAssetUrls(): string[] {
    return [
      'assets/characters/character-worker.glb',
      'assets/tools/tool-hoe.glb',
      'assets/tools/tool-hoe-upgraded.glb',
      'assets/tools/tool-axe.glb',
      'assets/tools/tool-axe-upgraded.glb',
      'assets/tools/tool-pickaxe.glb',
      'assets/tools/tool-pickaxe-upgraded.glb',
      'assets/tools/bucket.glb',
    ];
  }

  public async build(): Promise<void> {
    const [
      charRes,
      hoeRes,
      hoeUpRes,
      axeRes,
      axeUpRes,
      pickRes,
      pickUpRes,
      bucketRes,
    ] = await Promise.all([
      this.assetManager.loadNormalized('assets/characters/character-worker.glb', 1.65, 'height'),
      this.assetManager.loadNormalized('assets/tools/tool-hoe.glb', 1.05, 'height'),
      this.assetManager.loadNormalized('assets/tools/tool-hoe-upgraded.glb', 1.12, 'height'),
      this.assetManager.loadNormalized('assets/tools/tool-axe.glb', 1.0, 'height'),
      this.assetManager.loadNormalized('assets/tools/tool-axe-upgraded.glb', 1.08, 'height'),
      this.assetManager.loadNormalized('assets/tools/tool-pickaxe.glb', 1.02, 'height'),
      this.assetManager.loadNormalized('assets/tools/tool-pickaxe-upgraded.glb', 1.1, 'height'),
      this.assetManager.loadNormalized('assets/tools/bucket.glb', 0.44, 'height'),
    ]);

    this.modelGroup = charRes.scene;
    this.group.add(this.modelGroup);

    if (charRes.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(this.modelGroup);
      const walkClip = charRes.animations.find((a) => /walk|sprint|run/i.test(a.name));
      const idleClip =
        charRes.animations.find((a) => a.name.toLowerCase() === 'idle') ??
        charRes.animations.find((a) => /idle|static/i.test(a.name)) ??
        charRes.animations[0];
      if (walkClip) this.walkAction = this.mixer.clipAction(walkClip);
      if (idleClip) {
        this.idleAction = this.mixer.clipAction(idleClip);
        this.idleAction.play();
      }
    }

    const mountLongTool = (key: string, mesh: THREE.Group) => {
      mesh.position.set(0, -0.35, 0.12);
      mesh.rotation.set(Math.PI * 0.22, 0, -0.15);
      mesh.visible = false;
      this.handPivot.add(mesh);
      this.toolMeshes.set(key, mesh);
    };

    mountLongTool('hoe_1', hoeRes.scene);
    mountLongTool('hoe_2', hoeUpRes.scene);
    mountLongTool('axe_1', axeRes.scene);
    mountLongTool('axe_2', axeUpRes.scene);
    mountLongTool('pickaxe_1', pickRes.scene);
    mountLongTool('pickaxe_2', pickUpRes.scene);

    bucketRes.scene.position.set(0, -0.36, 0.08);
    bucketRes.scene.rotation.set(0.08, 0, 0);
    bucketRes.scene.visible = false;
    this.handPivot.add(bucketRes.scene);
    this.toolMeshes.set('bucket_1', bucketRes.scene);

    this.setHeldTool(this.currentTool, this.currentToolUpgraded);
  }

  public setBounds(boundX: number, boundZ: number): void {
    this.mapBoundX = boundX;
    this.mapBoundZ = boundZ;
  }

  public setHeldTool(tool: HeldToolVisual, upgraded = false): void {
    this.currentTool = tool;
    this.currentToolUpgraded = upgraded;

    for (const mesh of this.toolMeshes.values()) {
      mesh.visible = false;
    }

    if (tool === 'none') return;
    if (tool === 'bucket') {
      const m = this.toolMeshes.get('bucket_1');
      if (m) m.visible = true;
      return;
    }

    const key = `${tool}_${upgraded ? '2' : '1'}`;
    const target = this.toolMeshes.get(key) ?? this.toolMeshes.get(`${tool}_1`);
    if (target) target.visible = true;
  }

  public triggerToolAnimation(type: 'swing' | 'pour'): void {
    this.actionAnimType = type;
    this.actionAnimTimer = 0.34;
  }

  public faceTowards(targetX: number, targetZ: number): void {
    const dx = targetX - this.group.position.x;
    const dz = targetZ - this.group.position.z;
    if (Math.hypot(dx, dz) > 0.05) {
      this.group.rotation.y = Math.atan2(dx, dz);
    }
  }

  public moveAndExecute(target: THREE.Vector3, stopDistance: number, onArrive: () => void): void {
    const dist = Math.hypot(
      target.x - this.group.position.x,
      target.z - this.group.position.z
    );
    if (dist <= stopDistance) {
      this.pendingAction = null;
      this.faceTowards(target.x, target.z);
      onArrive();
      return;
    }
    this.pendingAction = {
      target: target.clone(),
      stopDistance,
      onArrive,
    };
  }

  public cancelPendingAction(): void {
    this.pendingAction = null;
  }

  public getFrontPosition(distance = 1.45): THREE.Vector3 {
    const yaw = this.group.rotation.y;
    return new THREE.Vector3(
      this.group.position.x + Math.sin(yaw) * distance,
      0,
      this.group.position.z + Math.cos(yaw) * distance
    );
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  public update(dt: number, cameraYaw: number, colliders: CircleCollider[], inputBlocked: boolean): void {
    let moveX = 0;
    let moveZ = 0;

    if (!inputBlocked) {
      let forwardInput = 0;
      let rightInput = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rightInput += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rightInput -= 1;

      if (forwardInput !== 0 || rightInput !== 0) {
        this.pendingAction = null;
        const fwdX = -Math.sin(cameraYaw);
        const fwdZ = -Math.cos(cameraYaw);
        const rgtX = Math.cos(cameraYaw);
        const rgtZ = -Math.sin(cameraYaw);

        moveX = fwdX * forwardInput + rgtX * rightInput;
        moveZ = fwdZ * forwardInput + rgtZ * rightInput;
        const len = Math.hypot(moveX, moveZ);
        if (len > 0.001) {
          moveX /= len;
          moveZ /= len;
        }
      } else if (this.pendingAction) {
        const dx = this.pendingAction.target.x - this.group.position.x;
        const dz = this.pendingAction.target.z - this.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= this.pendingAction.stopDistance) {
          const cb = this.pendingAction.onArrive;
          const targetX = this.pendingAction.target.x;
          const targetZ = this.pendingAction.target.z;
          this.pendingAction = null;
          this.faceTowards(targetX, targetZ);
          cb();
        } else {
          moveX = dx / dist;
          moveZ = dz / dist;
        }
      }
    }

    const isMoving = Math.hypot(moveX, moveZ) > 0.01;

    if (isMoving) {
      const nextX = THREE.MathUtils.clamp(
        this.group.position.x + moveX * this.moveSpeed * dt,
        -this.mapBoundX,
        this.mapBoundX
      );
      const nextZ = THREE.MathUtils.clamp(
        this.group.position.z + moveZ * this.moveSpeed * dt,
        -this.mapBoundZ,
        this.mapBoundZ
      );

      let resolvedX = nextX;
      let resolvedZ = nextZ;
      for (const col of colliders) {
        const dx = resolvedX - col.x;
        const dz = resolvedZ - col.z;
        const dist = Math.hypot(dx, dz);
        const minDist = col.radius + this.playerRadius;
        if (dist < minDist && dist > 0.0001) {
          const push = minDist - dist;
          resolvedX += (dx / dist) * push;
          resolvedZ += (dz / dist) * push;
        }
      }

      this.group.position.x = resolvedX;
      this.group.position.z = resolvedZ;

      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1, dt * 13);

      this.audio.playFootstep();
    }

    if (this.mixer) {
      this.mixer.update(dt);
      if (this.walkAction && this.idleAction) {
        if (isMoving && !this.isWalkingAnim) {
          this.isWalkingAnim = true;
          this.idleAction.fadeOut(0.15);
          this.walkAction.reset().fadeIn(0.15).play();
        } else if (!isMoving && this.isWalkingAnim) {
          this.isWalkingAnim = false;
          this.walkAction.fadeOut(0.15);
          this.idleAction.reset().fadeIn(0.15).play();
        }
      }
    }

    if (this.modelGroup) {
      if (isMoving) {
        this.walkPhase += dt * 11;
        if (!this.walkAction) {
          this.modelGroup.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.09;
          this.modelGroup.rotation.z = Math.sin(this.walkPhase) * 0.05;
        }
      } else if (!this.walkAction) {
        this.modelGroup.position.y = THREE.MathUtils.lerp(this.modelGroup.position.y, 0, Math.min(1, dt * 10));
        this.modelGroup.rotation.z = THREE.MathUtils.lerp(this.modelGroup.rotation.z, 0, Math.min(1, dt * 10));
      }
    }

    if (this.actionAnimTimer > 0) {
      this.actionAnimTimer = Math.max(0, this.actionAnimTimer - dt);
      const t = 1 - this.actionAnimTimer / 0.34;
      const arc = Math.sin(t * Math.PI);
      if (this.actionAnimType === 'swing') {
        this.handPivot.rotation.x = arc * 1.4;
        this.handPivot.rotation.z = -arc * 0.25;
      } else {
        this.handPivot.rotation.x = arc * 0.85;
        this.handPivot.rotation.z = arc * 0.55;
      }
    } else {
      const idleBob = isMoving ? Math.sin(this.walkPhase) * 0.14 : 0;
      this.handPivot.rotation.x = THREE.MathUtils.lerp(this.handPivot.rotation.x, idleBob, Math.min(1, dt * 12));
      this.handPivot.rotation.z = THREE.MathUtils.lerp(this.handPivot.rotation.z, 0, Math.min(1, dt * 12));
    }
  }
}
