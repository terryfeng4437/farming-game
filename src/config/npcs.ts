import type { ItemKey } from './items';
import type { TranslationKey } from '../i18n';

export type NpcId = 'seed' | 'carpenter' | 'mayor';

export interface NpcConfig {
  id: NpcId;
  icon: string;
  nameKey: TranslationKey;
  roleKey: TranslationKey;
  lovedGifts: ItemKey[];
  perkKey: TranslationKey;
  chatKeys: TranslationKey[];
  lovedReplyKey: TranslationKey;
  normalReplyKey: TranslationKey;
}

export const MAX_FRIENDSHIP_POINTS = 500;
export const POINTS_PER_HEART = 100;
export const MAX_HEARTS = 5;

export const DAILY_CHAT_POINTS = 15;
export const NORMAL_GIFT_POINTS = 25;
export const NORMAL_GIFT_GOLD_BONUS = 15;
export const LOVED_GIFT_POINTS = 50;
export const LOVED_GIFT_GOLD_BONUS = 20;

export const NPC_PERK_SEED_DISCOUNT = 0.2; // 20% off seeds at 5 hearts with Seed Merchant
export const NPC_PERK_FURNITURE_DISCOUNT = 0.2; // 20% off furniture at 5 hearts with Carpenter
export const NPC_PERK_ORDER_BONUS = 0.25; // +25% daily order gold at 5 hearts with Mayor

export const NPC_ORDER: NpcId[] = ['seed', 'carpenter', 'mayor'];

export const NPCS: Record<NpcId, NpcConfig> = {
  seed: {
    id: 'seed',
    icon: '🌱',
    nameKey: 'npc.seedName',
    roleKey: 'npc.seedRole',
    lovedGifts: ['salad', 'pie'],
    perkKey: 'npc.seedPerk',
    chatKeys: ['npc.seedChat1', 'npc.seedChat2', 'npc.seedChat3'],
    lovedReplyKey: 'npc.seedLoved',
    normalReplyKey: 'npc.seedNormal',
  },
  carpenter: {
    id: 'carpenter',
    icon: '🪑',
    nameKey: 'npc.carpenterName',
    roleKey: 'npc.carpenterRole',
    lovedGifts: ['soup', 'malt'],
    perkKey: 'npc.carpenterPerk',
    chatKeys: ['npc.carpenterChat1', 'npc.carpenterChat2', 'npc.carpenterChat3'],
    lovedReplyKey: 'npc.carpenterLoved',
    normalReplyKey: 'npc.carpenterNormal',
  },
  mayor: {
    id: 'mayor',
    icon: '👴',
    nameKey: 'npc.mayorName',
    roleKey: 'npc.mayorRole',
    lovedGifts: ['grilledFish', 'cheese', 'bigFish'],
    perkKey: 'npc.mayorPerk',
    chatKeys: [
      'npc.mayorLine1',
      'npc.mayorLine2',
      'npc.mayorLine3',
      'npc.mayorLine4',
      'npc.mayorLine5',
    ],
    lovedReplyKey: 'npc.mayorLoved',
    normalReplyKey: 'npc.mayorNormal',
  },
};
