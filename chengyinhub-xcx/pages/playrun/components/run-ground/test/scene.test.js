/* node test/scene.test.js   用假画布跑全部逻辑。要等 run-pet（dice/m4-a）合进来才跑得起来。 */
const assert = require('assert');
const { createScene } = require('../scene.js'), { createSheets } = require('../../run-pet/sheets.js'), { toScreen, view } = require('../../run-pet/space.js'), { LOOKS, PALS } = require('../themes.js'), { bubble } = require('../talk.js');
const ctx = () => new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { if (typeof v === 'number') assert(!Number.isNaN(v), String(k)); o[k] = v; return true; } });
const make = (w, h) => { assert(w <= 1365 && h <= 1365, w + 'x' + h); const x = ctx(); return { width: w, height: h, getContext: () => x }; };
function open(o) {
  let t = 0, seen = []; const ims = [], blank = () => { const im = { width: 2880, height: 1524 }; ims.push(im); return im; };
  const s = createScene({ base: () => t, make, W: 390, H: 844, pet: 'peng', look: 'paper', pal: 'default', mode: 'duel', scale: 1.6, onView() {}, emit() {}, load: blank, sheets: clock => createSheets({ clock, tier: 'stage', pet: 'peng', resolve: (p, n) => 'pet:' + n, loader: blank }), ...o }), raw = ctx();
  const x = new Proxy(raw, { get: (c, k) => (k === 'drawImage' ? im => { if (im.src) seen.push(im.src); } : c[k]), set: (c, k, v) => { c[k] = v; return true; } });
  return { s, drawn: () => seen, adv(ms) { let n = 0; for (let i = 0; i < ms; i += 16) { t += 16; ims.splice(0).forEach(im => (im.src === 'bad' ? im.onerror && im.onerror() : im.onload && im.onload())); if (s.frame()) { n++; seen = []; s.paint(x); } } return n; } };
}
const tick = () => new Promise(r => setImmediate(r));
{ /* 图没取到：马上再取一次，还不行隔 5 秒再试，网好了就画出来 */
  const { createThings } = require('../things.js'); let t = 0, n = 0, bad = true; const run = []; const c = createThings(() => { const im = { width: 10, height: 10 }; Object.defineProperty(im, 'src', { set(v) { if (v) { n++; run.push(() => (bad ? im.onerror : im.onload)()); } } }); return im; }, () => t), flush = () => { while (run.length) run.shift()(); };
  c.set([{ id: 'a', x: 0, near: .5, src: 'a' }]); flush(); assert.strictEqual(n, 2); for (; t < 4900; t += 100) { c.ver; flush(); } assert.strictEqual(n, 2, '等不到 5 秒就又取了'); t = 5000; c.ver; flush(); assert.strictEqual(n, 3); assert(!c.pic('a')); bad = false; t = 10000; c.ver; flush(); assert(c.pic('a'), '网好了没画出来'); assert.strictEqual(n, 4); t = 60000; c.ver; assert.strictEqual(n, 4);
  const { createSprites } = require('../../run-pet-mode/sprites.js'), real = Date.now; let q = 0, d = 0, down = true; Date.now = () => q; const s = createSprites((w, h) => ({ width: w, height: h, getContext: ctx, createImage() { const im = { width: 480, height: 508 }; Object.defineProperty(im, 'src', { set(v) { if (v) { d++; run.push(() => { const f = down ? im.onerror : im.onload; if (f) f(); }); } } }); return im; } }), () => {}); const g = () => s.ghost('paper', 'peng', 'idle'), a = g(); flush(); assert.strictEqual(d, 2); g(); flush(); assert.strictEqual(d, 2); q = 5000; down = false; assert.strictEqual(g(), a); flush(); q = 60000; g(); assert.strictEqual(d, 3); s.free(); Date.now = real;
}
(async () => {
  for (const look of LOOKS) for (const pal of PALS) for (const mode of ['duel', 'free', 'arrive']) for (const near of [.3, .6, 1]) { const q = open({ look, pal, mode, data: { pos: { x: .1, near } } }); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); assert(q.s.ready, look + mode); q.adv(500); if (look !== 'stardust' || mode === 'duel') assert(Math.abs(q.s.box().bottom - toScreen(view(mode, 390, 844), { x: .1, near }).y) < 1); q.s.stop(); }
  for (const look of LOOKS) for (const mode of ['duel', 'free']) { const q = open({ look, mode, reduced: true }); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); q.adv(500); assert.strictEqual(q.adv(3000), 0, 'reduced 还在画 ' + look + mode); }
  { const q = open({ mode: 'free' }); q.adv(1000); let a, b; q.s.to({ x: -.6, near: .4 }).then(v => { a = v; }); q.adv(300); q.s.to({ x: .5, near: .9 }).then(v => { b = v; }); q.adv(9000); await tick(); assert.deepStrictEqual([a, b], [false, true]); let c; q.s.to({ x: 0, near: .5 }).then(v => { c = v; }); q.adv(100); q.s.stop(); await tick(); assert.strictEqual(c, false); assert.strictEqual(q.s.pending + q.s.jobs, 0); assert.strictEqual(q.s.sheets.size, 0); }
  { const q = open({ mode: 'free' }); q.adv(1000); q.s.road(30); q.adv(12000); assert(Math.abs(q.s.cam.s - 160) < .01); assert.strictEqual(q.s.actor.want, 'idle'); q.s.setMode('duel'); q.adv(4000); assert.strictEqual(q.s.view.tall, view('duel', 390, 844).tall); }
  { /* 离地、松手掉下来、头上顶纸；东西自己取图，取不到不画，换掉不留 */
    const q = open({ look: 'paper', mode: 'free' }); q.adv(1000); const b0 = q.s.box().bottom; q.s.raise(.8); q.adv(50); assert(b0 - q.s.box().bottom > 150, '没离地'); q.s.raise(0); q.adv(1500); assert(Math.abs(q.s.box().bottom - b0) < 1, '没落回去');
    q.s.raise(.5); q.s.gone(); q.adv(50); assert(Math.abs(q.s.box().bottom - b0) < 1, 'gone 没放下');
    q.s.things([{ id: 'a', x: 0, near: .4, src: 'ok', layers: [{ src: 'arm', x: .5, y: .5, w: .2, rot: 1 }] }, { id: 'b', x: .2, near: .5, src: 'bad' }]); q.s.carry('paper'); q.adv(200); const d = q.drawn(); assert(d.includes('ok') && d.includes('arm') && d.includes('paper') && !d.includes('bad'), d.join()); const me = d.findIndex(n => /^pet:/.test(n)); assert(me > d.indexOf('ok') && me > d.indexOf('arm') && me > d.indexOf('paper'), '前后不对 ' + d.join());
    for (let i = 0; i < 80; i++) { q.s.things([{ id: 'a', x: 0, near: .4, src: 'n' + i }]); q.adv(16); } assert(q.s.pics <= 24, '图没放掉 ' + q.s.pics); q.s.stop(); assert.strictEqual(q.s.pics, 0);
    const r = open({ look: 'paper', mode: 'free', reduced: true }); for (let i = 0; i < 400 && !r.s.ready; i++) r.adv(16); const c0 = r.s.box().bottom; r.s.raise(.6); r.adv(20); r.s.raise(0); r.adv(20); assert(Math.abs(r.s.box().bottom - c0) < 1, '减弱动态没直接落地');
  }
  { /* 每一只：头、肚子、脚都点得到，顺序不乱；能碰到的地方就是它自己那么高 */
    const { SIZE } = require('../../run-pet/pets.js'), tall = view('free', 390, 844).tall;
    for (const pet of Object.keys(SIZE)) { const q = open({ look: 'paper', mode: 'free', pet }); q.adv(1000); const b = q.s.box(), at = k => q.s.prod(b.x + 2, b.bottom - b.h * k); assert(Math.abs(b.h - SIZE[pet].top * tall) < 1.5, pet + ' 个头不对'); assert.deepStrictEqual([.97, .8, .7, .4, .25, .1].map(at), ['head', 'head', 'belly', 'belly', 'belly', 'foot'], pet); }
  }
  { /* 一边跳一边说：说话要量身子在哪儿，不能把刚起的跳吃掉 */
    const q = open({ look: 'paper', mode: 'free' }); q.adv(1000); q.s.hop(2); q.s.say('别挠脚！'); let top = 0; for (let i = 0; i < 40; i++) { q.adv(16); q.s.box(); top = Math.max(top, q.s.body.hop); } assert(top > .3, '没蹦起来 ' + top); q.adv(1500); assert.strictEqual(q.s.body.hop, 0, '没落地');
  }
  { /* 进小游戏换镜头：摆好的姿势、站的地方都不动，个头跟着玩法走；出来再自己走回去 */
    const q = open({ look: 'paper', mode: 'arrive' }); q.adv(1000); q.s.put({ x: 0, near: .3 }); q.s.pose('walkb', 0); q.s.setMode('play:4.6'); q.adv(3000); assert.strictEqual(q.s.actor.want, 'walkb'); assert(Math.abs(q.s.at().near - .3) < .001); const g = q.s.view; assert(Math.abs(g.hor - view('play', 390, 844).hor) < .1 && Math.abs(g.tall - 4.6 * (g.foot - g.hor) / 9.6) < .1); q.s.setMode('arrive'); q.adv(6000); assert(Math.abs(q.s.at().near - 1) < .01 && Math.abs(q.s.at().x + .42) < .01, '没走回去');
  }
  { /* 按住只陷手指那一块，摸着跟手，松手弹回来停住，不再重画 */
    const q = open({ look: 'paper', mode: 'free' }); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); q.adv(600); const b = q.s.box(), x = b.x, y = b.bottom - b.h * .4; assert(q.s.press(x, y)); q.adv(200); let f = q.s.body.soft; assert(f && Math.abs(f.dy + .07) < .02 && Math.abs(f.dx) < .001, '没陷下去'); for (let i = 1; i < 9; i++) { assert(q.s.stroke(x + i * 6, y, 6, 0)); q.adv(16); } f = q.s.body.soft; assert(f.dx > .05 && f.dx <= .2, '没跟手 ' + f.dx); q.s.loose(); q.adv(100); assert(q.s.body.soft.dx < .05, '没弹回'); q.adv(1500); assert(!q.s.body.soft, '没停住'); assert(!q.s.stroke(5, 5, 6, 0), '不在身上也算');
  }
  { /* 拎着跟手、会甩；松手：直直落下、摔、扔远各是各的；半路收场也有结果 */
    const go = async (h, vx, vy, end) => { const q = open({ look: 'paper', mode: 'free' }); q.adv(1000); const b = q.s.box(), y0 = b.bottom - b.h * .6; let r, max = 0; for (let i = 0; i < 40; i++) { q.s.hold(b.x + Math.max(0, i - 20) * 6 * (vx ? 1 : 0), y0 - h * Math.min(1, i / 12)); q.adv(16); max = Math.max(max, Math.abs(q.s.body.swing)); } q.s.fling(vx, vy).then(v => { r = v; }); if (end) q.s.gone(); q.adv(3000); await tick(); return [r, max, q.s.at()]; };
    const a = await go(40, 0, 0), d = await go(300, 0, 0), f = await go(60, 300, 1100), g = await go(60, 0, 500, 1); assert.deepStrictEqual([a[0], d[0], f[0], g[0]], ['land', 'drop', 'fly', false]); assert(a[1] < .05 && f[1] > .15 && f[1] <= .7, '没甩 ' + f[1]); assert(f[2].near < .7 && f[2].x > .1, '没飞远');
  }
  { /* 远处发雾：近的直接画；远的先画在一张小画布上再贴，收场放掉。影子能往旁边挪 */
    const { createThings } = require('../things.js'), { createFx, fog } = require('../fx.js'), { theme } = require('../themes.js'), v = view('free', 390, 844), near = d => 9.6 * 603 / d / (v.foot - v.hor), log = [], made = [], im = { width: 10, height: 10 };
    const mk = (w, h) => { const c = make(w, h); made.push(c); return c; }, x = new Proxy(ctx(), { get: (o, k) => (k === 'drawImage' ? c => log.push(c) : k === 'transform' ? (...m) => log.push(m) : o[k]), set: (o, k, q) => { o[k] = q; return true; } }), fx = createFx(mk), T = theme('paper', 'default', 'free'), t = createThings(() => null), run = (q, U) => { log.length = 0; t.set([{ id: 'a', x: 0, shadow: [1, 1], ...q }]); t.shadows(x, v, U || T, fx, 1); const n = log.filter(Array.isArray)[0]; t.paint(x, v, t.split(9).back, 1); return n; };
    assert(fog(70) === 0 && fog(300) === 1 && fog(157) > .3 && fog(157) < .34); run({ img: im, near: near(40) }); assert(log.includes(im), '近的没直接画'); run({ img: im, near: near(150) }); assert(!log.includes(im), '远的没发雾');
    const a = run({ img: im, near: near(27) }), b = run({ img: im, near: near(27), shadow: [1, 1, .5] }); assert(b[4] - a[4] > 5, '影子没挪'); assert(run({ img: im, near: near(27), up: -.3 })[0] <= a[0] * 1.001, '底边低于地面，影子反而变大');
t.clear(); assert(made.every(c => c.width <= 64), '雾用的画布没放掉');
  }
  { /* 脚印左右脚照镜头的左右分，横着走也一样；走完一段都淡掉 */
    const { createFx } = require('../fx.js'), { theme } = require('../themes.js'), v = view('free', 390, 844), T = theme('paper', 'default', 'free'), at = [], x = new Proxy(ctx(), { get: (o, k) => (k === 'ellipse' ? (X, Y) => at.push([X, Y]) : o[k]), set: (o, k, q) => { o[k] = q; return true; } }), fx = createFx(make); for (let i = 1; i < 5; i++) fx.walked({ X: i * 1.4, s: 145 }, 1, 0, 1.4); fx.low(x, v, T, 0, { s: 130 }, 1, false); assert.strictEqual(at.length, 4); assert(at.every(p => Math.abs(p[1] - at[0][1]) < .01), '横着走，脚印前后错开了'); const k = 603 / 15; assert(Math.abs(at[0][0] - 195 - .7 * k) < 1 && Math.abs(at[1][0] - 195 - 3.5 * k) < 1, '左右脚不对 ' + at); for (let i = 0; i < 400; i++) fx.step(.016, T); assert(!fx.live);
  }
  for (const w of [320, 390, 430]) { const b = bubble('绕了一大圈，又绕了一小圈，总算在柜子底下找着了。', { x: w / 2, top: 400, body: 230, W: w, H: 844 }); assert(b.left >= 0 && b.left + b.w <= w && b.lines.length <= 2); }
  /* 头上顶的那张纸贴着头顶：矮的那几只不悬空，高的不压眼睛 */
  { const { SIZE } = require('../../run-pet/pets.js'), up = pet => { const q = open({ look: 'paper', mode: 'free', pet, reduced: true }); q.s.carry('paper'); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); q.adv(300); let y = 0, last = 0; q.s.paint(new Proxy(ctx(), { get: (c, k) => (k === 'translate' ? (a, b) => { if (b > 100) last = b; } : k === 'drawImage' ? im => { if (im.src === 'paper') y = last; } : c[k]), set: (c, k, v) => { c[k] = v; return true; } })); const b = q.s.box(), tall = b.h / SIZE[pet].top; assert(y > 0, pet + ' 没画那张纸'); return (b.bottom - y) / tall - SIZE[pet].top; }, base = up('peng');
    for (const pet of Object.keys(SIZE)) assert(Math.abs(up(pet) - base) < .02, pet + ' 头上的纸离头顶差 ' + (up(pet) - base).toFixed(2)); }
  console.log('run-ground: 全过');
})().catch(e => { console.error(e); process.exit(1); });
