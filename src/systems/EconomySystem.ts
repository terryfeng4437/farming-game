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
  MALT_DRINK_SELL_PRICE,
  MALT_DRINK_WHEAT_COST,
  RECIPE_MAP,
  type RecipeId,
  type ResourceCost,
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
    },
    harvested: {
      wheat: 0,
      cabbage: 0,
      pumpkin: 0,
      tomato: 0,
      carrot: 0,
    },
    produce: { egg: 0, milk: 0 },
    wild: createEmptyWild(),
    dishes: createEmptyDishes(),
    collectedAnimals: [],
    orders: generateDailyOrders(1),
    furnitureInventory: {},
    placedFurniture: starterPlaced,
  };
}

export class EconomySystem {
  private state: EconomyState = createInitialState();
  private listeners = new Set<() => void>();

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

  public getItemCount(key: ItemKey): number {
    if (key in CROPS) return this.state.harvested[key as CropId] ?? 0;
    if (isDishId(key)) return this.state.dishes[key] ?? 0;
    if (key === 'egg' || key === 'milk') return this.state.produce[key] ?? 0;
    if (isWildItemId(key)) return this.state.wild[key] ?? 0;
    if (key === 'wood') return this.state.wood;
    if (key === 'stone') return this.state.stone;
    if (key === 'malt') return this.state.maltDrinks;
    return 0;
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

  public hasItems(req: ItemRequirement): boolean {
    return (Object.keys(req) as ItemKey[]).every((k) => this.getItemCount(k) >= (req[k] ?? 0));
  }

  private consumeItems(req: ItemRequirement): boolean {
    if (!this.hasItems(req)) return false;
    for (const k of Object.keys(req) as ItemKey[]) {
      this.addItemRaw(k, -(req[k] ?? 0));
    }
    return true;
  }

  // ---------- Livestock ----------

  public isAnimalCollected(animalId: string): boolean {
    return this.state.collectedAnimals.includes(animalId);
  }

  public collectAnimalProduce(animalId: string, produce: ProduceId): boolean {
    if (this.isAnimalCollected(animalId)) return false;
    this.state.collectedAnimals.push(animalId);
    this.state.produce[produce] += 1;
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

  public addWildItem(id: WildItemId, qty = 1): void {
    this.state.wild[id] = (this.state.wild[id] ?? 0) + qty;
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

  public cookDish(dishId: DishId): boolean {
    if (!this.consumeItems(DISHES[dishId].ingredients)) return false;
    this.state.dishes[dishId] += 1;
    this.emit();
    return true;
  }

  public eatDish(dishId: DishId): { ok: boolean; restored: number; reason?: string } {
    if ((this.state.dishes[dishId] ?? 0) <= 0) return { ok: false, restored: 0, reason: '没有这道料理' };
    if (this.state.stamina >= this.state.maxStamina) {
      return { ok: false, restored: 0, reason: '体力已经是满的啦' };
    }
    const before = this.state.stamina;
    this.state.stamina = Math.min(this.state.maxStamina, before + DISHES[dishId].staminaRestore);
    this.state.dishes[dishId] -= 1;
    this.emit();
    return { ok: true, restored: this.state.stamina - before };
  }

  public sellDish(dishId: DishId, quantity = 1): { ok: boolean; earned: number; sold: number } {
    const sold = Math.min(this.state.dishes[dishId] ?? 0, quantity);
    if (sold <= 0) return { ok: false, earned: 0, sold: 0 };
    const earned = sold * DISHES[dishId].sellPrice;
    this.state.dishes[dishId] -= sold;
    this.state.gold += earned;
    this.emit();
    return { ok: true, earned, sold };
  }

  // ---------- Daily Orders ----------

  public submitOrder(orderId: string): { ok: boolean; reward: number; reason?: string } {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, reward: 0, reason: '订单不存在' };
    if (order.completed) return { ok: false, reward: 0, reason: '订单已完成' };
    const tpl = ORDER_TEMPLATES.find((t) => t.id === order.templateId);
    if (!tpl) return { ok: false, reward: 0, reason: '订单已失效' };
    if (!this.consumeItems(tpl.items)) return { ok: false, reward: 0, reason: '物品还没备齐' };
    order.completed = true;
    this.state.gold += tpl.reward;
    this.emit();
    return { ok: true, reward: tpl.reward };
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

  public buyFurniture(id: FurnitureId): { ok: boolean; cost: number; reason?: string } {
    const cfg = FURNITURE[id];
    if (!cfg) return { ok: false, cost: 0, reason: '未知家具' };
    if (this.state.gold < cfg.price) {
      return { ok: false, cost: cfg.price, reason: '金币不足' };
    }
    this.state.gold -= cfg.price;
    this.state.furnitureInventory[id] = (this.state.furnitureInventory[id] ?? 0) + 1;
    this.emit();
    return { ok: true, cost: cfg.price };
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
    this.state.maxStamina = BASE_MAX_STAMINA + this.getCozyScore();
    this.emit();
    return item;
  }

  public pickupFurniture(uid: string): PlacedFurnitureItem | null {
    const idx = this.state.placedFurniture.findIndex((f) => f.uid === uid);
    if (idx < 0) return null;
    const [removed] = this.state.placedFurniture.splice(idx, 1);
    this.state.furnitureInventory[removed.id] =
      (this.state.furnitureInventory[removed.id] ?? 0) + 1;
    this.state.maxStamina = BASE_MAX_STAMINA + this.getCozyScore();
    this.state.stamina = Math.min(this.state.stamina, this.state.maxStamina);
    this.emit();
    return removed;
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
    if (cfg.toolKey) {
      return this.state.toolLevels[cfg.toolKey] >= 2;
    }
    if (cfg.facilityKey) {
      return this.state.facilities[cfg.facilityKey];
    }
    return false;
  }

  public craftRecipe(recipeId: RecipeId): { ok: boolean; reason?: string } {
    const cfg = RECIPE_MAP[recipeId];
    if (!cfg) return { ok: false, reason: '未知配方' };
    if (this.isRecipeCompleted(recipeId)) {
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
      this.emit();
      return { action: 'collected' };
    }
    if (this.state.barrelState === 'brewing') {
      return { action: 'brewing' };
    }
    if ((this.state.harvested.wheat ?? 0) < MALT_DRINK_WHEAT_COST) {
      return { action: 'need_wheat' };
    }
    this.state.harvested.wheat -= MALT_DRINK_WHEAT_COST;
    this.state.barrelState = 'brewing';
    this.emit();
    return { action: 'loaded' };
  }

  public buySeed(cropId: CropId, quantity = 1): { ok: boolean; cost: number; reason?: string } {
    const cfg = CROPS[cropId];
    const cost = cfg.seedPrice * quantity;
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

  public addHarvest(cropId: CropId, quantity = 1): void {
    this.state.harvested[cropId] = (this.state.harvested[cropId] ?? 0) + quantity;
    this.emit();
  }

  public sellCrop(cropId: CropId, quantity = 1): { ok: boolean; earned: number; sold: number } {
    const owned = this.state.harvested[cropId] ?? 0;
    const sold = Math.min(owned, quantity);
    if (sold <= 0) {
      return { ok: false, earned: 0, sold: 0 };
    }
    const earned = sold * CROPS[cropId].sellPrice;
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
        totalEarned += count * CROPS[id].sellPrice;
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
        totalEarned += count * DISHES[did].sellPrice;
        totalCount += count;
        this.state.dishes[did] = 0;
      }
    }
    if (this.state.maltDrinks > 0) {
      totalEarned += this.state.maltDrinks * MALT_DRINK_SELL_PRICE;
      totalCount += this.state.maltDrinks;
      this.state.maltDrinks = 0;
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
      total += (this.state.harvested[id] ?? 0) * CROPS[id].sellPrice;
    }
    total += (this.state.produce.egg ?? 0) * PRODUCE.egg.sellPrice;
    total += (this.state.produce.milk ?? 0) * PRODUCE.milk.sellPrice;
    for (const wid of WILD_ITEM_ORDER) {
      total += (this.state.wild[wid] ?? 0) * WILD_ITEMS[wid].sellPrice;
    }
    for (const did of DISH_ORDER) {
      total += (this.state.dishes[did] ?? 0) * DISHES[did].sellPrice;
    }
    total += this.state.maltDrinks * MALT_DRINK_SELL_PRICE;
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

  public advanceDay(): { day: number; barrelFinished: boolean } {
    this.state.day += 1;
    this.state.maxStamina = BASE_MAX_STAMINA + this.getCozyScore();
    this.state.stamina = this.state.maxStamina;
    this.state.collectedAnimals = [];
    this.state.orders = generateDailyOrders(this.state.day);
    let barrelFinished = false;
    if (this.state.facilities.barrel && this.state.barrelState === 'brewing') {
      this.state.barrelState = 'ready';
      barrelFinished = true;
    }
    this.emit();
    return { day: this.state.day, barrelFinished };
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

    const computedMaxStamina = BASE_MAX_STAMINA + computeCozyScore(validPlaced);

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
