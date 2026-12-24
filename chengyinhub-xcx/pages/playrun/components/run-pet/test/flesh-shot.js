/* 手按在毛上：同一套手势，网页原版和真组件各做一遍，同样的时刻取画面，上网页、下小程序。结果存 tests/playrun/pet/shots/m4-p-*.jpg。
   node test/flesh-shot.js tap,fur,tuft,seam
   原型在 /tmp/proto（或 PET_PROTO=<site 目录>）；假时钟 /tmp/web/clock.js（或 PET_WEB=<目录>，取自 dice/pet-brief:pet-brief/web）。
   两边的 Math.random 都换成一直是 .5：网页不会自己走开，飘的毛直直往上，好一格一格对 */
const { window, document, PET, CUR, VC, RP, openWalk } = globalThis;
const fs = require('fs'), path = require('path'), http = require('http');
const XCX = path.resolve(__dirname, '../../../../..'), T = path.join(XCX, 'tests/playrun/pet'), OUT = process.env.OUT || path.join(T, 'shots'), SITE = process.env.PET_PROTO || '/tmp/proto/proto/run/site', WEB = process.env.PET_WEB || '/tmp/web';
const only = (process.argv[2] || 'tap,fur,tuft,seam').split(','), MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const MS = [[2, 33], [4, 66], [8, 130], [16, 270], [30, 500]];
/* 掉毛那一组在身子边上摸，毛落在纸底上才看得清：橙毛飘在橙身子上两边都不显。
   手势：['d', x, y] 按下，['m', dx, dy, n] 每帧挪这么多身高、连着 n 帧，['u'] 松手，['s', n] 过 n 帧，['c', 名字] 取一张。位置按身高算，x 往右 y 往上 */
const tap = (x, y) => [['d', x, y], ['s', 3], ['u']], after = t => { let n = 0; return MS.flatMap(([f, ms]) => { const q = [['s', f - n], ['c', t + ' ' + ms]]; n = f; return q; }); };
const PLAY = {
  head: [...tap(.02, .85), ...after('头')], left: [...tap(-.12, .45), ...after('肚子左')], right: [...tap(.12, .45), ...after('肚子右')], foot: [...tap(.05, .08), ...after('脚')],
  four: [...[1, 2, 3].flatMap(() => [...tap(.1, .45), ['s', 52]]), ...tap(.1, .45), ...after('连点四下')],
  fur: [['c', '没碰'], ['d', .02, .4], ['s', 9], ['c', '按住 150'], ['m', .044, 0, 6], ['c', '往右'], ['m', .016, .033, 5], ['c', '往上'], ['m', -.038, -.011, 16], ['c', '往左'], ['m', .038, 0, 8], ['m', -.038, 0, 8], ['s', 5], ['c', '停住'], ['m', .033, 0, 10], ['c', '接着摸'], ['u'], ['s', 2], ['c', '松手 33'], ['s', 4], ['c', '100'], ['s', 6], ['c', '200'], ['s', 70], ['c', '停稳']],
  tuft: [['d', .38, .78], ['m', .04, 0, 4], ['m', -.04, 0, 4], ['m', .04, 0, 4], ['m', -.04, 0, 4], ['m', .04, 0, 4], ['m', -.04, 0, 2], ...[0, 3, 6, 9, 12, 16, 20, 24, 28, 34].flatMap((f, i, a) => [['s', f - (i ? a[i - 1] : 0)], ['c', '毛 ' + Math.round(f / 60 * 1000), [.46, .9, .5]]]), ['u']]
};
function mini() {
  const F = {}, go = d => fs.readdirSync(path.join(XCX, d), { withFileTypes: true }).forEach(e => { const p = d + '/' + e.name; if (e.isDirectory()) go(p); else if (/\.(js|json|wxml|wxss|wxs)$/.test(p)) F[p] = fs.readFileSync(path.join(XCX, p), 'utf8'); }); go('pages/playrun');
  const fx = 'pages/playrun/components/run-ground/fx.js'; F[fx] = F[fx].replace('rng(77)', '(() => .5)');
  const esc = s => s.replace(/<\/(script)/gi, '<\\/$1'), lib = f => fs.readFileSync(path.join(T, 'lib', f), 'utf8'), mod = (n, s) => '(function(){var module={exports:{}},exports=module.exports;' + s + '\nwindow.' + n + '=module.exports})();';
  return '<!doctype html><meta charset="utf-8"><style>*{transition:none!important}body{margin:0}#phone{position:relative;overflow:hidden}</style><div id="phone"></div>' + ['window.FILES=' + JSON.stringify(F), mod('CLK', lib('clock.js').replace("c.set(f, 16, null, [], 1)", 'c.set(f, 16.66, null, [], 1)')), mod('WX', lib('wxml.js')), lib('web.js').replace('clock.tick(16)', 'clock.tick(window.STEP || 16)')].map(s => '<script>' + esc(s) + '</script>').join('');
}
const web = () => '<meta charset="utf-8"><script>' + fs.readFileSync(path.join(WEB, 'clock.js'), 'utf8') + ';Math.random=()=>.5</script>' + fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const serve = () => new Promise(ok => { const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), html = b => { r.writeHead(200, { 'content-type': MIME['.html'] }); r.end(b); }; if (u === '/mini') return html(mini()); if (u === '/web') return html(web());
  const m = u.match(/^\/petimg\/\w+\/(\w+)@\w+\.webp$/), f = path.join(SITE, m ? 'pet/' + m[1] + '.webp' : path.normalize(u)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}); s.listen(0, '127.0.0.1', () => ok(s)); });
