import { handLimit } from './chief.js';

// A single roll for the entire table, on its first eligible random turn draw.
// Fixed shift cards, redraws and bonus draws never spend or repeat the roll.
export const armorRequired = 18;
export const reflectCard = {
  id: 'return_to_sender',
  deck: 'office',
  cat: 'ATK',
  type: '稀有反甲',
  cost: 2,
  rarity: 'prism',
  art: '🛡️',
  artId: 'blame_bash',
  executeShield: armorRequired,
  name: '反甲·原件退回',
  upName: '反甲·原件退回★',
  desc: `耗尽护盾，≥${armorRequired} 盾穿透秒杀，否则盾值攻击`,
  upDesc: `耗尽护盾，≥${armorRequired} 盾穿透秒杀，否则双倍盾值攻击`,
  shieldBash: 1,
  upShieldBash: 2,
};

export function rollReflect(match, player) {
  if (
    match.reflectRolled ||
    match.training ||
    match.roundNum < 3 ||
    player.shield < armorRequired ||
    player.mana < reflectCard.cost ||
    player.hand.length >= handLimit(player) ||
    match.players.some((p) => p.boss)
  ) return;
  match.reflectRolled = true;
  // Smaller tables reach 18 shield less often. Target ~2% of matches overall.
  const rate = match.players.length === 2 ? 0.028 : match.players.length === 4 ? 0.022 : 0.0205;
  if (Math.random() < rate) return reflectCard;
}

export function canExecute(player, card, target) {
  return (
    card.id === reflectCard.id &&
    player.shield >= armorRequired &&
    !player.boss &&
    !target.boss &&
    target.hp > 0
  );
}
