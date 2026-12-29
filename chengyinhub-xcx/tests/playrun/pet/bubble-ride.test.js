#!/usr/bin/env node
'use strict';
// node tests/playrun/pet/bubble-ride.test.js   做题时的气泡照网页：0.2 秒淡进、0.2 秒淡出，跟着宠物一起滑。真的 run-pet/index.js，假的画布和 wx
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), R = path.join(__dirname, '../../../pages/playrun/components/');
let T = 0, D = null, id = 0; const frames = new Map(), next = [], base = Date.now(); Date.now = () => base + T;
const im = () => { let s = ''; const o = { width: 1920, height: 508 }; Object.defineProperty(o, 'src', { get: () => s, set(v) { s = v; if (v) next.push(() => o.onload && o.onload()); } }); return o; };
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const cv = () => ({ getContext: () => ctx, createImage: im, requestAnimationFrame: (f) => { frames.set(++id, f); return id; }, cancelAnimationFrame: (i) => frames.delete(i) });
{ const real = setTimeout; global.setTimeout = (f, ms, ...a) => (ms === 60 ? (frames.set(++id, f), id) : real(f, ms, ...a)); }   // 站着不动时歇的那 60 毫秒（index.js 的 NAP）也归这只假钟
global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), getAppBaseInfo: () => ({ fontSizeSetting: 16 }), createOffscreenCanvas: cv, nextTick: (f) => next.push(f) }; global.Behavior = (d) => d; global.Component = (d) => { D = d; };
require(R + 'run-pet/index.js'); const { read } = require(R + '../core/lines.js');   // 说多久照字数（pack-7），不再是死的 2.2 秒
const flush = async () => { while (next.length) next.shift()(); for (let i = 0; i < 4; i += 1) await null; };
async function make(x, rect = { width: 390, height: 844 }) {
  const c = Object.create(D.methods), log = []; c.data = { ...D.data, show: true, mode: 'quiz', pet: 'peng', look: 'paper', pal: 'default', data: {}, reduced: false, ...x }; c.setData = (d) => { Object.assign(c.data, d); log.push([T, { ...c.data }]); };
  c.fireAct = c.fireFeel = c.fireDone = () => {}; const node = cv(); c.createSelectorQuery = () => { const q = { select: () => q, boundingClientRect: () => q, node: () => q, exec: (f) => f([rect, { node }]) }; return q; };
  const go = async (ms, each) => { for (let t = 0; t < ms; t += 16) { T += 16; const l = [...frames.values()]; frames.clear(); l.forEach((f) => f(T)); await flush(); if (each) each(); } };
  D.lifetimes.attached.call(c); await flush(); await go(200); log.length = 0; return { c, d: c.data, log, go };
}
const pos = (s) => (/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(s) || []).slice(1).map(Number), pace = (s) => (/transition:(.*)$/.exec(s) || [])[1];
const KINDS = ['choice', 'dot', 'image', 'spell', 'order', 'match', 'sorting'], AREA = { w: 390, h: 844, top: 180, bottom: 800 }, BOX = { low: 700, floor: 806, top: 311, h: 92, n: 4, sag: 21, bottom: 700, H: 844 };
(async () => {
  // 全屏题的按钮按窗口排版，宠物初测到过渡中的矮框时也要和按钮用同一坐标系。
  const info = wx.getWindowInfo;
  wx.getWindowInfo = () => ({ windowWidth: 366, windowHeight: 814, pixelRatio: 2 });
  const seat = require(R + 'q-shell/layout.js').buddy({ w: 366, h: 814, goTop: 730 }, true);
  for (const action of ['good', 'bad']) {
    const { c, d, go } = await make({ storyCard: true }, { width: 366, height: 130 });
    c[action]({ ...seat, line: '试一试', wait: 0, slide: { up: 0, x: 300 } });
    await go(1100);
    const [x, y] = pos(d.move);
    assert.ok(y > 680 && y + 14 * seat.by < 730, action + ' 脚底 ' + y);
    assert.ok(d.line && Math.abs(366 - parseFloat(d.say.split(':')[1]) - (x - 75 * seat.by)) < 1, action + ' 气泡应指向宠物');
    c.gone();
  }
  wx.getWindowInfo = info;
  for (const k of KINDS) {
    const q = require(`${R}q-${k}/pet.js`), a = { nth: 1, hp: 4, line: '好像差了一笔。', wait: 0, ...(q.slide ? { slide: q.slide } : {}), ...(q.bub ? { bub: q.bub } : {}), ...(q.spot ? q.spot(AREA, BOX) : {}) }, { c, d, log, go } = await make(); c.bad(a);
    let on = 0, off = 0, bye = 0; const t0 = T; await go(read(a.line) + 1200, () => { if (!on && d.line && !d.pre) on = T; if (!bye && /is-bye/.test(d.tail)) bye = T; if (bye && !off && !d.line) off = T; });
    const from = log.find((x) => x[1].line), to = log.find((x) => x[0] > t0 && /transition:transform/.test(x[1].ride)), pet = log.find((x) => /transition:transform/.test(x[1].move)); assert.ok(from && to && pet, k);
    assert.ok(from[1].pre, `${k} 一出来就是满的，没有淡进`); const g = pos(from[1].ride), a0 = pos(from[1].move), a1 = pos(pet[1].move);
    assert.ok(Math.abs(g[0] - (a0[0] - a1[0])) < 0.02 && Math.abs(g[1] - (a0[1] - a1[1])) < 0.02, `${k} 气泡和宠物不是从同一处滑来 ${g}`); assert.ok(Math.hypot(...g) > 40, `${k} 没滑`);
    assert.deepEqual(pos(to[1].ride), [0, 0]); assert.equal(pace(to[1].ride), pace(pet[1].move), `${k} 快慢不一样`); assert.ok(Math.abs(to[0] - pet[0]) <= 16 && Math.abs(on - pet[0]) <= 16, `${k} 不是同一刻动身`);
    assert.ok(bye && off - bye >= 184 && off - bye <= 232, `${k} 淡出 ${off - bye} 毫秒`); assert.ok(Math.abs(bye - from[0] - read(a.line)) <= 34, `${k} 说了 ${bye - from[0]}`);
  }
  { const { c, d, go } = await make({ reduced: true }); c.bad({ nth: 1, hp: 4, line: '甲', wait: 0 }); await go(50); assert.ok(d.line && !d.pre && !d.ride); let bye = 0; await go(read('甲') + 400, () => { if (/is-bye/.test(d.tail)) bye = 1; }); assert.deepEqual([d.line, bye], ['', 0], '减弱动态不淡不滑'); }
  { const { c, d, go } = await make(); c.bad({ nth: 1, hp: 4, line: '甲', wait: 0 }); await go(600); c.gone(); assert.equal(d.line, '', '题关了要马上收干净'); c.bad({ nth: 1, hp: 4, line: '乙', wait: 0 }); await go(300); assert.equal(d.line, '乙'); await go(read('乙') - 150); assert.ok(/is-bye/.test(d.tail)); c.gone(); assert.equal(d.line, ''); await go(400); assert.equal(d.line, ''); }
  { const { c, d, go } = await make(); c.bad({ nth: 1, hp: 4, line: '甲', wait: 0 }); await go(300); c.good({ first: true, line: '乙' }); let bad = 0; await go(2700, () => { if (d.line === '乙' && d.ride) bad = 1; }); assert.equal(d.line, '乙'); assert.equal(bad, 0, '答对的气泡不带滑'); }
  { const { c, d, log, go } = await make({ mode: 'corner' }); c.say('痒！', { ms: 500 }); await go(900); assert.ok(log.every((x) => !x[1].ride), '故事角落不滑'); assert.equal(d.line, ''); }
  const css = fs.readFileSync(R + 'run-pet/index.wxss', 'utf8'); assert.match(css, /\.rp__say \{[^}]*transition: opacity \.2s ease, transform \.28s var\(--cy-ease-bubble\)/); assert.match(css, /\.rp__ride \{[^}]*pointer-events: none/);
  console.log('全过：七种题淡进、淡出、跟滑；减弱动态、关题、答对、故事角落'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
