import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import type { CircleCollider } from './FarmWorld';
import type { FeedbackSystem } from '../systems/FeedbackSystem';

export type ForagingKind = 'tree' | 'rock';

export interface SerializedForagingNode {
  id: string;
  hp: number;
  depleted: boolean;
}

export interface ForagingNode {
  id: string;
  kind: ForagingKind;
  modelUrl: string;
  position: THREE.Vector3;
  rotY: number;
  targetSize: number;
  colliderRadius: number;
  maxHp: number;
  hp: number;
  depleted: boolean;
  rootGroup: THREE.Group;
  activeMesh: THREE.Group | null;
  stumpMesh: THREE.Group | null;
  shakeTimer: number;
}

interface DebrisParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface FlyingDrop {
  mesh: THREE.Group;
  start: THREE.Vector3;
  targetProvider: () => THREE.Vector3;
  elapsed: number;
  duration: number;
}

interface NodeBlueprint {
  id: string;
  kind: ForagingKind;
  url: string;
  x: number;
  z: number;
  size: number;
  rotY: number;
}

export class ForagingSystem {
  public readonly group = new THREE.Group();
  public readonly nodes: ForagingNode[] = [];

  private readonly assetManager: AssetManager;
  private readonly feedback: FeedbackSystem | null;
  private readonly fxGroup = new THREE.Group();
  private readonly particles: DebrisParticle[] = [];
  private readonly flyingDrops: FlyingDrop[] = [];

  private readonly woodChipGeo = new THREE.BoxGeometry(0.11, 0.06, 0.16);
  private readonly woodChipMat = new THREE.MeshStandardMaterial({
    color: 0xa97445,
    roughness: 0.9,
  });
  private readonly stoneChipGeo = new THREE.DodecahedronGeometry(0.09, 0);
  private readonly stoneChipMat = new THREE.MeshStandardMaterial({
    color: 0x8f9499,
    roughness: 0.88,
  });

  constructor(assetManager: AssetManager, feedback?: FeedbackSystem) {
    this.assetManager = assetManager;
    this.feedback = feedback ?? null;
    this.group.name = 'ForagingSystem';
    this.group.add(this.fxGroup);
  }

  public getRequiredAssetUrls(): string[] {
    return [
      'assets/tools/tree-tall.glb',
      'assets/tools/tree.glb',
      'assets/tools/tree-trunk.glb',
      'assets/tools/rock-a.glb',
      'assets/tools/rock-b.glb',
      'assets/tools/rock-c.glb',
      'assets/tools/resource-wood.glb',
      'assets/tools/resource-stone.glb',
    ];
  }

