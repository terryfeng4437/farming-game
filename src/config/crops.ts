export type CropId =
  | 'wheat'
  | 'cabbage'
  | 'pumpkin'
  | 'tomato'
  | 'carrot'
  | 'watermelon'
  | 'corn';

export interface CropConfig {
  id: CropId;
  name: string;
  englishName: string;
  icon: string;
  seedPrice: number;
  sellPrice: number;
  daysToMature: number;
  stageModels: string[];
  stageTargetHeights: number[];
  /** Optional multi-instance cluster offsets inside a 2x2 soil tile for crops that look nicer as a patch */
  clusterOffsets?: Array<[number, number]>;
  /** Optional Town Restoration stage required before seeds unlock in shop */
  requiresRestorationStage?: number;
  description: string;
}

export const CROP_ORDER: CropId[] = [
  'wheat',
  'cabbage',
  'pumpkin',
  'tomato',
  'carrot',
  'watermelon',
  'corn',
];

export const CROPS: Record<CropId, CropConfig> = {
  wheat: {
    id: 'wheat',
    name: '小麦',
    englishName: 'Wheat',
    icon: '🌾',
    seedPrice: 10,
    sellPrice: 24,
    daysToMature: 2,
    stageModels: [
      'assets/farm/Wheat_Stage1.glb',
      'assets/farm/Wheat_Stage2.glb',
      'assets/farm/Wheat_Stage3.glb',
    ],
    stageTargetHeights: [0.42, 0.78, 1.15],
    clusterOffsets: [
      [-0.36, -0.34],
      [0.36, -0.32],
      [-0.34, 0.36],
      [0.36, 0.34],
    ],
    description: '生长迅速、回本快的新手首选作物。',
  },
  cabbage: {
    id: 'cabbage',
    name: '卷心菜',
    englishName: 'Cabbage',
    icon: '🥬',
    seedPrice: 20,
    sellPrice: 52,
    daysToMature: 3,
    stageModels: [
      'assets/farm/Cabbage_Stage1.glb',
      'assets/farm/Cabbage_Stage2.glb',
      'assets/farm/Cabbage_Stage3.glb',
    ],
    stageTargetHeights: [0.34, 0.56, 0.78],
    clusterOffsets: [
      [-0.38, -0.36],
      [0.38, 0.36],
    ],
    description: '叶片饱满翠绿，集市里很受欢迎。',
  },
  pumpkin: {
    id: 'pumpkin',
    name: '南瓜',
    englishName: 'Pumpkin',
    icon: '🎃',
    seedPrice: 35,
    sellPrice: 105,
    daysToMature: 4,
    stageModels: [
      'assets/farm/Pumpkin_Stage1.glb',
      'assets/farm/Pumpkin_Stage2.glb',
      'assets/farm/Pumpkin_Stage3.glb',
    ],
    stageTargetHeights: [0.38, 0.62, 0.92],
    description: '生长期稍长，但成熟后能卖出高价。',
  },
  tomato: {
    id: 'tomato',
    name: '番茄',
    englishName: 'Tomato',
    icon: '🍅',
    seedPrice: 25,
    sellPrice: 68,
    daysToMature: 3,
    stageModels: [
      'assets/crops_fbx/Tomato_1.fbx',
      'assets/crops_fbx/Tomato_2.fbx',
      'assets/crops_fbx/Tomato_3.fbx',
      'assets/crops_fbx/Tomato_4.fbx',
    ],
    stageTargetHeights: [0.36, 0.64, 0.92, 1.18],
    clusterOffsets: [
      [-0.35, -0.22],
      [0.35, 0.24],
    ],
    description: '枝头挂满红彤彤果实的四阶段番茄藤。',
  },
  carrot: {
    id: 'carrot',
    name: '胡萝卜',
    englishName: 'Carrot',
    icon: '🥕',
    seedPrice: 18,
    sellPrice: 48,
    daysToMature: 3,
    stageModels: [
      'assets/crops_fbx/Carrot_1.fbx',
      'assets/crops_fbx/Carrot_2.fbx',
      'assets/crops_fbx/Carrot_3.fbx',
      'assets/crops_fbx/Carrot_4.fbx',
    ],
    stageTargetHeights: [0.28, 0.45, 0.62, 0.78],
    clusterOffsets: [
      [-0.36, -0.34],
      [0.36, -0.34],
      [-0.36, 0.34],
      [0.36, 0.34],
    ],
    description: '清脆甘甜的田园根茎，四阶段清晰生长。',
  },
  watermelon: {
    id: 'watermelon',
    name: '西瓜',
    englishName: 'Watermelon',
    icon: '🍉',
    seedPrice: 55,
    sellPrice: 165,
    daysToMature: 4,
    stageModels: [
      'assets/crops_fbx/Watermelon_1.fbx',
      'assets/crops_fbx/Watermelon_2.fbx',
      'assets/crops_fbx/Watermelon_3.fbx',
      'assets/crops_fbx/Watermelon_4.fbx',
    ],
    stageTargetHeights: [0.3, 0.52, 0.72, 0.92],
    requiresRestorationStage: 1,
    description: '小镇阶段 1 解锁的高价夏日甜瓜，成熟后硕大甘甜。',
  },
  corn: {
    id: 'corn',
    name: '玉米',
    englishName: 'Corn',
    icon: '🌽',
    seedPrice: 45,
    sellPrice: 135,
    daysToMature: 3,
    stageModels: [
      'assets/crops_fbx/Corn_1.fbx',
      'assets/crops_fbx/Corn_2.fbx',
      'assets/crops_fbx/Corn_3.fbx',
      'assets/crops_fbx/Corn_4.fbx',
    ],
    stageTargetHeights: [0.38, 0.72, 1.05, 1.38],
    clusterOffsets: [
      [-0.36, -0.34],
      [0.36, -0.32],
      [-0.34, 0.36],
      [0.36, 0.34],
    ],
    requiresRestorationStage: 1,
    description: '小镇阶段 1 解锁的金黄玉米，高挑饱满、收益丰厚。',
  },
};

export function getCropStageInfo(
  cropId: CropId,
  daysGrown: number
): { stageIndex: number; scaleBoost: number; isMature: boolean } {
  const cfg = CROPS[cropId];
  const lastIdx = cfg.stageModels.length - 1;
  if (daysGrown >= cfg.daysToMature) {
    return { stageIndex: lastIdx, scaleBoost: 1, isMature: true };
  }
  const progress = Math.max(0, daysGrown) / cfg.daysToMature;
  const rawIdx = Math.floor(progress * lastIdx);
  const stageIndex = Math.min(lastIdx - 1, Math.max(0, rawIdx));

  // Subtle scale boost when multiple days share a visual mesh stage
  const stageSpan = 1 / Math.max(1, lastIdx);
  const withinStage = (progress - stageIndex * stageSpan) / stageSpan;
  const scaleBoost = 0.9 + Math.min(1, Math.max(0, withinStage)) * 0.22;

  return { stageIndex, scaleBoost, isMature: false };
}
