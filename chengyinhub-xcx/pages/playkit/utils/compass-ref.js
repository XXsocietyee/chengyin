'use strict';
// 一个罗盘,两个用的人:玩家页顶栏雷达跟朝向(pages/play/utils/play-topbar.js)和罗盘玩法卡(playkit-compass)。
// wx.startCompass / stopCompass 是全局开关:谁 stop 都把另一个的读数一起掐了;另一个已经开着时再 start,
// 有的机型回 fail(already started)或干脆不回(真机 1219 R4:卡上一直「这台手机读不到方向」,表盘却在转)。
// 这里只给开 / 关记个数:第一个 start 才真开,最后一个 stop 才真关;已经开着就直接回成功。
// 读数照旧各自 wx.onCompassChange / offCompassChange(多个监听互不影响)。按 wx 对象分开记,单测各自一份。

const states = typeof WeakMap === 'function' ? new WeakMap() : null;
let fallback = null;

function stateOf(w) {
  // 计数挂在 wx 对象上:pages/play 与 pages/playkit 各有一份本文件(分包之间不能同步 require,scripts/shared-copies.json),两份读写同一个计数
  try { if (w && typeof w === 'object') { if (!w.__cyCompassRef) w.__cyCompassRef = { n: 0, on: false, wait: null, gen: 0 }; if (w.__cyCompassRef) return w.__cyCompassRef; } } catch (e) { /* wx 不可写:退回本份的表 */ }
  if (!states) return fallback || (fallback = { n: 0, on: false, wait: null, gen: 0 });
  let s = states.get(w);
  if (!s) { s = { n: 0, on: false, wait: null, gen: 0 }; states.set(w, s); }
  return s;
}

/** 「已经开着」类的失败:罗盘其实在出读数,当成功 */
function alreadyOn(err) {
  return /already|repeat|重复|已经/i.test(String((err && err.errMsg) || ''));
}

/** 开罗盘。cb.success / cb.fail 照 wx.startCompass;wx.startCompass 同步抛错原样抛给调用方(调用方仍要 stop 一次) */
function start(w, cb) {
  const s = stateOf(w);
  const c = cb || {};
  s.n += 1;
  if (s.on) { if (c.success) c.success(); return; }
  if (s.wait) { s.wait.push(c); return; }
  s.wait = [];
  const gen = s.gen;
  const flush = (ok, err) => {
    const list = s.wait || [];
    s.wait = null;
    list.forEach((x) => { const f = ok ? x.success : x.fail; if (f) f(err); });
  };
  try {
    w.startCompass({
      success: () => { if (gen !== s.gen) return; s.on = true; flush(true); if (c.success) c.success(); },
      fail: (err) => {
        if (gen !== s.gen) return;
        if (alreadyOn(err)) { s.on = true; flush(true); if (c.success) c.success(); return; }
        s.on = false; flush(false, err); if (c.fail) c.fail(err);
      },
    });
  } catch (e) { s.wait = null; throw e; }
}

/** 关罗盘:最后一个用的人走了才真关 */
function stop(w) {
  const s = stateOf(w);
  if (s.n > 0) s.n -= 1;
  if (s.n > 0) return;
  s.on = false; s.wait = null; s.gen += 1;
  try { if (w && typeof w.stopCompass === 'function') w.stopCompass({ fail() {} }); } catch (e) { /* 已经停了 */ }
}

module.exports = { start, stop, _alreadyOn: alreadyOn, _count: (w) => stateOf(w).n };
