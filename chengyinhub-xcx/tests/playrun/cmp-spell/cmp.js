#!/usr/bin/env node
'use strict';
// 选字：原型网页和小程序外壳用同一根手指、同一道题走一遍，每个时刻左网页右小程序并排。
//   node tests/playrun/cmp-spell/cmp.js <主题> <配色> --proto <原型目录> --out <放原图的目录> [--word 振威将军第 --miss 0,1] [--only proto|xcx] [--stop 时刻名]
//   node tests/playrun/cmp-spell/sheet.js … 再拼成大图
// 两边都用假时钟：帧、定时器、CSS 过渡都按同一个时间走。
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const XCX = path.resolve(__dirname, '../../..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const PROTO = path.resolve(opt('--proto', process.env.DICE_PROTO || path.join(XCX, '../../proto'))), OUT = path.resolve(opt('--out', path.join(os.tmpdir(), 'cmp-spell'))), WORD = opt('--word', ''), MISS = opt('--miss', '0,1').split(',').map(Number), MORE = opt('--more', '镇武平安'), ONLY = opt('--only', ''), STOP = opt('--stop', '');
const [look = 'paper', pal = 'default'] = A, SITE = path.join(PROTO, 'proto/run/site');

const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

const COMMON = () => {
  // 只管题、宠物和扣心；故事页自己的入场动画随它走完，滚动驱动的不碰
  const mine = new WeakSet();
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { if (a.timeline !== document.timeline || (!mine.has(a) && a.playState === 'finished')) return; if (!mine.has(a)) { mine.add(a); if (!a.effect.target.closest('.jn,.qs,.pt') && !document.querySelector('.qs')) { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); return; } a.pause(); a.currentTime = a.currentTime > 40 ? 0 : a.currentTime || 0; } const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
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

function Side(name, page, clip) {
  const S = { t: 0, page }, isP = name === 'proto', ev = (f, a) => page.evaluate(f, a), dir = path.join(OUT, [look, pal, WORD && 'word'].filter(Boolean).join('-'));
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
    const N = Math.round(ms / 33); for (let i = 1; i <= N; i++) { await S.move(at(i / N)); await S.go(33); if (m.length && i / N >= m[0][0]) await S.shot(m.shift()[1]); } };
  S.rub = (c) => { const P = []; for (let j = 0; j <= 6; j++) P.push([c.x + c.w * (j % 2 ? 0.97 : 0.03), c.y + c.h * (0.04 + 0.92 * j / 6)]); return P; };
  S.carry = async (t, c, marks) => { const a = await S.tile(t), b = [c.x + c.w / 2, c.y + c.h / 2 + 26]; if (marks && isP) { await page.mouse.move(...a); await page.mouse.down(); await S.go(132); await S.shot('2按下'); await page.mouse.move(5, 5); await page.mouse.up(); } await S.down(a); await S.go(132); if (marks && !isP) await S.shot('2按下'); await S.path([a, [(a[0] + b[0]) / 2 + 14, (a[1] + b[1]) / 2], b], 500, marks || []); await S.up(b); };
  // 成品图落在故事里哪儿：网页量好，小程序拿去用（真机由故事页给）
  const at = path.join(dir, 'home.json');
  S.home = async (before) => { if (isP && !before) fs.writeFileSync(at, JSON.stringify(await ev(() => { const o = document.querySelector('#ph').getBoundingClientRect(), b = document.querySelector('.jnim').getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width }; }))); else if (!isP && before && fs.existsSync(at)) await ev((h) => { SHOT.live.opt.home2 = h; }, JSON.parse(fs.readFileSync(at, 'utf8'))); };
  S.log = () => ev(LOG, isP);
  return S;
}
// 量数：题面、反馈、匾、字块、宠物、继续
const LOG = (p) => { const o = document.querySelector(p ? '#ph' : '#phone').getBoundingClientRect(), r = (s) => [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width).slice(0, 1).map((e) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return [b.left - o.left, b.top - o.top, b.width, b.height].map((v) => Math.round(v * 10) / 10).join() + ` ${c.fontSize}/${c.lineHeight} ${c.fontWeight} ${c.color} ${c.backgroundColor}`; })[0] || ''; return p ? { 题面: r('.jn-q'), 反馈: r('.jn-m'), 匾: r('.sp-c'), 字块: r('.sp-t button'), 提示: r('.jn-h'), 返回: r('.tophd .cb'), 继续: r('.jn-go'), 回复: r('.jn-r p'), 图: r('.jn-o'), 宠物: r('.scr>.pt canvas'), 气泡: r('.pt__bub') } : { 题面: r('.qs__title'), 反馈: r('.qs__say'), 匾: r('.qs__c'), 字块: r('.qs__k'), 提示: r('.qs__hint'), 返回: r('.qs__disc'), 继续: r('.qs__go'), 回复: r('.qs__p'), 图: r('.qs__img'), 宠物: r('.qs__pet canvas'), 气泡: r('.rp__bub, .pt__bub') }; };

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

