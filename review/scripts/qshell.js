'use strict';
// 复验用的底座：真的外壳（q-shell/index.js + machine.js）加真的八个题组件，在 node 里用假时间跑。
// 用法：QROOT=要验的那份仓库目录 node 某个脚本.js。只读 QROOT，不改它。
// 假的只有：微信接口、画布、宠物（占位）、服务器（判题用合同里的 rules.js，次数按合同第 9 节记）。
const path = require('path');
const ROOT = path.resolve(process.env.QROOT || path.join(__dirname, '../..'));
const XCX = path.join(ROOT, 'chengyinhub-xcx'), T0 = path.join(XCX, 'tests/playrun/m5-0');
const real = { imm: setImmediate, now: Date.now };

/* ---------- 假时间：Date.now、setTimeout、每帧，全走它 ---------- */
const FRAME = Number(process.env.QFRAME) || 16;   // 一帧几毫秒
let now = 1.7e12, seq = 0, Q = [];
const add = (ms, fn, kind) => { const x = { id: (seq += 1), at: now + Math.max(kind === 'raf' ? 16 : 0, Number(ms) || 0), fn, kind }; Q.push(x); return x.id; };
const del = (id) => { Q = Q.filter((x) => x.id !== id); };
Date.now = () => now;
global.setTimeout = (fn, ms, ...a) => add(ms, () => fn(...a), 'timer'); global.clearTimeout = del;
global.setInterval = () => { throw new Error('不该用 setInterval'); }; global.clearInterval = del;
const idle = () => new Promise((r) => real.imm(r));
async function go(ms) {
  const end = now + ms; await idle();
  for (;;) {
    let x = null; for (const y of Q) if (y.at <= end && (!x || y.at < x.at || (y.at === x.at && y.id < x.id))) x = y;
    if (!x) break; Q = Q.filter((y) => y !== x); now = Math.max(now, x.at); x.fn(); await idle();
  }
  now = end; await idle();
}
const errs = []; process.on('unhandledRejection', (e) => errs.push(String((e && e.message) || e)));

/* ---------- 假画布 ---------- */
const cvs = []; const mode = { gl: true, flat: true, node: true, off: true };   // 哪一样拿得到
function ctx2d(cv) {
  let ink = false; const grad = { addColorStop() {} };
  const o = { canvas: cv, font: '10px x', fillText(t) { ink = !!String(t).trim(); }, measureText(t) { const z = Number((/([\d.]+)px/.exec(o.font) || [0, 10])[1]); const w = Array.from(String(t)).length * z; return { width: w, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w, actualBoundingBoxAscent: z * 0.8, actualBoundingBoxDescent: z * 0.2, fontBoundingBoxAscent: z * 0.8, fontBoundingBoxDescent: z * 0.2 }; },
    getImageData(x, y, W, H) { const w = Math.max(1, W | 0), h = Math.max(1, H | 0), d = new Uint8ClampedArray(w * h * 4); if (ink) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((Math.abs(i - w / 2) < w * 0.08 && Math.abs(j - h / 2) < h * 0.36) || (Math.abs(j - h / 2) < h * 0.08 && Math.abs(i - w / 2) < w * 0.36)) d[(j * w + i) * 4 + 3] = 255; return { data: d, width: w, height: h }; },
    createImageData: (W, H) => ({ data: new Uint8ClampedArray(W * H * 4), width: W, height: H }), createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => ({ setTransform() {} }), isPointInPath: () => false, getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) };
  const nop = () => {}; return new Proxy(o, { get: (t, k) => (k in t ? t[k] : nop) });
}
const glx = () => { const nop = () => {}; return new Proxy({ getShaderParameter: () => true, getProgramParameter: () => true, getAttribLocation: () => 0, getActiveUniform: () => ({ name: 'u', type: 1, size: 1 }), getActiveAttrib: () => ({ name: 'a', type: 1, size: 1 }), getUniformLocation: () => ({}), checkFramebufferStatus: () => 1, getError: () => 0, getParameter: () => 4096, getExtension: () => ({}), getShaderInfoLog: () => '', getProgramInfoLog: () => '' }, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^[A-Z0-9_]+$/.test(k) ? 1 : /^create/.test(String(k)) ? () => ({}) : nop) }); };
function canvas(w, h, off) {
  const cv = { width: w, height: h, off: !!off, raf: 0 }; let c2 = null, cg = null;
  cv.getContext = (t) => (t === '2d' ? ((off ? mode.off : mode.flat) ? (c2 = c2 || ctx2d(cv)) : null) : mode.gl ? (cg = cg || glx()) : null);
  cv.requestAnimationFrame = (f) => add(FRAME, () => f(now), 'raf'); cv.cancelAnimationFrame = del;
  cv.createImage = () => { const im = { width: 300, height: 400 }; if (canvas.hook) canvas.hook(im); else Object.defineProperty(im, 'src', { set() { add(20, () => im.onload && im.onload(), 'timer'); } }); return im; };
  cv.toDataURL = () => 'data:,'; cvs.push(cv); return cv;
}
global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, statusBarHeight: 47, pixelRatio: Number(process.env.QDPR) || 1, screenHeight: 844, safeArea: { bottom: 810 } }), getMenuButtonBoundingClientRect: () => ({ left: 296, top: 51, bottom: 83, right: 383, width: 87, height: 32 }), vibrateShort() {}, getStorageSync: () => '', setStorageSync() {}, nextTick: (f) => f(),
  createOffscreenCanvas: (o) => canvas(o.width, o.height, true), canvasToTempFilePath: (o) => add(10, () => o.success({ tempFilePath: 'tmp://x.png' }), 'timer'), setNavigationBarColor() {} };

