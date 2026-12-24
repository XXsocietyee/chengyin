'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const DIR = path.join(ROOT, 'subpackagePass/enter');
const T = require(path.join(DIR, 'paper-time.js'));
const P = require(path.join(DIR, 'paper.js'));
const FILES = fs.readdirSync(DIR).filter((f) => /^paper.*\.js$/.test(f));

// 假画布：记下每一次绘制时用的是哪段程序、哪块网格、镜头和灯是多少
function fakeGl() {
  let prog = null, buf = null, src = ''; const draws = [], live = new Set(), state = new Map();
  const base = {
    getExtension: () => ({}), createShader: () => ({ src: '' }), shaderSource: (s, t) => { s.src = t; }, createProgram: () => ({ src: '', u: {} }), attachShader: (p, s) => { p.src += s.src; },
    getProgramParameter: (p, k) => (k === 'ACTIVE_UNIFORMS' ? [...new Set([...p.src.matchAll(/uniform \w+ ([^;]+);/g)].flatMap((m) => m[1].split(',')))].length : true),
    getActiveUniform: (p, i) => ({ name: [...new Set([...p.src.matchAll(/uniform \w+ ([^;]+);/g)].flatMap((m) => m[1].split(',')))][i] }), getUniformLocation: (p, n) => n,
    useProgram: (p) => { prog = p; if (!state.has(p)) state.set(p, {}); }, createBuffer: () => ({ id: 0 }), bindBuffer: (_, b) => { buf = b; }, bufferData: (_, a) => { buf.data = a; }, createTexture: () => ({}),
    drawArrays: (_, a, n) => draws.push({ land: /折纸城/.test(prog.src), n, u: JSON.parse(JSON.stringify(state.get(prog))), head: Array.from(buf.data.slice(0, 24)) }),
    drawingBufferHeight: 1266, readPixels: (x, y, w, h, f, t, out) => { for (let i = 0; i < h; i += 1) out.fill(i % 251, i * w * 4, (i + 1) * w * 4); },
  };
  const gl = new Proxy(base, { get(o, k) { if (k in o) return o[k]; if (/^uniform/.test(k)) return (n, ...v) => { state.get(prog)[n] = v.map((x) => (x && x.length ? Array.from(x) : x)); }; if (/^create/.test(k)) return () => { const x = {}; live.add(x); return x; }; if (/^delete/.test(k)) return (x) => { live.delete(x); base.gone = (base.gone || 0) + 1; }; return /^[A-Z_0-9]+$/.test(k) ? k : () => {}; } });
  void src; return { gl, draws, get gone() { return base.gone || 0; } };
}
function make(width, height) {
  const c = { width, height }, x = new Proxy({}, { get: (_, k) => (/ImageData$/.test(k) && k !== 'putImageData' ? (...a) => { const [w, h] = a.slice(-2); return { data: new Uint8ClampedArray(w * h * 4).fill(120) }; } : k === 'putImageData' ? (im) => { c.put = im; } : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  c.getContext = () => x; return c;
}
const opt = (gl, more) => ({ gl, w: 390, h: 844, dpr: 1.5, make, page: { canvas: make(585, 1266), boxes: [{ id: 'card0', x: 45, y: 206.7, w: 300, h: 449.8 }] }, die: { img: make(1024, 640) }, buddy: { img: make(2880, 1524), cols: 8, w: 360, h: 381 }, pal: 'default', seed: 7, ...more });
const see = (d) => d.map(({ land, n, u, head }) => { const k = { ...u, uSh: [(u.uSh || [0])[0]] }; ['uSw', 'uFc', 'uN'].forEach((x) => delete k[x]); return { land, n, k, head }; });

test('交接那一格两半画的是同一样东西：同样的网格、镜头、灯，前半不再画门框', async () => {
  for (const pal of ['default', 'yellow']) for (const [w, h] of [[390, 844], [320, 568]]) {
    const a = fakeGl(), b = fakeGl(), r = w / 750, box = { id: 'card0', x: 86.5 * r, y: Math.max(h / 2 - 414 * r, 290 * r), w: 577 * r, h: 865 * r };
    const o = opt(a.gl, { pal, w, h }); o.page.boxes = [box]; const f = await P.front(o), k = await P.back(opt(b.gl, { pal, w, h, page: null }));
    a.draws.length = 0; b.draws.length = 0; f.draw(P.HAND); k.draw(P.HAND);
    assert.ok(a.draws.some((d) => d.land)); assert.deepEqual(see(a.draws), see(b.draws)); f.off(); k.off();
  }
});

test('第 0 格只画玩家眼前那一屏，动起来才有折纸', async () => {
  const a = fakeGl(), f = await P.front(opt(a.gl)); a.draws.length = 0; f.draw(0); assert.equal(a.draws.length, 1); assert.deepEqual(a.draws[0].u.uLit, [0]);
  a.draws.length = 0; f.draw(1500); assert.ok(a.draws.length > 5); f.off();
});

test('票的位置：游戏页没有票夹的画，自己算出来的和票夹页一样', () => {
  const src = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8');
  assert.match(src, /Math\.max\(H \/ 2 - 414 \* rpx, 290 \* rpx\)/); assert.match(src, /x: 86\.5 \* rpx,.*w: 577 \* rpx, h: 865 \* rpx, r: 54 \* rpx/);
});

test('等骰子：一直往里走、越走越慢、最多 8 秒，到了接着走不往回跳', () => {
  let last = 0, step = Infinity; for (let ms = 100; ms <= 8000; ms += 100) { const v = T.drift(ms); assert.ok(v > last && v - last <= step + 1e-9); step = v - last; last = v; }
  assert.equal(T.drift(8000), T.drift(20000)); assert.ok(T.HOLD + last < T.TL);
  assert.ok(Math.abs(T.on(T.HOLD, last) - T.HOLD - last) < 1e-9); assert.equal(T.on(T.HAND, last), T.HAND); assert.equal(T.on(T.TL, last), T.TL);
  let p = 0; for (let t = T.HAND; t <= T.TL; t += 10) { const v = T.on(t, last); assert.ok(v >= p); p = v; }
});

test('盖布撤掉以后从停着起步，不窜', () => { assert.equal(P.after(0), P.HAND); assert.ok(P.after(17) - P.HAND < 1); assert.equal(P.after(300), P.HAND + 150); assert.equal(P.after(1000) - P.after(900), 100); });

test('盖布是整屏那么大的一张，上下没有倒', async () => { const c = await P.cover(opt(fakeGl().gl, { page: null })); assert.equal(c.width, 585); assert.equal(c.height, 1266); assert.equal(c.put.data[0], 1265 % 251); assert.equal(c.put.data[c.put.data.length - 1], 0); });

test('收掉以后显卡上的东西都还回去；同一块画布的两份用完一份不影响另一份', async () => {
  const g = fakeGl(), o = opt(g.gl), a = await P.back(o), b = await P.back(o); a.off(); a.off(); await null; assert.equal(g.gone, 0); b.draw(3500); b.off(); await new Promise((r) => { setTimeout(r, 0); }); assert.ok(g.gone > 10);
});

test('省一档只少取影子，画的东西一样不少', async () => { const g = fakeGl(), f = await P.front(opt(g.gl)); g.draws.length = 0; f.draw(1500); const n = g.draws.map((d) => d.n); f.grade(1); g.draws.length = 0; f.draw(1500); assert.deepEqual(g.draws.map((d) => d.n), n); f.off(); });

test('不碰 wx；没人在页面开头就把它读进来，没开掷骰、减弱动态的时候不会被带进来', () => {
  FILES.forEach((f) => assert.doesNotMatch(fs.readFileSync(path.join(DIR, f), 'utf8'), /\bwx\.|document\.|window\./, f));
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []));
  [...walk('subpackageMember/signup'), ...walk('pages/play'), 'app.js'].forEach((f) => assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /[^.\w]require\([^)]*enter\/paper/, f));
});

