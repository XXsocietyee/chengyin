#!/usr/bin/env node
'use strict';
// 选字：原型网页和小程序外壳用同一根手指、同一道题走一遍，每个时刻左网页右小程序并排。
//   node tests/playrun/cmp-spell/cmp.js <主题> <配色> --proto <原型目录> --out <放原图的目录> [--word 振威将军第 --miss 0,1] [--only proto|xcx] [--stop 时刻名]
//   node tests/playrun/cmp-spell/sheet.js … 再拼成大图
//   加 --long：一套主题一张长图 <主题>.jpg，每格写毫秒；--out 是放长图的目录，--raw 放原图。--stub 照后端的样子给空格子补上残笔，图名多一个「-残笔」
//   加 --long --probe：不出图，从判错、判对、读回复那一刻起逐帧量两边：整屏抖了多少、题面和「提示」多淡、成品图在哪
//   加 --long --gate 目录：只走一遍手拖的，另存七张原尺寸单格 <主题>-<序号>-<时刻>.jpg（390×844 的两倍）
//   加 --long --stub --burst 目录：从「错」露出来数 0 到 400 毫秒，每 33 毫秒左右一张，拼成 <主题>-判错连续.jpg；再说两边何时起抖、何时最暗、何时亮回来
// 两边都用假时钟：帧、定时器、CSS 过渡都按同一个时间走。
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const { freeze, PUMP_INIT } = require('./css-clock.js');
const { strip } = require('../cmp-sorting/lib.js');
const XCX = path.resolve(__dirname, '../../..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const PROTO = path.resolve(opt('--proto', process.env.DICE_PROTO || path.join(XCX, '../../proto'))), OUT = path.resolve(opt('--out', path.join(os.tmpdir(), 'cmp-spell'))), WORD = opt('--word', ''), MISS = opt('--miss', '0,1').split(',').map(Number), MORE = opt('--more', '镇武平安'), ONLY = opt('--only', ''), STOP = opt('--stop', ''), RAW = opt('--raw', ''), GATE = opt('--gate', ''), BURST = opt('--burst', ''), DPR = GATE || BURST ? 2 : 1, flag = (k) => A.includes(k) && !!A.splice(A.indexOf(k), 1), LONG = flag('--long'), STUB = flag('--stub'), PROBE = flag('--probe');
const [look = 'paper', pal = 'default'] = A, SITE = path.join(PROTO, 'proto/run/site');

const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

const COMMON = () => {
  // 不截图的帧先不画（软件显卡太慢）：贴图和参数照样送进去，只记下最后欠着的那一笔；截图前、有人要读这块画布前补画
  const GP = WebGLRenderingContext.prototype, draw = GP.drawArrays, owe = new Map(), pay = (c) => { const q = owe.get(c); if (q) { owe.delete(c); draw.apply(q[0], q[1]); } };
  GP.drawArrays = function skip(...a) { if (this.getParameter(this.FRAMEBUFFER_BINDING)) draw.apply(this, a); else owe.set(this.canvas, [this, a]); };
  window.FLUSH = () => [...owe.keys()].forEach(pay);
  [[CanvasRenderingContext2D.prototype, 'drawImage'], [GP, 'texImage2D']].forEach(([o, k]) => { const f = o[k]; o[k] = function read(...a) { const c = a.find((v) => v instanceof HTMLCanvasElement); if (c) pay(c); return f.apply(this, a); }; });
  const rp = GP.readPixels; GP.readPixels = function read(...a) { pay(this.canvas); return rp.apply(this, a); };
  ['toDataURL', 'toBlob'].forEach((k) => { const f = HTMLCanvasElement.prototype[k]; HTMLCanvasElement.prototype[k] = function read(...a) { pay(this); return f.apply(this, a); }; });
  let el = null;
  // 手一动，新起的过渡从这一刻算起
  const send = (t, p) => { if (el) SEND(el, t, p); if (t === 'up') el = null; return Promise.resolve().then(() => PUMP(0)); };
  window.F = { down(p) { el = document.elementFromPoint(p[0], p[1]); return send('down', p); }, move: (p) => send('move', p), up: (p) => send('up', p) };
};
// 毛笔字先装好再截，没装上就直接报错，不拿替代字体充数
const FONT = async (L) => { for (const f of L) { const r = await document.fonts.load(`40px ${f}`, '渡口'); if (!r.length || r[0].status !== 'loaded') throw new Error('字体没装上：' + f); } };
const SIDE = {
  proto: {
    tile: (t) => { const e = [...document.querySelectorAll('.sp-t button')].find((b) => b.textContent === t && !b.classList.contains('out')), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; },
    cells: () => { const G = JN.test.spell.G(), r = G.x.live.querySelector('canvas').getBoundingClientRect(), k = r.width / G.RW; return G.vs.map((v) => ({ x: r.x + v.x * k, y: r.y + v.y * k, w: G.cw * k, h: G.ch * k })); },
    ph: () => (JN.X() ? (JN.X().ph === 'play' && JN.test.spell.G() ? (JN.test.spell.G().won ? 'won' : JN.test.spell.G().said ? 'said' : 'play') : JN.X().ph) : 'none'),
  },
  xcx: {
    tile: (t) => { const e = [...document.querySelectorAll('.qs__k')].find((b) => b.textContent === t && !/opacity:\s*0?\.13/.test(b.getAttribute('style'))), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; },
    cells: () => { const p = SHOT.live.kid().play, { B } = p.state(), D = B.RW / B.W; return p.model.vs.map((v) => ({ x: B.x + v.x / D, y: B.y + v.y / D, w: B.cw / D, h: B.ch / D })); },
    ph: () => { const s = SHOT.live.s, st = s.data.st, k = SHOT.live.kid(), G = k && k.play && k.play.state().G; return st.fly ? 'end' : st.read ? 'read' : G ? (G.won ? 'won' : G.hurt || (G.said && !G.wait) ? 'said' : 'play') : 'open'; },
  },
};

function Side(name, page, clip) {
  const S = { t: 0, page, name, shots: {}, info: {} }, isP = name === 'proto', ev = (f, a) => page.evaluate(f, a), dir = path.join(OUT, [look, pal, WORD && 'word'].filter(Boolean).join('-'));
  if (!LONG) fs.mkdirSync(dir, { recursive: true });
  // 过渡先走、帧后跑，和浏览器一样；帧里新起的从零算起。反过来的话，一段过渡被下一段接走时少走一帧，抖的幅度会小一半
  const tick = async (d) => { if (isP) { await ev((m) => PUMP(m), d); await page.clock.runFor(d); await ev(() => PUMP(0)); } else await ev(async (m) => { PUMP(m); await SHOT.to(SHOT.t + m); PUMP(0); }, d); S.t += d; };
  // 一拍一帧，只走 16 的整数倍：零头会让小程序那边多出一个 1 毫秒的碎帧，显影是按帧走的，就比网页快一半；一拍两帧的话，中间那帧起的过渡会差 16 毫秒
  S.go = async (ms) => { for (let l = Math.max(1, Math.round(ms / 16)); l > 0; l -= 1) await tick(16); };
  // 长图：这一刻是什么状态、走了几毫秒，两边各自量
  const snap = async (o) => { await ev(() => FLUSH()); return page.screenshot({ clip, ...o }); };
  S.age = () => ev(AGE[name]);
  S.at = async (tag, st, ms) => { let was = false; for (let i = 0; i < 900; i++) { const v = await S.age(), over = st === '开场' && was && v[0] !== st; /* 有的主题开场短，没到这一刻就完了：拍刚完的那一刻，图上照实写 */ was = was || v[0] === st; if (over || (v[0] === st && v[1] >= ms - 1)) { S.shots[tag] = await snap(); S.info[tag] = v; return; } await tick(16); } throw new Error(`${name} 等不到 ${st} ${ms}`); };
  S.now = async (tag) => { S.shots[tag] = await snap(); S.info[tag] = await S.age(); };
  S.shot = async (tag) => { await snap({ path: path.join(dir, `${tag}-${name}.png`) }); if (tag === STOP) throw new Error('停'); };
  S.until = async (want, max = 9000) => { for (let i = 0; i < max; i += 16) { if ((await ev(SIDE[name].ph)) === want) return; await tick(16); } throw new Error(`${name} 等不到 ${want}，现在是 ${await ev(SIDE[name].ph)}`); };
  S.tile = (t) => ev(SIDE[name].tile, t);
  S.cells = () => ev(SIDE[name].cells);
  S.down = (p) => ev((q) => F.down(q), p); S.move = (p) => ev((q) => F.move(q), p); S.up = (p) => ev((q) => F.up(q), p);
  const io = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  // 沿着折线走；marks = [[走到几成, 图名]]
  S.path = async (P, ms, marks = []) => { const L = [0], m = marks.slice(); for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const n = L.length - 1, at = (u) => { const s = io(u) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]; };
    const N = Math.round(ms / 32); for (let i = 1; i <= N; i++) { await S.move(at(i / N)); await S.go(32); if (m.length && i / N >= m[0][0]) await S.shot(m.shift()[1]); } };
  S.rub = (c) => { const P = []; for (let j = 0; j <= 6; j++) P.push([c.x + c.w * (j % 2 ? 0.97 : 0.03), c.y + c.h * (0.04 + 0.92 * j / 6)]); return P; };
  S.carry = async (t, c, marks) => { const a = await S.tile(t), b = [c.x + c.w / 2, c.y + c.h / 2 + 26]; if (marks && isP && !LONG) { await page.mouse.move(...a); await page.mouse.down(); await S.go(132); await S.shot('2按下'); await page.mouse.move(5, 5); await page.mouse.up(); } await S.down(a); await S.go(132); if (marks && !isP && !LONG) await S.shot('2按下'); await S.path([a, [(a[0] + b[0]) / 2 + 14, (a[1] + b[1]) / 2], b], 500, marks || []); await S.up(b); };
  // 成品图落在故事里哪儿：网页量好，小程序拿去用（真机由故事页给）
  const at = path.join(dir, 'home.json');
  S.home = async (before) => { if (isP && !before) fs.writeFileSync(at, JSON.stringify(await ev(() => { const o = document.querySelector('#ph').getBoundingClientRect(), b = document.querySelector('.jnim').getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width }; }))); else if (!isP && before && fs.existsSync(at)) await ev((h) => { SHOT.live.opt.home2 = h; }, JSON.parse(fs.readFileSync(at, 'utf8'))); };
  S.log = () => ev(LOG, isP);
  return S;
}
// 量数：题面、反馈、匾、字块、宠物、继续
const LOG = (p) => { const o = document.querySelector(p ? '#ph' : '#phone').getBoundingClientRect(), r = (s) => [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width).slice(0, 1).map((e) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return [b.left - o.left, b.top - o.top, b.width, b.height].map((v) => Math.round(v * 10) / 10).join() + ` ${c.fontSize}/${c.lineHeight} ${c.fontWeight} ${c.color} ${c.backgroundColor}`; })[0] || ''; return p ? { 题面: r('.jn-q'), 反馈: r('.jn-m'), 匾: r('.sp-c'), 字块: r('.sp-t button'), 提示: r('.jn-h'), 返回: r('.tophd .cb'), 继续: r('.jn-go'), 回复: r('.jn-r p'), 图: r('.jn-o'), 宠物: r('.scr>.pt canvas'), 气泡: r('.pt__bub') } : { 题面: r('.qs__title'), 反馈: r('.qs__say'), 匾: r('.qs__c'), 字块: r('.qs__k'), 提示: r('.qs__hint'), 返回: r('.qs__disc'), 继续: r('.qs__go'), 回复: r('.qs__p'), 图: r('.qs__img'), 宠物: r('.qs__pet canvas'), 气泡: r('.rp__bub, .pt__bub') }; };

