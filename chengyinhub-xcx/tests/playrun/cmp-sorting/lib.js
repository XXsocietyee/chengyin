'use strict';
// 分类、连线、排序三种题并排对的公用部分：左网页右小程序，同一根手指、同一套中文字体、同一个假时钟。
// 起页、走时间、截图、量两边的数、拼长图都在这里；每种题只写自己怎么走（cmp-<题>/cmp.js）。
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const XCX = path.resolve(__dirname, '../../..'), F = 16.5;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

/* 两边共用。过渡跟假时钟走，第一次看见时从零算起（真的时间已经走了几十毫秒，机器快慢不同，不能算进去）；不截图的帧欠着不画（软件显卡慢），要截图或者题自己要读画布时补上，画的内容不变 */
const COMMON = () => {
  const HELD = '.jn,.qs,.fl-h,.rf,.rs,.pt';   // 这些里面的动画跟假时钟走；.fl-h 是网页判错的红边，.rf 是 run-feel，.rs 是 run-stage（它自己也抖题），.pt 是网页的宠物（不列进来，它滑进来那半秒会被直接跳完）
  // 动画一出现就停住：机器忙的时候，300 毫秒的抖动会在真的时间里先演完，图上就没有了
  const held = new WeakSet(), HOLD1 = (a) => { if (held.has(a)) return; held.add(a); a.pause(); a.currentTime = 0; }, an0 = Element.prototype.animate;
  Element.prototype.animate = function (...x) { const a = an0.apply(this, x); if (this.closest(HELD)) HOLD1(a); return a; };
  document.addEventListener('transitionrun', (e) => { if (e.target.closest && e.target.closest(HELD)) e.target.getAnimations({ subtree: !!e.pseudoElement }).forEach(HOLD1); }, true);
  document.addEventListener('animationstart', (e) => { if (e.target.closest && e.target.closest(HELD)) e.target.getAnimations().forEach(HOLD1); }, true);   // 样式表里的动画也一样：截图慢，红边会在真的时间里先演完
  const SEE = () => { const L = window.TRACE, q = L && document.querySelector('.jn-q,.qs__stem'); if (!q) return; const b = q.getBoundingClientRect(); let a = 1; for (let x = q; x && x.id !== 'ph' && x.id !== 'phone'; x = x.parentElement) a *= Number(getComputedStyle(x).opacity); L.push([b.left, b.top, a]); };   // 每一帧题面在哪、多透明
  window.PUMP = (ms) => { document.getAnimations().forEach((a) => { try { const el = a.effect.target; if (!el.closest(HELD)) { if (el.closest('#ph') && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); return; } HOLD1(a); const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } }); SEE(); };
  window.FINGER = (mk) => { let el = null; return { down(p) { el = document.elementFromPoint(p[0], p[1]); mk(el, 'down', p); }, move(p) { if (el) mk(el, 'move', p); }, up(p) { if (el) mk(el, 'up', p); el = null; } }; };
  // 从清屏起，这一帧传的数、画的块都记下来；补的时候整帧重放一遍
  const G = WebGLRenderingContext.prototype, raw = {}, owed = new Map(); let on = true;
  const pay = (gl) => { const L = owed.get(gl); if (!L) return; owed.delete(gl); L.forEach(([k, x]) => raw[k].apply(gl, x)); };
  Object.getOwnPropertyNames(G).filter((k) => /^(uniform.*[fiv]|useProgram|viewport|activeTexture|bindTexture|enable|disable|blendFunc|bindBuffer|vertexAttribPointer|enableVertexAttribArray|clearColor|clear|drawArrays)$/.test(k)).forEach((k) => { raw[k] = G[k]; G[k] = function (...x) { if (!on) { if (k === 'clear') owed.set(this, []); const L = owed.get(this); if (L) { L.push([k, x.map((v) => (v && v.length != null && typeof v !== 'string' ? v.slice() : v))]); if (k === 'clear' || k === 'drawArrays') return; } } else if (k === 'clear') owed.delete(this); raw[k].apply(this, x); }; });
  const t0 = G.copyTexImage2D; G.copyTexImage2D = function (...x) { pay(this); t0.apply(this, x); };
  window.PAY = (v) => { on = v; if (v) [...owed.keys()].forEach(pay); };
  const P2 = CanvasRenderingContext2D.prototype, i0 = P2.drawImage; P2.drawImage = function (c, ...x) { owed.forEach((_, gl) => { if (gl.canvas === c) pay(gl); }); return i0.call(this, c, ...x); };
  const r0 = G.readPixels; G.readPixels = function (...x) { pay(this); return r0.apply(this, x); };
  const u0 = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = function (...x) { owed.forEach((_, gl) => { if (gl.canvas === this) pay(gl); }); return u0.apply(this, x); };
};
// 两边用同一副字：苹方、宋体都换成 Noto
const FONT = async () => { const L = [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']].flatMap(([f, n]) => [['Regular', '100 500'], ['Bold', '501 900']].map(([w, r]) => new FontFace(f, `local("${n}-${w}")`, { weight: r }))); try { await Promise.all(L.map((f) => f.load())); } catch (e) { return; } L.forEach((f) => document.fonts.add(f)); };   // 没装 Noto 的（Mac）就用自带的苹方、宋体
// 屏幕上的字和按钮：在哪、多大、什么颜色、多透明
const BOXES = (isP) => { const P = document.querySelector(isP ? '#ph' : '#phone').getBoundingClientRect(), L = isP ? { 题面: '.jn-q', 返回: '.scr>.tophd .cb', 提示: '.jn-h', 那句话: '.jn-m', 成品: '.jn-o', 回复: '.jn-r p', 继续: '.jn-go', 宠物: '.pt', 气泡: '.pt__bub' } : { 题面: '.qs__stem', 返回: '.qs__disc', 提示: '.qs__hint', 那句话: '.qs__words', 成品: '.qs__img', 回复: '.qs__p', 继续: '.qs__go', 宠物: '.rp__pet', 气泡: '.rp__say' }, o = {};
  Object.keys(L).forEach((k) => { const e = document.querySelector(L[k]); if (!e) return; const r = e.getBoundingClientRect(), c = getComputedStyle(e); let a = 1; for (let x = e; x && x.id !== 'ph' && x.id !== 'phone'; x = x.parentElement) a *= Number(getComputedStyle(x).opacity); if (!r.width || c.visibility === 'hidden' || a < 0.01 || (k === '那句话' && !e.textContent.trim())) return; o[k] = [r.left - P.left, r.top - P.top, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(' ') + ` ${c.fontSize} ${c.color} a${a.toFixed(2)}`; }); return o; };

// app.wxss 全局带进来的变量（style/tokens.wxss 的 page 那一段）。没有它，用到 --cy-ease-* 的过渡整条作废：成品会一下跳上去，气泡不弹
const TOKENS = () => { const t = fs.readFileSync(path.join(XCX, 'style/tokens.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), i = t.indexOf('page {'), b = t.slice(i + 6, t.indexOf('}', i)); return `:root{${b.split(';').map((x) => x.trim()).filter((x) => x.startsWith('--')).join(';').replace(/([\d.]+)rpx/g, (m, n) => `${n * 390 / 750}px`)}}`; };

/** 一边。state 在页面里跑，回这种题自己的数（两边同样的键） */
function driver(page, isP, clip, state, zoom = 1) {
  const S = { page, isP, org: [clip.x, clip.y], t: 0, pics: {}, log: {}, said: {} };
  const fine = (n) => page.evaluate(async ([m, c]) => { for (let i = 0; i < c; i++) { await SHOT.to(SHOT.t + m); PUMP(m); } }, [F, n]);
  let odd = 0;
  S.go = async (ms) => { let n = Math.round(ms / F); while (n > 0) { if (isP) { odd ^= 1; await page.clock.runFor(odd ? 17 : 16); await page.evaluate((m) => PUMP(m), F); n -= 1; S.t += F; } else { const c = Math.min(n, 12); await fine(c); n -= c; S.t += F * c; } } };
  S.st = async () => Object.assign({}, await page.evaluate(state), S.rest ? { 抖: await page.evaluate(() => { const a = TRACE[0], b = TRACE[TRACE.length - 1]; return !!a && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 0.05; }) } : null);
  S.calm = async () => { await page.evaluate(() => { window.TRACE = []; }); S.rest = (await page.evaluate(BOXES, isP)).题面.split(' ').slice(0, 2).map(Number); };   // 没抖的时候题面在哪
  S.zero = () => { S.t0 = S.t; };
  // 从 zero 起第几毫秒截一张
  S.at = async (ms, tag) => { const left = S.t0 + ms - S.t; if (left > F) await S.go(left - F); await page.evaluate(() => PAY(true)); await S.go(F); S.pics[tag] = await page.screenshot({ clip }); S.said[tag] = Math.round(S.t - S.t0); S.log[tag] = Object.assign({}, await S.st(), await page.evaluate(BOXES, isP)); await page.evaluate(() => PAY(false)); };
  // 判错那一下：从 zero 起 0 到 400 毫秒，每两帧（33 毫秒）一张；抖了多少、题面和「提示」多透明一起记下
  // 就拍现在这一帧，不往前走
  S.snap = async (tag) => { await page.evaluate(() => PAY(true)); S.pics[tag] = await page.screenshot({ clip }); S.said[tag] = Math.round(S.t - S.t0); await page.evaluate(() => PAY(false)); };
  S.burst = async () => { const zero = await page.evaluate(() => TRACE.length - 1); const J = (S.shake = []); for (let i = 0; i <= 12; i++) { const ms = Math.round(i * 2 * F); if (i) { await S.go(F); await page.evaluate(() => PAY(true)); await S.go(F); } else await page.evaluate(() => PAY(true)); S.pics['b' + i] = await page.screenshot({ clip }); await page.evaluate(() => PAY(false)); const q = (await page.evaluate(BOXES, isP)), n = (k) => (q[k] ? [...q[k].split(' ').slice(0, 2).map(Number), Number(q[k].split(' a')[1])] : null); J.push({ ms, 题面: n('题面'), 提示: n('提示') }); } S.more = async () => { await S.go(700); S.trace = await page.evaluate(() => TRACE); S.at0 = zero; }; };
  // 走到 fn(状态) 成立的那一帧，从这里重新数毫秒
  S.until = async (fn, why, max = 15000) => { for (let i = 0; i < max; i += F) { const s = await S.st(); if (s && fn(s)) { S.zero(); return s; } await S.go(F); } throw new Error(`${isP ? '网页' : '小程序'}等不到${why}：${JSON.stringify(await S.st())}`); };
  const hand = (t, p) => page.evaluate(([k, q]) => window.F[k](q), [t, [p[0] * zoom + clip.x, p[1] * zoom + clip.y]]);
  // keep：走完不松手；stop(状态)：走到它成立就停在那儿不松手，从那一帧数毫秒。
  // 沿一串点走；mid = {几成: 名字} 走到那里截一张
  S.drag = async (P, ms, mid = {}, keep, stop) => {
    const L = [0]; for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const n = L.length - 1, at = (u) => { const s = (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [0, 1].map((j) => P[i - 1][j] + (P[i][j] - P[i - 1][j]) * k); };
    S.zero(); await hand('down', P[0]); const N = Math.round(ms / F), todo = Object.keys(mid).map(Number).sort();
    for (let i = 1; i <= N; i++) { if (todo.length && i / N >= todo[0]) await S.at(i * F, mid[todo.shift()]); else await S.go(F); await hand('move', at(i / N)); if (stop) { const s = await S.st(); if (stop(s)) { S.zero(); const p = at(i / N); return () => hand('up', p); } } }
    if (!keep) { await S.go(66); await hand('up', at(1)); }
    return () => hand('up', at(1));
  };
  S.tap = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
  return S;
}

/** o = {kind, look, pal, proto 目录, mine 给网页的题, kit 给小程序的 {kit, answer}, state:{proto,shell}, walk(S), late 结果晚多少毫秒才回来, page 换一个有 demo.js 的目录, host 给那一页的, hp 答错之前几颗心, still 两边的随机数都停在 0.5, ord 网页右边的次序, size 屏多大，不给就 390×844，给 {W, H, bar, top, safe} 就连状态栏和胶囊一起换；alone 只拍小程序；网页是整个手机等比缩小} → 两边 */
async function both(o) {
  const site = path.join(o.proto, 'proto/run/site'), box = o.size && o.size.W ? o.size : null, [W, HH] = box ? [box.W, box.H] : o.size || [390, 844], srv = await serve(site), url = `http://127.0.0.1:${srv.address().port}`, errs = [];
  const all = [], launch = async () => { const b = await chromium.launch({ executablePath: process.env.DICE_SHOT_BROWSER || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] }); all.push(b); return b; };   // 左右各开一个：本机的浏览器是单进程的，两页同开会崩
  const open = async (name, size) => { const b = await launch(), p = await b.newPage({ viewport: size, deviceScaleFactor: 2, reducedMotion: o.reduced ? 'reduce' : 'no-preference' }); p.on('pageerror', (e) => errs.push(`${name}：${e.message}`)); return p; };
  let give; const from = new Promise((ok) => { give = ok; }); let P, H;
  const left = async () => {
    const p = await open('网页', { width: 1300, height: 900 });
    await p.clock.install({ time: 1.7e12 }); await p.goto(url + '/index.html'); await p.evaluate(COMMON); await p.evaluate(FONT); await p.evaluate(() => Promise.all(['400 34px Rub', '600 20px "CY WenKai"'].map((f) => document.fonts.load(f, '她'))));
    if (W !== 390) await p.evaluate((k) => document.documentElement.style.setProperty('--fit', k), W / 390);
    await p.clock.pauseAt(1.7e12 + 6e5); await p.clock.runFor(1000);
    if (o.prep) await p.evaluate(o.prep);   // 开题以前先在网页里动一下，比如换掉故事那几行字
    await p.evaluate(([k, l, c, mine, still, ord]) => { Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; if (still) Math.random = () => 0.5; if (ord) JN.seedless = () => ord.slice(); window.F = FINGER((el, t, q) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: q[0], clientY: q[1] }))); RP.set(0, l, c === 'default' ? '' : c); if (mine) QUIZ.open(k, l, GAMES.findIndex((g) => g.id === '9900001'), c === 'default' ? null : c, mine); else RP.q(k); }, [o.kind, o.look, o.pal, o.mine || null, !!o.still, o.ord || null]);
    for (let i = 0; i < 300 && !(await p.evaluate(() => !!JN.X())); i++) await p.clock.runFor(16);
    if (o.hp) await p.evaluate((hp) => { ST().hp = hp; }, o.hp);   // 题打开以后再改：开一局会把三项重新发一遍
    give(await p.evaluate(() => ({ tip: JN.X().data.h && JN.X().data.h[0], slots: JN._od && JN._od.G && JN._od.G() ? JN._od.G().s.slice().sort((a, c) => a.slot - c.slot).map((s) => s.i) : null, from: JN.X().story.reduce((m, c) => { const l = m[c.ln]; if (l) { l.text += c.c; l.w = c.x + c.w - l.x + 2; } else m[c.ln] = { text: c.c, x: c.x, y: c.t + c.h / 2 - c.z * 0.9, z: c.z, lh: c.z * 1.8, h: c.z * 1.8, f: c.f, col: c.col, w: c.w }; return m; }, []) })));
    const r = await p.evaluate(() => { const q = document.querySelector('#ph').getBoundingClientRect(); return { x: q.left, y: q.top, width: q.width, height: q.height }; }); if (Math.abs(r.width - W) > 0.5) throw new Error(`网页的手机不是 ${W} 宽`);
    P = driver(p, true, r, o.state.proto, W / 390); await p.evaluate(() => PAY(false)); await o.walk(P);
  };
  const right = async () => {
    const f = o.alone ? o.alone : await from, p = await open('小程序', { width: W, height: HH }), built = buildPage(o.page || path.join(XCX, 'pages/playrun/components/q-shell'));
    const html = (built.html || built).replace('from: o.entry ? from(o.name, env.W) : []', 'from: window.CMP.from').replace("k === 'sorting' ? two :", 'window.CMP.kit ? window.CMP.kit : k === \'sorting\' ? two :').split('https://sample.test/').join(`${url}/assets/sample/`);   // 图和页面同源，画布才取得出来   // 故事那几行字用网页量出来的位置；题可以换
    if (!o.page && (!html.includes('window.CMP.from') || !html.includes('window.CMP.kit'))) throw new Error('demo.js 换了写法，接不上');
    await p.route('**/_shell', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await p.route(/\/peng\/.*\.webp/, (r) => { const g = path.join(site, 'pet', /(\w+)(@\w+)?\.webp/.exec(r.request().url())[1] + '.webp'); return fs.existsSync(g) ? r.fulfill({ path: g, contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });   // 宠物图在云上，拿网页那一份顶
    await p.goto(url + '/_shell'); await p.addStyleTag({ content: TOKENS() }); await p.evaluate(COMMON); await p.evaluate(back(o.look, o.pal)); await p.evaluate(FONT);
    await p.evaluate(() => Promise.all([['CyMaShan', 'mashan'], ['CyWenKai', 'wenkai-sub'], ['CY WenKai', 'wenkai-sub'], ['Rub', 'mashan']].map(([n, w]) => new FontFace(n, `url(/assets/fonts/${w}.woff2)`, w === 'mashan' ? {} : { weight: '400 700' }).load().then((x) => document.fonts.add(x)))));
    if (o.phone) await p.evaluate(...o.phone);   // 开题以前给小程序那边接上别的微信接口
    await p.evaluate(async ([k, l, c, x, reduced, still]) => { window.CMP = x; window.HOST = x.host; if (x.box) window.CHROME_BOX = x.box; if (still) Math.random = () => 0.5; window.WALK_SLOTS = x.slots; window.F = FINGER((el, t, q) => { const h = new Touch({ identifier: 1, target: el, clientX: q[0], clientY: q[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [h], changedTouches: [h] })); }); await SHOT.open({ scene: 'walk-' + k, look: l, pal: c, pet: 'peng', reduced, w: x.size[0], h: x.size[1] }); BACK(document.getElementById('phone')); const L = SHOT.live; let n = 0; let since = null; const tick = () => { if (L.acts.length > n && since == null) since = SHOT.clock.now(); if (L.acts.length > n && !window.HOLD && SHOT.clock.now() - since >= (x.late || 0)) { since = null; n = L.acts.length; L.judge(); const j = L.st.run.judges[3]; if (j && j.result === 'wrong' && x.peek && !j.peek) { j.peek = x.peek; L.put(); } if (j && j.result === 'wrong' && !j.text && L.st.run.judge.text) { j.text = L.st.run.judge.text; L.put(); } else if (j && j.result !== 'wrong' && j.text) { delete j.text; L.put(); } } SHOT.clock.raf(tick); }; tick(); }, [o.kind, o.look, o.pal, { from: f.from, slots: o.slots || f.slots, kit: o.kit || null, peek: o.peek || null, late: o.late || 0, host: o.host || '', hp: o.hp || 0, size: [W, HH], box }, !!o.reduced, !!o.still]);
    H = driver(p, false, { x: 0, y: 0, width: W, height: HH }, o.state.shell); await p.evaluate(() => PAY(false)); await o.walk(H);
  };
  const bad = (await Promise.all((o.alone ? [right()] : [left(), right()]).map((r) => r.then(() => null, (e) => { give({}); return e; })))).filter(Boolean);
  return { P, H, errs, bad, close: async () => { await Promise.all(all.map((b) => b.close().catch(() => null))); srv.close(); } };
}

/** 一套主题一张长图；格子上写时刻和两边各自的毫秒 */
async function sheet(P, H, tags, file, { w = 232, cols = 7, max = 400, note = {} } = {}) {
  const h = Math.round(w * 844 / 390), rows = Math.ceil(tags.length / cols), b = await chromium.launch({ executablePath: process.env.DICE_SHOT_BROWSER || undefined, args: ['--disable-dev-shm-usage'] }), m = await b.newPage({ viewport: { width: cols * (w * 2 + 12) + 8, height: rows * (h + 30) + 8 } });
  const im = (S, t) => (S && S.pics[t] ? `<img src="http://pic.local/${S === P ? 'p' : 'm'}/${encodeURIComponent(t)}">` : '<i></i>'), ms = (S, t) => (S && S.said[t] != null ? S.said[t] : '—');
  await m.route('http://pic.local/**', (r) => { const [, n, t] = new URL(r.request().url()).pathname.split('/'); r.fulfill({ contentType: 'image/png', body: (n === 'p' ? P : H).pics[decodeURIComponent(t)] }); });   // 图太多，不塞进网页里
  await m.setContent(`<style>body{margin:0;background:#777;font:15px/24px "Noto Sans CJK SC";color:#fff}main{display:flex;flex-wrap:wrap;gap:6px 10px;padding:4px}section div{display:flex;gap:2px}img,i{display:block;width:${w}px;height:${h}px;background:#555}</style><main>${tags.map((t) => `<section>${t}${note[t] ? ' · ' + note[t] : ''} · 网页 ${ms(P, t)} / 小程序 ${ms(H, t)} ms<div>${im(P, t)}${im(H, t)}</div></section>`).join('')}</main>`);
  fs.mkdirSync(path.dirname(file), { recursive: true }); let Q = 88; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 5; } while (fs.statSync(file).size > max * 1024 && Q > 25); await b.close(); return `${path.basename(file)} ${Math.round(fs.statSync(file).size / 1024)} KB Q${Q + 5}`;
}

/** 原尺寸单格：七个时刻一格一张，左网页右小程序，各 390×844 的两倍。pick = {开场: 截图的名字…} */
async function gate(P, H, pick, dir, tag, max = 500) {
  fs.mkdirSync(dir, { recursive: true }); const b = await chromium.launch({ args: ['--disable-dev-shm-usage'] }), m = await b.newPage({ viewport: { width: 1568, height: 1688 } }), out = [];
  for (const [i, k] of Object.keys(pick).entries()) {
    if (!pick[k]) continue; const t = pick[k], file = path.join(dir, `${tag}-${i + 1}-${k}.jpg`); if (!P.pics[t] || !H.pics[t]) { out.push(`${k}：少一边，没存`); continue; }
    await m.setContent(`<style>body{margin:0;background:#777;display:flex;gap:8px}img{display:block;width:780px;height:1688px}</style>${[P, H].map((S) => `<img src="data:image/png;base64,${S.pics[t].toString('base64')}">`).join('')}`); await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
    let Q = 92; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q }); Q -= 4; } while (fs.statSync(file).size > max * 1000 && Q > 40); out.push(`${path.basename(file)} ${Math.round(fs.statSync(file).size / 1000)} KB Q${Q + 4}`);
  }
  await b.close(); return out.join('\n');
}

/** 判错那一条连续帧：一格一对，左网页右小程序；下面写两边各抖了多少 */
async function strip(P, H, file, max = 500) {
  const w = 150, h = Math.round(w * 844 / 390), b = await chromium.launch({ args: ['--disable-dev-shm-usage'] }), m = await b.newPage({ viewport: { width: 13 * (w * 2 + 10) + 6, height: h + 50 }, deviceScaleFactor: 1 }), im = (S, i) => `<img src="data:image/png;base64,${S.pics['b' + i].toString('base64')}">`, d = (S, i) => { const q = S.shake[i].题面, z = S.isP ? S.rest : H.rest; return q ? `${(q[0] - z[0]).toFixed(1)},${(q[1] - z[1]).toFixed(1)}` : '没有题面'; };
  await m.setContent(`<style>body{margin:0;background:#777;font:15px/22px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:8px;padding:3px}div{display:flex;gap:2px}img{display:block;width:${w}px;height:${h}px}</style><main>${P.shake.map((q, i) => `<section>${q.ms} ms · 抖 ${d(P, i)} / ${d(H, i)}<div>${im(P, i)}${im(H, i)}</div></section>`).join('')}</main>`); await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
  fs.mkdirSync(path.dirname(file), { recursive: true }); let Q = 90; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 5; } while (fs.statSync(file).size > max * 1000 && Q > 30); await b.close(); return `${path.basename(file)} ${Math.round(fs.statSync(file).size / 1000)} KB\n` + P.shake.map((q, i) => `${q.ms} 题面 ${q.题面} → ${H.shake[i].题面}；提示 ${q.提示} → ${H.shake[i].提示}`).join('\n');
}

/** 掉心那一下两边各从哪一刻起、从那一刻数每一帧差多少 */
function jolt(P, H) {
  const one = (S) => { const [x, y] = S.trace[0], T = S.trace.map((q) => [q[0] - x, q[1] - y, q[2]]), a = T.findIndex((q) => Math.abs(q[0]) + Math.abs(q[1]) > 0.05), d = T.findIndex((q, i) => i >= a && a >= 0 && q[2] < 0.995); return { T, a, d, from: Math.round((a - S.at0) * F), dim: Math.round((d - S.at0) * F) }; }, p = one(P), h = one(H);
  if (p.a < 0 || h.a < 0) return `没抖：网页 ${p.a}，小程序 ${h.a}`;
  const rows = Array.from({ length: 20 }, (_, i) => [Math.round(i * F), p.T[p.a + i], h.T[h.a + i]]).filter((q) => q[1] && q[2]), f = (q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`, far = Math.max(...rows.map((q) => Math.hypot(q[1][0] - q[2][0], q[1][1] - q[2][1])));
  return `开始抖：判错后 网页 ${p.from} / 小程序 ${h.from} ms；题面开始让开：网页 ${p.dim} / 小程序 ${h.dim} ms（从抖起 ${p.dim - p.from} / ${h.dim - h.from}）\n从抖起逐帧（网页 / 小程序），最多差 ${far.toFixed(1)} 像素：` + rows.map((q) => `${q[0]}: ${f(q[1])} / ${f(q[2])}`).join('；');
}

/** 两边的数逐项比，差得比 eps 多的才列 */
function gaps(P, H, tags, eps = 0.35) {
  const out = []; tags.forEach((t) => { const a = P && P.log[t], c = H && H.log[t]; if (!a || !c) { out.push(`${t}：少一边`); return; } const d = []; [...new Set([...Object.keys(a), ...Object.keys(c)])].forEach((k) => { const x = a[k], y = c[k], far = (u, v) => (typeof u === 'number' && typeof v === 'number' ? Math.abs(u - v) > (Math.abs(u) < 2 && Math.abs(v) < 2 ? 0.04 : eps) : Array.isArray(u) && Array.isArray(v) ? u.length !== v.length || u.some((q, i) => far(q, v[i])) : u !== v); if (far(x, y)) d.push(`${k} ${JSON.stringify(x)} → ${JSON.stringify(y)}`); }); out.push(`${t}（${P.said[t]}/${H.said[t]}）${d.length ? '\n    ' + d.join('\n    ') : ' 数都一样'}`); }); return out.join('\n');
}
function args(d) { const A = process.argv.slice(2), opt = (k, v) => { const i = A.indexOf(k); return i < 0 ? v : A.splice(i, 2)[1]; }; const o = { proto: path.resolve(opt('--proto', path.join(XCX, '../../proto'))), out: path.resolve(opt('--out', d)), raw: opt('--raw', ''), way: opt('--way', ''), gate: opt('--gate', ''), burst: opt('--burst', ''), from: opt('--from', '判错') }; [o.look = 'paper', o.pal = 'default'] = A; return o; }
function raw(dir, tag, P, H) { if (!dir) return; fs.mkdirSync(dir, { recursive: true }); [['p', P], ['m', H]].forEach(([n, S]) => S && Object.keys(S.pics).forEach((t) => fs.writeFileSync(path.join(dir, `${tag}-${t}-${n}.png`), S.pics[t]))); }
module.exports = { serve, COMMON, FONT, XCX, both, sheet, gate, strip, jolt, gaps, args, raw, F };
