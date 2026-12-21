import { sourceText } from '../i18n/index.js';
import { el } from './dom.js';
import { hideTip } from './tooltips.js';
import { ui } from '../session.js';
import { Sound } from '../audio.js';
import { closeChoice } from './choices.js';

let normalTitle = '',
  priorFocus = null;

const tasks = [
  ['巡检列表筛选条件梳理', '产品', 'P1', 100],
  ['移动端地图图层交互优化', '设计', 'P1', 75],
  ['工单详情状态字段核对', '产品', 'P1', 95],
  ['批量导入异常提示补充', '前端', 'P2', 60],
  ['统计口径与报表导出核验', '数据', 'P2', 40],
  ['设施台账数据去重', '数据', 'P1', 100],
  ['新版本回归场景整理', '测试', 'P1', 80],
  ['巡检报告打印样式调整', '前端', 'P2', 95],
  ['地图定位精度验证', '测试', 'P2', 55],
  ['版本发布说明整理', '产品', 'P3', 30],
];

function drawWork(filter) {
  el('jobs').innerHTML = tasks
    .map(([name, group, priority, n], i) => {
      const status = n === 100 ? '已完成' : n >= 95 ? '待验收' : '进行中';
      if (filter !== '全部' && status !== filter) return '';
      return (
        '<tr><td>PRJ-' +
        (2301 + i) +
        '</td><td>' +
        name +
        '</td><td>' +
        group +
        '</td><td>' +
        priority +
        '</td><td><span class="job' +
        (n === 100 ? 2 : n >= 95 ? 1 : 0) +
        '">' +
        status +
        '</span></td><td><progress max="100" value="' +
        n +
        '"></progress> ' +
        n +
        '%</td></tr>'
      );
    })
    .join('');
  document
    .querySelectorAll('[data-job]')
    .forEach((b) => b.classList.toggle('sel', b.dataset.job === filter));
}

function switchDesk() {
  hideTip();
  ui.covered = !ui.covered;
  if (ui.covered) {
    normalTitle = sourceText(document.querySelector('title'));
    el('tutorialBasics')?.querySelector('.briefClose').click();
    el('soundDialog').close();
    el('reel').close();
    priorFocus = document.activeElement;
    Sound.pause(true);
    document.title = '迭代进度跟踪表 · 协作空间';
    el('workDate').textContent = new Date().toLocaleDateString('zh-CN') + '　·　项目周报　·　共 10 项';
    drawWork('全部');
  } else {
    document.title = normalTitle;
    Sound.pause(document.hidden);
  }
  document.body.classList.toggle('working', ui.covered);
  el('workScreen').classList.toggle('hidden', !ui.covered);
  if (ui.covered) el('backWork').focus();
  else priorFocus?.focus?.({ preventScroll: true });
}

function initWorkspace() {
  document.querySelectorAll('[data-job]').forEach((b) => (b.onclick = () => drawWork(b.dataset.job)));
  el('deskKey').onclick = el('backWork').onclick = switchDesk;
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.key === 'F8' ||
        (e.code === 'KeyB' &&
          !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) &&
          !e.target.isContentEditable)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        switchDesk();
      } else if (e.key === 'Escape' && !ui.covered) closeChoice();
    },
    true,
  );
}
export { initWorkspace };