  public async build(): Promise<void> {
    // 9 choppable trees & 7 mineable rocks placed in open outer clearings
    const blueprints: NodeBlueprint[] = [
      // Choppable Trees (9)
      { id: 'tree_1', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: -11.5, z: 11.4, size: 4.4, rotY: 0.3 },
      { id: 'tree_2', kind: 'tree', url: 'assets/tools/tree.glb', x: -7.2, z: 13.8, size: 3.9, rotY: 1.4 },
      { id: 'tree_3', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: 7.4, z: 13.5, size: 4.3, rotY: 2.2 },
      { id: 'tree_4', kind: 'tree', url: 'assets/tools/tree.glb', x: 12.8, z: 10.6, size: 4.0, rotY: 0.9 },
      { id: 'tree_5', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: 16.4, z: 4.4, size: 4.5, rotY: 1.9 },
      { id: 'tree_6', kind: 'tree', url: 'assets/tools/tree.glb', x: 15.2, z: -2.0, size: 3.8, rotY: 2.8 },
      { id: 'tree_7', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: -17.4, z: 9.8, size: 4.4, rotY: 0.6 },
      { id: 'tree_8', kind: 'tree', url: 'assets/tools/tree.glb', x: -17.8, z: -10.5, size: 4.0, rotY: 1.7 },
      { id: 'tree_9', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: 6.2, z: -15.4, size: 4.3, rotY: 2.5 },

      // Mineable Rocks (7)
      { id: 'rock_1', kind: 'rock', url: 'assets/tools/rock-a.glb', x: -5.8, z: 11.4, size: 1.35, rotY: 0.4 },
      { id: 'rock_2', kind: 'rock', url: 'assets/tools/rock-b.glb', x: 10.8, z: 13.2, size: 1.45, rotY: 1.5 },
      { id: 'rock_3', kind: 'rock', url: 'assets/tools/rock-c.glb', x: 14.4, z: 6.8, size: 1.3, rotY: 2.3 },
      { id: 'rock_4', kind: 'rock', url: 'assets/tools/rock-a.glb', x: -15.2, z: 11.8, size: 1.4, rotY: 0.9 },
      { id: 'rock_5', kind: 'rock', url: 'assets/tools/rock-b.glb', x: -16.8, z: -4.2, size: 1.45, rotY: 1.9 },
      { id: 'rock_6', kind: 'rock', url: 'assets/tools/rock-c.glb', x: -3.2, z: -15.2, size: 1.38, rotY: 2.7 },
      { id: 'rock_7', kind: 'rock', url: 'assets/tools/rock-a.glb', x: 12.6, z: -12.4, size: 1.42, rotY: 0.2 },

      // Wild Woods dense choppable trees (+8) & mining valley rocks (+6)
      { id: 'woods_tree_1', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: -7.5, z: -33.0, size: 4.7, rotY: 0.5 },
      { id: 'woods_tree_2', kind: 'tree', url: 'assets/tools/tree.glb', x: 8.2, z: -34.2, size: 4.3, rotY: 1.7 },
      { id: 'woods_tree_3', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: -12.8, z: -40.0, size: 4.8, rotY: 2.3 },
      { id: 'woods_tree_4', kind: 'tree', url: 'assets/tools/tree.glb', x: 12.2, z: -41.5, size: 4.4, rotY: 0.8 },
      { id: 'woods_tree_5', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: -6.5, z: -47.5, size: 4.6, rotY: 1.4 },
      { id: 'woods_tree_6', kind: 'tree', url: 'assets/tools/tree.glb', x: 6.5, z: -46.0, size: 4.5, rotY: 2.9 },
      { id: 'woods_tree_7', kind: 'tree', url: 'assets/tools/tree-tall.glb', x: -13.5, z: -50.2, size: 4.9, rotY: 0.2 },
      { id: 'woods_tree_8', kind: 'tree', url: 'assets/tools/tree.glb', x: 13.8, z: -49.5, size: 4.5, rotY: 1.1 },

      { id: 'woods_rock_1', kind: 'rock', url: 'assets/tools/rock-a.glb', x: -4.2, z: -38.5, size: 1.5, rotY: 0.7 },
      { id: 'woods_rock_2', kind: 'rock', url: 'assets/tools/rock-b.glb', x: 4.8, z: -41.2, size: 1.6, rotY: 1.8 },
      { id: 'woods_rock_3', kind: 'rock', url: 'assets/tools/rock-c.glb', x: -9.0, z: -46.8, size: 1.55, rotY: 2.4 },
      { id: 'woods_rock_4', kind: 'rock', url: 'assets/tools/rock-a.glb', x: 1.8, z: -51.5, size: 1.65, rotY: 0.3 },
      { id: 'woods_rock_5', kind: 'rock', url: 'assets/tools/rock-b.glb', x: 8.8, z: -51.2, size: 1.5, rotY: 1.3 },
      { id: 'woods_rock_6', kind: 'rock', url: 'assets/tools/rock-c.glb', x: -12.0, z: -35.8, size: 1.45, rotY: 2.1 },
    ];

    await Promise.all(
      blueprints.map(async (bp) => {
        const rootGroup = new THREE.Group();
        rootGroup.position.set(bp.x, 0, bp.z);
        rootGroup.rotation.y = bp.rotY;
        rootGroup.name = bp.id;

        const { scene: activeMesh } = await this.assetManager.loadNormalized(
          bp.url,
          bp.size,
          bp.kind === 'tree' ? 'height' : 'max'
        );
        this.tagSubtree(activeMesh, bp.id);
        rootGroup.add(activeMesh);

        let stumpMesh: THREE.Group | null = null;
        if (bp.kind === 'tree') {
          const { scene: stump } = await this.assetManager.loadNormalized(
            'assets/tools/tree-trunk.glb',
            0.52,
            'height'
          );
          stump.visible = false;
          this.tagSubtree(stump, bp.id);
          rootGroup.add(stump);
          stumpMesh = stump;
        }

        this.group.add(rootGroup);
        this.nodes.push({
          id: bp.id,
          kind: bp.kind,
          modelUrl: bp.url,
          position: new THREE.Vector3(bp.x, 0, bp.z),
          rotY: bp.rotY,
          targetSize: bp.size,
          colliderRadius: bp.kind === 'tree' ? 0.65 : 0.78,
          maxHp: 3,
          hp: 3,
          depleted: false,
          rootGroup,
          activeMesh,
          stumpMesh,
          shakeTimer: 0,
        });
      })
    );
  }

