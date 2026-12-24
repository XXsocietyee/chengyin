/* 宠物不出屏：真的地面、真的状态机、真的输赢和递纸条，一格一格量它这一刻画出来的那一格，左右都离屏边 8 像素以上。
   reach.json 是从五只的切图上量的：每个动作每一格往左、往右各伸多远，按画图用的身高算，单位千分之一。 */
'use strict';
const process = require('process'), test = require('node:test'), A = require('node:assert/strict'), REACH = require('./reach.json'), fake = require('./fake/ground.js'), old = fake.ground;
const { createScene } = require('../../run-ground/scene.js'), { createSheets } = require('../../run-pet/sheets.js'), { sizeOf } = require('../../run-pet/pets.js'), EDGE = 8;
const ctx = () => new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' || k === 'getImageData' ? (...a) => ({ data: new Uint8ClampedArray(a[a.length - 2] * a[a.length - 1] * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const make = (w, h) => { const x = ctx(); return { width: w, height: h, getContext: () => x }; };
const tallOf = (kind, H) => (kind === 'end' ? 204 : 186) * 0.86 / 0.3 * Math.max(0.62, Math.min(1.05, H / 844));   // run-duel/index.js 的同一条
let who = 'peng', kindNow = 'first', now = () => 0;
/* 换上真的地面：方法直接交给 scene，图一要就到 */
fake.ground = (W, H) => {
  const ims = [], load = () => { const im = { width: 2880, height: 1524 }; ims.push(im); return im; };
  const s = createScene({ base: () => now(), make, W, H, pet: who, look: 'stardust', pal: 'default', mode: 'duel', data: { tall: tallOf(kindNow, H) }, scale: 1, onView() {}, emit() {}, load, sheets: clock => createSheets({ clock, tier: 'stage', pet: who, resolve: (p, n) => n, loader: load }) });
  const me = { _s: s, _cv: {}, _ctx: ctx(), _f: { k: 1, top: 0, h: H }, _w: W, rest() {}, _frame() { ims.splice(0).forEach(im => im.onload && im.onload()); s.frame(); } };
  ['act', 'pose', 'put', 'to', 'shade', 'squash', 'lean', 'raise', 'say', 'hush', 'ripple', 'cover', 'far', 'gaze', 'glow', 'puff', 'at', 'box'].forEach(k => { me[k] = (...a) => s[k](...a); }); return me;
};
const STAGE = require('../engine/stage.js'), real = STAGE.createStage, RIG = require.resolve('./rig.js'); { const S = STAGE, f = real; S.createStage = o => f(Object.assign({}, o, { who, tall: tallOf(kindNow, o.H) })); }   // 台子不知道是哪一只，这里补上
const was = require.cache[RIG]; delete require.cache[RIG];   // 自己要一份换了地面的台子，别的测试那份不动
const { rig } = require('./rig.js'); STAGE.createStage = real; if (was) require.cache[RIG] = was; else delete require.cache[RIG];
const { createServer, CASES } = require('../demo.js'), { createOpen } = require('../../run-open/engine/flow.js'); fake.ground = old;
const SIZES = [[320, 568], [360, 640], [360, 780], [390, 844], [390, 867], [430, 932]];

