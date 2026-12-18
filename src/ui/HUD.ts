import {
  ALMANAC_CATEGORIES,
  ALMANAC_ENTRIES,
  ALMANAC_MILESTONES,
  type AlmanacCategory,
} from '../config/almanac';
import { CROP_ORDER, CROPS, type CropId } from '../config/crops';
import { NPCS, type NpcId } from '../config/npcs';
import { getRestorationStageDef } from '../config/restoration';
import { DISH_ORDER, DISHES, type DishId } from '../config/cooking';
import {
  FURNITURE,
  FURNITURE_CATALOG_ORDER,
  type FurnitureId,
} from '../config/furniture';
import {
  getCropName,
  getDishName,
  getFurnitureName,
  getItemMeta,
  getOrderNpcName,
  getOrderTitleText,
  getRecipeEffect,
  getRecipeName,
  PRODUCE,
  WILD_ITEM_ORDER,
  WILD_ITEMS,
  type ItemKey,
  type ProduceId,
} from '../config/items';
import { ORDER_TEMPLATES } from '../config/orders';
import {
  MALT_DRINK_SELL_PRICE,
  RECIPES,
  type RecipeId,
  type SprinklerKind,
  type ToolUpgradeKey,
} from '../config/recipes';
import { AudioManager } from '../core/AudioManager';
import { EconomySystem } from '../systems/EconomySystem';
import type { DayTimeDisplay } from '../systems/DayNightSystem';
import type { WeatherType } from '../systems/WeatherSystem';
import { SettingsManager } from '../systems/SettingsManager';
import { getRegionName, REGIONS, type RegionId } from '../world/OpenWorldRegions';
import {
  applyDataI18n,
  onLanguageChange,
  t,
  type Language,
  type TranslationKey,
} from '../i18n';

export type HotbarSlotId =
  | 'hoe'
  | 'bucket'
  | 'axe'
  | 'pickaxe'
  | 'harvest'
  | CropId
  | 'sprinkler_basic'
  | 'sprinkler_quality';

export interface HotbarSlotDef {
  id: HotbarSlotId;
  key: string;
  labelKey: TranslationKey;
  imgSrc?: string;
  upgradedImgSrc?: string;
  toolUpgradeKey?: ToolUpgradeKey;
  sprinklerKind?: SprinklerKind;
  emoji?: string;
  cropId?: CropId;
}

export const HOTBAR_SLOTS: HotbarSlotDef[] = [
  {
    id: 'hoe',
    key: '1',
    labelKey: 'tool.hoe',
    imgSrc: 'assets/ui/tools/tool-hoe.png',
    upgradedImgSrc: 'assets/ui/tools/tool-hoe-upgraded.png',
    toolUpgradeKey: 'hoe',
  },
  { id: 'bucket', key: '2', labelKey: 'tool.bucket', imgSrc: 'assets/ui/tools/bucket.png' },
  {
    id: 'axe',
    key: '3',
    labelKey: 'tool.axe',
    imgSrc: 'assets/ui/tools/tool-axe.png',
    upgradedImgSrc: 'assets/ui/tools/tool-axe-upgraded.png',
    toolUpgradeKey: 'axe',
  },
  {
    id: 'pickaxe',
    key: '4',
    labelKey: 'tool.pickaxe',
    imgSrc: 'assets/ui/tools/tool-pickaxe.png',
    upgradedImgSrc: 'assets/ui/tools/tool-pickaxe-upgraded.png',
    toolUpgradeKey: 'pickaxe',
  },
  { id: 'harvest', key: '5', labelKey: 'tool.harvest', emoji: '🧺' },
  { id: 'wheat', key: '6', labelKey: 'seed.wheat', emoji: CROPS.wheat.icon, cropId: 'wheat' },
  { id: 'cabbage', key: '7', labelKey: 'seed.cabbage', emoji: CROPS.cabbage.icon, cropId: 'cabbage' },
  { id: 'pumpkin', key: '8', labelKey: 'seed.pumpkin', emoji: CROPS.pumpkin.icon, cropId: 'pumpkin' },
  { id: 'tomato', key: '9', labelKey: 'seed.tomato', emoji: CROPS.tomato.icon, cropId: 'tomato' },
  { id: 'carrot', key: '0', labelKey: 'seed.carrot', emoji: CROPS.carrot.icon, cropId: 'carrot' },
  { id: 'watermelon', key: '[', labelKey: 'seed.watermelon', emoji: CROPS.watermelon.icon, cropId: 'watermelon' },
  { id: 'corn', key: ']', labelKey: 'seed.corn', emoji: CROPS.corn.icon, cropId: 'corn' },
  {
    id: 'sprinkler_basic',
    key: '-',
    labelKey: 'tool.sprinkler_basic',
    emoji: '🚿',
    sprinklerKind: 'basic',
  },
  {
    id: 'sprinkler_quality',
    key: '=',
    labelKey: 'tool.sprinkler_quality',
    emoji: '✨',
    sprinklerKind: 'quality',
  },
];

export interface HUDCallbacks {
  onSelectSlot: (slot: HotbarSlotId) => void;
  onSleep: () => void;
  onSaveNow: () => void;
  onResetSave: () => void;
  onCraftRecipe: (recipeId: RecipeId) => void;
  onCookDish: (dishId: DishId) => void;
  onEatDish: (dishId: DishId, isGold?: boolean) => void;
  onSubmitOrder: (orderId: string) => void;
  onClaimAlmanacMilestone?: (pct: 25 | 50 | 75 | 100) => void;
  onDonateRestoration?: (reqId: string) => void;
  onGiveGift?: (npcId: NpcId, itemKey: ItemKey, isGold: boolean) => void;
  onClaimLetter?: (letterId: string) => void;
  onFastForwardTime?: () => void;
  onToggleWeather?: () => void;
  onToggleDecorateMode?: () => void;
  onSelectDecorateFurniture?: (id: FurnitureId | null) => void;
  onFastTravel?: (regionId: RegionId) => void;
  onFishingResult?: (success: boolean, rare: boolean) => void;
}

export class HUD {
  private readonly economy: EconomySystem;
  private readonly audio: AudioManager;
  private readonly settings: SettingsManager;
  private readonly callbacks: HUDCallbacks;

  private activeSlot: HotbarSlotId = 'hoe';
  private activeShopTab: 'buy' | 'sell' | 'furniture' = 'buy';
  private activeCraftTab: 'upgrade' | 'facility' = 'upgrade';
  private activeAlmanacTab: AlmanacCategory = 'crops';
  private activeMailboxTab: 'orders' | 'letters' = 'orders';
  private activeNpcId: NpcId | null = null;
  private isIndoors = false;
  private decorateMode = false;
  private selectedDecorateId: FurnitureId | null = null;
  private shopOpen = false;
  private craftOpen = false;
  private cookOpen = false;
  private ordersOpen = false;
  private bagOpen = false;
  private almanacOpen = false;
  private giftOpen = false;
  private restorationOpen = false;
  private celebrationOpen = false;
  private fishingOpen = false;
  private travelOpen = false;
  private npcChatOpen = false;
  private settingsOpen = false;
  private dishPreviews: Partial<Record<DishId, string>> = {};
  private toastTimer: number | null = null;

  // Fishing mini-game live state
  private fishingRafId: number | null = null;
  private fishingPos = 0.5;
  private fishingDir = 1;
  private fishingSpeed = 1.25;
  private fishingZoneStart = 0.36;
  private fishingZoneEnd = 0.64;
  private fishingIsRare = false;
  private fishingLastTs = 0;

  private readonly elDayText = document.getElementById('hud-day-text')!;
  private readonly elTimeIcon = document.getElementById('hud-time-icon')!;
  private readonly elTime = document.getElementById('hud-time')!;
  private readonly elWeatherBadge = document.getElementById('hud-weather-badge')!;
  private readonly elWeatherToggle = document.getElementById('btn-weather-toggle')!;
  private readonly elOrdersWeatherBanner = document.getElementById('orders-weather-banner')!;
  private readonly elBtnSleep = document.getElementById('btn-sleep')!;
  private readonly elGoldPill = document.getElementById('hud-gold-pill')!;
  private readonly elStaminaPill = document.getElementById('hud-stamina-pill')!;
  private readonly elResourcePill = document.getElementById('hud-resource-pill')!;
  private readonly elGold = document.getElementById('hud-gold')!;
  private readonly elWater = document.getElementById('hud-water')!;
  private readonly elStaminaFill = document.getElementById('hud-stamina-fill')!;
  private readonly elStaminaText = document.getElementById('hud-stamina-text')!;
  private readonly elWood = document.getElementById('hud-wood')!;
  private readonly elStone = document.getElementById('hud-stone')!;
  private readonly elEgg = document.getElementById('hud-egg')!;
  private readonly elMilk = document.getElementById('hud-milk')!;
  private readonly elCozyPill = document.getElementById('hud-cozy-pill')!;
  private readonly elCozy = document.getElementById('hud-cozy')!;
  private readonly elLegendaryPill = document.getElementById('hud-legendary-pill')!;
  private readonly elAlmanacModal = document.getElementById('almanac-modal')!;
  private readonly elAlmanacProgressText = document.getElementById('almanac-progress-text')!;
  private readonly elAlmanacProgressFill = document.getElementById('almanac-progress-fill')!;
  private readonly elAlmanacGoldChance = document.getElementById('almanac-gold-chance')!;
  private readonly elAlmanacMilestones = document.getElementById('almanac-milestones')!;
  private readonly elAlmanacTabs = document.getElementById('almanac-tabs')!;
  private readonly elAlmanacGrid = document.getElementById('almanac-grid')!;
  private readonly elIndoorControls = document.getElementById('indoor-controls')!;
  private readonly elBtnDecorate = document.getElementById('btn-decorate-toggle')!;
  private readonly elBtnDecorateLabel = document.getElementById('btn-decorate-label')!;
  private readonly elDecorateBar = document.getElementById('decorate-bar')!;
  private readonly elDecorateSlots = document.getElementById('decorate-slots')!;

  private prevStats: { gold: number; wood: number; stone: number; stamina: number } | null = null;
  private readonly elOrdersBadge = document.getElementById('hud-orders-badge')!;
  private readonly elHotbar = document.getElementById('hotbar')!;
  private readonly elMute = document.getElementById('btn-mute')!;

  private readonly elShopModal = document.getElementById('shop-modal')!;
  private readonly elShopGold = document.getElementById('shop-gold')!;
  private readonly elBuyPanel = document.getElementById('shop-buy-panel')!;
  private readonly elSellPanel = document.getElementById('shop-sell-panel')!;
  private readonly elFurniturePanel = document.getElementById('shop-furniture-panel')!;
  private readonly elBuyList = document.getElementById('shop-buy-list')!;
  private readonly elSellList = document.getElementById('shop-sell-list')!;
  private readonly elFurnitureList = document.getElementById('shop-furniture-list')!;
  private readonly elFurnitureCozySummary = document.getElementById('furniture-cozy-summary')!;
  private readonly elSellSummary = document.getElementById('sell-summary-text')!;
  private readonly elBtnSellAll = document.getElementById('btn-sell-all') as HTMLButtonElement;
  private readonly elTabBuy = document.getElementById('tab-buy')!;
  private readonly elTabSell = document.getElementById('tab-sell')!;
  private readonly elTabFurniture = document.getElementById('tab-furniture')!;

