import type { ItemKey } from './items';
import type { TranslationKey } from '../i18n';

export type RestorationStageNum = 0 | 1 | 2 | 3;

export interface RestorationRequirement {
  id: string;
  kind: 'item' | 'gold' | 'any_gold_star';
  itemKey?: ItemKey;
  amount: number;
}

export interface RestorationStageDef {
  stage: 1 | 2 | 3;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  rewardKey: TranslationKey;
  requirements: RestorationRequirement[];
}

export const RESTORATION_SELL_BONUS = 0.15; // Stage 2 permanent +15% crop & dish sell price
export const RESTORATION_STAMINA_BONUS = 30; // Stage 3 permanent +30 daily max stamina

export const RESTORATION_STAGES: RestorationStageDef[] = [
  {
    stage: 1,
    titleKey: 'restore.stage1.title',
    descKey: 'restore.stage1.desc',
    rewardKey: 'restore.stage1.reward',
    requirements: [
      { id: 's1_wood', kind: 'item', itemKey: 'wood', amount: 20 },
      { id: 's1_stone', kind: 'item', itemKey: 'stone', amount: 15 },
      { id: 's1_wheat', kind: 'item', itemKey: 'wheat', amount: 5 },
    ],
  },
  {
    stage: 2,
    titleKey: 'restore.stage2.title',
    descKey: 'restore.stage2.desc',
    rewardKey: 'restore.stage2.reward',
    requirements: [
      { id: 's2_pumpkin', kind: 'item', itemKey: 'pumpkin', amount: 8 },
      { id: 's2_fish', kind: 'item', itemKey: 'fish', amount: 4 },
      { id: 's2_bread', kind: 'item', itemKey: 'bread', amount: 3 },
      { id: 's2_gold', kind: 'gold', amount: 200 },
    ],
  },
  {
    stage: 3,
    titleKey: 'restore.stage3.title',
    descKey: 'restore.stage3.desc',
    rewardKey: 'restore.stage3.reward',
    requirements: [
      { id: 's3_pie', kind: 'item', itemKey: 'pie', amount: 3 },
      { id: 's3_bigFish', kind: 'item', itemKey: 'bigFish', amount: 2 },
      { id: 's3_anyGold', kind: 'any_gold_star', amount: 5 },
      { id: 's3_gold', kind: 'gold', amount: 500 },
    ],
  },
];

export function getRestorationStageDef(stage: 1 | 2 | 3): RestorationStageDef {
  return RESTORATION_STAGES[stage - 1];
}
