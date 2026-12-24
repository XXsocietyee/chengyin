'use strict';
// 拍并排图时，CSS 的过渡和动画跟着假时钟走，一毫秒真时间都不漏。cmp-spell、cmp-story 共用。
//   await freeze(page)              整页的 CSS 时间停住（浏览器自己停，不是看见一个按一个，刚起的、很短的也漏不掉）
//   await page.evaluate(PUMP_INIT)  再给页面一个 PUMP(ms)：所有的往前走 ms；刚起的这一拍从 0 算起
// 所以每一拍只推一帧（16 毫秒），起头才不会差出一截。
async function freeze(page) {
  const c = await page.context().newCDPSession(page);
  await c.send('Animation.enable');
  await c.send('Animation.setPlaybackRate', { playbackRate: 0 });
}
const PUMP_INIT = () => {
  const mine = new WeakSet();
  // 题打开以前故事页自己的入场动画直接到底；滚动驱动的不碰
  const story = (a) => { const e = a.effect && a.effect.target; return !!e && !document.querySelector('.qs') && !e.closest('.jn,.pt,.nx,.fl-h'); };
  window.PUMP = (ms) => document.getAnimations().forEach((a) => {
    try {
      if (a.timeline !== document.timeline) return;
      const end = a.effect.getComputedTiming().endTime, on = Number.isFinite(end);
      if (!mine.has(a)) { mine.add(a); if (story(a) && on) { a.finish(); return; } a.pause(); a.currentTime = 0; return; }
      if (a.playState === 'finished') return;
      const t = Number(a.currentTime) + ms;
      if (on && t >= end) a.finish(); else a.currentTime = t;
    } catch (_) { /* 已经没了 */ }
  });
};
module.exports = { freeze, PUMP_INIT };
