import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import type { CircleCollider } from './FarmWorld';
import type { WildItemId } from '../config/items';
import { t, type TranslationKey } from '../i18n';

export type RegionId = 'farm' | 'town' | 'woods' | 'lake';

export interface RegionInfo {
  id: RegionId;
  name: string;
  icon: string;
  spawn: THREE.Vector3;
  center: { x: number; z: number };
  color: string;
}

export const REGIONS: Record<RegionId, RegionInfo> = {
  farm: {
    id: 'farm',
    name: '中央农场',
    icon: '🏡',
    spawn: new THREE.Vector3(0, 0, 9.6),
    center: { x: 0, z: 0 },
    color: '#7ec15c',
  },
  town: {
    id: 'town',
    name: '乡村小镇',
    icon: '🏘️',
    spawn: new THREE.Vector3(32.5, 0, 0),
    center: { x: 42, z: 0 },
    color: '#d8c39e',
  },
  woods: {
    id: 'woods',
    name: '迷雾森林',
    icon: '🌲',
    spawn: new THREE.Vector3(0, 0, -29.5),
    center: { x: 0, z: -42 },
    color: '#4e8a45',
  },
  lake: {
    id: 'lake',
    name: '夕阳湖畔',
    icon: '🌅',
    spawn: new THREE.Vector3(-30.0, 0, 0),
    center: { x: -42, z: 0 },
    color: '#4fb2d6',
  },
};

export function getRegionName(id: RegionId): string {
  return t(`region.${id}` as TranslationKey);
}

export type OpenWorldInteractKind =
  | 'signpost'
  | 'town_seed_npc'
  | 'town_carpenter_npc'
  | 'town_mayor_npc'
  | 'fishing_spot'
  | 'wild_pickup';

export interface WildPickupNode {
  id: string;
  itemId: Extract<WildItemId, 'mushroom' | 'berry'>;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface OpenWorldInteractable {
  kind: OpenWorldInteractKind;
  object: THREE.Object3D;
  position: THREE.Vector3;
  labelKey: TranslationKey;
  pickupId?: string;
}

function createLabelSprite(text: string, bg = 'rgba(74, 46, 25, 0.88)'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 120;
  const ctx = canvas.getContext('2d')!;

  const draw = (label: string, fillBg: string) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const padX = 20;
    const padY = 18;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = 30;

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
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#e7be75';
    ctx.stroke();

    ctx.fillStyle = '#fff9eb';
    ctx.font = 'bold 31px "Segoe UI", "Microsoft YaHei", sans-serif';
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
  sprite.scale.set(3.1, 0.72, 1);
  sprite.userData.updateLabel = (next: string) => {
    draw(next, bg);
    tex.needsUpdate = true;
  };
  return sprite;
}

export class OpenWorldRegions {
  public readonly group = new THREE.Group();
  public readonly colliders: CircleCollider[] = [];
  public readonly interactables: OpenWorldInteractable[] = [];
  public readonly wildPickups: WildPickupNode[] = [];
  public readonly fishingSpotPosition = new THREE.Vector3(-40.0, 0, 0);
  public readonly swayTargets: Array<{ obj: THREE.Object3D; strength: number }> = [];

  private readonly assetManager: AssetManager;
  private readonly nightLanterns: Array<{
    light: THREE.PointLight;
    bulbMat: THREE.MeshStandardMaterial;
  }> = [];
  private lakeWaterMesh: THREE.Mesh | null = null;
  private lakeRippleRing: THREE.Mesh | null = null;
  private campLight: THREE.PointLight | null = null;
  private fishingLabel: THREE.Sprite | null = null;
  private readonly dynamicLabels: Array<{ sprite: THREE.Sprite; key: TranslationKey }> = [];
  private readonly npcMixers: THREE.AnimationMixer[] = [];
  private elapsed = 0;

  constructor(assetManager: AssetManager) {
    this.assetManager = assetManager;
    this.group.name = 'OpenWorldRegions';
  }

