import * as THREE from 'three';
import { AssetManager, type FitMode } from '../core/AssetManager';
import type { BarrelState } from '../systems/EconomySystem';
import { t } from '../i18n';

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export type WorldInteractType =
  | 'shop'
  | 'well'
  | 'workbench'
  | 'barrel'
  | 'campfire'
  | 'mailbox'
  | 'home_door';

export interface WorldInteractable {
  type: WorldInteractType;
  object: THREE.Object3D;
  position: THREE.Vector3;
  interactRadius: number;
}

interface PlacementSpec {
  url: string;
  x: number;
  z: number;
  size: number;
  fitMode?: FitMode;
  rotY?: number;
  colliderRadius?: number;
  interactType?: WorldInteractType;
  tag?: string;
}

function createFloatingLabelSprite(text: string, bgColor = 'rgba(74, 46, 25, 0.88)'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const draw = (label: string, bg: string) => {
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

    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e7be75';
    ctx.stroke();

    ctx.fillStyle = '#fff9eb';
    ctx.font = 'bold 42px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
  };

  draw(text, bgColor);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.5, 0.62, 1);
  sprite.userData.updateLabel = (newText: string, newBg = bgColor) => {
    draw(newText, newBg);
    texture.needsUpdate = true;
  };
  return sprite;
}

export class FarmWorld {
  public readonly group = new THREE.Group();
  public readonly colliders: CircleCollider[] = [];
  public readonly interactables: WorldInteractable[] = [];
  public readonly wellPosition = new THREE.Vector3(-10.2, 0, 1.8);
  public readonly shopPosition = new THREE.Vector3(11.4, 0, 1.4);
  public readonly workbenchPosition = new THREE.Vector3(-8.6, 0, -8.3);
  public readonly barrelPosition = new THREE.Vector3(-10.8, 0, -5.6);
  public readonly campfirePosition = new THREE.Vector3(-11.8, 0, -1.0);
  public readonly mailboxPosition = new THREE.Vector3(-2.4, 0, 10.6);
  public readonly homeDoorPosition = new THREE.Vector3(-11.8, 0, -8.3);

  private homeDoorLabel: THREE.Sprite | null = null;
  private homeDoorRing: THREE.Mesh | null = null;

  private campfireLight: THREE.PointLight | null = null;
  private readonly lanternLights: Array<{ light: THREE.PointLight; bulbMat: THREE.MeshStandardMaterial }> = [];
  private readonly fireParticles: Array<{ sprite: THREE.Sprite; life: number; maxLife: number; vx: number; vz: number; smoke: boolean }> = [];
  private fireTexture: THREE.CanvasTexture | null = null;
  private campfireLabel: THREE.Sprite | null = null;
  private mailboxAlert: THREE.Sprite | null = null;
  private mailboxLabel: THREE.Sprite | null = null;

  private readonly assetManager: AssetManager;
  private npcGroup: THREE.Object3D | null = null;
  private npcMixer: THREE.AnimationMixer | null = null;
  private windmillBlades: THREE.Object3D | null = null;
  private workbenchLabel: THREE.Sprite | null = null;

  private barrelGroup: THREE.Group | null = null;
  private barrelLabel: THREE.Sprite | null = null;
  private barrelColliderAdded = false;
  private barrelInteractableAdded = false;
  private barrelUnlocked = false;
  private barrelStateCache: BarrelState = 'empty';
  private worldLabelsVisible = true;
  private elapsed = 0;

  private groundMat: THREE.MeshStandardMaterial | null = null;
  private yardMat: THREE.MeshStandardMaterial | null = null;
  private readonly baseGroundColor = new THREE.Color(0x7cb857);
  private readonly baseYardColor = new THREE.Color(0x86c25f);
  public readonly swayTargets: Array<{ obj: THREE.Object3D; strength: number }> = [];

  constructor(assetManager: AssetManager) {
    this.assetManager = assetManager;
    this.group.name = 'FarmWorld';
    this.createGround();
  }

