// Only add bots to a match, never to the room's human roster or rematch readiness.
const names = [
  'AI 卷王总监',
  'AI 需求产品经理',
  'AI 甩锅大师兄',
  'AI 凌晨两点发周报',
  'AI 赋能抓手专家',
  'AI 跨部门对齐专员',
  'AI 薪水小偷',
  'AI 绩效考评官',
  'AI 消息轰炸机',
];

export function botsNeeded(size, humans, total = 2) {
  // Free-for-all rooms start at two. Quick play has its own target count.
  const seats = size === 6 ? 6 : size ? size * 2 : total;
  return Math.max(0, seats - humans);
}

export function fillSeats(players, { size, coop }, total) {
  const seats = [...players];
  const count = botsNeeded(size, seats.length, total);
  for (let i = 0; i < count; i++) {
    const boss = size === 6 && coop && seats.length === 5;
    seats.push({
      id: 'bot' + seats.length,
      name: boss ? 'AI 终审总监' : names[i],
      isBot: true,
    });
  }
  return seats;
}
