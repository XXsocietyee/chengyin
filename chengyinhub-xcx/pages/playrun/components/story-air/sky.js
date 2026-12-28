'use strict';
// Skyline 专用 worklet 共享时钟：两份 story-air（under / over）共用同一只 clock，
// 停 = 取消动画并把当前值写回 clock.value，彻底停住不留进行中的动画，也不留 CSS transition。
const M = require('./model.js');

const FAR = 2600;
const NEAR = 800;
const SPEED = 60;
const STEPS = M.STEPS;
const RATIO = M.RATIO;
const LIFE = M.LIFE;
const FROM = M.FROM;
const NEB_DEG = 0.004 * 180 / Math.PI;
const RAYS_DEG = 0.02 * 180 / Math.PI;

let sharedClock = null;
let sharedRest = null;
let running = false;
const active = new Set();

function isSky(comp) {
  return !!(
    comp &&
    comp.renderer === 'skyline' &&
    typeof wx !== 'undefined' &&
    wx.worklet &&
    typeof wx.worklet.shared === 'function' &&
    typeof comp.applyAnimatedStyle === 'function'
  );
}

function ensure() {
  const W = wx.worklet;
  if (!sharedClock) sharedClock = W.shared(0);
  if (!sharedRest) sharedRest = W.shared(0);
  return { clock: sharedClock, rest: sharedRest };
}

function cancel(v) {
  try { if (wx.worklet && wx.worklet.cancelAnimation) wx.worklet.cancelAnimation(v); } catch (_) { /* 老基础库没有 */ }
}

function startClock() {
  const { clock, rest } = ensure();
  rest.value = 0;
  if (running) return;
  running = true;
  const W = wx.worklet;
  const s = Number(clock.value) || 0;
  clock.value = W.timing(s + 1e6, { duration: 1e9, easing: W.Easing.linear });
}

function stopClock() {
  const { clock, rest } = ensure();
  rest.value = 1;
  cancel(clock);
  const frozen = Number(clock.value) || 0;
  clock.value = frozen;
  running = false;
}

function go(owner) {
  active.add(owner);
  startClock();
}

function hold(owner) {
  active.delete(owner);
  if (sharedClock && active.size === 0) stopClock();   // 没起过钟（WebView）：没什么可停
}

function now() {
  return sharedClock ? Number(sharedClock.value) || 0 : 0;
}

function resetForTest() {
  active.clear();
  running = false;
  sharedClock = null;
  sharedRest = null;
}

// ---------- updater 工厂（常量外层定住，纯 worklet 算术，与 model.js 同一套数） ----------

function driftUpdater(clock, v, span) {
  return () => {
    'worklet';
    const t = clock.value;
    const x = -(((t + FROM) * v) % span);
    return { transform: 'translate(' + x.toFixed(3) + 'px,0px)', opacity: 1 };
  };
}

function nebUpdater(clock) {
  return () => {
    'worklet';
    const t = clock.value;
    const r = (t + FROM) * NEB_DEG;
    return { transform: 'rotate(' + r.toFixed(3) + 'deg)', opacity: 0.9 };
  };
}

function starUpdater(clock, idx) {
  const z0 = FAR, z1 = FAR / RATIO, z2 = z1 / RATIO;
  const d0 = (z0 - z1) / SPEED;
  const d1 = (z1 - z2) / SPEED;
  const d2 = (z2 - z2 / RATIO) / SPEED;
  const t1 = d0, t2 = d0 + d1;
  const offset = idx ? d0 : 0;
  const sh0 = 0, sh1 = 0.5, sh2 = 0.72, sh3 = 0;
  return () => {
    'worklet';
    const tt = ((clock.value + offset) % LIFE + LIFE) % LIFE;
    const i = tt < t1 ? 0 : tt < t2 ? 1 : 2;
    const dur = i === 0 ? d0 : i === 1 ? d1 : d2;
    const start = i === 0 ? 0 : i === 1 ? t1 : t2;
    const ms = dur * 1000;
    const localMs = (tt - start) * 1000;
    const u = Math.min(1, Math.max(0, localMs / ms));
    const p = u / (RATIO - (RATIO - 1) * u);
    const s0 = Math.pow(RATIO, i);
    const s = s0 + (s0 * RATIO - s0) * p;
    const oa = i === 0 ? sh0 : i === 1 ? sh1 : sh2;
    const ob = i === 0 ? sh1 : i === 1 ? sh2 : sh3;
    const od = i === 2 ? ms * 0.45 : 0;
    const on = i === 0 ? ms * 0.4 : i === 1 ? ms : ms * 0.55;
    const q = Math.min(1, Math.max(0, (localMs - od) / on));
    const o = oa + (ob - oa) * q;
    return { transform: 'scale(' + s.toFixed(3) + ')', opacity: +o.toFixed(3) };
  };
}

