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
            '「拆分需求」左上角的 1 是费用。花 1 点咖啡因出牌，金币不变。',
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
              ? '点「出牌」。没护盾时，对方心态 42 → 39。点「交接工作」换人。'
              : '没护盾时，对方心态 42 → 39。点「交接工作」才轮到陪练。',
            mobile
              ? 'Tap Play. With no Shield, 42 Sanity drops to 39. Hand Off to pass.'
              : 'No Shield? 42 → 39 Sanity. Hand Off to pass.',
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
              '两张自动变一张星牌。攻击从 3 点升到 5 点，不用点「升星」，不额外扣费。',
              'Free auto-merge. Attack goes from 3 to 5. No click needed.',
            ],
            [
              '5',
              '打星牌',
              'Play ★',
              mobile
                ? '点星牌、选陪练、点「出牌」。看护盾挡住了多少攻击，再看实际扣了多少心态。'
                : '点星牌直接打出。看护盾挡住了多少攻击，再看实际扣了多少心态。',
              mobile
                ? 'Tap ★, your rival, then Play. Check how much Shield blocks and how much Sanity is lost.'
                : 'Click ★. Check how much Shield blocks and how much Sanity is lost.',
            ],
          ]
        : [
            [
              cardThumb(off),
              '准点下班',
              'Out at Five',
              '先打『准点下班』，再在同一回合打『去健身』。',
              'Play Out at Five, then Hit the Gym in the same turn.',
            ],
            [
              cardThumb(gym),
              '去健身',
              'Hit the Gym',
              mobile
                ? '同一回合再选「去健身」并点「出牌」。两张都给自己加护盾，无需选对手。'
                : '同一回合再点「去健身」。两张都给自己加护盾，无需选对手。',
              mobile
                ? 'In the same turn, tap Hit the Gym and Play. Both cards target you.'
                : 'Same turn, click Hit the Gym. Both target you.',
            ],
            [
              '+3',
              '额外护盾',
              'Bonus',
              '普通「去健身」给 2 点护盾，顺序正确再加 3 点护盾。反过来或中途点「交接工作」就没有这份奖励。',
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

// One instruction feeds the side panel, the popover and the highlighted control.
export function comboStep({ g, me, c, playable }, mobile) {
  if (g.training.linked)
    return {
      end: true,
      zh: '联动成功，额外 +3 护盾。现在点『交接工作』',
      en: 'Combo complete! +3 bonus Shield. Tap Hand Off now.',
    };
  const next = me.offDuty ? 'fit_1' : 'day_off';
  const index = me.hand.findIndex((x) => x.id === next);
  if (index < 0 || (!me.offDuty && !me.hand.some((x) => x.id === 'fit_1')))
    return {
      zh: '本轮联动还没完成。手牌中缺少联动牌，可以点「交接工作」选择跳过。',
      en: 'A combo card is missing. Tap Hand Off to choose whether to skip.',
    };
  if (mobile && c?.id === next && playable?.(c) !== false)
    return {
      play: true,
      zh: me.offDuty ? '点「出牌」打出『去健身』，额外获得 3 点护盾' : '点「出牌」打出『准点下班』',
      en: me.offDuty
        ? 'Tap Play to use Hit the Gym for 3 extra Shield.'
        : 'Tap Play to use Out at Five.',
    };
  if (me.offDuty)
    return {
      index,
      zh: '现在打『去健身』，额外获得 3 点护盾',
      en: 'Now play Hit the Gym for 3 extra Shield.',
    };
  if (mobile && c) return { index, zh: '先改选『准点下班』', en: 'Select Out at Five first.' };
  return {
    index,
    zh: '先打『准点下班』，再在同一回合打『去健身』',
    en: 'Play Out at Five, then Hit the Gym in the same turn.',
  };
}

// Read the same settled impact as the live report, including a fully blocked hit.
export function practiceHit(g, me) {
  const last = g.reports?.findLast(
    (row) => row.round === g.roundNum && row.event?.actor?.id === me.id,
  )?.event;
  const rival = g.players?.find((x) => x.id !== me.id);
  const delta = last?.impacts?.find((x) => x.id === rival?.id)?.delta;
  if (!delta || !(delta.hp < 0 || delta.absorbed > 0)) return;
  const blocked = delta.absorbed || 0;
  const loss = Math.max(0, -(delta.hp || 0));
  return {
    rival,
    last,
    loss,
    zh: `护盾挡住 ${blocked} 点，实际扣 ${loss} 点心态。`,
    en: `Shield blocked ${blocked}. Your rival lost ${loss} Sanity.`,
  };
}

export function coachingNote({ g, me, turn, c, need, playable }, mobile) {
  if (me.auto) return '';
  const r = g.roundNum;
  if (!turn)
    return copy(
      '留意双方心态。护盾先挡普通攻击，心态降到 0 就出局。',
      'Watch both Sanity bars. Shield blocks normal damage first. Zero Sanity means you’re out.',
    );
  if (r === 3) return '';
  if (mobile && c) {
    if (!playable(c))
      return copy(
        '这张暂时出不了。再点一次取消，换一张标着「可出」的牌。',
        'Tap again to cancel. Choose a card marked Playable.',
      );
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
    const hit = practiceHit(g, me);
    if (hit) {
      const { rival, last, loss } = hit;
      if (r === 2) return copy(hit.zh, hit.en);
      if (
        r === 1 &&
        last.cardId === 'day_task' &&
        g.fx?.talent &&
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
      return copy(hit.zh, hit.en);
    }
    return copy(
      '出牌后仍可继续，0 费牌也能出。点「交接工作」才会换人。',
      'Playing doesn’t end your turn. You can still play affordable cards, even at 0 Caffeine.',
    );
  }
  if (r === 1)
    return copy(
      '教学局比 3 轮后的心态。出牌花咖啡因。普通局差 1 点时，可以花 3 金买咖啡。',
      'Most Sanity after 3 practice rounds wins. Cards cost Caffeine. In regular matches, 3 Gold buys 1 extra Caffeine.',
    );
  if (r === 2)
    return copy(
      '自动合成不花咖啡因。打出星牌才收费，有护盾时先扣护盾。',
      'Merging is free. Playing costs Caffeine. Shield takes normal damage first.',
    );
  return '';
}