/* 从取到的整张画布里裁宠物那一块 */
const CROP = `window.CROP = (cv, b, name, z) => { const w = (z ? z[2] : 1.7) * b.h, h = (z ? z[2] : 1.75) * b.h, k = cv.width / b.W, c = document.createElement('canvas'), m = z ? 3 : 2; c.width = w * m; c.height = h * m; c.getContext('2d').drawImage(cv, (b.x + (z ? z[0] * b.h : 0) - w / 2) * k, (b.b - (z ? z[1] * b.h + h / 2 : 1.55 * b.h)) * k - (b.top || 0) * k, w * k, h * k, 0, 0, c.width, c.height); return { name, url: c.toDataURL('image/png') }; }`;
async function onWeb(p, base, look) {
  await p.goto(base + '/web'); await p.addScriptTag({ content: CROP });
  await p.evaluate(async look => { window.run = async (ms, x) => { for (let i = 0; i < ms; i += 1000 / 60) { VC.step(1000 / 60); if (i % 200 < 17) await VC.real(x || 4); } };
    await VC.real(600); await run(1500); RP.set(0, look, 'default'); await run(300); RP.go('mid', ''); await run(2600); const d = document.querySelector('.dz'); if (d) d.remove(); document.getElementById('ph').classList.remove('dz-on'); openWalk({ pet: true, play: false }); await run(4500, 20); await run(9000);
    window.cv = document.querySelector('.pm__3d'); window.ev = (t, x, y) => { const r = cv.getBoundingClientRect(), k = r.width / cv.offsetWidth; cv.dispatchEvent(new PointerEvent(t, { pointerId: 1, bubbles: true, clientX: r.left + x * k, clientY: r.top + y * k })); };
    const W = cv.offsetWidth, H = cv.offsetHeight; window.BOX = { x: W / 2, b: 200 + (H - 350) * .99, h: 232 * Math.max(.62, Math.min(1.05, H / 844)), W }; ev('pointerdown', BOX.x, BOX.b - .45 * BOX.h); await run(50); ev('pointerup', BOX.x, BOX.b - .45 * BOX.h); await run(4000); }, look);
  return acts => p.evaluate(async acts => { const out = [], b = BOX; let q = [0, 0]; await run(2600); for (const [k, x, y, n] of acts) { if (k === 'd') { q = [b.x + x * b.h, b.b - y * b.h]; ev('pointerdown', ...q); } else if (k === 'm') for (let i = 0; i < n; i++) { q = [q[0] + x * b.h, q[1] - y * b.h]; ev('pointermove', ...q); VC.step(1000 / 60); } else if (k === 'u') ev('pointerup', ...q); else if (k === 's') for (let i = 0; i < x; i++) VC.step(1000 / 60); else { const c = document.createElement('canvas'); VC.t; out.push(c); c.width = cv.width; c.height = cv.height; if (!cv._shot) VC.step(0); c.getContext('2d').drawImage(cv, 0, 0); out[out.length - 1] = CROP(c, b, x, y); } } return out; }, acts);
}
async function onMini(p, base, look, more) {
  await p.goto(base + '/mini'); await p.addScriptTag({ content: CROP });
  await p.evaluate(async ([look, more]) => { window.tick = async n => { for (let i = 0; i < n; i++) { window.STEP = 1000 / 60; await PET.go(1); window.STEP = 0; } }; PET.mount('pages/playrun/components/run-pet-mode/index', { show: true, pet: 'peng', look, pal: 'default', run: {}, data: { leg: null, anchor: 1, seed: 7 }, ...more }); CUR.self.roamAt = Infinity; await PET.go(5000); }, [look, more || {}]);
  return acts => p.evaluate(async acts => { const out = [], s = CUR.self, r = s.selectComponent('#pet'); let q = [0, 0]; const fire = (n, end) => { const t = [{ identifier: 0, clientX: q[0], clientY: q[1] }]; s[n]({ touches: end ? [] : t, changedTouches: t, timeStamp: PET.clock.now }); }; await PET.go(2600); const g = r.box(), b = { x: g.x, b: g.bottom, h: g.h / .98 }; for (const [k, x, y, n] of acts) { if (k === 'd') { q = [b.x + x * b.h, b.b - y * b.h]; fire('onDown'); } else if (k === 'm') for (let i = 0; i < n; i++) { q = [q[0] + x * b.h, q[1] - y * b.h]; fire('onMove'); await tick(1); } else if (k === 'u') fire('onUp', 1); else if (k === 's') await tick(x); else { out.push(CROP(r._cv, { ...b, W: r._w, top: r._f.top }, x, y)); if (window.LOG) window.LOG.push([x, r._s.body.hop, r._s.body.squash, r._s.body.soft, r._s.actor.want]); } } return out; }, acts);
}
(async () => {
  const s = await serve(), base = 'http://127.0.0.1:' + s.address().port, br = await require('playwright').chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = new Set();
  const page = async (w, h) => { const p = await br.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.add(e.message)); return p; };
  const sheet = async (name, rows, w, max) => { const p = await br.newPage({ viewport: { width: Math.max(...rows.map(r => r.length)) * (w + 4) + 50, height: 600 } }), q = r => r.map(c => '<figure style="margin:0;width:' + w + 'px"><img style="width:100%;display:block;' + (c.css || '') + '" src="' + c.url + '">' + c.name + '</figure>').join(''); await p.setContent('<body style="margin:0;background:#8a8f98;color:#fff;font:12px sans-serif"><main style="display:inline-grid;gap:4px;padding:4px">' + rows.map(r => '<div style="display:flex;gap:4px"><b style="width:38px">' + (r.tag || '') + '</b>' + q(r) + '</div>').join('') + '</main>'); let j = 88, b; do { b = await p.locator('main').screenshot({ type: 'jpeg', quality: j }); j -= 6; } while (b.length > (max || 195) * 1024 && j > 30); fs.writeFileSync(path.join(OUT, 'm4-p-' + name + '.jpg'), b); console.log('m4-p-' + name + '.jpg ' + (b.length / 1024).toFixed(0) + ' KB'); await p.close(); };
  const tag = (r, t) => Object.assign(r, { tag: t });
  try {
    if (only.some(k => /tap|fur|tuft/.test(k))) {
      const a = await page(1200, 1000), b = await page(430, 932), [w, m] = await Promise.all([onWeb(a, base, 'paper'), onMini(b, base, 'paper')]);
      for (const [job, list] of [['tap', ['head', 'left', 'right', 'foot', 'four']], ['fur', ['fur']], ['tuft', ['tuft']]]) if (only.includes(job)) for (const g of list) { const [x, y] = await Promise.all([w(PLAY[g]), m(PLAY[g])]); await sheet(g, [tag(x, '网页'), tag(y, '小程序')], g === 'fur' || g === 'tuft' ? 150 : 220); }
      (await b.evaluate(() => PET.errors.splice(0))).forEach(e => errs.add(e));
    }
    if (only.includes('seam')) {   // 弯得最厉害的几帧放大三倍，四种地各一行；最后三格正在换动作
      const p = await page(430, 932), Z = [.02, .66, .62], c = n => ['c', n, Z], rows = [];
      for (const [look, name] of [['paper', '纸'], ['survival', '雪'], ['cyber', '石板'], ['stardust', '星空']]) rows.push(tag(await (await onMini(p, base, look))([['d', .02, .85], ['s', 3], ['u'], ['s', 4], c('点头'), ['s', 80], ['d', .1, .5], ['m', .07, .02, 5], c('甩右'), ['s', 1], ['m', -.07, -.02, 2], c('换动作'), ['m', -.07, 0, 2], c('换动作'), ['m', -.05, .02, 7], c('甩左'), ['u'], ['s', 2], c('松手')]), name));
      await sheet('seam', rows, 214);
    }
  } finally { await br.close(); s.close(); }
  if (errs.size) { console.log('报错：' + [...errs].join('\n')); process.exitCode = 1; }
})();
