/* 宠物气泡出图：真组件放进无头浏览器，390×867、2 倍。不是真机。
   node tests/playrun/bubble/shots.js [外观,…] [场面,…]     宠物图从网页原型取：PET_PROTO=<site 目录>；图放 OUT（默认 docs/shots/guide/5）
   掷骰那一屏骰子要 webgl，走 run-duel/test/shots.js，这里只拍其余的 */
'use strict';
const { PET, CUR, document } = globalThis;
const fs = require('fs'), path = require('path'), http = require('http'), XCX = path.resolve(__dirname, '../../..'), LIB = path.join(XCX, 'tests/playrun/pet/lib'), PROTO = process.env.PET_PROTO || '/tmp/proto/proto/run/site', PROPS = path.join(XCX, '../tools/run-assets/pet-props'), OUT = process.env.OUT || path.join(XCX, '../docs/shots/guide/5');
const LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, C = 'pages/playrun/components/', H = 867;
const LEG = (play, m, x) => ({ play, stop: 3, carry: 'card', m, m0: 400, arrived: !m, got: true, done: false, ...{ turn: { thing: 'gramo', part: 'crank', count: 6 }, ask: { thing: 'radio', part: 'knob', ask: { open: '滋……谁在转我？', items: [{ q: '你会唱歌吗？', say: '会，就是有点走调。' }, { q: '你怕下雨吗？', say: '怕，一潮就沙沙响。' }] } } }[play], ...x });
const SCENES = {
  故事角落: { c: 'run-pet', p: { mode: 'corner' }, at: 500, call: ['say', ['还差 12 步就到啦。', { ms: 9000 }]] },
  继续旁边: { c: 'run-pet', p: { mode: 'quiz' }, at: 400, call: ['good', [{ first: true, line: '一次就答对，加 2 点！' }]], go: 1500 },
  题里能点: { c: 'run-pet', p: { mode: 'quiz' }, at: 400, call: ['bad', [{ nth: 2, hp: 2, hint: true }]], go: 1800 },
  宠物模式: { c: 'run-pet-mode', p: { data: { leg: LEG('turn', 325), chat: true, anchor: 1, seed: 7, art: { base: '/props/' } }, run: {} }, at: 4400, call: ['speak', [['还有 325 米，跟我来！'], { ms: 9000 }]] },
  小游戏: { c: 'run-pet-mode', p: { data: { leg: LEG('turn', 0), anchor: 1, seed: 7, art: { base: '/props/' } }, run: {} }, at: 1500, click: '装上|聊|part', go: 1700, call: ['speak', [['再转 3 圈就好！'], { ms: 9000 }]] },
  恢复球: { c: 'run-ball', p: { run: require('../../../pages/playrun/components/run-ball/demo.js').RUN.hp, data: {} }, at: 2600 },   // 单拍这一层，宠物在它下面，不在图里
  聊天框: { c: 'run-pet-mode', p: { data: { leg: LEG('ask', 0), anchor: 1, seed: 7, art: { base: '/props/' } }, run: {} }, at: 1500, click: '装上|聊|part', go: 2600, pick: 1 }
};
function page() {
  const F = {}, go = (d) => fs.readdirSync(path.join(XCX, d), { withFileTypes: true }).forEach((e) => { const p = d + '/' + e.name; if (e.isDirectory()) go(p); else if (/\.(js|json|wxml|wxss|wxs)$/.test(p)) F[p] = fs.readFileSync(path.join(XCX, p), 'utf8'); }); go('pages/playrun'); go('utils');
  const esc = (s) => s.replace(/<\/(script)/gi, '<\\/$1'), lib = (f) => fs.readFileSync(path.join(LIB, f), 'utf8'), mod = (n, f) => `(function(){var module={exports:{}},exports=module.exports;${lib(f)}\nwindow.${n}=module.exports})();`;
  return '<!doctype html><meta charset="utf-8"><style>*{animation-duration:.001s!important;animation-delay:0s!important;transition:none!important}body{margin:0}#phone{position:relative;overflow:hidden;font-family:"PingFang SC","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif}</style><div id="phone"></div>' + ['window.FILES=' + JSON.stringify(F), mod('CLK', 'clock.js'), mod('WX', 'wxml.js'), lib('web.js')].map((s) => `<script>${esc(s)}</script>`).join('');
}
const serve = (html) => new Promise((ok) => { const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), a = u.match(/^\/petimg\/\w+\/(\w+)@\w+\.webp$/), b = u.match(/^\/props\/(\w+\/[\w@-]+\.webp)$/), f = a ? path.join(PROTO, 'pet', a[1] + '.webp') : b ? path.join(PROPS, b[1]) : '';
  if (u === '/mini') { r.writeHead(200, { 'content-type': 'text/html;charset=utf-8' }); return r.end(html); } if (!f || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'image/webp' }); return fs.createReadStream(f).pipe(r);
}); s.listen(0, '127.0.0.1', () => ok(s)); });
async function mount(p, look, pal, k, w, h) {
  const q = SCENES[k];
  await p.evaluate(async ([dir, props, q, w, h]) => {
    let s = 7; Math.random = () => { s = s * 16807 % 2147483647; return 0.02 + 0.96 * s / 2147483647; }; PET.mount(dir, props, { w, h, bg: PET.bg(props.look, props.pal) }); await PET.go(q.at);
    if (q.click) { PET.click(q.click); await PET.go(q.go); } if (q.pick) { CUR.self.tapOption({ currentTarget: { dataset: { i: 0 } } }); await PET.go(2600); } if (q.call) { PET.call(q.call[0], ...q.call[1]); await PET.go(q.go || 600); }
    await Promise.all([...document.images].map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; })));
  }, [C + q.c + '/index', { show: true, pet: 'peng', look, pal, reduced: false, ...q.p }, q, w || 390, h || H]);
}
module.exports = { page, serve, mount, SCENES, LOOKS, OUT };
if (require.main === module) (async () => {
  fs.mkdirSync(OUT, { recursive: true }); const A = (i) => (process.argv[i] ? process.argv[i].split(',') : null), looks = A(2) || Object.keys(LOOKS), ks = A(3) || Object.keys(SCENES), s = await serve(page()), br = await require('playwright').chromium.launch(), todo = looks.flatMap((l) => ks.map((k) => [l, k]));
  await Promise.all([0, 1, 2].map(async () => { const p = await br.newPage({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => console.log(e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/mini`);
    for (let j; (j = todo.shift());) { await mount(p, j[0], 'default', j[1]); await p.locator('#phone').screenshot({ path: path.join(OUT, `${LOOKS[j[0]]}-${j[1]}.jpg`), type: 'jpeg', quality: 82 }); } const e = await p.evaluate(() => PET.errors); if (e.length) console.log(e.slice(0, 3)); }));
  await br.close(); s.close();
})().catch((e) => { console.error(e); process.exit(1); });
