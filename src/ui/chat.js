import { game, net, ui } from '../session.js';
import { copyText, el, escapeHtml } from './dom.js';
import { Sound } from '../audio.js';
import { getMyNick } from './lobby.js';
import { broadcastToGuests, sendToHost } from '../network/transport.js';

function appendChatMessage(senderName, text, isSpec = false, isSys = false) {
  if (game.match && !ui.chatOpen) {
    ui.unread++;
    updateAudience();
  }
  ['lobbyChatMsgs', 'arenaChatMsgs'].forEach((boxId) => {
    const box = document.getElementById(boxId);
    if (!box) return;
    const div = document.createElement('div');
    if (isSys) {
      div.className = 'chat-msg sys';
      div.textContent = `• ${text}`;
    } else {
      div.className = 'chat-msg';
      const tag = isSpec ? '<span class="sender spec-tag">[观战] ' : '<span class="sender">';
      div.innerHTML = `${tag}${escapeHtml(senderName)}：</span><span>${escapeHtml(text)}</span>`;
    }
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  });
}

function sendPublicChat(rawText) {
  const text = (rawText || '').trim();
  if (!text) return;
  Sound.init();
  Sound.play('chat');
  const nick = getMyNick();

  if (net.mode === 'bot') {
    appendChatMessage(nick, text, false, false);
    broadcastToGuests({ type: 'CHAT', sender: nick, text });
    // AI occasionally replies in public chat for fun!
    if (game.match && Math.random() < 0.55) {
      const bots = game.match.players.filter((p) => p.isBot && p.hp > 0);
      if (bots.length > 0) {
        const b = bots[Math.floor(Math.random() * bots.length)];
        const replies = [
          '收到，正在拉齐颗粒度！',
          '别急，这个需求排期到下个月了',
          '先闭环一下你的护盾吧兄弟',
          '卷不动了，我要准点下班！',
          '已抄送老板，请知悉👀',
        ];
        const scheduledMatch = game.match;
        setTimeout(() => {
          if (scheduledMatch !== game.match) return;
          const text = replies[Math.floor(Math.random() * replies.length)];
          appendChatMessage(b.name, text, false, false);
          broadcastToGuests({ type: 'CHAT', sender: b.name, text });
        }, 650);
      }
    }
    return;
  }

  if (net.mode === 'host') {
    appendChatMessage(nick, text, false, false);
    broadcastToGuests({ type: 'CHAT', sender: nick, text, isSpec: false });
  } else if (net.mode === 'join') {
    sendToHost({ type: 'REQ_CHAT', sender: nick, text, isSpec: net.isSpectator });
  }
}

function updateAudience() {
  const chat = el('mobileChat');
  if (chat) {
    chat.setAttribute('aria-expanded', String(ui.chatOpen));
    chat.querySelector('b').textContent = ui.unread ? Math.min(ui.unread, 99) : '';
  }
  el('specOnlineTag').textContent = net.lobbyMembers.filter((m) => m.isSpectator).length + ' 人观战';
  el('chatSwitch').textContent = '💬 公屏' + (ui.unread ? ' · ' + Math.min(ui.unread, 99) : '');
}

function toggleChat(open) {
  ui.chatOpen = open;
  el('chatDock').classList.toggle('hidden', !open);
  if (open) {
    ui.unread = 0;
    el('arenaChatMsgs').scrollTop = el('arenaChatMsgs').scrollHeight;
  }
  updateAudience();
}

function initChat() {
  el('watchInvite').onclick = () => {
    if (!net.currentRoomCode) return;
    if (location.protocol === 'file:') return copyText(net.currentRoomCode);
    const addr = new URL(location.href);
    addr.searchParams.set('watch', net.currentRoomCode);
    copyText(addr.href);
  };
  el('hideChat').onclick = () => toggleChat(false);
  el('chatSwitch').onclick = () => toggleChat(!ui.chatOpen);
  document.getElementById('btnLobbyChatSend').addEventListener('click', () => {
    const inp = document.getElementById('lobbyChatInput');
    sendPublicChat(inp.value);
    inp.value = '';
  });
  document.getElementById('lobbyChatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      sendPublicChat(e.target.value);
      e.target.value = '';
    }
  });
  document.getElementById('btnArenaChatSend').addEventListener('click', () => {
    const inp = document.getElementById('arenaChatInput');
    sendPublicChat(inp.value);
    inp.value = '';
  });
  document.getElementById('arenaChatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      sendPublicChat(e.target.value);
      e.target.value = '';
    }
  });
  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => sendPublicChat(btn.dataset.msg));
  });
}
export { appendChatMessage, initChat, toggleChat, updateAudience };
