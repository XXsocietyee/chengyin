#!/usr/bin/env node
'use strict';
// 126 道题 × 四套外观 × 两种宽，真外壳里走一遍，量字框。一个页面里换数据跑，最多三个浏览器。
//   node tests/playrun/sizes/run.js --proto ../../proto            全量，十来分钟；--table 表.md 重写表的下半截，--out 目录里留 all.json
//   --id 1,2  --look paper  --w 320  --k spell                     只跑一部分，只打印不写表
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const XCX = path.resolve(__dirname, '../../..'), { buildPage } = require('../../../scripts/dice-shot/page.js');
const { trips } = require('./kits.js'), { sum } = require('./rules.js');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], SIZE = { 390: 844, 320: 693 }, FACE = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' };
const TYPE = { '.woff2': 'font/woff2', '.webp': 'image/webp', '.html': 'text/html' };
const load = () => JSON.parse(fs.readFileSync(path.join(__dirname, '题.json'), 'utf8'));

function serve(html, site) { return new Promise((ok) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); return; } const f = path.join(site, path.normalize(u)); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); }); }
const launch = () => chromium.launch({ executablePath: process.env.DICE_SHOT_BROWSER || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--force-color-profile=srgb'] });

/** 不截图时往屏幕上画的那一笔全跳过（软件显卡慢）；宠物图改成网页那一份，同源，量得到它身上哪儿有颜色 */
const INIT = () => {
  const G = WebGLRenderingContext.prototype, d = G.drawArrays; window.FAST = true; G.drawArrays = function (...a) { if (!window.FAST) d.apply(this, a); };
  const s = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { get: s.get, set(v) { const m = /^https?:.*?(\w+)(@\w+)?\.webp/.exec(v); s.set.call(this, m && !v.startsWith(location.origin) ? `/pet/${m[1]}.webp` : v); } });
};
async function openPage(b, url, scale = 1) {
  const p = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: scale }); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.addInitScript(INIT); await p.goto(url);
  await p.evaluate(async () => {
    const L = [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']].flatMap(([f, n]) => [['Regular', '100 500'], ['Bold', '501 900']].map(([w, r]) => new FontFace(f, `local("${n}-${w}")`, { weight: r }))).concat([['CyMaShan', 'mashan'], ['CyWenKai', 'wenkai-sub']].map(([n, w]) => new FontFace(n, `url(/assets/fonts/${w}.woff2)`)));
    for (const f of L) { await f.load(); document.fonts.add(f); }
  });
  return p;
}
const site = (proto) => path.join(path.resolve(proto), 'proto/run/site');
async function setup(proto) { const built = buildPage(__dirname), s = await serve(built.html || built, site(proto)); return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }; }

/** jobs：{q, look, w, trip}。每三十道换一张新页，免得攒着 */
async function batch(jobs, proto, { n = 3, each } = {}) {
  const srv = await setup(proto), todo = jobs.slice(), out = [];
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => {
    const b = await launch(); let p = null, used = 0;
    for (let j = todo.shift(); j; j = todo.shift()) {
      if (!p || used >= 30) { if (p) await p.close(); p = await openPage(b, srv.url); used = 0; } used += 1;
      let r; try { r = await p.evaluate(([q, l, w, h, t, css]) => { if (css) { const s = document.createElement('style'); s.textContent = css; document.head.append(s); } return window.WALK(q, l, w, h, t); }, [j.q, j.look, j.w, SIZE[j.w], j.trip || 0, j.css || '']); } catch (e) { r = null; out.push({ id: j.q.id, k: j.q.k, look: j.look, w: j.w, trip: j.trip || 0, err: String(e.message).split('\n')[0] }); await p.close(); p = null; }
      if (r) { const x = { id: j.q.id, k: j.q.k, look: j.look, w: j.w, trip: j.trip || 0, bad: sum(r), errs: p.errs.splice(0) }; if (each) each(x, r); out.push(x); }
    }
    await b.close();
  }));
  srv.close(); return out;
}

