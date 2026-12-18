import * as THREE from 'three';
import {
  FURNITURE,
  getRotatedFootprint,
  type FurnitureId,
  type PlacedFurnitureItem,
} from '../config/furniture';
import { AssetManager } from '../core/AssetManager';
import type { FeedbackSystem } from '../systems/FeedbackSystem';
import type { CircleCollider } from './FarmWorld';
import { t } from '../i18n';

interface PlacedMeshEntry {
  item: PlacedFurnitureItem;
  mesh: THREE.Group;
  collider: CircleCollider | null;
}

function createWoodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#c89763';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const tone = row % 2 === 0 ? '#cf9e68' : '#c28f5b';
    ctx.fillStyle = tone;
    ctx.fillRect(0, y, 512, plankH - 2);

    // Subtle wood grain streaks
    ctx.fillStyle = 'rgba(110, 68, 32, 0.08)';
    for (let g = 0; g < 6; g++) {
      ctx.fillRect(0, y + 8 + g * 9, 512, 2);
    }

    // Plank seam
    ctx.fillStyle = 'rgba(84, 51, 23, 0.35)';
    ctx.fillRect(0, y + plankH - 2, 512, 2);

    // Vertical stagger joint
    const jointX = ((row * 173 + 90) % 440) + 36;
    ctx.fillRect(jointX, y, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createInteriorLabel(text: string, bg = 'rgba(74, 46, 25, 0.88)'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const draw = (label: string, fillBg: string) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const padX = 24;
    const padY = 20;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = 34;

    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + w - r, padY);
    ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
    ctx.lineTo(padX + w, padY + h - r);
    ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
    ctx.lineTo(padX + r, padY + h);
    ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
    ctx.lineTo(padX, padY + r);
    ctx.quadraticCurveTo(padX, padY, padX + r, padY);
    ctx.closePath();

    ctx.fillStyle = fillBg;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e7be75';
    ctx.stroke();

    ctx.fillStyle = '#fff9eb';
    ctx.font = 'bold 34px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
  };

  draw(text, bg);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(2.9, 0.7, 1);
  sprite.userData.updateLabel = (next: string) => {
    draw(next, bg);
    tex.needsUpdate = true;
  };
  return sprite;
}

export class InteriorWorld {
  public static readonly GRID_SIZE = 8;
  public static readonly TILE_SIZE = 2.0;
  public static readonly ROOM_HALF = (InteriorWorld.GRID_SIZE * InteriorWorld.TILE_SIZE) / 2; // 8.0

  public readonly group = new THREE.Group();
  public readonly exitPosition = new THREE.Vector3(0, 0, 6.9);
  public readonly spawnPosition = new THREE.Vector3(0, 0, 5.2);
  public floorHitMesh!: THREE.Mesh;
  public exitDoorGroup!: THREE.Group;

  private readonly assetManager: AssetManager;
  private readonly feedback: FeedbackSystem;

  private readonly furnitureGroup = new THREE.Group();
  private readonly placedEntries = new Map<string, PlacedMeshEntry>();
  private readonly gridOverlay: THREE.LineSegments;
  private readonly ghostHolder = new THREE.Group();
  private ghostMesh: THREE.Group | null = null;
  private ghostFurnitureId: FurnitureId | null = null;
  private ghostGx = 3;
  private ghostGz = 3;
  private ghostRot: 0 | 1 | 2 | 3 = 0;
  private ghostValid = false;
  private decorateMode = false;
  private exitLabel: THREE.Sprite | null = null;
  private elapsed = 0;

  private readonly validGhostMat = new THREE.MeshStandardMaterial({
    color: 0x45e36e,
    emissive: 0x1ea343,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.62,
    roughness: 0.5,
  });

  private readonly invalidGhostMat = new THREE.MeshStandardMaterial({
    color: 0xff5252,
    emissive: 0xc62828,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.62,
    roughness: 0.5,
  });

