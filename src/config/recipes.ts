export type ToolUpgradeKey = 'hoe' | 'axe' | 'pickaxe';
export type FacilityKey = 'barrel' | 'farmExpanded';
export type SprinklerKind = 'basic' | 'quality';
export type RecipeCategory = 'upgrade' | 'facility';
export type RecipeId =
  | 'upgrade_hoe'
  | 'upgrade_axe'
  | 'upgrade_pickaxe'
  | 'build_barrel'
  | 'expand_farm'
  | 'craft_sprinkler_basic'
  | 'craft_sprinkler_quality';

/** Gold Star quality probabilities & bonuses */
export const GOLD_BASE_CHANCE = 0.2;
export const GOLD_COZY_THRESHOLD = 50;
export const GOLD_COZY_BONUS = 0.05;
export const GOLD_TOOL_BONUS = 0.05;
export const GOLD_ALMANAC_BONUS = 0.05;
export const GOLD_PRICE_MULTIPLIER = 1.5;
export const GOLD_STAMINA_MULTIPLIER = 1.3;

export interface ResourceCost {
  wood: number;
  stone: number;
  gold: number;
}

export interface RecipeConfig {
  id: RecipeId;
  category: RecipeCategory;
  name: string;
  subtitle: string;
  effectText: string;
  cost: ResourceCost;
  iconImg?: string;
  iconEmoji?: string;
  toolKey?: ToolUpgradeKey;
  facilityKey?: FacilityKey;
  sprinklerKind?: SprinklerKind;
  repeatable?: boolean;
}

export const MALT_DRINK_WHEAT_COST = 2;
export const MALT_DRINK_SELL_PRICE = 96; // 2x value of 2 Wheat (2 * 24 * 2)

export const STAMINA_COSTS = {
  till: 2,
  water: 2,
  chop: 5,
  mine: 5,
} as const;

export const RECIPES: RecipeConfig[] = [
  {
    id: 'upgrade_hoe',
    category: 'upgrade',
    name: '强化锄头 (Lv.2)',
    subtitle: '精钢宽刃农锄',
    effectText: '一次翻耕自身前方 1×3 格农田',
    cost: { wood: 10, stone: 5, gold: 80 },
    iconImg: 'assets/ui/tools/tool-hoe-upgraded.png',
    toolKey: 'hoe',
  },
  {
    id: 'upgrade_axe',
    category: 'upgrade',
    name: '强化斧头 (Lv.2)',
    subtitle: '锻打伐木重斧',
    effectText: '砍树双倍伤害（2点/下）且额外掉落 +1 木头',
    cost: { wood: 8, stone: 8, gold: 60 },
    iconImg: 'assets/ui/tools/tool-axe-upgraded.png',
    toolKey: 'axe',
  },
  {
    id: 'upgrade_pickaxe',
    category: 'upgrade',
    name: '强化矿镐 (Lv.2)',
    subtitle: '淬火精钢矿镐',
    effectText: '挖矿双倍伤害（2点/下）且额外掉落 +1 石头',
    cost: { wood: 8, stone: 8, gold: 60 },
    iconImg: 'assets/ui/tools/tool-pickaxe-upgraded.png',
    toolKey: 'pickaxe',
  },
  {
    id: 'build_barrel',
    category: 'facility',
    name: '酿造木桶',
    subtitle: '农场酿造工坊',
    effectText: `放入 ${MALT_DRINK_WHEAT_COST} 份小麦，过夜酿成 1 瓶麦芽饮品（售价 ${MALT_DRINK_SELL_PRICE}G，翻倍收益）`,
    cost: { wood: 12, stone: 6, gold: 0 },
    iconEmoji: '🛢️',
    facilityKey: 'barrel',
  },
  {
    id: 'expand_farm',
    category: 'facility',
    name: '扩建农田块 (8×8)',
    subtitle: '开垦外圈肥沃良田',
    effectText: '将可耕种农田从 6×6（36格）永久扩展至 8×8（64格）',
    cost: { wood: 15, stone: 10, gold: 120 },
    iconEmoji: '🌾',
    facilityKey: 'farmExpanded',
  },
  {
    id: 'craft_sprinkler_basic',
    category: 'facility',
    name: '基础洒水器',
    subtitle: '十字 4 格自动浇灌',
    effectText: '每天早上自动浇灌自身上下左右 4 格农田（可重复制造）',
    cost: { wood: 6, stone: 8, gold: 50 },
    iconEmoji: '🚿',
    sprinklerKind: 'basic',
    repeatable: true,
  },
  {
    id: 'craft_sprinkler_quality',
    category: 'facility',
    name: '高级洒水器',
    subtitle: '3×3 八格自动浇灌',
    effectText: '每天早上自动浇灌自身周围 3×3 共 8 格农田（可重复制造）',
    cost: { wood: 10, stone: 15, gold: 150 },
    iconEmoji: '✨',
    sprinklerKind: 'quality',
    repeatable: true,
  },
];

export const RECIPE_MAP: Record<RecipeId, RecipeConfig> = RECIPES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<RecipeId, RecipeConfig>
);
