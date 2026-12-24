/* 路上那一面和网页并排：同一个假时钟（每步 16 毫秒）、同一份数据、同一时刻，两边都用 PET_ART 里同一份宠物图。左网页右小程序；连续帧上网页下小程序。
   SITE=<网页原版的 site 目录> PET_ART=<里面是 douya/idle.webp> CLOCK=<pet-brief 里的 clock.js> OUT=<放图的目录> [PET_PROPS=<paper / snow / night / pic 四个文件夹，新图还没进 tools 的时候用>]
   node test/road-shot.js <剧本,…>     剧本名：路上-宠物[-外观[-宽]]，路上见下面 PLAN，例如 road-douya、touch-mian、arr-peng-cyber、arr-peng-paper-320
   云端没有的动作图两边都给 404，网页会退回站着的样子，那几张不能拿来比：看 json 里的 miss。 */
/* 下面这些是网页里的，写在 evaluate 里用 */
const { VC, RP, PET, PETW, BX, ACT, CUR, LEGS, S, window, document, openWalk } = globalThis;
const fs = require('fs'), path = require('path'), http = require('http'), { SITE, PET_ART, CLOCK, OUT } = process.env, XCX = path.resolve(__dirname, '../../../../..'), T = path.join(XCX, 'tests/playrun/pet'), PROPS = process.env.PET_PROPS || path.join(XCX, '../tools/run-assets/pet-props');
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' }, WIDE = /^(talk|walk|walkr|walks|sniff|cheer)$/;
const T0 = Date.now(), log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(0) + 's', ...a);
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('原文变了，找不到：' + a); return s.replace(a, () => b); };
function miniPage() {
  const F = {}, go = d => fs.readdirSync(path.join(XCX, d), { withFileTypes: true }).forEach(e => { const p = d + '/' + e.name; if (e.isDirectory()) go(p); else if (/\.(js|json|wxml|wxss|wxs)$/.test(p)) F[p] = fs.readFileSync(path.join(XCX, p), 'utf8'); }); go('pages/playrun'); { const f = 'pages/playrun/components/run-pet/actor.js'; F[f] = swap(F[f], 'last = cur ?', 'window.ACT = last = cur ?'); } const esc = s => s.replace(/<\/(script)/gi, '<\\/$1'), lib = f => fs.readFileSync(path.join(T, 'lib', f), 'utf8'), mod = (n, f) => '(function(){var module={exports:{}},exports=module.exports;' + lib(f) + '\nwindow.' + n + '=module.exports})();';
  return '<!doctype html><meta charset="utf-8"><style>*:not(.rm__cue){animation-duration:.001s!important;animation-delay:0s!important;transition:none!important}body{margin:0}#phone{position:relative;overflow:hidden;font-family:"Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif}</style><div id="phone"></div>' + ['window.FILES=' + JSON.stringify(F), mod('CLK', 'clock.js'), mod('WX', 'wxml.js'), lib('web.js')].map(s => '<script>' + esc(s) + '</script>').join('');
}
/* 网页只在送出去的时候改几处，都是为了两边能对上：图按真实大小取格子；走多远由剧本给，不自己走；只画拍照前那一步，别的步子只走逻辑 */

