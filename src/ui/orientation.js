import { shifts } from '../data/day.js';
import { cardThumb } from './art.js';
import { escapeHtml as esc } from './dom.js';

const attack = shifts.fire.cards.find((c) => c.id === 'day_task');
const [off, gym] = shifts.clock.cards;
function copy(zh, en) {
  return '<span data-en="' + esc(en).replaceAll('"', '&quot;') + '">' + esc(zh) + '</span>';
}

// A self-contained illustration. Opening, closing or replaying it never dispatches a game action.
export function example(round, mobile) {
  const task = cardThumb(attack);
  const rows =
    round === 1
      ? [
          [
            task,
            '看费用',
            'Cost',
            '「拆分需求」左上角的 1 是费用。花 1 点咖啡因出牌，金钱不变。',
            'Top left: 1 Caffeine. Your Gold stays put.',
          ],
          [
            '◎',
            '找对手',
            'Aim',
            mobile
              ? '点手牌，再点上方亮起的陪练。点错牌了？再点一次取消。'
              : '准星标着陪练。桌面已自动锁定，点击手牌就会立即打出。',
            mobile
              ? 'Tap the card, then the highlighted rival. Tap the card again to cancel.'
              : 'Rival locked. Click the card to play it.',
          ],
          [
            '−3',
            '看结果',
            'Hit',
            mobile
              ? '点「出牌」。没护盾时，对方心态 42 → 39。点「下班交接」换人。'
              : '没护盾时，对方心态 42 → 39。点「下班交接」才轮到陪练。',
            mobile
              ? 'Tap Play. With no Shield, 42 Sanity drops to 39. Clock Out to pass.'
              : 'No Shield? 42 → 39 Sanity. Clock Out to pass.',
          ],
        ]
      : round === 2
        ? [
            [
              task + ' ×2',
              '同名牌',
              'Pair',
              '手上有一张普通「拆分需求」，再摸到一张同名普通牌。',
              'Hold a regular Break It Down and draw another copy.',
            ],
            [
              '★',
              '合成',
              'Merge',
              '两张自动变一张星牌。心态扣减 3 → 5，不用点「升星」，不额外扣费。',
              'Free auto-merge. Sanity −3 → −5. No click needed.',
            ],
            [
              '−5',
              '打星牌',
              'Play ★',
              mobile
                ? '点星牌、选陪练、点「出牌」。如果对方有 2 盾，先扣 2 盾，再扣 3 心态。'
                : '点星牌直接打出。如果对方有 2 盾，先扣 2 盾，再扣 3 心态。',
              mobile
                ? 'Tap ★, your rival, then Play. Against 2 Shield, 5 damage costs them 3 Sanity.'
                : 'Click ★. 5 damage hits 2 Shield, then 3 Sanity.',
            ],
          ]
        : [
            [
              cardThumb(off),
              '准点下班',
              'Out at Five',
              '先出这张 0 费牌。它是手牌，右下角「下班交接」才会结束回合。',
              'Play the free card first. Don’t hit Clock Out yet!',
            ],
            [
              cardThumb(gym),
              '去健身',
              'Hit the Gym',
              mobile
                ? '同一回合再选「去健身」并点「出牌」。两张都给自己加盾，无需选对手。'
                : '同一回合再点「去健身」。两张都给自己加盾，无需选对手。',
              mobile
                ? 'In the same turn, tap Hit the Gym and Play. Both cards target you.'
                : 'Same turn, click Hit the Gym. Both target you.',
            ],
            [
              '+3',
              '额外护盾',
              'Bonus',
              '普通「去健身」给 2 盾，顺序正确再加 3 盾。反过来或中途交接都没有这份奖励。',
              '2 Shield + 3 bonus. Wrong order or a new turn? No bonus.',
            ],
          ];
  return (
    '<details class="lessonDemo"><summary>' +
    copy('看示范', 'Show me') +
    copy('收起示范', 'Back') +
    '</summary><div class="demoSheet"><div class="demoStrip">' +
    rows.map(([icon, label, en]) => '<div><i>' + icon + '</i>' + copy(label, en) + '</div>').join('') +
    '</div><ol>' +
    rows.map(([, , , zh, en]) => '<li>' + copy(zh, en) + '</li>').join('') +
    '</ol></div></details>'
  );
}

