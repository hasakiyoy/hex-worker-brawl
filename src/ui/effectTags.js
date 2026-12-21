import { enText } from '../i18n/messages.js';
import { escapeHtml as esc } from './dom.js';

// Split only the presentation copy. Keep the original rule for the tooltip,
// language changes, card review and any conditions we don't abbreviate.
function compact(rule) {
  return rule
    .replace(/(?:自己|自身)\s*\+(\d+)\s*盾/g, '护盾 +$1')
    .replace(/(?:获得|获)\s*(\d+)\s*点?(?:甩锅)?护盾/g, '护盾 +$1')
    .replace(/(?:自己|自身)\s*\+(\d+)\s*费/g, '咖啡因 +$1')
    .replace(/(?:恢复|回复)\s*(\d+)\s*点?心态/g, '心态 +$1')
    .replace(/恢复心态\s*(\d+)/g, '心态 +$1')
    .replace(/若(?:本回合)?已出过牌则心态/g, '本回合非首张改为心态')
    .replace(/若目标心态全满则改为心态/g, '目标满心态改为')
    .replace(/敌方全体扣 (\d+) 心态并各挂 (\d+) 层【加班】/g, '敌全体心态 −$1，敌全体加班 +$2')
    .replace(/每命中 (\d+) 人自己回 (\d+) 心态/g, '每中 $1 人自身心态 +$2')
    .replace(/保留一半护盾并扣除目标/g, '保留半盾，扣除目标')
    .replace(/扣除目标等同于护盾值两倍的心态/g, '目标心态 −双倍盾值')
    .replace(/与选定目标互换当前的【甩锅护盾】数值！/g, '与目标互换护盾')
    .replace(/互换护盾后自己额外再 \+(\d+) 点护盾！/g, '互换护盾，自身护盾 +$1')
    .replace(/从目标手牌随机偷走 (\d+) 张据为己有/g, '随机偷牌 $1 张')
    .replace(/偷走目标 (\d+) 张牌并使其费用 -1/g, '偷牌 $1 张，偷来的牌费用 −1')
    .replace(/吸走目标最多 (\d+) 点甩锅盾加到自己身上/g, '吸走目标护盾 ≤$1')
    .replace(/把你身上的全部【加班】层数转移给目标/g, '全部加班转给目标')
    .replace(/随机复制 (\d+) 张你手中的其他卡牌并加入手牌/g, '随机复制其他手牌 $1 张')
    .replace(/复制 (\d+) 张手牌且使其直接升为 ★ 黄金卡！/g, '复制 $1 张手牌并升星')
    .replace(/获 (\d+) 盾并挂陷阱：下次挨打反击，攻击者心态/g, '护盾 +$1，下次反击 · 对方心态')
    .replace(/敌方全体/g, '敌全体')
    .replace(/己方全体/g, '全队')
    .replace(/清掉 (\d+) 点已延后压力/g, '延后压力 −$1')
    .replace(/下次受击延后最多 (\d+) 点心态损失/g, '下次受击延后 ≤$1')
    .replace(/免打扰时上限/g, '免打扰上限')
    .replace(/本回合准点下班后额外 \+(\d+) 盾/g, '本回合下班后 +$1 盾')
    .replace(/额外扣 (\d+) 心态/g, '额外心态 −$1')
    .replace(/敌全体\s*无视护盾，目标心态/g, '敌全体穿盾 · 心态')
    .replace(/无视护盾，/g, '穿盾 · ')
    .replace(/反击陷阱，心态/g, '反击 · 心态')
    .replace(/随机触发([一两])项/g, '随机$1项')
    .replace(/Gain (\d+) Shield/g, 'Shield +$1')
    .replace(/Gain (\d+) Caffeine/g, 'Caffeine +$1')
    .replace(/Bypass Shield, /g, 'Pierce · ')
    .replace(/Counter trap, /g, 'Counter · ')
    .replace(/([+−])\s+(\d)/g, '$1$2');
}
export function tagParts(rule) {
  const text = compact(rule);
  const random = text.match(/^((?:随机(?:一项|两项|触发)|Random [12]|Roll ×\d+))[:：]\s*(.*)$/);
  const parts = random
    ? [random[1], ...random[2].split(/\s*\/\s*/)]
    : text.split(/[；。，、]|\. (?=[A-Z0-9+−])/);
  return parts.map((x) => x.trim()).filter(Boolean);
}

function tone(text) {
  if (
    /^(?:随机[一两]|随机触发|光盘|换乘|蓄力|连玩|本回合|免打扰|Random [12]|Roll|Charge|Clean Plate|Encore|Transfer)/.test(
      text,
    )
  )
    return 'trigger';
  if (/心态\s*[-−]|[-−]\d+ Sanity|Pay .*Sanity|加班|Overtime|弃敌|锁费|锁 \d+ 费|Lock/.test(text))
    return 'loss';
  if (/心态\s*\+|Heal|\+\d+ Sanity|净化|Cleanse/.test(text)) return 'gain';
  if (/盾|免疫|Shield|压力|Delay/.test(text)) return 'guard';
  return 'utility';
}
function labels(source, english) {
  const parts = tagParts(english ? enText(source) : source);
  return parts
    .map((part) => '<span class="effectTag ' + tone(part) + '">' + esc(part) + '</span>')
    .join(' ');
}
export function effectTags(source, english = globalThis.document?.documentElement.lang === 'en') {
  if (!source) return '';
  const safe = esc(source).replaceAll('"', '&quot;');
  return (
    '<span class="effectList" data-rule="' +
    safe +
    '" translate="no">' +
    labels(source, english) +
    '</span>'
  );
}
export function initEffectTags() {
  document.addEventListener('language-updated', () => {
    const en = document.documentElement.lang === 'en';
    for (const list of document.querySelectorAll('.effectList[data-rule]'))
      list.innerHTML = labels(list.dataset.rule, en);
  });
}