test('用共用的 run.js 走一遍：票夹走到交接；游戏页等骰子、落地、走完；半路返回倒着折回去', async () => {
  const run = require(path.join(DIR, 'run.js')), K = run.kit('PAPER'); assert.equal(K, P); assert.ok(P.HAND < P.HOLD && P.HOLD < P.LAND && P.LAND < P.SHOW && P.SHOW < P.MS);
  const go = (half, o) => new Promise((done) => { let t = 0; const seen = [], q = []; const spy = { ...half, draw(a, n) { seen.push(a); half.draw(a, n); }, wait(ms, n) { seen.push('等' + ms); half.wait(ms, n); } };
    const h = run.play({ kit: K, half: spy, raf: (f) => q.push(f), now: () => t, onBroken: (e) => { throw e; }, ...o(() => t), onEnd: (how) => done({ how, seen, t }) }); while (q.length) { t += 16; if (t > 1000 && o.back && h.t > 1000) h.back(); q.shift()(); } });
  const f = await P.front(opt(fakeGl().gl)), a = await go(f, () => ({ side: 'front' })); assert.equal(a.how, 'turn'); assert.equal(a.seen.at(-1), P.HAND);
  const b = await go(f, Object.assign(() => ({ side: 'front' }), { back: true })); assert.equal(b.how, 'back'); assert.equal(b.seen.at(-1), 0); f.off();
  const g = fakeGl(), k = await P.back(opt(g.gl, { page: null })), z = []; let land = 0; g.draws.length = 0;
  const c = await go(k, (now) => ({ side: 'back', ready: () => now() > 3000, onLand: () => { land = now(); } })); assert.equal(c.how, 'done'); assert.ok(land > 3000); assert.ok(c.seen.some((x) => /^等/.test(x)));
  g.draws.filter((d) => d.land && d.u.uE).forEach((d) => { const v = d.u.uE[0][2]; if (!z.length || z.at(-1) !== v) z.push(v); }); z.forEach((v, i) => assert.ok(!i || v < z[i - 1], '镜头只往前')); k.off();
});