export function coachingNote({ g, me, turn, c, need, playable }, mobile) {
  if (me.auto) return '';
  const r = g.roundNum;
  if (!turn)
    return copy(
      '留意双方心态。护盾先挡普通伤害，心态降到 0 就出局。',
      'Watch both Sanity bars. Shield blocks normal damage first. Zero Sanity means you’re out.',
    );
  if (mobile && c) {
    if (!playable(c))
      return copy(
        '这张暂时出不了。再点一次取消，换一张标着「可出」的牌。',
        'Tap again to cancel. Choose a card marked Playable.',
      );
    if (c.id === 'fit_1' && !me.offDuty && me.hand.some((x) => x.id === 'day_off'))
      return copy('还没打出，可以直接改选「准点下班」。', 'Nothing spent yet. Switch to Out at Five.');
    if (need)
      return copy(
        '选中不扣费。点「出牌」才会消耗左上角标出的咖啡因。',
        'Selecting is free. Play spends the Caffeine shown at top left.',
      );
    return copy(
      '下方显示本次效果。再点一次选中的牌可以取消。',
      'Check the effect below. Tap the selected card again to cancel.',
    );
  }
  if (me.cardsPlayedThisTurn) {
    if (r === 3 && g.training.linked)
      return copy(
        '同一回合先下班，健身才有额外护盾。现在可以交接看结果了。',
        'Same turn, right order, extra Shield. Clock Out to see the result.',
      );
    if (r === 3 && me.offDuty && me.hand.some((x) => x.id === 'fit_1'))
      return copy(
        '先别交接！两张牌要在同一回合打出。',
        'Stay on the clock! Both cards must land this turn.',
      );
    const last = g.reports?.findLast((x) => x.round === r && x.event?.actor?.id === me.id)?.event;
    const rival = g.players.find((x) => x.id !== me.id);
    const delta = last?.impacts?.find((x) => x.id === rival?.id)?.delta;
    if (delta && (delta.hp < 0 || delta.absorbed > 0)) {
      const blocked = delta.absorbed || 0,
        loss = Math.max(0, -(delta.hp || 0));
      if (
        r === 1 &&
        last.cardId === 'day_task' &&
        delta.poisonStacks === 1 &&
        rival.poisonStacks === 1 &&
        !rival.shield
      )
        return copy(
          '陪练心态 ' +
            (rival.hp + loss) +
            ' → ' +
            rival.hp +
            '。你的天赋还给了他 1 层加班，轮到他时再扣 1 心态。',
          'Rival Sanity ' +
            (rival.hp + loss) +
            ' → ' +
            rival.hp +
            '. Your talent adds 1 Overtime. That costs them 1 more Sanity when their turn starts.',
        );
      return copy(
        '这次对方护盾挡了 ' + blocked + ' 点，心态 ' + (rival.hp + loss) + ' → ' + rival.hp + '。',
        'Shield blocked ' + blocked + '. Rival Sanity ' + (rival.hp + loss) + ' → ' + rival.hp + '.',
      );
    }
    return copy(
      '出牌不会自动交接。费用够就能继续，0 费牌也能出。',
      'Playing doesn’t end your turn. You can still play affordable cards, even at 0 Caffeine.',
    );
  }
  if (r === 1)
    return copy(
      '3 轮后心态高的赢。牌角数字是费用，用咖啡因支付，金钱留着洗牌。',
      'Most Sanity after 3 rounds wins. Pay the corner cost with Caffeine. Gold pays for redraws.',
    );
  if (r === 2)
    return copy(
      '自动合成不花咖啡因。打出星牌才收费，有盾时先扣盾。',
      'Merging is free. Playing costs Caffeine. Shield takes normal damage first.',
    );
  return copy(
    '「准点下班」是手牌，「下班交接」是结束回合。别急着点交接！',
    'Out at Five is a card. Clock Out ends your turn. Don’t hit that button just yet!',
  );
}
