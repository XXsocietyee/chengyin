// 左边网页版，右边小程序版，同一份 trip、同样的照片、同一时刻。
//   node compare.js <末世那支的 proto/run/site> <finale/book-turn 的 proto/run> <输出目录> <survival|paper> '<JSON：{size, at:["pass:620"], tag}>'
// 网页版来自 finale/pass-survival（末世）和 finale/book-turn（纸本，新时刻），用 git worktree 取，不改它们
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const [, , surv, turn, out, look, js] = process.argv, o = JSON.parse(js || '{}'), repo = path.resolve(__dirname, '../..');
const [W, H] = o.size || [390, 844], dpr = 2, web = look === 'paper' ? path.join(turn, 'site') : surv;
const trip = { id: '9000001', serial: '000001', date: '2026.12.23', year: '26', route: '最后一件失物', from: '旧书店', to: '钟楼', done: 8, total: 8, km: '2.4', dice: [{ n: 15, ok: true }, { n: 9, ok: true }, { n: 16, ok: true }], said: '', photos: [{ url: '', mine: true }, { url: '', mine: true }] };
const photos = ['/web/assets/sample/s2.jpg', '/web/assets/sample/clock.jpg'];
const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (/rmap\/.*-(schematic|city)\.json/.test(u)) { r.writeHead(404); return r.end(); } const f = u.startsWith('/web/') ? path.join(web, u.slice(4)) : u.startsWith('/repo/') ? path.join(repo, u.slice(5)) : path.join(__dirname, u); fs.readFile(f, (e, d) => { if (!e && u === '/web/run.js') d = String(d).replace('F = fit(Z, 96)', 'F = Object.assign(fit(Z, 96), window.miniF)'); /* 小程序的 kit.js 没给底下的按钮留高，两边用同一个摆法 */ if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise((r) => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}`; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [], tap = (p, n) => { p.on('pageerror', (e) => errs.push(`${n} ${e.message}`)); p.on('console', (m) => { if ((m.type() === 'error' || /WebGL|GL_INVALID/.test(m.text())) && !/Failed to load|ERR_|GPU stall/.test(m.text())) errs.push(`${n} ${m.text()}`); }); };
  const open = async (w, h) => (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })).newPage();
  const m = await open(W, H); tap(m, '小程序'); await m.goto(base + '/test.html');
  const info = await m.evaluate((a) => miniBook(a), { trip, look, photos, W, H, dpr, backdrop: o.backdrop }); console.log(JSON.stringify({ all: info.all, uniforms: info.most, laps: info.laps, wide: info.wide, memoryMB: info.memory.map((v) => Math.round(v / 1048576)), error: info.error, cues: info.cues }));
  const times = await m.evaluate(() => miniLoad('times'));
  let w = null, clip = null;
  if (!o.solo) {
    w = await open(1500, Math.max(900, H + 60)); tap(w, '网页'); await w.goto(base + '/web/index.html'); await w.waitForFunction(() => window.RP && document.fonts.status === 'loaded');
    if (look !== 'paper') { for (const f of ['book-time.js', 'book-bg.js']) await w.addScriptTag({ content: fs.readFileSync(path.join(turn, 'src/fin', f), 'utf8') }); }
    await w.addScriptTag({ content: `window.times=${JSON.stringify(times)};window.miniF=${JSON.stringify(info.F)};window.kitPose=(q,a,Z)=>{const module={exports:{}};${fs.readFileSync(path.join(repo, 'chengyinhub-xcx/pages/playrun/components/run-passport/kit.js'), 'utf8')};return module.exports.pose(q,a,Z);};` });
    if (look !== 'paper') await w.addScriptTag({ content: `const P_=times.pass;window.miniOpen=t=>Math.max(0,Math.min(1,(t-P_.open[0])/(P_.open[1]-P_.open[0])))*2330;window.miniSway=s=>{const e=Math.pow(1-Math.min(1,s/2330),1.5),w=s/1000*6.28/1.25;return[Math.sin(w+.5)*.62*e,Math.cos(w*.93+1.1)*.20*e];};` });
    await w.addScriptTag({ path: path.join(__dirname, 'web.js') }); await w.evaluate((a) => webBook(a), { trip, look, photos, W, H, times });
    const r = await w.locator('#ph').boundingBox(); clip = { x: r.x, y: r.y, width: W, height: H };
  }
  if (o.hand) { // 只看小程序：手翻的几个样子，和每样东西单独那一张
    const T = 172.4, k = 1 / (W * .92 / 1.63), poses = { 平放第一页: { low: 0, leaves: [] }, 掀起三十度: { low: 1, leaves: [{ i: 0, t: 12, k: .6 * k, tw: .42 }], cast: [150, 40, .3] }, 过半往左偏: { low: 1, leaves: [{ i: 0, t: 80, k: .7 * k, tw: -.42 }], cast: [90, 45, .46] }, 往回翻: { low: 1, leaves: [{ i: 0, t: 140, k: -.5 * k, tw: .42 }], shade: [120, 40, .4] }, 停在第二页: { low: 1, leaves: [{ i: 0, t: T, k: 0, tw: 0, rest: true }] }, 最后一张掀一点: { low: 2, leaves: [{ i: 0, t: T, k: 0, tw: 0, rest: true }, { i: 1, t: 8, k: .5 * k, tw: .2 }], cast: [160, 40, .3] }, 揭走一张: { low: 1, hide: 'snap0', leaves: [{ i: 0, t: T, k: 0, tw: 0, rest: true }] }, 揭走照片: { low: 0, hide: 'photo0', leaves: [] } }, cells = [];
    for (const [n, p] of Object.entries(poses)) { const e = await m.evaluate((q) => miniShot(q), { a: 7, cast: [0, 1, 0], shade: [0, 1, 0], ...p }); if (e) errs.push(`${n} 错误码 ${e}`); cells.push([n, 'data:image/png;base64,' + (await m.screenshot()).toString('base64')]); }
    // 倒着拨、跳着拨，同一刻要一模一样
    const grab = async (n, t) => { await m.evaluate(([a, c]) => miniFrame(a, c), [n, t]); return (await m.screenshot()).toString('base64'); }, S = [['pass', 1800], ['press', 300], ['press', 620], ['tally', 2000], ['home', 400]], one = []; for (const q of S) one.push(await grab(...q)); for (let i = S.length - 1; i >= 0; i--) { if (await grab(...S[i]) !== one[i]) errs.push(`${S[i]} 倒着拨不一样`); }
    cells.push(['倒拨', 'data:image/png;base64,' + one[2]]);
    for (const t of info.things) { const r = await m.evaluate((q) => miniLift(q), t.id); console.log(t.id, t.name, 's' + t.s, [t.x, t.y, t.w, t.h, t.rz].map((v) => v.toFixed(1)).join(' '), '大图', r.size.join('×')); if (r) cells.push([t.id, r.url]); }
    const v = await open(1600, 600); await v.setContent(`<body style="margin:0;background:#555;color:#fff;font:14px sans-serif;display:grid;grid-template-columns:repeat(8,1fr);gap:8px;padding:8px">` + cells.map(([n, u]) => `<div>${n}<img style="width:100%;display:block" src="${u}"></div>`).join('')); await v.waitForTimeout(200); await v.screenshot({ path: path.join(out, `${look}-hand.jpg`), type: 'jpeg', quality: 78, fullPage: true });
    await b.close(); srv.close(); console.log(errs.length ? '报错\n' + errs.join('\n') : 'WebGL 错误 0'); return;
  }
  const list = o.at || ['pass:0', 'pass:620', 'pass:1200', 'pass:1800', 'pass:3000', 'press:400', 'press:560', 'press:620', 'press:900', 'press:1700', 'tally:300', 'tally:600', 'tally:1200', 'tally:2620', 'home:400', 'home:760', 'home:1160'], pics = [];
  for (const s of list) {
    const [n, t] = s.split(':'), pair = [];
    if (w) { await w.evaluate(async ([a, c]) => { webFrame(a, c); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, [n, +t]); pair.push(await w.screenshot({ clip, type: 'png' })); }
    const q = await m.evaluate(([a, c]) => miniFrame(a, c), [n, +t]); if (q.error) errs.push(`${s} 错误码 ${q.error}`); pair.push(await m.screenshot({ type: 'png' })); pics.push({ s, pair, calls: q.calls });
  }
  // 差多少：每个像素三个通道差的平均（0～255）
  const j = await open(400, 300), cols = o.cols || Math.min(list.length, 5);
  const diffs = await j.evaluate(async (L) => { const px = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }; const R = []; for (const [a, c] of L) { if (!c) { R.push(0); continue; } const p = await px(a), q = await px(c); let s = 0; for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); R.push(+(s / (p.length / 4 * 3)).toFixed(2)); } return R; }, pics.map((p) => p.pair.map((v) => 'data:image/png;base64,' + v.toString('base64'))));
  pics.forEach((p, i) => console.log(p.s, '差', diffs[i], '画了', p.calls));
  if (o.raw) pics.forEach((p) => p.pair.forEach((v, i) => fs.writeFileSync(path.join(out, `${look}-${p.s.replace(':', '-')}-${p.pair.length > 1 && !i ? 'web' : 'mini'}.png`), v)));
  await j.setViewportSize({ width: o.wide || 1500, height: 600 });
  await j.setContent(`<body style="margin:0;background:#222;color:#ddd;font:14px sans-serif;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;padding:8px">` + pics.map((p) => `<div><div>${p.s}</div><div style="display:flex;gap:2px">${p.pair.map((v) => `<img style="width:${100 / p.pair.length}%" src="data:image/png;base64,${v.toString('base64')}">`).join('')}</div></div>`).join('')); await j.waitForTimeout(200);
  await j.screenshot({ path: path.join(out, `${look}${o.tag ? '-' + o.tag : ''}.jpg`), type: 'jpeg', quality: o.q || 78, fullPage: true });
  await b.close(); srv.close(); console.log(errs.length ? '报错\n' + [...new Set(errs)].join('\n').slice(0, 3000) : 'WebGL 错误 0');
})().catch((e) => { console.error(e); process.exit(1); });
