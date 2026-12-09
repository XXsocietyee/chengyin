const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/tmp/proto/prototype/web', out = process.argv[2];
const ct = (f) => f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript; charset=utf-8' : f.endsWith('.css') ? 'text/css; charset=utf-8' : f.endsWith('.json') ? 'application/json' : f.endsWith('.jpg') ? 'image/jpeg' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream';
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': ct(f) }); r.end(b); }); }).listen(8766);
(async () => {
  const b = await chromium.launch({ args: ['--disable-dev-shm-usage'] }); const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 160)));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await p.goto('http://127.0.0.1:8766/mp.html', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  await p.evaluate(() => { OVR = { style: 'survival', pal: 'default' }; tryGame('sort'); });
  await p.waitForTimeout(6500);
  const el = (await p.$('#phone')) || (await p.$('.phone'));
  await (el || p).screenshot({ path: out + '/proto-surv-sort.png' });
  const info = await p.evaluate(() => { const ph = document.querySelector('#phone') || document.body; const cvs = [...document.querySelectorAll('canvas')].map(c => ({cls: c.className, w: c.width, h: c.height, vis: getComputedStyle(c).display + '/' + getComputedStyle(c).opacity})); return { fam: S && S.fam, pal: S && S.pal, look: ph.dataset && ph.dataset.look, cvs, card: (document.querySelector('.gtry') || {}).getBoundingClientRect && document.querySelector('.gtry').getBoundingClientRect().top, phoneTop: ph.getBoundingClientRect().top }; });
  console.log(JSON.stringify(info));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
