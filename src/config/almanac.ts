import { CROP_ORDER } from './crops';
import { DISH_ORDER } from './cooking';
import { FURNITURE, type FurnitureId } from './furniture';
import type { TranslationKey } from '../i18n';

export type AlmanacCategory = 'crops' | 'dishes' | 'forage' | 'farm' | 'furniture';

export interface AlmanacEntryDef {
  id: string;
  category: AlmanacCategory;
  canBeGold: boolean;
  clueKey: TranslationKey;
}

export interface AlmanacMilestoneDef {
  percent: 25 | 50 | 75 | 100;
  rewardGold: number;
  grantsGoldBonus?: boolean;
  grantsLegendaryBadge?: boolean;
}

export const ALMANAC_CATEGORIES: AlmanacCategory[] = [
  'crops',
  'dishes',
  'forage',
  'farm',
  'furniture',
];

export const ALMANAC_MILESTONES: AlmanacMilestoneDef[] = [
  { percent: 25, rewardGold: 150 },
  { percent: 50, rewardGold: 300, grantsGoldBonus: true },
  { percent: 75, rewardGold: 600 },
  { percent: 100, rewardGold: 1500, grantsLegendaryBadge: true },
];

const CROP_ENTRIES: AlmanacEntryDef[] = CROP_ORDER.map((id) => ({
  id,
  category: 'crops',
  canBeGold: true,
  clueKey: 'almanac.clueCrop',
}));

const DISH_ENTRIES: AlmanacEntryDef[] = DISH_ORDER.map((id) => ({
  id,
  category: 'dishes',
  canBeGold: true,
  clueKey: 'almanac.clueDish',
}));

const FORAGE_ENTRIES: AlmanacEntryDef[] = [
  { id: 'fish', category: 'forage', canBeGold: true, clueKey: 'almanac.clueFish' },
  { id: 'bigFish', category: 'forage', canBeGold: true, clueKey: 'almanac.clueFish' },
  { id: 'mushroom', category: 'forage', canBeGold: true, clueKey: 'almanac.clueWoods' },
  { id: 'berry', category: 'forage', canBeGold: true, clueKey: 'almanac.clueWoods' },
  { id: 'wood', category: 'forage', canBeGold: false, clueKey: 'almanac.clueWood' },
  { id: 'stone', category: 'forage', canBeGold: false, clueKey: 'almanac.clueStone' },
];

const FARM_ENTRIES: AlmanacEntryDef[] = [
  { id: 'egg', category: 'farm', canBeGold: true, clueKey: 'almanac.clueEgg' },
  { id: 'milk', category: 'farm', canBeGold: true, clueKey: 'almanac.clueMilk' },
  { id: 'malt', category: 'farm', canBeGold: false, clueKey: 'almanac.clueMalt' },
];

const FURNITURE_ENTRIES: AlmanacEntryDef[] = (Object.keys(FURNITURE) as FurnitureId[]).map(
  (id) => ({
    id,
    category: 'furniture',
    canBeGold: false,
    clueKey: 'almanac.clueFurniture',
  })
);

export const ALMANAC_ENTRIES: AlmanacEntryDef[] = [
  ...CROP_ENTRIES,
  ...DISH_ENTRIES,
  ...FORAGE_ENTRIES,
  ...FARM_ENTRIES,
  ...FURNITURE_ENTRIES,
];

export const ALMANAC_ENTRY_MAP: Record<string, AlmanacEntryDef> = ALMANAC_ENTRIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, AlmanacEntryDef>
);
