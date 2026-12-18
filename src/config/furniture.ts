export type FurnitureId =
  | 'bedSingle'
  | 'kitchenStove'
  | 'tableRound'
  | 'bedDouble'
  | 'loungeSofa'
  | 'loungeDesignSofa'
  | 'loungeChairRelax'
  | 'tableCoffee'
  | 'rugRound'
  | 'rugRectangle'
  | 'bookcaseOpen'
  | 'bookcaseClosedWide'
  | 'pottedPlant'
  | 'plantSmall1'
  | 'lampRoundFloor'
  | 'lampRoundTable'
  | 'televisionModern'
  | 'kitchenFridge'
  | 'tableCloth'
  | 'chairCushion'
  | 'radio'
  | 'bear';

export interface FurnitureConfig {
  id: FurnitureId;
  name: string;
  modelUrl: string;
  iconUrl: string;
  price: number;
  cozy: number;
  /** Grid footprint in 2x2 tiles at rotation 0: width (X) x depth (Z) */
  sizeX: number;
  sizeZ: number;
  /** Normalization target size in world units */
  targetSize: number;
  fitMode: 'height' | 'width' | 'max';
  isRug?: boolean;
  hasLight?: boolean;
  interactRole?: 'bed' | 'stove' | 'weather';
  /** Shown in Furniture Catalog shop */
  purchasable: boolean;
  description: string;
}

export interface PlacedFurnitureItem {
  uid: string;
  id: FurnitureId;
  gx: number;
  gz: number;
  /** 0, 1, 2, 3 -> clockwise 90 degree steps */
  rot: 0 | 1 | 2 | 3;
}

