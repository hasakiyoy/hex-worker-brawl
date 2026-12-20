import { roles } from '../data/roles.js';
import { avatarSide as side, avatarLength } from '../data/avatars.js';
import { portrait } from './board.js';
import { el } from './dom.js';

function canvas() {
  const c = document.createElement('canvas');
  c.width = c.height = side;
  return c.getContext('2d', { alpha: false });
}
function paint(node, avatar) {
  if (avatar.length !== avatarLength) {
    node.innerHTML = portrait({ role: avatar });
    return;
  }
  const ctx = canvas();
  const pixels = ctx.createImageData(side, side);
  const bytes = atob(avatar);
  for (let i = 0, j = 0; i < bytes.length; ) {
    for (let k = 0; k < 3; k++) pixels.data[j++] = bytes.charCodeAt(i++);
    pixels.data[j++] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  node.replaceChildren(ctx.canvas);
}
export function drawAvatar(avatar) {
  el('badgeAvatar').hidden = false;
  for (const id of ['badgeAvatar', 'profileAvatar']) paint(el(id), avatar);
  for (const btn of el('avatarChoices').children)
    btn.setAttribute('aria-pressed', btn.dataset.avatar === avatar);
}
async function thumbnail(file) {
  if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/webp', 'image/png'].includes(file.type))
    throw Error();
  const image = await createImageBitmap(file);
  const ctx = canvas();
  try {
    const { width: w, height: h } = image,
      d = Math.min(w, h);
    ctx.fillStyle = '#292441';
    ctx.fillRect(0, 0, side, side);
    ctx.drawImage(image, (w - d) / 2, (h - d) / 2, d, d, 0, 0, side, side);
  } finally {
    image.close();
  }
  const data = ctx.getImageData(0, 0, side, side).data;
  let rgb = '';
  for (let i = 0; i < data.length; i += 4) rgb += String.fromCharCode(data[i], data[i + 1], data[i + 2]);
  return btoa(rgb);
}
export function initAvatar(save, message) {
  const edit = el('avatarEdit'),
    picker = el('avatarPicker'),
    input = el('avatarFile');
  edit.onclick = () => {
    picker.hidden = !picker.hidden;
    edit.setAttribute('aria-expanded', !picker.hidden);
  };
  for (const role of roles) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.avatar = role.id;
    btn.setAttribute('aria-label', role.name);
    paint(btn, role.id);
    btn.onclick = () => save({ avatar: role.id });
    el('avatarChoices').append(btn);
  }
  el('avatarUpload').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    el('profileDetails').inert = true;
    try {
      await save({ avatar: await thumbnail(file) });
    } catch {
      message('图片无效或超过 5 MB，请重新选择。');
    } finally {
      el('profileDetails').inert = false;
    }
  };
}
