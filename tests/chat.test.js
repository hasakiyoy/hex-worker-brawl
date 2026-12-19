import { audience, routeChat, postChat, resetChatLimits } from '../src/network/chat.js';
import { game, net } from '../src/session.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { chatLimit, chatSeats, validateText } from '../src/data/chatRules.js';
import { chatReady, validPublicKey, seal, openCopy } from '../src/network/teamChat.js';
test('过滤全角、插入符号和零宽字符，保留常用战术和表情', () => {
  for (const s of ['傻。Ｂ', '傻\u200b逼', 'Ｆ u-C k', '刷单 返利'])
    assert.match(validateText(s), /敏感词/);
  for (const s of ['准点下班去健身！', '先打总监，不要加班', '🔥']) assert.equal(validateText(s), '');
  for (const s of [null, '\u200b', 'a'.repeat(81)]) assert.ok(validateText(s));
});
test('按玩家累计两个频道的发送频率，拒绝重复和突发，按滑动时间窗口解禁', () => {
  const check = chatLimit();
  assert.equal(check('a', '一号', 0), '');
  assert.match(check('a', '一 号！', 4999), /重复/);
  assert.equal(check('a', '一号', 5000), '');
  for (const msg of ['二', '三', undefined]) assert.equal(check('a', msg, 6000), '');
  assert.match(check('a', '六', 9999), /太快/);
  assert.equal(check('b', '六', 9999), '');
  assert.equal(check('a', '六', 10000), '');
});
test('旁观者不占座，乱斗、Boss 和换边按角色分配权限，淘汰及代管后关闭小队', () => {
  const m = [{ id: 1, isHost: true }, { id: 2, isSpectator: true }, { id: 3 }, { id: 4 }];
  const teams = (state) => chatSeats(m, state).map((p) => p.team);
  assert.deepEqual(teams({ size: 2 }), [1, 0, 2, 1]);
  assert.deepEqual(teams({ size: 6 }), [2, 0, 1, 1]);
  assert.deepEqual(teams({ size: 6, coop: true }), [1, 0, 1, 1]);
  assert.deepEqual(teams({ size: 0 }), [0, 0, 0, 0]);
  const players = [
    { id: 3, hp: 12, team: 1 },
    { id: 1, hp: 3, team: 2 },
    { id: 4, hp: 34, team: 2 },
  ];
  assert.deepEqual(teams({ match: { players } }), [2, 0, 1, 2]);
  players[0].managed = true;
  players[1].hp = 0;
  assert.deepEqual(teams({ match: { players } }), [0, 0, 0, 2]);
});
test('小队密送绑定对局、发送者和接收者', async () => {
  const sender = { id: 'a', key: await chatReady };
  assert.ok(validPublicKey(sender.key));
  const payload = { text: '请给我护盾', mention: 'a' };
  const packet = await seal('team-1', 'a', sender, payload);
  assert.deepEqual(await openCopy('team-1', sender, packet), payload);
  await assert.rejects(openCopy('team-2', sender, packet));
  await assert.rejects(openCopy('team-1', { ...sender, id: 'b' }, packet));
  await assert.rejects(openCopy('team-1', sender, { ...packet, to: 'c' }));
});

test('房主复查收件人、旁观身份和频率，不能把小队密送改发给观众', async (t) => {
  const saved = { ...net },
    size = game.size,
    deliveries = [];
  t.after(() => {
    Object.assign(net, saved);
    game.size = size;
    resetChatLimits();
  });
  game.size = 2;
  const chatKey = await chatReady;
  net.myId = 'host';
  net.lobbyMembers = ['host', 'a', 'b', 'c', 'viewer'].map((id) => ({
    id,
    name: id,
    isHost: id === 'host',
    isSpectator: id === 'viewer',
    chatKey,
  }));
  net.hostConns = net.lobbyMembers
    .slice(1)
    .map(({ id }) => ({ id, conn: { open: true, send: (msg) => deliveries.push([id, msg.type]) } }));
  const { scope, members } = audience('a');
  const copies = await Promise.all(members.map((m) => seal(scope, 'a', m, { text: '测试' })));
  const req = { type: 'REQ_TEAM_CHAT', scope, copies };
  routeChat(req, 'viewer');
  routeChat({ ...req, copies: [copies[0], { ...copies[1], to: 'viewer' }] }, 'a');
  routeChat({ ...req, scope: '过期' }, 'a');
  routeChat({ type: 'REQ_CHAT', text: '傻。逼' }, 'a');
  assert.deepEqual(deliveries.splice(0), [
    ['viewer', 'CHAT_ERROR'],
    ['a', 'CHAT_ERROR'],
    ['a', 'CHAT_ERROR'],
    ['a', 'CHAT_ERROR'],
  ]);
  routeChat(req, 'a');
  assert.deepEqual(deliveries.splice(0), [
    ['a', 'TEAM_CHAT'],
    ['c', 'TEAM_CHAT'],
  ]);
  for (let i = 0; i < 4; i++) routeChat({ type: 'REQ_CHAT', text: '公开' + i }, 'a');
  deliveries.length = 0;
  routeChat(req, 'a');
  assert.deepEqual(deliveries.splice(0), [['a', 'CHAT_ERROR']]);
  net.lobbyMembers[2].chatKey = null;
  assert.match(await postChat('不能转发', 'team'), /加密暂不可用/);
  assert.deepEqual(deliveries, []);
});