function stage(c, W, H, pet, o) {
  who = pet; kindNow = c.kind; let x = null; now = () => (x ? x.clock.now() : 0); const v = createServer(Object.assign({ pet }, c)), D = tallOf(c.kind, H);
  x = rig(Object.assign({ kind: c.kind, run: v.state(), W, H, safe: H > 800 ? 34 : 0, net: (t, p) => ({ ms: 100, run: v.act(t, p) }) }, o)); x.v = v; x.tag = `${pet} ${W}×${H}`; x.tall = D; x.seen = {}; x.worst = 1e9; return x;
}
/* 这一刻它画出来的左右两边在屏上哪儿，连镜头放大、压扁、歪都算上 */
function sides(x) {
  const s = x.pet._s, st = s.st; if (!st || !st.name) return null; const p = s.at(), T = x.tall * p.near, cx = x.W / 2 * (1 + p.x), q = s.body.squash, k = Array.isArray(q) ? q[0] : 1 - Math.max(-0.4, Math.min(0.35, q || 0)) * 0.7, lean = (s.body.lean || 0) * 0.5 * T;
  const l = /origin:([-\d.]+)px [-\d.]+px;transform:translateY\([-\d.]+px\) scale\(([\d.]+)/.exec(x.view.lens || ''), ox = l ? +l[1] : 0, z = l ? +l[2] : 1, on = v => (v - ox) * z + ox, R = REACH[x.pet.id][st.name]; if (!R) return null;
  return { n: st.name, f: st.frame, l: on(cx + lean - R[0][st.frame] / 1000 * T * k), r: x.W - on(cx + lean + R[1][st.frame] / 1000 * T * k), T, x: p.x, near: p.near };
}
function look(x, why) {
  x.pet._frame(); const q = sides(x); if (!q) return; const m = Math.min(q.l, q.r); if (m < x.worst) { x.worst = m; x.at = `${why} ${q.n}@${q.f} 左 ${q.l.toFixed(1)} 右 ${q.r.toFixed(1)}`; }
  x.seen[q.n] = 1; return q;
}
const step = async (x, ms, why) => { for (let t = 0; t < ms; t += 16) { await x.go(16); look(x, why || x.s.flow.st); } };
const until = async (x, st) => { for (let i = 0; i < 1500 && ![].concat(st).includes(x.s.flow.st); i++) await step(x, 16); A.ok([].concat(st).includes(x.s.flow.st), x.tag + ' 没到 ' + st); };
async function play(c, W, H, pet, o) {
  const x = stage(c, W, H, pet, o); x.pet.id = pet; await until(x, 'wait'); await step(x, (o && o.idle) || 300); x.s.flow.cast((o && o.v) || [0.1, -1]); await until(x, ['ask', 'done']); return x;
}
const good = x => A.ok(x.worst >= EDGE, `${x.tag}：${x.at}`);
const PETS = Object.keys(REACH);

for (const pet of PETS) test(`${pet}：等你掷、输、赢，每一格都不出屏`, async () => {
  for (const [W, H] of SIZES) for (const k of ['first-lose', 'mid-noluck', 'mid-win', 'end-win', 'first-20', 'end-lucky']) { const x = await play(CASES[k], W, H, pet, k === 'mid-win' ? { idle: 7000 } : {}); await step(x, 600, '演完'); x.tag += ' ' + k; good(x); x.free(); }
});
for (const pet of PETS) test(`${pet}：「再掷 / 认了」那一屏走到最近，不出屏，也不往那颗骰子后面钻`, async () => {
  for (const [W, H] of SIZES) { const x = await play(CASES['mid-again'], W, H, pet); await step(x, 6500, '问再掷'); A.equal(x.s.flow.st, 'ask'); x.tag += ' 再掷'; good(x); const q = sides(x), v = x.s.rival.at(), over = W - q.r - (v.x - v.r); if (process.env.SHOW) console.log(x.tag, '左', q.l.toFixed(0), '离它那颗', (-over).toFixed(0)); A.ok(over < 0, `${x.tag} 挡进那颗后面 ${over}`);
    x.s.flow.again(); await until(x, 'wait'); await step(x, 1500, '再掷以后'); good(x); x.free(); }
});
for (const pet of PETS) test(`${pet}：赢了出纸条那一屏，走过来、推纸条、走回去，不出屏`, async () => {
  for (const [W, H] of SIZES) {
    const x = await play(CASES['first-win'], W, H, pet), out = [], ui = {}; x.tag += ' 纸条'; x.s.guide.open();
    const p = () => ({ show: true, pet, look: 'stardust', pal: 'default', run: x.v.state(), W, H, safe: x.s.ui.safe || 0, data: { step: 'after' }, geo: x.s.geo() });
    const o = createOpen({ clock: x.clock, io: { ui: q => Object.assign(ui, q), cue: (w, k, a) => x.s.cue(w, k, a), feel() {}, done: d => out.push(d), measure() {} } }); o.update(p());
    for (let i = 0; i < 260; i++) { await step(x, 16, '纸条'); o.update(p()); } A.equal(o.state, 'read', x.tag); A.ok(x.seen.poke && x.seen.walkf, '没走过来'); good(x); o.keep(); for (let i = 0; i < 60; i++) { await step(x, 16, '收好'); o.update(p()); } A.equal(out.length, 1); good(x); o.free(); x.free();
  }
});
test('减弱动态：直接到位也不出屏', async () => { for (const pet of PETS) for (const [W, H] of SIZES) for (const k of ['first-lose', 'mid-again']) { const x = await play(CASES[k], W, H, pet, { reduced: true }); await step(x, 5000); x.tag += ' 减弱 ' + k; good(x); x.free(); } });
module.exports = { stage, sides, step, until, play };