  private tagSubtree(obj: THREE.Object3D, nodeId: string): void {
    obj.userData.foragingNodeId = nodeId;
    obj.traverse((child) => {
      child.userData.foragingNodeId = nodeId;
    });
  }

  public getNodeById(id: string): ForagingNode | null {
    return this.nodes.find((n) => n.id === id) ?? null;
  }

  public getRaycastObjects(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    for (const node of this.nodes) {
      if (!node.depleted && node.activeMesh) {
        list.push(node.activeMesh);
      }
    }
    return list;
  }

  public getActiveColliders(): CircleCollider[] {
    const out: CircleCollider[] = [];
    for (const node of this.nodes) {
      if (!node.depleted) {
        out.push({
          x: node.position.x,
          z: node.position.z,
          radius: node.colliderRadius,
        });
      } else if (node.kind === 'tree') {
        // Stump has a smaller collider
        out.push({
          x: node.position.x,
          z: node.position.z,
          radius: 0.42,
        });
      }
    }
    return out;
  }

  public findNearestActiveNode(pos: THREE.Vector3, maxDistance: number): ForagingNode | null {
    let best: ForagingNode | null = null;
    let bestDist = maxDistance;
    for (const node of this.nodes) {
      if (node.depleted) continue;
      const d = pos.distanceTo(node.position);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  /**
   * Strikes a foraging node. Returns hit outcome and resource drop if broken.
   */
  public hitNode(
    node: ForagingNode,
    damage: number,
    toolLevel: 1 | 2,
    playerPosProvider: () => THREE.Vector3
  ): {
    broken: boolean;
    remainingHp: number;
    dropKind?: 'wood' | 'stone';
    dropAmount?: number;
  } {
    if (node.depleted) {
      return { broken: false, remainingHp: 0 };
    }

    node.hp = Math.max(0, node.hp - damage);
    node.shakeTimer = 0.22;
    this.feedback?.playHitSquash(node.rootGroup, 0.15);
    this.feedback?.triggerCameraShake(node.hp === 0 ? 0.16 : 0.1, 0.13);

    if (this.feedback) {
      this.feedback.spawnParticles(
        node.position,
        node.kind === 'tree' ? 'wood' : 'stone',
        node.hp === 0 ? 12 : 8
      );
    } else {
      this.spawnHitParticles(node.position, node.kind, node.hp === 0 ? 12 : 8);
    }

    if (node.hp > 0) {
      return { broken: false, remainingHp: node.hp };
    }

    // Depleted!
    node.depleted = true;
    this.syncNodeVisual(node);
    if (node.stumpMesh) {
      this.feedback?.playPopIn(node.stumpMesh, 0.24);
    }

    const dropKind: 'wood' | 'stone' = node.kind === 'tree' ? 'wood' : 'stone';
    const baseAmount = node.kind === 'tree' ? 3 : 2;
    const dropAmount = baseAmount + (toolLevel >= 2 ? 1 : 0);

    void this.spawnFlyingDrop(node.position, dropKind, playerPosProvider);

    return {
      broken: true,
      remainingHp: 0,
      dropKind,
      dropAmount,
    };
  }

  private syncNodeVisual(node: ForagingNode): void {
    if (node.activeMesh) {
      node.activeMesh.visible = !node.depleted;
    }
    if (node.stumpMesh) {
      node.stumpMesh.visible = node.depleted;
    }
  }

  private spawnHitParticles(origin: THREE.Vector3, kind: ForagingKind, count: number): void {
    const geo = kind === 'tree' ? this.woodChipGeo : this.stoneChipGeo;
    const mat = kind === 'tree' ? this.woodChipMat : this.stoneChipMat;

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.2 + Math.random() * 0.45;
      mesh.position.set(
        origin.x + Math.cos(angle) * spread,
        kind === 'tree' ? 0.9 + Math.random() * 0.7 : 0.45 + Math.random() * 0.4,
        origin.z + Math.sin(angle) * spread
      );

      const speed = 1.6 + Math.random() * 1.8;
      this.fxGroup.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.2 + Math.random() * 2.0,
          Math.sin(angle) * speed
        ),
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10
        ),
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private async spawnFlyingDrop(
    origin: THREE.Vector3,
    kind: 'wood' | 'stone',
    targetProvider: () => THREE.Vector3
  ): Promise<void> {
    try {
      const url =
        kind === 'wood'
          ? 'assets/tools/resource-wood.glb'
          : 'assets/tools/resource-stone.glb';
      const { scene } = await this.assetManager.loadNormalized(url, 0.55, 'max');
      const start = origin.clone().add(new THREE.Vector3(0, 0.8, 0));
      scene.position.copy(start);
      this.fxGroup.add(scene);

      this.flyingDrops.push({
        mesh: scene,
        start,
        targetProvider,
        elapsed: 0,
        duration: 0.58,
      });
    } catch {
      // Optional drop animation
    }
  }

  /**
   * Called overnight: each depleted tree stump or empty rock spot has a 40% chance to regrow/respawn.
   */
  public advanceNight(): { regrownTrees: number; respawnedRocks: number } {
    let regrownTrees = 0;
    let respawnedRocks = 0;

    for (const node of this.nodes) {
      if (!node.depleted) continue;
      if (Math.random() < 0.4) {
        node.depleted = false;
        node.hp = node.maxHp;
        this.syncNodeVisual(node);
        if (node.kind === 'tree') regrownTrees++;
        else respawnedRocks++;
      }
    }

    return { regrownTrees, respawnedRocks };
  }

  public update(dt: number): void {
    // Shake animations on hit nodes
    for (const node of this.nodes) {
      if (node.shakeTimer > 0) {
        node.shakeTimer = Math.max(0, node.shakeTimer - dt);
        const intensity = (node.shakeTimer / 0.28) * 0.14;
        const osc = Math.sin(node.shakeTimer * 65);
        node.rootGroup.rotation.z = osc * intensity;
        node.rootGroup.rotation.x = Math.cos(node.shakeTimer * 52) * intensity * 0.6;
        if (node.shakeTimer <= 0) {
          node.rootGroup.rotation.z = 0;
          node.rootGroup.rotation.x = 0;
        }
      }
    }

    // Debris particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.fxGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.rotation.x += p.rotSpeed.x * dt;
      p.mesh.rotation.y += p.rotSpeed.y * dt;
      p.mesh.rotation.z += p.rotSpeed.z * dt;
      const remain = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, remain));
    }

    // Flying resource pickups arcing toward the farmer
    for (let i = this.flyingDrops.length - 1; i >= 0; i--) {
      const d = this.flyingDrops[i];
      d.elapsed += dt;
      const t = Math.min(1, d.elapsed / d.duration);
      const ease = t * t * (3 - 2 * t);
      const target = d.targetProvider().clone().add(new THREE.Vector3(0, 1.0, 0));
      d.mesh.position.lerpVectors(d.start, target, ease);
      d.mesh.position.y += Math.sin(t * Math.PI) * 1.45;
      d.mesh.rotation.y += dt * 7;
      d.mesh.scale.setScalar(1 - Math.max(0, (t - 0.72) / 0.28) * 0.8);

      if (t >= 1) {
        this.fxGroup.remove(d.mesh);
        this.flyingDrops.splice(i, 1);
      }
    }
  }

  public serialize(): SerializedForagingNode[] {
    return this.nodes
      .filter((n) => n.depleted || n.hp < n.maxHp)
      .map((n) => ({
        id: n.id,
        hp: n.hp,
        depleted: n.depleted,
      }));
  }

  public deserialize(saved: SerializedForagingNode[] | undefined): void {
    const map = new Map<string, SerializedForagingNode>();
    if (Array.isArray(saved)) {
      for (const item of saved) {
        if (item && typeof item.id === 'string') {
          map.set(item.id, item);
        }
      }
    }

    for (const node of this.nodes) {
      const state = map.get(node.id);
      if (state) {
        node.depleted = Boolean(state.depleted);
        node.hp = node.depleted
          ? 0
          : Math.min(node.maxHp, Math.max(1, Math.floor(state.hp ?? node.maxHp)));
      } else {
        node.depleted = false;
        node.hp = node.maxHp;
      }
      node.shakeTimer = 0;
      node.rootGroup.rotation.x = 0;
      node.rootGroup.rotation.z = 0;
      this.syncNodeVisual(node);
    }
  }
}
