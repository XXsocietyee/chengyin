#!/usr/bin/env node
'use strict';
// 改前改后并排：node tests/playrun/q-seen/look.js --before 改以前那一份 chengyinhub-xcx --out ../docs/dice-audit/q-seen [--only 名字,名字]
// 一张图四屏：上面两屏改前、下面两屏改后（两套外观），每屏至少 390 宽。--quick 目录：只拍改后，一屏一张 png，自己看用。
const fs = require('fs'), os = require('os'), path = require('path'), { launch } = require('../../../scripts/dice-shot/browser.js'), { buildPage } = require('../../../scripts/dice-shot/page.js');
const A = process.argv, arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, HERE = path.resolve(__dirname, '../../..'), WAS = path.resolve(arg('--before', HERE)), OUT = path.resolve(arg('--out', '.')), quick = arg('--quick', '');
const LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, errs = [], made = {};
const GL = () => { const P = WebGLRenderingContext.prototype, get = HTMLCanvasElement.prototype.getContext, draw = P.drawArrays; HTMLCanvasElement.prototype.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); }; P.drawArrays = function (...a) { if (!window.FAST || this.getParameter(this.FRAMEBUFFER_BINDING)) draw.apply(this, a); }; };
const html = (root) => { if (!made[root]) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'q-seen-')); made[root] = path.join(d, 'p.html'); const own = path.join(root, 'tests/playrun/q-seen'); if (root !== HERE) { fs.mkdirSync(own, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'demo.js'), path.join(own, 'demo.js')); } fs.writeFileSync(made[root], buildPage(own).html); } return made[root]; };
async function page(b, root, scene, look, w, h, reduced) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: quick ? 1 : 1.5 }); p.on('pageerror', (e) => errs.push(`${scene} ${look}：${e.message}`));
  await p.route(/^https?:/, (r) => (r.request().url().includes('never.test') ? undefined : r.abort())); await p.addInitScript(GL);
  await p.goto('file://' + html(root)); await p.addStyleTag({ content: '@font-face{font-family:"PingFang SC";src:local("Noto Sans CJK SC")}' });
  await p.evaluate((o) => { const s = o.h > 700 ? 34 : 0; window.CHROME_BOX = { bar: s ? 47 : 20, top: s ? 51 : 24, safe: s }; return window.SHOT.open(o); }, { scene, look, pal: 'default', pet: 'peng', w, h, reduced: !!reduced });
  p.go = (ms, draw) => p.evaluate(async ([n, d]) => { const S = window.SHOT; window.FAST = true; if (n > 60) await S.to(S.t + n - 60); window.FAST = !d; await S.to(S.t + Math.min(n, 60)); window.FAST = true; }, [ms, draw !== false]);
  return p;
}
// 名字 → [场景, 走多少毫秒, 量什么]
// 第三样是手：到点以后做什么，再走多少毫秒
const TEAR = [async () => { const S = window.SHOT, P = S.live, m = P.kid()._e.model; m.G.L.rows.forEach((r, i) => { m.tap(i); if ((r.side > 0) !== (i % 2 === 0)) m.tap(i); }); await S.to(S.t + 700); m.tap(-1); await S.to(S.t + 200); P.judge(); }, 1700];
const SHOTS = { 分类划对: ['sort4', 2400, TEAR], 短选项: ['story2', 3200], 三条: ['story3', 3200], 八个字: ['story8', 3200], 长选项: ['storylong', 3400], 分类: ['sort4', 3000], 分类长名: ['sortlong', 3000], 分类八条: ['sort8', 3000], 排序三条: ['order3', 5200], 排序: ['order4', 5200], 排序长: ['orderlong', 5200], 排序八条: ['order8', 5200], 配对: ['match3', 3000], 配对多出: ['match35', 3000], 配对长: ['matchlong', 3000], 照片横的: ['imagewide', 3000], 照片混着: ['imagemix', 3000], 照片两张: ['image2', 3000], 照片三张: ['image3', 3000], 照片四张: ['image4', 3000], 照片缺一张: ['imagelost', 3000], 照片等着: ['imagewait', 3000] };
async function one(b, root, name, look, w, h) { const [scene, ms] = SHOTS[name], p = await page(b, root, scene, look, w, h); await p.go(ms); const hand = SHOTS[name][2]; if (hand) { await p.evaluate(hand[0]); await p.go(hand[1]); } await p.waitForTimeout(700); /* 题面的淡入走真时间 */ const s = await p.screenshot({ type: 'png' }); await p.close(); return s; }
async function sheet(b, name, cells, cell) {
  const m = await b.newPage({ viewport: { width: 2 * (cell + 8) + 8, height: 400 }, deviceScaleFactor: 1.5 });
  await m.setContent(`<style>body{margin:0;background:#777;font:14px/22px "Noto Sans CJK SC";color:#fff}main{display:flex;flex-wrap:wrap;gap:8px;padding:4px 8px}img{display:block;width:${cell}px}</style><main>${cells.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`);
  await m.waitForFunction(() => [...document.images].every((i) => i.complete)); const f = path.join(OUT, `${name}.jpg`); let q = 88; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(f).size > 480 * 1024 && q > 30); await m.close(); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1024), 'KB', '质量', q + 6);
}
const pool = async (jobs, n) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) await jobs[i++](); })); };
(async () => {
  const b = await launch(), only = arg('--only', Object.keys(SHOTS).join()).split(','), jobs = [], looks = arg('--look', Object.keys(LOOKS).join()).split(','), sizes = arg('--size', '390x844,407x904,320x568').split(',').map((s) => s.split('x').map(Number));
  if (quick) { fs.mkdirSync(quick, { recursive: true }); const root = A.includes('--was') ? WAS : HERE; only.forEach((k) => looks.forEach((l) => sizes.forEach(([w, h]) => jobs.push(async () => fs.writeFileSync(path.join(quick, `${k}-${l}-${w}.png`), await one(b, root, k, l, w, h)))))); }
  else { fs.mkdirSync(OUT, { recursive: true }); only.forEach((k) => sizes.forEach(([w, h]) => (w < 390 ? [['paper', 'cyber']] : [['stardust', 'paper'], ['survival', 'cyber']]).forEach((two) => jobs.push(async () => { const c = []; for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) for (const l of two) c.push([`${say} · ${LOOKS[l]} · ${w}×${h}`, await one(b, root, k, l, w, h)]); await sheet(b, `${k}-${w}-${two.map((l) => LOOKS[l]).join('')}`, c, Math.max(390, w)); })))); }
  try { await pool(jobs, 3); } finally { await b.close(); }
  console.log(errs.length ? `报错：\n${[...new Set(errs)].join('\n')}` : '没有报错'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
