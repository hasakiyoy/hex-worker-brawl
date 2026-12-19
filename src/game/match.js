import { bossRules } from './chief.js';
import { freshNotes } from './recap.js';
import { shiftOf } from '../data/day.js';
import { resolveIdentity } from '../data/identities.js';
import { game, net } from '../session.js';
import { themes, validDeck } from '../data/decks.js';
import {
  makeCard,
  applyInstantAugBonus,
  drawCardIntoHand,
  randomPick,
  rollSingleAugment,
} from './cards.js';
import { roleOf, roles } from '../data/roles.js';

const raid = () => game.size === 6;

const label = () =>
  themes[game.deck].name +
  ' · ' +
  (raid() ? 'BOSS 1v5' : game.size ? game.size + 'v' + game.size : '自由乱斗');

const side = (t) => (raid() ? (t === 1 ? '挑战队' : 'BOSS') : t === 1 ? '蓝队' : '红队');

const enemy = (a, b) => a && a.id !== b.id && (!a.team || a.team !== b.team);

function buildMatchState(participants, localRole, publicKey = '') {
  const players = participants.map((p, idx) => {
    const obj = {
      id: p.id,
      owner: p.id === net.myId ? publicKey : p.owner || '',
      generation: 0,
      team: raid() ? (idx === (game.coop ? 5 : 0) ? 2 : 1) : game.size ? 1 + (idx % 2) : 0,
      boss: raid() && idx === (game.coop ? 5 : 0),
      name: p.name,
      shift: p.shift ?? 'free',
      todo: 0,
      cover: 0,
      quiet: false,
      defer: 0,
      debt: 0,
      due: 0,
      identity: resolveIdentity(p.identity),
      deck: validDeck(p.deck ?? game.deck),
      isBot: !!p.isBot,
      auto: false,
      gold: 3,
      role: p.id === net.myId ? localRole : p.isBot ? randomPick(roles).id : roleOf(p).id,
      hp: 42,
      maxHp: 42,
      shield: 0,
      mana: idx === 0 ? 1 : 0,
      maxMana: idx === 0 ? 1 : 0,
      hand: [],
      augments: [],
      cardsPlayedThisTurn: 0,
      forgedThisTurn: false,
      trapDmg: 0,
      poisonStacks: 0,
      nextManaLoss: 0,
    };
    if (obj.boss) {
      const rules = bossRules(game.coop);
      obj.hp = obj.maxHp = rules.hp;
      obj.shield = rules.shield;
      obj.sources = { shield: '总监特权 · 初始护盾' };
      obj.rage = false;
      obj.mana = obj.maxMana = idx === 0 ? 4 : 2;
    }
    const plan = shiftOf(obj);
    if (plan) obj.hand = plan.cards.map((c) => makeCard(c));
    for (let i = obj.hand.length; i < (obj.boss ? 8 : 4); i++) drawCardIntoHand(obj);
    if (obj.isBot) {
      const aug = rollSingleAugment([]);
      obj.augments.push(aug);
      applyInstantAugBonus(obj, aug);
    }
    obj.shiftNotes = freshNotes();
    return obj;
  });

  return {
    deck: game.deck,
    game: net.myId + '-' + Date.now() + '-' + Math.random(),
    roundNum: 1,
    speed: 1,
    activeIdx: 0,
    players,
    lastCard: null,
    lastActor: '',
    winnerId: null,
  };
}

function getMe() {
  return game.match ? game.match.players.find((p) => p.id === net.myId) : null;
}

function isObservingMode() {
  const me = getMe();
  return net.isSpectator || !me || me.isBot || me.hp <= 0;
}

function ensureValidTarget(mine) {
  if (!game.match) return null;

  if (mine) {
    game.selectedTargetId = mine.id;
    return mine;
  }
  const alivePool = game.match.players.filter(
    (p) => (isObservingMode() || enemy(getMe(), p)) && p.hp > 0,
  );
  if (alivePool.length === 0) {
    game.selectedTargetId = null;
    return null;
  }
  if (!game.selectedTargetId || !alivePool.some((p) => p.id === game.selectedTargetId)) {
    game.selectedTargetId = alivePool[0].id;
  }
  return alivePool.find((p) => p.id === game.selectedTargetId);
}

function slot(p) {
  if (p.boss) return 'BOSS';
  const n = game.match.players.filter((x) => x.team === p.team).findIndex((x) => x.id === p.id) + 1;
  return (p.team ? side(p.team) + ' ' : '') + n + ' 号位';
}
export { buildMatchState, enemy, ensureValidTarget, getMe, isObservingMode, label, raid, side, slot };
