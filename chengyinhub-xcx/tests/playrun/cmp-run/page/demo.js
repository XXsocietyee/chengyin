'use strict';
// 判错那一刻的整页：真的外壳和题，外面再套真的掉心那一层。window.HOST：
//   stage 套真的 run-stage：开一局、打开第三站的题，交上去、判错、重读都走它自己的请求和事件。
//   feel  只套真的 run-feel：题发 feel wrong 的那一刻给它一颗心，动效全开。
const { open, KITS } = require('../../m5-0/stage.js');
const src = require('../src.gen.js');
// 样式直接塞进网页，没有人换算 rpx；不换算，run-stage 和 run-feel 的抖（写的是 rpx）整段作废，图上就少抖一份
Object.keys(src).forEach((k) => { if (src[k].wxss) src[k].wxss = src[k].wxss.replace(/(-?\d*\.?\d+)rpx\b/g, (m, n) => `${Math.round(n * window.innerWidth / 750 * 1000) / 1000}px`); });
// run-stage 让题面用的是组件自己的 animate（engine/dim.js 的 web 那一支）；假小程序没有这个接口，照基础库的样子补上：演完停在最后一格，clearAnimation 才还原
const { Inst } = require('../../m5-0/wx.js'), mine = (i, sel) => [...i._els.values()].filter((e) => e && e.classList && e.classList.contains(sel.slice(1)));
Inst.prototype.animate = function (sel, frames, ms, cb) { mine(this, sel).forEach((e) => { const a = e.animate(frames.map(({ ease, ...f }) => Object.assign(f, { easing: ease || 'linear' })), { duration: ms, fill: 'forwards' }); (e._am = e._am || []).push(a); a.onfinish = () => cb && cb(); }); };
Inst.prototype.clearAnimation = function (sel) { mine(this, sel).forEach((e) => { (e._am || []).forEach((a) => a.cancel()); e._am = []; }); };
const C = 'pages/playrun/components/', clone = (v) => JSON.parse(JSON.stringify(v));
const ORDER = 3;

async function stage(env, o) {
  const wait = window._wait || window.setTimeout.bind(window), beat = () => new Promise((r) => { wait(r, 0); });
  window.EV = []; window.WRONG = 0;
  const P = open(env, Object.assign({ src, host(w, p, box) {
    p.st.run.stat.hp = window.CMP.hp || 5;   // 答错之前几颗，和网页一样
    Object.assign(window.wx, { onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {}, getStorageSync: (k) => (k === 'play_reduced_motion' ? !!env.reduced : ''), setStorageSync() {} });
    let ver = 1, held = null; const base = { sessionId: 's1', phase: 'PLAY', pet: 'peng', zero: [], canRoll: null, heals: { hp: 0, sta: 0 }, deeds: [], items: [], swaps: 0, echo: [], say: {}, side: null, place: { quiet: [ORDER], noBall: [] }, road: { now: ORDER, over: false, done: [1, 2] } };
    const full = () => clone(Object.assign({}, base, p.st.run, { stateVersion: ver, zero: p.st.run.stat.hp > 0 ? [] : ['hp'] })), ok = () => ({ code: 200, data: full() });
    const send = (url, method, data) => { if (!/check$/.test(url)) return Promise.resolve(ok()); return new Promise((r) => { held = r; p.acts.push({ type: 'check', payload: { stop: data.stop, payload: JSON.parse(data.payload) } }); }); };
    const page = (e) => { const m = e.detail; if (m.type === 'kitaction') p.acts.push({ type: 'kitaction', payload: m.payload }); };
    const s = w.mount(C + 'run-stage', { look: env.look, pal: env.pal, pet: env.pet }, { page }, box); p.stage = s;
    // 记下 run-stage 什么时候做了什么：题说「错」、掉心那一件放行、演完
    let last; const set = s.setData, say = (t) => window.EV.push([t, env.clock.now()]), heard = s.onFeel;
    s.setData = (d, cb) => { if (d && d.d) { const f = d.d['run-feel'], e = f && f.event, now = f ? (e ? `放行 ${e.type} ${e.from}→${e.to}` : 'run-feel 空着') : 'run-feel 不在'; if (now !== last) say(last = now); if (d.d['run-ball'] && !p.ball) { p.ball = 1; say('恢复球来了'); } } set.call(s, d, cb); };
    s.onFeel = (e) => { if (e.detail.name === 'wrong' && e.currentTarget.dataset.part === 'q-shell') { say('题演出错'); window.WRONG = 1; } heard(e); };
    p.go = () => { s.start({ send, topicId: 4, activityId: 1, sessionId: 's1' }); };
    p.ask = () => s.tell('question', { stop: ORDER, kit: p.kit, from: o.from, hintOn: true, hints: [] });
    p.back = (run) => { ver += 1; const r = held; held = null; if (r) r(ok()); else { s.tell('question-update', { kit: p.kit }); s.tell('stopped'); } return run; };
    return null;
  } }, o));
  // 服务器：判、扣一颗心，整份回给 run-stage；它自己发现少了一颗，自己掉
  const put0 = P.put; P.put = () => {}; void put0;
  P.judge = () => { const a = P.acts[P.acts.length - 1]; if (!a) return; const q = KITS[o.name], F = require('../../m5-0/kits.js'), hurt = () => { P.st.run = Object.assign({}, P.st.run, { stat: Object.assign({}, P.st.run.stat, { hp: P.st.run.stat.hp - 1 }) }); };
    if (a.type === 'check') { P.st = F.check(P.st, a.payload.payload, o.answer || q.answer); const j = P.st.run.judges[ORDER]; if (j.result === 'wrong') { hurt(); j.text = q.no; if (window.CMP.peek) j.peek = window.CMP.peek; } } else { P.kit = F.whole(o.name, P.kit, a.payload.detail || a.payload, o.answer); if (P.kit.passed === false || P.kit.solved === false) hurt(); }
    window.EV.push(['服务器回话 ' + a.type, env.clock.now()]); P.back(); };
  P.go(); for (let i = 0; i < 8; i++) await beat(); P.ask(); for (let i = 0; i < 4; i++) await beat();
  P.s = P.stage.selectComponent('#q-shell'); if (!P.s) throw new Error('run-stage 没把题打开：' + JSON.stringify(P.stage._v)); return P;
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
['spell', 'sorting', 'order'].forEach((k) => { scenes['walk-' + k] = { at: [0], mount: (env) => { const o = Object.assign({ name: k, entry: true, walk: true, word: k === 'order' ? '末班船' : '', from: window.CMP.from }, window.CMP.kit); return window.HOST === 'stage' ? stage(env, o) : feel(env, o); } }; });
module.exports = { scenes };
