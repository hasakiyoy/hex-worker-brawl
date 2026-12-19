// Keep the vocabulary here so changes do not require editing the transport or UI.
const terms = [
  '傻逼',
  '傻狗',
  '傻屌',
  '傻x',
  '傻比',
  '煞笔',
  '傻b',
  '沙比',
  '草泥马',
  '操你妈',
  '草你妈',
  '你妈死了',
  '去死吧',
  '死全家',
  '废物东西',
  '狗东西',
  '妈的',
  '滚你妈',
  '脑残',
  '垃圾东西',
  '王八蛋',
  '丢你老母',
  '他妈的',
  '你大爷的',
  '代开发票',
  '色情网站',
  '裸聊',
  '约炮',
  '赌博网站',
  '在线博彩',
  '刷单返利',
  '加微信赚钱',
  '出售外挂',
  'fuck',
  'shit',
  'bitch',
  'nmsl',
  'cnm',
  'tmd',
  '操尼玛',
  '艹你妈',
  '色情广告',
];
function normalized(text) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{Z}\p{C}\p{P}\p{S}]/gu, '');
}
export function validateText(raw) {
  if (typeof raw !== 'string' || raw.length > 80) return '每条消息最多 80 字';
  const text = raw.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '').trim();
  if (!text.replace(/[\p{Z}\p{C}]/gu, '')) return '请输入消息';
  const key = normalized(text);
  if (terms.some((t) => key.includes(t)) || /^(?:sb|wcnm|nt|傻叉)$/.test(key))
    return '消息含敏感词，请修改后再发送';
  return '';
}

export function chatLimit() {
  const recent = new Map();
  return (id, text, now = Date.now()) => {
    const hits = (recent.get(id) || []).filter((h) => now - h.time < 10000);
    const key = text && (normalized(text) || text.trim());
    if (key && hits.some((h) => h.key === key && now - h.time < 5000)) return '请勿重复发送，5 秒后再试';
    if (hits.length >= 5)
      return '发送太快，' + Math.ceil((hits[0].time + 10000 - now) / 1000) + ' 秒后再试';
    hits.push({ time: now, key });
    recent.set(id, hits);
    return '';
  };
}

// Before kickoff mirror the seats shown in the lobby. After kickoff only the
// match can assign teams: the host may have randomized the starting side.
export function chatSeats(members, { match, size, coop }) {
  let position = 0;
  return members.map((m) => {
    const p = match?.players.find((p) => p.id === m.id);
    const spectator = !!m.isSpectator || !!(match && (!p || p.managed || p.isBot || p.hp <= 0));
    let team = 0;
    if (!spectator) {
      if (match) team = p.team;
      else if (size === 6) team = m.isHost && !coop ? 2 : 1;
      else if (size) team = 1 + (position++ % 2);
    }
    const name = p?.name ?? m.name;
    return { id: m.id, name: validateText(name) ? '玩家' : name, team, spectator, key: m.chatKey };
  });
}
