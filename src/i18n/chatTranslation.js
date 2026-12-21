import { cardText } from './cards.js';
import { english } from './en.js';

// Complete phrases only. Do not run arbitrary chat through the UI fragment
// matcher: short labels can turn names and unknown sentences into nonsense.
const phrases = [
  ['你好世界', 'Hello world'],
  ['欢迎', 'Welcome'],
  ['欢迎加入', 'Welcome aboard'],
  ['你好', 'Hello', 'hi', 'hey'],
  ['大家好', 'Hello everyone', 'hi everyone', 'hello all', 'hi all', 'hey everyone'],
  ['你好吗', 'How are you'],
  ['你们好', 'Hey folks'],
  ['早上好', 'Good morning'],
  ['晚上好', 'Good evening'],
  ['谢谢', 'Thanks', 'thank you', 'ty', 'thx'],
  ['谢谢你', 'Thank you'],
  ['谢谢大家', 'Thanks everyone'],
  ['不客气', 'You’re welcome', 'no problem', 'yw'],
  ['没关系', 'No worries'],
  ['对不起', 'Sorry', 'my bad'],
  ['抱歉', 'My apologies'],
  ['好的', 'OK', 'okay', 'okey'],
  ['可以', 'Sure'],
  ['没问题', 'No problem'],
  ['是的', 'Yes', 'yep'],
  ['不行', 'No', 'nope'],
  ['再见', 'See you', 'bye', 'goodbye'],
  ['晚安', 'Good night'],
  ['准备好了吗', 'Are you ready', 'ready yet'],
  ['准备好了', 'Ready', 'ready to go'],
  ['我准备好了', 'I’m ready', 'i am ready'],
  ['我还没准备好', 'I’m not ready', 'i am not ready'],
  ['等一下', 'Wait a second', 'wait a minute', 'one sec', 'hold on', 'wait'],
  ['等等', 'Wait'],
  ['等我一下', 'Wait for me', 'please wait for me'],
  ['等我', 'Wait for me'],
  ['稍等', 'One moment'],
  ['开始吧', 'Let’s start', 'start the game', 'start please'],
  ['开局吧', 'Let’s get started'],
  ['加油', 'Let’s go', 'come on'],
  ['再来一局', 'One more game', 'one more', 'rematch', 'play again'],
  ['再来一局吗', 'Another round', 'one more round'],
  ['祝你好运', 'Good luck', 'gl'],
  ['玩得开心', 'Have fun', 'hf'],
  ['祝大家玩得开心', 'Good luck and have fun', 'glhf', 'gl hf'],
  ['打得好', 'Well played', 'wp', 'great play'],
  ['漂亮', 'Nice', 'nice one'],
  ['好牌', 'Nice play', 'nice hand'],
  ['打得不错', 'Good game', 'gg'],
  ['这局打得好', 'Good game, well played', 'ggwp', 'gg wp'],
  ['我们赢了', 'We won'],
  ['我掉线了', 'I disconnected', 'i got disconnected'],
  ['我回来了', 'I’m back', 'i am back'],
  ['有点卡', 'I’m lagging', 'lagging'],
  ['救命', 'Help', 'help me'],
  ['帮帮我', 'Help me', 'please help me'],
  ['需要支援', 'Need backup'],
  ['我需要治疗', 'I need healing', 'need healing', 'i need a heal'],
  ['帮我恢复心态', 'Heal me', 'please heal me', 'heal me please'],
  ['先奶我', 'Heal me first'],
  ['我来治疗', 'I’ll heal', 'i will heal'],
  ['我来顶班', 'I’ll cover you', 'i will cover you'],
  ['保护我', 'Protect me', 'cover me'],
  ['帮我顶一下', 'Cover for me'],
  ['我的心态快崩了', 'I’m low on Sanity', 'i am low on Sanity', 'i am low', 'i’m low'],
  ['先上护盾', 'Shield up first', 'shield first'],
  ['给我加盾', 'Shield me', 'give me a shield'],
  ['先防守', 'Defend first'],
  ['先打项目经理', 'Focus the Project Manager first'],
  ['先打奶妈', 'Focus the healer first'],
  ['别着急', 'Take your time'],
  ['一起打', 'Let’s attack together'],
  ['先打谁', 'Who do we attack first'],
  ['我们能赢', 'We can win'],
  ['跟我来', 'Follow me'],
  ['先别出牌', 'Hold your cards'],
  ['等下回合', 'Wait until next turn'],
  ['轮到我了', 'My turn'],
  ['我需要护盾', 'I need a shield'],
  ['你有治疗牌吗', 'Do you have a healing card'],
  ['一起打老板', 'Let’s attack the boss together'],
  ['别打我', 'Don’t attack me', 'don’t hit me', 'spare me'],
  ['别集火我', 'Don’t focus me'],
  ['集火', 'Focus fire'],
  ['一起上', 'Attack together'],
  ['集火老板', 'Focus the boss', 'focus boss'],
  ['先打老板', 'Attack the boss first', 'hit the boss first'],
  ['打老板', 'Attack the boss', 'attack boss', 'hit the boss'],
  ['集火心态最低的对手', 'Focus the lowest Sanity enemy'],
  ['该你了', 'Your turn', 'it’s your turn'],
  ['轮到你了', 'It’s your turn'],
  ['结束回合', 'End turn', 'end your turn'],
  ['我没牌了', 'I’m out of cards', 'i have no cards'],
  ['我没有咖啡因了', 'I’m out of Caffeine', 'i have no caffeine'],
  ['我来打', 'I’ll attack'],
  ['不要加班', 'No overtime'],
  ['下班', 'Clock out'],
  ['该下班了', 'Time to clock out'],
  ['我要下班了', 'I’m clocking out'],
  ['加班', 'Overtime'],
  ['护盾', 'Shield'],
  ['咖啡因', 'Caffeine'],
  ['心态', 'Sanity'],
  ...[
    '准点下班',
    '去健身',
    '集中救火',
    '拆分需求',
    '接下急单',
    '好牌！直接带走🔥',
    '救命，心态要崩了💀',
    '别打我！去打心态最高的！🎯',
  ].map((key) => [key, english[key]]),
];

