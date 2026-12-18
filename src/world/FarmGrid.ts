import * as THREE from 'three';
import { CROPS, getCropStageInfo, type CropId } from '../config/crops';
import type { SprinklerKind } from '../config/recipes';
import { AssetManager } from '../core/AssetManager';
import type { FeedbackSystem } from '../systems/FeedbackSystem';

export type PlotState = 'EMPTY' | 'TILLED' | 'PLANTED';

export interface SerializedSprinkler {
  col: number;
  row: number;
  kind: SprinklerKind;
}

export interface SerializedPlot {
  col: number;
  row: number;
  state: PlotState;
  cropId: CropId | null;
  daysGrown: number;
  watered: boolean;
}

export interface FarmPlot {
  index: number;
  /** Signed coordinates: 0..5 = original 6x6 inner field; -1 and 6 = expanded 8x8 outer ring */
  col: number;
  row: number;
  isOuterRing: boolean;
  active: boolean;
  center: THREE.Vector3;
  state: PlotState;
  cropId: CropId | null;
  daysGrown: number;
  watered: boolean;
  sprinklerKind: SprinklerKind | null;
  sprinklerMesh: THREE.Group | null;
  sprinklerHead: THREE.Object3D | null;
  hitMesh: THREE.Mesh;
  soilMesh: THREE.Group | null;
  soilOriginalColors: Map<THREE.Material, THREE.Color>;
  cropMesh: THREE.Group | null;
  matureBeacon: THREE.Group | null;
}

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class FarmGrid {
  public static readonly BASE_SIZE = 6;
  public static readonly EXPANDED_SIZE = 8;
  public static readonly TILE_SIZE = 2.0;

  public readonly group = new THREE.Group();
  public readonly plots: FarmPlot[] = [];
  public hitMeshes: THREE.Mesh[] = [];

  private readonly assetManager: AssetManager;
  private readonly feedback: FeedbackSystem | null;
  private readonly borderGroup = new THREE.Group();
  private readonly hoverFrames: THREE.Group[] = [];
  private readonly sprinklerRangeFrames: THREE.Group[] = [];
  private readonly sprinklerGhostHolder = new THREE.Group();
  private sprinklerGhostBasic: THREE.Group | null = null;
  private sprinklerGhostQuality: THREE.Group | null = null;
  private readonly sprinklerValidGhostMat = new THREE.MeshStandardMaterial({
    color: 0x45e36e,
    emissive: 0x1ea343,
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0.62,
    roughness: 0.4,
  });
  private readonly sprinklerInvalidGhostMat = new THREE.MeshStandardMaterial({
    color: 0xff5252,
    emissive: 0xc62828,
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0.62,
    roughness: 0.4,
  });
  private sprinklerSprayTimer = 0;
  private sprinklerParticleAcc = 0;
  private readonly particleGroup = new THREE.Group();
  private readonly particles: Particle[] = [];
  private hoveredPlots: FarmPlot[] = [];
  private expanded = false;
  private elapsed = 0;

  private readonly waterDropGeo = new THREE.SphereGeometry(0.065, 6, 6);
  private readonly waterDropMat = new THREE.MeshStandardMaterial({
    color: 0x55c4ff,
    emissive: 0x197bbd,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  private readonly dirtPuffGeo = new THREE.DodecahedronGeometry(0.075, 0);
  private readonly dirtPuffMat = new THREE.MeshStandardMaterial({
    color: 0x9b6b43,
    roughness: 0.95,
  });
  private readonly harvestSparkGeo = new THREE.OctahedronGeometry(0.08, 0);
  private readonly harvestSparkMat = new THREE.MeshStandardMaterial({
    color: 0xffe066,
    emissive: 0xf4a922,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });

  constructor(assetManager: AssetManager, feedback?: FeedbackSystem) {
    this.assetManager = assetManager;
    this.feedback = feedback ?? null;
    this.group.name = 'FarmGrid';
    this.group.add(this.borderGroup);
    this.group.add(this.particleGroup);

    this.createPlots();
    this.rebuildFieldBorder();

    // Support up to 3 simultaneous hover frames (for Lv.2 Hoe 1x3 tilling preview)
    for (let i = 0; i < 3; i++) {
      const frame = this.createHoverFrame();
      frame.visible = false;
      this.hoverFrames.push(frame);
      this.group.add(frame);
    }

    // Light-blue coverage highlight frames for Sprinkler placement preview (up to 8 tiles)
    for (let i = 0; i < 8; i++) {
      const frame = this.createHoverFrame(0x69d2ff, 0x74d8ff);
      frame.visible = false;
      this.sprinklerRangeFrames.push(frame);
      this.group.add(frame);
    }

    this.sprinklerGhostBasic = this.createSprinklerMesh('basic', this.sprinklerValidGhostMat);
    this.sprinklerGhostQuality = this.createSprinklerMesh('quality', this.sprinklerValidGhostMat);
    this.sprinklerGhostBasic.visible = false;
    this.sprinklerGhostQuality.visible = false;
    this.sprinklerGhostHolder.add(this.sprinklerGhostBasic, this.sprinklerGhostQuality);
    this.sprinklerGhostHolder.visible = false;
    this.group.add(this.sprinklerGhostHolder);
  }

  public isExpanded(): boolean {
    return this.expanded;
  }

  public setExpanded(nextExpanded: boolean, celebrate = false): void {
    if (this.expanded === nextExpanded) return;
    this.expanded = nextExpanded;
    for (const plot of this.plots) {
      plot.active = !plot.isOuterRing || this.expanded;
      plot.hitMesh.visible = plot.active;
      if (celebrate && plot.isOuterRing && plot.active) {
        this.spawnBurst(plot.center, 'harvest', 3);
      }
    }
    this.rebuildHitMeshes();
    this.rebuildFieldBorder();
  }

  private rebuildFieldBorder(): void {
    while (this.borderGroup.children.length > 0) {
      this.borderGroup.remove(this.borderGroup.children[0]);
    }

    const dim = this.expanded ? FarmGrid.EXPANDED_SIZE : FarmGrid.BASE_SIZE;
    const totalW = dim * FarmGrid.TILE_SIZE;
    const totalH = dim * FarmGrid.TILE_SIZE;

    const pad = 0.25;
    const bedGeo = new THREE.PlaneGeometry(totalW + pad * 2, totalH + pad * 2);
    const bedMat = new THREE.MeshStandardMaterial({
      color: 0x72ac4e,
      roughness: 0.96,
      metalness: 0,
    });
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = 0.012;
    bed.receiveShadow = true;
    this.borderGroup.add(bed);

    const linePoints: THREE.Vector3[] = [];
    const halfW = totalW / 2;
    const halfH = totalH / 2;
    const y = 0.025;
    for (let c = 0; c <= dim; c++) {
      const x = -halfW + c * FarmGrid.TILE_SIZE;
      linePoints.push(new THREE.Vector3(x, y, -halfH), new THREE.Vector3(x, y, halfH));
    }
    for (let r = 0; r <= dim; r++) {
      const z = -halfH + r * FarmGrid.TILE_SIZE;
      linePoints.push(new THREE.Vector3(-halfW, y, z), new THREE.Vector3(halfW, y, z));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePoints);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xb7df8c,
      transparent: true,
      opacity: 0.48,
    });
    const gridLines = new THREE.LineSegments(lineGeo, lineMat);
    this.borderGroup.add(gridLines);
  }

  private createPlots(): void {
    const hitGeo = new THREE.PlaneGeometry(FarmGrid.TILE_SIZE * 0.98, FarmGrid.TILE_SIZE * 0.98);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // Coordinates -1..6 so 0..5 matches original 6x6 coordinates identically!
    let index = 0;
    for (let row = -1; row <= 6; row++) {
      for (let col = -1; col <= 6; col++) {
        const x = (col - 2.5) * FarmGrid.TILE_SIZE;
        const z = (row - 2.5) * FarmGrid.TILE_SIZE;
        const center = new THREE.Vector3(x, 0, z);
        const isOuterRing = col < 0 || col > 5 || row < 0 || row > 5;
        const active = !isOuterRing;

        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.rotation.x = -Math.PI / 2;
        hitMesh.position.set(x, 0.03, z);
        hitMesh.visible = active;
        hitMesh.userData.plotIndex = index;
        this.group.add(hitMesh);

        this.plots.push({
          index,
          col,
          row,
          isOuterRing,
          active,
          center,
          state: 'EMPTY',
          cropId: null,
          daysGrown: 0,
          watered: false,
          sprinklerKind: null,
          sprinklerMesh: null,
          sprinklerHead: null,
          hitMesh,
          soilMesh: null,
          soilOriginalColors: new Map(),
          cropMesh: null,
          matureBeacon: null,
        });
        index++;
      }
    }

    this.rebuildHitMeshes();
  }

  private rebuildHitMeshes(): void {
    this.hitMeshes = this.plots.filter((p) => p.active).map((p) => p.hitMesh);
  }

  private createHoverFrame(borderHex = 0xfff08a, fillHex = 0xfff5a8): THREE.Group {
    const frame = new THREE.Group();
    const s = FarmGrid.TILE_SIZE * 0.95;
    const thick = 0.09;
    const barMat = new THREE.MeshBasicMaterial({
      color: borderHex,
      transparent: true,
      opacity: 0.92,
    });

    const top = new THREE.Mesh(new THREE.BoxGeometry(s, 0.04, thick), barMat);
    top.position.set(0, 0.09, -s / 2);
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(s, 0.04, thick), barMat);
    bottom.position.set(0, 0.09, s / 2);
    const left = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.04, s), barMat);
    left.position.set(-s / 2, 0.09, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.04, s), barMat);
    right.position.set(s / 2, 0.09, 0);

    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(s - thick, s - thick),
      new THREE.MeshBasicMaterial({
        color: fillHex,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.06;

    frame.add(top, bottom, left, right, fill);
    return frame;
  }

  /** Procedural Low-Poly 3D Sprinkler (octagonal base + riser pipe + rotating T-bar nozzles) */
  private createSprinklerMesh(
    kind: SprinklerKind,
    overrideMat?: THREE.Material
  ): THREE.Group {
    const root = new THREE.Group();
    const baseMat =
      overrideMat ??
      new THREE.MeshStandardMaterial({
        color: kind === 'quality' ? 0x4b535e : 0x6c655c,
        roughness: 0.72,
        metalness: 0.25,
      });
    const pipeMat =
      overrideMat ??
      new THREE.MeshStandardMaterial({
        color: kind === 'quality' ? 0xc8d4e0 : 0xc67c46,
        roughness: 0.38,
        metalness: 0.65,
      });
    const goldMat =
      overrideMat ??
      new THREE.MeshStandardMaterial({
        color: 0xf4be37,
        emissive: 0x7c5306,
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.75,
      });

    // Base plinth
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.2, 8), baseMat);
    base.position.y = 0.1;
    base.castShadow = !overrideMat;
    base.receiveShadow = !overrideMat;
    root.add(base);

    // Quality sprinkler gets a distinct gleaming gold collar ring
    if (kind === 'quality') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 6, 12), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.21;
      ring.castShadow = !overrideMat;
      root.add(ring);
    }

    // Vertical riser pipe
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.52, 8), pipeMat);
    pipe.position.y = 0.44;
    pipe.castShadow = !overrideMat;
    root.add(pipe);

    // Rotating T-bar dual-nozzle head
    const head = new THREE.Group();
    head.name = 'SprinklerHead';
    head.position.y = 0.72;

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 8), kind === 'quality' ? goldMat : pipeMat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.08), pipeMat);
    const tipL = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.12, 6), kind === 'quality' ? goldMat : baseMat);
    tipL.position.set(-0.29, 0.03, 0);
    tipL.rotation.z = Math.PI / 3;
    const tipR = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.12, 6), kind === 'quality' ? goldMat : baseMat);
    tipR.position.set(0.29, 0.03, 0);
    tipR.rotation.z = -Math.PI / 3;

    head.add(hub, bar, tipL, tipR);
    root.add(head);
    return root;
  }

  public getSprinklerCoverage(col: number, row: number, kind: SprinklerKind): FarmPlot[] {
    const offsets: Array<[number, number]> =
      kind === 'basic'
        ? [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
          ]
        : [
            [-1, -1],
            [0, -1],
            [1, -1],
            [-1, 0],
            [1, 0],
            [-1, 1],
            [0, 1],
            [1, 1],
          ];
    const covered: FarmPlot[] = [];
    for (const [dc, dr] of offsets) {
      const p = this.getPlotByCoord(col + dc, row + dr);
      if (p) covered.push(p);
    }
    return covered;
  }

  public canPlaceSprinkler(plot: FarmPlot): boolean {
    return plot.active && plot.state !== 'PLANTED' && !plot.sprinklerKind;
  }

  public setSprinklerPreview(plot: FarmPlot | null, kind: SprinklerKind | null): void {
    if (!plot || !kind) {
      this.sprinklerGhostHolder.visible = false;
      for (const f of this.sprinklerRangeFrames) f.visible = false;
      return;
    }

    const valid = this.canPlaceSprinkler(plot);
    const ghostMat = valid ? this.sprinklerValidGhostMat : this.sprinklerInvalidGhostMat;

    if (this.sprinklerGhostBasic && this.sprinklerGhostQuality) {
      this.sprinklerGhostBasic.visible = kind === 'basic';
      this.sprinklerGhostQuality.visible = kind === 'quality';
      const activeGhost = kind === 'basic' ? this.sprinklerGhostBasic : this.sprinklerGhostQuality;
      activeGhost.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.material = ghostMat;
      });
    }
    this.sprinklerGhostHolder.position.set(plot.center.x, 0.04, plot.center.z);
    this.sprinklerGhostHolder.visible = true;

    const covered = this.getSprinklerCoverage(plot.col, plot.row, kind);
    for (let i = 0; i < this.sprinklerRangeFrames.length; i++) {
      const f = this.sprinklerRangeFrames[i];
      const p = covered[i];
      if (p) {
        f.visible = true;
        f.position.set(p.center.x, 0.01, p.center.z);
      } else {
        f.visible = false;
      }
    }
  }

  public placeSprinkler(plot: FarmPlot, kind: SprinklerKind, animate = true): boolean {
    if (!this.canPlaceSprinkler(plot)) return false;
    const mesh = this.createSprinklerMesh(kind);
    mesh.position.set(plot.center.x, 0.03, plot.center.z);
    this.group.add(mesh);
    plot.sprinklerKind = kind;
    plot.sprinklerMesh = mesh;
    plot.sprinklerHead = mesh.getObjectByName('SprinklerHead') ?? null;
    if (animate) {
      this.feedback?.playPopIn(mesh, 0.25);
    }
    return true;
  }

  public removeSprinkler(plot: FarmPlot): SprinklerKind | null {
    if (!plot.sprinklerKind) return null;
    const kind = plot.sprinklerKind;
    if (plot.sprinklerMesh) {
      this.group.remove(plot.sprinklerMesh);
      plot.sprinklerMesh = null;
      plot.sprinklerHead = null;
    }
    plot.sprinklerKind = null;
    return kind;
  }

  /** Waters all active tilled/planted tiles within range of placed sprinklers and starts spray VFX */
  public runSprinklersMorning(): { sprinklerCount: number; wateredPlots: number } {
    let sprinklerCount = 0;
    let wateredPlots = 0;
    for (const plot of this.plots) {
      if (!plot.active || !plot.sprinklerKind) continue;
      sprinklerCount++;
      const covered = this.getSprinklerCoverage(plot.col, plot.row, plot.sprinklerKind);
      for (const target of covered) {
        if (target.state !== 'EMPTY' && !target.watered) {
          target.watered = true;
          this.applySoilMoistureVisual(target);
          wateredPlots++;
        }
      }
    }
    if (sprinklerCount > 0) {
      this.sprinklerSprayTimer = 2.6;
    }
    return { sprinklerCount, wateredPlots };
  }

  public triggerSprinklerSpray(duration = 2.4): void {
    const hasAny = this.plots.some((p) => p.active && p.sprinklerKind);
    if (hasAny) {
      this.sprinklerSprayTimer = Math.max(this.sprinklerSprayTimer, duration);
    }
  }

  public setHoveredPlots(plots: FarmPlot[]): void {
    this.hoveredPlots = plots.filter((p) => p.active);
    for (let i = 0; i < this.hoverFrames.length; i++) {
      const frame = this.hoverFrames[i];
      const plot = this.hoveredPlots[i];
      if (!plot) {
        frame.visible = false;
      } else {
        frame.visible = true;
        frame.position.set(plot.center.x, 0, plot.center.z);
      }
    }
  }

  public setHoveredPlot(plot: FarmPlot | null): void {
    this.setHoveredPlots(plot ? [plot] : []);
  }

  public getPlotByIndex(index: number): FarmPlot | null {
    const plot = this.plots[index] ?? null;
    return plot && plot.active ? plot : null;
  }

  public getPlotByCoord(col: number, row: number): FarmPlot | null {
    const plot = this.plots.find((p) => p.col === col && p.row === row && p.active);
    return plot ?? null;
  }

  public getPlotAtWorldPos(x: number, z: number): FarmPlot | null {
    const minCoord = this.expanded ? -1 : 0;
    const maxCoord = this.expanded ? 6 : 5;
    const col = Math.floor(x / FarmGrid.TILE_SIZE + 3);
    const row = Math.floor(z / FarmGrid.TILE_SIZE + 3);
    if (col < minCoord || col > maxCoord || row < minCoord || row > maxCoord) {
      return null;
    }
    return this.getPlotByCoord(col, row);
  }

  /**
   * Returns a 1x3 line of active plots forward from `anchor` along the dominant cardinal direction
   * of `facingYaw` (used for Lv.2 Upgraded Hoe).
   */
  public getForwardStrip1x3(anchor: FarmPlot, facingYaw: number): FarmPlot[] {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    let dCol = 0;
    let dRow = 0;
    if (Math.abs(fx) >= Math.abs(fz)) {
      dCol = fx >= 0 ? 1 : -1;
    } else {
      dRow = fz >= 0 ? 1 : -1;
    }

    const result: FarmPlot[] = [];
    for (let step = 0; step < 3; step++) {
      const p = this.getPlotByCoord(anchor.col + dCol * step, anchor.row + dRow * step);
      if (p) result.push(p);
    }
    return result;
  }

  public isPlotMature(plot: FarmPlot): boolean {
    if (plot.state !== 'PLANTED' || !plot.cropId) return false;
    return getCropStageInfo(plot.cropId, plot.daysGrown).isMature;
  }

  public async tillPlot(plot: FarmPlot, spawnVfx = true): Promise<boolean> {
    if (!plot.active || plot.state !== 'EMPTY' || plot.sprinklerKind) return false;
    plot.state = 'TILLED';
    plot.watered = false;
    await this.ensureSoilMesh(plot);
    this.applySoilMoistureVisual(plot);
    if (spawnVfx) {
      if (plot.soilMesh) this.feedback?.playPopIn(plot.soilMesh, 0.22);
      if (this.feedback) {
        this.feedback.spawnParticles(plot.center, 'dirt', 7);
      } else {
        this.spawnBurst(plot.center, 'dirt', 7);
      }
    }
    return true;
  }

  public async plantCrop(plot: FarmPlot, cropId: CropId, spawnVfx = true): Promise<boolean> {
    if (!plot.active || plot.state !== 'TILLED' || plot.sprinklerKind) return false;
    plot.state = 'PLANTED';
    plot.cropId = cropId;
    plot.daysGrown = 0;
    await this.rebuildCropVisual(plot, spawnVfx);
    if (spawnVfx) {
      if (this.feedback) {
        this.feedback.spawnParticles(plot.center, 'dirt', 6);
      } else {
        this.spawnBurst(plot.center, 'dirt', 6);
      }
    }
    return true;
  }

  public waterPlot(plot: FarmPlot, spawnVfx = true): boolean {
    if (!plot.active || plot.state === 'EMPTY' || plot.watered) return false;
    plot.watered = true;
    this.applySoilMoistureVisual(plot);
    if (spawnVfx) {
      if (plot.cropMesh) this.feedback?.playHitSquash(plot.cropMesh, 0.16);
      if (this.feedback) {
        this.feedback.spawnParticles(plot.center, 'water', 9);
      } else {
        this.spawnBurst(plot.center, 'water', 9);
      }
    }
    return true;
  }

  /** Automatically moisten all active tilled/planted plots on rainy days */
  public waterAllActivePlots(): number {
    let count = 0;
    for (const plot of this.plots) {
      if (!plot.active || plot.state === 'EMPTY' || plot.watered) continue;
      plot.watered = true;
      this.applySoilMoistureVisual(plot);
      count++;
    }
    return count;
  }

  public harvestPlot(plot: FarmPlot): CropId | null {
    if (!this.isPlotMature(plot) || !plot.cropId) return null;
    const harvestedId = plot.cropId;
    this.clearCropVisual(plot);
    plot.cropId = null;
    plot.daysGrown = 0;
    plot.state = 'TILLED';
    if (this.feedback) {
      this.feedback.spawnParticles(plot.center, 'gold', 10);
    } else {
      this.spawnBurst(plot.center, 'harvest', 10);
    }
    return harvestedId;
  }

  public async advanceNight(): Promise<{ grownCount: number; newlyMatureCount: number }> {
    let grownCount = 0;
    let newlyMatureCount = 0;

    const rebuildPromises: Promise<void>[] = [];

    for (const plot of this.plots) {
      if (!plot.active) continue;
      if (plot.state === 'PLANTED' && plot.cropId && plot.watered) {
        const wasMature = this.isPlotMature(plot);
        const maxDays = CROPS[plot.cropId].daysToMature;
        if (plot.daysGrown < maxDays) {
          plot.daysGrown = Math.min(maxDays, plot.daysGrown + 1);
          grownCount++;
          if (!wasMature && this.isPlotMature(plot)) {
            newlyMatureCount++;
          }
          rebuildPromises.push(this.rebuildCropVisual(plot, true));
        }
      }

      if (plot.watered) {
        plot.watered = false;
        this.applySoilMoistureVisual(plot);
      }
    }

    await Promise.all(rebuildPromises);
    return { grownCount, newlyMatureCount };
  }

  private async ensureSoilMesh(plot: FarmPlot): Promise<void> {
    if (plot.soilMesh) return;
    const { scene } = await this.assetManager.loadNormalized(
      'assets/farm/Soil_Tile.glb',
      FarmGrid.TILE_SIZE * 0.94,
      'width',
      true
    );
    scene.position.set(plot.center.x, 0.01, plot.center.z);
    scene.scale.y *= 0.6;

    plot.soilOriginalColors.clear();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            plot.soilOriginalColors.set(m, m.color.clone());
          }
        }
      }
    });

    plot.soilMesh = scene;
    this.group.add(scene);
  }

  private applySoilMoistureVisual(plot: FarmPlot): void {
    if (!plot.soilMesh) return;
    for (const [mat, origColor] of plot.soilOriginalColors.entries()) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        if (plot.watered) {
          mat.color.copy(origColor).multiplyScalar(0.46);
          mat.roughness = 0.55;
        } else {
          mat.color.copy(origColor);
          mat.roughness = 0.92;
        }
        mat.needsUpdate = true;
      }
    }
  }

  private clearCropVisual(plot: FarmPlot): void {
    if (plot.cropMesh) {
      this.group.remove(plot.cropMesh);
      plot.cropMesh = null;
    }
    if (plot.matureBeacon) {
      this.group.remove(plot.matureBeacon);
      plot.matureBeacon = null;
    }
  }

  private async rebuildCropVisual(plot: FarmPlot, animatePop = false): Promise<void> {
    this.clearCropVisual(plot);
    if (plot.state !== 'PLANTED' || !plot.cropId) return;

    const cfg = CROPS[plot.cropId];
    const { stageIndex, scaleBoost, isMature } = getCropStageInfo(plot.cropId, plot.daysGrown);
    const modelUrl = cfg.stageModels[stageIndex];
    const targetHeight = cfg.stageTargetHeights[stageIndex] * scaleBoost;

    const container = new THREE.Group();
    container.position.set(plot.center.x, 0.07, plot.center.z);

    const offsets = cfg.clusterOffsets ?? [[0, 0]];
    const instances = await Promise.all(
      offsets.map(async ([ox, oz], idx) => {
        const { scene } = await this.assetManager.loadNormalized(modelUrl, targetHeight, 'height');
        scene.position.set(ox, 0, oz);
        scene.rotation.y = (plot.index * 1.7 + idx * 1.9) % (Math.PI * 2);
        return scene;
      })
    );

    for (const inst of instances) {
      container.add(inst);
    }

    plot.cropMesh = container;
    this.group.add(container);

    if (animatePop) {
      this.feedback?.playPopIn(container, 0.25);
    }

    if (isMature) {
      const beacon = this.createMatureBeacon(targetHeight + 0.52);
      beacon.position.set(plot.center.x, 0, plot.center.z);
      plot.matureBeacon = beacon;
      this.group.add(beacon);
    }
  }

  private createMatureBeacon(baseY: number): THREE.Group {
    const g = new THREE.Group();
    g.userData.baseY = baseY;

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffe45e,
        emissive: 0xffb300,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      })
    );
    orb.position.y = baseY;

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfff8c4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = baseY - 0.12;

    g.add(orb, halo);
    return g;
  }

  private spawnBurst(origin: THREE.Vector3, kind: 'water' | 'dirt' | 'harvest', count: number): void {
    const geo =
      kind === 'water'
        ? this.waterDropGeo
        : kind === 'harvest'
          ? this.harvestSparkGeo
          : this.dirtPuffGeo;
    const mat =
      kind === 'water'
        ? this.waterDropMat
        : kind === 'harvest'
          ? this.harvestSparkMat
          : this.dirtPuffMat;

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.15 + Math.random() * 0.55;
      mesh.position.set(
        origin.x + Math.cos(angle) * spread * 0.4,
        kind === 'water' ? 0.65 + Math.random() * 0.35 : 0.25 + Math.random() * 0.25,
        origin.z + Math.sin(angle) * spread * 0.4
      );
      const speed = kind === 'water' ? 1.2 + Math.random() * 1.1 : 1.5 + Math.random() * 1.4;
      const vy = kind === 'water' ? 1.1 + Math.random() * 1.2 : 2.1 + Math.random() * 1.5;

      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * speed, vy, Math.sin(angle) * speed),
        life: 0,
        maxLife: 0.48 + Math.random() * 0.28,
      });
    }
  }

  public update(dt: number, rainFactor = 0): void {
    this.elapsed += dt;

    if (this.hoveredPlots.length > 0) {
      const pulse = 1 + Math.sin(this.elapsed * 6) * 0.018;
      for (const frame of this.hoverFrames) {
        if (frame.visible) {
          frame.scale.set(pulse, 1, pulse);
        }
      }
    }

    for (const plot of this.plots) {
      if (plot.matureBeacon) {
        const orb = plot.matureBeacon.children[0];
        const halo = plot.matureBeacon.children[1];
        const baseY = (plot.matureBeacon.userData.baseY as number) ?? 1.4;
        const bob = Math.sin(this.elapsed * 3.6 + plot.index) * 0.12;
        if (orb) {
          orb.position.y = baseY + bob;
          orb.rotation.y += dt * 2.2;
        }
        if (halo) {
          halo.position.y = baseY - 0.14 + bob * 0.5;
          const s = 0.92 + Math.sin(this.elapsed * 4 + plot.index) * 0.14;
          halo.scale.set(s, s, 1);
        }

        // Gentle periodic elastic breathing pulse + breeze sway on mature crops
        if (plot.cropMesh) {
          const cycle = (this.elapsed + plot.index * 0.65) % 3.2;
          if (cycle < 0.52) {
            const p = cycle / 0.52;
            const wave = Math.sin(p * Math.PI);
            plot.cropMesh.scale.set(1 - wave * 0.04, 1 + wave * 0.085, 1 - wave * 0.04);
          } else {
            plot.cropMesh.scale.set(1, 1, 1);
          }
          const sway = Math.sin(this.elapsed * (1.7 + rainFactor * 0.9) + plot.index * 0.85);
          plot.cropMesh.rotation.z = sway * (0.032 + rainFactor * 0.025);
        }
      }
    }

    // Morning sprinkler high-speed rotation & radial blue droplet spray animation
    if (this.sprinklerSprayTimer > 0) {
      this.sprinklerSprayTimer = Math.max(0, this.sprinklerSprayTimer - dt);
      this.sprinklerParticleAcc += dt;
      const emitNow = this.sprinklerParticleAcc >= 0.09;
      if (emitNow) this.sprinklerParticleAcc = 0;

      for (const plot of this.plots) {
        if (!plot.active || !plot.sprinklerHead) continue;
        plot.sprinklerHead.rotation.y += dt * 13.5;
        if (emitNow) {
          this.spawnBurst(
            new THREE.Vector3(plot.center.x, 0.55, plot.center.z),
            'water',
            plot.sprinklerKind === 'quality' ? 4 : 3
          );
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y -= 8.8 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      if (p.mesh.position.y < 0.04) {
        p.mesh.position.y = 0.04;
        p.velocity.multiplyScalar(0.3);
      }
      const remain = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, remain));
    }
  }

  public serializeSprinklers(): SerializedSprinkler[] {
    return this.plots
      .filter((p) => p.sprinklerKind !== null)
      .map((p) => ({ col: p.col, row: p.row, kind: p.sprinklerKind! }));
  }

  public deserializeSprinklers(saved: SerializedSprinkler[] | undefined): void {
    for (const plot of this.plots) {
      this.removeSprinkler(plot);
    }
    if (!Array.isArray(saved)) return;
    for (const item of saved) {
      if (!item || (item.kind !== 'basic' && item.kind !== 'quality')) continue;
      const plot = this.plots.find((p) => p.col === item.col && p.row === item.row);
      if (plot && plot.active && plot.state !== 'PLANTED') {
        this.placeSprinkler(plot, item.kind, false);
      }
    }
  }

  public serialize(): SerializedPlot[] {
    return this.plots
      .filter((p) => p.state !== 'EMPTY')
      .map((p) => ({
        col: p.col,
        row: p.row,
        state: p.state,
        cropId: p.cropId,
        daysGrown: p.daysGrown,
        watered: p.watered,
      }));
  }

  public async deserialize(saved: SerializedPlot[] | undefined): Promise<void> {
    for (const plot of this.plots) {
      this.clearCropVisual(plot);
      if (plot.soilMesh) {
        this.group.remove(plot.soilMesh);
        plot.soilMesh = null;
        plot.soilOriginalColors.clear();
      }
      plot.state = 'EMPTY';
      plot.cropId = null;
      plot.daysGrown = 0;
      plot.watered = false;
    }

    if (!saved || saved.length === 0) return;

    await Promise.all(
      saved.map(async (item) => {
        const plot = this.plots.find((p) => p.col === item.col && p.row === item.row);
        if (!plot || !plot.active) return;
        if (item.state === 'TILLED' || item.state === 'PLANTED') {
          plot.state = 'TILLED';
          await this.ensureSoilMesh(plot);
        }
        if (item.state === 'PLANTED' && item.cropId && CROPS[item.cropId]) {
          plot.state = 'PLANTED';
          plot.cropId = item.cropId;
          plot.daysGrown = Math.max(0, Math.floor(item.daysGrown ?? 0));
          await this.rebuildCropVisual(plot);
        }
        plot.watered = Boolean(item.watered);
        this.applySoilMoistureVisual(plot);
      })
    );
  }
}