const AGE = {
  proto: () => { const x = JN.X(), n = JN.now(), T = (window.TT = window.TT || {}), set = (k) => [k, Math.round((n - (T[k] = T[k] == null ? n : T[k])) * 1000)]; if (!x) return ['none', 0]; if (x.ph === 'read') return set('读'); const G = JN.test.spell.G(); if (x.ph === 'open' || !G) return set('开场'); if (G.won) return ['对', Math.round((n - G.won) * 1000)]; if (G.said) return set('错'); return ['能动', Math.round((n - G.t) * 1000)]; },
  xcx: () => { const s = SHOT.live.s, st = s.data.st, k = SHOT.live.kid(), n = SHOT.clock.now() / 1000, T = (window.TT = window.TT || {}), set = (q) => [q, Math.round((n - (T[q] = T[q] == null ? n : T[q])) * 1000)]; if (st.fly) return ['none', 0]; if (st.read) return set('读'); const p = k && k.play; if (!p) return set('开场'); const { G } = p.state(), c = n - (T.off = T.off == null ? n - G.t : T.off); /* 题的钟从画布拿到那一刻起算 */ if (G.won) return ['对', Math.round((c - G.won) * 1000)]; if (G.said) return G.wait ? ['等回执', 0] : set('错'); return ['能动', Math.round((c - G.t) * 1000)]; },
};
// 逐帧量：题面挪了多少（整屏抖）、题面多淡、「提示」多淡、成品图或匾的上沿
const RULER = (p) => { const o = document.querySelector(p ? '#ph' : '#phone').getBoundingClientRect(), q = document.querySelector(p ? '.jn-q' : '.qs__q'), h = document.querySelector(p ? '.jn-h' : '.qs__hint'), m = document.querySelector(p ? '.jn-o' : '.qs__img'), r = q.getBoundingClientRect(), f = (v) => Math.round(v * 100) / 100, op = (e) => (e ? f(Number(getComputedStyle(e).opacity)) : 0); return { x: f(r.left - o.left), y: f(r.top - o.top), q: op(q), h: op(h), m: m && m.getBoundingClientRect().width ? f(m.getBoundingClientRect().top - o.top) : null, w: m ? f(m.getBoundingClientRect().width) : null }; };
async function probe(S, st, ms, tag) { S.rows = S.rows || {}; const L = S.rows[tag] = []; for (let i = 0; i <= ms / 16; i++) { L.push([(await S.age())[1], await S.page.evaluate(RULER, S.name === 'proto')]); await S.go(16); } }
async function walkProbe(S, need, badCh) {
  await S.at('能动以后', '能动', 1300); const c = await S.cells(), L = c.length - 1, rub = async (q) => { const P = S.rub(q); await S.down(P[0]); await S.path(P, 1100); await S.up(P[6]); };
  for (let i = 0; i < c.length; i++) { await S.carry(i === L ? badCh : need[i], c[i]); await S.go(400); await rub(c[i]); }
  S.rows = { 站着: [[0, await S.page.evaluate(RULER, S.name === 'proto')]] };
  await S.at('判错', '错', 0); await probe(S, '错', 2700, '判错'); await S.go(1300); const o = [c[L].x + c[L].w * 0.5, c[L].y + c[L].h * 0.5]; await S.down(o); await S.go(66); await S.up(o); await S.go(300);
  await S.carry(need[L], c[L]); await S.go(400); await rub(c[L]); await S.at('判对', '对', 0); await probe(S, '对', 320, '判对'); await S.at('读', '读', 0); await probe(S, '读', 800, '读');
}
// 判错那一下的连续帧。一拍 16 毫秒，取离 33 的倍数最近的那一拍
async function walkBurst(S, need, badCh) {
  await S.at('能动以后', '能动', 1300); const c = await S.cells(), L = c.length - 1, isP = S.name === 'proto', when = Array.from({ length: 13 }, (_, i) => Math.round(i * 33.3 / 16));
  for (let i = 0; i <= L; i++) { await S.carry(i === L ? badCh : need[i], c[i]); await S.go(400); const P = S.rub(c[i]); await S.down(P[0]); if (i === L) { S.z = await S.page.evaluate(RULER, isP); S.pre = []; const go = S.go; S.go = async (ms) => { for (let l = Math.max(1, Math.round(ms / 16)); l > 0; l -= 1) { await go(16); S.pre.push([(await S.age())[0], await S.page.evaluate(RULER, isP)]); } }; await S.path(P, 1100); await S.up(P[6]); while (!S.pre.some((q) => q[0] === '错')) await S.go(16); S.go = go; } else { await S.path(P, 1100); await S.up(P[6]); } }
  const k0 = S.pre.findIndex((q) => q[0] === '错'); S.late = S.pre.length - 1 - k0; S.trace = S.pre.map((q) => q[1]); S.k0 = k0; S.isP = isP; S.rest = [S.z.x, S.z.y]; S.pics = {}; S.shake = [];
  for (let i = S.late; i <= 170; i++) { const n = when.indexOf(i); if (i > S.late) { await S.go(16); S.trace.push(await S.page.evaluate(RULER, isP)); } const q = S.trace[k0 + i]; if (n >= 0) { await S.now('b' + n); S.pics['b' + n] = S.shots['b' + n]; S.shake[n] = { ms: i * 16, 题面: [q.x, q.y, q.q], 提示: [q.h] }; } }
}
const when0 = (S) => { const ms = (i) => (i < 0 ? '没有' : (i - S.k0) * 16), T = S.trace, a = T.findIndex((q) => Math.abs(q.x - S.z.x) + Math.abs(q.y - S.z.y) > 0.05), d = T.findIndex((q) => q.q < 0.995), min = Math.min(...T.map((q) => q.q)), k = T.findIndex((q) => q.q <= min + 0.005), l = T.findIndex((q, i) => i > k && q.q > 0.995); return `起抖 ${ms(a)}；开始让开 ${ms(d)}；最暗 ${ms(k)}（${min}）；亮回来 ${ms(l)}`; };
async function walkLong(S, need, badCh) {
  await S.at('开场', '开场', 264); await S.at('开场 ', '开场', 561); await S.at('开场  ', '开场', 858); await S.at('示范最大', '能动', 1325); await S.at('能动以后', '能动', 2000); await S.go(300);
  const c = await S.cells(), L = c.length - 1, rub = async (q, marks) => { const P = S.rub(q); await S.down(P[0]); await S.path(P, 1100, marks); await S.up(P[6]); }, sh = S.shot; S.shot = S.now;
  await S.carry(need[0], c[0], [[0.55, '拖到一半']]); await S.go(99); await S.now('放下'); await S.go(500); await rub(c[0], [[0.6, '摸到一半']]);
  for (let i = 1; i < c.length; i++) { await S.carry(i === L ? badCh : need[i], c[i]); await S.go(400); await rub(c[i]); }
  await S.at('判错', '错', 0); await S.at('错了以后', '错', 500); await S.at('宠物滑进来', '错', 800); if (GATE) await S.at('错1秒', '错', 1000); await S.at('错了以后 ', '错', 2000); await S.go(2600); const o = [c[L].x + c[L].w * 0.5, c[L].y + c[L].h * 0.5]; await S.down(o); await S.go(66); await S.up(o); await S.go(300);
  await S.carry(need[L], c[L]); await S.go(400); await rub(c[L]);
  await S.at('判对', '对', 0); await S.at('答对以后', '对', 1000); await S.at('答对以后 ', '对', 2000); await S.at('读', '读', 264); await S.at('宠物走来', '读', 700); await S.at('站定', '读', 3400); S.shot = sh;
}
// 点按钮（读屏）：网页是键盘点字块，小程序是 .qs__k 的 bindtap
async function walkTap(S, need, k) {
  const P = S.name === 'proto', tap = (t) => S.page.evaluate(([p, x]) => { if (p) [...document.querySelectorAll('.sp-t button')].find((b) => b.textContent === x && !b.classList.contains('out')).click(); else { const q = SHOT.live.kid(); q.onTile({ currentTarget: { dataset: { k: q.play.model.tiles.findIndex((b) => b.t === x && !b.v) } } }); } }, [P, t]);
  await S.at(k + '能动以后', '能动', 300); await S.go(1700); await tap(need[0]); await S.go(330); await S.now(k + '点了一个字'); for (const t of need.slice(1)) { await tap(t); await S.go(200); }
  await S.at(k + '判对', '对', 500); await S.at(k + '站定', '读', 3400);
}
async function longSheet(b, P, H) {
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, `${look}${pal === 'default' ? '' : '-' + pal}${STUB ? '-残笔' : ''}.jpg`), W = 234, T = Object.keys(P.shots).filter((k) => H.shots[k]), img = (S, k) => `<img src="data:image/png;base64,${S.shots[k].toString('base64')}">`;
  const m = await b.newPage({ viewport: { width: (W * 2 + 14) * 4 + 10, height: 600 } });
  await m.setContent(`<style>body{margin:0;background:#666;font:13px/17px sans-serif;color:#fff}main{display:grid;grid-template-columns:repeat(4,max-content);gap:10px;padding:8px}img{width:${W}px;margin-right:2px;vertical-align:top}b{display:block}div{width:${W * 2 + 4}px;white-space:nowrap}</style><main>${T.map((k) => `<div><b>${k.trim()}</b>左网页 ${P.info[k].join(' ')} ms　右小程序 ${H.info[k].join(' ')} ms<br>${img(P, k)}${img(H, k)}</div>`).join('')}</main>`);
  let Q = 88; do { await m.screenshot({ path: f, type: 'jpeg', quality: Q, fullPage: true }); Q -= 4; } while (fs.statSync(f).size > 400 * 1000 && Q > 20);
  await m.close(); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1000) + ' KB', 'Q' + (Q + 4)); T.forEach((k) => console.log(k, P.info[k].join(' '), '|', H.info[k].join(' ')));
  if (RAW) { const d = path.join(RAW, `${look}-${pal}${STUB ? '-stub' : ''}`); fs.mkdirSync(d, { recursive: true }); T.forEach((k, i) => [['网页', P], ['小程', H]].forEach(([n, S]) => fs.writeFileSync(path.join(d, `${String(i + 1).padStart(2, '0')}-${k.trim()}-${n}.png`), S.shots[k]))); }
}

