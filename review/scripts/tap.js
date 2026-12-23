'use strict';
// 真外壳在浏览器里量：每个能点的地方多大（宽或高小于 44 报出来）、中心点有没有被别的东西盖住（不参与点击的不算）。
// QROOT=仓库 node tap.js 320x568 [主题,…]   场景用 tests/playrun/fit-320/shell
const fs = require('fs'), os = require('os'), path = require('path'), { chromium } = require('playwright');
const X = path.join(path.resolve(process.env.QROOT), 'chengyinhub-xcx'), DIR = path.join(X, 'tests/playrun/fit-320/shell');
const { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js')), scenes = require(path.join(DIR, 'demo.js')).scenes;
const [w, h] = (process.argv[2] || '320x568').split('x').map(Number), LOOKS = (process.argv[3] || 'stardust,paper,cyber,survival').split(',');
(async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tap-')), 'p.html'), b0 = buildPage(DIR); fs.writeFileSync(f, b0.html || b0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), out = {};
  const jobs = LOOKS.flatMap((look) => ['lines', 'six', 'match6', 'choice', 'story', 'storylong', 'std-match', 'std-choice'].filter((s) => scenes[s]).map((scene) => [look, scene]));
  await Promise.all([1, 2, 3].map(async () => { for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [look, scene] = j, p = await b.newPage({ viewport: { width: w, height: h } }); await p.route(/^https?:/, (r) => r.abort()); await p.addInitScript(() => { WebGLRenderingContext.prototype.drawArrays = () => {}; }); await p.goto('file://' + f);   /* 只量不看，不真画 */
    await p.evaluate(async (o) => { await window.SHOT.open(o); await window.SHOT.to(4200); }, { scene, look, pal: 'default', pet: 'peng', w, h });
    const L = await p.evaluate(() => { const R = []; document.querySelectorAll('*').forEach((e) => { const n = e._n; if (!n || !n.on || !n.on.tap) return; const r = e.getBoundingClientRect(); if (!r.width || r.top >= innerHeight || r.bottom <= 0) return; const c = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, r.top + r.height / 2)); let t = c, ok = false; while (t) { if (t === e) ok = true; t = t.parentElement; } R.push({ n: String(n.at['aria-label'] || e.textContent || e.className).trim().slice(0, 14), cls: String(e.className).split(' ')[0], w: Math.round(r.width), h: Math.round(r.height), by: ok ? '' : String((c || {}).className).split(' ')[0] }); }); return R; });
    L.forEach((x) => { const k = Math.min(x.w, x.h) < 44 ? `小：${scene} .${x.cls} ${x.w}×${x.h}` : ''; if (k) (out[k] = out[k] || new Set()).add(look); if (x.by) { const q = `上面是 .${x.by}：${scene} .${x.cls}`; (out[q] = out[q] || new Set()).add(look); } }); await p.close();
  } })); await b.close(); Object.keys(out).sort().forEach((k) => console.log(' ', k, [...out[k]].join())); console.log(`${w}×${h} 量完`);
})();
