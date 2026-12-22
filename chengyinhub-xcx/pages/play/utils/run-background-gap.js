// r17 L23 / c7-I-2:切后台时计时不停,但后台被回收(通常不走 onUnload)后冷启动恢复的用时停在切走那一刻。
// 切后台快照时记「后台中」标记(=快照 savedAt);冷启动恢复时标记对得上就把墙钟差补进用时,最多 30 分钟。主动暂停 / 离页清标记。
const { pausedRunStorageKey } = require('./play-run-session.js');
const CAP_MS = 1800000;
const markKey = (scope) => { const k = pausedRunStorageKey(scope); return k ? k + ':bg' : ''; };
function mark(st, scope, savedAt, running) {
  const k = markKey(scope);
  try { if (k && running && savedAt > 0) st.setStorageSync(k, savedAt); else if (k) st.removeStorageSync(k); } catch (e) {}
}
function adjust(st, scope, rec, now) {
  const k = markKey(scope);
  if (!rec || !k) return rec;
  let at;
  try { at = st.getStorageSync(k); st.removeStorageSync(k); } catch (e) { return rec; }
  if (at !== rec.savedAt || !(now > at)) return rec;
  return Object.assign({}, rec, { elapsedSeconds: rec.elapsedSeconds + Math.floor(Math.min(now - at, CAP_MS) / 1000) });
}
module.exports = { mark, adjust, markKey, CAP_MS };
