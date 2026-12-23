// 收进背包的那张纸，从 run-open 手里递给 run-points 接着往下掉：总控换组件的那一刻，两边的纸在同一个位置，中间不闪。
// 没人接（run-points 还没到），run-open 自己把它演完。
const FRESH = 1500;
let slot = null;
/** 纸往下掉到第几成（0～1）：照原型 clue() 的 keep */
const fall = (q, u) => { const k = u * u, s = 1 - k * 0.45; return `transform:translate(${q.x}px,${Math.round((q.y + k * 330) * 100) / 100}px) translate(-50%,-50%) rotate(${(-1.2 - k * 9).toFixed(2)}deg) scale(${s.toFixed(4)});opacity:${(1 - k).toFixed(3)}`; };
module.exports = {
  FALL: 300, fall,
  give(q) { slot = Object.assign({ born: Date.now() }, q); },
  take(key) { const q = slot; slot = null; if (!q || q.key !== key || Date.now() - q.born > FRESH) return null; if (q.taken) q.taken(); return q; },
  /** 还在就收回来 */
  drop(key) { if (!slot || slot.key !== key) return false; slot = null; return true; },
};
