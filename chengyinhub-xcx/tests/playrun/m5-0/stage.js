'use strict';
// 浏览器里把真的 q-shell 跑起来（截图和 demo.js 用）。时间走 env.clock。
const W = require('./wx.js');
const SRC = require('./src.gen.js');
const { KITS, clone, whole, run, check } = require('./kits.js');
const SH = 'pages/playrun/components/q-shell';
const TELL = { choice: ['十七号的窗户，正对着这间屋子。', '那边亮着一盏灯。'], 'choice-dot': ['对岸那盏灯灭了一下，又亮了。', '她看见这边了。'], image: ['架子上的东西都挂着签。', '只有最里头那一件，没有。'], spell: ['登记簿上有它。', '捡到的地方那一栏，有两个字叫水洇开了。'], order: ['你插上电，声音清楚了一点。', '带子断过，接的时候乱了。'], match: ['来问过的人，簿子上都记着他们说的话，', '却没写丢的是什么。'], sorting: ['阁楼上有一只箱子，装着剩下的东西。', '她的地址应该就在里面。'], story: ['天快亮了。'] };
const from = (k, w) => (TELL[k] || TELL.choice).reduce((o, s) => { const per = Math.floor((w - 56) / 18); for (let i = 0; i < s.length; i += per) o.push(s.slice(i, i + per)); return o; }, []).map((text, i) => ({ text, x: 28, y: 430 + i * 34, z: 18, w: w - 56, h: 34, lh: 34 }));
const CSS = 'mp-view,mp-scroll,mp-host{display:block}mp-scroll{overflow:auto;scrollbar-width:none}:where(#phone *){box-sizing:content-box}#phone.still-css *{transition:none!important;animation:none!important}';

// 小程序的样式只管自己的组件，浏览器里靠记号隔开
const scope = (css, d) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{/g, (m, sel) => (sel.includes('@') || !sel.includes('.') ? m : sel.replace(/\.([A-Za-z][\w-]*)/g, `.$1[data-s="${d}"]`) + '{'));

