import { openBasics } from './ui/basics.js';
import { initEffectTags } from './ui/effectTags.js';
import { initReel } from './ui/reel.js';
import { initProfile } from './ui/profile.js';
import { initLanguage, t } from './i18n/index.js';
import { cloudEnabled, initCloud, initMatchmaking } from './network/cloud.js';
import { initSound } from './ui/sound.js';
import { initScenes } from './ui/scenes.js';
import { initLobby } from './ui/lobby.js';
import { initCatalog } from './ui/catalog.js';
import { initChat } from './ui/chat.js';
import { initArena, renderArena } from './ui/arena.js';
import { initChoices } from './ui/choices.js';
import { initHistory, addLog } from './ui/history.js';
import { initTooltips } from './ui/tooltips.js';
import { initIdentity } from './network/identity.js';
import { initRecovery } from './network/recovery.js';
import { initWorkspace } from './ui/workspace.js';
import { net, game } from './session.js';
import {
  createMultiplayerRoom,
  joinMultiplayerRoom,
  leaveRoom,
  startBotBrawl,
  startTrainingMatch,
  continueWithDeck,
  prepareRematch,
} from './network/rooms.js';
import { copyText, el, showToast } from './ui/dom.js';

import { on } from './game/events.js';
import { runBotStep } from './game/bots.js';
import { showResults } from './ui/results.js';
import { triggerRoundDraftIfNeeded } from './ui/augments.js';
import { broadcastState, broadcastToGuests } from './network/transport.js';

on('report', (row) => {
  addLog(row.text, row.kind, row.round, row.details, row.event);
  if (net.mode !== 'join') broadcastToGuests({ type: 'LOG', ...row });
});
on('change', () => {
  broadcastState();
  renderArena();
});
on('draft', triggerRoundDraftIfNeeded);
on('finished', showResults);
on('bot', runBotStep);
on('toast', showToast);
initLanguage();
initEffectTags();
initLobby();
initProfile();
initCatalog();
initReel();
initChat();
initArena();
initScenes();
initSound();
initChoices();
initHistory();
initTooltips();
initIdentity();
initMatchmaking();
if (cloudEnabled) initCloud();
else initRecovery();
initWorkspace();
window.addEventListener('pagehide', () => {
  if (!net.cloudSend && net.currentRoomCode) leaveRoom();
});

el('quickHire').onclick = () => {
  if (!net.currentRoomCode && !game.match) openBasics({ start: startTrainingMatch });
};
el('friends').onclick = () => {
  if (net.mode === 'bot') document.querySelector('[data-mode="host"]').click();
  document.querySelector('.tabs').scrollIntoView({ block: 'center' });
};
el('quit').onclick = () => {
  if (
    net.mode === 'bot' ||
    confirm(t(net.mode === 'host' ? '离开本局并将房主移交给其他人？' : '离开本局并返回大厅？'))
  )
    leaveRoom();
};

document.getElementById('btnCreateRoom').addEventListener('click', createMultiplayerRoom);

document.getElementById('btnCopyRoom').addEventListener('click', () => {
  if (net.currentRoomCode) copyText(net.currentRoomCode);
});



document.getElementById('btnJoinRoom').addEventListener('click', () => joinMultiplayerRoom(false));

document.getElementById('btnSpecRoom').addEventListener('click', () => joinMultiplayerRoom(true));

document.getElementById('joinCodeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !el('btnJoinRoom').disabled) joinMultiplayerRoom(false);
});

document.getElementById('btnStartBot').addEventListener('click', startBotBrawl);

el('btnSpecLeave').onclick = () => el('quit').click();

document.getElementById('btnRematch').addEventListener('click', () => {
  if (net.cloudSend && net.mode !== 'join') return net.cloudSend({ type: 'rematch' });
  if (net.mode === 'bot') {
    if (game.match?.training) startTrainingMatch();
    else startBotBrawl();
  } else if (net.mode === 'host') {
    prepareRematch();
  } else {
    showToast('等待房主点击再来一局...');
  }
});

el('continueWithDeck').onclick = continueWithDeck;
el('btnBackLobby').onclick = leaveRoom;
el('leaveSolo').onclick = leaveRoom;

if (typeof location !== 'undefined') {
  const link = new URL(location.href),
    code = link.searchParams.get('watch');
  if (/^\d{4}$/.test(code || '')) {
    link.searchParams.delete('watch');
    history.replaceState(null, '', link.href);
    document.querySelector('[data-mode="join"]').click();
    el('joinCodeInput').value = code;
    window.addEventListener(
      'load',
      () => {
        if (!net.currentRoomCode && net.mode === 'join') joinMultiplayerRoom(true);
      },
      { once: true },
    );
  }
}
