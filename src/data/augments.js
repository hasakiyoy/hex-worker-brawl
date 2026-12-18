const HEX_AUGMENTS = [
  {
    id: 'ot_king',
    tier: 'prism',
    tierName: '棱彩海克斯',
    icon: '⚡',
    name: '996 永动机',
    desc: '每回合额外 +1 咖啡因，所有伤害牌额外 +2 伤害。',
  },
  {
    id: 'fish_master',
    tier: 'gold',
    tierName: '黄金海克斯',
    icon: '🐟',
    name: '带薪摸鱼大师',
    desc: '每次打出卡牌时，自动获得 3 点甩锅护盾。',
  },
  {
    id: 'kpi_vampire',
    tier: 'prism',
    tierName: '棱彩海克斯',
    icon: '🧛',
    name: 'KPI 吸血鬼',
    desc: '每次造成伤害后，恢复等同于总伤害 40% 的心态血量。',
  },
  {
    id: 'blame_reflect',
    tier: 'gold',
    tierName: '黄金海克斯',
    icon: '🪞',
    name: '闭环反甲',
    desc: '回合结束时若拥有护盾，对所有存活对手造成 3 点群伤。',
  },
  {
    id: 'coffee_iv',
    tier: 'silver',
    tierName: '白银海克斯',
    icon: '💉',
    name: '冰美式静脉注射',
    desc: '立即恢复 10 点心态，之后每次打牌额外恢复 1 点心态。',
  },
  {
    id: 'ppt_storm',
    tier: 'gold',
    tierName: '黄金海克斯',
    icon: '📊',
    name: 'PPT 组合拳',
    desc: '每回合第 1 张牌费用 -1（最低 0 费），并抽 1 张牌。',
  },
  {
    id: 'auto_star',
    tier: 'prism',
    tierName: '棱彩海克斯',
    icon: '🌟',
    name: '卷王升星计划',
    desc: '每回合额外免费升星一次，可自选或随机。未使用时交接前自动随机升星。',
  },
  {
    id: 'deadline_boom',
    tier: 'prism',
    tierName: '棱彩海克斯',
    icon: '💣',
    name: '周五晚六点改需求',
    desc: '所有 3 费及以上的卡牌伤害额外提升 65%！',
  },
  {
    id: 'intern_luck',
    tier: 'silver',
    tierName: '白银海克斯',
    icon: '🍀',
    name: '实习生背锅侠',
    desc: '回合结束时自动抽 1 张牌并获得 4 点甩锅护盾。',
  },
  {
    id: 'salary_thief',
    tier: 'gold',
    tierName: '黄金海克斯',
    icon: '🏴‍☠️',
    name: '需求劫掠者',
    desc: '每次打出 0~1 费卡牌时，有 50% 概率随机偷取目标 2 点护盾。',
  },
  {
    id: 'cleanse_zen',
    tier: 'silver',
    tierName: '白银海克斯',
    icon: '🧘',
    name: '精神免疫防线',
    desc: '回合开始时自动清除自身 1 层加班诅咒并恢复 3 点心态。',
  },
  {
    id: 'big_pie',
    tier: 'prism',
    tierName: '棱彩海克斯',
    icon: '🪐',
    name: '画饼宇宙中心',
    desc: '每回合常规升星免费，可指定一张普通手牌或随机升星。',
  },
];

for (const [id, icon, name, desc] of [
  ['reserve', '💰', '年终奖', '立即获得 4 金币。'],
  ['vest', '🦺', '试用期保护', '立即获得 9 盾。'],
  ['stock', '📚', '资料包', '立即抽 2 张牌。'],
  ['health', '💗', '年度体检', '心态上限和当前心态增加 6 点。'],
])
  HEX_AUGMENTS.push({ id, icon, name, desc, tier: 'silver', tierName: '白银海克斯' });

const odds = { silver: 82, gold: 16, prism: 2 };
export { HEX_AUGMENTS, odds };
