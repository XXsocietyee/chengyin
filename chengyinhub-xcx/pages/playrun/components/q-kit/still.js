'use strict';
// 选完以后要稳：一次到位、等的时候不动、示范有数。每种题都用这一份。
const { spring } = require('./u.js');

const LAND = 0.3;       // 落定一次走完用多久，秒
const DEMOS = 2;        // 没碰以前最多自己示范几次

/** 0 → 1，LAND 秒走完，不过头 */
function land(t) {
  const u = t <= 0 ? 0 : t >= LAND ? 1 : t / LAND;
  return 1 - (1 - u) ** 3;
}
/** 等结果等了 t 秒：前 0.6 秒是 0，以后 0～1 慢慢来回。只拿去改明暗，不拿去改位置 */
const breath = (t) => (t > 0.6 ? 0.5 - 0.5 * Math.cos((t - 0.6) * 2.4) : 0);
/** 不来回摆的弹簧：阻尼刚好够，0.35 秒内停死。tiny：离多近就算到了 */
function sit(s, to, dt, tiny, k) {
  const K = k || 576;
  spring(s, to, K, 2 * Math.sqrt(K), dt);
  if (Math.abs(s.x - to) < tiny && Math.abs(s.v) < tiny * 40) { s.x = to; s.v = 0; }
  return s.x;
}
/** 示范记数：can() 还能不能示范，did() 演了一次，touch() 碰过了，done() 交出去了。
 * again（开了掷骰）：碰过没做成的不算会了，手停了重新数，每一步都还有两次；交出去以后不自己演，再碰了、没交上、做对了一步还有下一步，才重新数。没开的碰过就不再出 */
function demos(again) {
  let n = 0;
  let over = false;
  return { can: () => !over && n < DEMOS, did() { n += 1; }, touch() { over = !again; n = 0; }, done() { over = true; } };
}

module.exports = { land, breath, sit, demos, LAND, DEMOS };