if (process.env.QFAST) {   // 批量跑：选字的二维画面不真的一格格算，手、判定、时间都照旧
  const id = path.join(XCX, 'pages/playrun/components/q-spell/mat.js'), m = require(id), o = m.Mat; m.Mat = (...a) => { const me = o(...a); if (me && me.draw && !(a[0] && a[0].gl)) me.draw = () => { me.dirty = false; }; return me; };
}
const { load } = require(path.join(T0, 'load.js')), { world } = require(path.join(T0, 'wx.js')), K = require(path.join(T0, 'kits.js'));
const R = require(path.join(ROOT, 'contract/dice-run/rules.js'));
const C = require(path.join(XCX, 'pages/playrun/components/q-shell/contract.js'));
const SH = 'pages/playrun/components/q-shell', clone = K.clone;
const EMPTY = { match: () => ({ pairs: [] }), sorting: () => ({ placement: {}, cats: {} }), order: () => ({ order: [] }), spell: () => ({ text: '' }) };

/**
 * 一页。o = { name 题, look, how: 'dice' 掷骰的局 | 'plain' 普通主题、有逐项判 | 'whole' 普通主题、老后端整份交, side 支线, kit 改题, reduced, word 大词 }
 * 服务器：P.net = [每次怎么回]，'ok' 过 delay 毫秒回 | 'cut' 没送到，delay 后报断网 | 'lost' 送到也判了，回应丢了（报没交上）| {late: 毫秒} 过那么久才回（8 秒先报慢）。用完就都是 ok
 */
