/* 网页版和小程序版左右并排。WEB=网页原型的 proto/run/site 目录 node run.mjs '<JSON>'
   {"look":"stardust","at":["pass:0","press:560"],"size":[390,844],"full":true,"out":"文件名","shot":[…]} full：连站点图、道具、线索一起喂 */
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = createRequire('/opt/node-tools/')('playwright'), HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), WEB = process.env.WEB, OUT = process.env.OUT || HERE;
const o = { look: 'stardust', size: [390, 844], dpr: 2, at: [], out: 'x', ...JSON.parse(process.argv[2] || '{}') }, [sw, sh] = o.size;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith('/web/') ? path.join(WEB, u.slice(5)) : path.join(ROOT, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : /* 小程序公用的 fit 没给底下的按钮留地方，两边用同一种才比得出画法 */ u === '/web/run.js' && !o.foot ? String(d).replace('fit(Z, 96)', 'fit(Z)').replace('HOME = {shut: 600, go: [900, 1420], rise: [980, 1700], gone: 1720', 'HOME = {shut: 760, go: [1160, 1680], rise: [1240, 1960], gone: 1980').replace('lay: lie(t - 60)', 'lay: lie(t - 80)').replace('q = 1 - c0 * c0 * (1.7 - .7 * c0)', 'q = 1 - Math.pow(c0, 2.3) * (1.45 - .45 * c0)') /* 城市那支还是旧的合上曲线，照 book-scene 的新的比 */ : d); }); }).listen(0), base = await new Promise((ok) => srv.on('listening', () => ok(`http://127.0.0.1:${srv.address().port}`)));
const kit = createRequire(import.meta.url)(ROOT + '/chengyinhub-xcx/pages/playrun/components/run-passport/kit.js');
/* 同一份：《最后一件失物》。model.js 有的就这些 */
const S = (n) => `/web/assets/sample/${n}.jpg`, trip = { id: '9900001', serial: 'CY-0001', date: '2026.12.23', year: '26', route: '最后一件失物', from: '外白渡桥', to: '金陵东路渡口', done: 8, total: 8, km: '1.5', dice: [{ n: 12, ok: true }, { n: 20, ok: true }, { n: 17, ok: true }], said: '', photos: [], ...o.trip };
const photos = ['/web/assets/photo/waitan-river.jpg', '/web/assets/photo/waitan-peace.jpg'], names = ['没有签的那一件', '洇开的两个字', '断成四截的带子', '登记簿上的四个人', '阁楼的箱子', '十一年', '隔着一条河', '天亮以前'];
const stops = o.full && names.map((name, i) => ({ name, pic: S(`s${i + 1}`) })), clues = o.full && ['带子走到头，又自己倒了回去'], itemIds = ['radio', 'postcard'];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [], listen = (p, n) => { p.on('pageerror', (e) => errs.push(n + ' ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load|ERR_|404/.test(m.text()) && errs.push(n + ' ' + m.text())); };
/* 网页版：真的那份代码，只换掉这一趟的数据；真实街道、贴纸、会动的桌面关掉 */
const w = await b.newPage({ viewport: { width: 1500, height: 940 }, deviceScaleFactor: o.dpr }); listen(w, '网页'); await w.goto(base + '/web/index.html'); await w.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { timeout: 60000 });
const items = await w.evaluate(async ({ o, trip, photos, stops, clues, itemIds, seed, sw, sh }) => {
  FIN.size(sw, sh); RP.set(0, o.look, ''); const T = FIN.trip(), n = trip.done; T.look = o.look; S.fam = o.look; moving = typeof BOOK_T === 'object'; if (moving) BOOK_T.tally.items[0] = 720; BOOK2.dpr = 0;
  BOOK2.kit.pick = () => Promise.all(photos.map(BOOK2.kit.img)); /* 网页会自己挑图、换次序，这里照给的次序 */
  if (moving) { const uni = BOOK_BG.uni; BOOK_BG.uni = (q) => uni({ ...q, still: true, map: null }); }
  const one = (i, pic, name) => ({ i, name, pic, at: '', done: true, x: Math.sin(i * 1.25 + seed % 7) * 120, y: -i * 110 });
  T.id = trip.id; T.seed = seed; T.map = 'none'; T.name = trip.route; T.date = trip.date; T.km = trip.km; T.ends = [trip.from, trip.to]; T.dice = trip.dice.map((d) => ({ v: d.n })); T.photos = photos; T.pet = null; T.cover = '';
  T.stops = Array.from({ length: n }, (_, i) => one(i, stops ? stops[i].pic : null, stops ? stops[i].name : '')); T.clues = (clues || []).map((t) => ({ t })); T.items = o.full ? itemIds.map((id) => ({ id, n: id })) : [];
  const look = BOOK2.look[o.look], bag = look && look.bag; /* 清点：自己拍的照片算在站点图里，不再放下页；没给站点图就用那两张 */
  if (look && look.shot) { const f = look.shot; look.shot = (X, B, F, q) => { window.hand = (p) => f(X, B, F, { ...p, hide: p.hide === 'photo-0' ? 0 : p.hide === 'photo-1' ? 1 : null }); return f(X, B, F, q); }; }
  if (bag) look.bag = (q, r) => bag({ ...q, photos: [], stops: stops ? q.stops : photos.map((p, i) => one(i, p, '')) }, r);
  if (look && look.film) { /* 城市：合上的灯跟着新的时刻挪；掀开用它自己那条曲线 */
    const f = look.film.shot; look.film.shot = (X, B, F, D, q) => { window.pass = (t) => look.shoot(X, B, F, D, { ...look.at(470 + (t - 760) / 2140 * 2580), tool: 0, dy: 0, title: null, pop: 0 }); return f(X, B, F, D, q.seg === 'home' ? { ...q, t: q.t - 160 } : q); };
    const fill = TALLY.fill; TALLY.fill = (q, r) => fill({ ...q, photos: [], stops: stops ? q.stops : photos.map((p, i) => one(i, p, '')) }, r); STPIC.of = (s) => (stops ? stops.map((v) => v.pic) : photos)[S.stops.indexOf(s)];
  }
  const film = window.film = await BOOK2.film(T, { rm: false, live: false, W: sw, H: sh, hand: FIN.hand(), vib() {} }), host = document.createElement('div'), box = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;width:' + sw + 'px;height:' + sh + 'px;background:#050505'; host.append(box); (film.stay ? film.stay(box) : film.mount(box)); document.body.append(host); window.ticket = FIN.hand().ticket; window.T_ = T;
  if (look && look.film) film.press(0);
  return o.full ? Promise.all(itemIds.map(async (id) => (await (T.look === 'cyber' ? { toDataURL: () => { const u = item3dPicture(id) || (ITEMS[id] || {}).img; return u && new URL(u, location).href; } } : await KEEPS.face({ id }, T, 420))).toDataURL())) : null;
}, { o, trip, photos, stops, clues, itemIds, seed: kit.seedOf(trip.id), sw, sh });
const lamps = await w.evaluate(() => { const e = document.createElement('i'); e.dataset.look = S.fam; e.dataset.pal = S.pal || ''; ph().append(e); const q = ['--acc', '--acc2'].map((k) => (getComputedStyle(e).getPropertyValue(k).trim().match(/\w\w/g) || []).slice(0, 3).map((v) => parseInt(v, 16) / 255)); e.remove(); return q; });
const m = await b.newPage({ viewport: { width: sw, height: sh }, deviceScaleFactor: o.dpr }); listen(m, '小程序'); await m.goto(base + '/artifacts-passport/b/page.html');
const info = await m.evaluate((a) => start(a), { look: o.look === 'cyber' ? 'city' : o.look, sw, sh, dpr: o.dpr, trip, photos, stops: stops || undefined, items: items ? items.map((pic, i) => ({ id: itemIds[i], name: itemIds[i], pic })) : undefined, clues: clues || undefined, font: '/web/assets/book/' + 'heavy' + '.woff2', times: o.look === 'stardust' ? { look: { stardust: { hit: 620, gone: 1000 } } } : null, lamps });
console.log(JSON.stringify(info.laps), '出错', info.error, '贴图数、变量数上限', info.max.join());
const cells = [], differ = (a, b) => m.evaluate(async ([a, b]) => { const q = await Promise.all([a, b].map(image)), n = q.map((i) => { const c = document.createElement('canvas'); c.width = 195; c.height = Math.round(195 * i.height / i.width); const x = c.getContext('2d'); x.drawImage(i, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height).data; }); let s = 0, big = 0, N = 0; for (let i = 0; i < n[0].length; i++) { if (i % 4 === 3) continue; const d = Math.abs(n[0][i] - n[1][i]); s += d; N++; if (d > 24) big++; } return [(s / N).toFixed(2), (big / N * 100).toFixed(2) + '%']; }, [a, b]);

for (const s of o.at) { const [k, t] = s.split(':'), args = [k, +t];
  const A = await w.evaluate(([k, t]) => { if (k === 'pass' && window.pass) { film.press(0); pass(Math.max(760, t)); } else film[k](t, k === 'home' ? ticket : undefined); const c = document.querySelector('canvas.bk-gl'); return [c.toDataURL('image/png'), +(film.root.style.opacity || 1)]; }, args);
  const B = await m.evaluate(([k, t]) => { const t0 = performance.now(); book.scene(k, t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const ms = performance.now() - t0; return [canvas.toDataURL('image/png'), Math.round(ms), gl.getError()]; }, args);
  cells.push([s, A[0], B[0]]); if (B[2]) errs.push('WebGL ' + s + ' ' + B[2]);
  const diff = await differ(A[0], B[0]);
  console.log(s, '平均差', diff[0], '差得多的', diff[1], '一格', B[1] + 'ms'); }
/* 手翻：同一个姿势 */
const H = kit.measure(sw, sh).H, REST_ = { i: 0, t: 172.4, k: 0, rest: true }, POSE = {
  '抬一点': { a: 7, low: 1, leaves: [{ i: 0, t: 30, k: .8 / H, tw: .35 }], cast: [H * .8, H * .15, .4], shade: [0, 1, 0] }, '过半': { a: 7, low: 1, leaves: [{ i: 0, t: 100, k: -.7 / H, tw: -.3 }], cast: [0, 1, 0], shade: [H * .4, H * .2, .45] },
  '翻回来': { a: 7, low: 1, leaves: [{ i: 0, t: 140, k: .5 / H, tw: .2 }], cast: [0, 1, 0], shade: [H * .7, H * .1, .4] }, '掀最后那张': { a: 7, low: 2, leaves: [REST_, { i: 1, t: 18, k: .25 / H, tw: 0 }], cast: [H * .95, H * .1, .3], shade: [0, 1, 0] },
  '拿走一张': { a: 7, low: 0, leaves: [], hide: 'photo-0' }, '往回拽': { a: 17, low: 0, leaves: [] } };
for (const n of o.pose === true ? Object.keys(POSE) : o.pose || []) { const p = POSE[n], A = await w.evaluate((p) => { if (!window.hand) return null; hand(p); return document.querySelector('canvas.bk-gl').toDataURL(); }, p), [B, ms, e] = await m.evaluate((p) => { const t = performance.now(); book.shot(p); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const ms = Math.round(performance.now() - t); return [canvas.toDataURL(), ms, gl.getError()]; }, p); cells.push([n, A, B]); console.log(n, ms + 'ms', A ? await differ(A, B) : '网页没有'); if (e) errs.push('WebGL ' + n + ' ' + e); }
const lifts = []; for (const id of o.lift || []) lifts.push([id, await m.evaluate(async (id) => (await book.lift(id)).canvas.toDataURL(), id)]);
const q = await b.newPage({ viewport: { width: o.wide || 1600, height: 400 } }); const crop = o.crop ? `object-fit:cover;object-position:50% ${o.crop[1]}%;aspect-ratio:${o.crop[0]}` : '';
await q.setContent(`<body style="margin:0;background:#333;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:repeat(${o.cols || 4},minmax(0,1fr));gap:8px">` + cells.map(([s, a, b]) => `<div>${s}　左网页 右小程序<div style="display:flex;gap:2px">${[a, b].filter(Boolean).map((u) => `<img style="flex:1;min-width:0;${crop}" src="${u}">`).join('')}</div></div>`).join('') + lifts.map(([s, a]) => `<div>${s}<br><img style="max-width:100%;max-height:420px" src="${a}"></div>`).join('')); await q.waitForTimeout(300); await q.screenshot({ path: `${OUT}/${o.out}.jpg`, type: 'jpeg', quality: o.q || 82, fullPage: true });
await b.close(); srv.close(); console.log(errs.length ? '报错：\n' + [...new Set(errs)].join('\n').slice(0, 3000) : '没有报错');
