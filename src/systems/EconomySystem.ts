import { CROP_ORDER, CROPS, type CropId } from '../config/crops';
import { DISH_ORDER, DISHES, isDishId, type DishId } from '../config/cooking';
import {
  createStarterPlacedFurniture,
  FURNITURE,
  type FurnitureId,
  type PlacedFurnitureItem,
} from '../config/furniture';
import {
  isWildItemId,
  PRODUCE,
  WILD_ITEM_ORDER,
  WILD_ITEMS,
  type ItemKey,
  type ProduceId,
  type WildItemId,
} from '../config/items';
import { ORDER_TEMPLATES } from '../config/orders';
import {
  ALMANAC_CATEGORIES,
  ALMANAC_ENTRIES,
  ALMANAC_ENTRY_MAP,
  ALMANAC_MILESTONES,
  type AlmanacCategory,
} from '../config/almanac';
import {
  DAILY_CHAT_POINTS,
  LOVED_GIFT_GOLD_BONUS,
  LOVED_GIFT_POINTS,
  MAX_FRIENDSHIP_POINTS,
  NORMAL_GIFT_GOLD_BONUS,
  NORMAL_GIFT_POINTS,
  NPC_ORDER,
  NPC_PERK_FURNITURE_DISCOUNT,
  NPC_PERK_ORDER_BONUS,
  NPC_PERK_SEED_DISCOUNT,
  NPCS,
  POINTS_PER_HEART,
  type NpcId,
} from '../config/npcs';
import {
  getRestorationStageDef,
  RESTORATION_SELL_BONUS,
  RESTORATION_STAMINA_BONUS,
  type RestorationStageNum,
} from '../config/restoration';
import {
  GOLD_ALMANAC_BONUS,
  GOLD_BASE_CHANCE,
  GOLD_COZY_BONUS,
  GOLD_COZY_THRESHOLD,
  GOLD_PRICE_MULTIPLIER,
  GOLD_STAMINA_MULTIPLIER,
  GOLD_TOOL_BONUS,
  MALT_DRINK_SELL_PRICE,
  MALT_DRINK_WHEAT_COST,
  RECIPE_MAP,
  type RecipeId,
  type ResourceCost,
  type SprinklerKind,
  type ToolUpgradeKey,
} from '../config/recipes';

export type BarrelState = 'empty' | 'brewing' | 'ready';

export interface ToolLevels {
  hoe: 1 | 2;
  axe: 1 | 2;
  pickaxe: 1 | 2;
}

export interface FacilityState {
  barrel: boolean;
  farmExpanded: boolean;
}

export interface DailyOrder {
  id: string;
  templateId: string;
  completed: boolean;
}

export interface AlmanacEntryRecord {
  count: number;
  hasGold: boolean;
}

export interface AlmanacState {
  entries: Record<string, AlmanacEntryRecord>;
  claimedMilestones: number[];
  legendaryBadge: boolean;
}

export interface RestorationState {
  stage: RestorationStageNum;
  donations: Record<string, number>;
}

export interface NpcFriendshipEntry {
  points: number;
  chattedToday: boolean;
  giftedToday: boolean;
  knownLoved: ItemKey[];
}

export interface MailboxLetter {
  id: string;
  npcId: NpcId;
  milestone: 2 | 5;
  read: boolean;
  claimed: boolean;
}

export type ItemRequirement = Partial<Record<ItemKey, number>>;

export interface EconomyState {
  day: number;
  gold: number;
  water: number;
  maxWater: number;
  stamina: number;
  maxStamina: number;
  wood: number;
  stone: number;
  maltDrinks: number;
  toolLevels: ToolLevels;
  facilities: FacilityState;
  barrelState: BarrelState;
  seeds: Record<CropId, number>;
  harvested: Record<CropId, number>;
  produce: Record<ProduceId, number>;
  wild: Record<WildItemId, number>;
  dishes: Record<DishId, number>;
  goldInventory: Record<string, number>;
  sprinklerInventory: Record<SprinklerKind, number>;
  almanac: AlmanacState;
  restoration: RestorationState;
  npcFriendship: Record<NpcId, NpcFriendshipEntry>;
  letters: MailboxLetter[];
  queuedLetters: Array<{ npcId: NpcId; milestone: 2 | 5 }>;
  collectedAnimals: string[];
  orders: DailyOrder[];
  furnitureInventory: Partial<Record<FurnitureId, number>>;
  placedFurniture: PlacedFurnitureItem[];
}

function createEmptyDishes(): Record<DishId, number> {
  return {
    bread: 0,
    salad: 0,
    soup: 0,
    pie: 0,
    cheese: 0,
    mushroomSoup: 0,
    berryPie: 0,
    grilledFish: 0,
  };
}

function createEmptyWild(): Record<WildItemId, number> {
  return { mushroom: 0, berry: 0, fish: 0, bigFish: 0 };
}

export function generateDailyOrders(day: number): DailyOrder[] {
  const pool = [...ORDER_TEMPLATES];
  const picked: DailyOrder[] = [];
  for (let i = 0; i < 2 && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    const tpl = pool.splice(idx, 1)[0];
    picked.push({ id: `d${day}_${i}_${tpl.id}`, templateId: tpl.id, completed: false });
  }
  return picked;
}

const DEFAULT_MAX_WATER = 20;
const BASE_MAX_STAMINA = 100;

function computeCozyScore(placed: readonly PlacedFurnitureItem[]): number {
  const uniqueIds = new Set<FurnitureId>();
  let total = 0;
  for (const item of placed) {
    const cfg = FURNITURE[item.id];
    if (cfg && !uniqueIds.has(item.id)) {
      uniqueIds.add(item.id);
      total += cfg.cozy;
    }
  }
  return total;
}

function createInitialAlmanac(starterPlaced: readonly PlacedFurnitureItem[]): AlmanacState {
  const entries: Record<string, AlmanacEntryRecord> = {};
  for (const item of starterPlaced) {
    entries[item.id] = { count: (entries[item.id]?.count ?? 0) + 1, hasGold: false };
  }
  return {
    entries,
    claimedMilestones: [],
    legendaryBadge: false,
  };
}

function createInitialNpcFriendship(): Record<NpcId, NpcFriendshipEntry> {
  return {
    seed: { points: 0, chattedToday: false, giftedToday: false, knownLoved: [] },
    carpenter: { points: 0, chattedToday: false, giftedToday: false, knownLoved: [] },
    mayor: { points: 0, chattedToday: false, giftedToday: false, knownLoved: [] },
  };
}