let pages = 0;
function page(o) {
  const q = K.KITS[o.name], P = { o, q, got: [], done: [], bad: 0, net: [], delay: o.delay == null ? 60 : o.delay, posts: [], judged: 0, wrongs: 0, hp: 5, tries: 0, hints: [], open: true };
  P.kit = o.raw ? clone(o.raw) : Object.assign(clone(q.kit), clone(o.kit || {}));   // raw：整份 kit 换掉（指认、键盘题）
  if (P.kit.sessionId != null) P.kit.sessionId = `t${pages += 1}`;   // 每页一局：外壳按题记着「做到哪」，整个进程共用，不换号会串
  const srv = { judges: {}, kit: clone(P.kit) }, at = o.how === 'plain' ? 'n1' : o.side ? 0 : 3; P.srv = srv; P.at = at; P.answer = o.answer || q.answer; P.key = o.key || q.key;
  P.run = o.how === 'whole' ? null : { v: 1, enabled: o.how === 'dice', stat: { hp: 5, sta: 8, luck: 2 }, judges: {}, words: [] };
  if (o.judge && P.run) { srv.judges[at] = clone(o.judge); P.run.judges = shown(srv.judges); }
  const env = world({ load: (d) => load(/\/run-pet$/.test(d) ? SH + '/pet-ph' : d), measure: (i, sel, t) => { if (t === 'fields') { if (!mode.node) return null; const m = (i._cv = i._cv || {}); const k = sel + JSON.stringify([i.data.gl, i.data.webgl, i.data.flat]); const cv = (m[k] = m[k] || canvas(300, 150)); cv.width = 300; return { node: cv, width: 390, height: 600 }; } return { left: 0, top: 0, width: 334, height: sel === '.qs__stem' ? o.stem || 64 : 90 }; } });
  P.env = env;
  const props = () => ({ show: P.open, look: o.look || q.look, pal: 'default', pet: 'peng', run: P.run, reduced: !!o.reduced, data: { kit: P.kit, stop: o.how === 'plain' || o.how === 'whole' ? undefined : at, node: o.how === 'plain' ? 'n1' : undefined, checkFail: P.bad, checkErr: P.err || null, checkWait: P.wait || 0, hintOn: true, hints: P.hints, from: o.from || [] } });
  P.put = () => { P.s.setProps(props()); };
  const isStory = o.name === 'story';
  function judge(m) {                      // 服务器收到一次
    if (m.type === 'check') {
      const kind = C.kindOf(P.kit, o.look || q.look), j = srv.judges[at] || { [o.how === 'plain' ? 'nodeId' : 'stop']: at, kind, seq: 0, done: EMPTY[kind]() };
      if (m.seq < j.seq || j.result === 'solved') { P.again = (P.again || 0) + 1; return () => { P.run = Object.assign({}, P.run, { judges: shown(srv.judges) }); }; }
      if (m.payload.again) { srv.judges[at] = Object.assign(clone(j), { seq: j.seq + 1, result: '', bad: [], done: EMPTY[kind]() }); const snap = shown(srv.judges); return () => { P.run = Object.assign({}, P.run, { judges: snap }); }; }   // 重新来过，照 rules.js 的 plainCheck
      let v; try { v = R.JUDGE[kind](P.answer, j.done, Object.assign({ word: o.word }, m.payload)); } catch (e) { P.refused = (P.refused || 0) + 1; return () => { P.bad += 1; }; }
      const n = Object.assign(clone(j), { seq: j.seq + 1, bad: v.bad, result: v.bad.length ? 'wrong' : v.solved ? 'solved' : 'step' }); if (v.peek) n.peek = v.peek; else delete n.peek; n.text = v.bad.length ? q.no : v.solved ? q.ok : '';
      srv.judges[at] = n; P.judged += 1; if (v.bad.length) { P.wrongs += 1; P.hp -= 1; } const snap = shown(srv.judges); return () => { if ((P.run.judges[at] || { seq: 0 }).seq < snap[at].seq) P.run = Object.assign({}, P.run, { judges: snap }); };
    }
    P.judged += 1; let k = srv.kit;
    if (o.serve) k = o.serve(k, m.detail, P);   // 自己判：回新的 kit
    else if (isStory) k = Object.assign({}, k, { version: k.version + 1, ended: true, title: '结局', body: '天亮了。', options: [] });
    else if (o.set) { const got = m.detail.optionIds || [m.detail.optionId], ok = got.slice().sort().join() === o.set.slice().sort().join(); k = Object.assign({}, k, { version: k.version + 1, attempts: k.attempts + 1, passed: ok, lastOptionId: got[0], lastOptionIds: got, feedback: ok ? q.ok : q.no }); if (!ok) { P.wrongs += 1; P.hp -= 1; } }   // 多选、证据表：o.set 是对的那几个 id
    else { k = K.whole(o.name, k, m.detail, P.answer); if (P.key && P.key !== q.key) { const ok = m.detail.optionId === P.key.id; k = Object.assign({}, srv.kit, { version: srv.kit.version + 1, attempts: srv.kit.attempts + 1, passed: ok, lastOptionId: m.detail.optionId, feedback: ok ? q.ok : q.no }); } if (!(k.passed || k.solved)) { P.wrongs += 1; P.hp -= 1; } }
    srv.kit = k; const snap = clone(k); return () => { P.kit = Object.assign({}, snap, { failureSeq: P.kit.failureSeq }); };
  }
  const later = (ms, fn) => add(ms, () => { if (!P.dead) { fn(); P.put(); } }, 'net');
  P.act = (d) => {
    P.got.push(Object.assign({ t: now }, d)); if (d.type === 'fallback' && o.leave !== false) { P.fell = true; P.open = false; add(0, () => { if (!P.dead) P.put(); }, 'net'); return; }
    if (['check', 'kitaction', 'side'].indexOf(d.type) < 0) return;
    const m = d.type === 'check' ? { type: 'check', payload: d.payload.payload, seq: ((P.run.judges || {})[at] || { seq: 0 }).seq } : { type: 'kit', detail: d.type === 'side' ? d.payload : d.payload.detail };
    const n = P.net.shift() || 'ok', fail = () => { P.err = n.err || {}; P.wait = n.wait || 0; if (m.type === 'check') P.bad += 1; else P.kit = Object.assign({}, P.kit, { failureSeq: P.kit.failureSeq + 1 }); };
    P.posts.push(Object.assign({ at: now, n }, m));
    if (n === 'cut' || n.err) later(P.delay, fail);
    else if (n === 'hang') { /* 一直没下文 */ } else if (n === 'lost') { judge(m); later(P.delay, fail); } else if (n.late) { later(8000, fail); later(n.late, () => judge(m)()); } else later(P.delay, () => judge(m)());
  };
  P.mount = () => { P.s = env.mount(SH, props(), { act: (e) => P.act(e.detail), done: (e) => { P.done.push(e.detail); }, feel() {} }); };
  P.mount(); P.kid = () => P.s.selectComponent('.qs__kid'); P.ph = () => P.s._m.view().ph; P.go = go; P.t = () => now;
  P.names = () => { const k = P.kid(); return k ? env.find(k, (n) => n.on && n.on.tap).map((h) => h.n.at['aria-label'] || env.text(h.n)) : []; };
  /** 读屏那样点一下：只来 tap */
  P.press = (test, inst) => { const i = inst || P.kid(); if (!i) return false; env.flush(); const h = env.find(i, (n) => n.on && n.on.tap && test(n.at['aria-label'] || env.text(n), n))[0]; if (!h) return false; i[h.n.on.tap.fn]({ type: 'tap', detail: {}, currentTarget: { dataset: h.n.data || {} } }); return true; };
  /** 停在半路时玩家自己接着捋（读屏的「从头捋到尾」） */
  P.stroke = () => P.press((s) => s === '从头捋到尾');
  P.close = async () => { P.open = false; P.put(); await go(700); };
  P.kill = () => { P.dead = true; P.s.detach(); };
  P.count = (t) => P.got.filter((x) => x.type === t).length;
  return P;
}
// 下发的样子：分类只给 placement，不给做完了哪几类（rules.js 的 shown）
function shown(all) { const r = clone(all); Object.keys(r).forEach((k) => { if (r[k].kind === 'sorting') r[k].done = { placement: r[k].done.placement }; }); return r; }
const left = () => Q.filter((x) => x.kind !== 'net');
const reset = () => { Q = []; cvs.length = 0; Object.assign(mode, { gl: true, flat: true, node: true, off: true }); errs.length = 0; };

