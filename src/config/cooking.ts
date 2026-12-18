import type { ItemKey } from './items';

export type DishId =
  | 'bread'
  | 'salad'
  | 'soup'
  | 'pie'
  | 'cheese'
  | 'mushroomSoup'
  | 'berryPie'
  | 'grilledFish';

export interface DishConfig {
  id: DishId;
  name: string;
  icon: string;
  modelUrl: string;
  ingredients: Partial<Record<ItemKey, number>>;
  staminaRestore: number;
  sellPrice: number;
  description: string;
}

export const DISH_ORDER: DishId[] = [
  'bread',
  'salad',
  'soup',
  'pie',
  'cheese',
  'mushroomSoup',
  'berryPie',
  'grilledFish',
];

export const DISHES: Record<DishId, DishConfig> = {
  bread: {
    id: 'bread',
    name: '乡村面包',
    icon: '🍞',
    modelUrl: 'assets/food/bread.glb',
    ingredients: { wheat: 2 },
    staminaRestore: 25,
    sellPrice: 35,
    description: '麦香扑鼻的松软面包，下地干活前来一块。',
  },
  salad: {
    id: 'salad',
    name: '田园沙拉',
    icon: '🥗',
    modelUrl: 'assets/food/salad.glb',
    ingredients: { cabbage: 1, tomato: 1 },
    staminaRestore: 35,
    sellPrice: 60,
    description: '清脆卷心菜配多汁番茄，清爽解乏。',
  },
  soup: {
    id: 'soup',
    name: '暖心蔬菜汤',
    icon: '🍲',
    modelUrl: 'assets/food/bowl-soup.glb',
    ingredients: { carrot: 1, tomato: 1, wood: 1 },
    staminaRestore: 45,
    sellPrice: 75,
    description: '用柴火慢炖的胡萝卜番茄汤，暖胃又暖心。',
  },
  pie: {
    id: 'pie',
    name: '金黄南瓜派',
    icon: '🥧',
    modelUrl: 'assets/food/pie.glb',
    ingredients: { pumpkin: 1, wheat: 1, egg: 1 },
    staminaRestore: 60,
    sellPrice: 130,
    description: '酥皮金黄、南瓜香甜，村里人最爱的招牌甜点。',
  },
  cheese: {
    id: 'cheese',
    name: '农场芝士拼盘',
    icon: '🧀',
    modelUrl: 'assets/food/cheese.glb',
    ingredients: { milk: 2 },
    staminaRestore: 50,
    sellPrice: 95,
    description: '新鲜牛奶发酵而成的浓郁芝士。',
  },
  mushroomSoup: {
    id: 'mushroomSoup',
    name: '森林蘑菇汤',
    icon: '🍄',
    modelUrl: 'assets/food/bowl-broth.glb',
    ingredients: { mushroom: 2, wood: 1 },
    staminaRestore: 50,
    sellPrice: 115,
    description: '用迷雾森林新鲜采摘的野蘑菇慢炖而成，鲜香扑鼻。',
  },
  berryPie: {
    id: 'berryPie',
    name: '森林浆果派',
    icon: '🫐',
    modelUrl: 'assets/food/mincemeat-pie.glb',
    ingredients: { berry: 2, wheat: 1 },
    staminaRestore: 55,
    sellPrice: 125,
    description: '酸甜多汁的野生浆果烘烤出的酥脆果派。',
  },
  grilledFish: {
    id: 'grilledFish',
    name: '鲜美烤鱼',
    icon: '🐟',
    modelUrl: 'assets/tools/fish.glb',
    ingredients: { fish: 1, wood: 1 },
    staminaRestore: 55,
    sellPrice: 140,
    description: '湖畔现钓河鱼炭火慢烤，外酥里嫩，回体力极佳！',
  },
};

export function isDishId(key: string): key is DishId {
  return key in DISHES;
}
