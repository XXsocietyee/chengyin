#!/usr/bin/env node
'use strict';
// 连续帧和停稳的样子，2 倍。node tests/playrun/q-demo/film.js spell|touch|still|dot|bamboo|bamboo-touch|bamboo-still|bamboo-before|bamboo-dot --out 目录 --fonts 网页的字体目录 [--before 改以前那一份 chengyinhub-xcx]
// 先跑 node tests/playrun/m5-0/gen.js（改以前那一份也要跑）。
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; };
const what = A[0], OUT = path.resolve(arg('--out', '.')), FONTS = arg('--fonts', ''), BEFORE = arg('--before', '');
const HERE = path.resolve(__dirname, '../../..');
const LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' };
const FASTGL = () => { let r = 7; Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; const P = WebGLRenderingContext.prototype, draw = P.drawArrays, get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); }; P.drawArrays = function (...a) { if (!window.FAST) draw.apply(this, a); }; };
const tokens = (w) => fs.readFileSync(path.join(HERE, 'style/tokens.wxss'), 'utf8').replace(/(^|[\s,}])page(?=[\s,{])/g, '$1:root').replace(/([\d.]+)rpx/g, (_, n) => `${n * w / 750}px`);
const css = FONTS ? [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, f)).toString('base64')})}`).join('') : '';
const errs = [];
let b;
const pages = {};
function html(root) {
  if (!pages[root]) {
    const dir = path.join(root, 'tests/playrun/q-demo');
    if (!fs.existsSync(path.join(dir, 'demo.js'))) { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'demo.js'), path.join(dir, 'demo.js')); }
    const x = require(path.join(root, 'scripts/dice-shot/page.js')).buildPage(dir);
    pages[root] = path.join(OUT, `.${Object.keys(pages).length}.html`); fs.writeFileSync(pages[root], x.html || x);
  }
  return pages[root];
}
async function open(root, scene, look, w, h, reduced) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => errs.push(`${scene} ${look}：${e.message}`));
  await p.route(/^https?:/, (r) => r.abort()); await p.addInitScript(FASTGL); await p.goto(`file://${html(root)}`);
  await p.addStyleTag({ content: `${tokens(w)}${css}@font-face{font-family:"PingFang SC";src:local("Noto Sans CJK SC"),local("NotoSansCJKsc-Regular")}` });
  await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai', '"PingFang SC"'].map((n) => document.fonts.load(`20px ${n}`, '失物招领处渡口').catch(() => 0))));
  await p.evaluate((o) => window.SHOT.open(o), { scene, look, pal: 'default', pet: 'peng', w, h, reduced });
  let t = 0;
  // 快进不画，最后 60 毫秒真画
  p.go = async (ms) => { t += ms; await p.evaluate(async (x) => { window.FAST = true; if (x > 60) await window.SHOT.to(x - 60); window.FAST = false; await window.SHOT.to(x); const k = window.SHOT.live.kid(), m = k.play && k.play.state().m; if (m) { if (!m.see) { m.see = m.draw; m.draw = (n) => { m.last = n; m.see(n); }; } if (m.last) m.see(m.last); } if (k.pen && k.m) k.pen.paint(k.m.g, k.m.height); }, t); };
  p.shot = async (clip) => p.screenshot(clip ? { clip } : {});
  return p;
}
const tap = (p, ch) => p.evaluate((c) => { const { play } = window.SHOT.live.kid(); play.tiles.tap(play.model.tiles.findIndex((x) => x.t === c && !x.v)); }, ch);
async function sheet(name, cols, rows, cell) {
  const m = await b.newPage({ viewport: { width: cols * (cell + 6) + 6, height: 400 } });
  await m.setContent(`<style>body{margin:0;background:#888;font:12px/18px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:6px;padding:3px 6px}img{display:block;width:${cell}px}</style>${rows.map((s) => `<main>${s.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`).join('')}`);
  const f = path.join(OUT, `${name}.jpg`); let q = 88;
  do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(f).size > 440 * 1024 && q > 30);
  await m.close(); console.log(f, Math.round(fs.statSync(f).size / 1024), 'KB');
}
// 填满以后手停 2 秒开始。时刻从填满那一刻算
const FILM = [1900, 2050, 2150, 2250, 2350, 2450, 2600, 2750, 2850, 2950, 3050, 3150, 3300];
async function strip(look, scene, list, touch, reduced) {
  const p = await open(HERE, scene, look, 390, 867, reduced), out = [];
  await p.go(4200); for (const c of list) await tap(p, c);
  const { B } = await p.evaluate(() => { const s = window.SHOT.live.kid().play.state().B; return { B: { x: s.x, y: s.y, W: s.W, H: s.H } }; });
  const top = await p.evaluate(() => window.SHOT.live.kid().at.top || 0), clip = { x: 0, y: Math.max(0, top + B.y), width: 390, height: B.H };
  let t = 0; const to = async (ms) => { await p.go(ms - t); t = ms; };
  for (const ms of touch ? [2350, 2450, 2500] : FILM) { await to(ms); out.push([`${LOOKS[look]} ${ms} 毫秒`, await p.shot(clip)]); }
  if (touch) {
    await p.evaluate(() => { const { play } = window.SHOT.live.kid(), { B: s } = play.state(), v = play.model.vs[play.model.vs.length - 1]; play.board.down(s.x + (v.x + s.cw / 2) / 2, s.y + (v.y + s.ch / 2) / 2); });
    for (const ms of [2550, 2600, 2650, 2700, 2750, 2850]) { await to(ms); out.push([`手碰上来 ${ms - 2500} 毫秒`, await p.shot(clip)]); }
  }
  await p.close(); return out;
}
// 竹简：点一条没选成，手停 2 秒开始。时刻从松手那一刻算。句号（星尘、末世）没改，拍的是没碰以前原来就有的那一下，时刻从它开始算
const SLIP = [1900, 2100, 2200, 2300, 2400, 2500, 2650, 2800, 2900, 3000, 3100, 3300, 7400, 7650];
const ROLL = [0, 200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800];
const finger = (p, i, up) => p.evaluate(([k, u]) => { const c = window.SHOT.live.kid(), q = c.m.g.rows[k], t = { identifier: 1, clientX: 195, clientY: q.y + c.m.height(q) / 2 }; c[u ? 'onUp' : 'onDown']({ touches: u ? [] : [t], changedTouches: [t] }); }, [i, up]);
async function slip(root, look, { say = '', touch, reduced, pick = 1 }) {
  const p = await open(root, 'three-choice', look, 390, 867, reduced), out = [], clip = { x: 0, y: 200, width: 390, height: 667 };
  await p.go(4600); await finger(p, pick); await p.go(80); await finger(p, pick, true);
  let t = 0; const to = async (ms) => { await p.go(ms - t); t = ms; };
  for (const ms of touch ? [2300, 2500, 2600] : SLIP) { await to(ms); out.push([`${say}${LOOKS[look]} ${ms} 毫秒`, await p.shot(clip)]); }
  if (touch) { await finger(p, pick); for (const ms of [2616, 2650, 2700, 2750, 2850, 3000]) { await to(ms); out.push([`手碰上来 ${ms - 2600} 毫秒`, await p.shot(clip)]); } }
  await p.close(); return out;
}
async function roll(look) {
  const p = await open(HERE, 'three-choice-dot', look, 390, 867), out = [];
  for (let i = 0; i < 400 && !(await p.evaluate(() => { const k = window.SHOT.live.kid(); return !!(k && k.scene && k.scene.g.show && k.scene.g.show.t >= 0); })); i += 1) await p.go(50);
  let t = 0; for (const ms of ROLL) { if (ms > t) await p.go(ms - t); t = ms; out.push([`${LOOKS[look]} 原有的 ${ms} 毫秒`, await p.shot()]); }
  await p.close(); return out;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] });
  const L = Object.keys(LOOKS);
  if (what === 'spell') await sheet('示范-两个空', FILM.length, await Promise.all(L.map((l) => strip(l, 'spell', ['渡', '口']))), 190);
  if (what === 'spell3') await sheet('示范-三个空', FILM.length, await Promise.all(L.map((l) => strip(l, 'spell3', ['物', '领', '处']))), 190);
  if (what === 'touch') await sheet('示范-手碰上来', 9, await Promise.all(L.map((l) => strip(l, 'spell', ['渡', '口'], true))), 240);
  if (what === 'still') await sheet('示范-减弱动态', FILM.length, await Promise.all(L.map((l) => strip(l, 'spell', ['渡', '口'], false, true))), 190);
  if (what === 'bamboo') await sheet('竹简-示范', SLIP.length, await Promise.all(['paper', 'cyber'].map((l) => slip(HERE, l, {}))), 190);
  if (what === 'bamboo-touch') await sheet('竹简-手碰上来', 9, await Promise.all(['paper', 'cyber'].map((l) => slip(HERE, l, { touch: true }))), 240);
  if (what === 'bamboo-still') await sheet('竹简-减弱动态', SLIP.length, await Promise.all(['paper', 'cyber'].map((l) => slip(HERE, l, { reduced: true }))), 190);
  if (what === 'bamboo-before') await sheet('竹简-城市改前改后', SLIP.length, await Promise.all([[path.resolve(BEFORE), '改前 '], [HERE, '改后 ']].map(([r, say]) => slip(r, 'cyber', { say }))), 190);
  if (what === 'bamboo-dot') await sheet('句号-原有的示范', ROLL.length, await Promise.all(['stardust', 'survival'].map(roll)), 190);
  if (what === 'dot') for (const [w, h] of [[390, 867], [360, 800], [320, 693]]) {
    const rows = [];
    for (const [root, say] of [[path.resolve(BEFORE), '改前'], [HERE, '改后']]) for (const look of ['stardust', 'survival']) {
      rows.push((await Promise.all([3, 4, 5, 6].map(async (n) => {
        const p = await open(root, `dot${n}`, look, w, h), out = [];
        await p.go(12000); out.push([`${say} ${LOOKS[look]} ${n} 个 停稳`, await p.shot()]);
        await p.evaluate(() => window.SHOT.live.kid().scene.tap(0)); await p.go(2000); out.push([`${say} ${n} 个 点了一下`, await p.shot()]);
        await p.close(); return out;
      }))).flat());
    }
    await sheet(`圆-${w}x${h}`, 8, rows, 170);
  }
  await b.close(); Object.values(pages).forEach((f) => fs.unlinkSync(f));
  console.log(errs.length ? `报错：\n${[...new Set(errs)].join('\n')}` : '没有报错'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
