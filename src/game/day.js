import { enrage } from './chief.js';
import { game } from '../session.js';
import { broadcastLog } from './reports.js';

function gainTodo(p, n) {
  p.todo = Math.min(4, (p.todo || 0) + n);
}
function teamOf(p) {
  return game.match.players.filter((t) => t.hp > 0 && (t === p || (p.team && t.team === p.team)));
}
function note(p, msg) {
  broadcastLog(p.name + ' · ' + msg, 'gain');
}

// Called once per actual play. Player flags are scoped to one turn, independent of identity.
export function applyDay(p, c) {
  const star = c.star === 2 ? 1 : 0;
  const team = teamOf(p);
  const mates = team.filter((x) => x !== p);
  const grant = (players, n) =>
    players.forEach((t) => {
      t.shield += n;
    });
  let damage = 0,
    draw = 0;
  switch (c.id) {
    case 'day_in':
      p.shield += 1 + star;
      gainTodo(p, 2 + star);
      p.accepted = true;
      break;
    case 'day_task':
      gainTodo(p, 1 + star);
      break;
    case 'food_32':
      if (p.accepted) {
        gainTodo(p, 1);
        note(p, '浓缩两份 · 待办 ' + p.todo + '/4');
      }
      break;
    case 'day_fire':
      damage = 2 * (p.todo || 0);
      if (damage) note(p, '集中救火 · 清空 ' + p.todo + ' 件待办，额外伤害 +' + damage);
      if (p.shiftNotes) p.shiftNotes.cleared += p.todo || 0;
      p.todo = 0;
      break;
    case 'day_cover':
      p.shield += 2 + star;
      p.covered = true;
      if (mates.length) p.cover = Math.max(p.cover || 0, 3 + star);
      else {
        p.shield += 2;
        note(p, '单人顶班 · 额外 +2 盾');
      }
      break;
    case 'day_sync':
      grant(team, 3 + star);
      p.shared = true;
      if (p.covered) {
        if (p.shiftNotes) p.shiftNotes.assists++;
        draw = 1;
        note(p, '顶班协作 · 额外抽 1 张（手牌上限内）');
      }
      break;
    case 'fun_1':
      if (p.shared) {
        grant(mates.length ? mates : [p], 2);
        note(p, '耳机一戴 · ' + (mates.length ? '其他队友' : '自己') + '额外 +2 盾');
      }
      break;
    case 'day_peer':
      if (p.shield >= 3) grant(team, 1 + star);
      break;
    case 'day_off':
      p.shield += 1 + star;
      p.quiet = true;
      if (p.shiftNotes) p.shiftNotes.off++;
      p.offDuty = true;
      break;
    case 'day_push':
      p.defer = Math.max(p.defer || 0, 3 + star + (p.quiet ? 2 : 0));
      break;
    case 'day_clear':
      p.shield += 1 + star;
      p.debt = Math.max(0, (p.debt || 0) - 3 - star);
      break;
    case 'fit_1':
      if (p.offDuty) {
        if (p.shiftNotes) p.shiftNotes.links++;
        if (game.match.training && !p.isBot) game.match.training.linked = true;
        p.shield += 3;
        note(p, '准点下班 → 去健身 · 额外 +3 盾');
      }
      break;
  }
  return { damage, draw };
}

function lose(p, n) {
  const shield = Math.min(p.shield, n);
  p.shield -= shield;
  p.hp = Math.max(0, p.hp - (n - shield));

  enrage(p);
  if (!p.shield && p.sources) delete p.sources.shield;
}
// One living teammate may intercept a normal hit. No recursion, duplicate traps or double mitigation.
export function intercept(target, hit) {
  const guard =
    target.team &&
    game.match.players.find((p) => p !== target && p.team === target.team && p.hp > 0 && p.cover);
  if (guard) {
    const n = Math.min(guard.cover, hit);
    guard.cover = 0;
    lose(guard, n);
    hit -= n;
    broadcastLog(
      guard.name + ' · 顶班替 ' + target.name + ' 承担 ' + n + ' 伤' + (guard.hp ? '' : ' · 已淘汰'),
      'hit',
    );
  }
  if (hit > 0 && target.defer) {
    const n = Math.min(hit, target.defer);
    target.defer = 0;
    target.debt = (target.debt || 0) + n;
    hit -= n;
    broadcastLog(target.name + ' · 延后 ' + n + ' 压力，自己下回合结束时结算', 'turn');
  }
  return hit;
}
export function startDay(p) {
  p.quiet = false;
  p.cover = 0;
  p.defer = 0;
  // Only debt already outstanding when this turn starts comes due at its end.
  p.due = p.debt || 0;
}
export function endDay(p) {
  p.accepted = p.shared = p.covered = p.offDuty = false;
  const due = Math.min(p.due || 0, p.debt || 0);
  p.due = 0;
  if (due && p.hp > 0) {
    p.debt -= due;
    const hp = p.hp,
      shield = p.shield;
    lose(p, due);
    broadcastLog(
      p.name +
        ' · 延后压力到期 ' +
        due +
        '，护盾 −' +
        (shield - p.shield) +
        '，心态 −' +
        (hp - p.hp) +
        (p.hp ? '' : ' · 已淘汰'),
      p.hp ? 'hit' : 'ko',
    );
  }
}

export function lock(p, n) {
  if (p.boss) {
    note(p, '总监特权免疫蓝屏');
    return false;
  }
  if (p.quiet && n > 0) {
    p.quiet = false;
    note(p, '免打扰拦下蓝屏 ' + n + ' 费');
    return false;
  }
  p.nextManaLoss += n;
  return true;
}
