// play-companion 在 Skyline 下的动作(与 ./hop.wxs 同一套曲线;WebView 仍走 hop.wxs)。
// 为什么:Skyline 把 WXS 挪到 AppService 线程,hop.wxs 每帧 requestAnimationFrame + setStyle 十来个节点,每帧都要跨线程。
// 官方替代:worklet 共享变量驱动 + applyAnimatedStyle 在 UI 线程算样式
//   https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html
//   (worklet 动画接口仅 Skyline 可用;repeat 次数为负值时一直循环;spring 配置 stiffness / damping / velocity)
// · 待机:一个线性走 3600s 的时间值 t(repeat -1 循环),各部件的 updater 用与 hop.wxs 相同的公式算 transform。
// · 被戳:y / s / r 三个共享变量各起一次 spring(刚度 300、阻尼 20,同 hop.wxs 的 K / C),初速度同 hop.wxs 的冲量。
// 减少动态效果:不起跳、各部件留在静止位(同 hop.wxs)。
const K = 300;
const C = 20;
const REST = 'translate3d(0,0,0) rotate(0deg) scale(1,1)';
const LOOP_S = 3600;
const PARTS = ['bob', 'tail', 'eyes', 'ear', 'pend', 'hand-h', 'hand-m', 'needle', 'eq0', 'eq1', 'eq2', 'eq3', 'eq4'];
const EQ_DELAY = [0, 0.06, 0.12, 0.03, 0];

function dec(v) { 'worklet'; return Math.round(v * 1000) / 1000; }
function blinkY(t) { 'worklet'; const u = (t % 4.6) / 4.6; if (u < 0.93) return 1; if (u < 0.95) return 1 - (u - 0.93) / 0.02 * 0.9; return 0.1 + (u - 0.95) / 0.05 * 0.9; }
function tailDeg(t) { 'worklet'; return -7 * (1 - Math.cos(2 * Math.PI * t / 2.4)); }
function pendDeg(t) { 'worklet'; return -14 * Math.cos(Math.PI * t / 1.6); }
function earDeg(t) { 'worklet'; const u = (t % 5) / 5; if (u < 0.9) return 0; if (u < 0.93) return (u - 0.9) / 0.03 * 12; return 12 - (u - 0.93) / 0.07 * 12; }
function spinDeg(t, period) { 'worklet'; return (t % period) / period * 360; }
function needleDeg(t, period) { 'worklet'; return -5 - 35 * Math.cos(Math.PI * t / period); }
function eqScale(t, delay) { 'worklet'; if (t < delay) return 1; return 0.95 - 0.65 * Math.cos(Math.PI * (t - delay) / 0.2); }
function nodTf(t) {
  'worklet';
  const phase = 2 * Math.PI * t / 3.2;
  const k = (1 - Math.cos(phase)) / 2;
  return 'translate3d(0,' + dec(-3 * k) + 'px,0) rotate(' + dec(Math.sin(phase) * 1.5) + 'deg) scale(1,' + dec(1 + 0.01 * k) + ')';
}

/** 某个部件此刻的 transform(st = { kind, happy, rm, needle }:needle 为真表示电表有指针层) */
function partTf(part, t, st) {
  'worklet';
  if (st.rm) return REST;
  const kind = st.kind;
  const happy = st.happy;
  if (part === 'bob') {
    if (!kind || happy || kind === 'cat' || kind === 'clock' || (kind === 'meter' && st.needle)) return REST;
    return nodTf(t);
  }
  if (kind === 'cat') {
    if (part === 'tail') return 'rotate(' + dec(tailDeg(t)) + 'deg)';
    if (part === 'eyes') return 'scaleY(' + dec(blinkY(t)) + ')';
    if (part === 'ear') return 'rotate(' + dec(earDeg(t)) + 'deg)';
    return REST;
  }
  if (kind === 'clock') {
    if (part === 'pend') return 'rotate(' + dec(pendDeg(t)) + 'deg)';
    if (part === 'hand-h') return 'rotate(' + dec(spinDeg(t, 90)) + 'deg)';
    if (part === 'hand-m') return 'rotate(' + dec(spinDeg(t, happy ? 1.4 : 12)) + 'deg)';
    return REST;
  }
  if (kind === 'meter') {
    if (part === 'needle') return 'rotate(' + dec(needleDeg(t, happy ? 0.25 : 2.6)) + 'deg)';
    if (happy && part.indexOf('eq') === 0) return 'scaleY(' + dec(eqScale(t, EQ_DELAY[+part.slice(2)] || 0)) + ')';
  }
  return REST;
}

