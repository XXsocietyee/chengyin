// 手机倾斜(wave-2,gap_looks #6 / 纪念卡光箔):原型 fx.js 用 deviceorientation 的 gamma / beta 当「重力」。
// 小程序用 wx.startDeviceMotionListening + onDeviceMotionChange。全页一份监听,谁要用谁每帧(或每次刷新)调 keep():
// 超过 IDLE_MS 没人 keep(故事流关了 / 页面进后台 / 纪念卡收了),看门狗自己停掉传感器 —— 不用在每条关闭路径上记得关。
// 降低动态:调用方不调 keep(),传感器就不开。读数:gx = 左右倾斜(-1…1),gy = 前后倾斜(手机竖拿约 50° 为 0)。
var IDLE_MS = 800;
var st = { listening: false, starting: false, want: false, gx: 0, gy: 0, at: 0, timer: null };

function clamp(v) { return Math.max(-1, Math.min(1, v)); }
function api() { return typeof wx !== 'undefined' && wx && typeof wx.startDeviceMotionListening === 'function' ? wx : null; }

function onMotion(res) {
  var g = Number(res && res.gamma), b = Number(res && res.beta);
  if (isFinite(g)) st.gx = clamp(g / 25);
  if (isFinite(b)) st.gy = clamp((b - 50) / 25);
}

function stop() {
  st.want = false;
  if (st.timer) { clearTimeout(st.timer); st.timer = null; }
  if (!st.listening) return;
  st.listening = false;
  var w = api();
  try { if (w && w.offDeviceMotionChange) w.offDeviceMotionChange(onMotion); } catch (e) {}
  try { if (w && w.stopDeviceMotionListening) w.stopDeviceMotionListening({}); } catch (e) {}
  st.gx = 0; st.gy = 0;
}

function watch() {
  if (st.timer) return;
  st.timer = setTimeout(function () {
    st.timer = null;
    if (Date.now() - st.at > IDLE_MS) stop(); else watch();
  }, IDLE_MS);
}

function start() {
  var w = api();
  if (!w || st.listening || st.starting) return;
  st.starting = true;
  w.startDeviceMotionListening({
    interval: 'ui',
    // 开始监听是异步的:成功回调前已经没人要了(看门狗停过),回调里立刻停掉
    success: function () { st.starting = false; st.listening = true; if (w.onDeviceMotionChange) w.onDeviceMotionChange(onMotion); if (!st.want) stop(); },
    fail: function () { st.starting = false; st.listening = false; },
  });
}

/** 还要用:开着就续命,没开就开。返回当前读数 { gx, gy }。 */
function keep() {
  st.at = Date.now(); st.want = true;
  start(); watch();
  return { gx: st.gx, gy: st.gy };
}

function read() { return { gx: st.gx, gy: st.gy }; }

/** 测试用:复位内部状态。 */
function _reset() { if (st.timer) clearTimeout(st.timer); st = { listening: false, starting: false, want: false, gx: 0, gy: 0, at: 0, timer: null }; }

module.exports = { keep: keep, read: read, stop: stop, IDLE_MS: IDLE_MS, _onMotion: onMotion, _state: function () { return st; }, _reset: _reset };
