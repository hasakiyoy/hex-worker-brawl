import { game, net } from '../session.js';
import { enemy, getMe, label, side } from '../game/match.js';
import { el } from './dom.js';
export function showResults(alive) {
  const champ = alive[0],
    won = champ && getMe() && !enemy(getMe(), champ);
  el('hexModal').classList.add('hidden');
  el('endIcon').textContent = !champ ? '🤝' : won ? '🏆' : net.isSpectator ? '👁️' : '💼';
  el('endTitle').textContent = !champ
    ? '全员加班 · 平局'
    : (game.size ? side(champ.team) : champ.name) + '获胜！';
  el('endDesc').textContent =
    label() +
    ' · 第 ' +
    game.match.roundNum +
    ' 轮' +
    (champ ? ' · ' + (won ? '准点下班！' : '') + '存活成员 ' + alive.map((p) => p.name).join('、') : '');
  el('btnRematch').classList.toggle('hidden', net.changedHost);
  el('btnRematch').textContent = net.mode === 'join' ? '等待房主再开' : '再来一局';
  el('endModal').classList.remove('hidden');
}
