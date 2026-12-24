'use strict';
// 判错那一刻的整页：真的外壳和题，外面再套真的掉心那一层。window.HOST：
//   stage 套真的 run-stage：开一局、打开第三站的题，交上去、判错、重读都走它自己的请求和事件。
//   feel  只套真的 run-feel：题发 feel wrong 的那一刻给它一颗心，动效全开。
const { open, KITS } = require('../../m5-0/stage.js');
const src = require('../src.gen.js');
const C = 'pages/playrun/components/', clone = (v) => JSON.parse(JSON.stringify(v));
const ORDER = 3;

async function stage(env, o) {
  const wait = window._wait || window.setTimeout.bind(window), beat = () => new Promise((r) => { wait(r, 0); });
  window.EV = [];
  const P = open(env, Object.assign({ src, host(w, p, box) {
    p.st.run.stat.hp = window.CMP.hp || 5;   // 网页从几颗掉，这边一样
    Object.assign(window.wx, { onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {}, getStorageSync: (k) => (k === 'play_reduced_motion' ? !!env.reduced : ''), setStorageSync() {} });
    let ver = 1, held = null; const base = { sessionId: 's1', phase: 'PLAY', pet: 'peng', zero: [], canRoll: null, heals: { hp: 0, sta: 0 }, deeds: [], items: [], swaps: 0, echo: [], say: {}, side: null, place: { quiet: [ORDER], noBall: [] }, road: { now: ORDER, over: false, done: [1, 2] } };
    const full = () => clone(Object.assign({}, base, p.st.run, { stateVersion: ver })), ok = () => ({ code: 200, data: full() });
    const send = (url, method, data) => { if (!/check$/.test(url)) return Promise.resolve(ok()); return new Promise((r) => { held = r; p.acts.push({ type: 'check', payload: { stop: data.stop, payload: JSON.parse(data.payload) } }); }); };
    const page = (e) => { const m = e.detail; if (m.type === 'kitaction') p.acts.push({ type: 'kitaction', payload: m.payload }); };
    const s = w.mount(C + 'run-stage', { look: env.look, pal: env.pal, pet: env.pet }, { page }, box); p.stage = s;
    const set = s.setData; s.setData = (d, cb) => { if (d && d.d) window.EV.push([d.d['run-feel'] ? (d.d['run-feel'].event ? 'run-feel 收到 ' + d.d['run-feel'].event.type : 'run-feel 空着') : 'run-feel 不在', env.clock.now()]); set.call(s, d, cb); };
    const feel = s.onFeel, on = s.onStage; s.onFeel = function (e) { window.EV.push([`${e.currentTarget.dataset.part} 发 ${e.detail.name}`, env.clock.now()]); feel.call(this, e); }; s.onStage = function (e) { window.EV.push([`run-feel 要 ${e.detail.type} ${e.detail.ms}`, env.clock.now()]); on.call(this, e); };
    p.go = () => { s.start({ send, topicId: 4, activityId: 1, sessionId: 's1' }); };
    p.ask = () => s.tell('question', { stop: ORDER, kit: p.kit, from: o.from, hintOn: true, hints: [] });
    p.back = (run) => { ver += 1; const r = held; held = null; if (r) r(ok()); else { s.tell('question-update', { kit: p.kit }); s.tell('stopped'); } return run; };
    return null;
  } }, o));
  // 服务器：判、扣一颗心，整份回给 run-stage；它自己发现少了一颗，自己掉
  const put0 = P.put; P.put = () => {}; void put0;
  P.judge = () => { const a = P.acts[P.acts.length - 1]; if (!a) return; const q = KITS[o.name], F = require('../../m5-0/kits.js'), hurt = () => { P.st.run = Object.assign({}, P.st.run, { stat: Object.assign({}, P.st.run.stat, { hp: P.st.run.stat.hp - 1 }) }); };
    if (a.type === 'check') { P.st = F.check(P.st, a.payload.payload, o.answer || q.answer); const j = P.st.run.judges[ORDER]; if (j.result === 'wrong') { hurt(); if (P.st.run.stat.hp < 1) P.st.run.zero = ['hp']; j.text = q.no; if (window.CMP.peek) j.peek = window.CMP.peek; } } else { P.kit = F.whole(o.name, P.kit, a.payload.detail || a.payload, o.answer); if (P.kit.passed === false || P.kit.solved === false) hurt(); }
    window.EV.push(['judge', env.clock.now()]); P.back(); };
  P.go(); for (let i = 0; i < 8; i++) await beat(); P.ask(); for (let i = 0; i < 4; i++) await beat();
  P.s = P.stage.selectComponent('#q-shell'); if (!P.s) throw new Error('run-stage 没把题打开：' + JSON.stringify(P.stage._v));
  // 组件自己的动画接口（基础库 2.9 起 WebView 有），台子的假组件没有：用浏览器的顶上，run-stage/engine/dim.js 靠它让题面暗下去
  P.s.animate = (sel, L, ms, cb) => { const e = env.root.querySelector(sel); if (!e) return; const a = e.animate(L.map((f) => ({ offset: f.offset, opacity: f.opacity, easing: f.ease })), { duration: ms, fill: 'forwards' }); e._a = a; a.onfinish = cb; };
  P.s.clearAnimation = (sel) => { const e = env.root.querySelector(sel); if (e && e._a) { e._a.cancel(); e._a = null; } };
  return P;
}

function feel(env, o) {
  let f = null; const P = open(env, Object.assign({ src, host(w, p, box, props) {
    p.st.run.stat.hp = 5;
    const on = { act: (e) => { if (e.detail.type === 'kitaction' || e.detail.type === 'check') p.acts.push(e.detail); }, feel: (e) => { if (e.detail.name !== 'wrong') return; const hp = p.st.run.stat.hp; f.setProps({ data: { event: { id: 'h' + hp, type: 'lose', k: 'hp', from: hp + 1, to: hp } } }); } };
    const s = w.mount(C + 'q-shell', props(), on, box), two = document.createElement('div'); two.style.cssText = 'position:absolute;inset:0;pointer-events:none'; box.appendChild(two);
    f = w.mount(C + 'run-feel', { show: true, look: env.look, pal: env.pal, reduced: false, data: {} }, {}, two); return s;
  } }, o));
  return P;
}

const scenes = {};
['spell', 'sorting', 'order', 'match'].forEach((k) => { scenes['walk-' + k] = { at: [0], mount: (env) => { const o = Object.assign({ name: k, entry: true, walk: true, word: k === 'order' ? '末班船' : '', from: window.CMP.from }, window.CMP.kit); return window.HOST === 'stage' ? stage(env, o) : feel(env, o); } }; });
module.exports = { scenes };
