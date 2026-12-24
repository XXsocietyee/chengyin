'use strict';
// 路线飞越的 Skyline 路径(sky-d 1220,业主:游戏太卡 → Skyline)。
// WebView 照旧:this.animate 交给视图层(index.js _animate)。Skyline 不支持组件 animate(migration/compatibility.html),
//   原来退回「逻辑层每 150ms setData 相机 + 全部标记、CSS transition 补间」—— z32 真机飞越 28% 掉帧、p99 42ms。
// 现在:起跑时按时间线等距取样(约 50ms 一拍:相机 tilt / rot / s / x / y、「我」、站钉弹跳与经过光圈、旗布、章间进度),
//   共享变量 p 在 UI 线程用 timing 从 0 线性走到 1,applyAnimatedStyle 的 updater 按 p 插值并就地投影(= route-fly.js project)
//   —— 飞行中逻辑层零逐帧 setData;站点亮 / 读数 / 卡等离散状态仍由 index.js 50ms 循环「变了才发」。
// 文档 https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html:
//   「由 worklet 函数捕获的外部变量，实际上会被序列化后生成在 UI 线程的拷贝」(取样表绑定时一次带过去)、
//   「当依赖的 sharedValue 值更新时，updater 函数将被重新执行」、「StyleObject 的 key 为 css 属性的驼峰写法」、
//   「worklet 动画相关接口仅在 Skyline 渲染模式下才能使用」;timing / Easing / cancelAnimation 见 api/ui/worklet。
const RF = require('./timeline.js');
const { shift } = require('../../utils/far.js');
const { R } = require('./beside.js');

const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null;
const SAMPLE = 50;

/** 取样表 a(每样 k 个数、共 n 样,等距)在进度 p 处线性插值 */
function at(p, a, k, n) {
  'worklet';
  const f = Math.max(0, Math.min(1, p)) * (n - 1); const i = Math.min(n - 2, Math.floor(f)); const u = f - i; const o = [];
  for (let j = 0; j < k; j++) o.push(a[i * k + j] + (a[i * k + k + j] - a[i * k + j]) * u);
  return o;
}
/** 平面点 → 屏幕(= route-fly.js project;v = [tilt, rot, s, x, y],g = [W, H, top]);到视点背后给 null */
function proj(v, qx, qy, g) {
  'worklet';
  const D = 1.5 * g[1]; const x = (qx - v[3]) * v[2]; const y = (qy - v[4]) * v[2];
  const cr = Math.cos(v[1]); const sr = Math.sin(v[1]); const t = v[0] * Math.PI / 180;
  const yr = x * sr + y * cr; const z = yr * Math.sin(t);
  if (D - z < 1) return null;
  const k = D / (D - z);
  return [g[0] / 2 + (x * cr - y * sr) * k, g[2] * g[1] + yr * Math.cos(t) * k];
}
/** 相机 */
function camU(p, c, n) {
  return () => {
    'worklet';
    const v = at(p.value, c, 5, n);
    return { transform: 'rotateX(' + v[0].toFixed(2) + 'deg) rotate(' + v[1].toFixed(4) + 'rad) scale(' + v[2].toFixed(4) + ') translate(' + (-v[3]).toFixed(1) + 'px,' + (-v[4]).toFixed(1) + 'px)' };
  };
}
/** 标记:q = 定点 [x, y] 或「我」的取样(每样 x, y, 有无, 站在线旁边多远 x, y;k = 5);s = 站钉取样(sc, rs, ro)或 null */
function mkU(p, c, n, g, q, k, s, foot) {
  return () => {
    'worklet';
    const v = at(p.value, c, 5, n); const m = k ? at(p.value, q, k, n) : q; const ox = k ? m[3] : 0; const oy = k ? m[4] : 0;
    const r = !k || m[2] > 0.5 ? proj(v, m[0], m[1], g) : null;
    if (foot) return { transform: 'translate(' + (r ? r[0].toFixed(1) : -999) + 'px,' + (r ? r[1].toFixed(1) : -999) + 'px) scale(1,' + Math.max(0, -oy - foot).toFixed(1) + ')' };   // 细杆:脚在线头,长 = 抬起来多少
    return { transform: 'translate(' + (r ? (r[0] + ox).toFixed(1) : -999) + 'px,' + (r ? (r[1] + oy).toFixed(1) : -999) + 'px) scale(' + (s ? at(p.value, s, 3, n)[0].toFixed(3) : 1) + ')' };
  };
}
/** 光圈 / 旗布 / 进度条 / 远景:取样 a 每样 k 个数,f 选样式 */
function fxU(p, a, k, n, f) {
  return () => {
    'worklet';
    const v = at(p.value, a, k, n);
    return f === 3 ? { transform: 'translate(' + v[0].toFixed(1) + 'px,' + v[1].toFixed(1) + 'px)' } : f === 0 ? { transform: 'scale(' + v[1].toFixed(3) + ')', opacity: v[2] } : f === 1 ? { transform: 'skewY(' + v[0].toFixed(2) + 'deg) scaleX(' + v[1].toFixed(3) + ')' } : { transform: 'scaleX(' + v[0].toFixed(4) + ')' };
  };
}