/* ---------- 表：四套外观一样的合成一行 ---------- */
const KIND = { spell: '选字', sort: '排序', match: '连线', classify: '分类', branch: '剧情', choice: '选择' };
function table(rows) {
  const m = new Map(); rows.forEach((x) => (x.bad || []).forEach((b) => { const key = [x.id, x.w, b.at, b.k, b.w].join('|'), o = m.get(key) || { id: x.id, k: x.k, w: x.w, at: b.at, what: b.k, where: b.w, d: 0, u: b.u, looks: new Set() }; o.looks.add(x.look); if (b.d > o.d) o.d = b.d; m.set(key, o); }));
  const L = [...m.values()].sort((a, b) => (a.what < b.what ? -1 : a.what > b.what ? 1 : b.d - a.d || a.id - b.id)), out = ['| 题号 | 题型 | 外观 | 宽 | 时刻 | 哪里 | 差 |', '|---|---|---|---|---|---|---|'], sec = []; let was = '';
  L.forEach((o) => { if (o.what !== was) { was = o.what; sec.push(`\n### ${was}\n`, ...out); } sec.push(`| ${o.id} | ${KIND[o.k]} | ${LOOKS.filter((l) => o.looks.has(l)).map((l) => FACE[l]).join(' ')} | ${o.w} | ${o.at} | ${o.where} | ${o.d}${o.u || ' px'} |`); });
  return `${sec.join('\n')}\n`;
}

async function main() {
  const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, has = (k, v) => !opt(k) || opt(k).split(',').includes(String(v));
  const jobs = load().flatMap((q) => LOOKS.flatMap((look) => [390, 320].flatMap((w) => Array.from({ length: trips(q) }, (_, trip) => ({ q, look, w, trip }))))).filter((j) => has('--id', j.q.id) && has('--look', j.look) && has('--w', j.w) && has('--k', j.q.k));
  const t0 = Date.now(); let n = 0; const rows = await batch(jobs, opt('--proto', path.join(XCX, '../../proto')), { each: () => { n += 1; if (n % 100 === 0) console.error(`${n}/${jobs.length} ${Math.round((Date.now() - t0) / 1000)} 秒`); } });
  const out = opt('--out', path.join(os.tmpdir(), 'sizes')); fs.mkdirSync(out, { recursive: true }); 
  if (opt('--merge')) JSON.parse(fs.readFileSync(opt('--merge'), 'utf8')).forEach((x) => { if (!rows.some((y) => y.id === x.id && y.look === x.look && y.w === x.w && y.trip === x.trip)) rows.push(x); });   // 只重跑一部分时，其余的用上一遍的
  fs.writeFileSync(path.join(out, opt('--name', 'all') + '.json'), JSON.stringify(rows));
  if (opt('--table')) { const f = opt('--table'), old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('<!-- 下面是量出来的 -->')[0] : ''; fs.writeFileSync(f, `${old}<!-- 下面是量出来的 -->\n${table(rows)}`); }
  const cnt = {}; rows.forEach((x) => { if (x.err) console.log('✗', x.id, x.k, x.look, x.w, x.trip, x.err); (x.errs || []).forEach((e) => console.log('页面报错', x.id, x.look, e)); (x.bad || []).forEach((b) => { const c = cnt[`${x.k} ${x.w} ${b.k}`] = cnt[`${x.k} ${x.w} ${b.k}`] || { n: 0, max: 0 }; c.n += 1; if (b.d > c.max) Object.assign(c, { max: b.d, at: `${x.id} ${x.look} ${b.at} ${b.w}` }); }); });
  Object.keys(cnt).sort().forEach((k) => console.log(k, cnt[k].n, '最重', cnt[k].max, cnt[k].at)); console.log(`${rows.length} 趟，${Math.round((Date.now() - t0) / 1000)} 秒`);
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { batch, load, setup, launch, openPage, SIZE, LOOKS, FACE, XCX, table };
