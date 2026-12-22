// Shared by mobile targeting and the public report. Never rolls or resolves a card.
export function cardScope(c, actor, friends) {
  const has = (k) => (c.star === 2 ? (c['up' + k[0].toUpperCase() + k.slice(1)] ?? c[k]) : c[k]);
  const allFoes = c.isAoe || has('aoePoison') || has('aoeManaLock');
  const hit =
    (!c.isAoe && ['dmg', 'pierce', 'comboDmg', 'fullHpDmg'].some(has)) ||
    [
      'shieldBash',
      'poison',
      'manaLock',
      'steal',
      'stealShield',
      'swapShield',
      'shatterShield',
      'transferPoison',
      'discardOpp',
      'detonatePoison',
    ].some(has) ||
    c.options?.some((k) => k === 'zap' || k === 'curse');
  return {
    hit,
    heal: has('heal') && friends.length > 1,
    allFoes,
    allies:
      has('groupHeal') ||
      c.id === 'day_sync' ||
      (c.id === 'fun_1' && actor?.shared) ||
      (c.id === 'day_peer' && actor?.shield >= 3),
    random: c.options || has('chaos'),
  };
}