function actorTf(y, r, s) {
  'worklet';
  return 'translate3d(0,' + (Math.round(y * 10) / 10) + 'px,0) rotate(' + (Math.round(r * 10) / 10) + 'deg) scale(' + (Math.round((2 - s) * 1000) / 1000) + ',' + (Math.round(s * 1000) / 1000) + ')';
}

/** 第 n 连戳的冲量(同 hop.wxs run):vy px/s、vs 每秒、vr deg/s */
function pokeImpulse(key) {
  const n = (key % 8) || 1;
  const side = Math.floor(key / 8) % 2 ? 1 : -1;
  if (n <= 1) return { vy: -520, vs: -1.6, vr: 0 };
  if (n === 2) return { vy: -640, vs: -1.2, vr: side * 260 };
  if (n < 5) return { vy: -300, vs: 0, vr: side * 520 };
  return { vy: -200, vs: 0, vr: 0 };
}

function isSky(comp) {
  return !!(comp && comp.renderer === 'skyline' && typeof wx !== 'undefined' && wx.worklet && typeof comp.applyAnimatedStyle === 'function');
}

/** 建共享变量(组件 attached 时调一次);不是 Skyline 返回 null,组件照旧走 hop.wxs */
function create(comp) {
  if (!isSky(comp)) return null;
  const w = wx.worklet;
  return { w, t: w.shared(0), st: w.shared({ kind: '', happy: false, rm: false, needle: false }), y: w.shared(0), s: w.shared(1), r: w.shared(0), ids: {}, looping: false };
}

/** 节点(wx:if 挂上 / 换层)之后重新绑定 updater;state 变化只改共享变量,不重绑 */
function bind(comp, h) {
  if (!h) return;
  Object.keys(h.ids).forEach((sel) => { try { comp.clearAnimatedStyle(sel, h.ids[sel]); } catch (e) { /* 节点已拆 */ } });
  h.ids = {};
  const keep = (sel) => (res) => { if (res && res.styleId != null) (h.ids[sel] = h.ids[sel] || []).push(res.styleId); };
  const { t, st, y, s, r } = h;
  comp.applyAnimatedStyle('.cpn__actor', () => { 'worklet'; return { transform: actorTf(y.value, r.value, s.value) }; }, { immediate: true }, keep('.cpn__actor'));
  PARTS.forEach((part) => {
    const sel = part === 'bob' ? '.cpn__bob' : '.cpn__piv--' + part;
    comp.applyAnimatedStyle(sel, () => { 'worklet'; return { transform: partTf(part, t.value, st.value) }; }, { immediate: true }, keep(sel));
  });
}

function setState(h, next) { if (h) h.st.value = Object.assign({}, h.st.value, next); }

function startIdle(h) {
  if (!h || h.looping) return;
  const w = h.w;
  h.looping = true;
  h.t.value = 0;
  h.t.value = w.repeat(w.timing(LOOP_S, { duration: LOOP_S * 1000, easing: w.Easing.linear }), -1, false);
}

function stopIdle(h) {
  if (!h || !h.looping) return;
  h.looping = false;
  try { h.w.cancelAnimation(h.t); } catch (e) { /* 已停 */ }
}

function poke(h, key) {
  if (!h || h.st.value.rm) return;
  const w = h.w;
  const imp = pokeImpulse(key);
  const cfg = (v) => ({ stiffness: K, damping: C, mass: 1, velocity: v });
  h.y.value = w.spring(0, cfg(imp.vy));
  h.s.value = w.spring(1, cfg(imp.vs));
  h.r.value = w.spring(0, cfg(imp.vr));
}

module.exports = { create, bind, setState, startIdle, stopIdle, poke, isSky, partTf, actorTf, pokeImpulse, REST, PARTS };
