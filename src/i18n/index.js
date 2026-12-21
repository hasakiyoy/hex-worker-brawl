import { game, net } from '../session.js';
import { enText } from './messages.js';

const key = 'hex.language.v1';
const attrs = ['title', 'placeholder', 'aria-label', 'aria-valuetext', 'alt'];
const originals = new WeakMap();
let choice = 'auto';
try {
  choice = localStorage.getItem(key) || 'auto';
} catch {}
if (!['auto', 'zh-CN', 'en'].includes(choice)) choice = 'auto';

export function resolveLocale(preference, system) {
  if (preference !== 'auto') return preference;
  return /^(zh\b|schinese|tchinese)/i.test(system) ? 'zh-CN' : 'en';
}
const locale = () => resolveLocale(choice, navigator.language);
export const t = (source) => (locale() === 'en' ? enText(source) : source);

// Stay at the display boundary. Existing templates, local saves and both room
// protocols always retain their original messages, regardless of host locale.
// A mobile control can mirror a desktop label after it has been localized.
export function sourceText(element) {
  return Array.from(element.childNodes, (n) => {
    if (n.nodeType !== 3) return sourceText(n);
    const prior = originals.get(n)?.[''];
    return prior?.rendered === n.data ? prior.source : n.data;
  }).join('');
}
const namesIn =
  '.cineName,.playedCard,#playedInfo,.report,.player-chip,.seat-name,.pawn small,.moName,#moActor,#meName,#turnBanner,#moHint,#endTitle,#endDesc,#lastPlayedWrap,.moLast,#statusList strong,#statusList .source,#poolInfo div,#choiceList button span,#mobileFlow span,#desktopFlow span,#toast,.chatPicker,.chatTag,.sys,li,.statusPlayer,#specName';
function localize(node, attr, people) {
  const parent = attr ? node : node.parentElement;
  if (!parent || parent.closest('script,style,textarea,[translate=no]')) return;
  const value = attr ? node.getAttribute(attr) : node.data;
  if (!value) return;
  const previous = originals.get(node)?.[attr];
  const source = previous?.rendered === value ? previous.source : value;
  if (!/\p{Script=Han}/u.test(source) && (attr || !parent.dataset.en)) return;
  if (locale() === 'zh-CN' && !previous) return;
  if (previous?.rendered === value && previous.locale === locale()) return;
  const translated =
    (!attr && parent.dataset.en) || enText(source, parent.closest(namesIn) ? people : []);
  const rendered = locale() === 'en' ? translated : source;
  if (value === rendered) return;
  if (!originals.has(node)) originals.set(node, {});
  originals.get(node)[attr] = { source, rendered, locale: locale() };
  if (attr) node.setAttribute(attr, rendered);
  else node.data = rendered;
}
function render(roots) {
  const people = [...net.lobbyMembers, ...(game.match?.players || [])]
    .filter((p) => !p.isBot)
    .map((p) => p.name);
  const seen = new Set();
  function visit(node) {
    if (seen.has(node) || !node.isConnected) return;
    seen.add(node);
    if (node.nodeType === 3) return localize(node, '', people);
    if (node.nodeType !== 1 || node.matches('script,style,textarea,[translate=no]')) return;
    if (node.matches('[data-language]')) {
      node.value = choice;
      const label = node.closest('.languagePicker').querySelector('span');
      const text = choice === 'auto' ? node.getAttribute('aria-label') : node.selectedOptions[0].label;
      if (label.textContent !== text) label.textContent = text;
    }
    for (const a of attrs) if (node.hasAttribute(a)) localize(node, a, people);
    for (const child of node.childNodes) visit(child);
  }
  for (const root of roots) visit(root);
}
export function initLanguage() {
  function update() {
    document.documentElement.lang = locale();
    render([document.documentElement]);
    document.dispatchEvent(new Event('language-updated'));
  }
  document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-language]')) return;
    choice = e.target.value;
    try {
      localStorage.setItem(key, choice);
    } catch {}
    update();
  });
  window.addEventListener('languagechange', update);
  update();
  const observer = new MutationObserver((records) => {
    const roots = new Set();
    for (const r of records) {
      if (r.type === 'childList') {
        for (const n of r.addedNodes) roots.add(n);
      } else roots.add(r.target);
    }
    render(roots);
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: attrs,
  });
}