const normalize = (s) =>
  s.normalize('NFKC').trim().toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ');
const toEnglish = new Map(),
  toChinese = new Map();
for (const [zh, en, ...aliases] of [...Object.entries(cardText), ...phrases]) {
  toEnglish.set(normalize(zh), en);
  for (const variant of [en, ...aliases]) toChinese.set(normalize(variant), zh);
}
// Recognize legacy player input, but always render the current terminology.
for (const [old, current] of [
  ['给我加血', '帮我恢复心态'],
  ['我快没血了', '我的心态快崩了'],
  ['集火残血', '集火心态最低的对手'],
  ['别打我！去打血最多的！🎯', '别打我！去打心态最高的！🎯'],
])
  toEnglish.set(normalize(old), toEnglish.get(normalize(current)));
for (const old of ['I’m low on health', 'i am low on health'])
  toChinese.set(normalize(old), '我的心态快崩了');
toChinese.set(normalize('Focus the lowest HP enemy'), '集火心态最低的对手');
for (const verb of ['集火', '先打', '打']) {
  const translated = toEnglish.get(verb + '老板');
  for (const spelling of ['boss', ' boss', '总监']) toEnglish.set(verb + spelling, translated);
}

export function chatTargets(text) {
  const han = /\p{Script=Han}/u.test(text);
  const latin = /[a-z]/i.test(text);
  return [...(han ? ['en'] : []), ...(latin ? ['zh'] : [])];
}

export function phraseTranslation(text, target) {
  const table = target === 'en' ? toEnglish : toChinese;
  const exact = table.get(normalize(text));
  if (exact) return exact;
  // Translate whole clauses only if each one is known. Preserve emoji and scores.
  const parts = text.split(/([,.!?，。？！、;；\n]+)/u);
  let changed = false;
  for (let i = 0; i < parts.length; i += 2) {
    const part = parts[i];
    if (!chatTargets(part).includes(target)) continue;
    const match = part.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su);
    const translated = table.get(normalize(match[2]));
    if (!translated) return;
    changed = true;
    parts[i] = match[1] + translated + match[3];
  }
  if (!changed) return;
  const punctuation =
    target === 'en'
      ? { '，': ', ', '！': '! ', '？': '? ', '。': '. ', '；': '; ' }
      : { ',': '，', '!': '！', '?': '？', '.': '。', ';': '；' };
  for (let i = 1; i < parts.length; i += 2)
    parts[i] = Array.from(parts[i], (c) => punctuation[c] || c).join('');
  return parts.join('').trim().replace(/ +/g, ' ');
}

// One device-local language pack per direction, shared between chat panels.
// Never upload chat to an API or persist user text in the language cache.
const engines = new Map();
function deviceTranslator(target) {
  if (!globalThis.Translator?.create) throw new Error('unavailable');
  if (!engines.has(target)) {
    const pair = { sourceLanguage: target === 'en' ? 'zh' : 'en', targetLanguage: target };
    // Invoke create from the original tap so downloads have user activation.
    const loading = new AbortController();
    const timer = setTimeout(() => loading.abort(), 120000);
    const task = globalThis.Translator.create({ ...pair, signal: loading.signal })
      .catch((error) => {
        engines.delete(target);
        throw error;
      })
      .finally(() => clearTimeout(timer));
    engines.set(target, task);
  }
  return engines.get(target);
}

export async function translateChat(text, target, signal) {
  const known = phraseTranslation(text, target);
  if (known) return known;
  const translator = await deviceTranslator(target);
  signal.throwIfAborted();
  const result = (await translator.translate(text, { signal })).trim();
  if (!result || normalize(result) === normalize(text)) throw new Error('untranslated');
  return result;
}
