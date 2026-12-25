'use strict';
/* 城市那本每一面的截图。node 看.js '<JSON>'
   {"who":"全有","size":[390,844],"out":"文件名"}  停在每个跨页各一张，拼成一张；"full":1 先叫 load 换成满的
   {"at":["pass:2500","press:300"]} 演到那一刻；"one":1 只有一张照片；"crop":0 整屏；"dpr" 屏幕倍数；"cols" 几列 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../../../..'), o = { who: '全有', size: [390, 844], dpr: 1.5, cols: 4, crop: 1, ...JSON.parse(process.argv[2] || '{}') }, [sw, sh] = o.size, FONT = process.env.FONT;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(u === '/font.woff2' ? FONT : path.join(ROOT, u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(u)] || 'application/octet-stream' }); r.end(e ? '' : d); }); }).listen(0);
  await new Promise((ok) => srv.on('listening', ok)); const base = `http://127.0.0.1:${srv.address().port}`, b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  const p = await b.newPage({ viewport: { width: sw, height: sh } }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text()));
  await p.goto(`${base}/chengyinhub-xcx/tests/playrun/passport-full/city/page.html`); const info = await p.evaluate((a) => start(a), { ...o, sw, sh, font: FONT && '/font.woff2' }); console.log(o.who, o.size.join('×'), JSON.stringify(info));
  const cells = []; const top = o.crop ? Math.max(0, info.title - 6) : 0, snap = () => p.evaluate(([top, crop]) => { const c = document.querySelector('canvas'), k = c.width / c.clientWidth, h = Math.round(crop ? c.clientWidth * 1.36 * k : c.height), q = document.createElement('canvas'); q.width = c.width; q.height = h; q.getContext('2d').drawImage(c, 0, -Math.round(top * k)); return q.toDataURL('image/jpeg', .93); }, [top, o.crop]);
  if (o.at) for (const s of o.at) { const [k, t] = s.split(':'); await p.evaluate(([k, t]) => { const T = load(RP + 'times.js'); book.scene(k, t, T.from[k] + t); }, [k, +t]); cells.push([s, await snap()]); }
  else for (let s = 0; s < info.K + 2; s += 1) { if (o.full) await p.evaluate(async (s) => { await book.load(s - 1); await book.load(s); }, s); await p.evaluate((s) => at(s), s); cells.push([s < info.K ? `第 ${s + 1} 个跨页` : s === info.K ? '盖章' : '清点', await snap()]); }
  if (o.out) { const w = o.wide || 480 * Math.min(o.cols, cells.length), q = await b.newPage({ viewport: { width: w, height: 400 } }); await q.setContent(`<body style="margin:0;background:#222;color:#fff;font:14px sans-serif;display:grid;grid-template-columns:repeat(${Math.min(o.cols, cells.length)},minmax(0,1fr));gap:6px">` + cells.map(([s, u]) => `<div>${o.who}　${s}<img style="width:100%;display:block" src="${u}"></div>`).join('')); await q.waitForTimeout(300); await q.screenshot({ path: path.isAbsolute(o.out) ? o.out : path.join(__dirname, o.out + '.jpg'), type: 'jpeg', quality: 86, fullPage: true }); }
  await p.evaluate(() => book.off()); console.log('关掉以后显卡里还剩', await p.evaluate(() => live.size), '张'); await b.close(); srv.close(); console.log(errs.length ? '报错：\n' + [...new Set(errs)].join('\n').slice(0, 2500) : '没有报错');
})().catch((e) => { console.error(e); process.exit(1); });
