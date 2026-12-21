import { addTranslation } from './chatTranslation.js';
import { game, net, ui } from '../session.js';
import { el, copyText, showToast } from './dom.js';
import { side } from '../game/match.js';
import { Sound } from '../audio.js';
import { on } from '../game/events.js';
import { broadcastToGuests } from '../network/transport.js';
import { audience, postChat, resetChatLimits } from '../network/chat.js';

const replies = [
  '收到，正在拉齐颗粒度！',
  '别急，这个需求排期到下个月了',
  '先闭环一下你的护盾吧兄弟',
  '卷不动了，我要准点下班！',
  '已抄送老板，请知悉👀',
];
// Only explicitly marked, built-in lines follow the reader’s language.
// Even a verbatim copy typed by a player stays untouched.
const presetLines = new Set(replies);
const empty = () => ({ messages: [], unread: 0, ping: false, draft: '', mention: null });
let feeds = { all: empty(), team: empty() },
  channel = 'all',
  panels = [],
  teamScope,
  context;
const currentPanel = () => panels[game.match ? 1 : 0];

function row(msg) {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  if (msg.isSys) {
    div.classList.add('sys');
    div.textContent = '• ' + msg.text;
    return div;
  }
  const sender = document.createElement('span');
  sender.className = 'sender' + (msg.isSpec ? ' spec-tag' : '');
  if (msg.isSpec) div.append('[观战] ');
  sender.translate =
    !game.match?.players.some((p) => !p.isBot && p.name === msg.sender) &&
    !!game.match?.players.some((p) => p.isBot && p.name === msg.sender);
  sender.textContent = msg.sender + '：';
  div.append(sender);
  if (msg.mention) {
    const mark = document.createElement('mark');
    mark.translate = false;
    mark.textContent = '@' + msg.mentionName;
    div.append(mark, ' ');
    if (msg.mention === net.myId) div.classList.add('mentioned');
  }
  const body = document.createElement('span');
  body.translate = msg.quick === true && presetLines.has(msg.text);
  body.textContent = msg.text;
  div.append(body);
  if (!body.translate) addTranslation(div, msg);
  return div;
}
function renderFeed() {
  const feed = feeds[channel],
    panel = currentPanel();
  if (!panel) return;
  panel.log.replaceChildren(...feed.messages.map(row));
  panel.log.scrollTop = panel.log.scrollHeight;
  panel.input.value = feed.draft;
  panel.pick.hidden = true;
  const person = audience().all.find((m) => m.id === feed.mention);
  panel.tag.hidden = !person;
  panel.tag.textContent = person ? '@' + person.name + ' ×' : '';
}
function receive(msg) {
  const which = msg.channel || 'all',
    feed = feeds[which];
  if (msg.mention) {
    const person = audience().all.find((p) => p.id === msg.mention);
    if (!person) return;
    msg = { ...msg, mentionName: person.name };
  }
  feed.messages.push(msg);
  if (feed.messages.length > 100) feed.messages.shift();
  const mine = msg.senderId === net.myId;
  if (!mine && !msg.isSys && (!ui.chatOpen || channel !== which)) {
    feed.unread++;
    if (msg.mention === net.myId) feed.ping = true;
  }
  if (!mine && !msg.isSys) Sound.play('chat');
  if (channel === which && currentPanel()) {
    const log = currentPanel().log;
    log.append(row(msg));
    if (log.children.length > 100) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  updateAudience();
}
function appendChatMessage(sender, text, isSpec = false, isSys = false) {
  receive({ sender, text, isSpec, isSys, channel: 'all' });
}
function resetChat() {
  resetChatLimits();
  feeds = { all: empty(), team: empty() };
  channel = 'all';
  teamScope = context = undefined;
  ui.unread = 0;
  toggleChat(false);
  clearPanels();
}
function clearPanels() {
  for (const p of panels) {
    p.log.replaceChildren();
    p.input.value = '';
    p.pick.hidden = p.tag.hidden = true;
    p.pick.replaceChildren();
    p.tag.textContent = '';
  }
}
function updateAudience() {
  const { all, scope, reason, team, members } = audience();
  const next = game.match?.game ?? 'lobby';
  if (teamScope !== scope) {
    feeds.team = empty();
    if (context !== next) {
      feeds.all.draft = '';
      feeds.all.mention = null;
      channel = 'all';
    }
    teamScope = scope;
    context = next;
    if (!team) channel = 'all';
    clearPanels();
    renderFeed();
  }
  const feed = feeds[channel];
  if (feed.mention && !(channel === 'team' ? members : all).some((p) => p.id === feed.mention)) {
    feed.mention = null;
    renderFeed();
  }
  for (const p of panels) {
    p.team.hidden = !team;
    p.team.title = reason || '仅本队在线队员可见';
    p.input.placeholder = channel === 'team' ? reason || '仅队友可见…' : '发给所有人…';
    for (const b of [p.all, p.team]) {
      const f = feeds[b.dataset.channel];
      b.setAttribute('aria-pressed', String(channel === b.dataset.channel));
      b.querySelector('b').textContent = (f.ping ? '@' : '') + (f.unread ? Math.min(99, f.unread) : '');
    }
  }
  ui.unread = feeds.all.unread + feeds.team.unread;
  const badge =
    (feeds.all.ping || feeds.team.ping ? '@' : '') + (ui.unread ? Math.min(ui.unread, 99) : '');
  const lobby = el('lobbyChatSwitch');
  lobby.setAttribute('aria-expanded', String(ui.chatOpen && !game.match));
  lobby.querySelector('b').textContent = badge;
  const chat = el('mobileChat');
  if (chat) {
    chat.setAttribute('aria-expanded', String(ui.chatOpen && !!game.match));
    chat.querySelector('b').textContent = badge;
  }
  el('specOnlineTag').textContent = net.lobbyMembers.filter((m) => m.isSpectator).length + ' 人观战';
  el('chatSwitch').setAttribute('aria-expanded', String(ui.chatOpen && !!game.match));
  el('chatSwitch').classList.toggle('hasUnread', !!badge);
  el('chatSwitch').textContent = '💬 公屏' + (badge ? ' · ' + badge : '');
}
function switchChannel(which) {
  if (which === 'team' && !audience().team) return;
  channel = which;
  feeds[channel].unread = 0;
  feeds[channel].ping = false;
  renderFeed();
  updateAudience();
}
function toggleChat(open) {
  ui.chatOpen = open;
  el('lobbyChatPanel').classList.toggle('hidden', !open || !!game.match);
  el('chatDock').classList.toggle('hidden', !open || !game.match);
  if (open) switchChannel(channel);
  else {
    for (const p of panels) p.pick.hidden = true;
    updateAudience();
  }
}

function mentionOptions(p, search = '') {
  const { all, members } = audience();
  const candidates = channel === 'all' ? all : members;
  p.pick.replaceChildren();
  candidates.forEach((person) => {
    if (person.id === net.myId || !person.name.toLowerCase().includes(search.toLowerCase())) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.member = person.id;
    b.textContent = person.name;
    const hint = document.createElement('small');
    const group = all.filter((m) => m.spectator === person.spectator && m.team === person.team);
    hint.textContent =
      (person.spectator ? '观战' : person.team ? side(person.team) : '玩家') +
      ' · ' +
      (group.indexOf(person) + 1) +
      '号';
    b.append(hint);
    b.onclick = () => {
      const feed = feeds[channel];
      feed.mention = person.id;
      feed.draft = p.input.value.replace(/[@＠][^\s@＠]*$/u, '');
      renderFeed();
      p.input.focus();
    };
    p.pick.append(b);
  });
  if (!p.pick.children.length) p.pick.textContent = '没有匹配的其他成员';
  p.pick.hidden = false;
}
async function submit(p, quick) {
  const feed = feeds[channel];
  const draft = p.input.value;
  let text = quick ?? draft;
  let mention = feed.mention;
  // A name chosen from the picker keeps its seat ID even when two names coincide.
  const typed = text.match(/^[@＠]([^\s@＠]+)\s+/u);
  if (!mention && typed) {
    const scope = audience();
    const matches = (channel === 'all' ? scope.all : scope.members).filter(
      (m) => m.name === typed[1] && m.id !== net.myId,
    );
    if (matches.length !== 1) return showToast('请点 @ 选择当前频道的成员');
    mention = matches[0].id;
    text = text.slice(typed[0].length);
  }
  if (!text.trim()) return showToast('请输入消息');
  Sound.init();
  const error = await postChat(text, channel, mention, !!quick);
  if (error) return showToast(error);
  Sound.play('chat');
  if (!quick && feed.draft === draft) feed.draft = '';
  feed.mention = null;
  if (feed === feeds[channel]) renderFeed();
  if (net.mode === 'bot') botReply();
}
function mount(prefix, boxId, sendId) {
  const box = el(boxId),
    input = el(prefix + 'ChatInput'),
    log = el(prefix + 'ChatMsgs');
  const tabs = document.createElement('div');
  tabs.className = 'chatTabs';
  tabs.innerHTML =
    '<button type="button" data-channel="all">所有人<b></b></button><button type="button" data-channel="team">我的小队<b></b></button>';
  const head = box.querySelector('.chat-header');
  head.prepend(tabs);
  const at = document.createElement('button');
  at.type = 'button';
  at.textContent = '@';
  at.className = 'chatAt';
  at.setAttribute('aria-label', '提及玩家');
  const pick = document.createElement('div'),
    tag = document.createElement('button');
  pick.className = 'chatPicker';
  tag.className = 'chatTag';
  tag.type = 'button';
  tag.title = '取消提及';
  tag.hidden = pick.hidden = true;
  input.before(at);
  input.parentElement.before(tag, pick);
  const p = { log, input, pick, tag, all: tabs.firstChild, team: tabs.lastChild };
  log.setAttribute('role', 'log');
  for (const b of tabs.children) b.onclick = () => switchChannel(b.dataset.channel);
  at.onclick = () => {
    if (pick.hidden) mentionOptions(p);
    else pick.hidden = true;
  };
  tag.onclick = () => {
    feeds[channel].mention = null;
    renderFeed();
    input.focus();
  };
  input.oninput = () => {
    feeds[channel].draft = input.value;
    const token = input.value.match(/[@＠]([^\s@＠]*)$/u);
    if (token) mentionOptions(p, token[1]);
    else pick.hidden = true;
  };
  input.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') pick.hidden = true;
    if (e.key === 'Enter') {
      e.preventDefault();
      submit(p);
    }
  };
  el(sendId).onclick = () => submit(p);
  for (const b of box.querySelectorAll('.emote-btn')) {
    presetLines.add(b.dataset.msg);
    b.onclick = () => submit(p, b.dataset.msg);
  }
  return p;
}
function botReply() {
  // AI occasionally replies in public chat for fun!
  if (game.match && Math.random() < 0.55) {
    const bots = game.match.players.filter((p) => p.isBot && p.hp > 0);
    if (bots.length > 0) {
      const b = bots[Math.floor(Math.random() * bots.length)];
      const scheduledMatch = game.match;
      setTimeout(() => {
        if (scheduledMatch.game !== game.match?.game) return;
        const text = replies[Math.floor(Math.random() * replies.length)];
        const packet = { type: 'CHAT', sender: b.name, text, quick: true };
        receive(packet);
        broadcastToGuests(packet);
      }, 650);
    }
  }
}
function initChat() {
  panels = [
    mount('lobby', 'lobbyChatPanel', 'btnLobbyChatSend'),
    mount('arena', 'chatDock', 'btnArenaChatSend'),
  ];
  on('chat', receive);
  el('watchInvite').onclick = () => {
    if (!net.currentRoomCode) return;
    if (location.protocol === 'file:') return copyText(net.currentRoomCode);
    const addr = new URL(location.href);
    addr.searchParams.set('watch', net.currentRoomCode);
    copyText(addr.href);
  };
  el('hideLobbyChat').onclick = el('hideChat').onclick = () => toggleChat(false);
  el('lobbyChatSwitch').onclick = () => toggleChat(!ui.chatOpen);
  document.addEventListener('keydown', (e) => {
    if (ui.chatOpen && !e.isComposing && e.key === 'Escape') toggleChat(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (
      ui.chatOpen &&
      !e.target.closest('.chat-card,#chatSwitch,#mobileChat,#lobbyChatSwitch,.languagePicker')
    )
      toggleChat(false);
  });
  el('chatSwitch').onclick = () => toggleChat(!ui.chatOpen);
  updateAudience();
}
export { appendChatMessage, initChat, toggleChat, updateAudience, resetChat };