test('从近往远画：剪纸先占前后再上色，门里那块地最后垫；每一样只画一次颜色', async () => {
  const g = fakeGl(), f = await P.front(opt(g.gl)); g.draws.length = 0; f.draw(2000); const land = g.draws.findIndex((d) => d.land), big = Math.max(...g.draws.map((d) => d.n)), at = g.draws.map((d, i) => (d.n === big ? i : -1)).filter((i) => i >= 0);
  assert.equal(at.length, 3, '影子、占前后、上色各一次'); assert.ok(at[2] < land); f.off();
});

test('纸没再动，影子图就不重画；动了才画', async () => {
  const g = fakeGl(), f = await P.front(opt(g.gl)), n = (t) => { g.draws.length = 0; f.draw(t); return g.draws.length; }; n(2900); const still = n(2901); assert.ok(n(1000) > 0); assert.ok(n(2901) > still); f.off();
});

test('四套路上换阿蓬的格都不读回像素', async () => {
  const src = (n) => fs.readFileSync(path.join(DIR, n), 'utf8'); let read = 0; const mk = (w, h) => { const c = make(w, h), x = c.getContext(); c.getContext = () => new Proxy(x, { get: (o, k) => { if (k === 'getImageData') read += 1; return o[k]; }, set: () => true }); return c; };
  const g = fakeGl(), base = g.gl.getParameter; const gl = new Proxy(g.gl, { get: (o, k) => (k === 'getParameter' ? (q) => (q === 'MAX_TEXTURE_SIZE' ? 4096 : base(q)) : o[k]) });
  const f = await P.front(opt(gl, { make: mk })), b = await P.back(opt(gl, { make: mk })); read = 0; for (let t = 0; t < P.HAND; t += 50) f.draw(t, t); for (let t = P.HAND; t < P.MS; t += 50) b.draw(t, t); assert.equal(read, 0); f.off(); b.off();
  assert.match(src('survival-world.js'), /if \(f >= 0\).*G\.cell\(G\.pt, f\)/); assert.match(src('cyber.js'), /else if \(flip\)/); assert.doesNotMatch(src('star-back.js'), /function paint[\s\S]*getImageData/);
});
