#!/usr/bin/env node
'use strict';
// 照 q-seen/look.js 的办法拍。先在两份里都跑 node tests/playrun/m5-0/gen.js。
//   空屏改前改后：node tests/playrun/hint-q/look.js --before 改以前那一份 chengyinhub-xcx --out ../docs/dice-audit/hint-q
//   自己看用：    node tests/playrun/hint-q/look.js --quick 目录 [--was --before …] --only 名字 --look 外观 --size 390x844
const fs = require('fs'), os = require('os'), path = require('path'), { launch } = require('../../../scripts/dice-shot/browser.js'), { buildPage } = require('../../../scripts/dice-shot/page.js');
const A = process.argv, arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, HERE = path.resolve(__dirname, '../../..'), WAS = path.resolve(arg('--before', HERE)), OUT = path.resolve(arg('--out', '.')), quick = arg('--quick', '');
const LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, errs = [], made = {};
const GL = () => { let r = 7; Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; const P = WebGLRenderingContext.prototype, get = HTMLCanvasElement.prototype.getContext, draw = P.drawArrays; HTMLCanvasElement.prototype.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); }; P.drawArrays = function (...a) { if (!window.FAST || this.getParameter(this.FRAMEBUFFER_BINDING)) draw.apply(this, a); }; };
const html = (root) => { if (!made[root]) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hint-q-')), own = path.join(root, 'tests/playrun/hint-q'); made[root] = path.join(d, 'p.html'); if (root !== HERE) { fs.mkdirSync(own, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'demo.js'), path.join(own, 'demo.js')); } fs.writeFileSync(made[root], buildPage(own).html); } return made[root]; };
async function page(b, root, scene, look, w, h, k) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: k || (quick ? 1 : 1.5) }); p.on('pageerror', (e) => errs.push(`${scene} ${look}：${e.message}`));
  await p.route(/^https?:/, (r) => r.abort()); await p.addInitScript(GL);
  await p.goto('file://' + html(root)); await p.addStyleTag({ content: '@font-face{font-family:"PingFang SC";src:local("Noto Sans CJK SC")}' });
  await p.evaluate((o) => { const s = o.h > 700 ? 34 : 0; window.CHROME_BOX = { bar: s ? 47 : 20, top: s ? 51 : 24, safe: s }; return window.SHOT.open(o); }, { scene, look, pal: 'default', pet: 'peng', w, h, reduced: false });
  p.go = (ms) => p.evaluate(async (n) => { const S = window.SHOT; window.FAST = true; if (n > 60) await S.to(S.t + n - 60); window.FAST = false; await S.to(S.t + Math.min(n, 60)); window.FAST = true; }, ms);
  return p;
}
// 停着的画布叫醒一帧、重画一遍，不然截到空的
async function paint(p) {
  await p.evaluate(() => { const k = window.SHOT.live.kid(); if (k.r) k.r.kick(); if (k._e) k._e.kick(); }); await p.go(48);
  await p.evaluate(() => { const k = window.SHOT.live.kid(); window.FAST = false; if (k.pen && k.m && k.m.height) k.pen.paint(k.m.g, k.m.height); if (k.play) { const { m, now } = k.play.state(); m.draw(now ? now() : window.SHOT.t / 1000); } window.FAST = true; });
}
const FEW = { 两条选项: 'pick2', 多选两条: 'multi2', 两张图: 'image2', 三条排序: 'order3', 两对连线: 'match2', 一词两空: 'spell2', 两条分类: 'sort2' };
const sceneOf = (k) => FEW[k] || k;
async function one(b, root, name, look, w, h, ms) { const p = await page(b, root, sceneOf(name), look, w, h); await p.go(ms || 3000); await paint(p); await p.waitForTimeout(500); /* 题面的淡入走真时间 */ const s = await p.screenshot({ type: 'png' }); await p.close(); return s; }
async function sheet(b, name, cells, cell, cols) {
  const m = await b.newPage({ viewport: { width: cols * (cell + 8) + 8, height: 400 }, deviceScaleFactor: 1.2 });
  await m.setContent(`<style>body{margin:0;background:#777;font:14px/22px "Noto Sans CJK SC";color:#fff}main{display:flex;flex-wrap:wrap;gap:8px;padding:4px 8px}img{display:block;width:${cell}px}</style><main>${cells.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`);
  await m.waitForFunction(() => [...document.images].every((i) => i.complete)); const f = path.join(OUT, `${name}.jpg`); let q = 76; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(f).size > 480 * 1024 && q > 30); await m.close(); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1024), 'KB', '质量', q + 6);
}
const pool = async (jobs, n) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) await jobs[i++](); })); };
module.exports = { paint, page, sheet, pool, launch, errs, LOOKS, HERE, WAS, OUT, arg, html };
if (require.main === module) (async () => {
  const b = await launch(), only = arg('--only', Object.keys(FEW).join()).split(','), jobs = [], looks = arg('--look', Object.keys(LOOKS).join()).split(','), sizes = arg('--size', '390x844,407x904,430x932').split(',').map((s) => s.split('x').map(Number)), ms = Number(arg('--ms', 3000));
  if (quick) { fs.mkdirSync(quick, { recursive: true }); const root = A.includes('--was') ? WAS : HERE; html(root); only.forEach((k) => looks.forEach((l) => sizes.forEach(([w, h]) => jobs.push(async () => fs.writeFileSync(path.join(quick, `${k}-${l}-${w}.png`), await one(b, root, k, l, w, h, ms)))))); }
  else { fs.mkdirSync(OUT, { recursive: true }); html(WAS); html(HERE); only.forEach((k) => sizes.forEach(([w, h]) => [['stardust', 'paper'], ['survival', 'cyber']].forEach((two) => jobs.push(async () => { const c = []; for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) for (const l of two) c.push([`${say} · ${LOOKS[l]} · ${w}×${h}`, await one(b, root, k, l, w, h, ms)]); await sheet(b, `空屏-${k}-${w}-${two.map((l) => LOOKS[l]).join('')}`, c, Math.max(390, w), 2); })))); }
  try { await pool(jobs, 3); } finally { await b.close(); }
  console.log(errs.length ? `报错：\n${[...new Set(errs)].join('\n')}` : '没有报错'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
