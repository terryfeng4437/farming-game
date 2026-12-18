export type ToolUpgradeKey = 'hoe' | 'axe' | 'pickaxe';
export type FacilityKey = 'barrel' | 'farmExpanded';
export type RecipeCategory = 'upgrade' | 'facility';
export type RecipeId =
  | 'upgrade_hoe'
  | 'upgrade_axe'
  | 'upgrade_pickaxe'
  | 'build_barrel'
  | 'expand_farm';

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
];

export const RECIPE_MAP: Record<RecipeId, RecipeConfig> = RECIPES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<RecipeId, RecipeConfig>
);
