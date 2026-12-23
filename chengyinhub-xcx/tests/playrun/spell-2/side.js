#!/usr/bin/env node
'use strict';
// 选字的残笔：网页和小程序外壳用同一根手指、同一道题走一遍，左网页右小程序。做法同 cmp-spell/cmp.js，题改成带残笔的。
//   node tests/playrun/spell-2/side.js <主题> <配色> --proto <原型目录> --out <放原图的目录> [--word 失物招领处 --miss 1,3 --more 人牌令勿头票] [--old] [--zhi] [--only proto|xcx] [--stop 时刻名]
//   --old 老题：小程序这边不带残笔。--zhi 支线：小程序从 run.side 走 sideKit，第 0 站。拼图用 cmp-spell/sheet.js --pick
// 两边都用假时钟：帧、定时器、CSS 过渡都按同一个时间走。
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const { stubs } = require('./stubs.js');
const { sideKit } = require('../../../pages/playrun/components/q-shell/contract.js');
const XCX = path.resolve(__dirname, '../../..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const PROTO = path.resolve(opt('--proto', process.env.DICE_PROTO || path.join(XCX, '../../proto'))), OUT = path.resolve(opt('--out', path.join(os.tmpdir(), 'spell-2'))), WORD = opt('--word', ''), MISS = opt('--miss', '0,1').split(',').map(Number), MORE = opt('--more', '镇武平安'), ONLY = opt('--only', ''), STOP = opt('--stop', '');
const flag = (k) => { const i = A.indexOf(k); return i >= 0 && !!A.splice(i, 1); }, OLD = flag('--old'), ZHI = flag('--zhi');
const [look = 'paper', pal = 'default'] = A, SITE = path.join(PROTO, 'proto/run/site');

const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

const COMMON = () => {
  // 只管题、宠物和扣心；故事页自己的入场动画随它走完，滚动驱动的不碰
  const mine = new WeakSet();
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { if (a.timeline !== document.timeline || (!mine.has(a) && a.playState === 'finished')) return; if (!mine.has(a)) { mine.add(a); if (!a.effect.target.closest('.jn,.qs,.pt') && !document.querySelector('.qs')) { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); return; } a.pause(); a.currentTime = 0; } const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
  let el = null;
  window.F = { down(p) { el = document.elementFromPoint(p[0], p[1]); SEND(el, 'down', p); }, move(p) { if (el) SEND(el, 'move', p); }, up(p) { if (el) SEND(el, 'up', p); el = null; } };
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

// 拿着的那个字中心在哪（算上还没走完的过渡）
const GHOST = () => { const g = document.querySelector('.gh,.qs__h'), o = document.querySelector('#ph,#phone'); if (!g || !o) return null; const a = g.getBoundingClientRect(), b = o.getBoundingClientRect(); return [a.left + a.width / 2 - b.left, a.top + a.height / 2 - b.top].map(Math.round); };
function Side(name, page, clip) {
  const S = { t: 0, page, lag: [] }, isP = name === 'proto', ev = (f, a) => page.evaluate(f, a), dir = path.join(OUT, [look, pal, WORD && 'word', OLD && 'old', ZHI && 'zhi'].filter(Boolean).join('-'));
  fs.mkdirSync(dir, { recursive: true });
  const tick = async (d) => { if (isP) { await page.clock.runFor(d); await ev((m) => PUMP(m), d); } else await ev(async (m) => { await SHOT.to(SHOT.t + m); PUMP(m); }, d); S.t += d; };
  S.go = async (ms) => { for (let l = Math.round(ms); l > 0; l -= 33) await tick(Math.min(33, l)); };
  S.shot = async (tag) => { await page.screenshot({ path: path.join(dir, `${tag}-${name}.png`), clip }); if (tag === STOP) throw new Error('停'); };
  S.until = async (want, max = 9000) => { for (let i = 0; i < max; i += 16) { if ((await ev(SIDE[name].ph)) === want) return; await tick(16); } throw new Error(`${name} 等不到 ${want}，现在是 ${await ev(SIDE[name].ph)}`); };
  S.tile = (t) => ev(SIDE[name].tile, t);
  S.cells = () => ev(SIDE[name].cells);
  S.down = (p) => ev((q) => F.down(q), p); S.move = (p) => ev((q) => F.move(q), p); S.up = (p) => ev((q) => F.up(q), p);
  const io = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  // 沿着折线走；marks = [[走到几成, 图名]]
  S.path = async (P, ms, marks = []) => { const L = [0], m = marks.slice(); for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const n = L.length - 1, at = (u) => { const s = io(u) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]; };
    const N = Math.round(ms / 33); for (let i = 1; i <= N; i++) { await S.move(at(i / N)); await S.go(33); if (marks.length) S.lag.push(await ev(GHOST)); if (m.length && i / N >= m[0][0]) await S.shot(m.shift()[1]); } };
  S.rub = (c) => { const P = []; for (let j = 0; j <= 6; j++) P.push([c.x + c.w * (j % 2 ? 0.97 : 0.03), c.y + c.h * (0.04 + 0.92 * j / 6)]); return P; };
  S.carry = async (t, c, marks) => { const a = await S.tile(t), b = [c.x + c.w / 2, c.y + c.h / 2 + 26]; if (0 && isP) { await page.mouse.move(...a); await page.mouse.down(); await S.go(132); await S.shot('2按下'); await page.mouse.move(5, 5); await page.mouse.up(); } await S.down(a); await S.go(132); await S.path([a, [(a[0] + b[0]) / 2 + 14, (a[1] + b[1]) / 2], b], 500, marks || []); await S.up(b); };
  return S;
}
async function walk(S, need, badCh) {
  await S.until('play'); await S.go(330); await S.shot('1刚打开'); await S.go(2300);
  const c = await S.cells(), L = c.length - 1, all = c.slice().sort((a, b) => a.x - b.x), x0 = all[0].x, x1 = all[L].x + all[L].w, y0 = c[0].y, h = c[0].h;
  // 还没放字，先把整块匾抹一遍
  const P0 = [0.05, 0.27, 0.49, 0.71, 0.93].flatMap((v, k) => (k % 2 ? [[x1, y0 + h * v], [x0, y0 + h * v]] : [[x0, y0 + h * v], [x1, y0 + h * v]]));
  await S.down(P0[0]); await S.path(P0, 2200); await S.up(P0[P0.length - 1]); await S.go(900); await S.shot('2抹过');
  for (let i = 0; i <= L; i++) { await S.carry(i === L ? badCh : need[i], c[i], i ? null : [[9, '']]); await S.go(400); if (i === L) await S.shot('3放上'); const P = S.rub(c[i]); await S.down(P[0]); await S.path(P, 1100); await S.up(P[6]); }
  await S.until('said'); await S.go(1300); await S.shot('4放错'); await S.go(3000);
  const m = [c[L].x + c[L].w * 0.5, c[L].y + c[L].h * 0.5]; await S.down(m); await S.go(66); await S.up(m); await S.go(500); await S.shot('5拿回');
  await S.carry(need[L], c[L]); await S.go(400); const P = S.rub(c[L]); await S.down(P[0]); await S.path(P, 1100); await S.up(P[6]);
  await S.until('won'); await S.go(700); await S.shot('6放对'); await S.until('read'); await S.go(2600); await S.shot('7收场');
}

// 服务器会下发的样子
const BASE = () => { const t = [...(WORD || '渡口')], miss = WORD ? MISS : [0, 1], k = { inputMode: 'pool', slots: t.map((ch, i) => (miss.includes(i) ? { i, kind: 'BLANK' } : { i, kind: 'PREFILLED', ch })), pool: WORD ? miss.map((i) => t[i]).concat([...MORE]) : ['渡', '口', '山', '上', '桥', '头', '车', '站'] }; return OLD ? k : stubs(k, t.join('')); };
const Q = '捡到的地方：□□，末班船，靠窗的座位。';
const SIDE_Q = () => ({ title: '洇开的两个字', tries: 0, done: false, reply: null, question: { kind: 'spell', kit: 'hangman', q: Q, config: BASE() } });
const KIT = () => (ZHI ? sideKit({ side: SIDE_Q() }) : Object.assign({ type: 'hangman', sessionId: 's1', version: 1, title: Q, solved: false, feedback: '', wrongFeedback: '', failureSeq: 0, mistakeCooldownSec: 0 }, BASE()));

async function main() {
  const srv = await serve(SITE), b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], res = {};
  let story = null, need = ['渡', '口'], badCh = '头', from = null;
  if (WORD) { const w = [...WORD]; need = MISS.map((i) => w[i]); badCh = MORE[0]; }
  const guard = async (n, S) => { try { await walk(S, need, badCh); } catch (e) { if (e.message !== '停') { errs.push(n + '：' + e.message); await S.shot('停在这里').catch(() => 0); } } res[n] = S.lag; };
  { // 原型
    const q = await b.newPage({ viewport: { width: 1300, height: 900 } }); q.on('pageerror', (e) => errs.push('原型：' + e.message)); await q.clock.install({ time: 1.7e12 }); await q.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await q.clock.pauseAt(1.7e12 + 6e4); await q.clock.runFor(1000);
    await q.evaluate(([l, c, w, m, more]) => { Element.prototype.setPointerCapture = Element.prototype.releasePointerCapture = () => {}; window.SEND = (el, t, p) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: p[0], clientY: p[1] })); RP.set(0, l, c === 'default' ? '' : c);
      if (w) { const o = JN.kinds.spell.open; JN.kinds.spell.open = (x) => { const t = [...w]; x.data = Object.assign({}, x.data, { text: w, miss: m, ans: m.map((i) => t[i]).join(''), pool: m.map((i) => t[i]).concat([...more]) }); o(x); }; } RP.q('spell'); }, [look, pal, WORD, MISS, MORE]);
    await q.evaluate(FONT, ['Rub']);
    await q.evaluate(COMMON); for (let i = 0; i < 300 && !(await q.evaluate(() => !!JN.X())); i++) await q.clock.runFor(16);
    from = await q.evaluate(() => { const L = []; JN.X().story.forEach((s) => { const l = L[s.ln] || (L[s.ln] = { text: '', x: s.x, y: s.t, z: s.z, h: s.h, lh: s.h, w: 0 }); l.text += s.c; l.w = s.x + s.w - l.x; }); return L.filter(Boolean); });
    story = await q.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    if (ONLY !== 'xcx') await guard('proto', Side('proto', q, story)); await q.close();
  }
  if (ONLY !== 'proto') { // 小程序
    const font = (n) => fs.readFileSync(path.join(SITE, `assets/fonts/${n}.woff2`)).toString('base64'), html = path.join(os.tmpdir(), `spell-2-${look}-${OLD}${ZHI}${WORD.length}-${pal}-${process.pid}.html`);
    fs.writeFileSync(html, buildPage(path.join(XCX, 'pages/playrun/components/q-shell')).html + `<style>@font-face{font-family:CyMaShan;src:url(data:font/woff2;base64,${font('mashan')});font-display:block}@font-face{font-family:CyWenKai;src:url(data:font/woff2;base64,${font('wenkai-sub')});font-weight:400 700;font-display:block}</style>`);
    const s = await b.newPage({ viewport: { width: 390, height: 844 } }); s.on('pageerror', (e) => errs.push('小程序：' + e.message)); await s.route(/pets5-1\/peng\//, (r) => r.fulfill({ path: path.join(SITE, 'pet', /(\w+)@/.exec(r.request().url())[1] + '.webp'), contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } }));
    await s.goto('file://' + html); await s.evaluate(COMMON); await s.evaluate(back(look, pal));
    await s.evaluate(FONT, ['CyMaShan', 'CyWenKai']);
    await s.evaluate(async ([l, c, lines, w, kit0, side]) => {
      window.SEND = (el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [x], changedTouches: [x] })); };
      await SHOT.open({ scene: 'walk-spell', look: l, pal: c }); BACK(document.getElementById('phone'));
      const L = SHOT.live, d = L.s.properties.data; let kit = d.kit;
      kit = kit0; L.opt.answer = w; L.kit = kit; if (side) { L.st = { run: Object.assign({}, L.st.run, { side }), stop: 0 }; Object.assign(d, { stop: 0 }); L.s.setProps({ run: L.st.run }); }
      L.s.setProps({ show: false }); L.s.setProps({ show: true, data: Object.assign({}, d, { kit, from: lines }) });
      let n = 0; const tick = () => { if (L.acts.length > n) { n = L.acts.length; L.judge(); const j = L.st.run.judge; if (j && j.result === 'wrong') L.set({ ...L.kit, wrongFeedback: '船从哪儿开？' }); } SHOT.clock.raf(tick); }; tick();
    }, [look, pal, from, WORD || '渡口', KIT(), ZHI ? SIDE_Q() : null]);
    await guard('xcx', Side('xcx', s, { x: 0, y: 0, width: 390, height: 844 })); fs.unlinkSync(html);
  }
  await b.close(); srv.close();
  if (res.proto && res.xcx) console.log('拿着的字的中心，每 33 毫秒：\n  网页 ' + JSON.stringify(res.proto) + '\n  小程 ' + JSON.stringify(res.xcx));
  if (errs.length) { console.log('出错：' + [...new Set(errs)].join('\n')); process.exitCode = 1; }
}
main().catch((e) => { console.error(e); process.exit(1); });
