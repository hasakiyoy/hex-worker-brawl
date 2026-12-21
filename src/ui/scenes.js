// A view preference only. Never dispatch room messages or write match state here.
import { seatLayout } from './seating.js';
import { portrait } from './art.js';
import { roles } from '../data/roles.js';
import { Sound } from '../audio.js';
const options = {
  day: ['开放工位', '09:00', '晨光穿过落地窗，绿植环绕着明亮的开放办公桌。'],
  night: ['午夜加班', '00:00', '蓝紫色的城市夜景，两盏暖黄台灯照亮深夜的工位。'],
  review: ['年终述职', '17:30', '夕阳映在会议长桌上，尽头是总监的高背主位。'],
};
export function initScenes() {
  const byId = (id) => document.getElementById(id);
  const modal = byId('sceneDialog');
  const root = document.documentElement;
  let draft;
  function choices(id, attr, select) {
    const buttons = Object.entries(options).map(([key, [title, time]]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset[attr] = key;
      button.dataset.art = key;
      button.innerHTML =
        '<i aria-hidden="true"></i><span>' + title + '</span><small>' + time + '</small>';
      button.onclick = () => select(key);
      byId(id).append(button);
      return button;
    });
    return (key) =>
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === key)));
  }
  byId('lobbyCrew').innerHTML = ['c_storm', 'p_arc', 'p_rain']
    .map((role) => portrait({ role }))
    .join('');
  const mark = choices('sceneChoices', 'sceneChoice', use);
  const markDraft = choices('previewChoices', 'previewChoice', preview);
  function use(key) {
    root.dataset.scene = key;
    Sound.setScene(key);
    byId('moSceneTitle').textContent = options[key][0];
    byId('sceneTime').textContent = options[key][1] + '　 /　 ' + options[key][0];
    mark(key);
    try {
      sessionStorage.setItem('hex.tableScene', key);
    } catch {
      /* Storage can be disabled in an embedded preview. */
    }
  }
  function preview(key) {
    draft = key;
    modal.dataset.art = key;
    byId('sceneTitle').textContent = options[key][0];
    byId('previewTime').textContent = options[key][1];
    byId('scenePanorama').setAttribute('aria-label', options[key][2]);
    const people = roles.slice(0, 10).map((r, i) => ({ id: i, role: r.id, team: 1 + (i % 2) }));
    const positions = seatLayout(people, people[0], key);
    byId('scenePanorama').innerHTML = people
      .map(
        (p, i) =>
          '<i class="sampleSeat" style="left:' +
          positions[i].x +
          '%;top:' +
          positions[i].y +
          '%">' +
          portrait(p) +
          '</i>',
      )
      .join('');
    markDraft(key);
  }
  let initial;
  try {
    initial = sessionStorage.getItem('hex.tableScene');
  } catch {
    /* In-memory selection still works. */
  }
  use(Object.hasOwn(options, initial) ? initial : 'day');
  byId('showScene').onclick = () => {
    preview(root.dataset.scene);
    modal.showModal();
  };
  byId('closeScene').onclick = () => modal.close();
  byId('useScene').onclick = () => {
    use(draft);
    modal.close();
  };
  // A host may start a match while another player is looking at a scene.
  const lobby = byId('lobbyView');
  new MutationObserver(() => {
    if (modal.open && lobby.classList.contains('hidden')) modal.close();
  }).observe(lobby, { attributes: true, attributeFilter: ['class'] });
}