  public getRequiredAssetUrls(): string[] {
    return [
      'assets/town/road.glb',
      'assets/town/fountain-round.glb',
      'assets/town/planks.glb',
      'assets/town/stall-red.glb',
      'assets/town/stall-green.glb',
      'assets/town/stall-bench.glb',
      'assets/town/lantern.glb',
      'assets/characters/character-female-b.glb',
      'assets/characters/character-male-a.glb',
      'assets/characters/character-male-b.glb',
      'assets/tools/signpost.glb',
      'assets/tools/tent.glb',
      'assets/tools/campfire-fishing-stand.glb',
      'assets/tools/barrel.glb',
      'assets/tools/tree-autumn.glb',
      'assets/tools/tree-autumn-tall.glb',
      'assets/nature_fbx/MapleTree_1.fbx',
      'assets/nature_fbx/MapleTree_2.fbx',
      'assets/nature_fbx/NormalTree_1.fbx',
      'assets/nature_fbx/NormalTree_2.fbx',
      'assets/nature_fbx/BirchTree_3.fbx',
      'assets/nature_fbx/Bush.fbx',
      'assets/crops_fbx/Mushroom_4.fbx',
      'assets/crops_fbx/BushBerries_4.fbx',
    ];
  }

  public async build(): Promise<void> {
    this.buildBiomeGroundPatches();
    await Promise.all([
      this.buildRoadsAndSignposts(),
      this.buildTownSquare(),
      this.buildWildWoods(),
      this.buildSunsetLake(),
    ]);
  }

  private buildBiomeGroundPatches(): void {
    // 1. East: Town Square cobblestone plaza
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(14.5, 40),
      new THREE.MeshStandardMaterial({ color: 0xc8c0b2, roughness: 0.92 })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(42, 0.015, 0);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // 2. North: Wild Woods mossy forest floor
    const woodsFloor = new THREE.Mesh(
      new THREE.CircleGeometry(23, 40),
      new THREE.MeshStandardMaterial({ color: 0x568d47, roughness: 0.96 })
    );
    woodsFloor.rotation.x = -Math.PI / 2;
    woodsFloor.position.set(0, 0.012, -43);
    woodsFloor.receiveShadow = true;
    this.group.add(woodsFloor);

    // 3. West: Sunset Lake sandy beach + translucent turquoise water
    const sand = new THREE.Mesh(
      new THREE.CircleGeometry(17.5, 40),
      new THREE.MeshStandardMaterial({ color: 0xe2ca97, roughness: 0.94 })
    );
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(-46, 0.012, 0);
    sand.receiveShadow = true;
    this.group.add(sand);

    const lakeBed = new THREE.Mesh(
      new THREE.CircleGeometry(13.6, 36),
      new THREE.MeshStandardMaterial({ color: 0x246d87, roughness: 0.9 })
    );
    lakeBed.rotation.x = -Math.PI / 2;
    lakeBed.position.set(-47.5, 0.025, 0);
    this.group.add(lakeBed);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x45b8dc,
      emissive: 0x165e78,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.78,
      roughness: 0.18,
      metalness: 0.12,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(13.3, 36), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(-47.5, 0.08, 0);
    water.receiveShadow = true;
    this.lakeWaterMesh = water;
    this.group.add(water);

    // Gentle expanding ripple ring near the pier fishing spot
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 24),
      new THREE.MeshBasicMaterial({
        color: 0xdff8ff,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
      })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(-41.8, 0.11, 0);
    this.lakeRippleRing = ripple;
    this.group.add(ripple);

