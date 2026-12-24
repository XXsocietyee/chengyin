// 左边网页定稿，右边小程序，同一份 trip、同样的照片、同一毫秒。
//   git worktree add ../web 85bab4f3
//   node compare.js <../web/proto/run/site> <输出目录> '<JSON>'
// at:["pass:620"] 指定时刻拼一张图（tag 名字、cols 几对一行、crop [x,y,w,h]）；video:[第几份, 共几份] 逐格出图；size [390,844]；dpr
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const [, , web, out, js] = process.argv, o = JSON.parse(js || '{}'), repo = path.resolve(__dirname, '../..');
const [W, H] = o.size || [390, 844], dpr = o.dpr || 1.5;
const names = ['旧书店', '没有灯的窗', '一把旧钥匙', '停摆的钟', '阁楼的箱子', '没寄出的信', '最后一班船', '钟楼'];
const trip = { id: '9000001', serial: '000001', date: '2026.12.23', year: '26', route: '最后一件失物', from: names[0], to: names[7], done: 8, total: 8, km: '2.4', dice: [{ n: 15, ok: true }, { n: 9, ok: true }, { n: 16, ok: true }], said: '', stops: names, photos: [{ url: '', mine: true }, { url: '', mine: true }] };
const photos = ['/web/assets/sample/s2.jpg', '/web/assets/sample/clock.jpg'], T = require(path.join(repo, 'chengyinhub-xcx/pages/playrun/components/run-passport/times.js'));
const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (/rmap\/.*-(schematic|city)\.json/.test(u)) { r.writeHead(404); return r.end(); } const f = u.startsWith('/web/') ? path.join(web, u.slice(4)) : u.startsWith('/repo/') ? path.join(repo, u.slice(5)) : path.join(__dirname, u); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
const spans = (fps, hold) => { const L = []; let idle = 0; for (const n of ['pass', 'press', 'tally', 'home']) { for (let t = 0; t < T[n].ms; t += 1000 / fps) L.push([n, t, idle]); if (n === 'pass' || n === 'tally') for (let q = 0; q < hold; q += 1000 / fps) { idle += 1000 / fps; L.push([n, T[n].ms, idle]); } } return L; };
(async () => {
  await new Promise((r) => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}`; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [], tap = (p, n) => { p.on('pageerror', (e) => errs.push(`${n} ${e.message}`)); p.on('console', (m) => { if ((m.type() === 'error' || /WebGL|GL_INVALID/.test(m.text())) && !/Failed to load|ERR_|GPU stall/.test(m.text())) errs.push(`${n} ${m.text()}`); }); };
  const page = async (w, h, d = dpr) => (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d })).newPage();
  const m = await page(W, H); tap(m, '小程序'); await m.goto(base + '/test.html');
  const info = await m.evaluate((a) => miniBook(a), { trip, look: 'survival', photos, W, H, dpr, extra: o.extra }); if (o.log) console.log(JSON.stringify({ all: info.all, uniforms: info.most, laps: info.laps, wide: info.wide, memoryMB: info.memory.map((v) => +(v / 1048576).toFixed(1)), error: info.error, cues: info.cues }));
  if (o.cost) { await require('./cost.js')(m, o, T); await b.close(); srv.close(); return; }
  let w = null, clip = null;
  if (!o.solo) {
    w = await page(1500, Math.max(900, H + 60)); tap(w, '网页'); await w.goto(base + '/web/index.html'); await w.waitForFunction(() => window.RP && document.fonts.status === 'loaded');
    await w.addScriptTag({ path: path.join(__dirname, 'web.js') }); const f = await w.evaluate((a) => webBook(a), { trip, photos, W, H }); if (o.log) console.log('摆法 网页', JSON.stringify(f), '小程序', JSON.stringify(info.F));
    const r = await w.locator('#ph').boundingBox(); clip = { x: r.x, y: r.y, width: W, height: H };
  }
  const two = async (n, t, idle, kind) => {
    const pair = [], late = n === 'home' && t >= T.home.rise[0]; let tick = null;
    if (w) { await w.evaluate(async ([a, c, d]) => { webFrame(a, c, d); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, [n, t, idle]); pair.push(await w.screenshot({ clip, ...kind })); if (late) { await w.evaluate(() => { webTicket(1); document.documentElement.style.background = document.body.style.background = 'transparent'; for (let e = ph(); e; e = e.parentElement) e.style.background = 'transparent'; document.querySelector('.fin-l.on').style.background = 'transparent'; }); tick = (await w.screenshot({ clip, type: 'png', omitBackground: true })).toString('base64'); await w.evaluate(() => webTicket(0)); } }
    const q = await m.evaluate(async ([a, c, d, k]) => { const s = miniFrame(a, c, d); let e = document.getElementById('tk'); if (!e) { e = document.createElement('img'); e.id = 'tk'; e.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%'; document.body.append(e); } e.style.display = k ? '' : 'none'; if (k) { e.src = 'data:image/png;base64,' + k; await e.decode(); } return s; }, [n, t, idle, tick]);
    if (q.error) errs.push(`${n}:${t} 错误码 ${q.error}`); pair.push(await m.screenshot(kind)); return { pair, q };
  };
  if (o.video) {
    const L = spans(o.fps || 30, o.hold || 600), n = Math.ceil(L.length / o.video[1]), a = o.video[0] * n; let i = a;
    for (const [k, t, idle] of L.slice(a, a + n)) { const { pair } = await two(k, t, idle, { type: 'jpeg', quality: 88 }); pair.forEach((v, j) => fs.writeFileSync(path.join(out, `${j ? 'mini' : 'web'}-${String(i).padStart(4, '0')}.jpg`), v)); i += 1; }
    await b.close(); srv.close(); console.log(i - a, '格', errs.length ? '报错\n' + [...new Set(errs)].join('\n').slice(0, 2000) : 'WebGL 错误 0'); return;
  }
  const pics = []; for (const s of o.at) { const [n, t, i] = s.split(':'); const { pair, q } = await two(n, +t, +(i || 0), { type: 'png' }); pics.push({ s, pair, q }); }
  const j = await page(400, 300, 1), cols = o.cols || 5;
  // 差多少：每个像素三个通道差的平均（0～255）
  const diffs = await j.evaluate(async (L) => { const px = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }; const R = []; for (const [a, c] of L) { if (!c) { R.push(0); continue; } const p = await px(a), q = await px(c); let s = 0; for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); R.push(+(s / (p.length / 4 * 3)).toFixed(2)); } return R; }, pics.map((p) => p.pair.map((v) => 'data:image/png;base64,' + v.toString('base64'))));
  console.log(pics.map((p, i) => `${p.s} 差${diffs[i]} 画${p.q.calls}`).join('  '));
  if (o.raw) pics.forEach((p) => p.pair.forEach((v, i) => fs.writeFileSync(path.join(out, `${p.s.replace(/:/g, '-')}-${p.pair.length > 1 && !i ? 'web' : 'mini'}.png`), v)));
  await j.setViewportSize({ width: o.wide || 1900, height: 600 });
  const cr = o.crop ? `aspect-ratio:${o.crop[2]}/${o.crop[3]};object-fit:none` : '';
  await j.setContent(`<body style="margin:0;background:#222;color:#ddd;font:14px sans-serif;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;padding:8px">` + pics.map((p) => `<div><div>${p.s.replace(':', ' ')} 毫秒</div><div style="display:flex;gap:2px">${p.pair.map((v) => `<img style="width:${100 / p.pair.length}%;${cr}" src="data:image/png;base64,${v.toString('base64')}">`).join('')}</div></div>`).join('')); await j.waitForTimeout(200);
  await j.screenshot({ path: path.join(out, `${o.tag || '并排'}.jpg`), type: 'jpeg', quality: o.q || 78, fullPage: true });
  await b.close(); srv.close(); console.log(errs.length ? '报错\n' + [...new Set(errs)].join('\n').slice(0, 3000) : 'WebGL 错误 0');
})().catch((e) => { console.error(e); process.exit(1); });
