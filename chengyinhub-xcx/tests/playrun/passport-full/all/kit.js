// 把四套和平页真的跑进浏览器（软件渲染），样例用 tests/playrun/passport-samples.js。FONT=<放 noto-sans-sc 的 woff2 的目录>，没有就用系统的字
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '../../../../..')), type = { '.js': 'text/javascript', '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
async function launch() {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith('/font/') ? path.join(process.env.FONT || '/none', u.slice(6)) : u === '/page' ? path.join(__dirname, 'page.html') : path.join(ROOT, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(f)] || 'text/html' }); r.end(d); }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  return { errs, async open({ size = [390, 844], dpr = 1.5, view = 0, ...o }) { const [W, H] = size, p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: view || dpr })).newPage(); p.on('pageerror', (e) => errs.push(`${o.name} ${e.message}`)); p.on('console', (m) => { if (/WebGL|GL_INVALID/.test(m.text()) && !/GPU stall/.test(m.text())) errs.push(`${o.name} ${m.text()}`); }); await p.goto(`http://127.0.0.1:${srv.address().port}/page`); const info = await p.evaluate((a) => (a.look === 'flat' ? flat(a) : start(a)), { W, H, dpr, ...o }); return { p, info }; }, async close() { await b.close(); srv.close(); } };
}
module.exports = { launch };