    // Lake water boundary colliders so player walks on the pier but doesn't walk into deep lake
    const lakeCenter = { x: -47.5, z: 0 };
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      // Leave east pier gap open (angle near 0)
      if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0) continue;
      this.colliders.push({
        x: lakeCenter.x + Math.cos(a) * 11.8,
        z: lakeCenter.z + Math.sin(a) * 11.8,
        radius: 2.6,
      });
    }
    this.colliders.push({ x: -47.5, z: 0, radius: 6.2 });
  }

  private async buildRoadsAndSignposts(): Promise<void> {
    const roadTasks: Promise<void>[] = [];

    // East stone road (Farm -> Town Square: x = 15..29, z = 0)
    for (let x = 15; x <= 29; x += 2.8) {
      roadTasks.push(this.placeStatic('assets/town/road.glb', x, 0, 2.85, 'width', Math.PI / 2, 0.02, false));
    }
    // North dirt road (Farm -> Wild Woods: z = -11..-31, x = 0)
    for (let z = -11.5; z >= -31.5; z -= 2.2) {
      roadTasks.push(this.placeStatic('assets/farm/Path_Dirt.glb', 0, z, 2.35, 'width', 0, 0.016, false));
    }
    // West dirt road (Farm -> Sunset Lake: x = -11.5..-31.5, z = 0)
    for (let x = -12.0; x >= -32.0; x -= 2.2) {
      roadTasks.push(this.placeStatic('assets/farm/Path_Dirt.glb', x, 0, 2.35, 'width', Math.PI / 2, 0.016, false));
    }

    // 4 Interactive Wooden Signposts at each region entrance
    const signs: Array<{ x: number; z: number; rotY: number; labelKey: TranslationKey }> = [
      { x: 11.4, z: -2.6, rotY: 0.2, labelKey: 'label.signCross' },
      { x: 30.2, z: 3.0, rotY: -0.35, labelKey: 'label.signTown' },
      { x: 3.0, z: -27.5, rotY: 0.4, labelKey: 'label.signWoods' },
      { x: -27.5, z: 3.0, rotY: 0.5, labelKey: 'label.signLake' },
    ];

    for (const s of signs) {
      roadTasks.push(
        (async () => {
          const { scene } = await this.assetManager.loadNormalized('assets/tools/signpost.glb', 2.0, 'height');
          scene.position.set(s.x, 0, s.z);
          scene.rotation.y = s.rotY;
          scene.userData.openWorldKind = 'signpost';
          scene.userData.openWorldLabelKey = s.labelKey;
          scene.traverse((c) => {
            c.userData.openWorldKind = 'signpost';
            c.userData.openWorldLabelKey = s.labelKey;
          });
          this.colliders.push({ x: s.x, z: s.z, radius: 0.45 });
          this.interactables.push({
            kind: 'signpost',
            object: scene,
            position: new THREE.Vector3(s.x, 0, s.z),
            labelKey: s.labelKey,
          });
          this.group.add(scene);
        })()
      );
    }

    await Promise.all(roadTasks);
  }

  private async buildTownSquare(): Promise<void> {
    const tasks: Promise<void>[] = [];

    // Central Round Fountain
    tasks.push(
      (async () => {
        const { scene } = await this.assetManager.loadNormalized(
          'assets/town/fountain-round.glb',
          3.8,
          'width'
        );
        scene.position.set(42, 0, 0);
        this.colliders.push({ x: 42, z: 0, radius: 2.05 });
        this.group.add(scene);
      })()
    );

    // 4 Cozy Low-Poly Timber & Stone Village Cottages around the plaza
    const cottages: Array<[number, number, number, number]> = [
      [35.5, -12.5, 0.15, 0xc75240],
      [48.5, -12.5, -0.2, 0x4b749f],
      [53.5, 2.5, -Math.PI / 2, 0xb86d35],
      [42.5, 13.5, Math.PI, 0x5c8c53],
    ];
    for (const [cx, cz, rotY, roofHex] of cottages) {
      this.buildVillageCottage(cx, cz, rotY, roofHex);
    }

    // Town Market Stalls: Red Stall (Seed Merchant) & Green Stall (Furniture Carpenter)
    tasks.push(
      (async () => {
        const { scene: redStall } = await this.assetManager.loadNormalized(
          'assets/town/stall-red.glb',
          3.1,
          'height'
        );
        redStall.position.set(36.2, 0, -5.8);
        redStall.rotation.y = 0.2;
        this.colliders.push({ x: 36.2, z: -5.8, radius: 1.7 });
        this.group.add(redStall);

        const { scene: greenStall } = await this.assetManager.loadNormalized(
          'assets/town/stall-green.glb',
          3.1,
          'height'
        );
        greenStall.position.set(47.8, 0, -5.8);
        greenStall.rotation.y = -0.2;
        this.colliders.push({ x: 47.8, z: -5.8, radius: 1.7 });
        this.group.add(greenStall);
      })()
    );

    // Benches around the plaza
    const benches: Array<[number, number, number]> = [
      [38.5, 4.6, 0.4],
      [45.5, 4.6, -0.4],
      [42.0, -5.5, 0],
    ];
    for (const [bx, bz, rotY] of benches) {
      tasks.push(this.placeStatic('assets/town/stall-bench.glb', bx, bz, 1.5, 'width', rotY, 0, true, 0.7));
    }

    // 4 Night-lit Town Streetlamps
    const townLamps: Array<[number, number]> = [
      [34.5, 4.5],
      [49.5, 4.5],
      [34.5, -2.5],
      [49.5, -2.5],
    ];
    for (const [lx, lz] of townLamps) {
      tasks.push(this.placeLantern(lx, lz));
    }

    // 3 Interactive Town NPCs
    tasks.push(
      this.spawnTownNPC(
        'assets/characters/character-female-b.glb',
        36.6,
        -3.6,
        0.2,
        'town_seed_npc',
        'label.npcSeed'
      ),
      this.spawnTownNPC(
        'assets/characters/character-male-b.glb',
        47.4,
        -3.6,
        -0.2,
        'town_carpenter_npc',
        'label.npcCarpenter'
      ),
      this.spawnTownNPC(
        'assets/characters/character-male-a.glb',
        42.0,
        5.8,
        Math.PI,
        'town_mayor_npc',
        'label.npcMayor'
      )
    );

    await Promise.all(tasks);
  }

  private buildVillageCottage(x: number, z: number, rotY: number, roofColor: number): void {
    const house = new THREE.Group();
    house.position.set(x, 0, z);
    house.rotation.y = rotY;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa7a095, roughness: 0.9 });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf6ebd6, roughness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x754925, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.82 });
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xffb347,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 4.6), stoneMat);
    base.position.y = 0.65;
    base.castShadow = true;
    base.receiveShadow = true;

    const upper = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.3, 4.4), plasterMat);
    upper.position.y = 2.45;
    upper.castShadow = true;
    upper.receiveShadow = true;

    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.6, 4), roofMat);
    roof.position.y = 4.9;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.85, 0.22), woodMat);
    door.position.set(0, 0.92, 2.32);

    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.22), winMat);
    winL.position.set(-1.55, 2.55, 2.22);
    const winR = winL.clone();
    winR.position.x = 1.55;

    house.add(base, upper, roof, door, winL, winR);
    this.colliders.push({ x, z, radius: 3.1 });
    this.group.add(house);
  }

  private async spawnTownNPC(
    url: string,
    x: number,
    z: number,
    rotY: number,
    kind: OpenWorldInteractKind,
    labelKey: TranslationKey
  ): Promise<void> {
    try {
      const { scene, animations } = await this.assetManager.loadNormalized(url, 1.65, 'height');
      scene.position.set(x, 0, z);
      scene.rotation.y = rotY;
      scene.userData.openWorldKind = kind;
      scene.userData.openWorldLabelKey = labelKey;
      scene.traverse((c) => {
        c.userData.openWorldKind = kind;
        c.userData.openWorldLabelKey = labelKey;
      });

      const sprite = createLabelSprite(t(labelKey));
      sprite.position.set(0, 2.35, 0);
      scene.add(sprite);
      this.dynamicLabels.push({ sprite, key: labelKey });

      if (animations.length > 0) {
        const mixer = new THREE.AnimationMixer(scene);
        const idle =
          animations.find((a) => a.name.toLowerCase() === 'idle') ??
          animations.find((a) => /idle/i.test(a.name)) ??
          animations[0];
        mixer.clipAction(idle).play();
        this.npcMixers.push(mixer);
      }

      this.colliders.push({ x, z, radius: 0.6 });
      this.interactables.push({
        kind,
        object: scene,
        position: new THREE.Vector3(x, 0, z),
        labelKey,
      });
      this.group.add(scene);
    } catch (err) {
      console.warn(`Could not spawn town NPC ${url}:`, err);
    }
  }

  private async buildWildWoods(): Promise<void> {
    const tasks: Promise<void>[] = [];

    // Perimeter scenic Maple, Birch, Oak & Pine trees
    const scenicTrees: Array<[string, number, number, number, number]> = [
      ['assets/nature_fbx/MapleTree_1.fbx', -14.5, -34.0, 5.8, 0.3],
      ['assets/nature_fbx/MapleTree_2.fbx', 15.0, -35.5, 6.0, 1.2],
      ['assets/nature_fbx/MapleTree_1.fbx', -18.5, -46.5, 6.2, 2.1],
      ['assets/nature_fbx/MapleTree_2.fbx', 18.0, -48.0, 5.9, 0.8],
      ['assets/nature_fbx/NormalTree_1.fbx', -8.0, -54.0, 6.4, 1.5],
      ['assets/nature_fbx/NormalTree_2.fbx', 8.5, -55.0, 6.3, 2.7],
      ['assets/nature_fbx/BirchTree_3.fbx', -20.0, -38.0, 5.6, 0.9],
      ['assets/nature_fbx/BirchTree_3.fbx', 20.5, -40.5, 5.7, 1.8],
      ['assets/farm/Tree_Pine.glb', -2.5, -56.0, 6.8, 0.4],
      ['assets/farm/Tree_Pine.glb', 13.5, -52.5, 6.5, 2.2],
      ['assets/farm/Rock_Large.glb', -15.5, -41.5, 2.1, 0.6],
      ['assets/farm/Rock_Large.glb', 14.2, -43.5, 2.0, 1.7],
    ];
    for (const [url, x, z, size, rotY] of scenicTrees) {
      tasks.push(this.placeStatic(url, x, z, size, 'height', rotY, 0, true, 0.95));
    }

    // Low-cost decorative forest bushes (castShadow = false for 60 FPS)
    const bushSpots: Array<[number, number]> = [
      [-6.5, -34.5],
      [6.8, -36.0],
      [-11.5, -48.5],
      [11.0, -47.0],
      [-2.0, -49.5],
    ];
    for (const [bx, bz] of bushSpots) {
      tasks.push(this.placeStatic('assets/nature_fbx/Bush.fbx', bx, bz, 1.15, 'height', Math.random() * 6, 0, false));
    }

    // 8 Daily Wild Pickup spots (4 Wild Mushrooms + 4 Forest Berries)
    const pickupSpots: Array<{
      id: string;
      itemId: 'mushroom' | 'berry';
      x: number;
      z: number;
    }> = [
      { id: 'wild_mush_1', itemId: 'mushroom', x: -5.5, z: -36.5 },
      { id: 'wild_mush_2', itemId: 'mushroom', x: 7.2, z: -39.5 },
      { id: 'wild_mush_3', itemId: 'mushroom', x: -10.2, z: -44.2 },
      { id: 'wild_mush_4', itemId: 'mushroom', x: 4.5, z: -49.2 },
      { id: 'wild_berry_1', itemId: 'berry', x: -8.4, z: -38.8 },
      { id: 'wild_berry_2', itemId: 'berry', x: 10.5, z: -36.8 },
      { id: 'wild_berry_3', itemId: 'berry', x: -3.2, z: -45.6 },
      { id: 'wild_berry_4', itemId: 'berry', x: 9.2, z: -46.8 },
    ];

    for (const spot of pickupSpots) {
      tasks.push(
        (async () => {
          const url =
            spot.itemId === 'mushroom'
              ? 'assets/crops_fbx/Mushroom_4.fbx'
              : 'assets/crops_fbx/BushBerries_4.fbx';
          const { scene } = await this.assetManager.loadNormalized(
            url,
            spot.itemId === 'mushroom' ? 0.72 : 1.05,
            'height',
            false,
            false
          );
          scene.position.set(spot.x, 0, spot.z);

          // Small golden sparkle beacon so wild pickups are easy to spot among trees
          const gem = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshStandardMaterial({
              color: spot.itemId === 'mushroom' ? 0xffdf7a : 0xff7fa8,
              emissive: spot.itemId === 'mushroom' ? 0xd99212 : 0xb82452,
              emissiveIntensity: 0.65,
              roughness: 0.25,
            })
          );
          gem.position.y = spot.itemId === 'mushroom' ? 1.05 : 1.35;
          gem.name = 'WildGem';
          scene.add(gem);

          const labelKey: TranslationKey =
            spot.itemId === 'mushroom' ? 'label.pickMushroom' : 'label.pickBerry';
          scene.userData.openWorldKind = 'wild_pickup';
          scene.userData.pickupId = spot.id;
          scene.userData.openWorldLabelKey = labelKey;
          scene.traverse((c) => {
            c.userData.openWorldKind = 'wild_pickup';
            c.userData.pickupId = spot.id;
            c.userData.openWorldLabelKey = labelKey;
          });

          const node: WildPickupNode = {
            id: spot.id,
            itemId: spot.itemId,
            position: new THREE.Vector3(spot.x, 0, spot.z),
            mesh: scene,
            collected: false,
          };
          this.wildPickups.push(node);
          this.interactables.push({
            kind: 'wild_pickup',
            object: scene,
            position: node.position.clone(),
            labelKey,
            pickupId: spot.id,
          });
          this.group.add(scene);
        })()
      );
    }

    await Promise.all(tasks);
  }

  private async buildSunsetLake(): Promise<void> {
    const tasks: Promise<void>[] = [];

    // Wooden Pier built from town/planks.glb extending from shore (-33.5) out over water (-40.5)
    for (let x = -33.5; x >= -40.5; x -= 2.2) {
      tasks.push(this.placeStatic('assets/town/planks.glb', x, 0, 2.4, 'width', Math.PI / 2, 0.14, false));
    }

    // Fishing spot interactive hitbox + bobbing label at end of pier
    const fishingGroup = new THREE.Group();
    fishingGroup.position.copy(this.fishingSpotPosition);
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.2, 2.6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.position.y = 1.0;
    fishingGroup.add(hit);

    const label = createLabelSprite(t('label.fishing'), 'rgba(36, 98, 138, 0.92)');
    label.position.set(0, 1.9, 0);
    fishingGroup.add(label);
    this.fishingLabel = label;
    this.dynamicLabels.push({ sprite: label, key: 'label.fishing' });

    fishingGroup.userData.openWorldKind = 'fishing_spot';
    fishingGroup.userData.openWorldLabelKey = 'label.fishing';
    fishingGroup.traverse((c) => {
      c.userData.openWorldKind = 'fishing_spot';
      c.userData.openWorldLabelKey = 'label.fishing';
    });
    this.interactables.push({
      kind: 'fishing_spot',
      object: fishingGroup,
      position: this.fishingSpotPosition.clone(),
      labelKey: 'label.fishing',
    });
    this.group.add(fishingGroup);

    // Lakeside Campsite props: Tent, Campfire Fishing Stand, Barrels, Autumn Trees, 2 Night Lanterns
    tasks.push(
      this.placeStatic('assets/tools/tent.glb', -31.5, -7.2, 2.8, 'height', 0.5, 0, true, 1.7),
      this.placeStatic('assets/tools/campfire-fishing-stand.glb', -32.2, -3.2, 1.9, 'height', 0.3, 0, true, 0.9),
      this.placeStatic('assets/tools/barrel.glb', -30.5, 4.2, 1.15, 'height', 0.4, 0, true, 0.65),
      this.placeStatic('assets/tools/tree-autumn.glb', -30.0, -12.5, 4.8, 'height', 0.5, 0, true, 0.9),
      this.placeStatic('assets/tools/tree-autumn-tall.glb', -36.5, -14.8, 5.6, 'height', 1.2, 0, true, 0.9),
      this.placeStatic('assets/tools/tree-autumn.glb', -30.5, 11.5, 4.9, 'height', 2.1, 0, true, 0.9),
      this.placeStatic('assets/tools/tree-autumn-tall.glb', -38.5, 14.5, 5.4, 'height', 0.7, 0, true, 0.9),
      this.placeLantern(-33.0, 2.3),
      this.placeLantern(-29.2, -5.2)
    );

    // Warm campsite fire light
    const campLight = new THREE.PointLight(0xff8e3c, 1.6, 10, 1.6);
    campLight.position.set(-32.2, 1.0, -3.2);
    this.campLight = campLight;
    this.group.add(campLight);

    await Promise.all(tasks);
  }

  private async placeStatic(
    url: string,
    x: number,
    z: number,
    size: number,
    fitMode: 'height' | 'width' | 'max',
    rotY = 0,
    y = 0,
    castShadow = true,
    colliderRadius?: number
  ): Promise<void> {
    try {
      const { scene } = await this.assetManager.loadNormalized(url, size, fitMode, false, castShadow);
      scene.position.set(x, y, z);
      if (rotY) scene.rotation.y = rotY;
      if (colliderRadius) {
        this.colliders.push({ x, z, radius: colliderRadius });
      }
      if (url.includes('Tree') || url.includes('tree-')) {
        this.swayTargets.push({ obj: scene, strength: 0.02 });
      } else if (url.includes('Bush')) {
        this.swayTargets.push({ obj: scene, strength: 0.036 });
      }
      this.group.add(scene);
    } catch (err) {
      console.warn(`Could not place open-world asset ${url}:`, err);
    }
  }

  private async placeLantern(x: number, z: number): Promise<void> {
    try {
      const { scene } = await this.assetManager.loadNormalized('assets/town/lantern.glb', 2.7, 'height');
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

      const light = new THREE.PointLight(0xffa447, 0, 12, 1.6);
      light.position.set(0, 2.35, 0);
      scene.add(light);

      this.nightLanterns.push({ light, bulbMat });
      this.colliders.push({ x, z, radius: 0.32 });
      this.group.add(scene);
    } catch {
      // Optional lantern
    }
  }

  public getPickupById(id: string): WildPickupNode | null {
    return this.wildPickups.find((p) => p.id === id) ?? null;
  }

  public collectWildPickup(id: string): WildPickupNode | null {
    const node = this.getPickupById(id);
    if (!node || node.collected) return null;
    node.collected = true;
    node.mesh.visible = false;
    return node;
  }

  /** Refreshes 6~8 wild pickups every morning! */
  public refreshDailyPickups(): void {
    // Shuffle and enable 6 to 8 nodes
    const count = 6 + Math.floor(Math.random() * 3); // 6, 7, or 8
    const indices = this.wildPickups.map((_, i) => i).sort(() => Math.random() - 0.5);
    const activeSet = new Set(indices.slice(0, count));
    this.wildPickups.forEach((node, idx) => {
      node.collected = !activeSet.has(idx);
      node.mesh.visible = !node.collected;
    });
  }

  public getRaycastObjects(): THREE.Object3D[] {
    return this.interactables.filter((i) => i.object.visible).map((i) => i.object);
  }

  public findNearestInteractable(pos: THREE.Vector3, maxDist: number): OpenWorldInteractable | null {
    let best: OpenWorldInteractable | null = null;
    let bestD = maxDist;
    for (const item of this.interactables) {
      if (!item.object.visible) continue;
      const d = pos.distanceTo(item.position);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  public refreshLabels(): void {
    for (const item of this.dynamicLabels) {
      (item.sprite.userData.updateLabel as ((s: string) => void) | undefined)?.(t(item.key));
    }
  }

  public setWorldLabelsVisible(visible: boolean): void {
    for (const item of this.dynamicLabels) {
      item.sprite.visible = visible;
    }
  }

  public update(dt: number, nightLightFactor: number): void {
    this.elapsed += dt;

    for (const m of this.npcMixers) {
      m.update(dt);
    }

    for (let i = 0; i < this.nightLanterns.length; i++) {
      const l = this.nightLanterns[i];
      const shimmer = 1 + Math.sin(this.elapsed * 5 + i * 1.4) * 0.05;
      l.light.intensity = nightLightFactor * 3.6 * shimmer;
      l.bulbMat.emissiveIntensity = 0.12 + nightLightFactor * 1.65;
    }

    if (this.campLight) {
      this.campLight.intensity = 1.4 + nightLightFactor * 2.5 + Math.sin(this.elapsed * 11) * 0.2;
    }

    if (this.lakeWaterMesh) {
      this.lakeWaterMesh.position.y = 0.08 + Math.sin(this.elapsed * 1.8) * 0.018;
    }

    if (this.lakeRippleRing) {
      const p = (this.elapsed * 0.55) % 1;
      const s = 0.7 + p * 2.4;
      this.lakeRippleRing.scale.set(s, s, 1);
      (this.lakeRippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.65;
    }

    if (this.fishingLabel) {
      this.fishingLabel.position.y = 1.9 + Math.sin(this.elapsed * 2.6) * 0.08;
    }

    for (const node of this.wildPickups) {
      if (node.collected) continue;
      const gem = node.mesh.getObjectByName('WildGem');
      if (gem) {
        gem.rotation.y += dt * 2.1;
        gem.position.y = (node.itemId === 'mushroom' ? 1.05 : 1.35) + Math.sin(this.elapsed * 3.2 + node.position.x) * 0.09;
      }
    }
  }
}