const patch = { 'pet.js': s => [
  ['x.drawImage(sheet(k), f % 8 * CW, (f >> 3) * CH, CW, CH, 0, 0, CW, CH)', '{ const q = sheet(k), cw = q.naturalWidth / 8, ch = q.naturalHeight / Math.ceil(CLIP[k][0] / 8); x.drawImage(q, f % 8 * cw, (f >> 3) * ch, cw, ch, 0, 0, CW, CH); }'],
  ['base = {m: d0 && stp ? d0.m : stp ? stp.m : 0, p: 0}', 'base = {m: window.M0, p: 0}'], ['p0 = Math.min(1, p0 + .2 / 170);', ''],
  ['bx = {x: ft.x, y: hd.y, w: hh * .9, h: hh};', 'bx = window.BX = {x: ft.x, y: hd.y, w: hh * .9, h: hh};'], ['w.jump = m =>', 'window.PETW = w; w.setm = m => { base = {m, p: prog()}; setM(); }; w.jump = m =>']].reduce((q, [a, b]) => swap(q, a, b), s), 'play3d.js': s => { s = swap(s, 'const s = now / 1000; q.m.material.opacity', 'const s = (now - (window.CUE0 || 0)) / 1000; q.m.material.opacity'); const n = s.match(/\bR\.render\(sc, cam\)/g); if (!n) throw new Error('找不到 R.render'); return s.replace(/\bR\.render\(sc, cam\)/g, '(window.SKIP ? (sc.updateMatrixWorld(), cam.updateMatrixWorld()) : R.render(sc, cam))'); } };
let who = 'peng'; const miss = new Set();
const serve = () => new Promise(ok => { const mini = miniPage(), clock = swap(fs.readFileSync(CLOCK, 'utf8'), 'd0=D()', 'd0=1e6');   /* 大钟走的是同一个点 */ const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), end = (b, t) => { r.writeHead(200, { 'content-type': t, 'cache-control': 'no-store' }); r.end(b); }, no = () => { r.writeHead(404); r.end(); }, send = f => fs.existsSync(f) && fs.statSync(f).isFile() ? end(fs.readFileSync(f), MIME[path.extname(f)] || 'application/octet-stream') : no();
  const pet = (p, a) => { const f = path.join(PET_ART, p, a + '.webp'); if (!fs.existsSync(f)) { miss.add(p + '/' + a); return no(); } send(f); };
  if (u === '/mini') return end(mini, MIME['.html']);
  let m = u.match(/^\/props\/(\w+\/[\w@-]+\.webp)$/); if (m) { if (!fs.existsSync(path.join(PROPS, m[1]))) miss.add('props/' + m[1]); return send(path.join(PROPS, m[1])); }
  m = u.match(/^\/petimg\/(\w+)\/(\w+)@\w+\.webp$/); if (m) return m[1] === 'peng' && WIDE.test(m[2]) ? send(path.join(PET_ART, 'peng2', m[2] + '@stage.webp')) : pet(m[1], m[2]);
  m = u.match(/^\/pet\/(\w+)\.webp$/); if (m) return pet(who, m[1]);
  if (/\/run-pet\/still\//.test(u)) return no();   // 包里那张不给，省得拍到它
  if (u === '/') return end('<meta charset="utf-8"><script>' + clock + ';{const D0=Date;window.Date=class extends D0{constructor(...a){a.length?super(...a):super(D0.now())}};let s=7;Math.random=()=>{s=s*16807%2147483647;return .02+.96*s/2147483647}}</script>' + fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), MIME['.html']);
  const f = path.join(SITE, path.normalize(u)), n = path.basename(u); if (patch[n] && fs.existsSync(f)) return end(patch[n](fs.readFileSync(f, 'utf8')), MIME['.js']); send(f);
}); s.listen(0, '127.0.0.1', () => ok(s)); });

