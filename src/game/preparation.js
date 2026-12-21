import { roles } from '../data/roles.js';

export function newSelection(now = Date.now()) {
  return { until: now + 120000, startsAt: 0 };
}

export function chooseJob(member, role) {
  if (member.isSpectator || (role !== '' && !roles.some((r) => r.id === role))) return false;
  if (member.role !== role) {
    member.role = role;
    member.ready = false;
  }
  return true;
}

// Only the authority assigns the random jobs and advances this room's single deadline.
export function advanceSelection(stage, members, now = Date.now()) {
  const humans = members.filter((m) => !m.isSpectator && !m.isBot);
  if (!humans.length) return false;
  if (!stage.startsAt && (now >= stage.until || humans.every((m) => m.ready))) {
    for (const m of humans) {
      if (!roles.some((r) => r.id === m.role))
        m.role = roles[Math.floor(Math.random() * roles.length)].id;
      m.ready = true;
    }
    stage.startsAt = now + 3000;
  }
  return !!stage.startsAt && now >= stage.startsAt;
}

export function scheduleSelection(holder, stage, callback) {
  clearTimeout(holder.selectionTimer);
  if (!stage) return;
  holder.selectionTimer = setTimeout(
    callback,
    Math.max(0, (stage.startsAt || stage.until) - Date.now()),
  );
  holder.selectionTimer.unref?.();
}
