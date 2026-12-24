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
/** 网页：开章有一段黑场，正文也还偏着。真人是开章演完、在故事里点题的，所以先退回故事，等它演完再点开 */
async function settle(page) {
  const up = async () => { for (let i = 0; i < 300; i++) { if (await page.evaluate(() => !!JN.X())) return; await page.clock.runFor(16); await page.evaluate(() => PUMP(16)); } throw new Error('题没打开'); };
  await up(); await page.evaluate(() => JN.leave());
  for (let i = 0; i < 180; i++) { await page.clock.runFor(33); await page.evaluate(() => PUMP(33)); }
  if (await page.evaluate(() => !!document.querySelector('.cin'))) throw new Error('开章没演完');
  await page.evaluate(() => JN.start()); await up();
}
module.exports = { still, lines, settle };
// PROBE=1：不截图，每 17 毫秒记一次：整屏偏了多少、题面和「提示」多透明、成品图的上沿。cut 那一刻记下名字，后面按它对齐
const LOOK = (isP) => {
  const o = document.querySelector(isP ? '#ph' : '#phone').getBoundingClientRect(), e = (s) => document.querySelector(s), r = (v) => Math.round(v * 10) / 10;
  const root = e(isP ? '.jn:not(.end)' : '.qs'), a = (s) => { let x = e(s), v = 1; if (!x) return 0; for (; x && x !== root.parentElement; x = x.parentElement) { const c = getComputedStyle(x); if (c.visibility === 'hidden') return 0; v *= Number(c.opacity); } return Math.round(v * 100) / 100; };
  if (!root) return null; const b = root.getBoundingClientRect(), im = e(isP ? '.jn-o' : '.qs__img');
  return [r(b.left - o.left), r(b.top - o.top), a(isP ? '.jn-q' : '.qs__stem'), a(isP ? '.jn-h' : '.qs__hint'), im ? r(im.getBoundingClientRect().top - b.top) : null];
};
function probe(S, isP) {
  if (!process.env.PROBE) return; const go = S.go, L = S.probe = [], mark = {};
  S.go = async (ms) => { let left = Math.round(ms); while (left > 0) { const d = Math.min(17, left); await go(d); left -= d; const v = await S.page.evaluate(LOOK, isP); L.push([S.t, v]); if (v && v[4] != null && mark['上移'] == null) mark['上移'] = S.t; } };
  S.mark = (k) => { mark[k] = S.t; }; S.marks = mark;
}
/** 两边并着打：判错以后 1.6 秒，答对以后到站定 */
function told(P, H) {
  const at = (S, k, ms) => { const t = S.marks[k] + ms; let b = null; S.probe.forEach((x) => { if (x[0] <= t + 1) b = x; }); return b && b[1] ? b[1] : ['-', '-', '-', '-', '-']; };
  const say = (k, L) => { console.log(`${k}  毫秒 | 网页 偏x 偏y 题面 提示 图上沿 | 小程序`); L.forEach((ms) => console.log(`${ms} | ${at(P, k, ms).join(' ')} | ${at(H, k, ms).join(' ')}`)); };
  if (process.env.PROBE !== '1') require('fs').writeFileSync(process.env.PROBE, JSON.stringify([P, H].map((S) => ({ marks: S.marks, probe: S.probe }))));   // PROBE=文件：每一格都存下来
  const R = (a, b, d) => Array.from({ length: Math.floor((b - a) / d) + 1 }, (_, i) => a + i * d);
  say('判错', [...R(-187, 340, 17), ...R(400, 2000, 50)]); say('答对', [...R(-17, 400, 17)]); say('上移', R(-34, 800, 34));
}
Object.assign(module.exports, { probe, told });
