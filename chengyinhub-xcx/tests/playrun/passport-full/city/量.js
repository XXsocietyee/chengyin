'use strict';
/* 备一本、备一面、翻一格各多少毫秒。node 量.js 玩家 [处理器放慢几倍]；ROOT=另一份仓库 可以拿改之前的比。
   显卡是软件的，画一格只算提交那几毫秒；都是云端机器的数，不是手机的 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '../../../../..')), [who = '全有', slow = '1'] = process.argv.slice(2), FONT = process.env.FONT, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const mid = (L, q = .5) => { const a = L.slice().sort((x, y) => x - y); return +(a[Math.min(a.length - 1, Math.floor(a.length * q))] || 0).toFixed(1); };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(u === '/font.woff2' ? FONT : path.join(ROOT, u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(u)] || 'application/octet-stream' }); r.end(e ? '' : d); }); }).listen(0); await new Promise((ok) => srv.on('listening', ok));
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), all = [], tops = []; let last;
  for (let i = 0; i < 5; i += 1) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }); if (+slow > 1) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +slow });
    await p.goto(`http://127.0.0.1:${srv.address().port}/chengyinhub-xcx/tests/playrun/passport-full/city/page.html`); const f = await p.evaluate((a) => start(a), { who, sw: 390, sh: 844, dpr: 1.5, font: FONT && '/font.woff2' }); all.push(f.all); tops.push(f.top[0][0]); last = f;
    if (i === 4) { const R = await p.evaluate(async () => {
      const K = book.sheets || 0; if (!K) return null; const load_ = [], gap = [], flip = []; let peak = 0; const count = () => { peak = Math.max(peak, live.size); };
      const T0 = live.size - K; for (let i = 0; i < K; i += 1) book.drop(i);
      for (let n = 0; n < 3; n += 1) for (let i = 0; i < K; i += 1) { reset(); const t = performance.now(); await book.load(i); load_.push((performance.now() - t) / 2); blocks.forEach((q) => gap.push(q[0])); count(); if (i > 2) book.drop(i - 3); }
      for (let i = 0; i < K; i += 1) await book.load(i);
      for (let i = 0; i <= K; i += 1) for (let a = 4; a < 172; a += 8) { const t = performance.now(); book.shot({ a: 7, low: i + 1, leaves: [...(i ? [{ i: i - 1, t: H, k: 0, tw: 0, rest: true }] : []), { i, t: a, k: 0, tw: 0 }], cast: [80, 40, .3], shade: [0, 1, 0], clock: 9000 + a }); flip.push(performance.now() - t); }
      return { load_, gap, flip, base: T0, peak, MB: bytes() };
    }); if (R) console.log(who, `慢 ${slow} 倍`, '备一面 中位', mid(R.load_), '最久', mid(R.load_, 1), '｜备的时候一口气 95%', mid(R.gap, .95), '最久', mid(R.gap, 1), '｜手翻一格提交 中位', mid(R.flip), '最久', mid(R.flip, 1), '｜显卡里别的', R.base, '张，各站最多', R.peak - R.base, '张，共', R.MB, 'MB'); }
    await p.close();
  }
  console.log(who, `慢 ${slow} 倍`, '备一本 五次', all.join('、'), '中位', mid(all), '｜一口气最久', mid(tops), JSON.stringify(last.top)); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