/** 原尺寸单格：左网页右小程序，390×844 的两倍，每张不超过 500 KB */
async function gateSheet(b, P, H, pick) {
  fs.mkdirSync(GATE, { recursive: true });
  const m = await b.newPage({ viewport: { width: 784, height: 844 }, deviceScaleFactor: 2 }), src = (S, k) => `<img src="data:image/png;base64,${S.shots[k].toString('base64')}">`;
  let i = 0;
  for (const [n, k] of Object.entries(pick)) {
    i += 1; if (!P.shots[k] || !H.shots[k]) throw new Error('单格缺 ' + n);
    await m.setContent(`<style>body{margin:0;background:#666;display:flex;gap:4px}img{width:390px;height:844px;display:block}</style>${src(P, k)}${src(H, k)}`);
    const f = path.join(GATE, `${look}-${i}-${n}.jpg`); let Q = 92; do { await m.screenshot({ path: f, type: 'jpeg', quality: Q }); Q -= 4; } while (fs.statSync(f).size > 500 * 1000 && Q > 20);
    console.log(path.basename(f), Math.round(fs.statSync(f).size / 1000) + ' KB', 'Q' + (Q + 4));
  }
  await m.close();
}

async function walk(S, need, badCh) {
  await S.go(264); await S.shot('1开场a'); await S.go(297); await S.shot('1开场b'); await S.go(297); await S.shot('1开场c');
  await S.until('play'); await S.go(700); await S.shot('1开场d'); await S.go(600); await S.shot('1开场e'); await S.go(1300);
  const c = await S.cells(); S.out = { 打开: await S.log() };
  await S.carry(need[0], c[0], [[0.55, '3拖a'], [1, '3拖b']]); await S.go(99); await S.shot('3拖c');
  await S.go(500); const P0 = S.rub(c[0]); await S.down(P0[0]); await S.path(P0, 1100, [[0.35, '3摸a'], [0.6, '3摸b'], [1, '3摸c']]); await S.up(P0[6]);
  for (let i = 1; i < c.length; i++) { await S.carry(i === c.length - 1 ? badCh : need[i], c[i]); await S.go(400); const P = S.rub(c[i]); await S.down(P[0]); await S.path(P, 1100); await S.up(P[6]); }
  await S.until('said'); await S.go(132); await S.shot('4错a'); await S.go(400); await S.shot('4错b'); await S.go(400); S.out.错 = await S.log(); await S.shot('4错c'); await S.go(900); S.out.宠物来 = await S.log(); await S.shot('4错d'); await S.go(2200);
  const L = c.length - 1; await S.down([c[L].x + c[L].w * 0.5, c[L].y + c[L].h * 0.5]); await S.go(66); await S.up([c[L].x + c[L].w * 0.5, c[L].y + c[L].h * 0.5]); await S.go(300); await S.shot('4拿回');
  await S.carry(need[L], c[L]); await S.go(400); const P = S.rub(c[L]); await S.down(P[0]); await S.path(P, 1100); await S.up(P[6]);
  await S.until('won'); await S.go(200); await S.shot('5对a'); await S.go(900); await S.shot('5对b'); await S.until('read'); await S.go(264); await S.shot('5对c'); await S.go(700); await S.shot('5对d'); await S.go(2200); S.out.读 = await S.log(); await S.shot('5对e');
  await S.home(1); await S.page.evaluate(() => document.querySelector('.jn-go,.qs__go').click()); await S.page.waitForTimeout(150); await S.go(231); await S.shot('6收a'); await S.home(); await S.go(400); await S.shot('6收b');
}

