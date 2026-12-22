import { caffeineBlock, caffeinePrice } from '../game/hand.js';
import { forecast } from '../game/attack.js';
import { armorRequired, reflectCard } from '../game/reflect.js';
import { faceArt } from './art.js';

// Disposable seats only. Never deal a rare card, spend real Gold or touch the match clock.
function hitPreview(card, ownShield, enemyShield) {
  const self = {
    id: 'you', team: 1, hp: 42, shield: ownShield,
    cardsPlayedThisTurn: 0, hand: [card], augments: [],
  };
  const foe = { id: 'rival', team: 2, hp: 42, shield: enemyShield };
  const { loss, blocked } = forecast({ players: [self, foe] }, self, card, foe).rows[0];
  return { blocked, loss, hp: foe.hp, left: foe.hp - loss };
}

export function practiceLab(dialog, task, tr) {
  const lab = dialog.querySelector('.briefLab');
  const choices = [
    tr('读牌与护盾', 'Card basics'),
    tr('买咖啡', 'Coffee'),
    tr('稀有反甲', 'Rare KO'),
  ];
  const low = armorRequired - 1;
  const price = caffeinePrice;
  const fee = reflectCard.cost;
  const counter = { ...reflectCard, star: 1 };
  lab.insertAdjacentHTML('afterbegin', `
    <div class="labTabs" role="group" aria-label="${tr('选择示例', 'Pick an example')}">
      ${choices.map((label, i) => `<button type="button" aria-pressed="${i === 0}">${label}</button>`).join('')}
    </div>`);
  lab.insertAdjacentHTML('beforeend', `
    <div class="briefExample labCoffee" hidden>
      <div class="briefCard">
        <div class="briefArt">${faceArt(task)}<b>${task.cost}</b></div>
        <div><strong>${tr('差 1 点咖啡因？', 'One Caffeine short?')}</strong>
          <p>${tr('你想出「拆分需求」，但咖啡因用完了。试试用金币买杯咖啡。', 'You want to play Break It Down but have no Caffeine. Try buying a coffee.')}</p>
        </div>
      </div>
      <div class="labWallet" aria-live="polite"></div>
      <div class="labControls">
        <button type="button" data-buy></button>
        <button type="button" data-reset>${tr('重试', 'Reset')}</button>
      </div>
      <p class="labResult" role="status"></p>
      <p class="labFine">${tr('普通局只限自己的回合购买，每回合 1 杯。效果持续到交接，咖啡因上限和出牌计时不变。', 'Once on your turn in regular matches. The boost expires at handoff. Your limit and play timer stay the same.')}</p>
    </div>
    <div class="briefExample labReflect" hidden>
      <div class="briefCard">
        <div class="briefArt">${faceArt(counter)}<b>${fee}</b></div>
        <div><strong>${tr(counter.name, 'Return to Sender')}</strong>
          <p>${tr(`花 ${fee} 点咖啡因，耗尽自己的护盾。抽到后可能掉盾，按出牌时的盾值结算。对方有 12 盾。`, `Spend ${fee} Caffeine and all your Shield. Shield can drop after drawing. What counts is how much you have at play. Your rival has 12 Shield.`)}</p>
        </div>
      </div>
      <div class="briefShield" role="group" aria-labelledby="ownShieldLabel">
        <span id="ownShieldLabel">${tr('切换自己的护盾', 'Your Shield')}</span>
        ${[low, armorRequired].map((n) => `<button type="button" data-armor="${n}">${n}</button>`).join('')}
      </div>
      <div class="labResult" role="status"></div>
      <p class="labFine">${tr(
        `第 3 轮起，至少 ${armorRequired} 盾、${fee} 点咖啡因且手牌未满，回合随机摸牌才有极小机会获得。全桌每局只判定一次，洗牌和加抽无效。教程和 BOSS 战不掉落。`,
        `From round 3, hold ${armorRequired}+ Shield, ${fee}+ Caffeine and a free hand slot. Only a random turn draw can trigger the single rare roll shared by the table. No redraws, extra draws, practice or Boss drops.`,
      )}</p>
    </div>`);
  const tabs = lab.querySelectorAll('.labTabs button');
  const panels = lab.querySelectorAll('.briefExample');
  tabs.forEach((button, i) => {
    button.onclick = () => {
      tabs.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      panels.forEach((panel, j) => (panel.hidden = i !== j));
    };
  });

  function switchShield(key, display, initial) {
    const buttons = lab.querySelectorAll('[data-' + key + ']');
    const select = (value) => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(+b.dataset[key] === value));
      display(value);
    };
    for (const b of buttons) b.onclick = () => select(+b.dataset[key]);
    select(initial);
  }
  switchShield('shield', (shield) => {
    const { hp, left, blocked, loss } = hitPreview(task, 0, shield);
    lab.querySelector('output').innerHTML = `
      <div><b>${tr('护盾抵挡', 'Blocked')} ${blocked}</b><span>→</span><strong>${tr('心态', 'Sanity')} ${hp} → ${left}</strong></div>
      <p>${tr(`这次攻击共 ${task.upDmg} 点，护盾挡住 ${blocked} 点，实际扣 ${loss} 点心态。`, `Of ${task.upDmg} points, Shield absorbs ${blocked}. Your rival loses ${loss} Sanity.`)}</p>`;
  }, 2);
  switchShield('armor', (shield) => {
    const { hp, left, blocked, loss } = hitPreview(counter, shield, 12);
    const title = left === 0 ? tr('反甲秒杀', 'Armor KO') : tr('普通攻击', 'Normal hit');
    const detail = left === 0
      ? tr(`出牌时至少有 ${armorRequired} 盾，无视护盾、顶班和延后。`, `At ${armorRequired}+ Shield, bypass Shield, Cover and Delay.`)
      : tr(`按盾值攻击 ${shield} 点。对方护盾挡住 ${blocked} 点，实际扣 ${loss} 点心态。`, `Attack for ${shield}. Their Shield blocks ${blocked}. They lose ${loss} Sanity.`);
    lab.querySelector('.labReflect .labResult').innerHTML =
      `<strong>${title} · ${tr('对方心态', 'Rival Sanity')} ${hp} → ${left}</strong><br>${detail}`;
  }, low);

  const buy = lab.querySelector('[data-buy]');
  const seat = { hp: 42, gold: price, mana: 0, maxMana: 1, caffeineRound: 0, augments: [{}] };
  const example = { roundNum: 1, activeIdx: 0, players: [seat] };
  function wallet() {
    const bought = !!seat.caffeineRound;
    lab.querySelector('.labWallet').innerHTML =
      `<b>◈ ${tr('金币', 'Gold')} ${seat.gold}</b><b>☕︎ ${tr('咖啡因', 'Caffeine')} ${seat.mana}/${seat.maxMana}</b>`;
    buy.disabled = !!caffeineBlock(example, seat);
    buy.textContent = bought
      ? tr('本回合已购买', 'Bought this turn')
      : tr(`买咖啡 · ${price} 金`, `Buy coffee · ${price} Gold`);
    lab.querySelector('.labCoffee .labResult').textContent = bought
      ? tr('咖啡因 +1，现在可以打出「拆分需求」了。', 'Caffeine +1. You can play Break It Down now.')
      : tr('这里只做演示，不花对局里的金币。', 'This example won’t spend your match Gold.');
  }
  buy.onclick = () => {
    if (caffeineBlock(example, seat)) return;
    seat.gold -= price;
    seat.mana++;
    seat.caffeineRound = example.roundNum;
    wallet();
  };
  lab.querySelector('[data-reset]').onclick = () => {
    Object.assign(seat, { gold: price, mana: 0, caffeineRound: 0 });
    wallet();
  };
  wallet();
}
