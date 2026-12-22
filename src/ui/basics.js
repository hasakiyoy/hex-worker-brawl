import { shifts } from '../data/day.js';
import { practiceLab } from './practiceLab.js';
import { DRAFT_SECONDS } from '../game/offers.js';
import { faceArt, portrait } from './art.js';

// The example uses the same card and hit forecast as the board, with two disposable seats.
const task = { ...shifts.fire.cards.find((c) => c.id === 'day_task'), star: 2 };
const resources = [
  [
    'sanity',
    '♥',
    '心态',
    'Sanity',
    '42',
    '你的生存值。降到 0 就出局。',
    'Hit zero and you’re out. Protect yours and wear down your rival’s.',
  ],
  [
    'guard',
    '⬟',
    '护盾',
    'Shield',
    '0',
    '1 点护盾挡住 1 点普通攻击，剩下的才扣心态。',
    'Each point blocks 1 point of a normal hit before it reaches Sanity.',
  ],
  [
    'energy',
    '☕︎',
    '咖啡因',
    'Caffeine',
    '1/1',
    '出牌时消耗。左边是剩余点数，右边是上限。每回合补充。',
    'Pays for cards. The numbers show what’s left and your limit. Refills on your turn.',
  ],
  [
    'cash',
    '◈',
    '金币',
    'Gold',
    '3',
    '洗牌、加抽、刷新海克斯都能用。普通局还可花 3 金买咖啡，本回合咖啡因 +1。',
    'Redraw, draw extra or reroll perks. Outside practice, 3 Gold buys 1 extra Caffeine for this turn.',
  ],
];
const glossary = [
  [
    '待办',
    'Tasks',
    '有些牌让你攒待办，最多 4 件。「集中救火」会一次用完，每件增加 2 点攻击。',
    'Bank up to 4 tasks. Fire Drill spends them all for 2 extra points per task.',
  ],
  [
    '合成',
    'Merge',
    '手里有一张普通牌时，再摸到同名普通牌，两张会自动合成一张更强的 ★ 牌。',
    'Draw a second copy of a regular card in hand and the pair merges into a stronger ★ card.',
  ],
  [
    '联动',
    'Combo',
    '满足牌面条件就有额外效果。比如同一回合先「准点下班」再「去健身」，额外获得 3 点护盾。',
    'Meet a card’s condition for an extra effect. Out at Five followed by Hit the Gym on the same turn grants 3 extra Shield.',
  ],
  [
    '天赋',
    'Talent',
    '角色自带的能力。教程里双方都是项目经理，每回合打出第一张牌时，自己获得 2 点护盾，给对手加 1 层加班。',
    'Your built-in perk. Both trainees are Project Managers. Your first play each turn gives you 2 Shield and your rival 1 Overtime.',
  ],
  [
    '加班',
    'Overtime',
    '最多 5 层。轮到你时每层扣 1 心态，结算后减少 1 层。',
    'Up to 5 stacks. Lose 1 Sanity per stack at the start of your turn, then shed one stack.',
  ],
  [
    '蓝屏',
    'Blue Screen',
    '下回合能用的咖啡因变少。「准点下班」能挡住下一次蓝屏。',
    'Cuts your Caffeine next turn. Out at Five blocks the next Blue Screen.',
  ],
  [
    '海克斯',
    'Augments',
    `普通局开局和第 4 轮各有 ${DRAFT_SECONDS} 秒三选一。每格单独免费刷新 1 次，再花 1 金可重刷该格 1 次。确认后锁定，下次三选一重置次数。`,
    `Pick one of three perks in ${DRAFT_SECONDS} seconds at the start and in round 4. Each slot gets one free reroll and one for 1 Gold. Confirm to lock. Rerolls reset at the next pick.`,
  ],
  [
    '牌组倾向',
    'Deck focus',
    '救火流偏治疗，协作流偏护盾，准点下班流偏控制。自由抽牌起手至少有 1 张低费牌（0～1 费）。倾向影响随机摸牌，不能保证下一张。',
    'Firefighting favors healing, Teamwork favors Shield and Clock Watcher favors control. Free Draw starts with at least one 0–1 cost card. Focus changes the odds, not the next card.',
  ],
  [
    '普通单挑',
    'Duels',
    '1v1 不出群伤或群体治疗牌。把对手心态降到 0 就赢，不限 3 轮。默认每次出牌 15 秒，成功出牌才重新计时。',
    'No area damage or team healing cards in 1v1. Reduce your rival to zero Sanity to win. No three-round limit. By default you get 15 seconds per play, refreshed only after playing a card.',
  ],
];