/** 走过的线的一段:d 是走了多远的取样,没走到整段藏着(= beside.js slide) */
function segU(p, d, n, c, len) {
  return () => {
    'worklet';
    const v = at(p.value, d, 1, n)[0];
    return { transform: 'translateX(' + (v <= c ? -len - 200 : Math.min(0, v - c - len)).toFixed(1) + 'px)' };
  };
}

/** 能走 worklet:Skyline + wx.worklet + 组件 applyAnimatedStyle */
function ok(c) { return !!(W && c && c.renderer === 'skyline' && typeof c.applyAnimatedStyle === 'function'); }

/** 起跑:取样、绑 updater、p 走 timing。返回状态(stop 用);不行返回 null,index.js 退回逐帧 setData */
function start(c, t0) {
  if (!ok(c)) return null;
  const tl = c._tl; const T = tl.T_END; const span = Math.max(1, T - t0);
  const g = [c._W || 390, c._H || 844, c._top || 0.6]; const pts = c._pts || [];
  const n = Math.max(2, Math.ceil(span / (c._by ? 16 : SAMPLE)) + 1); const step = span / (n - 1);
  const cam = []; const me = []; const fl = []; const bar = []; const pin = []; const far = []; const run = [];
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? T : t0 + i * step; const f = tl.frameAt(t); const k = f.cam; const q = f.me;
    cam.push(k.tilt, k.rot, k.s, k.x, k.y); run.push(f.d);
    me.push(q ? q.x : 0, q ? q.y : 0, q ? 1 : 0, ...(c._by ? c._by.me(t) : [0, 0])); far.push(...shift(k, c._L, g[0], g[1]));
    f.pin.forEach((x, j) => (pin[j] || (pin[j] = [])).push(x.sc, x.rs, x.ro));
    const w = f.flag && !c.data.reducedMotion ? RF.flagWave(t - (c._leg ? 0 : tl.rideEnd)) : { sk: 0, sx: 1 };
    fl.push(w.sk, w.sx); bar.push(f.eta ? f.eta.k : 0);
  }
  const p = W.shared(0); const a = (s, u) => c.applyAnimatedStyle(s, u); const at0 = (q) => (q ? [q.x, q.y] : [-1e6, -1e6]);
  try {
    a('.m3__cam', camU(p, cam, n));
    pin.forEach((s, i) => { a('#mk' + i, mkU(p, cam, n, g, at0(pts[i + 1]), 0, s)); a('#mkr' + i, fxU(p, s, 3, n, 0)); });
    a('#mks', mkU(p, cam, n, g, at0(pts[0]), 0, null));
    a('#mkf', mkU(p, cam, n, g, at0(pts[pts.length - 1]), 0, null));
    a('#mkm', mkU(p, cam, n, g, me, 5, null));
    if (c._by) a('#mkt', mkU(p, cam, n, g, me, 5, null, R));
    if (c._by) c._segs.forEach((s, i) => a('#sg' + i, segU(p, run, n, s.c, s.len)));
    if (c._farOn()) a('.m3__far', fxU(p, far, 2, n, 3));
    a('#mkfc', fxU(p, fl, 2, n, 1));
    if (c._leg) a('.m3eta__bar', fxU(p, bar, 1, n, 2));
  } catch (e) { return null; }
  p.value = W.timing(1, { duration: span * (c._ms || 1), easing: W.Easing.linear });
  return { p, t0, span, step };
}

/** 跳过 / 跑完 / 对照截图:停住 timing,p 落到 t 的进度(updater 写出那一帧;绑定随节点卸载自动释放) */
function stop(s, t) {
  try { W.cancelAnimation(s.p); } catch (e) { /* 已停 */ }
  s.p.value = Math.max(0, Math.min(1, (t - s.t0) / s.span));
}

module.exports = { ok, start, stop, at, proj };
