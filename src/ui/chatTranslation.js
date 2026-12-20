import { chatTargets, translateChat } from '../i18n/chatTranslation.js';

// Reuse a message's controls when switching channels. The message never
// receives new fields, so nothing can leak into relay packets or replays.
const views = new WeakMap();

function label(element, zh, en) {
  element.dataset.en = en;
  element.textContent = zh;
}

export function addTranslation(row, msg) {
  const targets = chatTargets(msg.text);
  if (!targets.length) return;
  if (views.has(msg)) {
    row.append(views.get(msg));
    return;
  }
  const group = document.createElement('span');
  group.className = 'chatTranslate';
  const panel = document.createElement('span');
  panel.className = 'chatTranslation';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
  const cache = new Map();
  const controls = new Map();
  let active, request;

  function refresh() {
    for (const [target, button] of controls) {
      button.setAttribute('aria-expanded', String(active === target));
      if (active === target) label(button, '收起译文', 'Hide');
      else if (target === 'zh') label(button, '译成中文', 'To Chinese');
      else label(button, '译成英文', 'To English');
    }
    panel.hidden = !active;
  }
  function updatePanel(element) {
    const log = group.closest('.chat-messages');
    const pinned = log && log.scrollHeight - log.clientHeight - log.scrollTop < 6;
    panel.replaceChildren(element);
    if (pinned) log.scrollTop = log.scrollHeight;
  }
  function showTranslation(target, result) {
    const output = document.createElement('span');
    output.lang = target === 'en' ? 'en' : 'zh-CN';
    output.translate = false;
    output.textContent = result;
    updatePanel(output);
  }
  function fallback(target, waiting = false) {
    const notice = document.createElement('span');
    if (waiting) label(notice, '仍在准备本机翻译…', 'Still preparing on-device translation…');
    else label(notice, '本机翻译暂不可用。', 'Device translation unavailable. ');
    const content = document.createElement('span');
    content.append(notice);
    // Only offer an explicit handoff for public chat. Do not construct an
    // external URL, even for prefetching, until the player chooses to share.
    if (msg.channel !== 'all') return updatePanel(content);
    const open = document.createElement('button');
    open.type = 'button';
    label(open, '将此句发给 Google 翻译 ↗', 'Send this line to Google Translate ↗');
    open.onclick = () => {
      const url = new URL('https://translate.google.com/');
      url.search = new URLSearchParams({
        sl: 'auto',
        tl: target === 'zh' ? 'zh-CN' : 'en',
        text: msg.text,
        op: 'translate',
      });
      window.open(url.href, '_blank', 'noopener,noreferrer');
    };
    content.append(open);
    updatePanel(content);
  }

  async function toggle(target) {
    request?.abort();
    active = active === target ? null : target;
    refresh();
    panel.replaceChildren();
    if (!active) return;
    if (cache.has(target)) return showTranslation(target, cache.get(target));
    const work = new AbortController();
    request = work;
    const status = document.createElement('span');
    label(
      status,
      '正在本机翻译，首次可能需下载语言包…',
      'Translating on device. First use may download a language pack…',
    );
    updatePanel(status);
    const slow = setTimeout(() => fallback(target, true), 5000);
    const timer = setTimeout(() => {
      if (!work.signal.aborted) {
        work.abort();
        fallback(target);
      }
    }, 125000);
    const stop = () => {
      clearTimeout(slow);
      clearTimeout(timer);
    };
    work.signal.addEventListener('abort', stop, { once: true });
    try {
      const result = await translateChat(msg.text, target, work.signal);
      if (work.signal.aborted) return;
      cache.set(target, result);
      showTranslation(target, result);
    } catch {
      if (!work.signal.aborted) fallback(target);
    } finally {
      stop();
    }
  }
  for (const target of targets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.translateTo = target;
    button.onclick = () => toggle(target);
    controls.set(target, button);
    group.append(button);
  }
  group.append(panel);
  refresh();
  views.set(msg, group);
  row.append(group);
}