function createInitialState(): EconomyState {
  const starterPlaced = createStarterPlacedFurniture();
  const initialMaxStamina = BASE_MAX_STAMINA + computeCozyScore(starterPlaced);
  return {
    day: 1,
    gold: 100,
    water: DEFAULT_MAX_WATER,
    maxWater: DEFAULT_MAX_WATER,
    stamina: initialMaxStamina,
    maxStamina: initialMaxStamina,
    wood: 0,
    stone: 0,
    maltDrinks: 0,
    toolLevels: {
      hoe: 1,
      axe: 1,
      pickaxe: 1,
    },
    facilities: {
      barrel: false,
      farmExpanded: false,
    },
    barrelState: 'empty',
    seeds: {
      wheat: 4,
      cabbage: 2,
      pumpkin: 1,
      tomato: 2,
      carrot: 2,
      watermelon: 0,
      corn: 0,
    },
    harvested: {
      wheat: 0,
      cabbage: 0,
      pumpkin: 0,
      tomato: 0,
      carrot: 0,
      watermelon: 0,
      corn: 0,
    },
    produce: { egg: 0, milk: 0 },
    wild: createEmptyWild(),
    dishes: createEmptyDishes(),
    goldInventory: {},
    sprinklerInventory: { basic: 0, quality: 0 },
    almanac: createInitialAlmanac(starterPlaced),
    restoration: { stage: 0, donations: {} },
    npcFriendship: createInitialNpcFriendship(),
    letters: [],
    queuedLetters: [],
    collectedAnimals: [],
    orders: generateDailyOrders(1),
    furnitureInventory: {},
    placedFurniture: starterPlaced,
  };
}

export class EconomySystem {
  private state: EconomyState = createInitialState();
  private listeners = new Set<() => void>();
  private almanacUnlockListeners = new Set<(id: string) => void>();

  public onAlmanacUnlock(cb: (id: string) => void): () => void {
    this.almanacUnlockListeners.add(cb);
    return () => this.almanacUnlockListeners.delete(cb);
  }

  private recordAlmanac(id: string, qty = 1, isGold = false, silent = false): boolean {
    if (!(id in ALMANAC_ENTRY_MAP)) return false;
    const prev = this.state.almanac.entries[id];
    const isNew = !prev || prev.count <= 0;
    this.state.almanac.entries[id] = {
      count: (prev?.count ?? 0) + Math.max(1, qty),
      hasGold: Boolean(prev?.hasGold || isGold),
    };
    if (isNew && !silent) {
      for (const cb of this.almanacUnlockListeners) {
        cb(id);
      }
    }
    return isNew;
  }

  public getGoldChance(usedUpgradedTool = false): number {
    let chance = GOLD_BASE_CHANCE;
    if (this.getCozyScore() >= GOLD_COZY_THRESHOLD) {
      chance += GOLD_COZY_BONUS;
    }
    if (usedUpgradedTool) {
      chance += GOLD_TOOL_BONUS;
    }
    if (this.state.almanac.claimedMilestones.includes(50)) {
      chance += GOLD_ALMANAC_BONUS;
    }
    return Math.min(0.85, chance);
  }

  public rollGoldQuality(usedUpgradedTool = false): boolean {
    return Math.random() < this.getGoldChance(usedUpgradedTool);
  }

  public static getGoldSellPrice(basePrice: number): number {
    return Math.ceil(basePrice * GOLD_PRICE_MULTIPLIER);
  }

  public static getGoldStaminaRestore(baseRestore: number): number {
    return Math.round(baseRestore * GOLD_STAMINA_MULTIPLIER);
  }

