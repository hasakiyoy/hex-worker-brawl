import { spotlight } from '../game/highlights.js';
import { portrait } from './art.js';
import { roleOf } from '../data/roles.js';
import { escapeHtml } from './dom.js';
import { game, net } from '../session.js';
import { enemy, getMe, label, side } from '../game/match.js';
import { collectTitles } from './identity.js';
import { recap } from '../game/recap.js';
import { el } from './dom.js';
export function showResults(alive) {
  collectTitles(getMe());
  const champ = alive[0],
    won = champ && getMe() && !enemy(getMe(), champ);
  el('hexModal').classList.add('hidden');
  el('endIcon').textContent = !champ ? '🤝' : won ? '🏆' : net.isSpectator ? '👁️' : '💼';
  if (champ && getMe() && !net.isSpectator)
    el('endIcon').innerHTML =
      portrait(getMe(), won ? 'win' : 'loss') + '<span>' + (won ? '🏆' : '💼') + '</span>';
  el('endTitle').textContent = !champ
    ? '本局平局'
    : (game.size ? side(champ.team) : champ.name) + '获胜！';
  el('endDesc').textContent =
    label() +
    ' · 第 ' +
    game.match.roundNum +
    ' 轮' +
    (champ ? ' · 存活成员 ' + alive.map((p) => p.name).join('、') : '');
  if (game.match.players.some((p) => p.surrendered) && game.size)
    el('endDesc').textContent += ' · 投降结算';
  const training = !!game.match.training;
  const receipt = !training && net.cloudSend ? game.match.game : '';
  el('matchReceipt').hidden = !receipt;
  el('matchId').textContent = receipt;
  el('continueWithDeck').classList.toggle('hidden', !training);
  el('btnRematch').classList.toggle('btn-primary', !training);
  el('btnRematch').classList.toggle('btn-ghost', training);
  if (training) {
    const [you, bot] = game.match.players;
    el('endTitle').textContent = champ
      ? net.isSpectator
        ? champ.name + '获胜'
        : won
          ? '入职成功！'
          : '下次再战！'
      : '入职短局 · 平局';
    el('endDesc').textContent =
      '第 ' + game.match.roundNum + ' 轮结束 · 剩余心态 ' + you.hp + ' 比 ' + bot.hp + '（陪练）';
    if (game.match.roundNum === 3)
      el('endDesc').textContent += game.match.training.linked
        ? '。联动成功！同一回合先准点下班，再去健身，额外 +3 护盾。'
        : '。试试同一回合先「准点下班」再「去健身」，可额外 +3 护盾。';
  }
  el('btnRematch').classList.toggle('hidden', net.changedHost || !!game.match.matched);
  el('btnRematch').textContent = training
    ? '重玩教学'
    : net.mode === 'join'
      ? '等待房主再开'
      : net.mode === 'host'
        ? '下一局 · 重新选择'
        : '再来一局';
  const { line, facts } = recap(
    net.isSpectator ? null : getMe()?.shiftNotes,
    !champ ? 'draw' : won ? 'win' : 'loss',
  );
  el('endLine').textContent = line;
  el('endFacts').replaceChildren(
    ...facts.map((text) => {
      const tag = document.createElement('span');
      tag.textContent = text;
      return tag;
    }),
  );
  const hero = spotlight(game.match.players, champ);
  const pane = el('spotlight');
  pane.hidden = !hero;
  pane.replaceChildren();
  if (hero) {
    const { seat, damage, healing, blocked } = hero;
    pane.innerHTML =
      portrait(seat, 'win') +
      `<div><small>MVP　<span>${roleOf(seat).name}</span></small><strong${seat.isBot ? '' : ' translate="no"'}>${escapeHtml(seat.name)}</strong><div class="mvpStats"><span>输出</span> ${damage}　<span>治疗</span> ${healing}　<span>吸收</span> ${blocked}</div></div>`;
  }
  const modal = el('endModal');
  modal.dataset.outcome = !champ ? 'draw' : net.isSpectator ? 'watch' : won ? 'win' : 'loss';
  modal.dataset.linked = String(!net.isSpectator && !!getMe()?.shiftNotes?.links);
  modal.classList.remove('hidden');
  modal.onpointerdown = modal.onkeydown = () => {
    for (const animation of modal.getAnimations({ subtree: true }))
      if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
  };
}