export function openBasics({ start, resume }) {
  if (document.getElementById('tutorialBasics')) return;
  const en = document.documentElement.lang === 'en';
  const tr = (zh, english) => (en ? english : zh);
  const dialog = document.createElement('dialog');
  dialog.id = 'tutorialBasics';
  dialog.translate = false;
  dialog.setAttribute('aria-labelledby', 'basicsTitle');
  dialog.innerHTML = `
    <div class="briefHeading">
      <div class="briefSteps"><strong>01　${tr('基础说明', 'Basics')}</strong><span>→</span>02　${tr('实战练习', 'Practice')}</div>
      <h2 id="basicsTitle">${tr('先看懂牌桌', 'Know your desk')}</h2>
      <p>${tr('教学局打 3 轮，最后心态高的一方获胜。', 'Three rounds. Whoever has more Sanity left wins.')}</p>
      ${portrait({ role: 'c_storm', hp: 42 })}
      <button type="button" class="briefClose" aria-label="${tr('关闭基础说明', 'Close basics')}">×</button>
    </div>
    <div class="briefScroll" tabindex="0" autofocus>
      <div class="briefColumns">
        <section>
          <h3>${tr('你的工位', 'Your stats')}</h3>
          <dl class="briefStats">${resources
            .map(
              ([key, icon, zh, label, value, body, desc]) =>
                `<div class="stat-${key}"><dt><i aria-hidden="true">${icon}</i>${tr(zh, label)} <b>${value}</b></dt><dd>${tr(body, desc)}</dd></div>`,
            )
            .join('')}</dl>
        </section>
        <section>
          <div class="briefLab">
            <div class="briefExample">
              <div class="briefCard">
                <div class="briefArt">${faceArt(task)}<b>${task.cost}</b></div>
                <div>
                  <strong>${tr(task.upName, 'Break It Down ★')}</strong>
                  <p>${tr('左上角是费用，★ 表示已合成。', 'Top left is the Caffeine cost. ★ means merged.')}</p>
                  <p>${tr('花 1 点咖啡因，对目标攻击 5 点，自己攒 2 件待办。先扣护盾，剩下的扣心态。', 'Spend 1 Caffeine to attack for 5 and gain 2 Tasks. Shield blocks the attack first. Only the rest reduces Sanity.')}</p>
                </div>
              </div>
              <div class="briefShield" role="group" aria-labelledby="shieldLabel">
                <span id="shieldLabel">${tr('试着改变对手的护盾', 'Change their Shield')}</span>
                ${[0, 2, 5].map((n) => `<button type="button" data-shield="${n}">${n}</button>`).join('')}
              </div>
              <output aria-live="polite"></output>
            </div>
          </div>
        </section>
      </div>
      <div class="briefTurns"><b>${tr('回合与轮次', 'Turns and rounds')}</b>
        ${tr('底部是手牌，亮起的可以打。你的回合可以连续出牌，点「交接工作」换人。双方各行动一次算一轮。', 'Your hand is at the bottom. Lit cards are playable. Keep playing on your turn or choose Hand Off to pass. One turn each makes a round.')}
      </div>
      <details class="briefExtra">
        <summary>${tr('更多名词', 'More terms')}<small>${tr('天赋、海克斯、牌组倾向、普通单挑等', 'Perks, deck focus, duels and more')}</small></summary>
        <dl>${glossary.map(([zh, label, body, desc]) => `<div><dt>${tr(zh, label)}</dt><dd>${tr(body, desc)}</dd></div>`).join('')}</dl>
      </details>
    </div>
    <div class="briefFoot">
      <span>${start ? tr('不限时 · 出牌 / 合成 / 联动', 'Untimed · Play / Merge / Combo') : tr('保留当前进度', 'Your progress is kept')}</span>
      <button type="button" id="practiceStart">${start ? tr('开始实战练习', 'Start practice') : tr('返回练习', 'Back to practice')} <b aria-hidden="true">→</b></button>
    </div>`;
  practiceLab(dialog, task, tr);
  const extra = dialog.querySelector('details');
  extra.ontoggle = () => {
    if (extra.open) extra.scrollIntoView({ block: 'start' });
  };
  function dismiss() {
    dialog.close();
    dialog.remove();
    resume?.();
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  dialog.querySelector('.briefClose').onclick = dismiss;
  dialog.querySelector('#practiceStart').onclick = () => {
    dismiss();
    start?.();
  };
  document.body.append(dialog);
  dialog.showModal();
}
