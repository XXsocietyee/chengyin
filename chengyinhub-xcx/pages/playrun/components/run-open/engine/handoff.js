// 从 run-open 到 run-points 换组件的那一刻要接着的两样：宠物走到哪了；坐扁扬起的尘散到第几成。纸条、折纸都在 run-open 里收完才换。
const FRESH = 1500;
let slot = null, at = { key: '' };
/** 纸往下掉到第几成（0～1）：照原型 clue() 的 keep，先压成薄片，一路往下、变小、歪过去 */
const fall = (q, u) => { const k = u * u, s = 1 - k * 0.45, n = v => Math.round(v * 1e4) / 1e4; return `transform:translate(${q.x}px,${Math.round((q.y + k * 330) * 100) / 100}px) translate(-50%,-50%) rotate(${(-1.2 - k * 9).toFixed(2)}deg) scale(${n(s)},${n(s * (1 - 0.5 * Math.min(1, u * 2)))})`; };
/** 坐下去扬的尘：两只脚边各两团，往外飘、变大、变淡，六百毫秒。大小、快慢照原型 play3d.js 的 puff；原型从身子正后方冒，被身子挡着，普通视图画不到后面，所以放在脚边 */
const DUST = 600, FLY = [[-4.6, -2, 1.7], [-5.6, -2.8, 0.9], [4.5, 2.2, 1.4], [5.5, 2.9, 0.7]];
const dust = (at, u) => FLY.map(([x, v, up], id) => {
  const t = u * DUST / 1000, r = (0.8 + t * 2.6) * at.k / 2, y = Math.max(0.2, 0.3 + up * t - 3.5 * t * t), n = q => Math.round(q * 100) / 100;
  return { id, css: `transform:translate(${n(at.x + (x + v * t) * at.k)}px,${n(at.y - y * at.k)}px) scale(${n(r / 20)});opacity:${n(Math.max(0, 0.7 - t * 1.2))}` };
});
/** 塞完那一下：一屁股坐扁，扬一点尘 */
const sit = (cue, feel) => { cue('pet', 'squash', -8); feel('clue'); cue('pet', 'act', 'idle'); };
/** 那点尘从第 u0 成接着散 */
const drift = (L, at, u0, show) => { if (u0 < 1) L.tween(DUST * (1 - u0), u => show(dust(at, u0 + (1 - u0) * u)), () => show([])); else show([]); };
/** 递完纸条，宠物自己走回老地方：等一会儿、走七百毫秒、难过。q.now 是现在站的地方 */
function stroll(L, cue, q) {
  if (q.over) return;
  L.later(q.wait, () => {
    const from = q.u; let n = Math.floor(from * 4);
    cue('pet', 'act', 'walkf');
    L.tween(700 * (1 - from), v => {
      const u = q.u = from + (1 - from) * v, k = 1 - Math.pow(1 - u, 1.4), d = q.d + (q.to.d - q.d) * k;
      q.now = { d, x: q.clear(d, q.x + (q.to.x - q.x) * k), walk: true };
      cue('pet', 'place', { d: q.now.d, x: q.now.x });
      if (u * 4 > n) { n++; cue('pet', 'squash', -1.7); }
    }, () => { q.over = true; cue('pet', 'act', 'sad'); });
  });
}
module.exports = {
  stroll, drift, sit, fall, FALL: 300, STOW: 220, DUST,
  /** 换组件的时候宠物站在哪：run-points 从这儿把它领到中间 */
  leave(key, q) { at = Object.assign({ key }, q); },
  stand(key) { return at.key === key ? at : null; },
  reset() { slot = null; at = { key: '' }; },
  /** 尘：run-points 来了就接过去 */
  give(q) { slot = Object.assign({ born: Date.now() }, q); },
  take(key) { const q = slot; slot = null; if (!q || q.key !== key || Date.now() - q.born > FRESH) return null; if (q.taken) q.taken(); return { at: q.at, u: Math.min(1, (Date.now() - q.born) / DUST) }; },
};
