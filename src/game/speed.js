import { game, net } from '../session.js';

export const speeds = [0.5, 1, 1.5, 2, 3];

export function battleSpeed() {
  const value = game.match?.speed;
  return speeds.includes(value) ? value : 1;
}

export function battleTime(ms) {
  return ms / battleSpeed();
}

// One active seat per match. Keep the elapsed part of a bot's pause on speed changes.
export function waitForBot(step, duration) {
  clearTimeout(net.pending?.timer);
  const speed = battleSpeed();
  net.pending = {
    match: game.match,
    speed,
    remaining: duration,
    start: performance.now(),
    step,
    timer: setTimeout(() => {
      net.pending = null;
      step();
    }, duration / speed),
  };
}

export function canSetSpeed() {
  return !!game.match && !game.match.winnerId && (net.mode === 'host' || net.mode === 'bot');
}

export function setBattleSpeed(value) {
  if (!canSetSpeed() || !speeds.includes(value) || value === battleSpeed()) return false;
  game.match.speed = value;
  const pending = net.pending;
  if (pending?.match === game.match) {
    const spent = (performance.now() - pending.start) * pending.speed;
    waitForBot(pending.step, Math.max(0, pending.remaining - spent));
  }
  return true;
}
