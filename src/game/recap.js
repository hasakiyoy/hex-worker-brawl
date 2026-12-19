// Presentation-only counters. They live on the seat so snapshots carry the
// same recap as the host, even when the visible battle log has been shortened.
export function freshNotes() {
  return { off: 0, links: 0, cleared: 0, merges: 0, assists: 0 };
}

export function recap(notes, outcome) {
  const win = outcome === 'win';
  const draw = outcome === 'draw';
  if (!notes)
    return {
      line: draw ? '散会吧，明天再聊。' : '群里安静了，看来都去吃饭了。',
      facts: [],
    };
  const facts = [];
  if (notes.links) facts.push('下班去健身 × ' + notes.links);
  if (notes.cleared) facts.push('清掉 ' + notes.cleared + ' 件待办');
  if (notes.assists) facts.push('顶班协作 × ' + notes.assists);
  if (notes.merges) facts.push('同名合成 × ' + notes.merges);
  let line;
  if (notes.links) {
    line = draw
      ? '比分打平，健身卡倒是用上了。'
      : win
        ? '项目拿下了，健身房也赶上了。'
        : '这局没赢，但今天没加班。';
  } else if (notes.off) {
    line = draw
      ? '平局就平局，班车可不等人。'
      : win
        ? '项目拿下，工位已空。'
        : '输了一局，赶上了下班的电梯。';
  } else if (draw) line = '谁也没赢。这个会可以散了吧？';
  else if (win) line = '项目赢了，人还在工位。';
  else if (notes.cleared) line = '待办清了，项目还是黄了。';
  else if (notes.merges) line = '牌升星了，咱俩明天再努力。';
  else line = '这局先这样，复盘留给明天吧。';
  return { line, facts: facts.slice(0, 2) };
}