function meteorUpdater(clock, rest, W, H, r) {
  const period = 14.1;
  const dur = 1.1;
  const first = 5;
  const x0 = W * 0.78;
  const y0 = H * 0.14;
  return () => {
    'worklet';
    if (rest.value) return { transform: 'translate(-200px,-200px) rotate(' + r.toFixed(3) + 'deg)', opacity: 0 };
    const t = clock.value;
    if (t < first) return { transform: 'translate(-200px,-200px) rotate(' + r.toFixed(3) + 'deg)', opacity: 0 };
    const local = (t - first) % period;
    if (local > dur) return { transform: 'translate(-200px,-200px) rotate(' + r.toFixed(3) + 'deg)', opacity: 0 };
    const u = Math.min(1, Math.max(0, local / dur));
    const x = x0 + (-260) * u;
    const y = y0 + 130 * u;
    const o = 0.85 * (1 - u);
    return { transform: 'translate(' + x.toFixed(3) + 'px,' + y.toFixed(3) + 'px) rotate(' + r.toFixed(3) + 'deg)', opacity: +o.toFixed(3) };
  };
}

function raysUpdater(clock) {
  return () => {
    'worklet';
    const deg = ((clock.value + FROM) * RAYS_DEG) % 360;
    return { transform: 'rotate(' + deg.toFixed(3) + 'deg)', opacity: 1 };
  };
}

function motesUpdater(clock, v, w) {
  return () => {
    'worklet';
    const x = ((clock.value + FROM) * v) % w;
    return { transform: 'translate(' + x.toFixed(3) + 'px,0px)', opacity: 1 };
  };
}

function leafUpdater(clock, W, H, seed) {
  const x0 = -30 + ((seed * 97) % (W + 60));
  const v = 70 + ((seed * 37) % 110);
  const y0 = (seed * 131) % Math.max(1, H);
  const r0 = (seed * 53) % 360;
  const q0 = (seed * 71) % 360;
  const span = W + 60;
  const sec = span / v;
  return () => {
    'worklet';
    const u = ((clock.value + (x0 + 30) / v) % sec) / sec;
    const x = -30 + span * u;
    const y = (y0 + 14 * sec * u) % Math.max(1, H);
    const r = r0 + 229 * sec * u;
    const q = q0 + 160 * sec * u;
    return { transform: 'translate(' + x.toFixed(3) + 'px,' + y.toFixed(3) + 'px) rotate(' + r.toFixed(3) + 'deg) rotateX(' + q.toFixed(3) + 'deg)', opacity: 1 };
  };
}

function updaterFor(air, k, clock, rest) {
  const { W, H } = air;
  if (k === 'neb') return nebUpdater(clock);
  if (k === 's0') return starUpdater(clock, 0);
  if (k === 's1') return starUpdater(clock, 1);
  if (k === 'met') return meteorUpdater(clock, rest, W, H, Math.atan2(-60, 120) * 180 / Math.PI);
  if (k === 'rays') return raysUpdater(clock);
  if (k === 'slow') return motesUpdater(clock, 36, air.motes.w);
  if (k === 'fast') return motesUpdater(clock, 62, air.motes.w);
  if (k.startsWith('leaf')) return leafUpdater(clock, W, H, Number(k.slice(4)) + 1);
  const base = k.replace(/(top|bottom)$/, '');
  const T = M.TILE[base];
  if (T && air[base]) return driftUpdater(clock, T.v, W * T.n);
  return null;
}

module.exports = {
  isSky,
  ensure,
  go,
  hold,
  now,
  resetForTest,
  updaterFor,
  driftUpdater,
  nebUpdater,
  starUpdater,
  meteorUpdater,
  raysUpdater,
  motesUpdater,
  leafUpdater,
  FAR,
  NEAR,
  SPEED,
  LIFE,
};
