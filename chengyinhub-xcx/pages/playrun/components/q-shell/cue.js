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
  return Object.assign({ nth: o.nth, hp: o.hp, hint }, spotOf(c, o.area, o.box), hint || line === undefined ? {} : { line: petLine(line, o.pet) });
}
/** 答对。first 一次答对：跑进来跳两下；不是：走进来点点头 */
function good(c, o) {
  const s = o.stand, line = o.first ? pick(c.ok, 'ok') : pick(c.ok2 || OK2, 'ok2');
  return Object.assign({ first: o.first, by: s.by, right: s.right, bottom: s.bottom }, line === undefined ? {} : { line: petLine(line, o.pet) });
}
const delay = (c, k, still) => (still ? 0 : secs(c.wait && c.wait[k], k === 'ok' ? 0.64 : 0.52));
/** 剧情选择没有对错：字都出来以后它慢慢走过来，不说话，闻一闻（story/pet.js come） */
const storyDelay = (paras, still) => (still ? 0 : 1050 + 280 * Math.max(0, paras - 1));
module.exports = { bad, good, delay, storyDelay, reset() { turn = { ok: 0, ok2: 0, bad: 0 }; } };
