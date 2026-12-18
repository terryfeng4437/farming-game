import { CROPS, type CropId } from './crops';
import { DISHES, type DishId } from './cooking';
import { MALT_DRINK_SELL_PRICE, type RecipeId } from './recipes';
import type { FurnitureId } from './furniture';
import { t, type TranslationKey } from '../i18n';

export type ProduceId = 'egg' | 'milk';
export type WildItemId = 'mushroom' | 'berry' | 'fish' | 'bigFish';
export type ItemKey = CropId | ProduceId | WildItemId | 'wood' | 'stone' | 'malt' | DishId;

export interface ItemMeta {
  name: string;
  icon: string;
  sellPrice: number;
}

export const PRODUCE: Record<ProduceId, ItemMeta & { modelUrl: string }> = {
  egg: { name: '鸡蛋', icon: '🥚', sellPrice: 15, modelUrl: 'assets/food/egg.glb' },
  milk: { name: '牛奶', icon: '🥛', sellPrice: 25, modelUrl: 'assets/food/carton.glb' },
};

export const WILD_ITEM_ORDER: WildItemId[] = ['mushroom', 'berry', 'fish', 'bigFish'];

export const WILD_ITEMS: Record<WildItemId, ItemMeta & { modelUrl: string }> = {
  mushroom: { name: '野蘑菇', icon: '🍄', sellPrice: 35, modelUrl: 'assets/crops_fbx/Mushroom_4.fbx' },
  berry: { name: '森林浆果', icon: '🫐', sellPrice: 30, modelUrl: 'assets/crops_fbx/BushBerries_4.fbx' },
  fish: { name: '河鱼', icon: '🐟', sellPrice: 45, modelUrl: 'assets/tools/fish.glb' },
  bigFish: { name: '大金河鱼', icon: '🐠', sellPrice: 110, modelUrl: 'assets/tools/fish-large.glb' },
};

export function isWildItemId(key: string): key is WildItemId {
  return key in WILD_ITEMS;
}

export function getCropName(id: CropId): string {
  return t(`crop.${id}.name` as TranslationKey);
}

export function getDishName(id: DishId): string {
  return t(`dish.${id}.name` as TranslationKey);
}

export function getFurnitureName(id: FurnitureId): string {
  return t(`furn.${id}` as TranslationKey);
}

export function getRecipeName(id: RecipeId): string {
  return t(`recipe.${id}.name` as TranslationKey);
}

export function getRecipeEffect(id: RecipeId): string {
  return t(`recipe.${id}.effect` as TranslationKey);
}

export function getOrderNpcName(templateId: string): string {
  return t(`order.${templateId}.npc` as TranslationKey);
}

export function getOrderTitleText(templateId: string): string {
  return t(`order.${templateId}.title` as TranslationKey);
}

export function getItemMeta(key: ItemKey): ItemMeta {
  if (key in CROPS) {
    const c = CROPS[key as CropId];
    return { name: getCropName(key as CropId), icon: c.icon, sellPrice: c.sellPrice };
  }
  if (key in DISHES) {
    const d = DISHES[key as DishId];
    return { name: getDishName(key as DishId), icon: d.icon, sellPrice: d.sellPrice };
  }
  if (key === 'egg' || key === 'milk') {
    return { ...PRODUCE[key], name: t(`item.${key}` as TranslationKey) };
  }
  if (isWildItemId(key)) {
    return { ...WILD_ITEMS[key], name: t(`item.${key}` as TranslationKey) };
  }
  if (key === 'wood') return { name: t('item.wood'), icon: '🪵', sellPrice: 0 };
  if (key === 'stone') return { name: t('item.stone'), icon: '🪨', sellPrice: 0 };
  return { name: t('item.malt'), icon: '🍺', sellPrice: MALT_DRINK_SELL_PRICE };
}
