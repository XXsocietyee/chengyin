// 判对 / 判错那一下的触感,整个玩法包只此一处(原型 web/src/world/games.js gameApi,2026-12-08 kitsB · AUDIT §4)。
//
//   ok  → 原型 vibrate([15, 40, 25]):一下轻的,55ms 后一下稍重的。wx.vibrateShort 一次只有一下,第二下用定时器接。
//   bad → 原型 vibrate(60):一下重的。
// 同一次判定常常有两处都想震(台面 stage.win 与玩法自己的结果行,或本地判完后服务端回执再到):
// 这里按极性去重 —— 判对 DEDUPE_MS、判错 BAD_DEDUPE_MS 内只出一次,所以调用方不用互相打招呼。
// 减少动态效果不震(motion.haptic 自己把关);没有声音(业主规则)。

const motion = require('../../../utils/motion.js');

const OK_GAP_MS = 55;      // 15ms 震 + 40ms 停
const DEDUPE_MS = 1200;
const BAD_DEDUPE_MS = 300;   // 判错可以连着来(连点抢跑),只挡同一下的两处调用

const last = { ok: -Infinity, bad: -Infinity };
let tail = null;

function reduced(comp) {
  if (comp === true) return true;
  return !!(comp && comp.data && comp.data.reducedMotion);
}

function ok(comp, opts) {
  const o = opts || {};
  const rm = reduced(comp);
  const now = (o.now || Date.now)();
  if (now - last.ok < DEDUPE_MS) return false;
  if (!motion.haptic({ reducedMotion: rm, type: 'light', haptics: o.haptics })) return false;
  last.ok = now;
  if (tail) clearTimeout(tail);
  tail = setTimeout(() => { tail = null; motion.haptic({ reducedMotion: rm, type: 'medium', haptics: o.haptics }); }, OK_GAP_MS);
  return true;
}

function bad(comp, opts) {
  const o = opts || {};
  const now = (o.now || Date.now)();
  if (now - last.bad < BAD_DEDUPE_MS) return false;
  if (!motion.haptic({ reducedMotion: reduced(comp), type: 'heavy', haptics: o.haptics })) return false;
  last.bad = now;
  return true;
}

/** 单测 / 新的一局:清掉去重窗口与还没出的第二下 */
function reset() {
  last.ok = -Infinity; last.bad = -Infinity;
  if (tail) { clearTimeout(tail); tail = null; }
}

module.exports = { ok, bad, reset, OK_GAP_MS, DEDUPE_MS, BAD_DEDUPE_MS };
