'use strict';
// 并排用的假时钟，管 CSS 的动画和过渡。网页和小程序两边都用这一份。
// 以前两边各写一份 PUMP，动画要等下一次 PUMP 才停住；云端画一帧要几百毫秒真时间，0.5 秒的淡入在这之间就自己走完了，拍出来比该有的早。
// 现在 still(page) 让整页动画的时间轴停死，只有 PUMP(毫秒) 能往前走：第一次见到的从 0 起，之后按假时钟加。
const TELL = `(() => {
  const seen = new WeakSet();
  window.PUMP = (ms) => document.getAnimations().forEach((a) => {
    try {
      const el = a.effect.target, end = Number(a.effect.getComputedTiming().endTime);
      if (!el.closest('.jn,.qs')) { if (el.closest('#ph') && Number.isFinite(end)) a.finish(); return; }   // 题外面的（故事页、掷骰）不拍它在动
      if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; return; }
      const t = Number(a.currentTime) + ms; if (Number.isFinite(end) && t >= end) a.finish(); else a.currentTime = t;
    } catch (_) { /* 已经没了 */ }
  });
})()`;
/** 页面打开、别的脚本都放好以后叫一次 */
async function still(page) { const c = await page.context().newCDPSession(page); await c.send('Animation.enable'); await c.send('Animation.setPlaybackRate', { playbackRate: 0 }); await page.evaluate(TELL); }
/** 故事那几行字给外壳：和 pages/playrun/story/quiz.js 的 _quizFrom 给的一样。网页的字体名（CY WenKai）小程序没有登记，换成登记过的（CyWenKai），别的主题用外壳自己的 */
const lines = () => JN.X().story.reduce((o, c) => { const l = o[c.ln]; if (l) { l.text += c.c; l.w = c.x + c.w - l.x + 2; } else o[c.ln] = { text: c.c, x: c.x, y: c.t + c.h / 2 - c.z * 0.9, z: c.z, lh: c.z * 1.8, h: c.z * 1.8, f: c.f.replace(/CY WenKai/g, 'CyWenKai'), col: c.col, w: c.w }; return o; }, []);
module.exports = { still, lines };