async function main() {
  const srv = await serve(SITE), b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], res = {};
  let story = null, need = ['渡', '口'], badCh = '头', from = null;
  if (WORD) { const w = [...WORD]; need = MISS.map((i) => w[i]); badCh = MORE[0]; }
  const guard = async (n, S) => { try { await walk(S, need, badCh); } catch (e) { if (e.message !== '停') { errs.push(n + '：' + e.message); await S.shot('停在这里').catch(() => 0); } } res[n] = S.out; };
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
    const font = (n) => fs.readFileSync(path.join(SITE, `assets/fonts/${n}.woff2`)).toString('base64'), html = path.join(os.tmpdir(), `cmp-spell-${look}-${pal}-${process.pid}.html`);
    fs.writeFileSync(html, buildPage(path.join(XCX, 'pages/playrun/components/q-shell')).html + `<style>@font-face{font-family:CyMaShan;src:url(data:font/woff2;base64,${font('mashan')});font-display:block}@font-face{font-family:CyWenKai;src:url(data:font/woff2;base64,${font('wenkai-sub')});font-weight:400 700;font-display:block}</style>`);
    const s = await b.newPage({ viewport: { width: 390, height: 844 } }); s.on('pageerror', (e) => errs.push('小程序：' + e.message)); await s.route(/pets5-1\/peng\//, (r) => r.fulfill({ path: path.join(SITE, 'pet', /(\w+)@/.exec(r.request().url())[1] + '.webp'), contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } }));
    await s.goto('file://' + html); await s.evaluate(COMMON); await s.evaluate(back(look, pal));
    await s.evaluate(FONT, ['CyMaShan', 'CyWenKai']);
    await s.evaluate(async ([l, c, lines, w, m, more]) => {
      window.SEND = (el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [x], changedTouches: [x] })); };
      await SHOT.open({ scene: 'walk-spell', look: l, pal: c }); BACK(document.getElementById('phone'));
      const L = SHOT.live, d = L.s.properties.data; let kit = d.kit;
      if (w) { const t = [...w]; kit = { type: 'hangman', sessionId: 's1', version: 1, inputMode: 'pool', title: kit.title, slots: t.map((ch, i) => (m.includes(i) ? { i, kind: 'BLANK', ch: '' } : { i, kind: 'PREFILLED', ch })), pool: m.map((i) => t[i]).concat([...more]), solved: false, feedback: '', wrongFeedback: '', failureSeq: 0, mistakeCooldownSec: 0 }; L.opt.answer = w; L.kit = kit; }
      L.s.setProps({ show: false }); L.s.setProps({ show: true, data: Object.assign({}, d, { kit, from: lines }) });
      let n = 0; const tick = () => { if (L.acts.length > n) { n = L.acts.length; L.judge(); const j = L.st.run.judge; if (j && j.result === 'wrong') L.set({ ...L.kit, [w ? 'wrongFeedback' : 'feedback']: '船从哪儿开？' }); } SHOT.clock.raf(tick); }; tick();
    }, [look, pal, from, WORD, MISS, MORE]);
    await guard('xcx', Side('xcx', s, { x: 0, y: 0, width: 390, height: 844 })); fs.unlinkSync(html);
  }
  await b.close(); srv.close();
  const p = res.proto || {}, x = res.xcx || {}; Object.keys(Object.assign({}, p, x)).forEach((k) => { console.log('— ' + k); Object.keys((p[k] || x[k])).forEach((j) => console.log('  ' + j + '\n    网页 ' + ((p[k] || {})[j] || '') + '\n    小程 ' + ((x[k] || {})[j] || ''))); });
  if (errs.length) { console.log('出错：' + [...new Set(errs)].join('\n')); process.exitCode = 1; }
}
main().catch((e) => { console.error(e); process.exit(1); });