/* 两边同一套开关：step 走时间，data 改这段路，手指，shot 拍一张 */
let LEG = { thing: 'clock', part: 'hand', play: 'strike', carry: 'letter' }, M_ALL = 400;
async function web(br, base, o) {
  const p = await br.newPage({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 }); p.on('pageerror', e => log('网页报错', e.message.slice(0, 160))); await p.route(u => !/127\.0\.0\.1/.test(u.host), r => r.abort());
  await p.goto(base + '/', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.VC && typeof PET !== 'undefined' && typeof RP !== 'undefined');
  await p.evaluate(async ([look, leg, m, got, w, all]) => {
    window.GO = async (ms, skip) => { for (let t = 0; t < ms; t += 16) { window.SKIP = skip || t + 16 < ms; VC.step(16); if (t % 320 === 0) await VC.real(1); } window.SKIP = 0; }; window.M0 = m; window.SKIP = 1;
    await VC.real(400); await GO(1500, 1); RP.set(0, look, 'default'); await GO(300, 1); RP.go('mid', ''); await GO(2600, 1); const d = document.querySelector('.dz'); d && d.remove(); const ph = document.getElementById('ph'); ph.classList.remove('dz-on'); if (w) { ph.style.width = w[0] + 'px'; ph.style.height = w[1] + 'px'; }
    await GO(200, 1); const of = LEGS.of; LEGS.of = st => { const r = of(st); if (r) { Object.assign(r, { o: leg.thing, part: leg.part, play: leg.play, carry: leg.carry, name: LEGS.ON[leg.thing], pn: LEGS.PN[leg.part] }); if (got) r.st.got = 1; } return r; }; { const c = [...document.querySelectorAll('.nx')].filter(c => c._st); c.forEach(c => { c._st.m = all; }); c[c.length - 1]._st.done = false; S._legs = {}; }   /* 样例线走到一半时三站都做完了，留最后一站没做 */
    for (const k of ['idle', 'talk', 'poke', 'sniff', 'cheer', 'sad', 'sleep', 'walk', 'walkr', 'walkf', 'walkb', 'walks', 'walkq']) { const i = PET.sheet(k); for (let n = 0; n < 400 && !i.complete; n++) await VC.real(10); }
    openWalk({ pet: true, play: false }); window.SKIP = 0;
  }, [o.look, LEG, o.m, o.got, o.size, M_ALL]);
  const ev = (t, x, y) => p.evaluate(([t, x, y]) => { const cv = document.querySelector('.pm__3d'), r = cv.getBoundingClientRect(), k = r.width / cv.offsetWidth; (window.TO && t !== 'pointerdown' ? window.TO : cv).dispatchEvent(new PointerEvent(t, { pointerId: 1, bubbles: true, clientX: r.left + x * k, clientY: r.top + y * k })); }, [t, x, y]);
  const el = (sel, t, x, y) => p.evaluate(([sel, t, x, y]) => { const b = document.querySelector(sel), r = document.querySelector('.pm').getBoundingClientRect(), k = r.width / document.querySelector('.pm').offsetWidth; b && b.dispatchEvent(new PointerEvent(t, { pointerId: 1, bubbles: true, clientX: r.left + x * k, clientY: r.top + y * k })); }, [sel, t, x, y]);
  return { p, step: (ms, skip) => p.evaluate(([ms, s]) => GO(ms, s), [ms, skip]), start: () => p.evaluate(() => PETW.start()), zero: m => p.evaluate(m => { window.CUE0 = window.performance.now() - m; }, m), setm: m => p.evaluate(m => m ? PETW.setm(m) : PETW.jump(0), m), down: (x, y) => ev('pointerdown', x, y), move: (x, y) => ev('pointermove', x, y), up: (x, y) => ev('pointerup', x, y),
    btn: (k, t, x, y) => el(k === 'ball' ? '.pm__ball' : '.pm__ck', t, x, y),
    info: () => p.evaluate(() => { const g = PETW.a, q = s => { const e = document.querySelector(s), r = e && e.getBoundingClientRect(), b = document.querySelector('.pm').getBoundingClientRect(), k = b.width / document.querySelector('.pm').offsetWidth; return e && r.width && getComputedStyle(e).opacity > .3 ? { t: e.textContent.slice(0, 20), x: +((r.left - b.left) / k).toFixed(1), y: +((r.top - b.top) / k).toFixed(1), w: +(r.width / k).toFixed(1), h: +(r.height / k).toFixed(1) } : null; }; return { act: g.state, foot: BX.y + BX.h, tall: BX.h, x: BX.x, bub: q('.pm__bub'), ball: q('.pm__ball'), ck: q('.pm__ck'), part: q('.pm__part'), sug: q('.ai__sugs button'), go: q('.walk__arr button'), errs: VC.errs.splice(0).slice(0, 3) }; }),
    shot: () => p.locator('#ph').screenshot({ animations: 'allow' }) };
}
async function mini(br, base, o) {
  const p = await br.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 }); p.on('pageerror', e => log('小程序报错', e.message.slice(0, 160))); await p.goto(base + '/mini'); let m = o.m; const data = () => ({ leg: { ...LEG, stop: 3, m, m0: M_ALL, arrived: !m, got: !!o.got }, anchor: 1, seed: 7, art: { base: '/props/' } });
  await p.evaluate(([o, d, w]) => { let s = 7; Math.random = () => { s = s * 16807 % 2147483647; return .02 + .96 * s / 2147483647; }; PET.mount('pages/playrun/components/run-pet-mode/index', { show: true, pet: o.pet, look: o.look, pal: 'default', reduced: false, run: {}, data: d }, { w: w[0], h: w[1], bg: PET.bg(o.look, 'default') }); }, [o, data(), o.size || [390, 844]]);
  const fire = (n, x, y, k) => p.evaluate(([n, x, y, k]) => { const t = [{ clientX: x, clientY: y }], up = /Up/.test(n); CUR.self[n]({ type: up ? 'touchend' : 'touchmove', timeStamp: PET.clock.now, touches: up ? [] : t, changedTouches: t, currentTarget: { dataset: { k } } }); }, [n, x, y, k]);
  return { p, /* 示范是样式里的动画，也让它走假时钟：出来那一刻记下，之后按钟定在该在的地方 */
    step: ms => p.evaluate(async ms => { for (let t = 0; t < ms; t += 16) { await PET.go(16); document.querySelectorAll('.rm__cue').forEach(e => e.getAnimations().forEach(a => { if (a.t0 == null) { a.t0 = PET.clock.now; a.pause(); } a.currentTime = PET.clock.now - a.t0; })); } }, ms), start: () => p.evaluate(() => CUR.self.start()), now: () => p.evaluate(() => CUR.self.k.now()), setm: v => { m = v; return p.evaluate(d => CUR.props({ data: d }), data()); }, down: (x, y) => fire('onDown', x, y), move: (x, y) => fire('onMove', x, y), up: (x, y) => fire('onUp', x, y), btn: (k, t, x, y) => fire({ pointerdown: 'dragDown', pointermove: 'dragMove', pointerup: 'dragUp' }[t], x, y, k),
    info: () => p.evaluate(() => { const box = document.getElementById('phone').getBoundingClientRect(), q = s => { const e = document.querySelector(s), r = e && e.getBoundingClientRect(); return e && r.width ? { t: e.textContent.slice(0, 20), x: +(r.left - box.left).toFixed(1), y: +(r.top - box.top).toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } : null; }, b = CUR.self.body(); return { act: window.ACT && ACT.name, foot: b.bottom, tall: b.h, x: b.x, box: b, at: CUR.self.tell('at'), bub: q('[class*=say],[class*=bub]'), ball: q('.rm__ball'), ck: q('.rm__ck'), part: q('.rm__part'), sug: q('.rm__ask'), go: q('.rm__btn'), errs: PET.errors.splice(0).slice(0, 3) }; }),
    shot: () => p.locator('#phone').screenshot() };
}
/* 米数一小步一小步地改（真机上定位也是这样）：一下跳过 25 米地就往后退，它去追，说话和闻的动作两边都会被走路盖掉。
   剧本：[时刻, 做什么, 参数…]。body 是当时小程序量到的宠物的框，手指按它落，两边落在同一点 */
