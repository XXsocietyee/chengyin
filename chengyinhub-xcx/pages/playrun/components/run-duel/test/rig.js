/* 整台戏搭起来：真的状态机、真的骰子、真的输赢，配假钟、数东西的假显卡和宠物替身。 */
'use strict';
const { createStage } = require('../engine/stage.js'), { relay } = require('../engine/relay.js'), parts = require('../parts.js'), { fakeClock } = require('../../../core/clock.js'), { canvas } = require('../../run-die/test/fake.js'), { ground } = require('./fake/ground.js');
const flush = async () => { for (let i = 0; i < 8; i++) await null; };
/* o: {kind, run, look, pal, reduced, from, W, H, luck, gl:false 没有显卡, pen:false 写不出字, net(type, payload) → {ms, run} | null} */
function rig(o) {
  const W = o.W || 390, H = o.H || 844, base = fakeClock(16), clock = relay(base), cv = o.gl === false ? null : o.canvas || canvas(), pet = ground(W, H), view = {}, sent = [], feel = [], done = [], sets = []; let flat = false;
  const pen = () => ({ getContext: () => (o.pen === false ? null : new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 60 }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) : () => 0), set: (t, k, v) => { t[k] = v; return true; } })) });
  const s = createStage({
    parts, canvas: cv, clock, kind: o.kind, run: o.run, look: o.look || 'stardust', pal: o.pal || 'default', reduced: !!o.reduced, hold: !!o.hold, from: o.from || null, W, H, safe: o.safe || 0, top: o.top === undefined ? 24 : o.top, cap: o.cap, dpr: 2, pet, canvas2d: pen, icons: b => b.k,
    set: q => { sets.push(q); Object.keys(q).forEach(k => { view[k] = q[k]; }); }, feel: n => feel.push([clock.now(), n]), flat: () => { flat = true; }, solid: () => { flat = false; }, done: r => done.push([clock.now(), r]),
    act: (type, payload) => { sent.push([clock.now(), type, payload]); const r = o.net && o.net(type, payload, sent.length); if (r) late.push({ at: clock.now() + (r.ms || 0), r }); }
  });
  const late = [];
  const go = async (ms, step) => { for (let t = 0; t < ms; t += step || 16) { base.adv(step || 16); for (const j of late.splice(0)) if (j.at <= clock.now()) j.r.fail ? s.flow.fail(j.r.fail) : s.flow.receive(j.r.run); else late.push(j); await flush(); } };
  const until = async (st, max) => { for (let t = 0; t < (max || 30000) && ![].concat(st).includes(s.flow.st); t += 16) await go(16); return s.flow.st; };
  s.open(); s.start(); return { s, go, until, clock, base, cv, pet, view, sent, feel, done, sets, W, H, get flat() { return flat; }, free() { s.free(); clock.free(); }, flush, canvas };
}
module.exports = { rig, flush, canvas };