  private readonly elCraftModal = document.getElementById('craft-modal')!;
  private readonly elCraftWood = document.getElementById('craft-wood')!;
  private readonly elCraftStone = document.getElementById('craft-stone')!;
  private readonly elCraftGold = document.getElementById('craft-gold')!;
  private readonly elTabCraftUpgrade = document.getElementById('tab-craft-upgrade')!;
  private readonly elTabCraftFacility = document.getElementById('tab-craft-facility')!;
  private readonly elCraftUpgradePanel = document.getElementById('craft-upgrade-panel')!;
  private readonly elCraftFacilityPanel = document.getElementById('craft-facility-panel')!;
  private readonly elCraftUpgradeList = document.getElementById('craft-upgrade-list')!;
  private readonly elCraftFacilityList = document.getElementById('craft-facility-list')!;

  private readonly elCookModal = document.getElementById('cook-modal')!;
  private readonly elCookStamina = document.getElementById('cook-stamina')!;
  private readonly elCookList = document.getElementById('cook-recipe-list')!;

  private readonly elOrdersModal = document.getElementById('orders-modal')!;
  private readonly elOrdersGold = document.getElementById('orders-gold')!;
  private readonly elOrdersList = document.getElementById('orders-list')!;
  private readonly elTabMailboxOrders = document.getElementById('tab-mailbox-orders')!;
  private readonly elTabMailboxLetters = document.getElementById('tab-mailbox-letters')!;
  private readonly elTabLettersBadge = document.getElementById('tab-letters-badge')!;
  private readonly elMailboxOrdersPanel = document.getElementById('mailbox-orders-panel')!;
  private readonly elMailboxLettersPanel = document.getElementById('mailbox-letters-panel')!;
  private readonly elLettersList = document.getElementById('letters-list')!;

  private readonly elBagModal = document.getElementById('bag-modal')!;
  private readonly elBagStamina = document.getElementById('bag-stamina')!;
  private readonly elBagDishes = document.getElementById('bag-dishes-list')!;
  private readonly elBagItems = document.getElementById('bag-items-list')!;

  private readonly elMinimapWrap = document.getElementById('minimap-wrap')!;
  private readonly elMinimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private readonly elMinimapCaption = document.getElementById('minimap-region-name')!;
  private readonly elFishingModal = document.getElementById('fishing-modal')!;
  private readonly elFishingSubtitle = document.getElementById('fishing-subtitle')!;
  private readonly elFishingZone = document.getElementById('fishing-zone')!;
  private readonly elFishingBobber = document.getElementById('fishing-bobber')!;
  private readonly elTravelModal = document.getElementById('travel-modal')!;
  private readonly elTravelGrid = document.getElementById('travel-grid')!;
  private readonly elNpcChatModal = document.getElementById('npc-chat-modal')!;
  private readonly elNpcChatName = document.getElementById('npc-chat-name')!;
  private readonly elNpcChatRole = document.getElementById('npc-chat-role')!;
  private readonly elNpcChatIcon = document.getElementById('npc-chat-icon')!;
  private readonly elNpcChatText = document.getElementById('npc-chat-text')!;
  private readonly elNpcHeartsIcons = document.getElementById('npc-hearts-icons')!;
  private readonly elNpcHeartsText = document.getElementById('npc-hearts-text')!;
  private readonly elNpcPerkLine = document.getElementById('npc-perk-line')!;
  private readonly elNpcLovedLine = document.getElementById('npc-loved-line')!;
  private readonly elBtnNpcGift = document.getElementById('btn-npc-gift') as HTMLButtonElement;
  private readonly elBtnNpcShop = document.getElementById('btn-npc-shop') as HTMLButtonElement;

  private readonly elGiftModal = document.getElementById('gift-modal')!;
  private readonly elGiftTitle = document.getElementById('gift-modal-title')!;
  private readonly elGiftList = document.getElementById('gift-list')!;

  private readonly elRestorationModal = document.getElementById('restoration-modal')!;
  private readonly elRestoreStageBadge = document.getElementById('restore-stage-badge')!;
  private readonly elRestoreContent = document.getElementById('restore-content')!;

  private readonly elCelebrationModal = document.getElementById('celebration-modal')!;
  private readonly elConfettiLayer = document.getElementById('confetti-layer')!;

  private readonly elSettingsModal = document.getElementById('settings-modal')!;
  private readonly elVolumeSlider = document.getElementById('setting-volume') as HTMLInputElement;
  private readonly elVolumeVal = document.getElementById('setting-volume-val')!;
  private readonly elBgmSlider = document.getElementById('setting-bgm-volume') as HTMLInputElement;
  private readonly elBgmVal = document.getElementById('setting-bgm-val')!;
  private readonly elAmbientSlider = document.getElementById('setting-ambient-volume') as HTMLInputElement;
  private readonly elAmbientVal = document.getElementById('setting-ambient-val')!;
  private readonly elMuteToggle = document.getElementById('setting-mute-toggle')!;
  private currentWeather: WeatherType = 'sunny';
  private tomorrowWeather: WeatherType = 'sunny';
  private readonly elShadowsToggle = document.getElementById('setting-shadows-toggle')!;
  private readonly elMinimapToggle = document.getElementById('setting-minimap-toggle')!;
  private readonly elLabelsToggle = document.getElementById('setting-labels-toggle')!;

  private readonly elContextHint = document.getElementById('context-hint')!;
  private readonly elToast = document.getElementById('toast')!;
  private readonly elFloating = document.getElementById('floating-texts')!;
  private readonly elDayTransition = document.getElementById('day-transition')!;
  private readonly elDayTransitionText = document.getElementById('day-transition-text')!;
  private readonly elLoading = document.getElementById('loading-overlay')!;
  private readonly elLoadingText = document.getElementById('loading-text')!;
  private readonly elLoadingBar = document.getElementById('loading-bar')!;

  constructor(
    economy: EconomySystem,
    audio: AudioManager,
    settings: SettingsManager,
    callbacks: HUDCallbacks
  ) {
    this.economy = economy;
    this.audio = audio;
    this.settings = settings;
    this.callbacks = callbacks;

    this.bindEvents();
    this.economy.subscribe(() => this.refresh());
    this.settings.subscribe(() => this.renderSettingsModal());
    onLanguageChange(() => {
      applyDataI18n();
      this.refresh();
      this.renderSettingsModal();
      this.updateWeatherDisplay(this.currentWeather, this.tomorrowWeather);
      if (this.travelOpen) this.renderTravelGrid();
      this.setIndoorState(this.isIndoors, this.decorateMode);
    });

    applyDataI18n();
    this.refresh();
    this.renderSettingsModal();
  }

  public setDishPreviews(previews: Partial<Record<DishId, string>>): void {
    this.dishPreviews = previews;
    if (this.cookOpen) this.renderCookModal();
    if (this.bagOpen) this.renderBagModal();
    if (this.shopOpen) this.renderShop();
  }

  public getActiveSlot(): HotbarSlotId {
    return this.activeSlot;
  }

  public isModalOpen(): boolean {
    return (
      this.shopOpen ||
      this.craftOpen ||
      this.cookOpen ||
      this.ordersOpen ||
      this.bagOpen ||
      this.almanacOpen ||
      this.giftOpen ||
      this.restorationOpen ||
      this.celebrationOpen ||
      this.fishingOpen ||
      this.travelOpen ||
      this.npcChatOpen ||
      this.settingsOpen
    );
  }

  public setActiveSlot(slot: HotbarSlotId, silent = false): void {
    const valid = HOTBAR_SLOTS.some((s) => s.id === slot);
    const next: HotbarSlotId = valid ? slot : 'hoe';
    if (this.activeSlot === next) return;
    this.activeSlot = next;
    if (!silent) this.audio.playSwitch();
    this.renderHotbar();
    this.callbacks.onSelectSlot(next);
  }

  public setLoadingProgress(loaded: number, total: number, message?: string): void {
    const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 100;
    this.elLoadingBar.style.width = `${Math.max(8, pct)}%`;
    this.elLoadingText.textContent = message ?? t('loading.assets', { loaded, total });
  }

  public hideLoading(): void {
    this.elLoading.classList.add('fade-out');
    window.setTimeout(() => {
      this.elLoading.classList.add('hidden');
    }, 480);
  }

  public setDayTransition(visible: boolean, text?: string): void {
    if (text) this.elDayTransitionText.textContent = text;
    this.elDayTransition.classList.toggle('active', visible);
  }

  public setContextHint(text: string | null): void {
    if (!text) {
      this.elContextHint.classList.add('hidden');
      return;
    }
    this.elContextHint.textContent = text;
    this.elContextHint.classList.remove('hidden');
  }

