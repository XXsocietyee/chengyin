'use strict';
// 宠物什么时候来、说哪句、站哪。照原型 run/src/buddy.js；每种题的微调在各自的 pet.js。
const { petLine } = require('../../core/pet.js');
const OK2 = ['这下对了。', '对，就是这个。'], ONE = '只剩一颗心了，慢慢来。';
let turn = { ok: 0, ok2: 0, bad: 0 };   // 句子轮着说，换题接着轮，和原型一样
const pick = (list, k) => (list && list.length ? list[turn[k]++ % list.length] : undefined);
const spotOf = (c, area, box) => { const s = typeof c.spot === 'function' ? c.spot(area, box) : null; return s || {}; };
const secs = (v, d) => (v != null && Number.isFinite(Number(v)) ? Number(v) : d) * 1000;

/** 答错。站位、露多少（slide）、气泡（bub）各题写在 pet.js 里，spot 按这一次的地方大小也能给。wait:0 = 什么时候来由外壳按各题的 wait.bad 等，它自己别再等默认的 0.52 秒。hp 是扣完以后的；一颗都不剩时不来，摇球那一场里见 */
function bad(c, o) {
  if (o.hp != null && o.hp < 1) return null;
  const hint = o.nth > 1 && !!o.hintOn, line = o.hp === 1 ? ONE : pick(c.bad, 'bad');
  const s = spotOf(c, o.area, o.box), mute = s.tight;                           // 底下没地方，只露头不说话；有线索时那句话放到「提示」旁边（tip）
  return Object.assign({ nth: o.nth, hp: o.hp, hint, wait: 0 }, c.slide ? { slide: c.slide } : {}, c.bub ? { bub: c.bub } : {}, s, mute ? { line: '', tip: hint } : hint || line === undefined ? {} : { line: petLine(line, o.pet) });
}
/** 答对。first 一次答对：走进来跳两下；不是：走进来点点头。一答对就动身，站着等到 at（各题的 wait.ok）才说话、跳；
 * 题自己写了 hop、spin 的，交给它盖掉默认那一下跳 */
function good(c, o) {
  const w = c.wait || {}, mine = (k) => (c[k] && (o.first || !c[k].once) ? c[k] : null), hop = mine('hop'), spin = mine('spin');
  const s = o.stand, at = secs(!o.first && w.ok2 != null ? w.ok2 : w.ok, 0.64), line = s.mute ? '' : o.first ? pick(c.ok, 'ok') : pick(c.ok2 || OK2, 'ok2');   // 按钮底下没地方说话就不说
  return Object.assign({ first: o.first, by: s.by, right: s.right, bottom: s.bottom, at }, hop ? { frames: { ms: hop.ms, list: s.low && hop.low ? hop.frames.map((f) => (f[3] ? [f[0], f[1], f[2], hop.low].concat(f.slice(4)) : f)) : hop.frames } } : {}, spin ? { turns: { at: spin.after * 1000, ms: spin.ms, acts: spin.acts, cw: !o.box || o.box.cw !== false } } : {}, line === undefined ? {} : { line: petLine(line, o.pet) });
}
/** 答错等多久才来 */
const delay = (c, still) => (still ? 0 : secs((c.wait || {}).bad, 0.52));
/** 剧情选择没有对错：字都出来以后它慢慢走过来，不说话，闻一闻（story/pet.js come） */
const storyDelay = (paras, still) => (still ? 0 : 1050 + 280 * Math.max(0, paras - 1));
/** 欢呼完再做的那一下（连线转身看一眼合好的整张）：从开口算过多久。没有就是 null */
function after(c, first) { const t = c.turn; return t ? { act: t.act, ms: t.ms, at: secs(first ? t.after.ok : t.after.ok2, 0) } : null; }
/** 题自己写在 pet.js 里的小动作，换成 run-pet 有的方法：tug 答错跟着拽两下。→ [{ms, m, v}]
 * lean 收的是歪几个身高（弹簧会再打个折），不是度数：转 4.5 度加挪 9 px 差不多是 0.9 */
function tricks(c) {
  const g = c.tug, r = [];
  if (g && g.x) g.x.forEach((v, i) => { const d = i ? (v - g.x[i - 1]) * (g.turn || 0) / 5 : 0; if (d) r.push({ ms: (g.delay || 0) + g.ms * i / (g.x.length - 1), m: 'lean', v: d }); });
  return r;
}
module.exports = { tricks, after, bad, good, delay, storyDelay, reset() { turn = { ok: 0, ok2: 0, bad: 0 }; } };
