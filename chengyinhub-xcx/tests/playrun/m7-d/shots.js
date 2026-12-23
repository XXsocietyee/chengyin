/* 截图：左原型，右小程序组件（真的 wxml/wxss/wxs/js）。node shots.js；要 PROTO_DIR 指着 proto/dice-run 的工作树。 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const { serve, open, mount, SCREENS, SITE } = require('./server.js');
const OUT = path.join(__dirname, 'shots');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const PALS = ['default', 'red', 'yellow', 'blue', 'white'];
const d = (n, total, ok, lucky) => ({ n, total, ok, lucky: !!lucky });
/* 组件状态 → 原型里怎么摆成同一状态；note 写原型没有这一样 */
const PAIRS = [
  ['圆满', {}], ['遗憾', { start: d(4, 4, false), mid: d(5, 12, false), end: d(8, 19, false), bad: 1 }], ['幸运', { mid: d(3, 3, true, true) }],
  ['没写过话', { mute: 1 }], ['两颗骰子', { mid: null }], ['一颗骰子', { start: null, mid: null }], ['没有骰子', { start: null, mid: null, end: null }], ['没写过也没掷过', { mute: 1, start: null, mid: null, end: null }],
  ['没有宠物', {}], ['最长', {}], ['图没下来', {}], ['背面有支线的话', { side: 1, flip: 1 }], ['背面章节多', { flip: 1 }], ['减弱动态', {}],
];
const LOOK_OF = { 圆满: 'stardust', 遗憾: 'paper', 幸运: 'cyber', 没写过话: 'survival', 两颗骰子: 'paper', 一颗骰子: 'cyber', 没有骰子: 'stardust', 没写过也没掷过: 'paper', 没有宠物: 'survival', 最长: 'survival', 图没下来: 'cyber', 背面有支线的话: 'paper', 背面章节多: 'stardust', 减弱动态: 'paper' };
const palOf = (l) => (l === 'paper' ? 'yellow' : 'default');