/** 摆一台：o = {name, kit, long, home, img} → 能点、能判。src 换一套组件，host(w, P, box, props) 自己摆外壳（cmp-run 用：外面套真的 run-stage 或 run-feel） */
function open(env, o) {
  const src = o.src || SRC, q = KITS[o.name], root = env.root, take = W.capture(window), files = {}, clk = { now: () => env.clock.now(), after(ms, fn) { let off = false; env.clock.wait(Math.max(0, ms)).then(() => { if (!off) fn(); }); return () => { off = true; }; }, frames: () => { let dead = false; return { now: () => env.clock.now(), raf: (f) => env.clock.raf((t) => { if (!dead) f(t); }), free() { dead = true; } }; } };
  // 等待按帧数，不用 Promise，快进时才准
  clk.after = (ms, fn) => { let off = false; const end = env.clock.now() + Math.max(0, ms), step = () => { if (off) return; if (env.clock.now() >= end - 0.01) fn(); else env.clock.raf(step); }; env.clock.raf(step); return () => { off = true; }; };
  window.wx = { getWindowInfo: () => ({ windowWidth: env.W, windowHeight: env.H, statusBarHeight: (window.CHROME_BOX || {}).bar || (env.H > 700 ? 47 : 20), pixelRatio: env.dpr, screenHeight: env.H, safeArea: { bottom: env.H - (window.CHROME_BOX ? window.CHROME_BOX.safe : env.H > 700 ? 34 : 0) } }), getMenuButtonBoundingClientRect: () => { const t = (window.CHROME_BOX || {}).top || (env.H > 700 ? 51 : 24); return { left: env.W - 94, top: t, bottom: t + 32, right: env.W - 7, width: 87, height: 32 }; }, nextTick: (f) => f() };
  // 真题组件自己用 Date.now、setTimeout 和画布的帧：都改走 env.clock，快进才准。0 毫秒的留给截图工具自己
  const wait = window._wait = window._wait || window.setTimeout.bind(window), offs = {}; let no = 1e6;
  Date.now = () => 1.7e12 + env.clock.now(); window.setTimeout = (fn, ms) => { if (!ms) return wait(fn, 0); no += 1; const id = no; offs[id] = clk.after(ms, () => { delete offs[id]; fn(); }); return id; };
  const stop = window._stop = window._stop || window.clearTimeout.bind(window); window.clearTimeout = (id) => { if (offs[id]) { offs[id](); delete offs[id]; } else stop(id); };
  const CP = HTMLCanvasElement.prototype; CP.requestAnimationFrame = (f) => env.clock.raf(f); CP.cancelAnimationFrame = (id) => env.clock.caf(id); CP.createImage = () => new Image();
  Object.assign(window.wx, { createOffscreenCanvas: (o) => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }), canvasToTempFilePath(o) { try { o.success({ tempFilePath: o.canvas.toDataURL() }); } catch (e) { if (o.fail) o.fail(e); } }, vibrateShort() {} });
  require('../../../utils/nav-safe-area.js').resetWindowCacheForTest(); if (!o.walk) root.classList.add('still-css');
  Object.keys(src.js).forEach((d) => { if (!open[d]) { src.js[d](); open[d] = take(); } files[d] = { dir: d, def: W.flat(open[d]), wxml: W.parse(src[d].wxml), using: src[d].using, wxs: Object.fromEntries(Object.entries(src[d].wxs || {}).map(([k, x]) => [k, W.wxs(x)])) }; });
  const st = document.createElement('style'); st.textContent = CSS + Object.keys(src.js).map((d) => scope(src[d].wxss, d)).join('\n').replace(/(-?\d*\.?\d+)rpx\b/g, (_, n) => `${Math.round(n * env.W / 750 * 1000) / 1000}px`); root.appendChild(st);   // rpx 浏览器不认，不换整条作废
  const pr = root.getBoundingClientRect(), el = (i, sel) => { for (const e of i._els.values()) if (e && e.classList && (sel[0] === '#' ? e._n && e._n.at.id === sel.slice(1) : e.classList.contains(sel.slice(1)))) return e; return null; };
  // 小程序组件自己的 animate(选择器, 关键帧, 毫秒, 回调)：run-stage 用它让题面让开。没有它题面就一直亮着
  const wxAnimate = (i) => {
    const on = {};
    i.animate = (sel, frames, ms, done) => { const e = el(i, sel); if (!e) return; if (on[sel]) on[sel].cancel(); on[sel] = e.animate(frames.map(({ ease, ...f }) => Object.assign(f, { easing: ease || 'linear' })), { duration: ms, fill: 'forwards' }); if (done) clk.after(ms, done); };
    i.clearAnimation = (sel, a, b) => { if (on[sel]) on[sel].cancel(); delete on[sel]; const f = typeof a === 'function' ? a : b; if (f) f(); };
  };
  const w = W.world({ load: (d) => files[d], before(i) { i._qsClock = clk; if (o.host) wxAnimate(i); }, measure(i, sel, t) { const e = el(i, sel); if (!e) return null; const r = e.getBoundingClientRect(); return t === 'rect' ? { left: r.left - pr.left, top: r.top - pr.top, width: r.width, height: r.height } : { node: e, width: r.width, height: r.height }; }, all: (i, sel) => [...i._els.values()].filter((e) => e && e.classList && e.isConnected && e.classList.contains(sel.slice(1))).map((e) => { const r = e.getBoundingClientRect(); return { left: r.left - pr.left, top: r.top - pr.top, width: r.width, height: r.height }; }) });
  const P = { env: w, kit: Object.assign(clone(q.kit), o.word ? { hasWord: true } : {}, o.kit), acts: [], done: null, st: { run: Object.assign(run(4), { words: [] }), stop: 3 }, bad: 0, hints: o.hints || [] }, box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0'; root.appendChild(box);
  const props = () => ({ show: true, look: env.look, pal: env.pal, pet: env.pet, reduced: env.reduced, run: P.st.run, data: { kit: P.kit, stop: P.st.stop, checkFail: P.bad, hintOn: true, hints: P.hints, from: o.entry ? from(o.name, env.W) : [], home: o.home } });
  P.s = o.host ? o.host(w, P, box, props) : w.mount(SH, props(), { act: (e) => { if (e.detail.type === 'kitaction' || e.detail.type === 'check') P.acts.push(e.detail); }, done: (e) => { P.done = e.detail; if (o.home2) { o.home = o.home2; P.s.setProps(props()); } } }, box); P.opt = o; P.put = () => P.s.setProps(props());
  P.set = (kit) => { P.kit = kit; P.s.setProps(props()); }; P.kid = () => P.s.selectComponent('.qs__kid');
  P.answer = (a) => P.s.onAnswer({ detail: { answer: a } });
  const hurt = () => { P.st.run = Object.assign({}, P.st.run, { stat: Object.assign({}, P.st.run.stat, { hp: P.st.run.stat.hp - 1 }) }); };   // 判错扣一颗心
  P.judge = () => { const a = P.acts[P.acts.length - 1]; if (!a) return; if (a.type === 'check') { P.st = check(P.st, a.payload.payload, o.answer || q.answer); const now = P.st.run.judges[P.st.stop]; if (now.result === 'wrong' && now.text == null) now.text = o.no || q.no; /* 真接口判错时带着那句话 */ if (P.st.run.judge.result === 'solved' && o.word) P.st.run.words = [{ stop: 3, text: o.word }]; if (o.word && P.st.run.judge.result === 'wrong') P.st.run.judges[3].peek = { text: o.word, at: Object.fromEntries((o.answer || q.answer || []).map((id, i) => [id, i])) }; if (now.result === 'wrong') hurt(); P.s.setProps(props()); } else P.set(o.name === 'story' ? Object.assign({}, P.kit, { version: P.kit.version + 1, ended: true, title: '', body: '天亮了。', options: [] }) : ((k) => { if (k.passed === false || k.solved === false) hurt(); return k; })(whole(o.name, P.kit, a.payload.detail, o.answer))); };
  P.fail = () => { if (P.acts.length && P.acts[P.acts.length - 1].type === 'check') { P.bad += 1; P.s.setProps(props()); } else P.set({ ...P.kit, failureSeq: P.kit.failureSeq + 1 }); };
  P.tap = (...L) => L.forEach((x) => w.tap(P.kid(), (n) => n.at['aria-label'] === x));
  P.tapAt = (i) => { const hit = w.find(P.kid(), (n) => n.on && n.on.tap && n.at['aria-label'])[i]; if (hit) w.tap(P.kid(), (n) => n === hit.n); };
  P.settle = (d) => P.s.onSettle({ detail: Object.assign({ seq: P.s.data.receipt.seq }, d) });
  P.at = (ms, fn) => clk.after(ms, fn); P.free = () => { P.s.detach(); };
  return P;
}
/** 假的成品图：题组件还没来，画几条合上的字条代替 */
function product(env, lines, w, h) { const c = document.createElement('canvas'), k = 2; c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.scale(k, k); x.fillStyle = env.skin.card; x.fillRect(0, 0, w, h); x.fillStyle = env.skin.ink; x.font = '18px sans-serif'; x.textBaseline = 'middle'; lines.forEach((t, i) => { x.fillText(t, 20, (i + 0.5) * h / lines.length); if (i) x.fillRect(12, i * h / lines.length, w - 24, 0.5); }); return c.toDataURL(); }
module.exports = { open, product, KITS };