  public showToast(message: string, duration = 2400): void {
    this.elToast.textContent = message;
    this.elToast.classList.remove('hidden');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.elToast.classList.add('hidden');
      this.toastTimer = null;
    }, duration);
  }

  public spawnFloatingText(
    screenX: number,
    screenY: number,
    text: string,
    variant: 'default' | 'gold' | 'water' | 'warn' = 'default'
  ): void {
    const node = document.createElement('div');
    node.className = `floating-text ${variant === 'default' ? '' : variant}`;
    node.textContent = text;
    node.style.left = `${screenX}px`;
    node.style.top = `${screenY}px`;
    this.elFloating.appendChild(node);
    window.setTimeout(() => {
      node.remove();
    }, 1200);
  }

  public closeAllModals(silent = true): void {
    const hadOpen = this.isModalOpen();
    this.shopOpen = false;
    this.craftOpen = false;
    this.cookOpen = false;
    this.ordersOpen = false;
    this.bagOpen = false;
    this.almanacOpen = false;
    this.giftOpen = false;
    this.restorationOpen = false;
    this.celebrationOpen = false;
    this.stopFishingLoop();
    this.fishingOpen = false;
    this.travelOpen = false;
    this.npcChatOpen = false;
    this.settingsOpen = false;
    this.elShopModal.classList.add('hidden');
    this.elCraftModal.classList.add('hidden');
    this.elCookModal.classList.add('hidden');
    this.elOrdersModal.classList.add('hidden');
    this.elBagModal.classList.add('hidden');
    this.elAlmanacModal.classList.add('hidden');
    this.elGiftModal.classList.add('hidden');
    this.elRestorationModal.classList.add('hidden');
    this.elCelebrationModal.classList.add('hidden');
    this.elFishingModal.classList.add('hidden');
    this.elTravelModal.classList.add('hidden');
    this.elNpcChatModal.classList.add('hidden');
    this.elSettingsModal.classList.add('hidden');
    if (!silent && hadOpen) this.audio.playClick();
  }

  public openSettings(): void {
    this.closeAllModals(true);
    this.settingsOpen = true;
    this.elSettingsModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderSettingsModal();
  }

  public openShop(tab: 'buy' | 'sell' | 'furniture' = 'buy'): void {
    this.closeAllModals(true);
    this.shopOpen = true;
    this.activeShopTab = tab;
    this.elShopModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderShop();
  }

  public openCraft(tab: 'upgrade' | 'facility' = 'upgrade'): void {
    this.closeAllModals(true);
    this.craftOpen = true;
    this.activeCraftTab = tab;
    this.elCraftModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderCraftModal();
  }

  public openCook(): void {
    this.closeAllModals(true);
    this.cookOpen = true;
    this.elCookModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderCookModal();
  }

  public openOrders(tab: 'orders' | 'letters' = 'orders'): void {
    this.closeAllModals(true);
    this.ordersOpen = true;
    this.activeMailboxTab = tab;
    this.elOrdersModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderOrdersModal();
  }

  public openBag(): void {
    this.closeAllModals(true);
    this.bagOpen = true;
    this.elBagModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderBagModal();
  }

  public openAlmanac(): void {
    this.closeAllModals(true);
    this.almanacOpen = true;
    this.elAlmanacModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderAlmanacModal();
  }

  public openTravelModal(): void {
    this.closeAllModals(true);
    this.travelOpen = true;
    this.elTravelModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderTravelGrid();
  }

  private renderTravelGrid(): void {
    this.elTravelGrid.innerHTML = '';
    for (const r of Object.values(REGIONS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'travel-card-btn';
      btn.innerHTML = `<span class="t-icon">${r.icon}</span><span>${getRegionName(r.id)}</span>`;
      btn.addEventListener('click', () => {
        this.closeAllModals(true);
        this.callbacks.onFastTravel?.(r.id);
      });
      this.elTravelGrid.appendChild(btn);
    }
  }

  public openNpcDialog(npcId: NpcId, customText?: string): void {
    this.closeAllModals(true);
    this.activeNpcId = npcId;
    this.npcChatOpen = true;
    const cfg = NPCS[npcId];
    const s = this.economy.getState();
    const cozy = this.economy.getCozyScore();
    const text =
      customText ??
      t(cfg.chatKeys[Math.floor(Math.random() * cfg.chatKeys.length)], {
        day: s.day,
        cozy,
      });

    this.elNpcChatName.textContent = t(cfg.nameKey);
    this.elNpcChatRole.textContent = t(cfg.roleKey);
    this.elNpcChatIcon.textContent = cfg.icon;
    this.elNpcChatText.textContent = text;
    this.renderNpcFriendshipHeader(npcId);
    this.elNpcChatModal.classList.remove('hidden');
    this.audio.playClick();
  }

  private renderNpcFriendshipHeader(npcId: NpcId): void {
    const cfg = NPCS[npcId];
    const entry = this.economy.getNpcEntry(npcId);
    const hearts = this.economy.getNpcHearts(npcId);
    this.elNpcHeartsIcons.textContent = '❤️'.repeat(hearts) + '🤍'.repeat(5 - hearts);
    this.elNpcHeartsText.textContent = t('npc.heartsLabel', {
      hearts,
      pts: entry.points,
    });
    this.elNpcPerkLine.textContent = t(cfg.perkKey);
    if (entry.knownLoved.length > 0) {
      const names = entry.knownLoved.map((k) => `${getItemMeta(k).icon}${getItemMeta(k).name}`).join(' · ');
      this.elNpcLovedLine.textContent = t('npc.knownLoved', { list: names });
    } else {
      this.elNpcLovedLine.textContent = t('npc.knownLovedNone');
    }

    this.elBtnNpcGift.disabled = entry.giftedToday;
    this.elBtnNpcGift.textContent = entry.giftedToday ? t('npc.btnGiftedToday') : t('npc.btnGift');
    this.elBtnNpcShop.classList.toggle('hidden', npcId === 'mayor');
  }

  public openGiftPicker(npcId: NpcId): void {
    this.closeAllModals(true);
    this.activeNpcId = npcId;
    this.giftOpen = true;
    this.elGiftModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderGiftPicker();
  }

  public openRestorationModal(): void {
    this.closeAllModals(true);
    this.restorationOpen = true;
    this.elRestorationModal.classList.remove('hidden');
    this.audio.playClick();
    this.renderRestorationModal();
  }

  public openCelebrationModal(): void {
    this.closeAllModals(true);
    this.celebrationOpen = true;
    this.elCelebrationModal.classList.remove('hidden');
    this.launchConfetti();
  }

  public launchConfetti(): void {
    const colors = ['#ffd84a', '#ff6b6b', '#56c8f0', '#6be36b', '#ff99cc', '#ffa94d'];
    for (let i = 0; i < 75; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.top = `${-10 - Math.random() * 120}px`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = `${Math.random() * 0.65}s`;
      piece.style.animationDuration = `${2.2 + Math.random() * 1.4}s`;
      this.elConfettiLayer.appendChild(piece);
      window.setTimeout(() => piece.remove(), 4200);
    }
  }

  public openFishingMiniGame(): void {
    this.closeAllModals(true);
    this.fishingOpen = true;
    this.fishingIsRare = Math.random() < 0.32;
    const zoneWidth = this.fishingIsRare ? 0.18 : 0.28;
    this.fishingZoneStart = 0.22 + Math.random() * (0.56 - zoneWidth);
    this.fishingZoneEnd = this.fishingZoneStart + zoneWidth;
    this.fishingSpeed = this.fishingIsRare ? 1.55 : 1.15;
    this.fishingPos = 0.05;
    this.fishingDir = 1;
    this.fishingLastTs = performance.now();

    this.elFishingSubtitle.textContent = this.fishingIsRare
      ? t('fish.subRare')
      : t('fish.subNormal');
    this.elFishingZone.style.left = `${this.fishingZoneStart * 100}%`;
    this.elFishingZone.style.width = `${zoneWidth * 100}%`;
    this.elFishingBobber.style.left = `${this.fishingPos * 100}%`;
    this.elFishingModal.classList.remove('hidden');

    const step = (ts: number) => {
      if (!this.fishingOpen) return;
      const dt = Math.min(0.05, (ts - this.fishingLastTs) / 1000);
      this.fishingLastTs = ts;
      this.fishingPos += this.fishingDir * this.fishingSpeed * dt;
      if (this.fishingPos >= 0.97) {
        this.fishingPos = 0.97;
        this.fishingDir = -1;
      } else if (this.fishingPos <= 0.03) {
        this.fishingPos = 0.03;
        this.fishingDir = 1;
      }
      this.elFishingBobber.style.left = `${this.fishingPos * 100}%`;
      this.fishingRafId = requestAnimationFrame(step);
    };
    this.fishingRafId = requestAnimationFrame(step);
  }

  private stopFishingLoop(): void {
    if (this.fishingRafId !== null) {
      cancelAnimationFrame(this.fishingRafId);
      this.fishingRafId = null;
    }
  }

  private resolveFishingAttempt(): void {
    if (!this.fishingOpen) return;
    const hit =
      this.fishingPos >= this.fishingZoneStart && this.fishingPos <= this.fishingZoneEnd;
    const rare = this.fishingIsRare;
    this.closeAllModals(true);
    this.callbacks.onFishingResult?.(hit, rare);
  }

  public setIndoorState(indoors: boolean, decorateActive: boolean): void {
    this.isIndoors = indoors;
    this.decorateMode = indoors && decorateActive;
    this.elCozyPill.classList.toggle('hidden', !indoors);
    this.elIndoorControls.classList.toggle('hidden', !indoors);
    this.elBtnDecorate.classList.toggle('active', this.decorateMode);
    this.elBtnDecorateLabel.textContent = this.decorateMode
      ? t('indoor.decorateExit')
      : t('indoor.decorateEnter');
    this.elHotbar.classList.toggle('hidden', this.decorateMode);
    this.elDecorateBar.classList.toggle('hidden', !this.decorateMode);
    if (this.decorateMode) {
      this.renderDecorateBar();
    }
  }

  public setSelectedDecorateFurniture(id: FurnitureId | null): void {
    this.selectedDecorateId = id;
    if (this.decorateMode) {
      this.renderDecorateBar();
    }
  }

  public updateTimeDisplay(display: DayTimeDisplay): void {
    this.elTimeIcon.textContent = display.icon;
    this.elTime.textContent = display.text;
    this.elBtnSleep.classList.toggle('sleep-prompt', display.isLateNight);
  }

  public updateWeatherDisplay(current: WeatherType, tomorrow: WeatherType): void {
    this.currentWeather = current;
    this.tomorrowWeather = tomorrow;

    const todayIcon = current === 'rainy' ? '🌧️' : '☀️';
    const tomIcon = tomorrow === 'rainy' ? '🌧️' : '☀️';
    const todayName = t(current === 'rainy' ? 'weather.rainy' : 'weather.sunny');
    const tomName = t(tomorrow === 'rainy' ? 'weather.rainy' : 'weather.sunny');

    this.elWeatherBadge.textContent = todayIcon;
    this.elWeatherBadge.classList.toggle('rainy', current === 'rainy');
    this.elWeatherBadge.title = t('weather.tooltip', {
      today: `${todayIcon} ${todayName}`,
      tomorrow: `${tomIcon} ${tomName}`,
    });
    this.elWeatherToggle.textContent = current === 'rainy' ? '☀️' : '🌧️';
    this.elOrdersWeatherBanner.textContent = t('weather.forecastBanner', {
      icon: tomIcon,
      weather: tomName,
    });
  }

  public showTomorrowForecastToast(): void {
    const tomIcon = this.tomorrowWeather === 'rainy' ? '🌧️' : '☀️';
    const tomName = t(this.tomorrowWeather === 'rainy' ? 'weather.rainy' : 'weather.sunny');
    this.showToast(t('weather.forecastToast', { icon: tomIcon, weather: tomName }), 3200);
  }

  public updateMinimap(playerX: number, playerZ: number, playerYaw: number, indoors: boolean): void {
    const show = !indoors && this.settings.get().showMinimap;
    this.elMinimapWrap.classList.toggle('hidden', !show);
    if (!show) return;

    const ctx = this.elMinimapCanvas.getContext('2d');
    if (!ctx) return;
    const W = this.elMinimapCanvas.width;
    const H = this.elMinimapCanvas.height;
    const worldSpan = 124;
    const toMap = (wx: number, wz: number): [number, number] => [
      ((wx + worldSpan / 2) / worldSpan) * W,
      ((wz + worldSpan / 2) / worldSpan) * H,
    ];

    ctx.fillStyle = '#75b555';
    ctx.fillRect(0, 0, W, H);

    const drawDisc = (wx: number, wz: number, rWorld: number, color: string) => {
      const [mx, my] = toMap(wx, wz);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mx, my, (rWorld / worldSpan) * W, 0, Math.PI * 2);
      ctx.fill();
    };
    drawDisc(0, -43, 22, '#4c8440');
    drawDisc(42, 0, 15, '#cbc1b0');
    drawDisc(-46, 0, 16, '#dfc690');
    drawDisc(-47.5, 0, 13, '#3fb2d9');

    ctx.strokeStyle = '#c8a575';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const [fx, fy] = toMap(0, 0);
    const [tx, ty] = toMap(34, 0);
    const [wx, wy] = toMap(0, -34);
    const [lx, ly] = toMap(-34, 0);
    ctx.moveTo(lx, ly);
    ctx.lineTo(tx, ty);
    ctx.moveTo(fx, fy);
    ctx.lineTo(wx, wy);
    ctx.stroke();

    ctx.fillStyle = '#996c3e';
    ctx.fillRect(fx - 7, fy - 7, 14, 14);

    ctx.font = '14px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of Object.values(REGIONS)) {
      const [rx, ry] = toMap(r.center.x, r.center.z);
      ctx.fillText(r.icon, rx, ry);
    }

    const [px, py] = toMap(playerX, playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ff4b3a';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5.2);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.8, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    let currentId: RegionId = 'farm';
    if (playerX > 22) currentId = 'town';
    else if (playerX < -22) currentId = 'lake';
    else if (playerZ < -22) currentId = 'woods';
    this.elMinimapCaption.textContent = t('hud.minimapHint', {
      icon: REGIONS[currentId].icon,
      region: getRegionName(currentId),
    });
  }

  private flashStat(el: HTMLElement, direction: 'up' | 'down'): void {
    const cls = direction === 'up' ? 'stat-bump-up' : 'stat-bump-down';
    el.classList.remove('stat-bump-up', 'stat-bump-down');
    void el.offsetWidth;
    el.classList.add(cls);
  }

  public updateMuteButton(): void {
    this.elMute.textContent = this.audio.isMuted() ? '🔇' : '🔊';
  }

  public refresh(): void {
    const s = this.economy.getState();

    if (this.prevStats) {
      if (s.gold !== this.prevStats.gold) {
        this.flashStat(this.elGoldPill, s.gold > this.prevStats.gold ? 'up' : 'down');
      }
      if (s.stamina !== this.prevStats.stamina) {
        this.flashStat(this.elStaminaPill, s.stamina > this.prevStats.stamina ? 'up' : 'down');
      }
      if (s.wood !== this.prevStats.wood || s.stone !== this.prevStats.stone) {
        const up = s.wood + s.stone >= this.prevStats.wood + this.prevStats.stone;
        this.flashStat(this.elResourcePill, up ? 'up' : 'down');
      }
    }
    this.prevStats = { gold: s.gold, wood: s.wood, stone: s.stone, stamina: s.stamina };

    this.elDayText.textContent = t('hud.day', { day: s.day });
    this.elGold.textContent = String(s.gold);
    this.elWater.textContent = `${s.water}/${s.maxWater}`;
    this.elWood.textContent = String(s.wood);
    this.elStone.textContent = String(s.stone);
    this.elEgg.textContent = String(s.produce.egg);
    this.elMilk.textContent = String(s.produce.milk);
    this.elCozy.textContent = String(this.economy.getCozyScore());
    this.elLegendaryPill.classList.toggle('hidden', !s.almanac.legendaryBadge);

    const pendingOrders = this.economy.getPendingOrderCount();
    const unreadLetters = this.economy.getUnreadLetterCount();
    const totalMailAlerts = pendingOrders + unreadLetters;
    this.elOrdersBadge.textContent = String(totalMailAlerts);
    this.elOrdersBadge.classList.toggle('hidden', totalMailAlerts <= 0);

    const pct = Math.max(0, Math.min(100, (s.stamina / Math.max(1, s.maxStamina)) * 100));
    this.elStaminaFill.style.width = `${pct}%`;
    this.elStaminaFill.classList.toggle('low', pct <= 15);
    this.elStaminaFill.classList.toggle('medium', pct > 15 && pct <= 35);
    this.elStaminaText.textContent = `${s.stamina}/${s.maxStamina}`;

    this.elShopGold.textContent = String(s.gold);
    this.elCraftWood.textContent = String(s.wood);
    this.elCraftStone.textContent = String(s.stone);
    this.elCraftGold.textContent = String(s.gold);
    this.elCookStamina.textContent = `${s.stamina}/${s.maxStamina}`;
    this.elOrdersGold.textContent = String(s.gold);
    this.elBagStamina.textContent = `${s.stamina}/${s.maxStamina}`;

    this.updateMuteButton();
    this.renderHotbar();
    if (this.shopOpen) this.renderShop();
    if (this.craftOpen) this.renderCraftModal();
    if (this.cookOpen) this.renderCookModal();
    if (this.ordersOpen) this.renderOrdersModal();
    if (this.bagOpen) this.renderBagModal();
    if (this.almanacOpen) this.renderAlmanacModal();
    if (this.giftOpen) this.renderGiftPicker();
    if (this.restorationOpen) this.renderRestorationModal();
    if (this.npcChatOpen && this.activeNpcId) this.renderNpcFriendshipHeader(this.activeNpcId);
    if (this.decorateMode) this.renderDecorateBar();
  }

  private renderDishIconHtml(id: DishId): string {
    const preview = this.dishPreviews[id];
    if (preview) {
      return `<img class="dish-preview-img" src="${preview}" alt="${getDishName(id)}" />`;
    }
    return `<span>${DISHES[id].icon}</span>`;
  }

  private renderSettingsModal(): void {
    const s = this.settings.get();
    document.querySelectorAll<HTMLButtonElement>('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === s.language);
    });
    this.elVolumeSlider.value = String(s.sfxVolume);
    this.elVolumeVal.textContent = `${s.sfxVolume}%`;
    this.elBgmSlider.value = String(s.bgmVolume);
    this.elBgmVal.textContent = `${s.bgmVolume}%`;
    this.elAmbientSlider.value = String(s.ambientVolume);
    this.elAmbientVal.textContent = `${s.ambientVolume}%`;

    const setToggle = (btn: HTMLElement, on: boolean) => {
      btn.classList.toggle('active', on);
      btn.textContent = on ? t('settings.on') : t('settings.off');
    };
    setToggle(this.elMuteToggle, s.muted);
    setToggle(this.elShadowsToggle, s.shadows);
    setToggle(this.elMinimapToggle, s.showMinimap);
    setToggle(this.elLabelsToggle, s.showWorldLabels);
    this.updateMuteButton();
  }

  private bindEvents(): void {
    document.getElementById('btn-shop')!.addEventListener('click', () => this.openShop('buy'));
    document.getElementById('btn-shop-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elShopModal.addEventListener('click', (e) => {
      if (e.target === this.elShopModal) this.closeAllModals(false);
    });

    document.getElementById('btn-craft')!.addEventListener('click', () => this.openCraft('upgrade'));
    document.getElementById('btn-craft-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elCraftModal.addEventListener('click', (e) => {
      if (e.target === this.elCraftModal) this.closeAllModals(false);
    });

    document.getElementById('btn-cook-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elCookModal.addEventListener('click', (e) => {
      if (e.target === this.elCookModal) this.closeAllModals(false);
    });

    document.getElementById('btn-orders')!.addEventListener('click', () => {
      const hasLetters = this.economy.getUnreadLetterCount() > 0;
      this.openOrders(hasLetters ? 'letters' : 'orders');
    });
    document.getElementById('btn-orders-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elOrdersModal.addEventListener('click', (e) => {
      if (e.target === this.elOrdersModal) this.closeAllModals(false);
    });
    this.elTabMailboxOrders.addEventListener('click', () => {
      this.activeMailboxTab = 'orders';
      this.audio.playSwitch();
      this.renderOrdersModal();
    });
    this.elTabMailboxLetters.addEventListener('click', () => {
      this.activeMailboxTab = 'letters';
      this.audio.playSwitch();
      this.renderOrdersModal();
    });

    document.getElementById('btn-bag')!.addEventListener('click', () => this.openBag());
    document.getElementById('btn-bag-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elBagModal.addEventListener('click', (e) => {
      if (e.target === this.elBagModal) this.closeAllModals(false);
    });

    document.getElementById('btn-almanac')!.addEventListener('click', () => {
      if (this.almanacOpen) this.closeAllModals(false);
      else this.openAlmanac();
    });
    document.getElementById('btn-almanac-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elAlmanacModal.addEventListener('click', (e) => {
      if (e.target === this.elAlmanacModal) this.closeAllModals(false);
    });

    document.getElementById('btn-fishing-close')!.addEventListener('click', () => this.closeAllModals(false));
    document.getElementById('btn-fishing-catch')!.addEventListener('click', () => this.resolveFishingAttempt());
    document.getElementById('btn-travel-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elTravelModal.addEventListener('click', (e) => {
      if (e.target === this.elTravelModal) this.closeAllModals(false);
    });
    document.getElementById('btn-npc-close')!.addEventListener('click', () => this.closeAllModals(false));
    document.getElementById('btn-npc-ok')!.addEventListener('click', () => this.closeAllModals(false));
    this.elNpcChatModal.addEventListener('click', (e) => {
      if (e.target === this.elNpcChatModal) this.closeAllModals(false);
    });
    this.elBtnNpcGift.addEventListener('click', () => {
      if (this.activeNpcId) this.openGiftPicker(this.activeNpcId);
    });
    this.elBtnNpcShop.addEventListener('click', () => {
      const npc = this.activeNpcId;
      if (npc === 'seed') this.openShop('buy');
      else if (npc === 'carpenter') this.openShop('furniture');
    });

    document.getElementById('btn-gift-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elGiftModal.addEventListener('click', (e) => {
      if (e.target === this.elGiftModal) this.closeAllModals(false);
    });

    document.getElementById('btn-restore-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elRestorationModal.addEventListener('click', (e) => {
      if (e.target === this.elRestorationModal) this.closeAllModals(false);
    });

    document.getElementById('btn-celebrate-ok')!.addEventListener('click', () => this.closeAllModals(false));

    // Settings Modal triggers & controls
    document.getElementById('btn-settings')!.addEventListener('click', () => {
      if (this.settingsOpen) this.closeAllModals(false);
      else this.openSettings();
    });
    document.getElementById('btn-settings-close')!.addEventListener('click', () => this.closeAllModals(false));
    this.elSettingsModal.addEventListener('click', (e) => {
      if (e.target === this.elSettingsModal) this.closeAllModals(false);
    });

    document.querySelectorAll<HTMLButtonElement>('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.dataset.lang as Language;
        this.settings.update({ language: lang });
        this.audio.playSwitch();
      });
    });

    this.elVolumeSlider.addEventListener('input', () => {
      const val = Number(this.elVolumeSlider.value);
      this.settings.update({ sfxVolume: val, muted: val === 0 ? true : this.settings.get().muted });
    });
    this.elVolumeSlider.addEventListener('change', () => {
      this.audio.playClick();
    });

    this.elBgmSlider.addEventListener('input', () => {
      const val = Number(this.elBgmSlider.value);
      this.settings.update({ bgmVolume: val, muted: val > 0 ? false : this.settings.get().muted });
    });
    this.elBgmSlider.addEventListener('change', () => {
      this.audio.playClick();
    });

    this.elAmbientSlider.addEventListener('input', () => {
      const val = Number(this.elAmbientSlider.value);
      this.settings.update({ ambientVolume: val, muted: val > 0 ? false : this.settings.get().muted });
    });
    this.elAmbientSlider.addEventListener('change', () => {
      this.audio.playClick();
    });

    this.elMuteToggle.addEventListener('click', () => {
      const next = !this.settings.get().muted;
      this.settings.update({ muted: next });
      if (!next) this.audio.playClick();
    });

    this.elShadowsToggle.addEventListener('click', () => {
      this.settings.update({ shadows: !this.settings.get().shadows });
      this.audio.playSwitch();
    });

    this.elMinimapToggle.addEventListener('click', () => {
      this.settings.update({ showMinimap: !this.settings.get().showMinimap });
      this.audio.playSwitch();
    });

    this.elLabelsToggle.addEventListener('click', () => {
      this.settings.update({ showWorldLabels: !this.settings.get().showWorldLabels });
      this.audio.playSwitch();
    });

    document.getElementById('btn-save-now')!.addEventListener('click', () => {
      this.callbacks.onSaveNow();
      this.audio.playSuccess();
      this.showToast(t('settings.savedToast'));
    });

    document.getElementById('btn-reset-save')!.addEventListener('click', () => {
      this.audio.playClick();
      if (window.confirm(t('settings.resetConfirm'))) {
        this.closeAllModals(true);
        this.callbacks.onResetSave();
      }
    });

    // Top HUD quick mute stays two-way synced with SettingsManager
    this.elMute.addEventListener('click', () => {
      const next = !this.settings.get().muted;
      this.settings.update({ muted: next });
      if (!next) this.audio.playClick();
    });

    this.elMinimapWrap.addEventListener('click', (e) => {
      const rect = this.elMinimapCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const worldX = (nx - 0.5) * 124;
      const worldZ = (ny - 0.5) * 124;
      let best: RegionId = 'farm';
      let bestD = Infinity;
      for (const r of Object.values(REGIONS)) {
        const d = Math.hypot(worldX - r.center.x, worldZ - r.center.z);
        if (d < bestD) {
          bestD = d;
          best = r.id;
        }
      }
      this.callbacks.onFastTravel?.(best);
    });

    document.getElementById('btn-sleep')!.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onSleep();
    });

    document.getElementById('btn-time-skip')?.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onFastForwardTime?.();
    });

    this.elWeatherToggle.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onToggleWeather?.();
    });

    this.elWeatherBadge.addEventListener('click', () => {
      this.audio.playClick();
      this.showTomorrowForecastToast();
    });

    this.elTabBuy.addEventListener('click', () => {
      this.activeShopTab = 'buy';
      this.audio.playSwitch();
      this.renderShop();
    });

    this.elTabSell.addEventListener('click', () => {
      this.activeShopTab = 'sell';
      this.audio.playSwitch();
      this.renderShop();
    });

    this.elTabFurniture.addEventListener('click', () => {
      this.activeShopTab = 'furniture';
      this.audio.playSwitch();
      this.renderShop();
    });

    this.elBtnDecorate.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onToggleDecorateMode?.();
    });

    document.getElementById('btn-indoor-catalog')?.addEventListener('click', () => {
      this.openShop('furniture');
    });

    document.getElementById('btn-decorate-shop')?.addEventListener('click', () => {
      this.openShop('furniture');
    });

    this.elTabCraftUpgrade.addEventListener('click', () => {
      this.activeCraftTab = 'upgrade';
      this.audio.playSwitch();
      this.renderCraftModal();
    });

    this.elTabCraftFacility.addEventListener('click', () => {
      this.activeCraftTab = 'facility';
      this.audio.playSwitch();
      this.renderCraftModal();
    });

    this.elBtnSellAll.addEventListener('click', () => {
      const { totalEarned, totalCount } = this.economy.sellAllCrops();
      if (totalCount > 0) {
        this.audio.playSuccess();
        this.showToast(t('toast.sellAll', { count: totalCount, earned: totalEarned }));
      } else {
        this.audio.playError();
        this.showToast(t('toast.sellEmpty'));
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.isModalOpen()) {
          this.closeAllModals(false);
        } else if (this.isIndoors && this.decorateMode) {
          this.callbacks.onToggleDecorateMode?.();
        } else {
          this.openSettings();
        }
        return;
      }
      if (this.fishingOpen && e.code === 'Space') {
        e.preventDefault();
        this.resolveFishingAttempt();
        return;
      }
      if (e.code === 'KeyB') {
        e.preventDefault();
        if (this.isIndoors && !this.isModalOpen()) {
          this.callbacks.onToggleDecorateMode?.();
        } else if (this.bagOpen) {
          this.closeAllModals(false);
        } else if (!this.isModalOpen()) {
          this.openBag();
        }
        return;
      }
      if (e.code === 'KeyK') {
        e.preventDefault();
        if (this.almanacOpen) {
          this.closeAllModals(false);
        } else if (!this.isModalOpen()) {
          this.openAlmanac();
        }
        return;
      }
      if (this.isModalOpen()) return;

      let idx = -1;
      if (e.key >= '1' && e.key <= '9') idx = Number(e.key) - 1;
      else if (e.key === '0') idx = 9;
      else if (e.key === '[') idx = 10;
      else if (e.key === ']') idx = 11;
      else if (e.key === '-') idx = 12;
      else if (e.key === '=') idx = 13;
      if (idx >= 0 && idx < HOTBAR_SLOTS.length) {
        const target = HOTBAR_SLOTS[idx];
        if (!target.cropId || this.economy.isCropUnlocked(target.cropId) || this.economy.getSeedCount(target.cropId) > 0) {
          this.setActiveSlot(target.id);
        }
      }
    });
  }

  private renderHotbar(): void {
    this.elHotbar.innerHTML = '';
    for (const slot of HOTBAR_SLOTS) {
      // Hide Stage-1 locked seeds (watermelon/corn) until unlocked or owned
      if (
        slot.cropId &&
        !this.economy.isCropUnlocked(slot.cropId) &&
        this.economy.getSeedCount(slot.cropId) <= 0
      ) {
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hotbar-slot';

      const isUpgraded =
        slot.toolUpgradeKey !== undefined &&
        this.economy.getToolLevel(slot.toolUpgradeKey) >= 2;

      if (isUpgraded) btn.classList.add('upgraded');
      if (slot.id === this.activeSlot) btn.classList.add('active');

      let badgeHtml = '';
      if (slot.cropId) {
        const count = this.economy.getSeedCount(slot.cropId);
        badgeHtml = `<span class="slot-badge">${count}</span>`;
        if (count <= 0) btn.classList.add('empty-stock');
      } else if (slot.sprinklerKind) {
        const count = this.economy.getSprinklerCount(slot.sprinklerKind);
        badgeHtml = `<span class="slot-badge">${count}</span>`;
        if (count <= 0) btn.classList.add('empty-stock');
      } else if (isUpgraded) {
        badgeHtml = `<span class="slot-badge lv2-badge">Lv.2</span>`;
      }

      const label = t(slot.labelKey);
      const resolvedImg = isUpgraded && slot.upgradedImgSrc ? slot.upgradedImgSrc : slot.imgSrc;
      const iconHtml = resolvedImg
        ? `<img class="slot-icon-img" src="${resolvedImg}" alt="${label}" />`
        : `<span class="slot-icon-emoji">${slot.emoji ?? ''}</span>`;

      btn.title = `${slot.key}: ${label}`;
      btn.innerHTML = `
        <span class="slot-key">${slot.key}</span>
        ${badgeHtml}
        ${iconHtml}
        <span class="slot-name">${label}</span>
      `;
      btn.addEventListener('click', () => this.setActiveSlot(slot.id));
      this.elHotbar.appendChild(btn);
    }
  }

  private renderShop(): void {
    this.elTabBuy.classList.toggle('active', this.activeShopTab === 'buy');
    this.elTabSell.classList.toggle('active', this.activeShopTab === 'sell');
    this.elTabFurniture.classList.toggle('active', this.activeShopTab === 'furniture');
    this.elBuyPanel.classList.toggle('hidden', this.activeShopTab !== 'buy');
    this.elSellPanel.classList.toggle('hidden', this.activeShopTab !== 'sell');
    this.elFurniturePanel.classList.toggle('hidden', this.activeShopTab !== 'furniture');

    const s = this.economy.getState();
    const gold = s.gold;

    // Buy Seeds tab
    this.elBuyList.innerHTML = '';
    for (const cropId of CROP_ORDER) {
      const cfg = CROPS[cropId];
      const cropName = getCropName(cropId);
      const unlocked = this.economy.isCropUnlocked(cropId);
      const ownedSeeds = this.economy.getSeedCount(cropId);
      const seedPrice = this.economy.getSeedPrice(cropId);
      const sellPrice = this.economy.getCropSellPrice(cropId);
      const canBuy1 = unlocked && gold >= seedPrice;
      const canBuy5 = unlocked && gold >= seedPrice * 5;

      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <div class="shop-card-top">
          <div class="shop-item-icon">${cfg.icon}</div>
          <div class="shop-item-info">
            <div class="shop-item-name">${t('shop.seedTitle', { name: cropName })}</div>
            <div class="shop-item-meta">${
              unlocked
                ? t('shop.seedMeta', { days: cfg.daysToMature, price: seedPrice, sell: sellPrice })
                : t('restore.lockedSeedHint')
            }</div>
          </div>
        </div>
        <div class="shop-card-actions">
          <span class="stock-tag">${t('shop.ownedSeeds', { count: ownedSeeds })}</span>
          <div class="btn-group">
            <button type="button" class="action-btn primary-btn" data-buy="1" ${canBuy1 ? '' : 'disabled'}>${t('shop.buy1', { cost: seedPrice })}</button>
            <button type="button" class="action-btn gold-btn" data-buy="5" ${canBuy5 ? '' : 'disabled'}>${t('shop.buy5', { cost: seedPrice * 5 })}</button>
          </div>
        </div>
      `;
      card.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qty = Number(btn.dataset.buy);
          const res = this.economy.buySeed(cropId, qty);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.buySeed', { qty, name: cropName, cost: res.cost }));
          } else {
            this.audio.playError();
            this.showToast(t('toast.noGold'));
          }
        });
      });
      this.elBuyList.appendChild(card);
    }

    // Sell Goods tab
    const totalSell = this.economy.getTotalSellValue();
    this.elSellSummary.textContent = t('shop.sellSummary', { total: totalSell });
    this.elBtnSellAll.disabled = totalSell <= 0;

    this.elSellList.innerHTML = '';
    let hasAny = false;

    const appendSellCard = (
      iconHtml: string,
      nameHtml: string,
      unitPrice: number,
      count: number,
      onSellOne: () => void,
      onSellAll: () => void,
      isGold = false
    ) => {
      hasAny = true;
      const card = document.createElement('div');
      card.className = `shop-card ${isGold ? 'gold-star-card' : ''}`;
      card.innerHTML = `
        ${isGold ? `<span class="gold-star-badge">${t('gold.badge')}</span>` : ''}
        <div class="shop-card-top">
          <div class="shop-item-icon">${iconHtml}</div>
          <div class="shop-item-info">
            <div class="shop-item-name">${nameHtml}</div>
            <div class="shop-item-meta">${t('shop.unitMeta', { price: unitPrice, total: unitPrice * count })}</div>
          </div>
        </div>
        <div class="shop-card-actions">
          <span class="stock-tag">${t('shop.bagCount', { count })}</span>
          <div class="btn-group">
            <button type="button" class="action-btn" data-sell="1">${t('shop.sell1')}</button>
            <button type="button" class="action-btn gold-btn" data-sell="all">${t('shop.sellAllItem')}</button>
          </div>
        </div>
      `;
      card.querySelector('[data-sell="1"]')?.addEventListener('click', onSellOne);
      card.querySelector('[data-sell="all"]')?.addEventListener('click', onSellAll);
      this.elSellList.appendChild(card);
    };

    // Gold Star Quality items (1.5x value, shown prominently first!)
    for (const [rawKey, count] of Object.entries(s.goldInventory)) {
      if (count <= 0) continue;
      const key = rawKey as ItemKey;
      const meta = getItemMeta(key);
      if (meta.sellPrice <= 0) continue;
      const goldUnitPrice = EconomySystem.getGoldSellPrice(meta.sellPrice);
      const iconHtml = key in DISHES ? this.renderDishIconHtml(key as DishId) : meta.icon;
      const goldDisplayName = `${t('gold.prefix')} ${meta.name}`;
      appendSellCard(
        iconHtml,
        `${goldDisplayName} <small style="color:#b77706;font-weight:800">${t('gold.sellTag')}</small>`,
        goldUnitPrice,
        count,
        () => {
          const res = this.economy.sellGoldItem(key, 1);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: 1, name: goldDisplayName, earned: res.earned }));
          }
        },
        () => {
          const res = this.economy.sellGoldItem(key, count);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: res.sold, name: goldDisplayName, earned: res.earned }));
          }
        },
        true
      );
    }

    if (s.maltDrinks > 0) {
      const count = s.maltDrinks;
      const name = t('item.malt');
      appendSellCard(
        '🍺',
        `${name} <small style="color:#b77706;font-weight:700">${t('shop.tagBrew')}</small>`,
        MALT_DRINK_SELL_PRICE,
        count,
        () => {
          const res = this.economy.sellMaltDrink(1);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: 1, name, earned: res.earned }));
          }
        },
        () => {
          const res = this.economy.sellMaltDrink(count);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: res.sold, name, earned: res.earned }));
          }
        }
      );
    }

    for (const dishId of DISH_ORDER) {
      const count = s.dishes[dishId] ?? 0;
      if (count <= 0) continue;
      const name = getDishName(dishId);
      appendSellCard(
        this.renderDishIconHtml(dishId),
        `${name} <small style="color:#c1591f;font-weight:700">${t('shop.tagDish')}</small>`,
        this.economy.getDishSellPrice(dishId),
        count,
        () => {
          const res = this.economy.sellDish(dishId, 1);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: 1, name, earned: res.earned }));
          }
        },
        () => {
          const res = this.economy.sellDish(dishId, count);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: res.sold, name, earned: res.earned }));
          }
        }
      );
    }

    for (const pid of ['egg', 'milk'] as ProduceId[]) {
      const count = s.produce[pid] ?? 0;
      if (count <= 0) continue;
      const meta = PRODUCE[pid];
      const name = t(`item.${pid}` as TranslationKey);
      appendSellCard(
        meta.icon,
        `${name} <small style="color:#6c7d47;font-weight:700">${t('shop.tagProduce')}</small>`,
        meta.sellPrice,
        count,
        () => {
          const res = this.economy.sellProduce(pid, 1);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: 1, name, earned: res.earned }));
          }
        },
        () => {
          const res = this.economy.sellProduce(pid, count);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: res.sold, name, earned: res.earned }));
          }
        }
      );
    }

    for (const wid of WILD_ITEM_ORDER) {
      const count = s.wild[wid] ?? 0;
      if (count <= 0) continue;
      const meta = WILD_ITEMS[wid];
      const name = t(`item.${wid}` as TranslationKey);
      appendSellCard(
        meta.icon,
        `${name} <small style="color:#2b7c9e;font-weight:700">${t('shop.tagWild')}</small>`,
        meta.sellPrice,
        count,
        () => {
          const res = this.economy.sellWildItem(wid, 1);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: 1, name, earned: res.earned }));
          }
        },
        () => {
          const res = this.economy.sellWildItem(wid, count);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: res.sold, name, earned: res.earned }));
          }
        }
      );
    }

    for (const cropId of CROP_ORDER) {
      const count = this.economy.getHarvestedCount(cropId);
      if (count <= 0) continue;
      const cfg = CROPS[cropId];
      const name = getCropName(cropId);
      appendSellCard(
        cfg.icon,
        name,
        this.economy.getCropSellPrice(cropId),
        count,
        () => {
          const res = this.economy.sellCrop(cropId, 1);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: 1, name, earned: res.earned }));
          }
        },
        () => {
          const res = this.economy.sellCrop(cropId, count);
          if (res.ok) {
            this.audio.playSuccess();
            this.showToast(t('toast.sellItem', { count: res.sold, name, earned: res.earned }));
          }
        }
      );
    }

    if (!hasAny) {
      const empty = document.createElement('div');
      empty.className = 'empty-sell-note';
      empty.textContent = t('shop.sellEmpty');
      this.elSellList.appendChild(empty);
    }

    // Furniture Catalog tab
    const cozyScore = this.economy.getCozyScore();
    this.elFurnitureCozySummary.textContent = t('shop.furnSummary', {
      cozy: cozyScore,
      max: 100 + cozyScore,
    });
    this.elFurnitureList.innerHTML = '';
    for (const fid of FURNITURE_CATALOG_ORDER) {
      const cfg = FURNITURE[fid];
      const name = getFurnitureName(fid);
      const owned = this.economy.getFurnitureOwnedCount(fid);
      const price = this.economy.getFurniturePrice(fid);
      const canBuy = gold >= price;

      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <div class="shop-card-top">
          <div class="shop-item-icon"><img class="furniture-icon-img" src="${cfg.iconUrl}" alt="${name}" /></div>
          <div class="shop-item-info">
            <div class="shop-item-name">${name}</div>
            <div class="shop-item-meta">${t('shop.furnMeta', { cozy: cfg.cozy, w: cfg.sizeX, d: cfg.sizeZ, price })}</div>
          </div>
        </div>
        <div class="shop-card-actions">
          <span class="stock-tag">${t('shop.furnOwned', { count: owned })}</span>
          <button type="button" class="action-btn primary-btn" data-buy-furn="${fid}" ${canBuy ? '' : 'disabled'}>${t('shop.buyFurn', { price })}</button>
        </div>
      `;
      card.querySelector('[data-buy-furn]')?.addEventListener('click', () => {
        const res = this.economy.buyFurniture(fid);
        if (res.ok) {
          this.audio.playSuccess();
          this.showToast(t('toast.buyFurn', { name }));
        } else {
          this.audio.playError();
          this.showToast(t('toast.noGold'));
        }
      });
      this.elFurnitureList.appendChild(card);
    }
  }

  private renderDecorateBar(): void {
    const inv = this.economy.getState().furnitureInventory;
    const entries = (Object.entries(inv) as Array<[FurnitureId, number]>).filter(
      ([id, count]) => count > 0 && id in FURNITURE
    );

    this.elDecorateSlots.innerHTML = '';
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'decorate-empty';
      empty.textContent = t('indoor.bagEmpty');
      this.elDecorateSlots.appendChild(empty);
      return;
    }

    for (const [fid, count] of entries) {
      const cfg = FURNITURE[fid];
      const name = getFurnitureName(fid);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `decorate-slot ${this.selectedDecorateId === fid ? 'active' : ''}`;
      btn.innerHTML = `
        <span class="slot-badge">${count}</span>
        <img src="${cfg.iconUrl}" alt="${name}" />
        <span class="slot-name">${name}</span>
      `;
      btn.addEventListener('click', () => {
        this.audio.playSwitch();
        const next = this.selectedDecorateId === fid ? null : fid;
        this.selectedDecorateId = next;
        this.renderDecorateBar();
        this.callbacks.onSelectDecorateFurniture?.(next);
      });
      this.elDecorateSlots.appendChild(btn);
    }
  }

  private renderCraftModal(): void {
    this.elTabCraftUpgrade.classList.toggle('active', this.activeCraftTab === 'upgrade');
    this.elTabCraftFacility.classList.toggle('active', this.activeCraftTab === 'facility');
    this.elCraftUpgradePanel.classList.toggle('hidden', this.activeCraftTab !== 'upgrade');
    this.elCraftFacilityPanel.classList.toggle('hidden', this.activeCraftTab !== 'facility');

    const s = this.economy.getState();

    const renderList = (container: HTMLElement, category: 'upgrade' | 'facility') => {
      container.innerHTML = '';
      for (const recipe of RECIPES.filter((r) => r.category === category)) {
        const done = this.economy.isRecipeCompleted(recipe.id);
        const affordable = !done && this.economy.canAfford(recipe.cost);
        const name = getRecipeName(recipe.id);
        const effect = getRecipeEffect(recipe.id);

        const iconInner = recipe.iconImg
          ? `<img src="${recipe.iconImg}" alt="${name}" />`
          : `<span>${recipe.iconEmoji ?? '🔨'}</span>`;

        const chips: string[] = [];
        if (recipe.cost.wood > 0) {
          chips.push(
            `<span class="cost-chip ${s.wood < recipe.cost.wood ? 'missing' : ''}">🪵 ${s.wood}/${recipe.cost.wood}</span>`
          );
        }
        if (recipe.cost.stone > 0) {
          chips.push(
            `<span class="cost-chip ${s.stone < recipe.cost.stone ? 'missing' : ''}">🪨 ${s.stone}/${recipe.cost.stone}</span>`
          );
        }
        if (recipe.cost.gold > 0) {
          chips.push(
            `<span class="cost-chip ${s.gold < recipe.cost.gold ? 'missing' : ''}">🪙 ${recipe.cost.gold}G</span>`
          );
        }

        const isRepeatable = Boolean(recipe.repeatable);
        const ownedSprinkler = recipe.sprinklerKind
          ? this.economy.getSprinklerCount(recipe.sprinklerKind)
          : 0;
        const statusTag = done
          ? `<span class="done-tag">${category === 'upgrade' ? t('craft.doneUpgrade') : t('craft.doneFacility')}</span>`
          : isRepeatable
            ? `<span class="stock-tag">${t('craft.ownedCount', { count: ownedSprinkler })}</span>`
            : `<span class="stock-tag">${affordable ? t('craft.ready') : t('craft.missing')}</span>`;
        const btnLabel = done
          ? t('craft.btnDone')
          : isRepeatable
            ? t('craft.btnCraftMore')
            : category === 'upgrade'
              ? t('craft.btnUpgrade')
              : t('craft.btnBuild');

        const card = document.createElement('div');
        card.className = `shop-card ${done ? 'completed-card' : ''}`;
        card.innerHTML = `
          <div class="shop-card-top">
            <div class="shop-item-icon">${iconInner}</div>
            <div class="shop-item-info">
              <div class="shop-item-name">${name}</div>
              <div class="shop-item-meta">${effect}</div>
            </div>
          </div>
          <div class="cost-chips">${chips.join('')}</div>
          <div class="shop-card-actions">
            ${statusTag}
            <button type="button" class="action-btn ${affordable ? 'primary-btn' : ''}" data-craft="${recipe.id}" ${
              done || !affordable ? 'disabled' : ''
            }>
              ${btnLabel}
            </button>
          </div>
        `;

        card.querySelector<HTMLButtonElement>('[data-craft]')?.addEventListener('click', () => {
          this.callbacks.onCraftRecipe(recipe.id);
        });
        container.appendChild(card);
      }
    };

    renderList(this.elCraftUpgradeList, 'upgrade');
    renderList(this.elCraftFacilityList, 'facility');
  }

  private renderCookModal(): void {
    this.elCookList.innerHTML = '';
    const s = this.economy.getState();

    for (const dishId of DISH_ORDER) {
      const cfg = DISHES[dishId];
      const name = getDishName(dishId);
      const canCook = this.economy.hasItems(cfg.ingredients);
      const owned = s.dishes[dishId] ?? 0;

      const chips = (Object.keys(cfg.ingredients) as ItemKey[]).map((key) => {
        const need = cfg.ingredients[key] ?? 0;
        const have = this.economy.getItemCount(key);
        const meta = getItemMeta(key);
        return `<span class="cost-chip ${have < need ? 'missing' : ''}">${meta.icon} ${meta.name} ${have}/${need}</span>`;
      });

      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <div class="shop-card-top">
          <div class="shop-item-icon">${this.renderDishIconHtml(dishId)}</div>
          <div class="shop-item-info">
            <div class="shop-item-name">${name}</div>
            <div class="shop-item-meta">${t('cook.meta', { stamina: cfg.staminaRestore, price: cfg.sellPrice })}</div>
          </div>
        </div>
        <div class="cost-chips">${chips.join('')}</div>
        <div class="shop-card-actions">
          <span class="stock-tag">${t('cook.owned', { count: owned })}</span>
          <div class="btn-group">
            ${owned > 0 ? `<button type="button" class="action-btn gold-btn" data-eat="${dishId}">${t('cook.eat')}</button>` : ''}
            <button type="button" class="action-btn ${canCook ? 'primary-btn' : ''}" data-cook="${dishId}" ${canCook ? '' : 'disabled'}>${t('cook.cook')}</button>
          </div>
        </div>
      `;
      card.querySelector('[data-cook]')?.addEventListener('click', () => this.callbacks.onCookDish(dishId));
      card.querySelector('[data-eat]')?.addEventListener('click', () => this.callbacks.onEatDish(dishId));
      this.elCookList.appendChild(card);
    }
  }

  private renderOrdersModal(): void {
    this.elTabMailboxOrders.classList.toggle('active', this.activeMailboxTab === 'orders');
    this.elTabMailboxLetters.classList.toggle('active', this.activeMailboxTab === 'letters');
    this.elMailboxOrdersPanel.classList.toggle('hidden', this.activeMailboxTab !== 'orders');
    this.elMailboxLettersPanel.classList.toggle('hidden', this.activeMailboxTab !== 'letters');

    const unreadLetters = this.economy.getUnreadLetterCount();
    this.elTabLettersBadge.textContent = String(unreadLetters);
    this.elTabLettersBadge.classList.toggle('hidden', unreadLetters <= 0);

    // 1. Daily Orders list
    this.elOrdersList.innerHTML = '';
    const orders = this.economy.getState().orders;

    for (const order of orders) {
      const tpl = ORDER_TEMPLATES.find((o) => o.id === order.templateId);
      if (!tpl) continue;
      const ready = !order.completed && this.economy.hasItems(tpl.items);
      const reward = this.economy.getOrderReward(tpl.reward);

      const chips = (Object.keys(tpl.items) as ItemKey[]).map((key) => {
        const need = tpl.items[key] ?? 0;
        const have = this.economy.getItemCount(key);
        const meta = getItemMeta(key);
        return `<span class="cost-chip ${have < need ? 'missing' : ''}">${meta.icon} ${meta.name} ${have}/${need}</span>`;
      });

      const card = document.createElement('div');
      card.className = `order-card ${order.completed ? 'completed-card' : ''}`;
      card.innerHTML = `
        <div class="order-header">
          <div class="order-npc">
            <div class="order-npc-icon">${tpl.npcIcon}</div>
            <div>
              <div class="order-npc-name">${getOrderNpcName(tpl.id)}</div>
              <div class="order-quote">“${getOrderTitleText(tpl.id)}”</div>
            </div>
          </div>
          <div class="order-reward-pill">${t('orders.reward', { reward })}</div>
        </div>
        <div class="cost-chips">${chips.join('')}</div>
        <div class="shop-card-actions">
          ${
            order.completed
              ? `<span class="done-tag">${t('orders.done')}</span>`
              : `<span class="stock-tag">${ready ? t('orders.ready') : t('orders.missing')}</span>`
          }
          <button type="button" class="action-btn ${ready ? 'primary-btn' : ''}" data-order="${order.id}" ${
            order.completed || !ready ? 'disabled' : ''
          }>
            ${order.completed ? t('orders.btnDone') : t('orders.btnSubmit')}
          </button>
        </div>
      `;
      card.querySelector('[data-order]')?.addEventListener('click', () => {
        this.callbacks.onSubmitOrder(order.id);
      });
      this.elOrdersList.appendChild(card);
    }

    // 2. Villager Letters list
    this.elLettersList.innerHTML = '';
    const letters = this.economy.getState().letters;
    if (letters.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-sell-note';
      empty.textContent = t('letters.empty');
      this.elLettersList.appendChild(empty);
      return;
    }

    for (const letter of letters) {
      const npc = NPCS[letter.npcId];
      const npcName = t(npc.nameKey);
      const titleKey = `letters.${letter.npcId}${letter.milestone}.title` as TranslationKey;
      const bodyKey = `letters.${letter.npcId}${letter.milestone}.body` as TranslationKey;
      const rewardKey = `letters.${letter.npcId}${letter.milestone}.reward` as TranslationKey;

      const card = document.createElement('div');
      card.className = `letter-card ${letter.claimed ? '' : 'unread'}`;
      card.innerHTML = `
        <div class="order-header">
          <div class="order-npc">
            <div class="order-npc-icon">${npc.icon}</div>
            <div>
              <div class="order-npc-name">${t(titleKey)}</div>
              <div class="order-quote">${t('letters.from', { name: npcName })}</div>
            </div>
          </div>
          <div class="order-reward-pill">🎁 ${t(rewardKey)}</div>
        </div>
        <p class="letter-body">${t(bodyKey)}</p>
        <div class="shop-card-actions">
          <span class="${letter.claimed ? 'done-tag' : 'stock-tag'}">${letter.claimed ? t('letters.claimedTag') : '✉️'}</span>
          <button type="button" class="action-btn ${letter.claimed ? '' : 'gold-btn'}" data-claim-letter="${letter.id}" ${
            letter.claimed ? 'disabled' : ''
          }>${letter.claimed ? t('letters.claimedTag') : t('letters.claimBtn')}</button>
        </div>
      `;
      card.querySelector('[data-claim-letter]')?.addEventListener('click', () => {
        this.callbacks.onClaimLetter?.(letter.id);
      });
      this.elLettersList.appendChild(card);
    }
  }

  private renderGiftPicker(): void {
    if (!this.activeNpcId) return;
    const npcId = this.activeNpcId;
    const cfg = NPCS[npcId];
    const entry = this.economy.getNpcEntry(npcId);
    this.elGiftTitle.textContent = t('npc.giftTitle', { name: t(cfg.nameKey) });
    this.elGiftList.innerHTML = '';

    const giftableKeys: ItemKey[] = [
      ...DISH_ORDER,
      ...CROP_ORDER,
      ...WILD_ITEM_ORDER,
      'egg',
      'milk',
      'malt',
    ];

    let hasAny = false;
    const addGiftCard = (key: ItemKey, count: number, isGold: boolean) => {
      hasAny = true;
      const meta = getItemMeta(key);
      const isKnownLoved = entry.knownLoved.includes(key);
      const iconHtml = key in DISHES ? this.renderDishIconHtml(key as DishId) : meta.icon;
      const card = document.createElement('div');
      card.className = `shop-card ${isGold ? 'gold-star-card' : ''}`;
      card.innerHTML = `
        ${isGold ? `<span class="gold-star-badge">${t('gold.badge')}</span>` : ''}
        <div class="shop-card-top">
          <div class="shop-item-icon">${iconHtml}</div>
          <div class="shop-item-info">
            <div class="shop-item-name">${isGold ? `${t('gold.prefix')} ` : ''}${meta.name} ${isKnownLoved ? `<small style="color:#d6336c">${t('npc.giftLovedTag')}</small>` : ''}</div>
            <div class="shop-item-meta">${t('shop.bagCount', { count })}</div>
          </div>
        </div>
        <div class="shop-card-actions">
          <span class="stock-tag">×${count}</span>
          <button type="button" class="action-btn ${isKnownLoved || isGold ? 'gold-btn' : 'primary-btn'}" data-send-gift="1">${t('npc.giftSendBtn')}</button>
        </div>
      `;
      card.querySelector('[data-send-gift]')?.addEventListener('click', () => {
        this.callbacks.onGiveGift?.(npcId, key, isGold);
      });
      this.elGiftList.appendChild(card);
    };

    for (const k of giftableKeys) {
      const goldCnt = this.economy.getGoldItemCount(k);
      if (goldCnt > 0) addGiftCard(k, goldCnt, true);
      const normCnt = this.economy.getNormalItemCount(k);
      if (normCnt > 0) addGiftCard(k, normCnt, false);
    }

    if (!hasAny) {
      const empty = document.createElement('div');
      empty.className = 'empty-sell-note';
      empty.textContent = t('npc.giftEmpty');
      this.elGiftList.appendChild(empty);
    }
  }

  private renderRestorationModal(): void {
    const s = this.economy.getState();
    const stage = s.restoration.stage;
    this.elRestoreStageBadge.textContent = t('restore.stageBadge', { cur: stage });
    this.elRestoreContent.innerHTML = '';

    if (stage >= 3) {
      this.elRestoreContent.innerHTML = `
        <div class="restore-stage-card" style="text-align:center; padding: 24px 16px;">
          <div style="font-size: 40px; margin-bottom: 8px;">🏆</div>
          <div class="restore-stage-title">${t('restore.allDoneTitle')}</div>
          <div class="restore-stage-desc">${t('restore.allDoneSub')}</div>
          <div class="restore-reward-pill" style="margin-top: 10px;">
            ✓ ${t('restore.stage1.reward')}<br/>
            ✓ ${t('restore.stage2.reward')}<br/>
            ✓ ${t('restore.stage3.reward')}
          </div>
        </div>
      `;
      return;
    }

    const nextStage = (stage + 1) as 1 | 2 | 3;
    const def = getRestorationStageDef(nextStage);
    const totalNeeded = def.requirements.reduce((acc, r) => acc + r.amount, 0);
    const totalDonated = def.requirements.reduce(
      (acc, r) => acc + Math.min(r.amount, s.restoration.donations[r.id] ?? 0),
      0
    );
    const pct = totalNeeded > 0 ? Math.floor((totalDonated / totalNeeded) * 100) : 0;

    const headerCard = document.createElement('div');
    headerCard.className = 'restore-stage-card';
    headerCard.innerHTML = `
      <div class="restore-stage-title">${t(def.titleKey)}</div>
      <div class="restore-stage-desc">${t(def.descKey)}</div>
      <div class="almanac-progress-track" style="margin-bottom: 10px;">
        <div class="almanac-progress-fill" style="width: ${pct}%"></div>
      </div>
      <div class="restore-reward-pill">🎁 ${t(def.rewardKey)}</div>
    `;
    this.elRestoreContent.appendChild(headerCard);

    const list = document.createElement('div');
    list.className = 'restore-req-list';
    for (const req of def.requirements) {
      const donated = Math.min(req.amount, s.restoration.donations[req.id] ?? 0);
      const done = donated >= req.amount;
      let label = '';
      let have = 0;
      if (req.kind === 'gold') {
        label = t('restore.goldItem');
        have = s.gold;
      } else if (req.kind === 'any_gold_star') {
        label = t('restore.anyGoldStar');
        have = this.economy.getTotalGoldStarCount();
      } else if (req.itemKey) {
        const meta = getItemMeta(req.itemKey);
        label = `${meta.icon} ${meta.name}`;
        have = this.economy.getItemCount(req.itemKey);
      }

      const row = document.createElement('div');
      row.className = `restore-req-row ${done ? 'done' : ''}`;
      row.innerHTML = `
        <div>
          <strong>${label}</strong>
          <div class="shop-item-meta">${donated} / ${req.amount} (${t('shop.bagCount', { count: have })})</div>
        </div>
        ${
          done
            ? `<span class="done-tag">${t('restore.donatedTag')}</span>`
            : `<button type="button" class="action-btn ${have > 0 ? 'primary-btn' : ''}" data-donate="${req.id}" ${
                have <= 0 ? 'disabled' : ''
              }>${t('restore.donateBtn')}</button>`
        }
      `;
      row.querySelector('[data-donate]')?.addEventListener('click', () => {
        this.callbacks.onDonateRestoration?.(req.id);
      });
      list.appendChild(row);
    }
    this.elRestoreContent.appendChild(list);
  }

  private renderBagModal(): void {
    const s = this.economy.getState();
    this.elBagDishes.innerHTML = '';
    let hasDish = false;

    for (const dishId of DISH_ORDER) {
      const cfg = DISHES[dishId];
      const name = getDishName(dishId);

      // Gold Star Dish Card (+30% Stamina Restore!)
      const goldCount = this.economy.getGoldItemCount(dishId);
      if (goldCount > 0) {
        hasDish = true;
        const goldRestore = EconomySystem.getGoldStaminaRestore(cfg.staminaRestore);
        const goldPrice = EconomySystem.getGoldSellPrice(cfg.sellPrice);
        const card = document.createElement('div');
        card.className = 'shop-card gold-star-card';
        card.innerHTML = `
          <span class="gold-star-badge">${t('gold.badge')}</span>
          <div class="shop-card-top">
            <div class="shop-item-icon">${this.renderDishIconHtml(dishId)}</div>
            <div class="shop-item-info">
              <div class="shop-item-name">${t('gold.prefix')} ${name} × ${goldCount}</div>
              <div class="shop-item-meta">${t('bag.dishMeta', { stamina: goldRestore, price: goldPrice })}</div>
            </div>
          </div>
          <div class="shop-card-actions">
            <span class="stock-tag">${t('bag.curStamina', { cur: s.stamina, max: s.maxStamina })}</span>
            <button type="button" class="action-btn gold-btn" data-bag-eat-gold="${dishId}">${t('bag.eatBtn', { stamina: goldRestore })}</button>
          </div>
        `;
        card.querySelector('[data-bag-eat-gold]')?.addEventListener('click', () => {
          this.callbacks.onEatDish(dishId, true);
        });
        this.elBagDishes.appendChild(card);
      }

      const count = s.dishes[dishId] ?? 0;
      if (count <= 0) continue;
      hasDish = true;

      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <div class="shop-card-top">
          <div class="shop-item-icon">${this.renderDishIconHtml(dishId)}</div>
          <div class="shop-item-info">
            <div class="shop-item-name">${name} × ${count}</div>
            <div class="shop-item-meta">${t('bag.dishMeta', { stamina: cfg.staminaRestore, price: cfg.sellPrice })}</div>
          </div>
        </div>
        <div class="shop-card-actions">
          <span class="stock-tag">${t('bag.curStamina', { cur: s.stamina, max: s.maxStamina })}</span>
          <button type="button" class="action-btn primary-btn" data-bag-eat="${dishId}">${t('bag.eatBtn', { stamina: cfg.staminaRestore })}</button>
        </div>
      `;
      card.querySelector('[data-bag-eat]')?.addEventListener('click', () => {
        this.callbacks.onEatDish(dishId, false);
      });
      this.elBagDishes.appendChild(card);
    }

    if (!hasDish) {
      const empty = document.createElement('div');
      empty.className = 'empty-sell-note';
      empty.textContent = t('bag.noDishes');
      this.elBagDishes.appendChild(empty);
    }

    this.elBagItems.innerHTML = '';
    const keys: ItemKey[] = [
      ...CROP_ORDER,
      'egg',
      'milk',
      ...WILD_ITEM_ORDER,
      'malt',
      'wood',
      'stone',
    ];
    let hasItem = false;
    for (const k of keys) {
      const normalCnt = this.economy.getNormalItemCount(k);
      const goldCnt = this.economy.getGoldItemCount(k);
      const meta = getItemMeta(k);
      if (goldCnt > 0) {
        hasItem = true;
        const chip = document.createElement('div');
        chip.className = 'bag-item-chip gold-star-card';
        chip.innerHTML = `<span>★ ${meta.icon} ${meta.name}</span> <strong>×${goldCnt}</strong>`;
        this.elBagItems.appendChild(chip);
      }
      if (normalCnt > 0) {
        hasItem = true;
        const chip = document.createElement('div');
        chip.className = 'bag-item-chip';
        chip.innerHTML = `<span>${meta.icon} ${meta.name}</span> <strong>×${normalCnt}</strong>`;
        this.elBagItems.appendChild(chip);
      }
    }
    if (!hasItem) {
      const empty = document.createElement('div');
      empty.className = 'stock-tag';
      empty.textContent = t('bag.noItems');
      this.elBagItems.appendChild(empty);
    }
  }

  private renderAlmanacModal(): void {
    const s = this.economy.getState();
    const stats = this.economy.getAlmanacStats();

    this.elAlmanacProgressText.textContent = t('almanac.progress', {
      unlocked: stats.unlocked,
      total: stats.total,
      pct: stats.percent,
    });
    this.elAlmanacProgressFill.style.width = `${stats.percent}%`;
    this.elAlmanacGoldChance.textContent = t('almanac.goldChance', {
      pct: Math.round(this.economy.getGoldChance(false) * 100),
    });

    // Milestones row
    this.elAlmanacMilestones.innerHTML = '';
    for (const ms of ALMANAC_MILESTONES) {
      const claimed = s.almanac.claimedMilestones.includes(ms.percent);
      const claimable = !claimed && stats.percent >= ms.percent;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `milestone-btn ${claimed ? 'claimed' : claimable ? 'claimable' : ''}`;
      btn.disabled = !claimable;
      const labelKey = `almanac.ms${ms.percent}` as TranslationKey;
      const statusText = claimed
        ? `✓ ${t('almanac.msClaimed')}`
        : claimable
          ? t('almanac.msClaim')
          : t('almanac.msLocked');
      btn.innerHTML = `<span>${t(labelKey)}</span><strong>${statusText}</strong>`;
      if (claimable) {
        btn.addEventListener('click', () => {
          this.callbacks.onClaimAlmanacMilestone?.(ms.percent);
        });
      }
      this.elAlmanacMilestones.appendChild(btn);
    }

    // 5 Category Tabs with per-category counts
    this.elAlmanacTabs.innerHTML = '';
    for (const cat of ALMANAC_CATEGORIES) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `shop-tab ${this.activeAlmanacTab === cat ? 'active' : ''}`;
      const catStats = stats.byCategory[cat];
      tab.textContent = `${t(`almanac.tab.${cat}` as TranslationKey)} (${catStats.unlocked}/${catStats.total})`;
      tab.addEventListener('click', () => {
        this.activeAlmanacTab = cat;
        this.audio.playSwitch();
        this.renderAlmanacModal();
      });
      this.elAlmanacTabs.appendChild(tab);
    }

    // Cards grid for active category
    this.elAlmanacGrid.innerHTML = '';
    const entries = ALMANAC_ENTRIES.filter((e) => e.category === this.activeAlmanacTab);
    for (const entry of entries) {
      const rec = s.almanac.entries[entry.id];
      const unlocked = Boolean(rec && rec.count > 0);
      const hasGold = Boolean(rec?.hasGold);

      let name = '';
      let iconHtml = '';
      let basePrice = 0;

      if (entry.category === 'furniture') {
        const fid = entry.id as FurnitureId;
        const cfg = FURNITURE[fid];
        name = getFurnitureName(fid);
        iconHtml = `<img src="${cfg.iconUrl}" alt="${unlocked ? name : '?'}" />`;
        basePrice = cfg.price;
      } else if (entry.category === 'dishes') {
        const did = entry.id as DishId;
        name = getDishName(did);
        iconHtml = this.renderDishIconHtml(did);
        basePrice = DISHES[did].sellPrice;
      } else {
        const meta = getItemMeta(entry.id as ItemKey);
        name = meta.name;
        iconHtml = `<span>${meta.icon}</span>`;
        basePrice = meta.sellPrice;
      }

      const card = document.createElement('div');
      card.className = `almanac-card ${unlocked ? '' : 'locked'} ${hasGold ? 'gold-star-card' : ''}`;
      const priceText =
        basePrice > 0 ? t('almanac.basePrice', { price: basePrice }) : t('almanac.noPrice');
      card.innerHTML = `
        ${unlocked && hasGold ? `<span class="almanac-gold-medal" title="${t('almanac.goldObtained')}">★</span>` : ''}
        <div class="almanac-card-icon">${iconHtml}</div>
        <div class="almanac-card-name">${unlocked ? name : t('almanac.lockedName')}</div>
        <div class="almanac-card-meta">
          ${
            unlocked
              ? `${t('almanac.count', { count: rec!.count })}<br/>${priceText}`
              : t(entry.clueKey)
          }
        </div>
      `;
      this.elAlmanacGrid.appendChild(card);
    }
  }
}
