// 每一面截图。node shot.js <网页样例 site 目录> <输出目录> '<JSON：{who:["全有"], size:[390,844], crop, scenes:["pass:2600"], turn:[[0,60]]}>'
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [, , web, out, js] = process.argv, o = JSON.parse(js || '{}'), repo = path.resolve(__dirname, '../../../../..'), [W, H] = o.size || [390, 844], dpr = o.dpr || 2, type = { '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith('/web/') ? path.join(web, u.slice(4)) : u.startsWith('/repo/') ? path.join(repo, u.slice(5)) : path.join(__dirname, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise((r) => srv.listen(0, r)); fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: o.out || dpr })).newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/WebGL|GL_INVALID/.test(m.text()) && !/GPU stall/.test(m.text())) errs.push(m.text()); }); await p.goto(`http://127.0.0.1:${srv.address().port}/view.html`);
  const S = '/web/assets/sample/', swap = { '/images/home-hero-club.jpg': S + 's1.jpg', '/images/index-figma/nearby-card.jpg': S + 's3.jpg', '/images/home-hero-shop.jpg': S + 's5.jpg', '/images/home-hero-friends.jpg': S + 's6.jpg', '/images/index-figma/reco-hero.jpg': S + 's7.jpg', '/images/home-banner-2.jpg': S + 's8.jpg' };
  for (const who of o.who || ['全有']) {
    const i = await p.evaluate((a) => openBook(a), { who, W, H, dpr, look: o.look, swap: o.swap ? swap : {} }); console.log(who, JSON.stringify({ all: i.all, worst: i.worst, rests: i.rests, sheets: i.sheets, memMB: [i.mem.now, i.mem.peak].map((v) => Math.round(v / 1048576)), tex: i.tex, error: i.error })); if (o.laps) console.log(JSON.stringify(i.by));
    const clip = o.crop === false ? undefined : { x: 0, y: H * .2, width: W, height: H * .7 }, snap = (n) => p.screenshot({ path: path.join(out, `${who}-${n}.png`), clip });
    for (const s of o.scenes || []) { const [n, t] = s.split(':'); const e = await p.evaluate(([a, c]) => frame(a, c), [n, +t]); if (e) errs.push(`${who} ${s} ${e}`); await snap(`${n}${t}`); }
    if (!o.only) for (let n = 0; n < i.sheets + 2; n += 1) { if (n < i.sheets) { const f = await p.evaluate((v) => fill(v), n); console.log(`  第 ${n} 张`, JSON.stringify(f)); } const e = await p.evaluate((v) => spread(v), n); if (e) errs.push(`${who} ${n} ${e}`); await snap(n); }
    for (const [n, t, k] of o.turn || []) { const e = await p.evaluate((a) => turning(...a), [n, t, k]); if (e) errs.push(`翻 ${n} ${e}`); await snap(`翻${n}-${t}`); }
    const left = await p.evaluate(() => { book.off(); return mem.now; }); if (left) errs.push(`${who} 关掉还剩 ${left}`);
  }
  await b.close(); srv.close(); console.log(errs.length ? '报错\n' + errs.join('\n') : 'WebGL 错误 0'); if (errs.length) process.exitCode = 1;
})();
