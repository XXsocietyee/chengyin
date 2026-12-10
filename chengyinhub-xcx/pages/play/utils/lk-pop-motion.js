'use strict';
/* 游玩页 lk-popwrap 居中弹窗(玩法开始卡 kitStart、延伸任务 storyTasks)的开关动效,照原型 pop():
 *   开:面板从刚按下的控件长出来(spring.js liquidOpen,与 proto-pop 同一份 morph.wxs popCmd),遮罩淡入(星尘 / 末世 .3s,其余 .25s);
 *   关:面板缩回起点(liquidClose),整层 .25s 淡出,250ms 后卸载(core.js pop close)。
 *   减少动态:开直接到位,关直接卸载。两张不会同时开,共用 data.lkMo = { on, out, cmd, ms }。 */
const { motionScale } = require('../../../utils/motion-scale.js');
const { pressOrigin, openCmd, closeCmd } = require('../../../components/proto-pop/origin.js');

const OUT_MS = 250;
const IN_DELAY_MS = 30;   /* 原型 pop:setTimeout(() => w.classList.add('on'), 30) */

function lkPopIn(page) {
  clearTimeout(page._lkMoT);
  page._lkMoT = null;
  if (page.data.reducedMotion) { page.setData({ lkMo: { on: true, out: false, cmd: '', ms: 1 } }); return; }
  const seq = (page._lkMoSeq = (page._lkMoSeq || 0) + 1);
  const from = pressOrigin(page);
  page.setData({ lkMo: { on: false, out: false, cmd: '', ms: motionScale() } });
  page._lkMoT = setTimeout(() => {
    page._lkMoT = null;
    if (seq === page._lkMoSeq && !page._playDisposed) page.setData({ 'lkMo.on': true, 'lkMo.cmd': openCmd(seq, from) });
  }, IN_DELAY_MS);
}

/** unmount:宿主自己的卸载(置 show 假);收回途中再点不重复 */
function lkPopOut(page, unmount) {
  const mo = page.data.lkMo || {};
  if (mo.out) return false;
  clearTimeout(page._lkMoT);
  page._lkMoT = null;
  if (page.data.reducedMotion || !page.data.lkMo) { unmount(); return true; }   // 没跑过长出(减少动态 / 宿主没走 setData 回调)就直接卸
  const seq = page._lkMoSeq || 0;
  page.setData({ 'lkMo.on': false, 'lkMo.out': true, 'lkMo.cmd': closeCmd(seq) });
  page._lkMoT = setTimeout(() => {
    page._lkMoT = null;
    if (seq !== page._lkMoSeq || page._playDisposed) return;
    unmount();
    page.setData({ 'lkMo.out': false });
  }, OUT_MS * (mo.ms || 1));
  return true;
}

module.exports = { lkPopIn, lkPopOut, OUT_MS, IN_DELAY_MS };