  public getState(): Readonly<EconomyState> {
    return this.state;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const cb of this.listeners) {
      cb();
    }
  }

  public getSeedCount(cropId: CropId): number {
    return this.state.seeds[cropId] ?? 0;
  }

  public getHarvestedCount(cropId: CropId): number {
    return this.state.harvested[cropId] ?? 0;
  }

  // ---------- Generic inventory helpers (crops, produce, wood/stone, malt, dishes) ----------

  public getNormalItemCount(key: ItemKey): number {
    if (key in CROPS) return this.state.harvested[key as CropId] ?? 0;
    if (isDishId(key)) return this.state.dishes[key] ?? 0;
    if (key === 'egg' || key === 'milk') return this.state.produce[key] ?? 0;
    if (isWildItemId(key)) return this.state.wild[key] ?? 0;
    if (key === 'wood') return this.state.wood;
    if (key === 'stone') return this.state.stone;
    if (key === 'malt') return this.state.maltDrinks;
    return 0;
  }

  public getGoldItemCount(key: ItemKey): number {
    return this.state.goldInventory[key] ?? 0;
  }

  public getItemCount(key: ItemKey): number {
    return this.getNormalItemCount(key) + this.getGoldItemCount(key);
  }

  private addItemRaw(key: ItemKey, delta: number): void {
    if (key in CROPS) this.state.harvested[key as CropId] = (this.state.harvested[key as CropId] ?? 0) + delta;
    else if (isDishId(key)) this.state.dishes[key] = (this.state.dishes[key] ?? 0) + delta;
    else if (key === 'egg' || key === 'milk') this.state.produce[key] = (this.state.produce[key] ?? 0) + delta;
    else if (isWildItemId(key)) this.state.wild[key] = (this.state.wild[key] ?? 0) + delta;
    else if (key === 'wood') this.state.wood += delta;
    else if (key === 'stone') this.state.stone += delta;
    else if (key === 'malt') this.state.maltDrinks += delta;
  }

  private addGoldItemRaw(key: ItemKey, delta: number): void {
    const next = (this.state.goldInventory[key] ?? 0) + delta;
    if (next <= 0) {
      delete this.state.goldInventory[key];
    } else {
      this.state.goldInventory[key] = next;
    }
  }

  public hasItems(req: ItemRequirement): boolean {
    return (Object.keys(req) as ItemKey[]).every((k) => this.getItemCount(k) >= (req[k] ?? 0));
  }

  /** Consumes normal quality items first, falling back to gold quality only when needed */
  private consumeItems(req: ItemRequirement): boolean {
    if (!this.hasItems(req)) return false;
    for (const k of Object.keys(req) as ItemKey[]) {
      let need = req[k] ?? 0;
      const normalHave = this.getNormalItemCount(k);
      const takeNormal = Math.min(normalHave, need);
      if (takeNormal > 0) {
        this.addItemRaw(k, -takeNormal);
        need -= takeNormal;
      }
      if (need > 0) {
        this.addGoldItemRaw(k, -need);
      }
    }
    return true;
  }

  // ---------- Livestock ----------

  public isAnimalCollected(animalId: string): boolean {
    return this.state.collectedAnimals.includes(animalId);
  }

  public collectAnimalProduce(animalId: string, produce: ProduceId, isGold = false): boolean {
    if (this.isAnimalCollected(animalId)) return false;
    this.state.collectedAnimals.push(animalId);
    if (isGold) {
      this.addGoldItemRaw(produce, 1);
    } else {
      this.state.produce[produce] += 1;
    }
    this.recordAlmanac(produce, 1, isGold);
    this.emit();
    return true;
  }

  public sellProduce(id: ProduceId, quantity = 1): { ok: boolean; earned: number; sold: number } {
    const sold = Math.min(this.state.produce[id], quantity);
    if (sold <= 0) return { ok: false, earned: 0, sold: 0 };
    const earned = sold * PRODUCE[id].sellPrice;
    this.state.produce[id] -= sold;
    this.state.gold += earned;
    this.emit();
    return { ok: true, earned, sold };
  }

  public addWildItem(id: WildItemId, qty = 1, isGold = false): void {
    if (isGold) {
      this.addGoldItemRaw(id, qty);
    } else {
      this.state.wild[id] = (this.state.wild[id] ?? 0) + qty;
    }
    this.recordAlmanac(id, qty, isGold);
    this.emit();
  }

  public sellWildItem(id: WildItemId, quantity = 1): { ok: boolean; earned: number; sold: number } {
    const sold = Math.min(this.state.wild[id] ?? 0, quantity);
    if (sold <= 0) return { ok: false, earned: 0, sold: 0 };
    const earned = sold * WILD_ITEMS[id].sellPrice;
    this.state.wild[id] -= sold;
    this.state.gold += earned;
    this.emit();
    return { ok: true, earned, sold };
  }

  // ---------- Cooking ----------

  public cookDish(dishId: DishId, isGold = false): boolean {
    if (!this.consumeItems(DISHES[dishId].ingredients)) return false;
    if (isGold) {
      this.addGoldItemRaw(dishId, 1);
    } else {
      this.state.dishes[dishId] += 1;
    }
    this.recordAlmanac(dishId, 1, isGold);
    this.emit();
    return true;
  }

  public eatDish(dishId: DishId, isGold = false): { ok: boolean; restored: number; reason?: string } {
    const owned = isGold ? this.getGoldItemCount(dishId) : (this.state.dishes[dishId] ?? 0);
    if (owned <= 0) return { ok: false, restored: 0, reason: '没有这道料理' };
    if (this.state.stamina >= this.state.maxStamina) {
      return { ok: false, restored: 0, reason: '体力已经是满的啦' };
    }
    const baseRestore = DISHES[dishId].staminaRestore;
    const gain = isGold ? EconomySystem.getGoldStaminaRestore(baseRestore) : baseRestore;
    const before = this.state.stamina;
    this.state.stamina = Math.min(this.state.maxStamina, before + gain);
    if (isGold) {
      this.addGoldItemRaw(dishId, -1);
    } else {
      this.state.dishes[dishId] -= 1;
    }
    this.emit();
    return { ok: true, restored: this.state.stamina - before };
  }

  public sellDish(dishId: DishId, quantity = 1): { ok: boolean; earned: number; sold: number } {
    const sold = Math.min(this.state.dishes[dishId] ?? 0, quantity);
    if (sold <= 0) return { ok: false, earned: 0, sold: 0 };
    const earned = sold * this.getDishSellPrice(dishId);
    this.state.dishes[dishId] -= sold;
    this.state.gold += earned;
    this.emit();
    return { ok: true, earned, sold };
  }

  // ---------- Daily Orders ----------

  public getOrderReward(baseReward: number): number {
    if (this.getNpcHearts('mayor') >= 5) {
      return Math.round(baseReward * (1 + NPC_PERK_ORDER_BONUS));
    }
    return baseReward;
  }

  public submitOrder(orderId: string): { ok: boolean; reward: number; reason?: string } {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, reward: 0, reason: '订单不存在' };
    if (order.completed) return { ok: false, reward: 0, reason: '订单已完成' };
    const tpl = ORDER_TEMPLATES.find((t) => t.id === order.templateId);
    if (!tpl) return { ok: false, reward: 0, reason: '订单已失效' };
    if (!this.consumeItems(tpl.items)) return { ok: false, reward: 0, reason: '物品还没备齐' };
    order.completed = true;
    const reward = this.getOrderReward(tpl.reward);
    this.state.gold += reward;
    this.emit();
    return { ok: true, reward };
  }

  public getPendingOrderCount(): number {
    return this.state.orders.filter((o) => !o.completed).length;
  }

  // ---------- House Furniture & Cozy Score ----------

  public getCozyScore(): number {
    return computeCozyScore(this.state.placedFurniture);
  }

  public getFurnitureOwnedCount(id: FurnitureId): number {
    const inBag = this.state.furnitureInventory[id] ?? 0;
    const placed = this.state.placedFurniture.filter((f) => f.id === id).length;
    return inBag + placed;
  }

  public getFurniturePrice(id: FurnitureId): number {
    const base = FURNITURE[id].price;
    return this.getNpcHearts('carpenter') >= 5
      ? Math.round(base * (1 - NPC_PERK_FURNITURE_DISCOUNT))
      : base;
  }

  public buyFurniture(id: FurnitureId): { ok: boolean; cost: number; reason?: string } {
    const cfg = FURNITURE[id];
    if (!cfg) return { ok: false, cost: 0, reason: '未知家具' };
    const cost = this.getFurniturePrice(id);
    if (this.state.gold < cost) {
      return { ok: false, cost, reason: '金币不足' };
    }
    this.state.gold -= cost;
    this.state.furnitureInventory[id] = (this.state.furnitureInventory[id] ?? 0) + 1;
    this.recordAlmanac(id, 1, false);
    this.emit();
    return { ok: true, cost };
  }

  public placeFurniture(
    id: FurnitureId,
    gx: number,
    gz: number,
    rot: 0 | 1 | 2 | 3
  ): PlacedFurnitureItem | null {
    const count = this.state.furnitureInventory[id] ?? 0;
    if (count <= 0) return null;
    this.state.furnitureInventory[id] = count - 1;
    if (this.state.furnitureInventory[id] === 0) {
      delete this.state.furnitureInventory[id];
    }
    const item: PlacedFurnitureItem = {
      uid: `f_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      id,
      gx,
      gz,
      rot,
    };
    this.state.placedFurniture.push(item);
    this.recomputeMaxStamina();
    this.emit();
    return item;
  }

  public pickupFurniture(uid: string): PlacedFurnitureItem | null {
    const idx = this.state.placedFurniture.findIndex((f) => f.uid === uid);
    if (idx < 0) return null;
    const [removed] = this.state.placedFurniture.splice(idx, 1);
    this.state.furnitureInventory[removed.id] =
      (this.state.furnitureInventory[removed.id] ?? 0) + 1;
    this.recomputeMaxStamina();
    this.state.stamina = Math.min(this.state.stamina, this.state.maxStamina);
    this.emit();
    return removed;
  }

  private recomputeMaxStamina(): void {
    const stageBonus = this.state.restoration.stage >= 3 ? RESTORATION_STAMINA_BONUS : 0;
    this.state.maxStamina = BASE_MAX_STAMINA + this.getCozyScore() + stageBonus;
  }

  public getToolLevel(tool: ToolUpgradeKey): 1 | 2 {
    return this.state.toolLevels[tool] ?? 1;
  }

  public hasEnoughStamina(amount: number): boolean {
    return this.state.stamina >= amount;
  }

  public consumeStamina(amount: number): boolean {
    if (this.state.stamina < amount) {
      return false;
    }
    this.state.stamina = Math.max(0, this.state.stamina - amount);
    this.emit();
    return true;
  }

  public addResource(kind: 'wood' | 'stone', amount: number): void {
    if (amount <= 0) return;
    this.state[kind] += amount;
    this.recordAlmanac(kind, amount, false);
    this.emit();
  }

  public canAfford(cost: ResourceCost): boolean {
    return (
      this.state.wood >= cost.wood &&
      this.state.stone >= cost.stone &&
      this.state.gold >= cost.gold
    );
  }

  public isRecipeCompleted(recipeId: RecipeId): boolean {
    const cfg = RECIPE_MAP[recipeId];
    if (cfg.repeatable) return false;
    if (cfg.toolKey) {
      return this.state.toolLevels[cfg.toolKey] >= 2;
    }
    if (cfg.facilityKey) {
      return this.state.facilities[cfg.facilityKey];
    }
    return false;
  }

  public getSprinklerCount(kind: SprinklerKind): number {
    return this.state.sprinklerInventory[kind] ?? 0;
  }

  public addSprinkler(kind: SprinklerKind, qty = 1): void {
    if (qty <= 0) return;
    this.state.sprinklerInventory[kind] = (this.state.sprinklerInventory[kind] ?? 0) + qty;
    this.emit();
  }

  public consumeSprinkler(kind: SprinklerKind): boolean {
    const cur = this.state.sprinklerInventory[kind] ?? 0;
    if (cur <= 0) return false;
    this.state.sprinklerInventory[kind] = cur - 1;
    this.emit();
    return true;
  }

  public craftRecipe(recipeId: RecipeId): { ok: boolean; reason?: string } {
    const cfg = RECIPE_MAP[recipeId];
    if (!cfg) return { ok: false, reason: '未知配方' };
    if (!cfg.repeatable && this.isRecipeCompleted(recipeId)) {
      return { ok: false, reason: '已经制造或升级完成了' };
    }
    if (!this.canAfford(cfg.cost)) {
      return { ok: false, reason: '材料或金币不足' };
    }

    this.state.wood -= cfg.cost.wood;
    this.state.stone -= cfg.cost.stone;
    this.state.gold -= cfg.cost.gold;

    if (cfg.toolKey) {
      this.state.toolLevels[cfg.toolKey] = 2;
    }
    if (cfg.facilityKey) {
      this.state.facilities[cfg.facilityKey] = true;
    }
    if (cfg.sprinklerKind) {
      this.state.sprinklerInventory[cfg.sprinklerKind] =
        (this.state.sprinklerInventory[cfg.sprinklerKind] ?? 0) + 1;
    }

    this.emit();
    return { ok: true };
  }

  public interactBarrel(): {
    action: 'loaded' | 'collected' | 'brewing' | 'need_wheat' | 'not_built';
  } {
    if (!this.state.facilities.barrel) {
      return { action: 'not_built' };
    }
    if (this.state.barrelState === 'ready') {
      this.state.barrelState = 'empty';
      this.state.maltDrinks += 1;
      this.recordAlmanac('malt', 1, false);
      this.emit();
      return { action: 'collected' };
    }
    if (this.state.barrelState === 'brewing') {
      return { action: 'brewing' };
    }
    if (this.getItemCount('wheat') < MALT_DRINK_WHEAT_COST) {
      return { action: 'need_wheat' };
    }
    this.consumeItems({ wheat: MALT_DRINK_WHEAT_COST });
    this.state.barrelState = 'brewing';
    this.emit();
    return { action: 'loaded' };
  }

  public getSeedPrice(cropId: CropId): number {
    const base = CROPS[cropId].seedPrice;
    return this.getNpcHearts('seed') >= 5
      ? Math.round(base * (1 - NPC_PERK_SEED_DISCOUNT))
      : base;
  }

  public isCropUnlocked(cropId: CropId): boolean {
    const req = CROPS[cropId].requiresRestorationStage ?? 0;
    return this.state.restoration.stage >= req;
  }

  public buySeed(cropId: CropId, quantity = 1): { ok: boolean; cost: number; reason?: string } {
    if (!this.isCropUnlocked(cropId)) {
      return { ok: false, cost: 0, reason: '尚未解锁' };
    }
    const cost = this.getSeedPrice(cropId) * quantity;
    if (this.state.gold < cost) {
      return { ok: false, cost, reason: '金币不足' };
    }
    this.state.gold -= cost;
    this.state.seeds[cropId] = (this.state.seeds[cropId] ?? 0) + quantity;
    this.emit();
    return { ok: true, cost };
  }

  public consumeSeed(cropId: CropId): boolean {
    if ((this.state.seeds[cropId] ?? 0) <= 0) {
      return false;
    }
    this.state.seeds[cropId] -= 1;
    this.emit();
    return true;
  }

  public addHarvest(cropId: CropId, quantity = 1, isGold = false): void {
    if (isGold) {
      this.addGoldItemRaw(cropId, quantity);
    } else {
      this.state.harvested[cropId] = (this.state.harvested[cropId] ?? 0) + quantity;
    }
    this.recordAlmanac(cropId, quantity, isGold);
    this.emit();
  }

  public getCropSellPrice(cropId: CropId): number {
    const base = CROPS[cropId].sellPrice;
    return this.state.restoration.stage >= 2
      ? Math.ceil(base * (1 + RESTORATION_SELL_BONUS))
      : base;
  }

  public getDishSellPrice(dishId: DishId): number {
    const base = DISHES[dishId].sellPrice;
    return this.state.restoration.stage >= 2
      ? Math.ceil(base * (1 + RESTORATION_SELL_BONUS))
      : base;
  }

  private getBaseSellPrice(key: ItemKey): number {
    if (key in CROPS) return this.getCropSellPrice(key as CropId);
    if (isDishId(key)) return this.getDishSellPrice(key);
    if (key === 'egg' || key === 'milk') return PRODUCE[key].sellPrice;
    if (isWildItemId(key)) return WILD_ITEMS[key].sellPrice;
    if (key === 'malt') return MALT_DRINK_SELL_PRICE;
    return 0;
  }

  public sellGoldItem(key: ItemKey, quantity = 1): { ok: boolean; earned: number; sold: number } {
    const owned = this.getGoldItemCount(key);
    const sold = Math.min(owned, quantity);
    const basePrice = this.getBaseSellPrice(key);
    if (sold <= 0 || basePrice <= 0) return { ok: false, earned: 0, sold: 0 };
    const unitPrice = EconomySystem.getGoldSellPrice(basePrice);
    const earned = sold * unitPrice;
    this.addGoldItemRaw(key, -sold);
    this.state.gold += earned;
    this.emit();
    return { ok: true, earned, sold };
  }

  public getAlmanacStats(): {
    unlocked: number;
    total: number;
    percent: number;
    byCategory: Record<AlmanacCategory, { unlocked: number; total: number }>;
  } {
    const byCategory = {} as Record<AlmanacCategory, { unlocked: number; total: number }>;
    for (const cat of ALMANAC_CATEGORIES) {
      byCategory[cat] = { unlocked: 0, total: 0 };
    }
    let unlocked = 0;
    for (const entry of ALMANAC_ENTRIES) {
      byCategory[entry.category].total += 1;
      const rec = this.state.almanac.entries[entry.id];
      if (rec && rec.count > 0) {
        unlocked += 1;
        byCategory[entry.category].unlocked += 1;
      }
    }
    const total = ALMANAC_ENTRIES.length;
    const percent = total > 0 ? Math.floor((unlocked / total) * 100) : 0;
    return { unlocked, total, percent, byCategory };
  }

  public claimAlmanacMilestone(
    pct: 25 | 50 | 75 | 100
  ): { ok: boolean; gold: number; grantedBonus: boolean; grantedBadge: boolean } {
    const def = ALMANAC_MILESTONES.find((m) => m.percent === pct);
    if (!def) return { ok: false, gold: 0, grantedBonus: false, grantedBadge: false };
    if (this.state.almanac.claimedMilestones.includes(pct)) {
      return { ok: false, gold: 0, grantedBonus: false, grantedBadge: false };
    }
    const stats = this.getAlmanacStats();
    if (stats.percent < pct) {
      return { ok: false, gold: 0, grantedBonus: false, grantedBadge: false };
    }
    this.state.almanac.claimedMilestones.push(pct);
    this.state.gold += def.rewardGold;
    if (def.grantsLegendaryBadge) {
      this.state.almanac.legendaryBadge = true;
    }
    this.emit();
    return {
      ok: true,
      gold: def.rewardGold,
      grantedBonus: Boolean(def.grantsGoldBonus),
      grantedBadge: Boolean(def.grantsLegendaryBadge),
    };
  }

  // ---------- P2: Town Plaza Restoration ----------

  public getRestorationStage(): RestorationStageNum {
    return this.state.restoration.stage;
  }

  public getTotalGoldStarCount(): number {
    return Object.values(this.state.goldInventory).reduce((s, n) => s + Math.max(0, n), 0);
  }

  public donateToRestoration(
    reqId: string
  ): { ok: boolean; donated: number; stageCompleted: 0 | 1 | 2 | 3 } {
    if (this.state.restoration.stage >= 3) {
      return { ok: false, donated: 0, stageCompleted: 0 };
    }
    const targetStage = (this.state.restoration.stage + 1) as 1 | 2 | 3;
    const def = getRestorationStageDef(targetStage);
    const req = def.requirements.find((r) => r.id === reqId);
    if (!req) return { ok: false, donated: 0, stageCompleted: 0 };

    const already = this.state.restoration.donations[reqId] ?? 0;
    const remaining = Math.max(0, req.amount - already);
    if (remaining <= 0) return { ok: false, donated: 0, stageCompleted: 0 };

    let donated = 0;
    if (req.kind === 'gold') {
      donated = Math.min(this.state.gold, remaining);
      if (donated <= 0) return { ok: false, donated: 0, stageCompleted: 0 };
      this.state.gold -= donated;
    } else if (req.kind === 'item' && req.itemKey) {
      const have = this.getItemCount(req.itemKey);
      donated = Math.min(have, remaining);
      if (donated <= 0) return { ok: false, donated: 0, stageCompleted: 0 };
      this.consumeItems({ [req.itemKey]: donated });
    } else if (req.kind === 'any_gold_star') {
      const avail = this.getTotalGoldStarCount();
      donated = Math.min(avail, remaining);
      if (donated <= 0) return { ok: false, donated: 0, stageCompleted: 0 };
      let left = donated;
      for (const k of Object.keys(this.state.goldInventory)) {
        if (left <= 0) break;
        const cnt = this.state.goldInventory[k] ?? 0;
        const take = Math.min(cnt, left);
        if (take > 0) {
          this.addGoldItemRaw(k as ItemKey, -take);
          left -= take;
        }
      }
    }

    this.state.restoration.donations[reqId] = already + donated;

    // Check if all requirements for this stage are now met
    const allMet = def.requirements.every(
      (r) => (this.state.restoration.donations[r.id] ?? 0) >= r.amount
    );
    let stageCompleted: 0 | 1 | 2 | 3 = 0;
    if (allMet) {
      this.state.restoration.stage = targetStage;
      this.state.restoration.donations = {};
      stageCompleted = targetStage;
      if (targetStage === 3) {
        this.recomputeMaxStamina();
        this.state.stamina = this.state.maxStamina;
      }
    }

    this.emit();
    return { ok: true, donated, stageCompleted };
  }

  // ---------- P2: NPC Friendship & Mailbox Letters ----------

  public getNpcEntry(npcId: NpcId): Readonly<NpcFriendshipEntry> {
    return this.state.npcFriendship[npcId];
  }

  public getNpcHearts(npcId: NpcId): number {
    return Math.floor((this.state.npcFriendship[npcId]?.points ?? 0) / POINTS_PER_HEART);
  }

  private addNpcPoints(
    npcId: NpcId,
    delta: number
  ): { newHearts: number; crossedMilestone: 2 | 5 | null } {
    const entry = this.state.npcFriendship[npcId];
    const prevHearts = Math.floor(entry.points / POINTS_PER_HEART);
    entry.points = Math.min(MAX_FRIENDSHIP_POINTS, entry.points + delta);
    const newHearts = Math.floor(entry.points / POINTS_PER_HEART);

    let crossedMilestone: 2 | 5 | null = null;
    for (const ms of [2, 5] as const) {
      if (prevHearts < ms && newHearts >= ms) {
        const lid = `${npcId}_${ms}`;
        const exists =
          this.state.letters.some((l) => l.id === lid) ||
          this.state.queuedLetters.some((q) => q.npcId === npcId && q.milestone === ms);
        if (!exists) {
          this.state.queuedLetters.push({ npcId, milestone: ms });
        }
        crossedMilestone = ms;
      }
    }
    return { newHearts, crossedMilestone };
  }

  public recordDailyChat(
    npcId: NpcId
  ): { gained: number; newHearts: number; crossedMilestone: 2 | 5 | null } {
    const entry = this.state.npcFriendship[npcId];
    if (entry.chattedToday) {
      return { gained: 0, newHearts: this.getNpcHearts(npcId), crossedMilestone: null };
    }
    entry.chattedToday = true;
    const { newHearts, crossedMilestone } = this.addNpcPoints(npcId, DAILY_CHAT_POINTS);
    this.emit();
    return { gained: DAILY_CHAT_POINTS, newHearts, crossedMilestone };
  }

  public giveGiftToNpc(
    npcId: NpcId,
    itemKey: ItemKey,
    isGold: boolean
  ): {
    ok: boolean;
    isLoved: boolean;
    pointsAdded: number;
    newHearts: number;
    crossedMilestone: 2 | 5 | null;
  } {
    const entry = this.state.npcFriendship[npcId];
    if (entry.giftedToday) {
      return {
        ok: false,
        isLoved: false,
        pointsAdded: 0,
        newHearts: this.getNpcHearts(npcId),
        crossedMilestone: null,
      };
    }
    const have = isGold ? this.getGoldItemCount(itemKey) : this.getNormalItemCount(itemKey);
    if (have <= 0) {
      return {
        ok: false,
        isLoved: false,
        pointsAdded: 0,
        newHearts: this.getNpcHearts(npcId),
        crossedMilestone: null,
      };
    }

    if (isGold) {
      this.addGoldItemRaw(itemKey, -1);
    } else {
      this.addItemRaw(itemKey, -1);
    }
    entry.giftedToday = true;

    const cfg = NPCS[npcId];
    const isLoved = cfg.lovedGifts.includes(itemKey);
    if (isLoved && !entry.knownLoved.includes(itemKey)) {
      entry.knownLoved.push(itemKey);
    }

    const pointsAdded = isLoved
      ? LOVED_GIFT_POINTS + (isGold ? LOVED_GIFT_GOLD_BONUS : 0)
      : NORMAL_GIFT_POINTS + (isGold ? NORMAL_GIFT_GOLD_BONUS : 0);

    const { newHearts, crossedMilestone } = this.addNpcPoints(npcId, pointsAdded);
    this.emit();
    return { ok: true, isLoved, pointsAdded, newHearts, crossedMilestone };
  }

  public getUnreadLetterCount(): number {
    return this.state.letters.filter((l) => !l.claimed).length;
  }

  public claimLetter(letterId: string): { ok: boolean; npcId?: NpcId; milestone?: 2 | 5 } {
    const letter = this.state.letters.find((l) => l.id === letterId);
    if (!letter || letter.claimed) return { ok: false };
    letter.read = true;
    letter.claimed = true;

    if (letter.milestone === 2) {
      this.state.gold += 100;
      if (letter.npcId === 'seed') {
        this.state.seeds.pumpkin = (this.state.seeds.pumpkin ?? 0) + 5;
      } else if (letter.npcId === 'carpenter') {
        this.state.dishes.mushroomSoup = (this.state.dishes.mushroomSoup ?? 0) + 2;
        this.recordAlmanac('mushroomSoup', 2, false);
      } else if (letter.npcId === 'mayor') {
        this.state.dishes.pie = (this.state.dishes.pie ?? 0) + 2;
        this.recordAlmanac('pie', 2, false);
      }
    } else {
      // 5-heart perk is permanently active + 150G bonus gift
      this.state.gold += 150;
    }

    this.emit();
    return { ok: true, npcId: letter.npcId, milestone: letter.milestone };
  }

  public sellCrop(cropId: CropId, quantity = 1): { ok: boolean; earned: number; sold: number } {
    const owned = this.state.harvested[cropId] ?? 0;
    const sold = Math.min(owned, quantity);
    if (sold <= 0) {
      return { ok: false, earned: 0, sold: 0 };
    }
    const earned = sold * this.getCropSellPrice(cropId);
    this.state.harvested[cropId] -= sold;
    this.state.gold += earned;
    this.emit();
    return { ok: true, earned, sold };
  }

  public sellMaltDrink(quantity = 1): { ok: boolean; earned: number; sold: number } {
    const owned = this.state.maltDrinks;
    const sold = Math.min(owned, quantity);
    if (sold <= 0) {
      return { ok: false, earned: 0, sold: 0 };
    }
    const earned = sold * MALT_DRINK_SELL_PRICE;
    this.state.maltDrinks -= sold;
    this.state.gold += earned;
    this.emit();
    return { ok: true, earned, sold };
  }

  public sellAllCrops(): { totalEarned: number; totalCount: number } {
    let totalEarned = 0;
    let totalCount = 0;
    for (const id of CROP_ORDER) {
      const count = this.state.harvested[id] ?? 0;
      if (count > 0) {
        totalEarned += count * this.getCropSellPrice(id);
        totalCount += count;
        this.state.harvested[id] = 0;
      }
    }
    for (const pid of ['egg', 'milk'] as ProduceId[]) {
      const count = this.state.produce[pid] ?? 0;
      if (count > 0) {
        totalEarned += count * PRODUCE[pid].sellPrice;
        totalCount += count;
        this.state.produce[pid] = 0;
      }
    }
    for (const wid of WILD_ITEM_ORDER) {
      const count = this.state.wild[wid] ?? 0;
      if (count > 0) {
        totalEarned += count * WILD_ITEMS[wid].sellPrice;
        totalCount += count;
        this.state.wild[wid] = 0;
      }
    }
    for (const did of DISH_ORDER) {
      const count = this.state.dishes[did] ?? 0;
      if (count > 0) {
        totalEarned += count * this.getDishSellPrice(did);
        totalCount += count;
        this.state.dishes[did] = 0;
      }
    }
    if (this.state.maltDrinks > 0) {
      totalEarned += this.state.maltDrinks * MALT_DRINK_SELL_PRICE;
      totalCount += this.state.maltDrinks;
      this.state.maltDrinks = 0;
    }
    for (const [key, count] of Object.entries(this.state.goldInventory)) {
      if (count <= 0) continue;
      const basePrice = this.getBaseSellPrice(key as ItemKey);
      if (basePrice <= 0) continue;
      totalEarned += count * EconomySystem.getGoldSellPrice(basePrice);
      totalCount += count;
      delete this.state.goldInventory[key];
    }
    if (totalCount > 0) {
      this.state.gold += totalEarned;
      this.emit();
    }
    return { totalEarned, totalCount };
  }

  public getTotalSellValue(): number {
    let total = 0;
    for (const id of CROP_ORDER) {
      total += (this.state.harvested[id] ?? 0) * this.getCropSellPrice(id);
    }
    total += (this.state.produce.egg ?? 0) * PRODUCE.egg.sellPrice;
    total += (this.state.produce.milk ?? 0) * PRODUCE.milk.sellPrice;
    for (const wid of WILD_ITEM_ORDER) {
      total += (this.state.wild[wid] ?? 0) * WILD_ITEMS[wid].sellPrice;
    }
    for (const did of DISH_ORDER) {
      total += (this.state.dishes[did] ?? 0) * this.getDishSellPrice(did);
    }
    total += this.state.maltDrinks * MALT_DRINK_SELL_PRICE;
    for (const [key, count] of Object.entries(this.state.goldInventory)) {
      if (count <= 0) continue;
      const basePrice = this.getBaseSellPrice(key as ItemKey);
      if (basePrice > 0) {
        total += count * EconomySystem.getGoldSellPrice(basePrice);
      }
    }
    return total;
  }

  public useWater(): boolean {
    if (this.state.water <= 0) {
      return false;
    }
    this.state.water -= 1;
    this.emit();
    return true;
  }

  public refillWater(): boolean {
    if (this.state.water >= this.state.maxWater) {
      return false;
    }
    this.state.water = this.state.maxWater;
    this.emit();
    return true;
  }

  public advanceDay(): { day: number; barrelFinished: boolean; newLettersCount: number } {
    this.state.day += 1;
    this.recomputeMaxStamina();
    this.state.stamina = this.state.maxStamina;
    this.state.collectedAnimals = [];
    this.state.orders = generateDailyOrders(this.state.day);
    for (const id of NPC_ORDER) {
      this.state.npcFriendship[id].chattedToday = false;
      this.state.npcFriendship[id].giftedToday = false;
    }
    let newLettersCount = 0;
    if (this.state.queuedLetters.length > 0) {
      for (const q of this.state.queuedLetters) {
        const lid = `${q.npcId}_${q.milestone}`;
        if (!this.state.letters.some((l) => l.id === lid)) {
          this.state.letters.unshift({
            id: lid,
            npcId: q.npcId,
            milestone: q.milestone,
            read: false,
            claimed: false,
          });
          newLettersCount++;
        }
      }
      this.state.queuedLetters = [];
    }
    let barrelFinished = false;
    if (this.state.facilities.barrel && this.state.barrelState === 'brewing') {
      this.state.barrelState = 'ready';
      barrelFinished = true;
    }
    this.emit();
    return { day: this.state.day, barrelFinished, newLettersCount };
  }

  public serialize(): EconomyState {
    return {
      day: this.state.day,
      gold: this.state.gold,
      water: this.state.water,
      maxWater: this.state.maxWater,
      stamina: this.state.stamina,
      maxStamina: this.state.maxStamina,
      wood: this.state.wood,
      stone: this.state.stone,
      maltDrinks: this.state.maltDrinks,
      toolLevels: { ...this.state.toolLevels },
      facilities: { ...this.state.facilities },
      barrelState: this.state.barrelState,
      seeds: { ...this.state.seeds },
      harvested: { ...this.state.harvested },
      produce: { ...this.state.produce },
      wild: { ...this.state.wild },
      dishes: { ...this.state.dishes },
      goldInventory: { ...this.state.goldInventory },
      sprinklerInventory: { ...this.state.sprinklerInventory },
      almanac: {
        entries: Object.fromEntries(
          Object.entries(this.state.almanac.entries).map(([k, v]) => [k, { ...v }])
        ),
        claimedMilestones: [...this.state.almanac.claimedMilestones],
        legendaryBadge: this.state.almanac.legendaryBadge,
      },
      restoration: {
        stage: this.state.restoration.stage,
        donations: { ...this.state.restoration.donations },
      },
      npcFriendship: {
        seed: {
          ...this.state.npcFriendship.seed,
          knownLoved: [...this.state.npcFriendship.seed.knownLoved],
        },
        carpenter: {
          ...this.state.npcFriendship.carpenter,
          knownLoved: [...this.state.npcFriendship.carpenter.knownLoved],
        },
        mayor: {
          ...this.state.npcFriendship.mayor,
          knownLoved: [...this.state.npcFriendship.mayor.knownLoved],
        },
      },
      letters: this.state.letters.map((l) => ({ ...l })),
      queuedLetters: this.state.queuedLetters.map((q) => ({ ...q })),
      collectedAnimals: [...this.state.collectedAnimals],
      orders: this.state.orders.map((o) => ({ ...o })),
      furnitureInventory: { ...this.state.furnitureInventory },
      placedFurniture: this.state.placedFurniture.map((f) => ({ ...f })),
    };
  }

  public deserialize(raw: Partial<EconomyState> | null | undefined): void {
    const base = createInitialState();
    if (!raw || typeof raw !== 'object') {
      this.state = base;
      this.emit();
      return;
    }

    const rawTools = raw.toolLevels as Partial<ToolLevels> | undefined;
    const rawFacilities = raw.facilities as Partial<FacilityState> | undefined;
    const validBarrelState: BarrelState =
      raw.barrelState === 'brewing' || raw.barrelState === 'ready' ? raw.barrelState : 'empty';

    const validPlaced: PlacedFurnitureItem[] = Array.isArray(raw.placedFurniture)
      ? raw.placedFurniture
          .filter((f): f is PlacedFurnitureItem => Boolean(f && typeof f.id === 'string' && f.id in FURNITURE))
          .map((f, idx) => ({
            uid: typeof f.uid === 'string' ? f.uid : `restored_${idx}_${f.id}`,
            id: f.id,
            gx: Math.floor(Number(f.gx) || 0),
            gz: Math.floor(Number(f.gz) || 0),
            rot: (((Math.floor(Number(f.rot) || 0) % 4) + 4) % 4) as 0 | 1 | 2 | 3,
          }))
      : createStarterPlacedFurniture();

    const validInv: Partial<Record<FurnitureId, number>> = {};
    if (raw.furnitureInventory && typeof raw.furnitureInventory === 'object') {
      for (const [k, v] of Object.entries(raw.furnitureInventory)) {
        const qty = Math.floor(Number(v) || 0);
        if (k in FURNITURE && qty > 0) {
          validInv[k as FurnitureId] = qty;
        }
      }
    }

    const validStage: RestorationStageNum =
      raw.restoration?.stage === 1 || raw.restoration?.stage === 2 || raw.restoration?.stage === 3
        ? raw.restoration.stage
        : 0;
    const validDonations: Record<string, number> = {};
    if (raw.restoration?.donations && typeof raw.restoration.donations === 'object') {
      for (const [k, v] of Object.entries(raw.restoration.donations)) {
        const qty = Math.floor(Number(v) || 0);
        if (qty > 0) validDonations[k] = qty;
      }
    }

    const validNpc = createInitialNpcFriendship();
    if (raw.npcFriendship && typeof raw.npcFriendship === 'object') {
      for (const nid of NPC_ORDER) {
        const src = raw.npcFriendship[nid];
        if (src && typeof src === 'object') {
          validNpc[nid] = {
            points: Math.max(0, Math.min(MAX_FRIENDSHIP_POINTS, Math.floor(Number(src.points) || 0))),
            chattedToday: Boolean(src.chattedToday),
            giftedToday: Boolean(src.giftedToday),
            knownLoved: Array.isArray(src.knownLoved)
              ? src.knownLoved.filter((k): k is ItemKey => typeof k === 'string')
              : [],
          };
        }
      }
    }

    const validLetters: MailboxLetter[] = Array.isArray(raw.letters)
      ? raw.letters
          .filter(
            (l): l is MailboxLetter =>
              Boolean(
                l &&
                  typeof l.id === 'string' &&
                  (l.npcId === 'seed' || l.npcId === 'carpenter' || l.npcId === 'mayor') &&
                  (l.milestone === 2 || l.milestone === 5)
              )
          )
          .map((l) => ({
            id: l.id,
            npcId: l.npcId,
            milestone: l.milestone,
            read: Boolean(l.read),
            claimed: Boolean(l.claimed),
          }))
      : [];

    const validQueued: Array<{ npcId: NpcId; milestone: 2 | 5 }> = Array.isArray(raw.queuedLetters)
      ? raw.queuedLetters.filter(
          (q): q is { npcId: NpcId; milestone: 2 | 5 } =>
            Boolean(
              q &&
                (q.npcId === 'seed' || q.npcId === 'carpenter' || q.npcId === 'mayor') &&
                (q.milestone === 2 || q.milestone === 5)
            )
        )
      : [];

    const computedMaxStamina =
      BASE_MAX_STAMINA + computeCozyScore(validPlaced) + (validStage >= 3 ? RESTORATION_STAMINA_BONUS : 0);

    this.state = {
      day: typeof raw.day === 'number' && raw.day >= 1 ? Math.floor(raw.day) : base.day,
      gold: typeof raw.gold === 'number' && raw.gold >= 0 ? Math.floor(raw.gold) : base.gold,
      water:
        typeof raw.water === 'number' && raw.water >= 0
          ? Math.min(base.maxWater, Math.floor(raw.water))
          : base.water,
      maxWater: base.maxWater,
      stamina:
        typeof raw.stamina === 'number' && raw.stamina >= 0
          ? Math.min(computedMaxStamina, Math.floor(raw.stamina))
          : computedMaxStamina,
      maxStamina: computedMaxStamina,
      wood: typeof raw.wood === 'number' && raw.wood >= 0 ? Math.floor(raw.wood) : 0,
      stone: typeof raw.stone === 'number' && raw.stone >= 0 ? Math.floor(raw.stone) : 0,
      maltDrinks:
        typeof raw.maltDrinks === 'number' && raw.maltDrinks >= 0 ? Math.floor(raw.maltDrinks) : 0,
      toolLevels: {
        hoe: rawTools?.hoe === 2 ? 2 : 1,
        axe: rawTools?.axe === 2 ? 2 : 1,
        pickaxe: rawTools?.pickaxe === 2 ? 2 : 1,
      },
      facilities: {
        barrel: Boolean(rawFacilities?.barrel),
        farmExpanded: Boolean(rawFacilities?.farmExpanded),
      },
      barrelState: rawFacilities?.barrel ? validBarrelState : 'empty',
      seeds: { ...base.seeds, ...(raw.seeds ?? {}) },
      harvested: { ...base.harvested, ...(raw.harvested ?? {}) },
      produce: {
        egg: Math.max(0, Math.floor(Number(raw.produce?.egg) || 0)),
        milk: Math.max(0, Math.floor(Number(raw.produce?.milk) || 0)),
      },
      wild: WILD_ITEM_ORDER.reduce((acc, id) => {
        acc[id] = Math.max(0, Math.floor(Number(raw.wild?.[id]) || 0));
        return acc;
      }, createEmptyWild()),
      dishes: DISH_ORDER.reduce((acc, id) => {
        acc[id] = Math.max(0, Math.floor(Number(raw.dishes?.[id]) || 0));
        return acc;
      }, createEmptyDishes()),
      goldInventory: (() => {
        const out: Record<string, number> = {};
        if (raw.goldInventory && typeof raw.goldInventory === 'object') {
          for (const [k, v] of Object.entries(raw.goldInventory)) {
            const qty = Math.floor(Number(v) || 0);
            if (qty > 0) out[k] = qty;
          }
        }
        return out;
      })(),
      sprinklerInventory: {
        basic: Math.max(0, Math.floor(Number(raw.sprinklerInventory?.basic) || 0)),
        quality: Math.max(0, Math.floor(Number(raw.sprinklerInventory?.quality) || 0)),
      },
      almanac: (() => {
        const baseAlm = createInitialAlmanac(validPlaced);
        const rawAlm = raw.almanac as Partial<AlmanacState> | undefined;
        if (rawAlm && typeof rawAlm === 'object') {
          if (rawAlm.entries && typeof rawAlm.entries === 'object') {
            for (const [k, v] of Object.entries(rawAlm.entries)) {
              if (k in ALMANAC_ENTRY_MAP && v && typeof v === 'object') {
                const cnt = Math.max(0, Math.floor(Number(v.count) || 0));
                if (cnt > 0) {
                  baseAlm.entries[k] = { count: cnt, hasGold: Boolean(v.hasGold) };
                }
              }
            }
          }
          if (Array.isArray(rawAlm.claimedMilestones)) {
            baseAlm.claimedMilestones = rawAlm.claimedMilestones.filter(
              (n): n is number => n === 25 || n === 50 || n === 75 || n === 100
            );
          }
          baseAlm.legendaryBadge = Boolean(rawAlm.legendaryBadge);
        }
        // Backfill already-owned items & furniture from legacy saves into Almanac silently
        for (const fid of Object.keys(validInv)) {
          if (!baseAlm.entries[fid]) baseAlm.entries[fid] = { count: 1, hasGold: false };
        }
        return baseAlm;
      })(),
      restoration: {
        stage: validStage,
        donations: validDonations,
      },
      npcFriendship: validNpc,
      letters: validLetters,
      queuedLetters: validQueued,
      collectedAnimals: Array.isArray(raw.collectedAnimals)
        ? raw.collectedAnimals.filter((a): a is string => typeof a === 'string')
        : [],
      orders: [],
      furnitureInventory: validInv,
      placedFurniture: validPlaced,
    };

    // Older saves (v1/v2) have no orders: generate today's orders. Drop invalid entries.
    const validOrders = Array.isArray(raw.orders)
      ? raw.orders.filter(
          (o): o is DailyOrder =>
            !!o &&
            typeof o.id === 'string' &&
            ORDER_TEMPLATES.some((t) => t.id === o.templateId)
        )
      : [];
    this.state.orders =
      validOrders.length > 0
        ? validOrders.map((o) => ({ id: o.id, templateId: o.templateId, completed: Boolean(o.completed) }))
        : generateDailyOrders(this.state.day);
    this.emit();
  }

  public reset(): void {
    this.state = createInitialState();
    this.emit();
  }
}