function site() {
  const s = http.createServer((q, r) => { const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(SITE) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; } r.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + s.address().port + '/', close: () => s.close() })));
}
async function proto(b, url, look, o) {
  const pg = await b.newPage({ viewport: { width: 1300, height: 960 } });
  await pg.goto(url); await wait(1200);
  await pg.evaluate(([look, pal, o]) => {
    try { RP.set(0, look, pal); } catch (e) { /* 面板只认五条路线 */ }
    try { RP.go('fin', ''); } catch (e) { /* 同上 */ }
    ['start', 'mid', 'end'].forEach((k) => { if (k in o) S.run[k] = o[k]; });
    if (o.mute) S.stops.forEach((s) => { if (s.n._jn && s.n._jn.k === 'story') s.done = false; });
    if (o.side) { S.run.side = 1; S.run.res = '问一句'; }
    if (o.bad) S.ending = RUN.tail(S.g.chapters.find((x) => x.end), false);
    document.querySelectorAll('#ph .scr').forEach((e) => e.remove()); finale();
  }, [look, o.pal || palOf(look), { ...o, keep: 0 }]);
  await wait(4500);
  if (o.flip) { await pg.addStyleTag({ content: '.sc__card{transform:rotateY(180deg)!important}' }); await wait(200); }
  if (o.keep) return pg;
  const buf = await pg.locator('#ph').screenshot(); await pg.close(); return buf;
}
/* 原型自己画的路线图（drawFlat），和卡后面那块 canvas.world */
async function assets(b, url, look, pal) {
  const pg = await proto(b, url, look, { keep: 1, pal });
  const route = await pg.evaluate(() => document.querySelector('.sc__map canvas').toDataURL());
  await pg.addStyleTag({ content: '#ph,.phone,#ph .scr{border-radius:0!important}#ph *{visibility:hidden!important}#ph canvas.world,#ph canvas.world--gl{visibility:visible!important}' });
  await wait(200);
  const world = 'data:image/png;base64,' + (await pg.locator('#ph').screenshot()).toString('base64');
  await pg.close(); return { route, world };
}
const tap = (pg) => pg.evaluate(() => { const e = document.querySelector('.rc__card'); ['touchstart', 'touchend'].forEach((t) => { const q = new Event(t); q.touches = t === 'touchend' ? [] : [{ clientX: 150, clientY: 300 }]; e.dispatchEvent(q); }); });
async function sheet(b, name, cells, w, h, cols, q) {
  const pg = await b.newPage({ viewport: { width: cols * (w + 8) + 8, height: Math.ceil(cells.length / cols) * (h + 26) + 8 } });
  await pg.setContent('<style>body{margin:8px 0 0 8px;background:#777;font:12px sans-serif;color:#fff;display:flex;flex-wrap:wrap}div{width:' + w + 'px;margin:0 8px 8px 0}img{width:' + w + 'px;height:' + h + 'px;display:block;object-fit:contain}p{margin:0 0 3px;height:15px}</style>' + cells.map((c) => '<div><p>' + c[0] + '</p><img src="data:image/png;base64,' + c[1].toString('base64') + '"></div>').join(''));
  await wait(150);
  let quality = q || 84; let buf;
  do { buf = await pg.screenshot({ type: 'jpeg', quality, fullPage: true }); quality -= 8; } while (buf.length > 200 * 1024 && quality > 30);
  fs.writeFileSync(path.join(OUT, name + '.jpg'), buf); await pg.close(); console.log(name + '.jpg ' + Math.round(buf.length / 1024) + ' KB');
}
async function pool(jobs, n) { const q = jobs.slice(); await Promise.all(Array(n).fill(0).map(async () => { while (q.length) await q.shift()(); })); }

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const only = process.argv[2] ? new RegExp(process.argv[2]) : /./;   /* node shots.js '^0' 只出 0 开头的，方便分开同时跑 */
  const s = await serve(); const p = await site();
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const got = {}; const kit = (l, q) => got[l + q] || (got[l + q] = assets(b, p.url, l, q));
  const ours = async (scr, name, over, data, flip, under) => { const pg = await open(b, s.url, scr); if (flip || under) { const a = await kit(over.look, over.pal); await pg.evaluate((x) => { ROUTE = x; }, a.route); } await mount(pg, name, Object.assign({ reduced: true }, over), data); if (under) { const a = await kit(over.look, over.pal); await pg.evaluate((w) => { document.body.style.background = 'url(' + w + ') 0 0/390px 844px'; }, a.world); } await wait(700); if (flip) { await tap(pg); await wait(300); } const buf = await pg.screenshot(); await pg.close(); return buf; };
  const share = async (name, over, data) => { const pg = await open(b, s.url, SCREENS[3]); await mount(pg, name, Object.assign({ reduced: true }, over), data); await wait(500); await pg.click('.is-main'); await pg.waitForFunction(() => LOG.events.some((e) => e[0] === 'act')); const u = await pg.evaluate(() => LOG.events.find((e) => e[0] === 'act')[1].payload.path); await pg.close(); return Buffer.from(u.split(',')[1], 'base64'); };
  const jobs = [];
  const job = (name, fn) => { if (only.test(name)) jobs.push(() => fn(name)); };
  PAIRS.forEach(([name, o], i) => job(String(i + 1).padStart(2, '0') + '-' + name, async (file) => { const l = LOOK_OF[name]; const [a, c] = await Promise.all([proto(b, p.url, l, o), ours(SCREENS[3], name, { look: l, pal: palOf(l) }, null, o.flip)]); await sheet(b, file, [['web ' + l, a], ['mini', c]], 390, 844, 2); }));
  job('15-分享图-四主题五配色', async (file) => { const c = []; for (const l of LOOKS) for (const q of PALS) c.push([l + ' ' + q, await share('圆满', { look: l, pal: q })]); await sheet(b, file, c, 200, 280, 5); });
  job('16-五个宠物', async (file) => { const c = []; for (const m of ['cheer', 'sad']) for (const q of ['peng', 'douya', 'gudu', 'mashu', 'mian']) c.push([q + ' ' + m, await share(m === 'sad' ? '遗憾' : '圆满', { look: 'stardust', pal: 'blue', pet: q }, { pet: { id: q, mood: m } })]); await sheet(b, file, c, 200, 280, 5); });
  job('17-五种屏', async (file) => { const c = []; for (const x of SCREENS) c.push([x[0] + 'x' + x[1], await ours(x, '最长', { look: 'paper', pal: 'red' })]); await sheet(b, file, c, 260, 563, 5); });
  job('18-分享图-缺东西时', async (file) => { const c = [['photo+pet missing', await share('图没下来', { look: 'paper', pal: 'yellow' }, { pet: { id: 'peng', img: 'sample/pet/none.webp', frame: 0, mood: 'cheer' } })], ['longest', await share('最长', { look: 'cyber', pal: 'red' })], ['no ink', await share('没写过话', { look: 'survival', pal: 'white' })], ['no dice', await share('没有骰子', { look: 'stardust', pal: 'white' })]]; await sheet(b, file, c, 260, 364, 4); });
  job('19-结算三颗骰子', async (file) => { const c = []; for (const l of LOOKS) { const pg = await open(b, s.url, [320, 240, 0, 0, 0], 2); await pg.evaluate(([l, q]) => { const x = DEMO.states.圆满; document.body.style.background = LOAD('face.js').cardBase(l, q).bg; window.C = MOUNT(document.getElementById('host'), 'trio/', Object.assign({}, x, { look: l, pal: q, data: { dice: x.data.dice, said: x.data.said, font: 'Rub' } }), {}); }, [l, palOf(l)]); await wait(500); c.push([l, await pg.screenshot()]); await pg.close(); } await sheet(b, file, c, 320, 240, 4); });
  job('20-同角度', async (file) => {
    const look = 'paper'; const pal = 'yellow'; const kits = await kit(look, pal); const c = [];
    const web = await proto(b, p.url, look, { side: 1, keep: 1 });
    const mini = await open(b, s.url, SCREENS[3]); await mini.evaluate((x) => { ROUTE = x; }, kits.route); await mount(mini, '背面有支线的话', { look, pal, reduced: true, pet: 'peng' }, { pet: null }); await wait(700);
    const box = (pg, q) => pg.evaluate((x) => { const v = document.querySelector(x).getBoundingClientRect(); return { x: v.x + v.width / 2 - 180, y: v.y + v.height / 2 - 235, width: 360, height: 470 }; }, q);
    const cw = await box(web, '.sc'); const cm = await box(mini, '.rc__fit');
    for (const [n, ry, rx] of [['front left 25', -25, 0], ['front right 25', 25, 0], ['65', 65, 0], ['115', 115, 0], ['back', 180, 0], ['back left 25', 155, 0], ['tilt -7', 0, -7], ['tilt +7', 0, 7]]) {
      await web.evaluate(([y, x]) => { let e = document.getElementById('fixed'); if (!e) { e = document.createElement('style'); e.id = 'fixed'; document.head.append(e); } e.textContent = '.sc__card{transform:rotateX(' + x + 'deg) rotateY(' + y + 'deg)!important}.sc__hint{display:none}'; }, [ry, rx]);
      await mini.evaluate(([y, x]) => { const f = WXS.faces(y, x); Object.assign(document.querySelector('.rc__front').style, f.front); Object.assign(document.querySelector('.rc__back').style, f.back); }, [ry, rx]);
      await wait(120); c.push(['web ' + n, await web.screenshot({ clip: cw })], ['mini ' + n, await mini.screenshot({ clip: cm })]);
    }
    await web.close(); await mini.close(); await sheet(b, file, c, 230, 300, 8);
  });
  job('21-背面四主题', async (file) => { const c = await Promise.all(LOOKS.map(async (l) => { const o = { look: l, pal: palOf(l) }; const [a, m] = await Promise.all([proto(b, p.url, l, { side: 1, flip: 1 }), ours(SCREENS[3], '背面有支线的话', o, null, 1)]); return [['web ' + l, a], ['mini ' + l, m]]; })); await sheet(b, file, [].concat(...c), 250, 541, 8); });
  job('22-垫上真底', async (file) => { const c = await Promise.all(LOOKS.map(async (l) => [l, await ours(SCREENS[3], '圆满', { look: l, pal: palOf(l) }, null, 0, 1)])); await sheet(b, file, c, 390, 844, 4); });
  job('23-纸本乌金笺', async (file) => { const [a, m] = await Promise.all([proto(b, p.url, 'paper', { pal: 'default' }), ours(SCREENS[3], '圆满', { look: 'paper', pal: 'default' }, null, 0, 1)]); await sheet(b, file, [['web paper default', a], ['mini', m]], 390, 844, 2); });
  await pool(jobs, 5); await b.close(); s.close(); p.close();
})();