export const FURNITURE: Record<FurnitureId, FurnitureConfig> = {
  bedSingle: {
    id: 'bedSingle',
    name: '温馨单人床',
    modelUrl: 'assets/furniture/bedSingle.glb',
    iconUrl: 'assets/ui/furniture/bedSingle_SE.png',
    price: 80,
    cozy: 10,
    sizeX: 1,
    sizeZ: 2,
    targetSize: 3.45,
    fitMode: 'width',
    interactRole: 'bed',
    purchasable: false,
    description: '农舍标配木床，靠近互动即可睡到次日清晨。',
  },
  kitchenStove: {
    id: 'kitchenStove',
    name: '家用厨房灶台',
    modelUrl: 'assets/furniture/kitchenStove.glb',
    iconUrl: 'assets/ui/furniture/kitchenStove_SE.png',
    price: 100,
    cozy: 10,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 1.95,
    fitMode: 'height',
    interactRole: 'stove',
    purchasable: false,
    description: '室内厨具，靠近互动即可在家烹饪料理。',
  },
  tableRound: {
    id: 'tableRound',
    name: '圆木小茶桌',
    modelUrl: 'assets/furniture/tableRound.glb',
    iconUrl: 'assets/ui/furniture/tableRound_SE.png',
    price: 45,
    cozy: 6,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 2.15,
    fitMode: 'width',
    purchasable: true,
    description: '小巧温润的原木圆桌，百搭又温馨。',
  },
  bedDouble: {
    id: 'bedDouble',
    name: '豪华双人床',
    modelUrl: 'assets/furniture/bedDouble.glb',
    iconUrl: 'assets/ui/furniture/bedDouble_SE.png',
    price: 180,
    cozy: 25,
    sizeX: 2,
    sizeZ: 2,
    targetSize: 3.85,
    fitMode: 'width',
    interactRole: 'bed',
    purchasable: true,
    description: '宽大柔软的双人床，互动睡觉且大幅提升温馨度。',
  },
  loungeSofa: {
    id: 'loungeSofa',
    name: '舒适布艺沙发',
    modelUrl: 'assets/furniture/loungeSofa.glb',
    iconUrl: 'assets/ui/furniture/loungeSofa_SE.png',
    price: 120,
    cozy: 18,
    sizeX: 2,
    sizeZ: 1,
    targetSize: 3.7,
    fitMode: 'width',
    purchasable: true,
    description: '松软靠垫的客厅双人沙发，劳作后小憩首选。',
  },
  loungeDesignSofa: {
    id: 'loungeDesignSofa',
    name: '现代休闲沙发',
    modelUrl: 'assets/furniture/loungeDesignSofa.glb',
    iconUrl: 'assets/ui/furniture/loungeDesignSofa_SE.png',
    price: 150,
    cozy: 22,
    sizeX: 2,
    sizeZ: 1,
    targetSize: 3.75,
    fitMode: 'width',
    purchasable: true,
    description: '简约设计感沙发，让小屋瞬间充满格调。',
  },
  loungeChairRelax: {
    id: 'loungeChairRelax',
    name: '懒人休闲椅',
    modelUrl: 'assets/furniture/loungeChairRelax.glb',
    iconUrl: 'assets/ui/furniture/loungeChairRelax_SE.png',
    price: 75,
    cozy: 12,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 1.75,
    fitMode: 'height',
    purchasable: true,
    description: '靠窗放一张，伴着夕阳看书最惬意。',
  },
  tableCoffee: {
    id: 'tableCoffee',
    name: '原木茶几',
    modelUrl: 'assets/furniture/tableCoffee.glb',
    iconUrl: 'assets/ui/furniture/tableCoffee_SE.png',
    price: 65,
    cozy: 10,
    sizeX: 2,
    sizeZ: 1,
    targetSize: 3.1,
    fitMode: 'width',
    purchasable: true,
    description: '配在沙发前方的低矮原木茶几。',
  },
  rugRound: {
    id: 'rugRound',
    name: '圆形编织地毯',
    modelUrl: 'assets/furniture/rugRound.glb',
    iconUrl: 'assets/ui/furniture/rugRound_SE.png',
    price: 55,
    cozy: 12,
    sizeX: 2,
    sizeZ: 2,
    targetSize: 4.1,
    fitMode: 'width',
    isRug: true,
    purchasable: true,
    description: '可铺在沙发和桌子底下的柔软圆地毯。',
  },
  rugRectangle: {
    id: 'rugRectangle',
    name: '长方形暖色地毯',
    modelUrl: 'assets/furniture/rugRectangle.glb',
    iconUrl: 'assets/ui/furniture/rugRectangle_SE.png',
    price: 50,
    cozy: 10,
    sizeX: 2,
    sizeZ: 1,
    targetSize: 3.85,
    fitMode: 'width',
    isRug: true,
    purchasable: true,
    description: '暖色调地毯，让木地板更有家的温度。',
  },
  bookcaseOpen: {
    id: 'bookcaseOpen',
    name: '满架木书柜',
    modelUrl: 'assets/furniture/bookcaseOpen.glb',
    iconUrl: 'assets/ui/furniture/bookcaseOpen_SE.png',
    price: 110,
    cozy: 16,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 3.1,
    fitMode: 'height',
    purchasable: true,
    description: '摆满农艺典籍与食谱的实木书柜。',
  },
  bookcaseClosedWide: {
    id: 'bookcaseClosedWide',
    name: '宽体储物柜',
    modelUrl: 'assets/furniture/bookcaseClosedWide.glb',
    iconUrl: 'assets/ui/furniture/bookcaseClosedWide_SE.png',
    price: 130,
    cozy: 18,
    sizeX: 2,
    sizeZ: 1,
    targetSize: 3.6,
    fitMode: 'width',
    purchasable: true,
    description: '沉稳大方的实木边柜，收纳杂物井井有条。',
  },
  pottedPlant: {
    id: 'pottedPlant',
    name: '室内大盆栽',
    modelUrl: 'assets/furniture/pottedPlant.glb',
    iconUrl: 'assets/ui/furniture/pottedPlant_SE.png',
    price: 45,
    cozy: 10,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 2.2,
    fitMode: 'height',
    purchasable: true,
    description: '生机勃勃的观叶植物，点亮房间角落。',
  },
  plantSmall1: {
    id: 'plantSmall1',
    name: '迷你绿植盆栽',
    modelUrl: 'assets/furniture/plantSmall1.glb',
    iconUrl: 'assets/ui/furniture/plantSmall1_SE.png',
    price: 30,
    cozy: 6,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 1.35,
    fitMode: 'height',
    purchasable: true,
    description: '小巧可爱的室内盆栽，清新治愈。',
  },
  lampRoundFloor: {
    id: 'lampRoundFloor',
    name: '暖光落地灯',
    modelUrl: 'assets/furniture/lampRoundFloor.glb',
    iconUrl: 'assets/ui/furniture/lampRoundFloor_SE.png',
    price: 80,
    cozy: 14,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 3.2,
    fitMode: 'height',
    hasLight: true,
    purchasable: true,
    description: '自带温暖橙色灯光，照亮夜晚的房间。',
  },
  lampRoundTable: {
    id: 'lampRoundTable',
    name: '复古小台灯',
    modelUrl: 'assets/furniture/lampRoundTable.glb',
    iconUrl: 'assets/ui/furniture/lampRoundTable_SE.png',
    price: 50,
    cozy: 9,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 1.5,
    fitMode: 'height',
    hasLight: true,
    purchasable: true,
    description: '自带柔和暖光的小巧灯具。',
  },
  televisionModern: {
    id: 'televisionModern',
    name: '客厅电视机',
    modelUrl: 'assets/furniture/televisionModern.glb',
    iconUrl: 'assets/ui/furniture/televisionModern_SE.png',
    price: 160,
    cozy: 20,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 2.0,
    fitMode: 'height',
    interactRole: 'weather',
    purchasable: true,
    description: '晚上看看天气预报和田园节目。',
  },
  kitchenFridge: {
    id: 'kitchenFridge',
    name: '复古大冰箱',
    modelUrl: 'assets/furniture/kitchenFridge.glb',
    iconUrl: 'assets/ui/furniture/kitchenFridge_SE.png',
    price: 135,
    cozy: 16,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 3.0,
    fitMode: 'height',
    purchasable: true,
    description: '保鲜蔬菜水果与鲜奶的厨房好帮手。',
  },
  tableCloth: {
    id: 'tableCloth',
    name: '田园餐桌',
    modelUrl: 'assets/furniture/tableCloth.glb',
    iconUrl: 'assets/ui/furniture/tableCloth_SE.png',
    price: 95,
    cozy: 14,
    sizeX: 2,
    sizeZ: 1,
    targetSize: 3.5,
    fitMode: 'width',
    purchasable: true,
    description: '铺着素雅桌布的餐厅大木桌。',
  },
  chairCushion: {
    id: 'chairCushion',
    name: '软垫木餐椅',
    modelUrl: 'assets/furniture/chairCushion.glb',
    iconUrl: 'assets/ui/furniture/chairCushion_SE.png',
    price: 40,
    cozy: 8,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 1.75,
    fitMode: 'height',
    purchasable: true,
    description: '配在餐桌旁边的舒适软垫木椅。',
  },
  radio: {
    id: 'radio',
    name: '复古收音机',
    modelUrl: 'assets/furniture/radio.glb',
    iconUrl: 'assets/ui/furniture/radio_SE.png',
    price: 60,
    cozy: 11,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 1.15,
    fitMode: 'height',
    interactRole: 'weather',
    purchasable: true,
    description: '播放轻柔乡村民谣的木壳老式收音机。',
  },
  bear: {
    id: 'bear',
    name: '泰迪熊玩偶',
    modelUrl: 'assets/furniture/bear.glb',
    iconUrl: 'assets/ui/furniture/bear_SE.png',
    price: 85,
    cozy: 15,
    sizeX: 1,
    sizeZ: 1,
    targetSize: 1.55,
    fitMode: 'height',
    purchasable: true,
    description: '软萌治愈的毛绒小熊，大幅提升居家幸福感。',
  },
};

export const FURNITURE_CATALOG_ORDER: FurnitureId[] = (
  Object.keys(FURNITURE) as FurnitureId[]
).filter((id) => FURNITURE[id].purchasable);

export function createStarterPlacedFurniture(): PlacedFurnitureItem[] {
  return [
    { uid: 'starter_bed', id: 'bedSingle', gx: 1, gz: 1, rot: 0 },
    { uid: 'starter_stove', id: 'kitchenStove', gx: 6, gz: 0, rot: 0 },
    { uid: 'starter_table', id: 'tableRound', gx: 4, gz: 3, rot: 0 },
    { uid: 'starter_lamp', id: 'lampRoundFloor', gx: 0, gz: 0, rot: 0 },
  ];
}

export function getRotatedFootprint(
  cfg: FurnitureConfig,
  rot: 0 | 1 | 2 | 3
): { w: number; d: number } {
  return rot % 2 === 0
    ? { w: cfg.sizeX, d: cfg.sizeZ }
    : { w: cfg.sizeZ, d: cfg.sizeX };
}
