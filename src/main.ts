import './style.css';
import * as THREE from 'three';
import { CROP_ORDER, CROPS, getCropStageInfo, type CropId } from './config/crops';
import { DISH_ORDER, DISHES, type DishId } from './config/cooking';
import { FURNITURE, type FurnitureId } from './config/furniture';
import { NPCS, type NpcId } from './config/npcs';
import {
  getCropName,
  getDishName,
  getFurnitureName,
  getItemMeta,
  getRecipeName,
  PRODUCE,
  WILD_ITEMS,
  type ItemKey,
} from './config/items';
import {
  MALT_DRINK_SELL_PRICE,
  RECIPE_MAP,
  STAMINA_COSTS,
  type RecipeId,
  type SprinklerKind,
} from './config/recipes';
import { AssetManager } from './core/AssetManager';
import { AudioManager } from './core/AudioManager';
import { SoundscapeManager } from './core/SoundscapeManager';
import { EconomySystem, type EconomyState } from './systems/EconomySystem';
import { DayNightSystem } from './systems/DayNightSystem';
import { WeatherSystem, type WeatherType } from './systems/WeatherSystem';
import { FeedbackSystem } from './systems/FeedbackSystem';
import { SettingsManager } from './systems/SettingsManager';
import { WorldAmbientAnimator } from './world/WorldAmbientAnimator';
import { FarmWorld, type CircleCollider, type WorldInteractType } from './world/FarmWorld';
import {
  getRegionName,
  OpenWorldRegions,
  REGIONS,
  type OpenWorldInteractKind,
  type RegionId,
} from './world/OpenWorldRegions';
import { InteriorWorld } from './world/InteriorWorld';
import {
  FarmGrid,
  type FarmPlot,
  type SerializedPlot,
  type SerializedSprinkler,
} from './world/FarmGrid';
import { AnimalSystem, type AnimalAgent } from './world/AnimalSystem';
import {
  ForagingSystem,
  type ForagingNode,
  type SerializedForagingNode,
} from './world/ForagingSystem';
import { PlayerController, type HeldToolVisual } from './player/PlayerController';
import { HUD, type HotbarSlotId } from './ui/HUD';
import { renderDishPreviews } from './ui/DishPreview';
import { onLanguageChange, t, type TranslationKey } from './i18n';

const SAVE_STORAGE_KEY = 'cozy_lowpoly_farm_save_v1';

interface SavePayload {
  version: number;
  economy: Partial<EconomyState>;
  plots: SerializedPlot[];
  sprinklers?: SerializedSprinkler[];
  foraging?: SerializedForagingNode[];
  weather?: WeatherType;
  tomorrowWeather?: WeatherType;
  muted: boolean;
  activeSlot: HotbarSlotId;
}

class CozyFarmGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly settings = new SettingsManager();
  private readonly assetManager = new AssetManager();
  private readonly audio: AudioManager;
  private readonly soundscape: SoundscapeManager;
  private readonly economy = new EconomySystem();
  private readonly feedback: FeedbackSystem;
  private readonly dayNight: DayNightSystem;
  private readonly weather = new WeatherSystem();
  private readonly worldAmbient = new WorldAmbientAnimator();

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fillLight!: THREE.DirectionalLight;

  private readonly outdoorRoot = new THREE.Group();
  private readonly interiorRoot = new THREE.Group();
  private readonly outdoorFog = new THREE.Fog(0xdbeed8, 40, 88);
  private readonly farmWorld: FarmWorld;
  private readonly openWorld: OpenWorldRegions;
  private readonly interiorWorld: InteriorWorld;
  private readonly farmGrid: FarmGrid;
  private readonly foraging: ForagingSystem;
  private readonly animals: AnimalSystem;
  private readonly player: PlayerController;
  private readonly hud: HUD;

  private isIndoors = false;
  private isTransitioningScene = false;
  private rightDownX = 0;
  private rightDownY = 0;
  private hoveredOpenWorld: {
    kind: OpenWorldInteractKind;
    position: THREE.Vector3;
    labelKey: TranslationKey;
    pickupId?: string;
  } | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private hoveredPlot: FarmPlot | null = null;
  private hoveredForagingNode: ForagingNode | null = null;
  private hoveredAnimal: AnimalAgent | null = null;
  private hoveredInteractable: WorldInteractType | null = null;

  private cameraYaw = 0;
  private cameraPitch = 0.74;
  private cameraDistance = 18.0;
  private readonly cameraTarget = new THREE.Vector3(0, 0.8, 6.5);
  private isRightDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private isSleeping = false;
  private readonly clock = new THREE.Clock();

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const initSettings = this.settings.get();
    this.audio = new AudioManager(initSettings.muted, initSettings.sfxVolume / 100);
    this.soundscape = new SoundscapeManager(
      initSettings.muted,
      initSettings.bgmVolume / 100,
      initSettings.ambientVolume / 100
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = initSettings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc5e6f8);
    this.scene.fog = this.outdoorFog;

    this.outdoorRoot.name = 'OutdoorRoot';
    this.interiorRoot.name = 'InteriorRoot';
    this.interiorRoot.visible = false;
    this.scene.add(this.outdoorRoot, this.interiorRoot);

    this.camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      0.5,
      160
    );

    this.setupLighting();

    this.feedback = new FeedbackSystem(document.getElementById('floating-texts')!);
    this.dayNight = new DayNightSystem(this.scene, this.sunLight, this.hemiLight, this.fillLight);

    this.farmWorld = new FarmWorld(this.assetManager);
    this.openWorld = new OpenWorldRegions(this.assetManager);
    this.interiorWorld = new InteriorWorld(this.assetManager, this.feedback);
    this.farmGrid = new FarmGrid(this.assetManager, this.feedback);
    this.foraging = new ForagingSystem(this.assetManager, this.feedback);
    this.animals = new AnimalSystem(this.assetManager);
    this.player = new PlayerController(this.assetManager, this.audio);

    this.outdoorRoot.add(this.farmWorld.group);
    this.outdoorRoot.add(this.openWorld.group);
    this.outdoorRoot.add(this.farmGrid.group);
    this.outdoorRoot.add(this.foraging.group);
    this.outdoorRoot.add(this.animals.group);
    this.outdoorRoot.add(this.weather.group);
    this.outdoorRoot.add(this.worldAmbient.group);
    this.interiorRoot.add(this.interiorWorld.group);
    this.scene.add(this.player.group);
    this.scene.add(this.feedback.group);

    this.hud = new HUD(this.economy, this.audio, this.settings, {
      onSelectSlot: (slot) => {
        if (slot !== 'sprinkler_basic' && slot !== 'sprinkler_quality') {
          this.farmGrid.setSprinklerPreview(null, null);
        }
        this.syncHeldTool(slot);
        this.saveGame();
      },
      onSleep: () => {
        void this.sleepToNextDay();
      },
      onSaveNow: () => {
        this.saveGame();
      },
      onResetSave: () => {
        void this.resetSave();
      },
      onCraftRecipe: (recipeId) => {
        this.handleCraftRecipe(recipeId);
      },
      onCookDish: (dishId) => {
        this.handleCookDish(dishId);
      },
      onEatDish: (dishId, isGold) => {
        this.handleEatDish(dishId, isGold);
      },
      onSubmitOrder: (orderId) => {
        this.handleSubmitOrder(orderId);
      },
      onClaimAlmanacMilestone: (pct) => {
        this.handleClaimAlmanacMilestone(pct);
      },
      onDonateRestoration: (reqId) => {
        this.handleDonateRestoration(reqId);
      },
      onGiveGift: (npcId, itemKey, isGold) => {
        this.handleGiveGift(npcId, itemKey, isGold);
      },
      onClaimLetter: (letterId) => {
        this.handleClaimLetter(letterId);
      },
      onFastForwardTime: () => {
        this.handleFastForwardTime();
      },
      onToggleWeather: () => {
        this.handleToggleWeather();
      },
      onToggleDecorateMode: () => {
        this.toggleDecorateMode();
      },
      onSelectDecorateFurniture: (id) => {
        void this.interiorWorld.selectGhostFurniture(id);
      },
      onFastTravel: (regionId) => {
        void this.fastTravelToRegion(regionId);
      },
      onFishingResult: (success, rare) => {
        this.handleFishingResult(success, rare);
      },
    });

    this.economy.subscribe(() => {
      this.syncWorldWithEconomy();
      this.saveGame();
    });

    this.economy.onAlmanacUnlock((id) => {
      let name = id;
      let icon = '📖';
      if (id in FURNITURE) {
        name = getFurnitureName(id as FurnitureId);
        icon = '🪑';
      } else {
        const meta = getItemMeta(id as ItemKey);
        name = meta.name;
        icon = meta.icon;
      }
      this.audio.playAlmanacUnlock();
      this.hud.showToast(t('almanac.unlockToast', { icon, name }), 3000);
    });

    this.settings.subscribe(() => this.applySettings());
    onLanguageChange(() => {
      this.farmWorld.refreshLabels();
      this.openWorld.refreshLabels();
      this.interiorWorld.refreshLabels();
      this.hud.setContextHint(null);
    });

    this.bindInputs();
  }

  private applySettings(): void {
    const s = this.settings.get();
    this.audio.setMuted(s.muted);
    this.audio.setMasterVolume(s.sfxVolume / 100);
    this.soundscape.setVolumes(s.bgmVolume / 100, s.ambientVolume / 100, s.muted);

    this.renderer.shadowMap.enabled = s.shadows;
    this.sunLight.castShadow = s.shadows;
    this.renderer.shadowMap.needsUpdate = true;

    this.weather.setLowQuality(!s.shadows);
    this.worldAmbient.setLowQuality(!s.shadows);

    this.farmWorld.setWorldLabelsVisible(s.showWorldLabels);
    this.openWorld.setWorldLabelsVisible(s.showWorldLabels);
    this.interiorWorld.setWorldLabelsVisible(s.showWorldLabels);
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xfff7e0, 0x6ea34e, 0.96);
    this.hemiLight.position.set(0, 30, 0);
    this.outdoorRoot.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 1.85);
    this.sunLight.position.set(18, 28, 16);
    this.sunLight.castShadow = this.settings.get().shadows;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 92;
    const d = 30;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.outdoorRoot.add(this.sunLight);
    this.outdoorRoot.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight(0xcfe8ff, 0.4);
    this.fillLight.position.set(-18, 14, -14);
    this.outdoorRoot.add(this.fillLight);
  }

  public async init(): Promise<void> {
    const cropUrls: string[] = ['assets/farm/Soil_Tile.glb'];
    for (const id of CROP_ORDER) {
      cropUrls.push(...CROPS[id].stageModels);
    }
    const dishUrls = DISH_ORDER.map((id) => DISHES[id].modelUrl);

    const allUrls = [
      ...this.farmWorld.getRequiredAssetUrls(),
      ...this.openWorld.getRequiredAssetUrls(),
      ...this.foraging.getRequiredAssetUrls(),
      ...this.animals.getRequiredAssetUrls(),
      ...this.player.getRequiredAssetUrls(),
      ...cropUrls,
      ...dishUrls,
    ];

    await this.assetManager.preload(allUrls, (loaded, total) => {
      this.hud.setLoadingProgress(loaded, total);
    });

    this.hud.setLoadingProgress(allUrls.length, allUrls.length, t('loading.world'));

    await Promise.all([
      this.farmWorld.build(),
      this.openWorld.build(),
      this.interiorWorld.build(),
      this.foraging.build(),
      this.animals.build(),
      this.player.build(),
    ]);
    this.openWorld.refreshDailyPickups();
    this.worldAmbient.registerSwayTargets(this.farmWorld.swayTargets);
    this.worldAmbient.registerSwayTargets(this.openWorld.swayTargets);

    const previews = await renderDishPreviews(this.assetManager);
    this.hud.setDishPreviews(previews);

    await this.loadSavedGame();
    await this.interiorWorld.syncPlacedFurniture(this.economy.getState().placedFurniture);
    this.syncWorldWithEconomy();
    this.applySettings();
    this.hud.updateWeatherDisplay(this.weather.getWeather(), this.weather.getTomorrowWeather());
    if (this.weather.isRainy()) {
      this.farmGrid.waterAllActivePlots();
    }
    this.syncHeldTool(this.hud.getActiveSlot());
    this.updateCamera(1);

    this.hud.hideLoading();
    this.hud.showToast(t('toast.welcome'), 3400);

    this.clock.start();
    this.animate();
  }

  private syncWorldWithEconomy(): void {
    const s = this.economy.getState();
    this.farmWorld.syncBarrelFacility(s.facilities.barrel, s.barrelState);
    this.farmWorld.syncMailboxAlert(
      this.economy.getPendingOrderCount(),
      this.economy.getUnreadLetterCount()
    );
    this.openWorld.syncRestorationStage(s.restoration.stage);
    this.animals.syncCollected(s.collectedAnimals);
    if (s.facilities.farmExpanded && !this.farmGrid.isExpanded()) {
      this.farmGrid.setExpanded(true, false);
    }
    this.syncHeldTool(this.hud.getActiveSlot());
  }

  private syncHeldTool(slot: HotbarSlotId): void {
    let visual: HeldToolVisual = 'none';
    let upgraded = false;
    if (slot === 'hoe') {
      visual = 'hoe';
      upgraded = this.economy.getToolLevel('hoe') >= 2;
    } else if (slot === 'bucket') {
      visual = 'bucket';
    } else if (slot === 'axe') {
      visual = 'axe';
      upgraded = this.economy.getToolLevel('axe') >= 2;
    } else if (slot === 'pickaxe') {
      visual = 'pickaxe';
      upgraded = this.economy.getToolLevel('pickaxe') >= 2;
    }
    this.player.setHeldTool(visual, upgraded);
  }

  private handleCraftRecipe(recipeId: RecipeId): void {
    const cfg = RECIPE_MAP[recipeId];
    const res = this.economy.craftRecipe(recipeId);
    if (!res.ok) {
      this.audio.playError();
      this.hud.showToast(t('craft.missing'));
      return;
    }

    this.audio.playCraft();

    if (recipeId === 'expand_farm') {
      this.farmGrid.setExpanded(true, true);
      this.hud.showToast(t('toast.craftExpand'), 3200);
    } else if (recipeId === 'build_barrel') {
      const s = this.economy.getState();
      this.farmWorld.syncBarrelFacility(true, s.barrelState);
      const barrelGroup = this.farmWorld.getBarrelGroup();
      if (barrelGroup) this.feedback.playPopIn(barrelGroup, 0.3);
      this.feedback.spawnParticles(this.farmWorld.barrelPosition, 'gold', 12);
      this.hud.showToast(t('toast.craftBarrel'), 3400);
    } else if (cfg.sprinklerKind) {
      const sName = t(
        cfg.sprinklerKind === 'quality' ? 'sprinkler.qualityName' : 'sprinkler.basicName'
      );
      this.hud.showToast(t('sprinkler.toastCrafted', { name: sName }), 3200);
    } else {
      if (cfg.toolKey) {
        this.hud.setActiveSlot(cfg.toolKey, true);
      }
      this.syncHeldTool(this.hud.getActiveSlot());
      this.hud.showToast(t('toast.craftUpgrade', { name: getRecipeName(recipeId) }), 3200);
    }

    this.saveGame();
  }

  private handleClaimAlmanacMilestone(pct: 25 | 50 | 75 | 100): void {
    const res = this.economy.claimAlmanacMilestone(pct);
    if (!res.ok) return;
    this.audio.playGoldCrit();
    this.feedback.spawnParticles(this.player.position, 'gold', 16);
    if (pct === 50) {
      this.hud.showToast(t('almanac.msToast50'), 4200);
    } else if (pct === 100) {
      this.hud.showToast(t('almanac.msToast100'), 4800);
    } else {
      this.hud.showToast(t('almanac.msToast', { pct, gold: res.gold }), 3600);
    }
    this.saveGame();
  }

  private handleCookDish(dishId: DishId): void {
    const isGold = this.economy.rollGoldQuality(false);
    const ok = this.economy.cookDish(dishId, isGold);
    if (!ok) {
      this.audio.playError();
      this.hud.showToast(t('toast.cookMissing'));
      return;
    }
    const cfg = DISHES[dishId];
    const name = getDishName(dishId);
    this.audio.playCook();
    const origin = this.isIndoors ? this.player.position : this.farmWorld.campfirePosition;
    if (isGold) {
      this.audio.playGoldCrit();
      this.feedback.spawnParticles(origin, 'gold', 16);
      this.feedback.spawnWorldText(
        origin.clone().add(new THREE.Vector3(0, 1.95, 0)),
        this.camera,
        t('gold.float', { icon: cfg.icon, name }),
        'gold'
      );
      this.hud.showToast(t('gold.toastCook', { name }), 3400);
    } else {
      this.feedback.spawnParticles(origin, 'gold', 10);
      this.feedback.spawnWorldText(
        origin.clone().add(new THREE.Vector3(0, 1.9, 0)),
        this.camera,
        `+1 ${cfg.icon} ${name}`,
        'gold'
      );
      this.hud.showToast(t('toast.cookOk', { name }));
    }
    this.saveGame();
  }

  private handleEatDish(dishId: DishId, isGold = false): void {
    const res = this.economy.eatDish(dishId, isGold);
    if (!res.ok) {
      this.audio.playError();
      this.hud.showToast(t('toast.staminaFull'));
      return;
    }
    const baseName = getDishName(dishId);
    const name = isGold ? `${t('gold.prefix')} ${baseName}` : baseName;
    this.audio.playEat();
    this.feedback.spawnParticles(this.player.position, 'gold', isGold ? 14 : 8);
    this.feedback.spawnWorldText(
      this.player.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
      this.camera,
      t('float.staminaRestore', { val: res.restored }),
      'water'
    );
    this.hud.showToast(t('toast.eatOk', { name, restored: res.restored }));
    this.saveGame();
  }

  private handleSubmitOrder(orderId: string): void {
    const res = this.economy.submitOrder(orderId);
    if (!res.ok) {
      this.audio.playError();
      this.hud.showToast(t('orders.missing'));
      return;
    }
    this.audio.playOrderComplete();
    this.feedback.spawnParticles(this.farmWorld.mailboxPosition, 'gold', 12);
    this.feedback.spawnWorldText(
      this.farmWorld.mailboxPosition.clone().add(new THREE.Vector3(0, 2.0, 0)),
      this.camera,
      `+${res.reward}G 🪙`,
      'gold'
    );
    this.hud.showToast(t('toast.orderOk', { reward: res.reward }), 3000);
    this.saveGame();
  }

  private handleFastForwardTime(): void {
    const display = this.dayNight.fastForward(2);
    this.hud.updateTimeDisplay(display);
    this.hud.showToast(
      t('toast.timeNow', {
        icon: display.icon,
        time: display.text,
        phase: t(`phase.${display.phase}` as TranslationKey),
      }),
      2000
    );
  }

  private handleToggleWeather(): void {
    const next = this.weather.toggleWeather();
    this.hud.updateWeatherDisplay(next, this.weather.getTomorrowWeather());
    if (next === 'rainy') {
      this.farmGrid.waterAllActivePlots();
      this.hud.showToast(t('weather.toggledRainy'), 2600);
    } else {
      this.hud.showToast(t('weather.toggledSunny'), 2200);
    }
    this.saveGame();
  }

  private async enterHouse(): Promise<void> {
    if (this.isIndoors || this.isTransitioningScene || this.isSleeping) return;
    this.isTransitioningScene = true;
    this.player.cancelPendingAction();
    this.hud.closeAllModals(true);
    this.audio.playClick();
    this.hud.setDayTransition(true, t('trans.enterHouse'));

    await this.wait(180);

    this.isIndoors = true;
    this.outdoorRoot.visible = false;
    this.interiorRoot.visible = true;
    this.interiorWorld.group.visible = true;
    this.scene.fog = null;
    this.scene.background = new THREE.Color(0x2a221c);

    await this.interiorWorld.syncPlacedFurniture(this.economy.getState().placedFurniture);

    this.player.position.copy(this.interiorWorld.spawnPosition);
    this.player.group.rotation.y = Math.PI;
    this.player.setBounds(7.1, 7.1);
    this.cameraTarget.set(0, 0.9, 1.5);
    this.cameraYaw = 0.56;
    this.cameraPitch = 0.72;
    this.cameraDistance = 19.5;
    this.hud.setIndoorState(true, false);

    await this.wait(170);
    this.hud.setDayTransition(false);
    this.isTransitioningScene = false;
    this.hud.showToast(t('toast.enterHouse'), 3400);
  }

  private async exitHouse(): Promise<void> {
    if (!this.isIndoors || this.isTransitioningScene || this.isSleeping) return;
    this.isTransitioningScene = true;
    this.player.cancelPendingAction();
    this.hud.closeAllModals(true);
    if (this.interiorWorld.isDecorateMode()) {
      this.interiorWorld.setDecorateMode(false);
    }
    this.audio.playClick();
    this.hud.setDayTransition(true, t('trans.exitHouse'));

    await this.wait(180);

    this.isIndoors = false;
    this.interiorRoot.visible = false;
    this.interiorWorld.group.visible = false;
    this.outdoorRoot.visible = true;
    this.scene.fog = this.outdoorFog;
    this.dayNight.setHour(this.dayNight.getHour());

    this.player.position.set(-11.2, 0, -6.9);
    this.player.group.rotation.y = 0;
    this.player.setBounds(56.0, 56.0);
    this.cameraTarget.set(-11.2, 0.9, -6.9);
    this.cameraYaw = 0;
    this.cameraPitch = 0.74;
    this.cameraDistance = 18.0;
    this.hud.setIndoorState(false, false);
    if (this.dayNight.getHour() < 9.5) {
      this.farmGrid.triggerSprinklerSpray(2.2);
    }

    await this.wait(170);
    this.hud.setDayTransition(false);
    this.isTransitioningScene = false;
  }

  private toggleDecorateMode(force?: boolean): void {
    if (!this.isIndoors) return;
    const next = force !== undefined ? force : !this.interiorWorld.isDecorateMode();
    this.interiorWorld.setDecorateMode(next);
    this.hud.setIndoorState(true, next);
    if (next) {
      this.player.cancelPendingAction();
      const inv = this.economy.getState().furnitureInventory;
      const firstId = (Object.keys(inv) as FurnitureId[]).find((k) => (inv[k] ?? 0) > 0) ?? null;
      this.hud.setSelectedDecorateFurniture(firstId);
      void this.interiorWorld.selectGhostFurniture(firstId);
      this.hud.showToast(t('toast.decorateOn'), 2800);
    } else {
      this.hud.setSelectedDecorateFurniture(null);
    }
  }

  private async fastTravelToRegion(regionId: RegionId): Promise<void> {
    if (this.isTransitioningScene || this.isSleeping) return;
    const target = REGIONS[regionId];
    if (!target) return;
    const regionName = getRegionName(regionId);

    this.isTransitioningScene = true;
    this.player.cancelPendingAction();
    this.hud.closeAllModals(true);
    this.audio.playClick();
    this.hud.setDayTransition(true, t('trans.travel', { icon: target.icon, name: regionName }));

    await this.wait(160);

    if (this.isIndoors) {
      this.isIndoors = false;
      this.interiorWorld.setDecorateMode(false);
      this.interiorRoot.visible = false;
      this.interiorWorld.group.visible = false;
      this.outdoorRoot.visible = true;
      this.scene.fog = this.outdoorFog;
      this.dayNight.setHour(this.dayNight.getHour());
      this.hud.setIndoorState(false, false);
    }

    this.player.setBounds(56.0, 56.0);
    this.player.position.copy(target.spawn);
    this.cameraTarget.set(target.spawn.x, 0.9, target.spawn.z);
    this.cameraYaw = 0;
    this.cameraPitch = 0.74;

    await this.wait(150);
    this.hud.setDayTransition(false);
    this.isTransitioningScene = false;
    this.hud.showToast(t('toast.travelDone', { icon: target.icon, name: regionName }), 2000);
  }

  private startFishing(): void {
    if (!this.economy.consumeStamina(5)) {
      this.audio.playError();
      this.hud.showToast(t('toast.noStamina'));
      return;
    }
    this.player.faceTowards(-47.5, 0);
    this.player.triggerToolAnimation('swing');
    this.audio.playWater();
    this.feedback.spawnParticles(
      this.openWorld.fishingSpotPosition.clone().add(new THREE.Vector3(-1.4, 0, 0)),
      'water',
      10
    );
    this.hud.openFishingMiniGame();
  }

  private handleFishingResult(success: boolean, rare: boolean): void {
    const splashPos = this.openWorld.fishingSpotPosition.clone().add(new THREE.Vector3(-1.2, 0.4, 0));
    if (!success) {
      this.audio.playError();
      this.feedback.spawnParticles(splashPos, 'water', 8);
      this.feedback.spawnWorldText(
        splashPos.clone().add(new THREE.Vector3(0, 1.2, 0)),
        this.camera,
        t('float.fishEscaped'),
        'warn'
      );
      this.hud.showToast(t('toast.fishMiss'));
      return;
    }

    const catchId = rare ? 'bigFish' : 'fish';
    const meta = WILD_ITEMS[catchId];
    const name = t(`item.${catchId}` as TranslationKey);
    const isGold = this.economy.rollGoldQuality(false);
    const sellPrice = isGold ? EconomySystem.getGoldSellPrice(meta.sellPrice) : meta.sellPrice;
    this.economy.addWildItem(catchId, 1, isGold);
    this.audio.playWater();
    if (isGold) this.audio.playGoldCrit();
    else this.audio.playSuccess();
    this.feedback.spawnParticles(splashPos, 'water', 12);
    this.feedback.spawnParticles(splashPos, 'gold', isGold ? 18 : rare ? 14 : 8);
    this.feedback.spawnWorldText(
      splashPos.clone().add(new THREE.Vector3(0, 1.4, 0)),
      this.camera,
      isGold ? t('gold.float', { icon: meta.icon, name }) : `+1 ${meta.icon} ${name}`,
      'gold'
    );
    const displayName = isGold ? `${t('gold.prefix')} ${name}` : name;
    this.hud.showToast(
      t(rare ? 'toast.fishRare' : 'toast.fishCatch', {
        icon: meta.icon,
        name: displayName,
        price: sellPrice,
      }),
      3000
    );
    this.saveGame();
  }

  private handleDonateRestoration(reqId: string): void {
    const res = this.economy.donateToRestoration(reqId);
    if (!res.ok) {
      this.audio.playError();
      this.hud.showToast(t('restore.donateNone'));
      return;
    }
    this.audio.playSuccess();
    this.feedback.spawnParticles(new THREE.Vector3(42, 1.2, 0), 'gold', 12);

    if (res.stageCompleted > 0) {
      this.openWorld.syncRestorationStage(res.stageCompleted);
      this.audio.playGoldCrit();
      this.feedback.spawnParticles(new THREE.Vector3(42, 1.6, 0), 'gold', 22);
      if (res.stageCompleted === 3) {
        this.hud.openCelebrationModal();
      } else {
        this.hud.showToast(t('restore.stageUpToast', { stage: res.stageCompleted }), 4200);
      }
    } else {
      this.hud.showToast(t('restore.donateOk', { qty: res.donated }), 2400);
    }
    this.saveGame();
  }

  private openTownNpc(npcId: NpcId): void {
    const chatRes = this.economy.recordDailyChat(npcId);
    const npcName = t(NPCS[npcId].nameKey);
    if (chatRes.gained > 0) {
      const npcPos = this.openWorld.getNpcPosition(npcId).add(new THREE.Vector3(0, 2.2, 0));
      this.feedback.spawnAnimalEmote(npcPos, '💬');
      if (chatRes.crossedMilestone) {
        this.hud.showToast(
          t('npc.heartUpToast', { name: npcName, hearts: chatRes.crossedMilestone }),
          3800
        );
      } else {
        this.hud.showToast(t('npc.chatGain', { name: npcName, pts: chatRes.gained }), 2200);
      }
      this.saveGame();
    }
    this.hud.openNpcDialog(npcId);
  }

  private handleGiveGift(npcId: NpcId, itemKey: ItemKey, isGold: boolean): void {
    const res = this.economy.giveGiftToNpc(npcId, itemKey, isGold);
    if (!res.ok) {
      this.audio.playError();
      return;
    }
    const cfg = NPCS[npcId];
    const npcName = t(cfg.nameKey);
    const npcPos = this.openWorld.getNpcPosition(npcId);

    this.openWorld.playNpcCelebrate(npcId);
    if (res.isLoved) {
      this.audio.playGoldCrit();
      this.feedback.spawnParticles(npcPos, 'gold', 14);
      for (let i = 0; i < 4; i++) {
        this.feedback.spawnAnimalEmote(
          npcPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 1.9 + i * 0.25, (Math.random() - 0.5) * 0.9)),
          i % 2 === 0 ? '💖' : '❤️'
        );
      }
      this.hud.openNpcDialog(npcId, t(cfg.lovedReplyKey));
      this.hud.showToast(
        t('npc.giftToastLoved', { name: npcName, pts: res.pointsAdded, hearts: res.newHearts }),
        3400
      );
    } else {
      this.audio.playSuccess();
      this.feedback.spawnAnimalEmote(npcPos.clone().add(new THREE.Vector3(0, 2.1, 0)), '❤️');
      this.hud.openNpcDialog(npcId, t(cfg.normalReplyKey));
      this.hud.showToast(
        t('npc.giftToastNormal', { name: npcName, pts: res.pointsAdded, hearts: res.newHearts }),
        3000
      );
    }

    if (res.crossedMilestone) {
      window.setTimeout(() => {
        this.hud.showToast(
          t('npc.heartUpToast', { name: npcName, hearts: res.crossedMilestone! }),
          4000
        );
      }, 1500);
    }
    this.saveGame();
  }

  private handleClaimLetter(letterId: string): void {
    const res = this.economy.claimLetter(letterId);
    if (!res.ok || !res.npcId || !res.milestone) return;
    this.audio.playOrderComplete();
    this.feedback.spawnParticles(this.farmWorld.mailboxPosition, 'gold', 12);
    const npcName = t(NPCS[res.npcId].nameKey);
    const rewardKey = `letters.${res.npcId}${res.milestone}.reward` as TranslationKey;
    this.hud.showToast(t('letters.claimedToast', { name: npcName, reward: t(rewardKey) }), 3600);
    this.saveGame();
  }

  private interactWithOpenWorld(kind: OpenWorldInteractKind, pickupId?: string): void {
    if (kind === 'signpost') {
      this.hud.openTravelModal();
      return;
    }
    if (kind === 'restoration_board') {
      this.hud.openRestorationModal();
      return;
    }
    if (kind === 'town_seed_npc') {
      this.openTownNpc('seed');
      return;
    }
    if (kind === 'town_carpenter_npc') {
      this.openTownNpc('carpenter');
      return;
    }
    if (kind === 'town_mayor_npc') {
      this.openTownNpc('mayor');
      return;
    }
    if (kind === 'fishing_spot') {
      this.startFishing();
      return;
    }
    if (kind === 'wild_pickup' && pickupId) {
      const node = this.openWorld.collectWildPickup(pickupId);
      if (!node) return;
      const meta = WILD_ITEMS[node.itemId];
      const name = t(`item.${node.itemId}` as TranslationKey);
      const isGold = this.economy.rollGoldQuality(false);
      this.player.triggerToolAnimation('swing');
      this.economy.addWildItem(node.itemId, 1, isGold);
      if (isGold) this.audio.playGoldCrit();
      else this.audio.playHarvest();
      this.feedback.spawnParticles(node.position, 'gold', isGold ? 15 : 8);
      this.feedback.spawnWorldText(
        node.position.clone().add(new THREE.Vector3(0, 1.3, 0)),
        this.camera,
        isGold ? t('gold.float', { icon: meta.icon, name }) : `+1 ${meta.icon} ${name}`,
        'gold'
      );
      this.saveGame();
    }
  }

  private bindInputs(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const unlockOnce = () => {
      this.audio.unlock();
      this.soundscape.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.hud.isModalOpen() || this.isSleeping || this.isTransitioningScene) return;
      if (e.button === 2) {
        this.isRightDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.rightDownX = e.clientX;
        this.rightDownY = e.clientY;
        return;
      }
      if (e.button === 0) {
        this.updatePointerNDC(e.clientX, e.clientY);
        if (this.isIndoors) {
          this.handleIndoorLeftClick();
        } else {
          this.handleCanvasLeftClick();
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.isRightDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.cameraYaw -= dx * 0.0065;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.005, 0.45, 1.08);
        return;
      }

      if (this.hud.isModalOpen() || this.isSleeping || this.isTransitioningScene) {
        this.farmGrid.setHoveredPlot(null);
        return;
      }

      this.updatePointerNDC(e.clientX, e.clientY);
      if (this.isIndoors) {
        this.updateIndoorHoverRaycast();
      } else {
        this.updateHoverRaycast();
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 2) {
        this.isRightDragging = false;
        const moved = Math.hypot(e.clientX - this.rightDownX, e.clientY - this.rightDownY);
        if (moved < 6) {
          this.updatePointerNDC(e.clientX, e.clientY);
          if (this.isIndoors && this.interiorWorld.isDecorateMode()) {
            this.handleIndoorDecorateRightClick();
          } else if (!this.isIndoors && !this.hud.isModalOpen() && !this.isSleeping) {
            this.handleOutdoorSprinklerRightClick();
          }
        }
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.hud.isModalOpen()) return;
        e.preventDefault();
        this.cameraDistance = THREE.MathUtils.clamp(
          this.cameraDistance + e.deltaY * 0.012,
          10.5,
          28.0
        );
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (this.hud.isModalOpen() || this.isSleeping || this.isTransitioningScene) return;

      if (this.isIndoors && this.interiorWorld.isDecorateMode()) {
        if (e.code === 'KeyR') {
          e.preventDefault();
          this.audio.playSwitch();
          this.interiorWorld.rotateGhost(this.economy.getState().placedFurniture);
          return;
        }
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (this.isIndoors) this.handleIndoorInteractKey();
        else this.handleSpaceInteract();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        if (this.isIndoors) this.handleIndoorInteractKey();
        else this.handleKeyEInteract();
      } else if (e.code === 'KeyT' && !this.isIndoors) {
        e.preventDefault();
        this.audio.playClick();
        this.handleFastForwardTime();
      } else if (e.code === 'KeyU') {
        e.preventDefault();
        this.audio.playClick();
        this.handleToggleWeather();
      }
    });
  }

  private updatePointerNDC(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private updateHoverRaycast(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    const animalTargets = this.animals.getInteractiveObjects();
    const animalHits = this.raycaster.intersectObjects(animalTargets, true);
    if (animalHits.length > 0) {
      const animalId = animalHits[0].object.userData.animalId as string | undefined;
      const agent = animalId ? this.animals.getAgentById(animalId) : null;
      if (agent) {
        this.hoveredAnimal = agent;
        this.hoveredForagingNode = null;
        this.hoveredOpenWorld = null;
        this.hoveredInteractable = null;
        this.hoveredPlot = null;
        this.farmGrid.setHoveredPlot(null);
        this.canvas.style.cursor = 'pointer';
        if (agent.produce) {
          if (agent.collected) {
            this.hud.setContextHint(
              t(agent.produce === 'egg' ? 'hint.animalEggDone' : 'hint.animalMilkDone')
            );
          } else {
            this.hud.setContextHint(
              t(agent.produce === 'egg' ? 'hint.animalEgg' : 'hint.animalMilk')
            );
          }
        } else {
          this.hud.setContextHint(t('hint.animalPet'));
        }
        return;
      }
    }
    this.hoveredAnimal = null;

    const foragingTargets = this.foraging.getRaycastObjects();
    const foragingHits = this.raycaster.intersectObjects(foragingTargets, true);
    if (foragingHits.length > 0) {
      const nodeId = foragingHits[0].object.userData.foragingNodeId as string | undefined;
      const node = nodeId ? this.foraging.getNodeById(nodeId) : null;
      if (node && !node.depleted) {
        this.hoveredForagingNode = node;
        this.hoveredOpenWorld = null;
        this.hoveredPlot = null;
        this.hoveredInteractable = null;
        this.farmGrid.setHoveredPlot(null);
        this.canvas.style.cursor = 'pointer';
        this.hud.setContextHint(
          t(node.kind === 'tree' ? 'hint.tree' : 'hint.rock', {
            hp: node.hp,
            max: node.maxHp,
            cost: node.kind === 'tree' ? STAMINA_COSTS.chop : STAMINA_COSTS.mine,
          })
        );
        return;
      }
    }
    this.hoveredForagingNode = null;

    const openHits = this.raycaster.intersectObjects(this.openWorld.getRaycastObjects(), true);
    if (openHits.length > 0) {
      const kind = openHits[0].object.userData.openWorldKind as OpenWorldInteractKind | undefined;
      const labelKey = openHits[0].object.userData.openWorldLabelKey as TranslationKey | undefined;
      const pickupId = openHits[0].object.userData.pickupId as string | undefined;
      if (kind && labelKey) {
        const matched = this.openWorld.interactables.find(
          (i) => i.kind === kind && (!pickupId || i.pickupId === pickupId)
        );
        this.hoveredOpenWorld = {
          kind,
          position: matched ? matched.position : openHits[0].point,
          labelKey,
          pickupId,
        };
        this.hoveredInteractable = null;
        this.hoveredPlot = null;
        this.farmGrid.setHoveredPlot(null);
        this.canvas.style.cursor = 'pointer';
        this.hud.setContextHint(t(labelKey));
        return;
      }
    }
    this.hoveredOpenWorld = null;

    const interactableObjects = this.farmWorld.interactables
      .filter((i) => i.object.visible)
      .map((i) => i.object);
    const objHits = this.raycaster.intersectObjects(interactableObjects, true);
    if (objHits.length > 0) {
      const kind = objHits[0].object.userData.interactType as WorldInteractType | undefined;
      if (kind) {
        this.hoveredInteractable = kind;
        this.hoveredPlot = null;
        this.farmGrid.setHoveredPlot(null);
        this.canvas.style.cursor = 'pointer';
        this.showInteractableHint(kind);
        return;
      }
    }
    this.hoveredInteractable = null;

    const plotHits = this.raycaster.intersectObjects(this.farmGrid.hitMeshes, false);
    if (plotHits.length > 0) {
      const idx = plotHits[0].object.userData.plotIndex as number;
      const plot = this.farmGrid.getPlotByIndex(idx);
      this.hoveredPlot = plot;
      this.canvas.style.cursor = 'pointer';

      const activeSlot = this.hud.getActiveSlot();
      const sprinklerKind: SprinklerKind | null =
        activeSlot === 'sprinkler_basic'
          ? 'basic'
          : activeSlot === 'sprinkler_quality'
            ? 'quality'
            : null;

      if (plot && sprinklerKind) {
        this.farmGrid.setHoveredPlot(null);
        this.farmGrid.setSprinklerPreview(plot, sprinklerKind);
      } else {
        this.farmGrid.setSprinklerPreview(null, null);
        if (plot && activeSlot === 'hoe' && this.economy.getToolLevel('hoe') >= 2) {
          const yaw = Math.atan2(
            plot.center.x - this.player.position.x,
            plot.center.z - this.player.position.z
          );
          const strip = this.farmGrid.getForwardStrip1x3(plot, yaw);
          this.farmGrid.setHoveredPlots(strip);
        } else {
          this.farmGrid.setHoveredPlot(plot);
        }
      }

      this.updateContextHintForPlot(plot);
      return;
    }

    this.hoveredPlot = null;
    this.farmGrid.setHoveredPlot(null);
    this.farmGrid.setSprinklerPreview(null, null);
    this.canvas.style.cursor = 'default';
    this.updateProximityHint();
  }

  private showInteractableHint(kind: WorldInteractType): void {
    if (kind === 'shop') {
      this.hud.setContextHint(t('hint.shop'));
    } else if (kind === 'well') {
      this.hud.setContextHint(t('hint.well'));
    } else if (kind === 'workbench') {
      this.hud.setContextHint(t('hint.workbench'));
    } else if (kind === 'campfire') {
      this.hud.setContextHint(t('hint.campfire'));
    } else if (kind === 'mailbox') {
      const pending = this.economy.getPendingOrderCount();
      this.hud.setContextHint(
        pending > 0 ? t('hint.mailboxPending', { count: pending }) : t('hint.mailboxDone')
      );
    } else if (kind === 'home_door') {
      this.hud.setContextHint(t('hint.homeDoor'));
    } else if (kind === 'barrel') {
      const state = this.economy.getState().barrelState;
      if (state === 'ready') {
        this.hud.setContextHint(t('hint.barrelReady', { price: MALT_DRINK_SELL_PRICE }));
      } else if (state === 'brewing') {
        this.hud.setContextHint(t('hint.barrelBrewing'));
      } else {
        this.hud.setContextHint(t('hint.barrelEmpty'));
      }
    }
  }

  private updateContextHintForPlot(plot: FarmPlot | null): void {
    if (!plot) {
      this.updateProximityHint();
      return;
    }
    const activeSlot = this.hud.getActiveSlot();
    if (activeSlot === 'sprinkler_basic' || activeSlot === 'sprinkler_quality') {
      const sName = t(
        activeSlot === 'sprinkler_quality' ? 'sprinkler.qualityName' : 'sprinkler.basicName'
      );
      this.hud.setContextHint(t('hint.sprinklerPlace', { name: sName }));
      return;
    }
    if (plot.sprinklerKind) {
      const sName = t(
        plot.sprinklerKind === 'quality' ? 'sprinkler.qualityName' : 'sprinkler.basicName'
      );
      this.hud.setContextHint(t('hint.sprinklerPickup', { name: sName }));
      return;
    }
    if (plot.state === 'EMPTY') {
      const lv2 = this.economy.getToolLevel('hoe') >= 2;
      this.hud.setContextHint(
        t(lv2 ? 'hint.plotEmptyLv2' : 'hint.plotEmpty', { cost: STAMINA_COSTS.till })
      );
      return;
    }
    if (plot.state === 'TILLED') {
      const moist = t(plot.watered ? 'hint.moistWet' : 'hint.moistDry');
      this.hud.setContextHint(t('hint.plotTilled', { moist }));
      return;
    }
    if (plot.state === 'PLANTED' && plot.cropId) {
      const cfg = CROPS[plot.cropId];
      const name = getCropName(plot.cropId);
      const info = getCropStageInfo(plot.cropId, plot.daysGrown);
      if (info.isMature) {
        this.hud.setContextHint(t('hint.plotMature', { icon: cfg.icon, name }));
      } else {
        const moist = plot.watered
          ? t('hint.wateredTomorrow')
          : t('hint.needWater', { cost: STAMINA_COSTS.water });
        this.hud.setContextHint(
          t('hint.plotGrowing', {
            icon: cfg.icon,
            name,
            cur: plot.daysGrown,
            max: cfg.daysToMature,
            moist,
          })
        );
      }
    }
  }

  private updateProximityHint(): void {
    const p = this.player.position;
    if (p.distanceTo(this.farmWorld.homeDoorPosition) < 3.2) {
      this.showInteractableHint('home_door');
      return;
    }
    if (p.distanceTo(this.farmWorld.campfirePosition) < 3.4) {
      this.showInteractableHint('campfire');
      return;
    }
    if (p.distanceTo(this.farmWorld.mailboxPosition) < 3.0) {
      this.showInteractableHint('mailbox');
      return;
    }
    if (p.distanceTo(this.farmWorld.workbenchPosition) < 3.6) {
      this.showInteractableHint('workbench');
      return;
    }
    if (this.farmWorld.isBarrelUnlocked() && p.distanceTo(this.farmWorld.barrelPosition) < 3.1) {
      this.showInteractableHint('barrel');
      return;
    }
    if (p.distanceTo(this.farmWorld.wellPosition) < 3.5) {
      this.showInteractableHint('well');
      return;
    }
    if (p.distanceTo(this.farmWorld.shopPosition) < 4.2) {
      this.showInteractableHint('shop');
      return;
    }
    const nearAnimal = this.animals.findNearestProduceAnimal(p, 2.8);
    if (nearAnimal && nearAnimal.produce) {
      this.hud.setContextHint(
        t(nearAnimal.produce === 'egg' ? 'hint.animalEgg' : 'hint.animalMilk')
      );
      return;
    }
    const nearOpen = this.openWorld.findNearestInteractable(p, 3.3);
    if (nearOpen) {
      this.hud.setContextHint(t(nearOpen.labelKey));
      return;
    }
    this.hud.setContextHint(null);
  }

  private handleCanvasLeftClick(): void {
    this.updateHoverRaycast();

    if (this.hoveredAnimal) {
      const agent = this.hoveredAnimal;
      this.player.moveAndExecute(agent.group.position, 2.6, () => {
        this.interactWithAnimal(agent);
      });
      return;
    }

    if (this.hoveredForagingNode) {
      const node = this.hoveredForagingNode;
      this.player.moveAndExecute(node.position, 2.75, () => {
        this.interactWithForagingNode(node);
      });
      return;
    }

    if (this.hoveredOpenWorld) {
      const target = this.hoveredOpenWorld;
      const stopDist = target.kind === 'fishing_spot' ? 2.5 : 3.2;
      this.player.moveAndExecute(target.position, stopDist, () => {
        this.interactWithOpenWorld(target.kind, target.pickupId);
      });
      return;
    }

    if (this.hoveredInteractable === 'shop') {
      this.player.faceTowards(this.farmWorld.shopPosition.x, this.farmWorld.shopPosition.z);
      this.hud.openShop('buy');
      return;
    }

    if (this.hoveredInteractable === 'campfire') {
      this.player.moveAndExecute(this.farmWorld.campfirePosition, 3.2, () => {
        this.hud.openCook();
      });
      return;
    }

    if (this.hoveredInteractable === 'mailbox') {
      this.player.moveAndExecute(this.farmWorld.mailboxPosition, 2.8, () => {
        this.hud.openOrders();
      });
      return;
    }

    if (this.hoveredInteractable === 'home_door') {
      this.player.moveAndExecute(this.farmWorld.homeDoorPosition, 2.8, () => {
        void this.enterHouse();
      });
      return;
    }

    if (this.hoveredInteractable === 'workbench') {
      this.player.moveAndExecute(this.farmWorld.workbenchPosition, 3.4, () => {
        this.hud.openCraft('upgrade');
      });
      return;
    }

    if (this.hoveredInteractable === 'barrel') {
      this.player.moveAndExecute(this.farmWorld.barrelPosition, 2.8, () => {
        this.interactWithBarrel();
      });
      return;
    }

    if (this.hoveredInteractable === 'well') {
      this.player.moveAndExecute(this.farmWorld.wellPosition, 2.9, () => {
        this.refillWaterFromWell();
      });
      return;
    }

    if (this.hoveredPlot) {
      const targetPlot = this.hoveredPlot;
      this.player.moveAndExecute(targetPlot.center, 3.15, () => {
        void this.interactWithPlot(targetPlot);
      });
    }
  }

  private handleKeyEInteract(): void {
    const p = this.player.position;
    if (p.distanceTo(this.farmWorld.homeDoorPosition) < 3.6) {
      void this.enterHouse();
      return;
    }
    if (p.distanceTo(this.farmWorld.campfirePosition) < 4.2) {
      this.player.faceTowards(this.farmWorld.campfirePosition.x, this.farmWorld.campfirePosition.z);
      this.hud.openCook();
      return;
    }
    if (p.distanceTo(this.farmWorld.mailboxPosition) < 3.6) {
      this.player.faceTowards(this.farmWorld.mailboxPosition.x, this.farmWorld.mailboxPosition.z);
      this.hud.openOrders();
      return;
    }
    if (p.distanceTo(this.farmWorld.workbenchPosition) < 4.5) {
      this.player.faceTowards(this.farmWorld.workbenchPosition.x, this.farmWorld.workbenchPosition.z);
      this.hud.openCraft('upgrade');
      return;
    }
    if (this.farmWorld.isBarrelUnlocked() && p.distanceTo(this.farmWorld.barrelPosition) < 3.6) {
      this.player.faceTowards(this.farmWorld.barrelPosition.x, this.farmWorld.barrelPosition.z);
      this.interactWithBarrel();
      return;
    }
    if (p.distanceTo(this.farmWorld.shopPosition) < 4.5) {
      this.player.faceTowards(this.farmWorld.shopPosition.x, this.farmWorld.shopPosition.z);
      this.hud.openShop('buy');
      return;
    }
    const nearOpen = this.openWorld.findNearestInteractable(p, 3.6);
    if (nearOpen) {
      this.player.faceTowards(nearOpen.position.x, nearOpen.position.z);
      this.interactWithOpenWorld(nearOpen.kind, nearOpen.pickupId);
      return;
    }
    if (p.distanceTo(this.farmWorld.wellPosition) < 3.8) {
      this.player.faceTowards(this.farmWorld.wellPosition.x, this.farmWorld.wellPosition.z);
      this.refillWaterFromWell();
    }
  }

  private handleSpaceInteract(): void {
    const p = this.player.position;

    const nearAnimal = this.animals.findNearestProduceAnimal(p, 3.0);
    if (nearAnimal) {
      this.player.faceTowards(nearAnimal.group.position.x, nearAnimal.group.position.z);
      this.interactWithAnimal(nearAnimal);
      return;
    }

    if (p.distanceTo(this.farmWorld.homeDoorPosition) < 3.2) {
      void this.enterHouse();
      return;
    }
    if (p.distanceTo(this.farmWorld.campfirePosition) < 3.6) {
      this.player.faceTowards(this.farmWorld.campfirePosition.x, this.farmWorld.campfirePosition.z);
      this.hud.openCook();
      return;
    }
    if (p.distanceTo(this.farmWorld.mailboxPosition) < 3.1) {
      this.player.faceTowards(this.farmWorld.mailboxPosition.x, this.farmWorld.mailboxPosition.z);
      this.hud.openOrders();
      return;
    }
    if (p.distanceTo(this.farmWorld.workbenchPosition) < 3.5) {
      this.player.faceTowards(this.farmWorld.workbenchPosition.x, this.farmWorld.workbenchPosition.z);
      this.hud.openCraft('upgrade');
      return;
    }
    if (this.farmWorld.isBarrelUnlocked() && p.distanceTo(this.farmWorld.barrelPosition) < 3.1) {
      this.player.faceTowards(this.farmWorld.barrelPosition.x, this.farmWorld.barrelPosition.z);
      this.interactWithBarrel();
      return;
    }
    if (p.distanceTo(this.farmWorld.wellPosition) < 3.6) {
      this.player.faceTowards(this.farmWorld.wellPosition.x, this.farmWorld.wellPosition.z);
      this.refillWaterFromWell();
      return;
    }
    if (p.distanceTo(this.farmWorld.shopPosition) < 4.4) {
      this.player.faceTowards(this.farmWorld.shopPosition.x, this.farmWorld.shopPosition.z);
      this.hud.openShop('buy');
      return;
    }

    const nearOpen = this.openWorld.findNearestInteractable(p, 3.4);
    if (nearOpen) {
      this.player.faceTowards(nearOpen.position.x, nearOpen.position.z);
      this.interactWithOpenWorld(nearOpen.kind, nearOpen.pickupId);
      return;
    }

    const front = this.player.getFrontPosition(1.55);
    const nearbyNode =
      this.foraging.findNearestActiveNode(front, 2.2) ??
      this.foraging.findNearestActiveNode(p, 2.6);
    if (nearbyNode) {
      this.player.faceTowards(nearbyNode.position.x, nearbyNode.position.z);
      this.interactWithForagingNode(nearbyNode);
      return;
    }

    const plot =
      this.farmGrid.getPlotAtWorldPos(front.x, front.z) ??
      this.farmGrid.getPlotAtWorldPos(p.x, p.z);

    if (plot) {
      this.player.faceTowards(plot.center.x, plot.center.z);
      void this.interactWithPlot(plot);
    }
  }

  private updateIndoorHoverRaycast(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    if (this.interiorWorld.isDecorateMode()) {
      const floorHits = this.raycaster.intersectObject(this.interiorWorld.floorHitMesh, false);
      if (floorHits.length > 0) {
        this.interiorWorld.updateGhostFromWorldPoint(
          floorHits[0].point,
          this.economy.getState().placedFurniture
        );
      }
      this.canvas.style.cursor = 'crosshair';
      this.hud.setContextHint(t('hint.indoorDecorate'));
      return;
    }

    const exitHits = this.raycaster.intersectObject(this.interiorWorld.exitDoorGroup, true);
    if (exitHits.length > 0) {
      this.canvas.style.cursor = 'pointer';
      this.hud.setContextHint(t('hint.indoorExit'));
      return;
    }

    const furnHits = this.raycaster.intersectObjects(
      this.interiorWorld.getFurnitureRaycastObjects(),
      true
    );
    if (furnHits.length > 0) {
      const role = furnHits[0].object.userData.interactRole as 'bed' | 'stove' | 'weather' | undefined;
      if (role === 'bed') {
        this.canvas.style.cursor = 'pointer';
        this.hud.setContextHint(t('hint.indoorBed'));
        return;
      }
      if (role === 'stove') {
        this.canvas.style.cursor = 'pointer';
        this.hud.setContextHint(t('hint.indoorStove'));
        return;
      }
      if (role === 'weather') {
        this.canvas.style.cursor = 'pointer';
        this.hud.setContextHint(t('hint.indoorWeather'));
        return;
      }
    }

    this.canvas.style.cursor = 'default';
    this.updateIndoorProximityHint();
  }

  private updateIndoorProximityHint(): void {
    const p = this.player.position;
    if (p.distanceTo(this.interiorWorld.exitPosition) < 2.6) {
      this.hud.setContextHint(t('hint.indoorExit'));
      return;
    }
    const nearFurn = this.interiorWorld.findNearestInteractiveFurniture(p, 2.8);
    if (nearFurn) {
      const role = FURNITURE[nearFurn.item.id]?.interactRole;
      if (role === 'bed') {
        this.hud.setContextHint(t('hint.indoorBed'));
        return;
      }
      if (role === 'stove') {
        this.hud.setContextHint(t('hint.indoorStove'));
        return;
      }
      if (role === 'weather') {
        this.hud.setContextHint(t('hint.indoorWeather'));
        return;
      }
    }
    this.hud.setContextHint(null);
  }

  private handleIndoorLeftClick(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    if (this.interiorWorld.isDecorateMode()) {
      const floorHits = this.raycaster.intersectObject(this.interiorWorld.floorHitMesh, false);
      if (floorHits.length > 0) {
        this.interiorWorld.updateGhostFromWorldPoint(
          floorHits[0].point,
          this.economy.getState().placedFurniture
        );
      }
      const ghost = this.interiorWorld.getGhostPlacement();
      if (!ghost) {
        this.hud.showToast(t('toast.furnSelectFirst'));
        return;
      }
      if (!ghost.valid) {
        this.audio.playError();
        this.hud.showToast(t('toast.furnBlocked'));
        return;
      }

      const prevCozy = this.economy.getCozyScore();
      const placed = this.economy.placeFurniture(ghost.id, ghost.gx, ghost.gz, ghost.rot);
      if (!placed) return;

      this.audio.playChop();
      this.feedback.triggerCameraShake(0.07, 0.1);
      this.feedback.spawnParticles(ghost.worldPos, 'gold', 8);
      void this.interiorWorld.syncPlacedFurniture(
        this.economy.getState().placedFurniture,
        placed.uid
      );

      const newCozy = this.economy.getCozyScore();
      if (newCozy > prevCozy) {
        this.feedback.spawnWorldText(
          ghost.worldPos.clone().add(new THREE.Vector3(0, 1.5, 0)),
          this.camera,
          t('float.cozyUp', { val: newCozy - prevCozy }),
          'gold'
        );
      }

      const remaining = this.economy.getState().furnitureInventory[ghost.id] ?? 0;
      if (remaining <= 0) {
        this.hud.setSelectedDecorateFurniture(null);
        this.interiorWorld.clearGhost();
      } else {
        this.interiorWorld.refreshGhostTransform(this.economy.getState().placedFurniture);
      }
      this.saveGame();
      return;
    }

    const exitHits = this.raycaster.intersectObject(this.interiorWorld.exitDoorGroup, true);
    if (exitHits.length > 0) {
      this.player.moveAndExecute(this.interiorWorld.exitPosition, 2.6, () => {
        void this.exitHouse();
      });
      return;
    }

    const furnHits = this.raycaster.intersectObjects(
      this.interiorWorld.getFurnitureRaycastObjects(),
      true
    );
    if (furnHits.length > 0) {
      const uid = furnHits[0].object.userData.furnitureUid as string | undefined;
      const entry = uid ? this.interiorWorld.getPlacedEntryByUid(uid) : null;
      if (entry) {
        const role = FURNITURE[entry.item.id]?.interactRole;
        if (role === 'bed') {
          this.player.moveAndExecute(entry.mesh.position, 2.8, () => {
            this.promptBedSleep();
          });
          return;
        }
        if (role === 'stove') {
          this.player.moveAndExecute(entry.mesh.position, 2.6, () => {
            this.hud.openCook();
          });
          return;
        }
        if (role === 'weather') {
          this.player.moveAndExecute(entry.mesh.position, 2.8, () => {
            this.audio.playClick();
            this.hud.showTomorrowForecastToast();
          });
          return;
        }
      }
    }
  }

  private handleIndoorDecorateRightClick(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.interiorWorld.getFurnitureRaycastObjects(),
      true
    );
    if (hits.length === 0) return;

    const uid = hits[0].object.userData.furnitureUid as string | undefined;
    if (!uid) return;

    const removed = this.economy.pickupFurniture(uid);
    if (!removed) return;

    this.audio.playSwitch();
    void this.interiorWorld.syncPlacedFurniture(this.economy.getState().placedFurniture);
    this.interiorWorld.refreshGhostTransform(this.economy.getState().placedFurniture);
    this.hud.showToast(t('toast.pickupFurn', { name: getFurnitureName(removed.id) }));
    this.saveGame();
  }

  private handleIndoorInteractKey(): void {
    if (this.interiorWorld.isDecorateMode()) return;
    const p = this.player.position;
    if (p.distanceTo(this.interiorWorld.exitPosition) < 2.8) {
      void this.exitHouse();
      return;
    }
    const nearFurn = this.interiorWorld.findNearestInteractiveFurniture(p, 3.0);
    if (nearFurn) {
      const role = FURNITURE[nearFurn.item.id]?.interactRole;
      if (role === 'bed') {
        this.promptBedSleep();
      } else if (role === 'stove') {
        this.hud.openCook();
      } else if (role === 'weather') {
        this.audio.playClick();
        this.hud.showTomorrowForecastToast();
      }
    }
  }

  private promptBedSleep(): void {
    const cozy = this.economy.getCozyScore();
    const ok = window.confirm(t('confirm.bedSleep', { max: 100 + cozy, cozy }));
    if (ok) {
      void this.sleepToNextDay();
    }
  }

  private interactWithAnimal(agent: AnimalAgent): void {
    const emotePos = agent.group.position.clone().add(new THREE.Vector3(0, agent.targetHeight + 0.55, 0));
    const textPos = agent.group.position.clone().add(new THREE.Vector3(0, agent.targetHeight + 0.85, 0));

    this.animals.celebrate(agent, this.player.position.x, this.player.position.z);
    this.player.triggerToolAnimation('swing');
    this.audio.playAnimal();
    this.feedback.spawnAnimalEmote(emotePos, Math.random() < 0.6 ? '❤️' : '🎵');

    if (!agent.produce) {
      this.feedback.spawnWorldText(textPos, this.camera, t('float.petHappy'), 'gold');
      return;
    }

    const meta = PRODUCE[agent.produce];
    const prodName = t(`item.${agent.produce}` as TranslationKey);
    if (this.economy.isAnimalCollected(agent.id)) {
      this.feedback.spawnWorldText(textPos, this.camera, t('float.petDone'), 'default');
      return;
    }

    const isGold = this.economy.rollGoldQuality(false);
    this.economy.collectAnimalProduce(agent.id, agent.produce, isGold);
    if (isGold) this.audio.playGoldCrit();
    this.feedback.spawnParticles(agent.group.position, 'gold', isGold ? 14 : 7);
    this.feedback.spawnWorldText(
      textPos,
      this.camera,
      isGold ? t('gold.float', { icon: meta.icon, name: prodName }) : `+1 ${meta.icon} ${prodName}`,
      'gold'
    );
    this.saveGame();
  }

  private interactWithBarrel(): void {
    const pos = this.farmWorld.barrelPosition.clone().add(new THREE.Vector3(0, 1.8, 0));
    const res = this.economy.interactBarrel();
    if (res.action === 'loaded') {
      this.player.triggerToolAnimation('pour');
      this.audio.playPlant();
      this.feedback.spawnWorldText(pos, this.camera, t('float.barrelLoaded'), 'water');
    } else if (res.action === 'collected') {
      this.player.triggerToolAnimation('swing');
      this.audio.playHarvest();
      this.feedback.spawnWorldText(pos, this.camera, `+1 🍺 ${t('item.malt')}`, 'gold');
    } else if (res.action === 'brewing') {
      this.feedback.spawnWorldText(pos, this.camera, t('float.barrelBrewing'), 'water');
    } else if (res.action === 'need_wheat') {
      this.audio.playError();
      this.feedback.spawnWorldText(pos, this.camera, t('float.barrelNeedWheat'), 'warn');
    }
  }

  private interactWithForagingNode(node: ForagingNode): void {
    if (node.depleted) return;
    const slot = this.hud.getActiveSlot();
    const nodeTop = node.position.clone().add(new THREE.Vector3(0, node.kind === 'tree' ? 2.1 : 1.15, 0));

    if (node.kind === 'tree') {
      if (slot !== 'axe') {
        this.audio.playError();
        this.feedback.spawnWorldText(nodeTop, this.camera, t('float.needAxe'), 'warn');
        return;
      }
      if (!this.economy.consumeStamina(STAMINA_COSTS.chop)) {
        this.audio.playError();
        this.hud.showToast(t('toast.noStamina'));
        return;
      }
      const lv = this.economy.getToolLevel('axe');
      const damage = lv >= 2 ? 2 : 1;
      this.player.triggerToolAnimation('swing');
      this.audio.playChop();

      const res = this.foraging.hitNode(node, damage, lv, () => this.player.position);
      if (res.broken && res.dropAmount) {
        this.economy.addResource('wood', res.dropAmount);
        this.audio.playHarvest();
        this.feedback.spawnWorldText(nodeTop, this.camera, `+${res.dropAmount} 🪵 ${t('item.wood')}`, 'gold');
      } else {
        this.feedback.spawnWorldText(nodeTop, this.camera, t('float.chopHit', { hp: res.remainingHp, max: node.maxHp }));
      }
      this.saveGame();
      return;
    }

    if (slot !== 'pickaxe') {
      this.audio.playError();
      this.feedback.spawnWorldText(nodeTop, this.camera, t('float.needPickaxe'), 'warn');
      return;
    }
    if (!this.economy.consumeStamina(STAMINA_COSTS.mine)) {
      this.audio.playError();
      this.hud.showToast(t('toast.noStamina'));
      return;
    }
    const lv = this.economy.getToolLevel('pickaxe');
    const damage = lv >= 2 ? 2 : 1;
    this.player.triggerToolAnimation('swing');
    this.audio.playMine();

    const res = this.foraging.hitNode(node, damage, lv, () => this.player.position);
    if (res.broken && res.dropAmount) {
      this.economy.addResource('stone', res.dropAmount);
      this.audio.playHarvest();
      this.feedback.spawnWorldText(nodeTop, this.camera, `+${res.dropAmount} 🪨 ${t('item.stone')}`, 'gold');
    } else {
      this.feedback.spawnWorldText(nodeTop, this.camera, t('float.mineHit', { hp: res.remainingHp, max: node.maxHp }));
    }
    this.saveGame();
  }

  private refillWaterFromWell(): void {
    this.player.triggerToolAnimation('pour');
    const refilled = this.economy.refillWater();
    this.audio.playWater();
    const pos = this.farmWorld.wellPosition.clone().add(new THREE.Vector3(0, 2.2, 0));
    this.feedback.spawnWorldText(
      pos,
      this.camera,
      t(refilled ? 'float.waterRefilled' : 'float.waterFull'),
      'water'
    );
  }

  private handleOutdoorSprinklerRightClick(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.farmGrid.hitMeshes, false);
    if (hits.length === 0) return;
    const idx = hits[0].object.userData.plotIndex as number;
    const plot = this.farmGrid.getPlotByIndex(idx);
    if (!plot || !plot.sprinklerKind) return;
    this.pickupSprinklerFromPlot(plot);
  }

  private pickupSprinklerFromPlot(plot: FarmPlot): void {
    const removed = this.farmGrid.removeSprinkler(plot);
    if (!removed) return;
    this.economy.addSprinkler(removed, 1);
    this.audio.playSwitch();
    const sName = t(removed === 'quality' ? 'sprinkler.qualityName' : 'sprinkler.basicName');
    this.hud.showToast(t('sprinkler.toastPickedUp', { name: sName }));
    this.saveGame();
  }

  private async interactWithPlot(plot: FarmPlot): Promise<void> {
    const slot = this.hud.getActiveSlot();
    const floatOrigin = plot.center.clone().add(new THREE.Vector3(0, 1.35, 0));

    // Sprinkler placement mode
    if (slot === 'sprinkler_basic' || slot === 'sprinkler_quality') {
      const kind: SprinklerKind = slot === 'sprinkler_quality' ? 'quality' : 'basic';
      const sName = t(kind === 'quality' ? 'sprinkler.qualityName' : 'sprinkler.basicName');
      if (this.economy.getSprinklerCount(kind) <= 0) {
        this.audio.playError();
        this.hud.showToast(t('sprinkler.toastNone', { name: sName }));
        return;
      }
      if (!this.farmGrid.canPlaceSprinkler(plot)) {
        this.audio.playError();
        this.hud.showToast(t('sprinkler.toastBlocked'));
        return;
      }
      if (!this.economy.consumeSprinkler(kind)) return;
      this.farmGrid.placeSprinkler(plot, kind, true);
      this.player.triggerToolAnimation('swing');
      this.audio.playCraft();
      this.feedback.spawnParticles(plot.center, 'gold', 8);
      this.hud.showToast(t('sprinkler.toastPlaced', { name: sName }), 2800);
      this.farmGrid.setSprinklerPreview(plot, kind);
      this.saveGame();
      return;
    }

    // Picking up an existing sprinkler using Hoe or Pickaxe
    if (plot.sprinklerKind) {
      if (slot === 'pickaxe' || slot === 'hoe') {
        this.player.triggerToolAnimation('swing');
        this.pickupSprinklerFromPlot(plot);
      } else {
        this.audio.playError();
        this.hud.showToast(t('sprinkler.toastBlocked'));
      }
      return;
    }

    if (this.farmGrid.isPlotMature(plot)) {
      if (slot === 'harvest' || (slot !== 'bucket' && slot !== 'axe' && slot !== 'pickaxe')) {
        const cropId = this.farmGrid.harvestPlot(plot);
        if (cropId) {
          this.player.triggerToolAnimation('swing');
          const usedUpgraded = this.economy.getToolLevel('hoe') >= 2;
          const isGold = this.economy.rollGoldQuality(usedUpgraded);
          this.economy.addHarvest(cropId, 1, isGold);
          const cfg = CROPS[cropId];
          const cropName = getCropName(cropId);
          if (isGold) {
            this.audio.playGoldCrit();
            this.feedback.spawnParticles(plot.center, 'gold', 16);
            this.feedback.spawnWorldText(
              floatOrigin,
              this.camera,
              t('gold.float', { icon: cfg.icon, name: cropName }),
              'gold'
            );
          } else {
            this.audio.playHarvest();
            this.feedback.spawnWorldText(
              floatOrigin,
              this.camera,
              `+1 ${cfg.icon} ${cropName}`,
              'gold'
            );
          }
          this.saveGame();
          this.updateContextHintForPlot(plot);
          return;
        }
      }
    }

    if (slot === 'hoe') {
      const hoeLv = this.economy.getToolLevel('hoe');
      const candidates =
        hoeLv >= 2
          ? this.farmGrid.getForwardStrip1x3(plot, this.player.group.rotation.y)
          : [plot];
      const emptyTargets = candidates.filter((p) => p.state === 'EMPTY');

      if (emptyTargets.length === 0) {
        this.audio.playError();
        this.feedback.spawnWorldText(floatOrigin, this.camera, t('float.alreadyTilled'), 'warn');
        return;
      }
      if (!this.economy.consumeStamina(STAMINA_COSTS.till)) {
        this.audio.playError();
        this.hud.showToast(t('toast.noStamina'));
        return;
      }

      this.player.triggerToolAnimation('swing');
      this.feedback.triggerCameraShake(0.08, 0.11);
      await Promise.all(emptyTargets.map((p) => this.farmGrid.tillPlot(p, true)));
      if (this.weather.isRainy()) {
        for (const p of emptyTargets) {
          this.farmGrid.waterPlot(p, false);
        }
      }
      this.audio.playTill();
      this.feedback.spawnWorldText(
        floatOrigin,
        this.camera,
        emptyTargets.length > 1 ? t('float.tillMulti', { count: emptyTargets.length }) : t('float.till')
      );
      this.saveGame();
      this.updateContextHintForPlot(plot);
      return;
    }

    if (slot === 'bucket') {
      if (plot.state === 'EMPTY') {
        this.audio.playError();
        this.feedback.spawnWorldText(floatOrigin, this.camera, t('float.needTill'), 'warn');
        return;
      }
      if (plot.watered) {
        this.feedback.spawnWorldText(floatOrigin, this.camera, t('float.alreadyWatered'), 'water');
        return;
      }
      if (!this.economy.hasEnoughStamina(STAMINA_COSTS.water)) {
        this.audio.playError();
        this.hud.showToast(t('toast.noStamina'));
        return;
      }
      if (!this.economy.useWater()) {
        this.audio.playError();
        this.hud.showToast(t('toast.waterEmpty'));
        return;
      }
      this.economy.consumeStamina(STAMINA_COSTS.water);
      this.player.triggerToolAnimation('pour');
      this.farmGrid.waterPlot(plot, true);
      this.audio.playWater();
      this.feedback.spawnWorldText(floatOrigin, this.camera, t('float.waterOk'), 'water');
      this.saveGame();
      this.updateContextHintForPlot(plot);
      return;
    }

    if (slot === 'axe' || slot === 'pickaxe') {
      this.audio.playError();
      this.feedback.spawnWorldText(
        floatOrigin,
        this.camera,
        t(slot === 'axe' ? 'float.useAxeOutdoor' : 'float.usePickOutdoor'),
        'warn'
      );
      return;
    }

    if (slot === 'harvest') {
      this.audio.playError();
      if (plot.state === 'PLANTED' && plot.cropId) {
        const cfg = CROPS[plot.cropId];
        this.feedback.spawnWorldText(
          floatOrigin,
          this.camera,
          t('float.notMature', {
            name: getCropName(plot.cropId),
            cur: plot.daysGrown,
            max: cfg.daysToMature,
          }),
          'warn'
        );
      } else {
        this.feedback.spawnWorldText(floatOrigin, this.camera, t('float.noHarvest'), 'warn');
      }
      return;
    }

    const cropId = slot as CropId;
    if (plot.state === 'EMPTY') {
      this.audio.playError();
      this.feedback.spawnWorldText(floatOrigin, this.camera, t('float.needTill'), 'warn');
      return;
    }
    if (plot.state === 'PLANTED') {
      this.audio.playError();
      this.feedback.spawnWorldText(floatOrigin, this.camera, t('float.alreadyPlanted'), 'warn');
      return;
    }
    if (!this.economy.consumeSeed(cropId)) {
      this.audio.playError();
      this.hud.showToast(t('toast.noSeed', { name: getCropName(cropId) }));
      return;
    }

    this.player.triggerToolAnimation('swing');
    await this.farmGrid.plantCrop(plot, cropId, true);
    this.audio.playPlant();
    this.feedback.spawnWorldText(
      floatOrigin,
      this.camera,
      t('float.plant', { name: getCropName(cropId) })
    );
    this.saveGame();
    this.updateContextHintForPlot(plot);
  }

  private async sleepToNextDay(): Promise<void> {
    if (this.isSleeping) return;
    this.isSleeping = true;
    this.player.cancelPendingAction();
    this.hud.closeAllModals(true);

    const nextDay = this.economy.getState().day + 1;
    this.audio.playSleep();
    this.hud.setDayTransition(true, t('trans.night', { day: nextDay }));

    await this.wait(420);

    const dayRes = this.economy.advanceDay();
    this.dayNight.resetToMorning();
    if (this.isIndoors) {
      this.scene.background = new THREE.Color(0x2a221c);
      this.scene.fog = null;
    }
    await this.farmGrid.advanceNight();
    const todayWeather = this.weather.advanceDay();
    const sprRes = this.farmGrid.runSprinklersMorning();
    if (todayWeather === 'rainy') {
      this.farmGrid.waterAllActivePlots();
    }
    this.hud.updateWeatherDisplay(todayWeather, this.weather.getTomorrowWeather());
    this.foraging.advanceNight();
    this.openWorld.refreshDailyPickups();
    this.syncWorldWithEconomy();
    this.saveGame();

    this.hud.setDayTransition(true, t('trans.morning', { day: nextDay }));
    await this.wait(380);

    this.hud.setDayTransition(false);
    this.isSleeping = false;
    if (dayRes.newLettersCount > 0) {
      this.hud.showToast(t('letters.newMorningToast', { count: dayRes.newLettersCount }), 4600);
    } else if (todayWeather === 'rainy') {
      this.hud.showToast(t('weather.rainAutoWater'), 4200);
    } else if (sprRes.sprinklerCount > 0 && sprRes.wateredPlots > 0) {
      this.hud.showToast(
        t('sprinkler.toastMorning', { count: sprRes.sprinklerCount, plots: sprRes.wateredPlots }),
        3800
      );
    } else {
      this.hud.showToast(t('toast.morningSummary', { day: nextDay }), 3600);
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  private saveGame(): void {
    try {
      const wState = this.weather.serialize();
      const payload: SavePayload = {
        version: 6,
        economy: this.economy.serialize(),
        plots: this.farmGrid.serialize(),
        sprinklers: this.farmGrid.serializeSprinklers(),
        foraging: this.foraging.serialize(),
        weather: wState.current,
        tomorrowWeather: wState.tomorrow,
        muted: this.settings.get().muted,
        activeSlot: this.hud.getActiveSlot(),
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  private async loadSavedGame(): Promise<void> {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<SavePayload>;
      if (data.economy) {
        this.economy.deserialize(data.economy);
      }
      if (data.activeSlot) {
        this.hud.setActiveSlot(data.activeSlot, true);
      }
      const s = this.economy.getState();
      this.farmGrid.setExpanded(s.facilities.farmExpanded, false);

      if (Array.isArray(data.plots)) {
        await this.farmGrid.deserialize(data.plots);
      }
      this.farmGrid.deserializeSprinklers(data.sprinklers);
      this.foraging.deserialize(data.foraging);
      this.weather.deserialize({
        current: data.weather,
        tomorrow: data.tomorrowWeather,
      });
      this.hud.updateWeatherDisplay(this.weather.getWeather(), this.weather.getTomorrowWeather());
      this.farmWorld.syncBarrelFacility(s.facilities.barrel, s.barrelState);
      this.farmWorld.syncMailboxAlert(
        this.economy.getPendingOrderCount(),
        this.economy.getUnreadLetterCount()
      );
      this.openWorld.syncRestorationStage(s.restoration.stage);
      this.animals.syncCollected(s.collectedAnimals);
      this.hud.refresh();
    } catch (err) {
      console.warn('Could not restore saved game:', err);
    }
  }

  private async resetSave(): Promise<void> {
    // Only reset farm progress — NEVER clear cozy_farm_settings (language, volume, display)!
    localStorage.removeItem(SAVE_STORAGE_KEY);
    this.economy.reset();
    this.dayNight.resetToMorning();
    this.weather.resetToDay1();
    this.hud.updateWeatherDisplay(this.weather.getWeather(), this.weather.getTomorrowWeather());
    this.farmGrid.setExpanded(false, false);
    await this.farmGrid.deserialize([]);
    this.farmGrid.deserializeSprinklers([]);
    this.foraging.deserialize([]);
    await this.interiorWorld.syncPlacedFurniture(this.economy.getState().placedFurniture);
    if (this.isIndoors) {
      this.isIndoors = false;
      this.interiorWorld.setDecorateMode(false);
      this.interiorRoot.visible = false;
      this.interiorWorld.group.visible = false;
      this.outdoorRoot.visible = true;
      this.scene.fog = this.outdoorFog;
      this.dayNight.setHour(this.dayNight.getHour());
      this.player.setBounds(56.0, 56.0);
      this.hud.setIndoorState(false, false);
    }
    this.syncWorldWithEconomy();
    this.player.position.set(0, 0, 9.6);
    this.player.group.rotation.y = Math.PI;
    this.player.cancelPendingAction();
    this.hud.setActiveSlot('hoe', true);
    this.syncHeldTool('hoe');
    this.hud.refresh();
    this.saveGame();
    this.hud.showToast(t('toast.resetDone'));
  }

  private updateCamera(dt: number): void {
    const desiredTarget = new THREE.Vector3(
      this.player.position.x,
      0.9,
      this.player.position.z
    );
    this.cameraTarget.lerp(desiredTarget, Math.min(1, dt * 6.5));

    const horizDist = Math.cos(this.cameraPitch) * this.cameraDistance;
    const height = Math.sin(this.cameraPitch) * this.cameraDistance;
    const shake = this.feedback.getCameraShakeOffset();

    this.camera.position.set(
      this.cameraTarget.x + Math.sin(this.cameraYaw) * horizDist + shake.x,
      this.cameraTarget.y + height + shake.y,
      this.cameraTarget.z + Math.cos(this.cameraYaw) * horizDist + shake.z
    );
    this.camera.lookAt(this.cameraTarget);
  }

  private getCombinedColliders(): CircleCollider[] {
    if (this.isIndoors) {
      return this.interiorWorld.getColliders();
    }
    return [
      ...this.farmWorld.colliders,
      ...this.openWorld.colliders,
      ...this.foraging.getActiveColliders(),
    ];
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());

    const inputBlocked =
      this.hud.isModalOpen() ||
      this.isSleeping ||
      this.isTransitioningScene ||
      (this.isIndoors && this.interiorWorld.isDecorateMode());

    this.weather.update(dt, this.player.position, this.isIndoors);
    const rainFactor = this.weather.getRainFactor();

    if (!this.isIndoors) {
      this.dayNight.setRainFactor(rainFactor);
      this.dayNight.update(dt, inputBlocked);
      this.dayNight.setShadowCenter(this.player.position.x, this.player.position.z);
    }
    const timeDisplay = this.dayNight.getDisplay();
    this.hud.updateTimeDisplay(timeDisplay);

    this.soundscape.update(dt, {
      rainFactor,
      hour: timeDisplay.hour,
      isIndoors: this.isIndoors,
      playerX: this.player.position.x,
      playerZ: this.player.position.z,
    });

    this.player.update(dt, this.cameraYaw, this.getCombinedColliders(), inputBlocked);

    if (this.isIndoors) {
      this.interiorWorld.update(dt);
    } else {
      this.farmWorld.setRainWetness(rainFactor);
      this.farmWorld.update(dt, timeDisplay.nightLightFactor, rainFactor);
      this.openWorld.update(dt, timeDisplay.nightLightFactor);
      this.farmGrid.update(dt, rainFactor);
      this.foraging.update(dt);
      this.animals.update(dt, this.player.position);
      this.worldAmbient.update(dt, timeDisplay.hour, rainFactor, this.player.position);
    }

    this.feedback.update(dt);
    this.updateCamera(dt);
    this.hud.updateMinimap(
      this.player.position.x,
      this.player.position.z,
      this.player.group.rotation.y,
      this.isIndoors
    );

    if (
      !this.isIndoors &&
      !this.hoveredPlot &&
      !this.hoveredForagingNode &&
      !this.hoveredAnimal &&
      !this.hoveredOpenWorld &&
      !this.hoveredInteractable &&
      !inputBlocked
    ) {
      this.updateProximityHint();
    } else if (this.isIndoors && !this.interiorWorld.isDecorateMode() && !inputBlocked) {
      this.updateIndoorProximityHint();
    }

    this.renderer.render(this.scene, this.camera);
  };
}

const game = new CozyFarmGame();
void game.init();
