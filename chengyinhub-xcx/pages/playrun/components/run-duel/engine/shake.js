/* 摇手机算不算掷。不碰 wx：读数从外面喂进来，去重力用恢复球那一份（run-ball/engine/sense.js）。
   来回两次以上、每一下都够用力才算；停手 REST 毫秒才掷，方向取最大那一下。门槛只在 RULE 这一处，真机上调这里。 */
'use strict';
const { createShake } = require('../../run-ball/engine/sense.js');
const RULE = {
  hit: 13,           // 一下要多猛（米/秒²，已去重力）。跑的时候人腾空，往下那半拍最多 9.8，加上滤波的偏差也到不了这里
  flip: -0.4,        // 和上一下反着多少才算换了方向（两个方向的余弦）
  gap: [45, 420],    // 两下之间隔多久：太近是磕碰的余震，太远就断了，从头数
  on: 2, need: 4,    // 第几下起骰子跟着晃；几下算来回两次
  calm: 4.5, rest: 180,   // 小于 calm 算停手，停够 rest 才掷
  long: 520          // 边走边摇停不干净：这么久没有像样的一下，也算停手
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* feed(读数, 毫秒) → null 或 {k, x, y}：on 开始摇，move 正在摇，off 没摇够就停了，go 掷（带 v，像素/毫秒，和手指甩出去一样）。x、y 是这一刻手给的力 */
function createShaker(rule) {
  const R = Object.assign({}, RULE, rule), read = createShake();
  let last = 0, n = 0, s = null, best = null, loud = 0;
  const reset = () => { n = 0; s = best = null; };
  return {
    reset, get loose() { return n < R.need; },
    feed(a, now) {
      const q = read(a, now), k = clamp(now - last, 5, 60) * 0.21; last = now; if (!q) return null;
      const x = -q.x / k, y = q.y / k, m = q.m, was = n >= R.on, out = (k2, v) => ({ k: k2, x, y, v });   // sense.js 给的是推球的力，这里换回加速度
      if (m > R.calm) loud = now;
      if (s && n < R.need && now - s.t > R.gap[1]) { reset(); if (was) return out('off'); }
      if (m > R.hit) {
        const turn = s && (x * s.x + y * s.y) / (m * s.m) < R.flip;
        if (!s || (turn && now - s.t0 >= R.gap[0])) { n++; s = { x, y, m, t: now, t0: now }; }
        else if (!turn) { if (m > s.m) Object.assign(s, { x, y, m }); s.t = now; }
        if (!best || s.m > best.m) best = s;
      }
      if (n >= R.need && (now - loud >= R.rest || now - s.t >= R.long)) {
        const p = clamp(best.m / 14, 0.8, 2.2), v = [best.x / best.m * p * 0.8, -Math.max(0.5, Math.abs(best.y / best.m)) * p]; reset(); return out('go', v);   // 不管往哪摇，骰子总往前滚
      }
      return n < R.on ? null : out(was ? 'move' : 'on');
    }
  };
}
module.exports = { createShaker };
