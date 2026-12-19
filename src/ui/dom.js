const el = (id) => document.getElementById(id);

function showToast(msg, kind = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.toggle('rageNotice', kind === 'rage');
  el.classList.remove('hidden');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add('hidden'), 2800);
}

function setConnStatus(online, text) {
  document.getElementById('connDot').classList.toggle('online', online);
  document.getElementById('connText').textContent = text;
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(text)
      .then(() => showToast(text.length > 4 ? '已复制观战链接' : '已复制房号：' + text))
      .catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(text.length > 4 ? '已复制观战链接' : '已复制房号：' + text);
  } catch {}
  ta.remove();
}
export { copyText, el, escapeHtml, setConnStatus, showToast };
