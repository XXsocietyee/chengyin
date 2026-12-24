// 收进背包的那张纸、塞回屁股底下的那张纸，从 run-open 手里递给 run-points 接着往下掉：总控换组件的那一刻，两边的纸在同一个位置，中间不闪。
// 没人接（run-points 还没到），run-open 自己把它演完。
const FRESH = 1500;
let slot = null, cam = { key: '', dz: 0, dx: 0 };
/** 纸往下掉到第几成（0～1）：照原型 clue() 的 keep，先压成薄片，一路往下、变小、歪过去 */
const fall = (q, u) => { const k = u * u, s = 1 - k * 0.45, n = v => Math.round(v * 1e4) / 1e4; return `transform:translate(${q.x}px,${Math.round((q.y + k * 330) * 100) / 100}px) translate(-50%,-50%) rotate(${(-1.2 - k * 9).toFixed(2)}deg) scale(${n(s)},${n(s * (1 - 0.5 * Math.min(1, u * 2)))})`; };
/** 坐下去扬的尘：两只脚边各两团，往外飘、变大、变淡，六百毫秒。大小、快慢照原型 play3d.js 的 puff；原型从身子正后方冒，被身子挡着，普通视图画不到后面，所以放在脚边 */
const DUST = 600, FLY = [[-4.6, -2, 1.7], [-5.6, -2.8, 0.9], [4.5, 2.2, 1.4], [5.5, 2.9, 0.7]];
const dust = (at, u) => FLY.map(([x, v, up], id) => {
  const t = u * DUST / 1000, r = (0.8 + t * 2.6) * at.k / 2, y = Math.max(0.2, 0.3 + up * t - 3.5 * t * t), n = q => Math.round(q * 100) / 100;
  return { id, css: `transform:translate(${n(at.x + (x + v * t) * at.k)}px,${n(at.y - y * at.k)}px) scale(${n(r / 20)});opacity:${n(Math.max(0, 0.7 - t * 1.2))}` };
});
/** 塞完那一下：一屁股坐扁，扬一点尘 */
const sit = (cue, feel, L, at, show) => { cue('pet', 'squash', -8); feel('clue'); cue('pet', 'act', 'idle'); if (at) L.tween(DUST, u => show(dust(at, u)), () => show([])); };
/** 递完纸条，宠物自己走回老地方：等一会儿、走七百毫秒、难过。q 记着走到哪了，换人接着走不会跳 */
function stroll(L, cue, q) {
  if (q.over) return;
  L.later(q.wait, () => {
    const from = q.u; let n = Math.floor(from * 4);
    cue('pet', 'act', 'walkf');
    L.tween(700 * (1 - from), v => {
      const u = q.u = from + (1 - from) * v, k = 1 - Math.pow(1 - u, 1.4), d = q.d + (q.to.d - q.d) * k;
      cue('pet', 'place', { d, x: q.clear(d, q.x + (q.to.x - q.x) * k) });
      if (u * 4 > n) { n++; cue('pet', 'squash', -1.7); }
    }, () => { q.over = true; cue('pet', 'act', 'sad'); });
  });
}
module.exports = {
  stroll,
  /** 递纸条时镜头退了多少、偏了多少：分点要从原来的地方重新算，不能在上面再退 */
  moved(key, dz, dx) { cam = { key, dz, dx }; },
  camera(key) { return cam.key === key ? cam : { key, dz: 0, dx: 0 }; },
  /** 按了返回：递到一半的不要了，镜头也从头算 */
  reset() { slot = null; cam = { key: '', dz: 0, dx: 0 }; },
  FALL: 300, STOW: 220, fall, sit,
  give(q) { slot = Object.assign({ born: Date.now() }, q); },
  take(key) { const q = slot; slot = null; if (!q || q.key !== key || Date.now() - q.born > FRESH) return null; if (q.taken) q.taken(); return q; },
  /** 还在就收回来 */
  drop(key) { if (!slot || slot.key !== key) return false; slot = null; return true; },
};
