#!/usr/bin/env node
'use strict';
// 改前改后并排，两种宽都拍四套；照片另拍「一张一张到」。照 q-seen/look.js 的做法。
// 用法：node tests/playrun/seven-10/look.js --before 改以前那一份chengyinhub-xcx --out ../docs/dice-audit/seven-10/before-after
const fs = require('fs'), os = require('os'), path = require('path'), { launch } = require('../../../scripts/dice-shot/browser.js'), { buildPage } = require('../../../scripts/dice-shot/page.js');
const A = process.argv, arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, HERE = path.resolve(__dirname, '../../..'), WAS = path.resolve(arg('--before', HERE)), OUT = path.resolve(arg('--out', '.'));
const LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, errs = [], made = {}, notes = [];
const PICS = Object.values(require('../m5-4/pics.json'));
const GL = () => { const P = WebGLRenderingContext.prototype, get = HTMLCanvasElement.prototype.getContext, draw = P.drawArrays; HTMLCanvasElement.prototype.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); }; P.drawArrays = function (...a) { if (!window.FAST || this.getParameter(this.FRAMEBUFFER_BINDING)) draw.apply(this, a); }; };
const html = (root) => { if (!made[root]) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-')); made[root] = path.join(d, 'p.html'); const own = path.join(root, 'tests/playrun/seven-10'); fs.mkdirSync(own, { recursive: true }); fs.copyFileSync(path.join(__dirname, '../q-seen/demo.js'), path.join(own, 'demo.js')); fs.writeFileSync(made[root], buildPage(own).html); } return made[root]; };
async function page(b, root, scene, look, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5 }); p.on('pageerror', (e) => errs.push(`${root === HERE ? '改后' : '改前'} ${scene} ${look}：${e.message}`));
  p.held = {};
  await p.route(/^https?:/, (r) => { const m = /never\.test\/(\d)\.jpg/.exec(r.request().url()); if (m) { p.held[m[1]] = r; return undefined; } if (r.request().url() === 'https://never.test/p.html') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(html(root), 'utf8') }); return r.abort(); }); await p.addInitScript(GL);
  await p.goto('https://never.test/p.html');   // 页面和图同源：跨源的图进不了 webgl，会退成二维画法 await p.addStyleTag({ content: '@font-face{font-family:"PingFang SC";src:local("Noto Sans CJK SC")}' });
  await p.evaluate((o) => { const s = o.h > 700 ? 34 : 0; window.CHROME_BOX = { bar: s ? 47 : 20, top: s ? 51 : 24, safe: s }; return window.SHOT.open(o); }, { scene, look, pal: 'default', pet: 'peng', w, h, reduced: false });
  p.go = (ms) => p.evaluate(async (n) => { const S = window.SHOT; window.FAST = false; await S.to(S.t + n); }, ms);   // 每一帧都画：丢帧的话，动画一停画布就停在旧帧上
  p.snap = async () => { await p.waitForTimeout(700); return p.screenshot({ type: 'png' }); };
  p.give = async (i) => { const r = p.held[i]; if (!r) { notes.push(`${scene} ${look}：第 ${+i + 1} 张没有发出请求`); return; } await r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(String(PICS[i]).split(',')[1], 'base64') }); await p.waitForTimeout(150); };
  // 到了的那几张现在摆在哪
  p.boxes = () => p.evaluate(() => { const k = window.SHOT.live.kid(); const m = k && k.r && k.r.m; if (!m) return null; return m.home().map((r) => [r.x, r.y, r.w, r.h].map((v) => Math.round(v))); });
  return p;
}
const SHOTS = { 短选项: 'story2', 三条: 'story3', 八个字: 'story8', 照片等着: 'imagewait', 照片缺一张: 'imagelost', 照片三张: 'image3' };
async function one(b, root, name, look, w, h) {
  const p = await page(b, root, SHOTS[name], look, w, h);
  if (name === '照片缺一张') { await p.go(600); if (p.held[1]) await p.held[1].abort(); await p.waitForTimeout(150); await p.go(2600); } else await p.go(name === '短选项' || name === '三条' || name === '八个字' ? 3200 : 3000);
  const s = await p.snap(); await p.close(); return s;
}
// 一张一张到：同一屏上依次放行，记下到了的那几张的位置
async function arrive(b, root, look, w, h, order) {
  const p = await page(b, root, 'imagewait', look, w, h), shots = [], seen = [], got = []; await p.go(1200);
  for (let n = 0; n < 3; n += 1) { await p.give(order[n]); got.push(order[n]); await p.go(1500); shots.push(await p.snap()); seen.push({ got: got.slice(), boxes: await p.boxes() }); }
  await p.close();
  const moved = []; for (let n = 1; n < 3; n += 1) for (const i of seen[n - 1].got) { const a = seen[n - 1].boxes && seen[n - 1].boxes[i], c = seen[n].boxes && seen[n].boxes[i]; if (String(a) !== String(c)) moved.push({ 到第几张时: n + 1, 第几张挪了: i + 1, 从: a, 到: c }); }
  return { shots, seen, moved };
}
async function sheet(b, name, cells, cell) {
  const m = await b.newPage({ viewport: { width: 2 * (cell + 8) + 8, height: 400 }, deviceScaleFactor: 1.5 });
  await m.setContent(`<style>body{margin:0;background:#777;font:14px/22px "Noto Sans CJK SC";color:#fff}main{display:flex;flex-wrap:wrap;gap:8px;padding:4px 8px}img{display:block;width:${cell}px}</style><main>${cells.map(([t, x]) => `<div style="width:${cell}px">${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`);
  await m.waitForFunction(() => [...document.images].every((i) => i.complete)); const f = path.join(OUT, `${name}.jpg`); let q = 88; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(f).size > 480 * 1024 && q > 30); await m.close();
}
const pool = async (jobs, n) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) await jobs[i++](); })); };
(async () => {
  const b = await launch(), jobs = [], sizes = [[390, 844], [320, 568]], pairs = [['stardust', 'paper'], ['survival', 'cyber']], only = arg('--only', '').split(',').filter(Boolean), got = {};
  fs.mkdirSync(OUT, { recursive: true });
  Object.keys(SHOTS).filter((k) => !only.length || only.includes(k)).forEach((k) => sizes.forEach(([w, h]) => pairs.forEach((two) => jobs.push(async () => { const c = []; for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) for (const l of two) c.push([`${say} · ${LOOKS[l]} · ${w}×${h}`, await one(b, root, k, l, w, h)]); await sheet(b, `${k}-${w}-${two.map((l) => LOOKS[l]).join('')}`, c, w); }))));
  if (!only.length || only.includes('到图')) sizes.forEach(([w, h]) => pairs.forEach((two) => jobs.push(async () => {
    const r = {}; for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) for (const l of two) r[say + l] = await arrive(b, root, l, w, h, [0, 1, 2]);
    for (let n = 0; n < 3; n += 1) await sheet(b, `${['照片到一张', '照片到两张', '照片全到'][n]}-${w}-${two.map((l) => LOOKS[l]).join('')}`, ['改前', '改后'].flatMap((say) => two.map((l) => [`${say} · ${LOOKS[l]} · ${w}×${h}`, r[say + l].shots[n]])), w);
    for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) for (const l of two) { got[`${say}-${l}-${w}-顺着到`] = { seen: r[say + l].seen, moved: r[say + l].moved }; const back = await arrive(b, root, l, w, h, [2, 0, 1]); got[`${say}-${l}-${w}-乱着到`] = { seen: back.seen, moved: back.moved }; }
  })));
  try { await pool(jobs, 3); } finally { await b.close(); }
  if (Object.keys(got).length) fs.writeFileSync(path.join(OUT, 'arrive.json'), JSON.stringify(got, null, 1));
  for (const [k, v] of Object.entries(got)) console.log(k, v.moved.length ? JSON.stringify(v.moved) : '没挪', v.seen.every((s) => s.boxes) ? '' : '（量不到位置）');
  console.log([...new Set(notes)].join('\n')); console.log(errs.length ? `报错：\n${[...new Set(errs)].join('\n')}` : '没有报错'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