  private createGround(): void {
    const groundGeo = new THREE.PlaneGeometry(220, 220);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x7cb857,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.groundMat = groundMat;
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    ground.name = 'Ground';
    this.group.add(ground);

    const yardGeo = new THREE.CircleGeometry(24, 48);
    const yardMat = new THREE.MeshStandardMaterial({
      color: 0x86c25f,
      roughness: 0.95,
      metalness: 0.0,
    });
    this.yardMat = yardMat;
    const yard = new THREE.Mesh(yardGeo, yardMat);
    yard.rotation.x = -Math.PI / 2;
    yard.position.y = 0.005;
    yard.receiveShadow = true;
    this.group.add(yard);

    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x6ba64c,
      roughness: 0.95,
      metalness: 0.0,
    });
    const hillPositions: Array<[number, number, number, number]> = [
      [-74, -68, 28, 9.5],
      [0, -82, 34, 11.0],
      [74, -66, 30, 9.5],
      [-82, 14, 26, 8.0],
      [82, 16, 28, 8.5],
      [-48, 72, 30, 8.0],
      [48, 72, 30, 8.0],
    ];
    for (const [x, z, r, h] of hillPositions) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), hillMat);
      hill.scale.set(1, h / r, 1);
      hill.position.set(x, -h * 0.25, z);
      hill.receiveShadow = true;
      this.group.add(hill);
    }
  }

  public getRequiredAssetUrls(): string[] {
    return [
      'assets/farm/Path_Dirt.glb',
      'assets/farm/Barn.glb',
      'assets/farm/Chicken_Coop.glb',
      'assets/farm/Well.glb',
      'assets/farm/Water_Trough.glb',
      'assets/farm/Wheelbarrow.glb',
      'assets/farm/Hay_Bale_Round.glb',
      'assets/farm/Hay_Bale_Stack.glb',
      'assets/farm/Feed_Sacks.glb',
      'assets/farm/Milk_Churns.glb',
      'assets/farm/Mailbox.glb',
      'assets/farm/Fence_Straight.glb',
      'assets/farm/Fence_Gate.glb',
      'assets/farm/Apple_Tree.glb',
      'assets/farm/Tree_Pine.glb',
      'assets/farm/Bush.glb',
      'assets/farm/Rock_Large.glb',
      'assets/tools/workbench.glb',
      'assets/tools/workbench-anvil.glb',
      'assets/tools/barrel.glb',
      'assets/tools/campfire-pit.glb',
      'assets/tools/campfire-stand.glb',
      'assets/food/pot-stew.glb',
      'assets/town/stall-red.glb',
      'assets/town/windmill.glb',
      'assets/town/lantern.glb',
      'assets/furniture/rugDoormat.glb',
      'assets/characters/character-female-a.glb',
      'assets/food/carrot.glb',
      'assets/food/tomato.glb',
      'assets/food/cabbage.glb',
      'assets/food/pumpkin.glb',
      'assets/nature_fbx/BirchTree_1.fbx',
      'assets/nature_fbx/BirchTree_2.fbx',
      'assets/nature_fbx/Grass_Small.fbx',
      'assets/nature_fbx/Grass_Large.fbx',
      'assets/nature_fbx/Flower_1_Clump.fbx',
      'assets/nature_fbx/Flower_3_Clump.fbx',
      'assets/nature_fbx/Flower_4_Clump.fbx',
      'assets/nature_fbx/Bush_Flowers.fbx',
    ];
  }

  public async build(): Promise<void> {
    const placements: PlacementSpec[] = [];

    // 1. Dirt paths positioned cleanly outside the 8x8 expanded farm boundary ([-8, 8])
    for (let z = 9.2; z <= 17.2; z += 2.0) {
      placements.push({
        url: 'assets/farm/Path_Dirt.glb',
        x: 0,
        z,
        size: 2.25,
        fitMode: 'width',
      });
    }
    // East branch to market stall
    for (let x = 2.0; x <= 10.0; x += 2.0) {
      placements.push({
        url: 'assets/farm/Path_Dirt.glb',
        x,
        z: 9.2,
        size: 2.1,
        fitMode: 'width',
        rotY: Math.PI / 2,
      });
    }
    for (let z = 7.2; z >= 2.2; z -= 2.0) {
      placements.push({
        url: 'assets/farm/Path_Dirt.glb',
        x: 10.0,
        z,
        size: 2.1,
        fitMode: 'width',
      });
    }
    // West branch toward well
    for (let x = -2.0; x >= -8.0; x -= 2.0) {
      placements.push({
        url: 'assets/farm/Path_Dirt.glb',
        x,
        z: 9.2,
        size: 2.1,
        fitMode: 'width',
        rotY: Math.PI / 2,
      });
    }

    // 2. Key farm buildings, workbench, anvil & homestead props
    placements.push(
      {
        url: 'assets/farm/Barn.glb',
        x: -13.0,
        z: -12.0,
        size: 6.4,
        fitMode: 'height',
        rotY: 0.28,
        colliderRadius: 3.4,
      },
      {
        url: 'assets/tools/workbench.glb',
        x: this.workbenchPosition.x,
        z: this.workbenchPosition.z,
        size: 1.55,
        fitMode: 'width',
        rotY: 0.15,
        colliderRadius: 0.9,
        interactType: 'workbench',
        tag: 'workbench',
      },
      {
        url: 'assets/tools/workbench-anvil.glb',
        x: this.workbenchPosition.x + 1.65,
        z: this.workbenchPosition.z - 0.1,
        size: 1.15,
        fitMode: 'width',
        rotY: -0.25,
        colliderRadius: 0.65,
        interactType: 'workbench',
        tag: 'anvil',
      },
      {
        url: 'assets/farm/Chicken_Coop.glb',
        x: 9.4,
        z: -11.2,
        size: 3.0,
        fitMode: 'height',
        rotY: -0.35,
        colliderRadius: 1.8,
      },
      {
        url: 'assets/farm/Well.glb',
        x: this.wellPosition.x,
        z: this.wellPosition.z,
        size: 2.8,
        fitMode: 'height',
        rotY: 0.4,
        colliderRadius: 1.25,
        interactType: 'well',
        tag: 'well',
      },
      {
        url: 'assets/farm/Water_Trough.glb',
        x: -12.2,
        z: 5.2,
        size: 1.9,
        fitMode: 'width',
        rotY: Math.PI / 2,
        colliderRadius: 1.0,
      },
      {
        url: 'assets/farm/Wheelbarrow.glb',
        x: -9.8,
        z: -3.2,
        size: 1.5,
        fitMode: 'width',
        rotY: 0.8,
        colliderRadius: 0.75,
      },
      {
        url: 'assets/farm/Feed_Sacks.glb',
        x: -12.6,
        z: -7.8,
        size: 1.15,
        fitMode: 'height',
        rotY: 0.3,
        colliderRadius: 0.7,
      },
      {
        url: 'assets/farm/Milk_Churns.glb',
        x: -14.8,
        z: -6.8,
        size: 1.05,
        fitMode: 'height',
        rotY: 0.5,
        colliderRadius: 0.6,
      },
      {
        url: 'assets/farm/Hay_Bale_Round.glb',
        x: -6.2,
        z: -12.2,
        size: 1.35,
        fitMode: 'height',
        rotY: 0.4,
        colliderRadius: 0.85,
      },
      {
        url: 'assets/farm/Hay_Bale_Round.glb',
        x: -4.7,
        z: -11.4,
        size: 1.25,
        fitMode: 'height',
        rotY: 1.1,
        colliderRadius: 0.8,
      },
      {
        url: 'assets/farm/Hay_Bale_Stack.glb',
        x: -16.8,
        z: -8.6,
        size: 2.1,
        fitMode: 'height',
        rotY: 0.25,
        colliderRadius: 1.3,
      },
      {
        url: 'assets/farm/Mailbox.glb',
        x: this.mailboxPosition.x,
        z: this.mailboxPosition.z,
        size: 1.45,
        fitMode: 'height',
        rotY: 0.2,
        colliderRadius: 0.45,
        interactType: 'mailbox',
        tag: 'mailbox',
      }
    );

    // 3. North farm fences positioned beyond the 8x8 expansion boundary
    const northFenceXs = [-5.8, -3.4, 3.4, 5.8];
    for (const fx of northFenceXs) {
      placements.push({
        url: 'assets/farm/Fence_Straight.glb',
        x: fx,
        z: -9.6,
        size: 2.4,
        fitMode: 'width',
        rotY: 0,
        colliderRadius: 0.7,
      });
    }
    placements.push({
      url: 'assets/farm/Fence_Gate.glb',
      x: 0,
      z: -9.6,
      size: 2.5,
      fitMode: 'width',
      rotY: 0,
    });

    // Side decorative fences on far west pasture
    for (let z = -2.4; z <= 2.4; z += 2.4) {
      placements.push({
        url: 'assets/farm/Fence_Straight.glb',
        x: -17.6,
        z,
        size: 2.4,
        fitMode: 'width',
        rotY: Math.PI / 2,
      });
    }

    // 4. Market Stall on the right (East)
    placements.push({
      url: 'assets/town/stall-red.glb',
      x: 12.6,
      z: 0.6,
      size: 3.1,
      fitMode: 'height',
      rotY: -Math.PI / 2,
      colliderRadius: 1.85,
      interactType: 'shop',
      tag: 'stall',
    });

    // 5. Outer backdrop trees around Home Farm (leaving clean East/North/West road corridors open!)
    const trees: Array<[string, number, number, number, number]> = [
      ['assets/farm/Apple_Tree.glb', -20.5, -15.5, 5.2, 0.4],
      ['assets/farm/Apple_Tree.glb', 17.5, 11.5, 4.8, 1.5],
      ['assets/farm/Apple_Tree.glb', -16.5, 16.0, 5.0, 2.3],
      ['assets/farm/Tree_Pine.glb', -22.5, -11.0, 6.4, 0.3],
      ['assets/farm/Tree_Pine.glb', -22.0, 10.5, 5.9, 1.1],
      ['assets/farm/Tree_Pine.glb', 21.5, -15.5, 6.6, 2.0],
      ['assets/farm/Tree_Pine.glb', 19.5, 16.5, 6.3, 1.8],
      ['assets/farm/Tree_Pine.glb', -9.5, -20.5, 6.5, 2.7],
      ['assets/nature_fbx/BirchTree_1.fbx', 13.5, -17.5, 5.6, 0.5],
      ['assets/nature_fbx/BirchTree_2.fbx', -20.0, -19.0, 5.4, 1.9],
      ['assets/nature_fbx/BirchTree_1.fbx', 22.0, 7.8, 5.2, 2.6],
      ['assets/nature_fbx/BirchTree_2.fbx', -11.0, 18.5, 5.3, 0.8],
    ];
    for (const [url, x, z, size, rotY] of trees) {
      placements.push({ url, x, z, size, fitMode: 'height', rotY, colliderRadius: 0.9 });
    }

    const details: Array<[string, number, number, number, number]> = [
      ['assets/farm/Bush.glb', -9.5, 10.6, 1.25, 0.5],
      ['assets/farm/Bush.glb', 9.2, 10.8, 1.35, 1.8],
      ['assets/farm/Bush.glb', 14.8, -4.5, 1.4, 2.4],
      ['assets/farm/Bush.glb', -15.5, -14.0, 1.35, 0.9],
      ['assets/farm/Rock_Large.glb', -19.5, 1.8, 1.7, 0.4],
      ['assets/farm/Rock_Large.glb', 18.5, -12.0, 1.85, 1.4],
      ['assets/farm/Rock_Large.glb', 9.5, 16.5, 1.5, 2.1],
      ['assets/nature_fbx/Bush_Flowers.fbx', -4.2, 10.8, 1.05, 0.3],
      ['assets/nature_fbx/Bush_Flowers.fbx', 5.0, 10.8, 1.1, 1.2],
      ['assets/nature_fbx/Bush_Flowers.fbx', 11.4, -5.2, 1.0, 2.0],
      ['assets/nature_fbx/Flower_1_Clump.fbx', -8.8, 6.2, 0.52, 0.4],
      ['assets/nature_fbx/Flower_3_Clump.fbx', 8.8, 5.8, 0.5, 1.1],
      ['assets/nature_fbx/Flower_4_Clump.fbx', -9.2, -1.8, 0.54, 2.2],
      ['assets/nature_fbx/Flower_1_Clump.fbx', 11.6, 4.8, 0.52, 0.7],
      ['assets/nature_fbx/Flower_3_Clump.fbx', -3.6, -13.2, 0.52, 1.6],
      ['assets/nature_fbx/Flower_4_Clump.fbx', 6.5, -13.8, 0.55, 2.9],
      ['assets/nature_fbx/Grass_Small.fbx', -8.9, 3.8, 0.45, 0.2],
      ['assets/nature_fbx/Grass_Small.fbx', 8.9, -3.5, 0.45, 1.3],
      ['assets/nature_fbx/Grass_Small.fbx', 3.4, 12.2, 0.48, 2.1],
      ['assets/nature_fbx/Grass_Small.fbx', -6.2, 12.8, 0.46, 0.8],
      ['assets/nature_fbx/Grass_Large.fbx', 14.0, 5.2, 0.65, 1.9],
      ['assets/nature_fbx/Grass_Large.fbx', -14.0, 8.8, 0.68, 0.6],
      ['assets/nature_fbx/Grass_Large.fbx', 1.2, -13.8, 0.65, 2.4],
    ];
    for (const [url, x, z, size, rotY] of details) {
      placements.push({ url, x, z, size, fitMode: 'height', rotY });
    }

    await Promise.all(
      placements.map(async (spec) => {
        try {
          const isSmallDecor =
            spec.url.includes('Flower_') ||
            spec.url.includes('Grass_') ||
            spec.url.includes('Path_Dirt');
          const { scene } = await this.assetManager.loadNormalized(
            spec.url,
            spec.size,
            spec.fitMode ?? 'height',
            false,
            !isSmallDecor
          );
          scene.position.set(spec.x, 0, spec.z);
          if (spec.rotY) scene.rotation.y = spec.rotY;

          if (spec.url.includes('Path_Dirt')) {
            scene.position.y = 0.015;
          }
          if (spec.url.includes('Bush_Flowers')) {
            scene.position.y = -0.14;
          }

          if (spec.interactType) {
            scene.userData.interactType = spec.interactType;
            scene.traverse((child) => {
              child.userData.interactType = spec.interactType;
            });
            this.interactables.push({
              type: spec.interactType,
              object: scene,
              position: new THREE.Vector3(spec.x, 0, spec.z),
              interactRadius: spec.interactType === 'shop' ? 4.2 : 3.4,
            });
          }

          if (spec.colliderRadius) {
            this.colliders.push({ x: spec.x, z: spec.z, radius: spec.colliderRadius });
          }

          // Register foliage for gentle breeze sway
          if (spec.url.includes('Tree') || spec.url.includes('Birch')) {
            this.swayTargets.push({ obj: scene, strength: 0.018 });
          } else if (spec.url.includes('Bush')) {
            this.swayTargets.push({ obj: scene, strength: 0.032 });
          } else if (spec.url.includes('Flower_') || spec.url.includes('Grass_')) {
            this.swayTargets.push({ obj: scene, strength: 0.055 });
          }

          this.group.add(scene);
        } catch (err) {
          console.warn(`Could not place world asset ${spec.url}:`, err);
        }
      })
    );

    // Floating label above workbench
    this.workbenchLabel = createFloatingLabelSprite(t('label.workbench'));
    this.workbenchLabel.position.set(
      this.workbenchPosition.x + 0.7,
      2.1,
      this.workbenchPosition.z
    );
    this.group.add(this.workbenchLabel);

    // Prepare unlockable Brewing Barrel (hidden until crafted)
    await this.prepareBrewingBarrel();

    await this.buildCampfire();
    await this.buildLanterns();
    await this.buildHomeDoorPortal();
    this.buildMailboxMarkers();

    await this.buildWindmillTower();
    await this.decorateMarketStall();
    await this.buildMerchantNPC();
  }

  private createFireTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private async buildCampfire(): Promise<void> {
    const root = new THREE.Group();
    root.name = 'CampfireArea';
    root.position.copy(this.campfirePosition);
    root.rotation.y = 0.35;

    try {
      const [pit, stand, pot] = await Promise.all([
        this.assetManager.loadNormalized('assets/tools/campfire-pit.glb', 1.5, 'width'),
        this.assetManager.loadNormalized('assets/tools/campfire-stand.glb', 2.25, 'width'),
        this.assetManager.loadNormalized('assets/food/pot-stew.glb', 0.82, 'width'),
      ]);
      // Stew pot hangs from the stand's crossbar right above the flames
      pot.scene.position.set(0, 0.72, 0);
      root.add(pit.scene, stand.scene, pot.scene);
    } catch (err) {
      console.warn('Could not build campfire models:', err);
    }

    root.userData.interactType = 'campfire';
    root.traverse((c) => {
      c.userData.interactType = 'campfire';
    });

    // Warm flickering fire light (no shadows for performance)
    const light = new THREE.PointLight(0xff8a3c, 2.6, 9, 1.6);
    light.position.set(0, 0.7, 0);
    root.add(light);
    this.campfireLight = light;

    // Flame & smoke particle pool
    this.fireTexture = this.createFireTexture();
    for (let i = 0; i < 26; i++) {
      const smoke = i >= 18;
      const mat = new THREE.SpriteMaterial({
        map: this.fireTexture,
        color: smoke ? 0x9a948c : i % 3 === 0 ? 0xffd25e : 0xff7a26,
        transparent: true,
        depthWrite: false,
        blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.raycast = () => {};
      root.add(sprite);
      const maxLife = smoke ? 2.4 + Math.random() * 1.2 : 0.55 + Math.random() * 0.4;
      this.fireParticles.push({
        sprite,
        life: Math.random() * maxLife,
        maxLife,
        vx: (Math.random() - 0.5) * 0.2,
        vz: (Math.random() - 0.5) * 0.2,
        smoke,
      });
    }

    this.campfireLabel = createFloatingLabelSprite(t('label.campfire'));
    this.campfireLabel.position.set(0, 2.15, 0);
    root.add(this.campfireLabel);

    this.colliders.push({ x: this.campfirePosition.x, z: this.campfirePosition.z, radius: 1.05 });
    this.interactables.push({
      type: 'campfire',
      object: root,
      position: this.campfirePosition.clone(),
      interactRadius: 3.2,
    });
    this.group.add(root);
  }

  private async buildLanterns(): Promise<void> {
    const spots: Array<[number, number]> = [
      [2.4, 9.2],     // South entrance right
      [9.4, 4.0],     // Market stall walkway
      [-9.4, -0.4],   // Well & Campfire walkway
      [-7.2, -9.2],   // Barn & Workbench walkway
    ];

    await Promise.all(
      spots.map(async ([x, z]) => {
        try {
          const { scene } = await this.assetManager.loadNormalized(
            'assets/town/lantern.glb',
            2.7,
            'height'
          );
          scene.position.set(x, 0, z);

          const bulbMat = new THREE.MeshStandardMaterial({
            color: 0xffe4a8,
            emissive: 0xff9b36,
            emissiveIntensity: 0.15,
            roughness: 0.25,
          });
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bulbMat);
          bulb.position.set(0, 2.38, 0);
          scene.add(bulb);

          const light = new THREE.PointLight(0xffa447, 0, 11.5, 1.6);
          light.position.set(0, 2.35, 0);
          scene.add(light);

          this.lanternLights.push({ light, bulbMat });
          this.colliders.push({ x, z, radius: 0.32 });
          this.group.add(scene);
        } catch (err) {
          console.warn('Could not place lantern:', err);
        }
      })
    );
  }

  private async buildHomeDoorPortal(): Promise<void> {
    const portal = new THREE.Group();
    portal.name = 'HomeDoorPortal';
    portal.position.copy(this.homeDoorPosition);

    try {
      const { scene: mat } = await this.assetManager.loadNormalized(
        'assets/furniture/rugDoormat.glb',
        1.55,
        'width'
      );
      mat.position.y = 0.02;
      mat.rotation.y = 0.28;
      portal.add(mat);
    } catch {
      // Fallback pad below handles visuals
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.05, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffe07d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    portal.add(ring);
    this.homeDoorRing = ring;

    // Invisible click target volume for effortless clicking
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.2, 2.2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.position.y = 1.1;
    portal.add(hit);

    const label = createFloatingLabelSprite(t('label.homeDoor'), 'rgba(130, 74, 32, 0.92)');
    label.scale.set(2.8, 0.68, 1);
    label.position.set(0, 2.35, 0);
    portal.add(label);
    this.homeDoorLabel = label;

    portal.userData.interactType = 'home_door';
    portal.traverse((c) => {
      c.userData.interactType = 'home_door';
    });

    this.interactables.push({
      type: 'home_door',
      object: portal,
      position: this.homeDoorPosition.clone(),
      interactRadius: 3.1,
    });
    this.group.add(portal);
  }

  private buildMailboxMarkers(): void {
    const label = createFloatingLabelSprite(
      t('label.mailboxPending', { count: 2 }),
      'rgba(214, 74, 52, 0.95)'
    );
    label.scale.set(2.3, 0.54, 1);
    label.position.set(this.mailboxPosition.x, 2.05, this.mailboxPosition.z);
    this.mailboxLabel = label;
    this.mailboxAlert = label;
    this.group.add(label);
  }

  private mailboxPending = 0;
  private mailboxUnreadLetters = 0;

  public syncMailboxAlert(pendingCount: number, unreadLetters = 0): void {
    this.mailboxPending = pendingCount;
    this.mailboxUnreadLetters = unreadLetters;
    const update = this.mailboxLabel?.userData.updateLabel as
      | ((t: string, bg?: string) => void)
      | undefined;
    if (unreadLetters > 0) {
      update?.(t('label.mailboxLetters', { count: unreadLetters }), 'rgba(46, 128, 198, 0.95)');
    } else if (pendingCount > 0) {
      update?.(t('label.mailboxPending', { count: pendingCount }), 'rgba(214, 74, 52, 0.95)');
    } else {
      update?.(t('label.mailboxDone'), 'rgba(74, 46, 25, 0.88)');
    }
  }

  public refreshLabels(): void {
    (this.workbenchLabel?.userData.updateLabel as ((s: string) => void) | undefined)?.(
      t('label.workbench')
    );
    (this.campfireLabel?.userData.updateLabel as ((s: string) => void) | undefined)?.(
      t('label.campfire')
    );
    (this.homeDoorLabel?.userData.updateLabel as ((s: string, bg?: string) => void) | undefined)?.(
      t('label.homeDoor'),
      'rgba(130, 74, 32, 0.92)'
    );
    this.syncMailboxAlert(this.mailboxPending, this.mailboxUnreadLetters);
    this.syncBarrelFacility(this.barrelUnlocked, this.barrelStateCache);
  }

  public setWorldLabelsVisible(visible: boolean): void {
    this.worldLabelsVisible = visible;
    if (this.workbenchLabel) this.workbenchLabel.visible = visible;
    if (this.campfireLabel) this.campfireLabel.visible = visible;
    if (this.homeDoorLabel) this.homeDoorLabel.visible = visible;
    if (this.mailboxLabel) this.mailboxLabel.visible = visible;
    if (this.barrelLabel) this.barrelLabel.visible = visible && this.barrelUnlocked;
  }

  private updateCampfire(dt: number, nightLightFactor: number): void {
    if (this.campfireLight) {
      const baseIntensity = 1.45 + nightLightFactor * 2.85;
      this.campfireLight.intensity =
        baseIntensity +
        Math.sin(this.elapsed * 13) * 0.25 +
        Math.sin(this.elapsed * 7.3) * 0.28 +
        Math.random() * 0.14;
      this.campfireLight.distance = 8 + nightLightFactor * 6;
    }
    for (let i = 0; i < this.lanternLights.length; i++) {
      const item = this.lanternLights[i];
      const shimmer = 1 + Math.sin(this.elapsed * 5.2 + i * 1.7) * 0.05;
      item.light.intensity = nightLightFactor * 3.6 * shimmer;
      item.bulbMat.emissiveIntensity = 0.12 + nightLightFactor * 1.65;
    }
    for (const p of this.fireParticles) {
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.life = 0;
        p.vx = (Math.random() - 0.5) * (p.smoke ? 0.25 : 0.35);
        p.vz = (Math.random() - 0.5) * (p.smoke ? 0.25 : 0.35);
        p.sprite.position.set((Math.random() - 0.5) * 0.35, p.smoke ? 1.05 : 0.18, (Math.random() - 0.5) * 0.35);
      }
      const t = p.life / p.maxLife;
      const mat = p.sprite.material as THREE.SpriteMaterial;
      if (p.smoke) {
        p.sprite.position.y += dt * 0.55;
        p.sprite.position.x += (p.vx + 0.08) * dt;
        p.sprite.position.z += p.vz * dt;
        const s = 0.35 + t * 0.9;
        p.sprite.scale.set(s, s, 1);
        mat.opacity = Math.sin(t * Math.PI) * 0.28;
      } else {
        p.sprite.position.y += dt * 1.25;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.z += p.vz * dt;
        const s = 0.42 * (1 - t * 0.75);
        p.sprite.scale.set(s, s * 1.25, 1);
        mat.opacity = (1 - t) * 0.9;
      }
    }
    if (this.campfireLabel) {
      this.campfireLabel.position.y = 2.15 + Math.sin(this.elapsed * 2.4 + 0.6) * 0.07;
    }
    if (this.mailboxAlert) {
      this.mailboxAlert.position.y =
        this.mailboxPending > 0 || this.mailboxUnreadLetters > 0
          ? 2.05 + Math.abs(Math.sin(this.elapsed * 3.2)) * 0.22
          : 2.05;
    }
  }

  private async prepareBrewingBarrel(): Promise<void> {
    try {
      const { scene } = await this.assetManager.loadNormalized(
        'assets/tools/barrel.glb',
        1.15,
        'height'
      );
      scene.position.copy(this.barrelPosition);
      scene.visible = false;
      scene.userData.interactType = 'barrel';
      scene.traverse((child) => {
        child.userData.interactType = 'barrel';
      });

      const label = createFloatingLabelSprite(t('label.barrelEmpty'));
      label.position.set(0, 1.75, 0);
      scene.add(label);

      this.barrelGroup = scene;
      this.barrelLabel = label;
      this.group.add(scene);
    } catch (err) {
      console.warn('Could not prepare brewing barrel:', err);
    }
  }

  public syncBarrelFacility(unlocked: boolean, state: BarrelState): void {
    this.barrelUnlocked = unlocked;
    this.barrelStateCache = state;
    if (!this.barrelGroup) return;

    this.barrelGroup.visible = unlocked;
    if (this.barrelLabel) this.barrelLabel.visible = unlocked && this.worldLabelsVisible;

    if (unlocked && !this.barrelColliderAdded) {
      this.colliders.push({
        x: this.barrelPosition.x,
        z: this.barrelPosition.z,
        radius: 0.72,
      });
      this.barrelColliderAdded = true;
    }
    if (unlocked && !this.barrelInteractableAdded) {
      this.interactables.push({
        type: 'barrel',
        object: this.barrelGroup,
        position: this.barrelPosition.clone(),
        interactRadius: 3.1,
      });
      this.barrelInteractableAdded = true;
    }

    if (this.barrelLabel && typeof this.barrelLabel.userData.updateLabel === 'function') {
      const updateFn = this.barrelLabel.userData.updateLabel as (t: string, bg?: string) => void;
      if (state === 'ready') {
        updateFn(t('label.barrelReady'), 'rgba(186, 118, 12, 0.92)');
      } else if (state === 'brewing') {
        updateFn(t('label.barrelBrewing'), 'rgba(54, 82, 128, 0.9)');
      } else {
        updateFn(t('label.barrelEmpty'), 'rgba(74, 46, 25, 0.88)');
      }
    }
  }

  public getBarrelGroup(): THREE.Group | null {
    return this.barrelGroup;
  }

  public isBarrelUnlocked(): boolean {
    return this.barrelUnlocked;
  }

  private async buildWindmillTower(): Promise<void> {
    const tower = new THREE.Group();
    tower.name = 'WindmillTower';
    tower.position.set(16.2, 0, -8.2);
    tower.rotation.y = -0.55;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9b9589, roughness: 0.92 });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf4ead5, roughness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4e29, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb94636, roughness: 0.82 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.35, 1.5, 8), stoneMat);
    base.position.y = 0.75;
    base.castShadow = true;
    base.receiveShadow = true;

    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.02, 4.6, 8), plasterMat);
    body.position.y = 3.8;
    body.castShadow = true;
    body.receiveShadow = true;

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.58, 0.28, 8), woodMat);
    collar.position.y = 6.0;
    collar.castShadow = true;

    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.92, 2.1, 8), roofMat);
    roof.position.y = 7.15;
    roof.castShadow = true;

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.45, 0.25), woodMat);
    door.position.set(0, 0.73, 2.1);
    door.castShadow = true;

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.75, 10), woodMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 5.25, 1.68);
    hub.castShadow = true;

    tower.add(base, body, collar, roof, door, hub);
    this.colliders.push({ x: tower.position.x, z: tower.position.z, radius: 2.5 });

    try {
      const { scene: rotor } = await this.assetManager.loadNormalized(
        'assets/town/windmill.glb',
        5.4,
        'height'
      );
      const inner = rotor.children[0];
      if (inner) {
        const box = new THREE.Box3().setFromObject(inner);
        const center = new THREE.Vector3();
        box.getCenter(center);
        inner.position.sub(center);
      }
      rotor.rotation.y = Math.PI / 2;

      const pivot = new THREE.Group();
      pivot.position.set(0, 5.25, 2.02);
      pivot.add(rotor);
      tower.add(pivot);
      this.windmillBlades = pivot;
    } catch (err) {
      console.warn('Could not attach windmill rotor:', err);
    }

    this.group.add(tower);
  }

  private async decorateMarketStall(): Promise<void> {
    const props: Array<[string, number, number, number, number]> = [
      ['assets/food/pumpkin.glb', 12.15, 0.98, -0.05, 0.45],
      ['assets/food/cabbage.glb', 12.2, 0.98, 0.52, 0.36],
      ['assets/food/tomato.glb', 12.18, 0.98, 1.0, 0.28],
      ['assets/food/carrot.glb', 12.22, 0.98, 1.35, 0.34],
    ];
    await Promise.all(
      props.map(async ([url, x, y, z, size]) => {
        try {
          const { scene } = await this.assetManager.loadNormalized(url, size, 'max');
          scene.position.set(x, y, z);
          scene.userData.interactType = 'shop';
          scene.traverse((c) => {
            c.userData.interactType = 'shop';
          });
          this.group.add(scene);
        } catch {
          // Optional stall garnish
        }
      })
    );
  }

  private async buildMerchantNPC(): Promise<void> {
    try {
      const { scene, animations } = await this.assetManager.loadNormalized(
        'assets/characters/character-female-a.glb',
        1.65,
        'height'
      );
      scene.position.set(10.8, 0, 2.5);
      scene.rotation.y = -Math.PI * 0.45;
      scene.userData.interactType = 'shop';
      scene.traverse((child) => {
        child.userData.interactType = 'shop';
      });

      this.interactables.push({
        type: 'shop',
        object: scene,
        position: scene.position.clone(),
        interactRadius: 3.6,
      });
      this.colliders.push({ x: scene.position.x, z: scene.position.z, radius: 0.6 });

      if (animations.length > 0) {
        this.npcMixer = new THREE.AnimationMixer(scene);
        const idleClip =
          animations.find((a) => a.name.toLowerCase() === 'idle') ??
          animations.find((a) => /idle/i.test(a.name)) ??
          animations[0];
        this.npcMixer.clipAction(idleClip).play();
      }

      const badge = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffd54f,
          emissive: 0xd48a10,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        })
      );
      badge.position.set(0, 2.25, 0);
      badge.name = 'ShopMarker';
      scene.add(badge);

      this.npcGroup = scene;
      this.group.add(scene);
    } catch (err) {
      console.warn('Could not load merchant NPC:', err);
    }
  }

  public setRainWetness(rainFactor: number): void {
    const damp = 1 - rainFactor * 0.18;
    const rough = THREE.MathUtils.lerp(0.94, 0.76, rainFactor);
    if (this.groundMat) {
      this.groundMat.color.copy(this.baseGroundColor).multiplyScalar(damp);
      this.groundMat.roughness = rough;
    }
    if (this.yardMat) {
      this.yardMat.color.copy(this.baseYardColor).multiplyScalar(damp);
      this.yardMat.roughness = rough;
    }
  }

  public update(dt: number, nightLightFactor = 0, rainFactor = 0): void {
    this.elapsed += dt;

    if (this.windmillBlades) {
      this.windmillBlades.rotation.z -= dt * (0.55 + rainFactor * 0.52);
    }

    this.updateCampfire(dt, nightLightFactor);

    if (this.workbenchLabel) {
      this.workbenchLabel.position.y = 2.08 + Math.sin(this.elapsed * 2.6) * 0.08;
    }

    if (this.homeDoorLabel) {
      this.homeDoorLabel.position.y = 2.35 + Math.sin(this.elapsed * 2.8 + 0.5) * 0.08;
    }
    if (this.homeDoorRing) {
      const s = 0.96 + Math.sin(this.elapsed * 3.4) * 0.08;
      this.homeDoorRing.scale.set(s, s, 1);
    }

    if (this.barrelLabel && this.barrelUnlocked) {
      this.barrelLabel.position.y = 1.75 + Math.sin(this.elapsed * 3.0 + 1.1) * 0.07;
    }

    if (this.npcMixer) {
      this.npcMixer.update(dt);
    }

    if (this.npcGroup) {
      const marker = this.npcGroup.getObjectByName('ShopMarker');
      if (marker) {
        marker.position.y = 2.25 + Math.sin(this.elapsed * 3.0) * 0.1;
        marker.rotation.y += dt * 1.6;
      }
      if (!this.npcMixer) {
        this.npcGroup.position.y = Math.abs(Math.sin(this.elapsed * 2.2)) * 0.03;
      }
    }
  }
}