const FULL = { x: 0, y: 0, width: 390, height: 844 };
let SEQ = 0;
async function openProto(b, port, errs, still) {
  const q = await b.newPage({ deviceScaleFactor: DPR, viewport: { width: 1300, height: 900 }, reducedMotion: still ? 'reduce' : 'no-preference' }); q.on('pageerror', (e) => errs.push('原型：' + e.message)); await q.clock.install({ time: 1.7e12 }); await q.goto(`http://127.0.0.1:${port}/index.html`); await q.clock.pauseAt(1.7e12 + 6e4); await q.clock.runFor(1000);
  await q.evaluate(([l, c, w, m, more]) => { Element.prototype.setPointerCapture = Element.prototype.releasePointerCapture = () => {}; window.SEND = (el, t, p) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: p[0], clientY: p[1] })); RP.set(0, l, c === 'default' ? '' : c);
    if (w) { const o = JN.kinds.spell.open; JN.kinds.spell.open = (x) => { const t = [...w]; x.data = Object.assign({}, x.data, { text: w, miss: m, ans: m.map((i) => t[i]).join(''), pool: m.map((i) => t[i]).concat([...more]) }); o(x); }; } RP.q('spell'); }, [look, pal, WORD, MISS, MORE]);
  await q.evaluate(FONT, ['Rub']);
  await freeze(q); await q.evaluate(COMMON); await q.evaluate(PUMP_INIT); for (let i = 0; i < 300 && !(await q.evaluate(() => !!JN.X())); i++) await q.clock.runFor(16);
  const from = await q.evaluate(() => { const L = []; JN.X().story.forEach((s) => { const l = L[s.ln] || (L[s.ln] = { text: '', x: s.x, y: s.t, z: s.z, h: s.h, lh: s.h, w: 0 }); l.text += s.c; l.w = s.x + s.w - l.x; }); return L.filter(Boolean); });
  const clip = await q.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  return { q, clip, from };
}
async function openXcx(b, errs, from, still) {
  const font = (n) => fs.readFileSync(path.join(SITE, `assets/fonts/${n}.woff2`)).toString('base64'), html = path.join(os.tmpdir(), `cmp-spell-${look}-${pal}-${process.pid}-${SEQ += 1}.html`);
  fs.writeFileSync(html, buildPage(path.join(XCX, 'pages/playrun/components/q-shell')).html + `<style>@font-face{font-family:CyMaShan;src:url(data:font/woff2;base64,${font('mashan')});font-display:block}@font-face{font-family:CyWenKai;src:url(data:font/woff2;base64,${font('wenkai-sub')});font-weight:400 700;font-display:block}</style>`);
  const s = await b.newPage({ deviceScaleFactor: DPR, viewport: { width: 390, height: 844 } }); s.on('pageerror', (e) => errs.push('小程序：' + e.message)); await s.route(/pets5-1\/peng\//, (r) => r.fulfill({ path: path.join(SITE, 'pet', /(\w+)@/.exec(r.request().url())[1] + '.webp'), contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } }));
  await s.goto('file://' + html); fs.unlinkSync(html); await s.evaluate(() => { document.documentElement.lang = 'zh-CN'; });   // 和网页同一个语言，标点才用同一个字形
  await freeze(s); await s.evaluate(COMMON); await s.evaluate(PUMP_INIT); await s.evaluate(back(look, pal));
  await s.evaluate(FONT, ['CyMaShan', 'CyWenKai']);
  await s.evaluate(async ([l, c, lines, w, m, more, still, stubs]) => {
    window.SEND = (el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [x], changedTouches: [x] })); };
    await SHOT.open({ scene: 'walk-spell', look: l, pal: c, reduced: still }); BACK(document.getElementById('phone'));
    const L = SHOT.live, d = L.s.properties.data; let kit = d.kit;
    if (w) { const t = [...w]; kit = { type: 'hangman', sessionId: 's1', version: 1, inputMode: 'pool', title: kit.title, slots: t.map((ch, i) => (m.includes(i) ? { i, kind: 'BLANK', ch: '' } : { i, kind: 'PREFILLED', ch })), pool: m.map((i) => t[i]).concat([...more]), solved: false, feedback: '', wrongFeedback: '', failureSeq: 0, mistakeCooldownSec: 0 }; L.opt.answer = w; L.kit = kit; }
    if (stubs && !kit.slots) { kit = { type: 'hangman', sessionId: 's1', version: 1, inputMode: 'pool', title: kit.title, slots: [...'渡口'].map((ch, i) => ({ i, kind: 'BLANK', ch: '' })), pool: kit.letterPool.chars, solved: false, feedback: '', wrongFeedback: '', failureSeq: 0, mistakeCooldownSec: 0 }; L.opt.answer = '渡口'; }   // 样例是老样子的题（只有字块），残笔跟着格子来，换成有格子的
    if (stubs) { const t = [...(w || '渡口')]; kit = L.kit = { ...kit, slots: kit.slots.map((q, i) => (q.kind === 'BLANK' && stubs[t[i]] ? { ...q, stub: stubs[t[i]] } : q)) }; }
    L.s.setProps({ show: false }); L.s.setProps({ show: true, data: Object.assign({}, d, { kit, from: lines }) });
    let n = 0; const tick = () => { if (L.acts.length > n) { n = L.acts.length; const o = (L.st.run.judges || {})[L.st.stop]; if (o) delete o.text; /* 真服务器只在判错那次带话，假判题器会一直带着 */ L.judge(); const j = L.st.run.judge; if ((w || stubs) && j && j.result === 'wrong') L.set({ ...L.kit, wrongFeedback: '船从哪儿开？' }); } SHOT.clock.raf(tick); }; tick();
  }, [look, pal, from, WORD, MISS, MORE, !!still, STUB ? require('../spell-2/stubs.js').S : null]);
  return s;
}
async function long(b, port, errs, need, badCh) {
  const both = async (fn, still) => {
    const { q, clip, from } = await openProto(b, port, errs, still), s = await openXcx(b, errs, from, still), L = [Side('proto', q, clip), Side('xcx', s, FULL)];
    await Promise.all(L.map((S) => fn(S).catch((e) => errs.push(`${S.name}：${e.message}`)))); await q.close(); await s.close(); return L;
  };
  if (PROBE) {
    const [P, H] = await both((S) => walkProbe(S, need, badCh)), p0 = P.rows.站着[0][1], h0 = H.rows.站着[0][1];
    ['判错', '判对', '读'].forEach((k) => { console.log(`— ${look} ${k}：毫秒 | 网页 抖 题面 提示 图上沿 图宽 | 小程序 同`); P.rows[k].forEach(([t, a], i) => { const [u, b2] = H.rows[k][i], one = (v, z) => `${(v.x - z.x).toFixed(1)},${(v.y - z.y).toFixed(1)} ${v.q} ${v.h} ${v.m} ${v.w}`; console.log(`${t}/${u} | ${one(a, p0)} | ${one(b2, h0)}`); }); });
    return;
  }
  if (BURST) { const [P, H] = await both((S) => walkBurst(S, need, badCh)); if (errs.length) return; if (P.late || H.late) throw new Error(`没停在「错」那一拍：${P.late} / ${H.late}`); fs.mkdirSync(BURST, { recursive: true }); console.log(await strip(P, H, path.join(BURST, `${look}-判错连续.jpg`))); console.log(`从「错」露出来数，毫秒\n网页：${when0(P)}\n小程序：${when0(H)}`); return; }
  if (GATE) { const [P, H] = await both((S) => walkLong(S, need, badCh)); await gateSheet(b, P, H, { 开场: '开场  ', 拖到一半: '拖到一半', 判错: '判错', 错1秒: '错1秒', 判对: '判对', 对1秒: '答对以后', 站定: '站定', 能动: '能动以后', 放下: '放下' }); return; }
  const R = await Promise.all([both((S) => walkLong(S, need, badCh)), both((S) => walkTap(S, need, '点按钮 · ')), both((S) => walkTap(S, need, '减弱动态 · '), true)]), all = (i) => ({ shots: Object.assign({}, ...R.map((x) => x[i].shots)), info: Object.assign({}, ...R.map((x) => x[i].info)) });
  await longSheet(b, all(0), all(1));
}

