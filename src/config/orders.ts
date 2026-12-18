import type { ItemKey } from './items';

export interface OrderTemplate {
  id: string;
  npc: string;
  npcIcon: string;
  title: string;
  items: Partial<Record<ItemKey, number>>;
  reward: number;
}

/** Each morning 2 different templates are drawn at random. Rewards beat direct market sales. */
export const ORDER_TEMPLATES: OrderTemplate[] = [
  {
    id: 'baker_bread',
    npc: '面包师 莉莉',
    npcIcon: '👩‍🍳',
    title: '烤炉坏了，想先买点现成的面包应急',
    items: { bread: 2 },
    reward: 100,
  },
  {
    id: 'carpenter_fence',
    npc: '木匠 老周',
    npcIcon: '🧔',
    title: '修村口栅栏需要些木料和石料',
    items: { wood: 6, stone: 4 },
    reward: 90,
  },
  {
    id: 'tavern_pie',
    npc: '酒馆老板 汉斯',
    npcIcon: '🍻',
    title: '周末宴席要招牌南瓜派和配菜胡萝卜',
    items: { pie: 1, carrot: 2 },
    reward: 300,
  },
  {
    id: 'grandma_eggs',
    npc: '王奶奶',
    npcIcon: '👵',
    title: '想给孙子做蛋羹，需要新鲜鸡蛋',
    items: { egg: 3 },
    reward: 65,
  },
  {
    id: 'teacher_cheese',
    npc: '学校老师 安娜',
    npcIcon: '👩‍🏫',
    title: '野餐会需要芝士拼盘和一瓶牛奶',
    items: { cheese: 1, milk: 1 },
    reward: 150,
  },
  {
    id: 'chef_lunch',
    npc: '旅店厨师 马可',
    npcIcon: '🧑‍🍳',
    title: '旅客午餐要一碗热汤和一份沙拉',
    items: { soup: 1, salad: 1 },
    reward: 190,
  },
  {
    id: 'neighbor_veg',
    npc: '邻居 阿福',
    npcIcon: '👨‍🌾',
    title: '家里来亲戚了，想买些新鲜蔬菜',
    items: { wheat: 3, cabbage: 2 },
    reward: 240,
  },
  {
    id: 'tavern_malt',
    npc: '酒馆老板 汉斯',
    npcIcon: '🍻',
    title: '新酒单缺一瓶农场自酿麦芽饮品',
    items: { malt: 1 },
    reward: 140,
  },
  {
    id: 'kid_breakfast',
    npc: '小朋友 豆豆',
    npcIcon: '🧒',
    title: '想吃面包配牛奶的早餐',
    items: { bread: 1, milk: 1 },
    reward: 85,
  },
];
