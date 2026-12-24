'use strict';
// [平均, 最长]。停着等人点、手翻的时候，每格多少毫秒（云端软件渲染，只能前后比，不是手机上的数）。ROOT=改之前的仓库 node ms.js cyber [390x844]
const path = require('path'), fs = require('fs'), os = require('os'), ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..')), SHOT = path.join(ROOT, 'chengyinhub-xcx/scripts/dice-shot');
const { bundle } = require(path.join(SHOT, 'bundle.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'));
async function lab([w, h] = [390, 844]) {
  const here = path.join(ROOT, 'artifacts-tap/lab.js'); if (!fs.existsSync(here)) { fs.mkdirSync(path.dirname(here), { recursive: true }); fs.copyFileSync(path.join(__dirname, 'lab.js'), here); }
  const b = await launch(), o = await openPage(b, { w, h, scale: 1, mounts: { '/page.html': `<!doctype html><meta charset=utf-8><body style="margin:0"><script>${bundle(here, 'LAB').replace(/<\/script/g, '<\\/script')}</script>` } }); await o.page.goto(`${SITE}/page.html`); if (o.errors.length) throw new Error(o.errors[0]); return { page: o.page, errors: o.errors, end: () => b.close() };
}
module.exports = { lab };
if (require.main === module) (async () => {
  const [, , look, wh = '390x844'] = process.argv, k = await lab(wh.split('x').map(Number));
  const R = await k.page.evaluate(async ([l, sw, sh]) => {
    const count = (gl) => { const n = { draw: 0, full: 0 }; for (const f of ['drawElements', 'drawArrays']) { const d = gl[f].bind(gl); gl[f] = (...a) => { n.draw += 1; d(...a); }; } return n; };
    const out = {}, stat = (T, n) => { const m = (i) => { const v = T.map((q) => q[i]).sort((a, b) => a - b); return [v.reduce((a, b) => a + b, 0) / v.length, v[v.length - 1]].map((x) => +x.toFixed(1)); }; return { 脚本: m(0), 画完: m(1), 每格绘制: +(n / T.length).toFixed(1) }; };
    const go = (x, n, name, before) => { const T = []; const c0 = x.n.draw; for (let i = 0; i < n; i += 1) { if (before) before(i); T.push(x.tick()); } out[name] = stat(T, x.n.draw - c0); };
    const x = await window.LAB.open(l, { sw, sh, warm: true }); x.n = count(x.gl); go(x, 1, '点下去头一格'); x.until('盖章'); x.run(200); go(x, 8, '等盖章，刚停下'); go(x, 30, '等盖章，停稳'); x.film.press(); x.until('回到票夹'); x.run(200); go(x, 8, '等回到票夹，刚停下'); go(x, 30, '等回到票夹，停稳');
    x.film.hand.go(-1); go(x, 20, '手翻'); x.run(600); x.film.hand.go(1); x.run(900); x.film.press(); go(x, 15, '合上'); 
    const y = await window.LAB.open(l, { sw, sh, seen: true }); y.n = count(y.gl); y.run(300); go(y, 8, '再进来看，刚停下'); go(y, 30, '再进来看，停稳'); return out;
  }, [look, ...wh.split('x').map(Number)]);
  for (const n in R) console.log(look, n, JSON.stringify(R[n])); if (k.errors.length) console.log(k.errors.slice(0, 3)); await k.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
