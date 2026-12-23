'use strict';
// 宠物什么时候来、说哪句、站哪。照原型 run/src/buddy.js；每种题的微调在各自的 pet.js。
const { petLine } = require('../../core/pet.js');
const OK2 = ['这下对了。', '对，就是这个。'], ONE = '只剩一颗心了，慢慢来。';
let turn = { ok: 0, ok2: 0, bad: 0 };   // 句子轮着说，换题接着轮，和原型一样
const pick = (list, k) => (list && list.length ? list[turn[k]++ % list.length] : undefined);
const spotOf = (c, area, box) => { const s = typeof c.spot === 'function' ? c.spot(area, box) : null; return s || {}; };
const secs = (v, d) => (v != null && Number.isFinite(Number(v)) ? Number(v) : d) * 1000;

/** 答错。hp 是扣完以后的；一颗都不剩时不来，摇球那一场里见 */
function bad(c, o) {
  if (o.hp != null && o.hp < 1) return null;
  const hint = o.nth > 1 && !!o.hintOn, line = o.hp === 1 ? ONE : pick(c.bad, 'bad');
  const s = spotOf(c, o.area, o.box), mute = s.tight && !hint;                  // 底下没地方，只露头不说话
  return Object.assign({ nth: o.nth, hp: o.hp, hint }, s, mute ? { line: '' } : hint || line === undefined ? {} : { line: petLine(line, o.pet) });
}
/** 答对。first 一次答对：跑进来跳两下；不是：走进来点点头 */
function good(c, o) {
  const s = o.stand, line = o.first ? pick(c.ok, 'ok') : pick(c.ok2 || OK2, 'ok2');
  return Object.assign({ first: o.first, by: s.by, right: s.right, bottom: s.bottom }, line === undefined ? {} : { line: petLine(line, o.pet) });
}
const delay = (c, k, still) => { const w = c.wait || {}; return still ? 0 : secs(k === 'ok2' && w.ok2 == null ? w.ok : w[k], k === 'bad' ? 0.52 : 0.64); };
/** 剧情选择没有对错：字都出来以后它慢慢走过来，不说话，闻一闻（story/pet.js come） */
const storyDelay = (paras, still) => (still ? 0 : 1050 + 280 * Math.max(0, paras - 1));
/** 题自己写在 pet.js 里的小动作，换成 run-pet 有的方法：tug 答错跟着拽两下；hop 答对先压扁再弹起。→ [{ms, m, v}] */
function tricks(c, when, first) {
  const g = c.tug, h = c.hop, r = [];
  if (when === 'bad' && g && g.x) g.x.forEach((v, i) => { const d = i ? (v - g.x[i - 1]) * (g.turn || 0) : 0; if (d) r.push({ ms: (g.delay || 0) + g.ms * i / (g.x.length - 1), m: 'lean', v: d }); });
  if (when === 'good' && h && h.frames && (first || !h.once)) { const low = h.frames.find((f) => f[2] < 0.8), up = h.frames.find((f) => f[3] < 0); if (low) r.push({ ms: 0, m: 'squash', v: Math.round((low[2] - 1) * 100) / 10 }); if (up) r.push({ ms: h.ms * 0.42, m: 'hop', v: 1 }); }
  return r;
}
module.exports = { tricks, bad, good, delay, storyDelay, reset() { turn = { ok: 0, ok2: 0, bad: 0 }; } };
