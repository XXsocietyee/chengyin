// play-companion 在 Skyline 下的动作(与 ./hop.wxs 同一套曲线;WebView 仍走 hop.wxs)。
// 为什么:Skyline 把 WXS 挪到 AppService 线程,hop.wxs 每帧 requestAnimationFrame + setStyle 十来个节点,每帧都要跨线程。
// 官方替代:worklet 共享变量驱动 + applyAnimatedStyle 在 UI 线程算样式
//   https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html
//   (worklet 动画接口仅 Skyline 可用;repeat 次数为负值时一直循环;spring 配置 stiffness / damping / velocity)
// · 待机:一个线性走 3600s 的时间值 t(repeat -1 循环),各部件的 updater 用与 hop.wxs 相同的公式算 transform。
// · 被戳:y / s / r 三个共享变量各起一次 spring(刚度 300、阻尼 20,同 hop.wxs 的 K / C),初速度同 hop.wxs 的冲量。
// 减少动态效果:不起跳、各部件留在静止位(同 hop.wxs)。代码按包体棘轮写得紧(注释不计入 est)。
const REST = 'translate3d(0,0,0) rotate(0deg) scale(1,1)';
const PARTS = ['bob', 'tail', 'eyes', 'ear', 'pend', 'hand-h', 'hand-m', 'needle', 'eq0', 'eq1', 'eq2', 'eq3', 'eq4'];

/** 某个部件在 t 秒的 transform;st = { kind, happy, rm, needle(电表有指针层) }。公式逐条同 hop.wxs */
function partTf(part, t, st) {
  'worklet';
  const d = (v) => Math.round(v * 1000) / 1000;
  const P = Math.PI;
  const rot = (v) => 'rotate(' + d(v) + 'deg)';
  const k = st.kind;
  const h = st.happy;
  if (st.rm) return REST;
  if (part === 'bob') {
    if (!k || h || k === 'cat' || k === 'clock' || (k === 'meter' && st.needle)) return REST;
    const ph = 2 * P * t / 3.2;
    const q = (1 - Math.cos(ph)) / 2; // idle 3.2s 上浮 3px + ±1.5° 点头
    return 'translate3d(0,' + d(-3 * q) + 'px,0) rotate(' + d(Math.sin(ph) * 1.5) + 'deg) scale(1,' + d(1 + 0.01 * q) + ')';
  }
  if (k === 'cat') {
    let u;
    if (part === 'tail') return rot(-7 * (1 - Math.cos(2 * P * t / 2.4)));
    if (part === 'eyes') { u = (t % 4.6) / 4.6; return 'scaleY(' + d(u < 0.93 ? 1 : u < 0.95 ? 1 - (u - 0.93) / 0.02 * 0.9 : 0.1 + (u - 0.95) / 0.05 * 0.9) + ')'; }
    if (part === 'ear') { u = (t % 5) / 5; return rot(u < 0.9 ? 0 : u < 0.93 ? (u - 0.9) / 0.03 * 12 : 12 - (u - 0.93) / 0.07 * 12); }
  } else if (k === 'clock') {
    if (part === 'pend') return rot(-14 * Math.cos(P * t / 1.6));
    if (part === 'hand-h') return rot((t % 90) / 90 * 360);
    if (part === 'hand-m') { const T = h ? 1.4 : 12; return rot((t % T) / T * 360); }
  } else if (k === 'meter') {
    if (part === 'needle') return rot(-5 - 35 * Math.cos(P * t / (h ? 0.25 : 2.6)));
    if (h && part[1] === 'q') { const dl = [0, 0.06, 0.12, 0.03, 0][+part[2]]; return 'scaleY(' + d(t < dl ? 1 : 0.95 - 0.65 * Math.cos(P * (t - dl) / 0.2)) + ')'; }
  }
  return REST;
}

/** 第 n 连戳的冲量(同 hop.wxs run):vy px/s、vs、vr deg/s */
function pokeImpulse(key) {
  const n = (key % 8) || 1;
  const sd = Math.floor(key / 8) % 2 ? 1 : -1;
  return n < 2 ? { vy: -520, vs: -1.6, vr: 0 } : n < 3 ? { vy: -640, vs: -1.2, vr: sd * 260 } : n < 5 ? { vy: -300, vs: 0, vr: sd * 520 } : { vy: -200, vs: 0, vr: 0 };
}

/** 组件 attached 时调一次;不是 Skyline 返回 null(组件照旧走 hop.wxs) */
function create(c) {
  const w = typeof wx !== 'undefined' && wx.worklet;
  if (!c || c.renderer !== 'skyline' || !w || !c.applyAnimatedStyle) return null;
  const S = w.shared;
  return { w, t: S(0), st: S({ kind: '', happy: false, rm: false, needle: false }), y: S(0), s: S(1), r: S(0), ids: {} };
}

/** 节点(wx:if 挂上 / 换层)之后重绑 updater;状态变化只改共享变量 */
function bind(c, h) {
  if (!h) return;
  for (const sel in h.ids) try { c.clearAnimatedStyle(sel, h.ids[sel]); } catch (e) { /* 节点已拆 */ }
  h.ids = {};
  const { t, st, y, s, r } = h;
  const on = (sel, fn) => c.applyAnimatedStyle(sel, fn, { immediate: true }, (res) => { (h.ids[sel] = h.ids[sel] || []).push(res.styleId); });
  on('.cpn__actor', () => {
    'worklet';
    const f = (v, n) => Math.round(v * n) / n;
    return { transform: 'translate3d(0,' + f(y.value, 10) + 'px,0) rotate(' + f(r.value, 10) + 'deg) scale(' + f(2 - s.value, 1000) + ',' + f(s.value, 1000) + ')' };
  });
  PARTS.forEach((p) => on(p === 'bob' ? '.cpn__bob' : '.cpn__piv--' + p, () => { 'worklet'; return { transform: partTf(p, t.value, st.value) }; }));
}

function setState(h, next) { if (h) h.st.value = Object.assign({}, h.st.value, next); }

function startIdle(h) {
  if (!h || h.on) return;
  h.on = 1;
  h.t.value = 0;
  h.t.value = h.w.repeat(h.w.timing(3600, { duration: 3600000, easing: h.w.Easing.linear }), -1, false);
}

function stopIdle(h) {
  if (!h || !h.on) return;
  h.on = 0;
  try { h.w.cancelAnimation(h.t); } catch (e) { /* 已停 */ }
}

function poke(h, key) {
  if (!h || h.st.value.rm) return;
  const i = pokeImpulse(key);
  const sp = (to, v) => h.w.spring(to, { stiffness: 300, damping: 20, mass: 1, velocity: v });
  h.y.value = sp(0, i.vy);
  h.s.value = sp(1, i.vs);
  h.r.value = sp(0, i.vr);
}

module.exports = { create, bind, setState, startIdle, stopIdle, poke, partTf, pokeImpulse, REST };
