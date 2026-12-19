import { net } from '../session.js';
import { battleSpeed, canSetSpeed, setBattleSpeed, speeds } from '../game/speed.js';
import { broadcastState } from '../network/transport.js';

export function renderSpeed() {
  for (const select of document.querySelectorAll('.battleSpeed')) {
    select.value = String(battleSpeed());
    select.disabled = !canSetSpeed();
    select.title = select.disabled ? '由房主调整全场倍速' : '调整 AI 行动与出牌动画速度';
  }
}

export function initSpeed() {
  for (const select of document.querySelectorAll('.battleSpeed')) {
    for (const speed of speeds) select.add(new Option('倍速 ' + speed + '×', speed));
    select.onchange = () => {
      if (net.cloudSend) return net.cloudSend({ type: 'speed', value: Number(select.value) });
      if (setBattleSpeed(Number(select.value))) broadcastState();
      renderSpeed();
    };
  }
}