/* ---------- 手：一次把答案摆成 ans 并交出去 ---------- */
const head = (t) => (s) => s.replace(/^(就选它|写完)，/, '').indexOf(t) === 0 || s.indexOf(t) >= 0;
const HAND = {
  choice: async (P, i) => { P.press((s, n) => n.on.tap.fn === 'onPick' && n.data.i === i); },
  'choice-dot': async (P, i) => { const t = P.kit.options[i].t; P.press(head(t)); P.env.flush(); await idle(); P.press((s) => s.indexOf('就选它') === 0 && s.indexOf(t) > 0); },
  image: async (P, i) => { P.press((s, n) => n.data.i === i); },
  story: async (P, i) => { const t = P.kit.options[i].t; const f = (s) => s.indexOf(t) >= 0; P.press(f); await idle(); P.press(f); },
  spell: async (P, word) => {
    const pl = P.kid() && P.kid().play; if (!pl) return; const has = () => pl.model.vs.map((v) => (v.tile ? v.tile.t : v.srv));
    has().forEach((c, i) => { if (c && c !== word[i]) P.press((s) => s.indexOf(c + '，已放上') === 0); }); await idle();
    for (const c of word) if (has().indexOf(c) < 0) { P.press((s) => s.indexOf(c + '，点一下放进') === 0); await idle(); }
    if (pl.snapshot().wet.length < pl.model.vs.length) P.press((s) => /^第 1 个空/.test(s));   // 都摸过的不用再点，它自己会交；再点是拿回来
  },
  order: async (P, ids, run) => {
    const g = P.kid() && P.kid().game; if (!g) return; const m = g.model;
    for (let k = 0; k < ids.length; k += 1) { const now_ = m.order(), at = now_.indexOf(ids[k]); if (at !== k) { P.press((s, n) => n.data.slot === at); await idle(); P.press((s, n) => n.data.slot === k); await idle(); } }
    if (run !== false) P.press((s) => s === '从头捋到尾');
  },
  match: async (P, pairs) => {
    const L = P.kit.left, r = P.kit.right;
    for (const [a, b] of pairs) { P.press((s, n) => n.data.left === false && n.data.i === r.findIndex((x) => x.id === b)); await idle(); P.press((s, n) => n.data.left === true && n.data.i === L.findIndex((x) => x.id === a)); await go(450); }
  },
  /** put = {条: 箱}；这一轮没到的先不管。onlyFlip：只摆不交 */
  sorting: async (P, put, onlyFlip) => {
    const e = P.kid() && P.kid()._e; if (!e) return; const G = () => e.model.G, bins = P.kit.bins.map((b) => b.id), bin = bins[G().round];
    for (let k = 0; k < G().L.rows.length; k += 1) { const r = G().L.rows[k], want = put[r.id] === bin ? 1 : -1; for (let t = 0; t < 3 && r.side !== want; t += 1) { P.press((s, n) => n.data.i === k); await idle(); } }
    if (!onlyFlip) P.press((s) => s === '分开');
  },
};
/** 每种题：对的、错的 */
const ANS = {
  choice: [2, 0], 'choice-dot': [0, 2], image: [2, 0], story: [0, null], spell: ['渡口', '渡头'], hangman: ['渡口', '渡山'], order: [['a1', 'a2', 'a3', 'a4'], ['a2', 'a1', 'a3', 'a4']],
  match: [[['l1', 'r1'], ['l2', 'r2'], ['l3', 'r3'], ['l4', 'r4']], [['l1', 'r2'], ['l2', 'r1'], ['l3', 'r3'], ['l4', 'r4']]], sorting: [{ i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b3' }, { i1: 'b1', i2: 'b1', i3: 'b1', i4: 'b3' }],
};
const handOf = (P) => HAND[P.o.name === 'hangman' ? 'spell' : P.o.name === 'choice' && ['stardust', 'survival'].includes(P.o.look) ? 'choice-dot' : P.o.name === 'choice-dot' && ['paper', 'cyber'].includes(P.o.look) ? 'choice' : P.o.name];
/** 组件自己觉得在等结果吗 */
function waiting(P) {
  const k = P.kid(); if (!k) return false; const n = P.o.name;
  if (k.m && k.m.g && k.m.g.state !== undefined) return ['fall', 'hold'].includes(k.m.g.state);
  if (k.scene) return k.scene.g.busy(); if (k.play) return !!k.play.state().G.wait; if (k.game) return !!k.game.model.g.waiting;
  if (n === 'image' && k.r) return k.r.m.g.ph === 'wait'; if (n === 'match' && k.r) return k.r.m.g.R.some((r) => r.t && r.sent && !r.tv && !r.off && !r.hold); if (k._e) return !!(k._e.model.G.asked && !k._e.model.G.verdict); if (k.m && k.m.z) return !!k.m.z.sent; return false;
}
module.exports = { canvasOf: canvas, page, go, idle, mode, cvs, errs, left, reset, HAND, ANS, handOf, waiting, C, R, K, ROOT, XCX, now: () => now, real };