  constructor(assetManager: AssetManager, feedback: FeedbackSystem) {
    this.assetManager = assetManager;
    this.feedback = feedback;
    this.group.name = 'InteriorWorld';
    this.group.visible = false;

    this.buildRoomShell();
    this.buildInteriorLights();
    this.gridOverlay = this.buildGridOverlay();
    this.gridOverlay.visible = false;
    this.group.add(this.gridOverlay);

    this.furnitureGroup.name = 'InteriorFurniture';
    this.group.add(this.furnitureGroup);

    this.ghostHolder.name = 'DecorateGhost';
    this.ghostHolder.visible = false;
    this.group.add(this.ghostHolder);
  }

  public async build(): Promise<void> {
    await this.buildExitDoormat();
  }

  private buildRoomShell(): void {
    const size = InteriorWorld.GRID_SIZE * InteriorWorld.TILE_SIZE; // 16
    const half = InteriorWorld.ROOM_HALF; // 8

    // Warm oak plank floor
    const floorTex = createWoodFloorTexture();
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.82,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(size + 0.6, 0.3, size + 0.6), floorMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Invisible raycast plane at y = 0 for Decorate Mode placement
    this.floorHitMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.floorHitMesh.rotation.x = -Math.PI / 2;
    this.floorHitMesh.position.y = 0.01;
    this.group.add(this.floorHitMesh);

    // L-shaped cutaway walls (North & West ONLY so South/East stay 100% unobstructed!)
    const wallH = 4.6;
    const wallThick = 0.38;
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf7ecd7, roughness: 0.9 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x7c4e29, roughness: 0.82 });
    const windowGlassMat = new THREE.MeshStandardMaterial({
      color: 0xbfe7ff,
      emissive: 0x7ec8f2,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });

    // North wall (z = -8.19)
    const northWall = new THREE.Mesh(
      new THREE.BoxGeometry(size + wallThick * 2, wallH, wallThick),
      plasterMat
    );
    northWall.position.set(0, wallH / 2, -half - wallThick / 2);
    northWall.receiveShadow = true;
    northWall.castShadow = true;
    this.group.add(northWall);

    // North baseboard & top beam
    const northBase = new THREE.Mesh(new THREE.BoxGeometry(size + 0.2, 0.34, 0.12), trimMat);
    northBase.position.set(0, 0.17, -half + 0.04);
    const northTop = new THREE.Mesh(
      new THREE.BoxGeometry(size + wallThick * 2 + 0.12, 0.26, wallThick + 0.12),
      trimMat
    );
    northTop.position.set(0, wallH + 0.1, -half - wallThick / 2);
    this.group.add(northBase, northTop);

    // West wall (x = -8.19)
    const westWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThick, wallH, size + wallThick * 2),
      plasterMat
    );
    westWall.position.set(-half - wallThick / 2, wallH / 2, 0);
    westWall.receiveShadow = true;
    westWall.castShadow = true;
    this.group.add(westWall);

    const westBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, size + 0.2), trimMat);
    westBase.position.set(-half + 0.04, 0.17, 0);
    const westTop = new THREE.Mesh(
      new THREE.BoxGeometry(wallThick + 0.12, 0.26, size + wallThick * 2 + 0.12),
      trimMat
    );
    westTop.position.set(-half - wallThick / 2, wallH + 0.1, 0);
    this.group.add(westBase, westTop);

    // Decorative sunlit windows on North & West walls
    const addWindow = (x: number, y: number, z: number, rotY: number) => {
      const win = new THREE.Group();
      win.position.set(x, y, z);
      win.rotation.y = rotY;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.8, 0.16), trimMat);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.45, 0.2), windowGlassMat);
      const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.22), trimMat);
      const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.22), trimMat);
      win.add(frame, glass, mullionV, mullionH);
      this.group.add(win);
    };

    addWindow(-2.2, 2.55, -half + 0.02, 0);
    addWindow(3.2, 2.55, -half + 0.02, 0);
    addWindow(-half + 0.02, 2.55, 0.8, Math.PI / 2);

    // Subtle wooden skirt border around South & East edges
    const southEdge = new THREE.Mesh(new THREE.BoxGeometry(size + 0.6, 0.32, 0.25), trimMat);
    southEdge.position.set(0, -0.14, half + 0.2);
    const eastEdge = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.32, size + 0.6), trimMat);
    eastEdge.position.set(half + 0.2, -0.14, 0);
    this.group.add(southEdge, eastEdge);
  }

  private buildInteriorLights(): void {
    const hemi = new THREE.HemisphereLight(0xfff4dd, 0x8b623d, 1.25);
    hemi.position.set(0, 12, 0);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0cf, 1.2);
    sun.position.set(10, 16, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 45;
    const d = 12;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);

    const warmCeiling = new THREE.PointLight(0xffcf87, 1.4, 24, 1.4);
    warmCeiling.position.set(0, 6.2, 0);
    this.group.add(warmCeiling);
  }

  private buildGridOverlay(): THREE.LineSegments {
    const half = InteriorWorld.ROOM_HALF;
    const step = InteriorWorld.TILE_SIZE;
    const pts: THREE.Vector3[] = [];
    const y = 0.03;
    for (let i = 0; i <= InteriorWorld.GRID_SIZE; i++) {
      const p = -half + i * step;
      pts.push(new THREE.Vector3(p, y, -half), new THREE.Vector3(p, y, half));
      pts.push(new THREE.Vector3(-half, y, p), new THREE.Vector3(half, y, p));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0xfff5cc,
      transparent: true,
      opacity: 0.65,
    });
    return new THREE.LineSegments(geo, mat);
  }

  private async buildExitDoormat(): Promise<void> {
    this.exitDoorGroup = new THREE.Group();
    this.exitDoorGroup.name = 'InteriorExitDoor';
    this.exitDoorGroup.position.copy(this.exitPosition);

    try {
      const { scene } = await this.assetManager.loadNormalized(
        'assets/furniture/rugDoormat.glb',
        2.35,
        'width'
      );
      scene.position.y = 0.02;
      this.exitDoorGroup.add(scene);
    } catch {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.06, 1.1),
        new THREE.MeshStandardMaterial({ color: 0xa46635 })
      );
      fallback.position.y = 0.03;
      this.exitDoorGroup.add(fallback);
    }

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.4, 1.6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.position.y = 0.7;
    this.exitDoorGroup.add(hit);

    const label = createInteriorLabel(t('label.exitDoor'), 'rgba(84, 53, 27, 0.9)');
    label.position.set(0, 1.55, 0);
    this.exitDoorGroup.add(label);
    this.exitLabel = label;

    this.exitDoorGroup.userData.interiorInteract = 'exit';
    this.exitDoorGroup.traverse((c) => {
      c.userData.interiorInteract = 'exit';
    });

    this.group.add(this.exitDoorGroup);
  }

  public gridToWorldCenter(
    gx: number,
    gz: number,
    w: number,
    d: number
  ): THREE.Vector3 {
    const tile = InteriorWorld.TILE_SIZE;
    const x = (gx + (w - 1) / 2 - 3.5) * tile;
    const z = (gz + (d - 1) / 2 - 3.5) * tile;
    return new THREE.Vector3(x, 0, z);
  }

  public async syncPlacedFurniture(
    items: readonly PlacedFurnitureItem[],
    animateUid?: string
  ): Promise<void> {
    const keepUids = new Set(items.map((i) => i.uid));

    // Remove deleted/picked-up furniture meshes
    for (const [uid, entry] of this.placedEntries.entries()) {
      if (!keepUids.has(uid)) {
        this.furnitureGroup.remove(entry.mesh);
        this.placedEntries.delete(uid);
      }
    }

    // Add newly placed furniture meshes
    await Promise.all(
      items.map(async (item) => {
        if (this.placedEntries.has(item.uid)) return;
        const cfg = FURNITURE[item.id];
        if (!cfg) return;

        try {
          const { scene } = await this.assetManager.loadNormalized(
            cfg.modelUrl,
            cfg.targetSize,
            cfg.fitMode
          );
          const { w, d } = getRotatedFootprint(cfg, item.rot);
          const pos = this.gridToWorldCenter(item.gx, item.gz, w, d);
          scene.position.set(pos.x, cfg.isRug ? 0.018 : 0, pos.z);
          scene.rotation.y = -item.rot * (Math.PI / 2);

          if (cfg.hasLight) {
            const lampLight = new THREE.PointLight(0xffb45c, 2.2, 10, 1.6);
            lampLight.position.set(0, Math.max(1.1, cfg.targetSize * 0.85), 0);
            scene.add(lampLight);
          }

          scene.userData.furnitureUid = item.uid;
          scene.userData.furnitureId = item.id;
          scene.userData.interactRole = cfg.interactRole;
          scene.traverse((c) => {
            c.userData.furnitureUid = item.uid;
            c.userData.furnitureId = item.id;
            c.userData.interactRole = cfg.interactRole;
          });

          const collider: CircleCollider | null = cfg.isRug
            ? null
            : {
                x: pos.x,
                z: pos.z,
                radius: Math.max(w, d) * 0.68,
              };

          this.furnitureGroup.add(scene);
          this.placedEntries.set(item.uid, { item, mesh: scene, collider });

          if (animateUid === item.uid) {
            this.feedback.playPopIn(scene, 0.25);
          }
        } catch (err) {
          console.warn(`Could not place furniture ${item.id}:`, err);
        }
      })
    );
  }

  public getColliders(): CircleCollider[] {
    const out: CircleCollider[] = [];
    for (const entry of this.placedEntries.values()) {
      if (entry.collider) out.push(entry.collider);
    }
    return out;
  }

  public getFurnitureRaycastObjects(): THREE.Object3D[] {
    return Array.from(this.placedEntries.values()).map((e) => e.mesh);
  }

  public getPlacedEntryByUid(uid: string): PlacedMeshEntry | null {
    return this.placedEntries.get(uid) ?? null;
  }

  public findNearestInteractiveFurniture(
    pos: THREE.Vector3,
    maxDist: number
  ): PlacedMeshEntry | null {
    let best: PlacedMeshEntry | null = null;
    let bestD = maxDist;
    for (const entry of this.placedEntries.values()) {
      const cfg = FURNITURE[entry.item.id];
      if (!cfg?.interactRole) continue;
      const d = pos.distanceTo(entry.mesh.position);
      if (d < bestD) {
        bestD = d;
        best = entry;
      }
    }
    return best;
  }

  // ---------- Decorate Mode ----------

  public isDecorateMode(): boolean {
    return this.decorateMode;
  }

  public setDecorateMode(active: boolean): void {
    this.decorateMode = active;
    this.gridOverlay.visible = active;
    if (!active) {
      this.clearGhost();
    }
  }

  public clearGhost(): void {
    if (this.ghostMesh) {
      this.ghostHolder.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
    this.ghostFurnitureId = null;
    this.ghostHolder.visible = false;
  }

  public async selectGhostFurniture(id: FurnitureId | null): Promise<void> {
    this.clearGhost();
    if (!id || !this.decorateMode) return;
    const cfg = FURNITURE[id];
    if (!cfg) return;

    this.ghostFurnitureId = id;
    const { scene } = await this.assetManager.loadNormalized(
      cfg.modelUrl,
      cfg.targetSize,
      cfg.fitMode,
      true
    );
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.material = this.validGhostMat;
      }
    });
    this.ghostMesh = scene;
    this.ghostHolder.add(scene);
    this.ghostHolder.visible = true;
  }

  public rotateGhost(placed: readonly PlacedFurnitureItem[]): void {
    this.ghostRot = ((this.ghostRot + 1) % 4) as 0 | 1 | 2 | 3;
    this.refreshGhostTransform(placed);
  }

  public updateGhostFromWorldPoint(
    point: THREE.Vector3,
    placed: readonly PlacedFurnitureItem[]
  ): void {
    if (!this.decorateMode || !this.ghostFurnitureId) return;
    const gx = Math.floor((point.x + InteriorWorld.ROOM_HALF) / InteriorWorld.TILE_SIZE);
    const gz = Math.floor((point.z + InteriorWorld.ROOM_HALF) / InteriorWorld.TILE_SIZE);
    this.ghostGx = THREE.MathUtils.clamp(gx, 0, InteriorWorld.GRID_SIZE - 1);
    this.ghostGz = THREE.MathUtils.clamp(gz, 0, InteriorWorld.GRID_SIZE - 1);
    this.refreshGhostTransform(placed);
  }

  public refreshGhostTransform(placed: readonly PlacedFurnitureItem[]): void {
    if (!this.ghostFurnitureId || !this.ghostMesh) return;
    const cfg = FURNITURE[this.ghostFurnitureId];
    const { w, d } = getRotatedFootprint(cfg, this.ghostRot);
    const pos = this.gridToWorldCenter(this.ghostGx, this.ghostGz, w, d);

    this.ghostHolder.position.set(pos.x, cfg.isRug ? 0.04 : 0.02, pos.z);
    this.ghostMesh.rotation.y = -this.ghostRot * (Math.PI / 2);

    this.ghostValid = this.validatePlacement(
      this.ghostFurnitureId,
      this.ghostGx,
      this.ghostGz,
      this.ghostRot,
      placed
    );

    const targetMat = this.ghostValid ? this.validGhostMat : this.invalidGhostMat;
    this.ghostMesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.material = targetMat;
      }
    });
  }

  public validatePlacement(
    id: FurnitureId,
    gx: number,
    gz: number,
    rot: 0 | 1 | 2 | 3,
    placed: readonly PlacedFurnitureItem[]
  ): boolean {
    const cfg = FURNITURE[id];
    const { w, d } = getRotatedFootprint(cfg, rot);

    // 1. Inside 8x8 room bounds
    if (gx < 0 || gz < 0 || gx + w > InteriorWorld.GRID_SIZE || gz + d > InteriorWorld.GRID_SIZE) {
      return false;
    }

    // 2. Keep doorway exit mat cells (3,7) and (4,7) unobstructed
    for (let x = gx; x < gx + w; x++) {
      for (let z = gz; z < gz + d; z++) {
        if (z === 7 && (x === 3 || x === 4)) {
          return false;
        }
      }
    }

    // 3. Check overlap against same layer (rugs vs rugs, solid vs solid)
    const isRug = Boolean(cfg.isRug);
    for (const other of placed) {
      const oCfg = FURNITURE[other.id];
      if (!oCfg) continue;
      if (Boolean(oCfg.isRug) !== isRug) continue;
      const oFoot = getRotatedFootprint(oCfg, other.rot);
      const overlapX = gx < other.gx + oFoot.w && gx + w > other.gx;
      const overlapZ = gz < other.gz + oFoot.d && gz + d > other.gz;
      if (overlapX && overlapZ) {
        return false;
      }
    }

    return true;
  }

  public getGhostPlacement(): {
    valid: boolean;
    id: FurnitureId;
    gx: number;
    gz: number;
    rot: 0 | 1 | 2 | 3;
    worldPos: THREE.Vector3;
  } | null {
    if (!this.ghostFurnitureId) return null;
    const cfg = FURNITURE[this.ghostFurnitureId];
    const { w, d } = getRotatedFootprint(cfg, this.ghostRot);
    return {
      valid: this.ghostValid,
      id: this.ghostFurnitureId,
      gx: this.ghostGx,
      gz: this.ghostGz,
      rot: this.ghostRot,
      worldPos: this.gridToWorldCenter(this.ghostGx, this.ghostGz, w, d),
    };
  }

  public refreshLabels(): void {
    (this.exitLabel?.userData.updateLabel as ((s: string) => void) | undefined)?.(
      t('label.exitDoor')
    );
  }

  public setWorldLabelsVisible(visible: boolean): void {
    if (this.exitLabel) this.exitLabel.visible = visible;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.exitLabel) {
      this.exitLabel.position.y = 1.55 + Math.sin(this.elapsed * 2.6) * 0.06;
    }
  }
}