async function main() {
  const srv = await serve(SITE), b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], env: { ...process.env, FC_LANG: 'zh-cn' } }), errs = [], res = {};
  let need = ['渡', '口'], badCh = '头', from = null;
  if (WORD) { const w = [...WORD]; need = MISS.map((i) => w[i]); badCh = MORE[0]; }
  if (LONG) { try { await long(b, srv.address().port, errs, need, badCh); } finally { await b.close(); srv.close(); } if (errs.length) { console.log('出错：' + [...new Set(errs)].join('\n')); process.exitCode = 1; } return; }
  const guard = async (n, S) => { try { await walk(S, need, badCh); } catch (e) { if (e.message !== '停') { errs.push(n + '：' + e.message); await S.shot('停在这里').catch(() => 0); } } res[n] = S.out; };
  { const { q, clip, from: f } = await openProto(b, srv.address().port, errs); from = f; if (ONLY !== 'xcx') await guard('proto', Side('proto', q, clip)); await q.close(); }
  if (ONLY !== 'proto') await guard('xcx', Side('xcx', await openXcx(b, errs, from), FULL));
  await b.close(); srv.close();
  const p = res.proto || {}, x = res.xcx || {}; Object.keys(Object.assign({}, p, x)).forEach((k) => { console.log('— ' + k); Object.keys((p[k] || x[k])).forEach((j) => console.log('  ' + j + '\n    网页 ' + ((p[k] || {})[j] || '') + '\n    小程 ' + ((x[k] || {})[j] || ''))); });
  if (errs.length) { console.log('出错：' + [...new Set(errs)].join('\n')); process.exitCode = 1; }
}
main().catch((e) => { console.error(e); process.exit(1); });