const PLAN = {
  /* 站着、说话（带换动作的连续帧）、走开、回来、往前走、闻、到站 */
  road: { m: 325, got: 1, list: [[3504, 'shot', 'stand'], [4000, 'setm', 319], [4000, 'film', 'talk', 18], [4992, 'shot', 'talk'], [9008, 'tap', .5, .47], [9600, 'shot', 'away'], [10592, 'film', 'turn', 18], [11408, 'shot', 'back'], [15008, 'setm', 285], [15408, 'shot', 'walk'], [18000, 'setm', 92], [23008, 'setm', 86], [24208, 'shot', 'sniff'], [28000, 'setm', 0], [28608, 'shot', 'come'], [33008, 'shot', 'arr']] },
  /* 点头、肚子、脚，拎起来，松手 */
  touch: { m: 350, got: 1, list: [[4000, 'pet', .86, 0], [4096, 'shot', 'head'], [4096, 'film', 'head', 9], [8000, 'pet', .45, .1], [8160, 'shot', 'belly'], [8160, 'film', 'belly', 9], [12000, 'pet', .08, 0], [12096, 'shot', 'foot'], [12096, 'film', 'foot', 9], [16000, 'grab', .5, 0], [16400, 'drag', 0, -60], [16496, 'drag', 0, -120], [16592, 'drag', 0, -170], [17408, 'shot', 'lift'], [17600, 'drop'], [17600, 'film', 'drop', 27], [18208, 'shot', 'land']] },
  toys: { m: 350, got: 1, list: [[4000, 'toy', 'ball'], [4304, 'shot', 'fly'], [4304, 'film', 'ball', 27], [6400, 'shot', 'back'], [12000, 'toy', 'ck'], [12304, 'shot', 'eat'], [12000, 'film', 'eat', 18]] },
  /* 扔出去的头一秒，从松手那一格拍起 */
  toss: { m: 350, got: 1, list: [[4000, 'toy', 'ball'], [4000, 'film', 'toss', 30]] },
  /* 到站：头一秒每格拍，再量走到哪；一下跳 25 米追上来 */
  come: { m: 86, got: 1, list: [[6000, 'setm', 0], [6000, 'film', 'come', 30], [6960, 'trace', 45]] },
  lag: { m: 319, got: 1, list: [[6000, 'setm', 285], [6000, 'film', 'lag', 24], [6768, 'trace', 25], [12000, 'setm', 251], [12000, 'trace', 30]] },
  /* 点右边、点左边的地：侧着走、转身走；再等它睡着 */
  side: { m: 350, got: 1, list: [[4000, 'tap', .93, .72], [4000, 'film', 'right', 24], [9008, 'tap', .07, .72], [9008, 'film', 'left', 24], [14000, 'tap', .85, .5], [14000, 'film', 'far', 24]] },
  flat: { m: 350, got: 1, list: [[4000, 'tap', .88, .81], [4000, 'film', 'flat', 24], [4768, 'trace', 1]] },
  /* 开一个小游戏，拍它的示范。第五段写玩法：cue-peng-paper--turn */
  cue: { m: 350, got: 1, list: [[3504, 'setm', 0], [12000, 'start'], [14000, 'film', 'cue', 30]] },
  nap: { m: 350, got: 1, list: [[42000, 'film', 'nap', 6], [47008, 'shot', 'sleep']] },
  dig: { m: 230, got: 0, list: [[4000, 'setm', 215], [5808, 'shot', 'dig'], [10000, 'shot', 'held']] },
  look: { m: 325, got: 1, list: [[3504, 'shot', 'stand'], [4000, 'setm', 319], [4992, 'shot', 'talk'], [52000, 'shot', 'sleep'], [53008, 'setm', 0], [58000, 'shot', 'arr']] },
  trace: { m: 350, got: 1, list: [[4000, 'setm', 319], [4000, 'trace', 45], [12000, 'setm', 285], [15008, 'setm', 250], [18000, 'setm', 215], [21008, 'setm', 180], [24000, 'setm', 145], [27008, 'setm', 112], [30000, 'setm', 86], [30000, 'trace', 45], [40000, 'setm', 0], [40000, 'trace', 60]] },
  small: { m: 350, got: 1, list: [[3504, 'shot', 'stand'], [4000, 'setm', 0], [9008, 'shot', 'arr']] }
};
async function play(name, br, base) {
  const [plan, pet, look = 'paper', w, kind] = name.split('-'), P = PLAN[plan]; LEG = { strike: { thing: 'clock', part: 'hand', play: 'strike', carry: 'letter' }, turn: { thing: 'gramo', part: 'crank', play: 'turn', carry: 'letter' }, toss: { thing: 'mailbox', part: 'stamp', play: 'toss', carry: 'letter' }, catch: { thing: 'rail', part: 'rope', play: 'catch', carry: 'letter' }, code: { thing: 'telegraph', part: 'knob', play: 'code', carry: 'letter' } }[kind || 'strike']; const o = { pet, look, m: P.m, got: P.got, size: w ? [+w, 568] : null }; who = pet; miss.clear(); const A = await web(br[0], base, o); const B = await mini(br[1], base, o), info = {}; log(name, '开好了'); let t = 0, hand = null, at0 = null; const both = f => Promise.all([f(A), f(B)]);
  const go = async (to, skip) => { if (to > t) { await both(q => q.step(to - t, skip)); t = to; } }, save = async (k, x) => { const [a, b, i, j] = await Promise.all([A.shot(), B.shot(), A.info(), B.info()]); fs.writeFileSync(path.join(OUT, name + '.' + k + '.web.png'), a); fs.writeFileSync(path.join(OUT, name + '.' + k + '.mini.png'), b); if (!x) info[k] = { web: i, mini: j }; };
  for (const [at, act, ...a] of P.list) {
    await go(at); const W = o.size ? o.size[0] : 390, H = o.size ? o.size[1] : 844, bd = act === 'pet' || act === 'grab' ? (await B.info()).box : null;
    if (act === 'trace') { const l = info.trace = info.trace || []; for (let i = 0; i < a[0]; i++) { const [x, y] = await Promise.all([A.info(), B.info()]); l.push([t, x.act, +x.foot.toFixed(1), y.act, +y.foot.toFixed(1), +x.x.toFixed(1), +y.x.toFixed(1), x.bub && x.bub.y, y.bub && y.bub.y]); await go(t + 96); } }
    else if (act === 'shot') await save(a[0]); else if (act === 'setm') await both(q => q.setm(a[0])); else if (act === 'film') { for (let i = 0; i < a[1]; i++) { await save(a[0] + '-f' + String(i).padStart(2, '0'), 1); await go(t + 32); } }
    else if (act === 'start') { const m = await B.now(); await A.zero(m); await both(q => q.start()); }
    else if (act === 'tap') await both(async q => { await q.down(W * a[0], H * a[1]); await q.up(W * a[0], H * a[1]); });
    else if (act === 'pet' || act === 'grab') { hand = [bd.x + a[1] * bd.h, bd.bottom - bd.h / .98 * a[0]]; at0 = hand; await both(async q => { await q.down(...hand); if (act === 'pet') await q.up(...hand); }); }
    else if (act === 'drag') { hand = [at0[0] + a[0], at0[1] + a[1]]; await both(q => q.move(...hand)); } else if (act === 'drop') await both(q => q.up(...hand));
    else if (act === 'toy') await both(async q => { const x = a[0] === 'ball' ? 42 : 104, y = 736; await q.btn(a[0], 'pointerdown', x, y); await q.btn(a[0], 'pointerup', x, y); });
  }
  info.miss = [...miss]; fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(info, null, 1)); await A.p.close(); await B.p.close(); log(name, '好了，缺图：' + [...miss].join(' '));
}
(async () => { fs.mkdirSync(OUT, { recursive: true }); const s = await serve(), base = 'http://127.0.0.1:' + s.address().port, pw = require('playwright'), br = await Promise.all([pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pw.chromium.launch()]); try { for (const n of process.argv[2].split(',')) await play(n, br, base); } finally { await Promise.all(br.map(b => b.close())); s.close(); } })().catch(e => { console.error(e); process.exit(1); });
