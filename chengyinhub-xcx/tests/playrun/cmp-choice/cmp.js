#!/usr/bin/env node
'use strict';
// 选择题·竹简：网页原型和小程序同一根手指、同一刻，左右并排。
//   git worktree add ../proto origin/proto/dice-run
//   node chengyinhub-xcx/tests/playrun/cmp-choice/cmp.js paper yellow [--out 目录] [--only 开场,答错 或 抽查] [--until 拖动] [--first 一次就答对]
// 走法和 m5-0/walk.js 一样，时刻更密。星尘、末世线上用句号，这里强行打开竹简看材料。
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const XCX = path.resolve(__dirname, '../../..'), A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const OUT = path.resolve(opt('--out', path.join(__dirname, 'shots'))), PROTO = path.resolve(opt('--proto', path.join(XCX, '../../proto'))), ONLY = opt('--only', '').split(',').filter(Boolean), LAST = opt('--until', ''), FIRST = A.includes('--first') && A.splice(A.indexOf('--first'), 1);
const [look = 'paper', pal = 'default'] = A;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith('/_x/') ? path.join(XCX, path.normalize(u.slice(3))) : path.join(dir, path.normalize(u)); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

/* 两边共用。过渡和动画跟假时钟走；不截图的帧不画（软件显卡太慢），画的内容不变 */
const COMMON = () => {
  const seen = new WeakSet();
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; return; } const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
  window.DRAW = true; const owed = new Map(); window.PAY = (on) => { window.DRAW = on; if (on) { owed.forEach((x, gl) => { gl.clear(gl.COLOR_BUFFER_BIT); d0.apply(gl, x); }); owed.clear(); } };   // 停着不动的那几帧也要补画出来
  const G = WebGLRenderingContext.prototype, d0 = G.drawArrays; G.drawArrays = function (...x) { if (window.DRAW) d0.apply(this, x); else owed.set(this, x); };
};
const len = (q, a, b) => { let d = 5; for (let j = a; j < b; j++) d += q[j].H - 11; return d; };
const GEO = { proto: () => { const G = JN.test.choice.G(); return G && !G.intro && !G.busy && G.it.map((q) => ({ y0: q.y0, H: q.H, h: q.h, w: q.w, z: q.L.map((l) => l[1]) })); }, shell: () => { const k = SHOT.live.kid(), m = k && k.m; return m && !m.g.intro && !m.busy() && m.g.rows.map((q) => ({ y0: q.y0, H: q.H, h: q.h, w: q.w, z: q.lines.map((l) => l.z) })); } };
// 竹简自己走到哪了：查两边是不是同一刻
const STATE = { proto: () => { const G = JN.test.choice.G(); return G && { t: +(G.x.now() - G.t0).toFixed(3), st: G.st, 走了: G.tj ? +(G.x.now() - G.tj).toFixed(3) : 0, a: +G.a.x.toFixed(3), b: +G.b.x.toFixed(3), 亮: G.W, 坏: +G.it[0].fail.toFixed(3), y0: +G.y0.toFixed(1), y1: +G.y1.toFixed(1) }; }, shell: () => { const k = SHOT.live.kid(), m = k && k.m, g = m && m.g; return g && { t: g.time && +g.time.toFixed(3), st: g.state, a: +g.a.x.toFixed(3), b: +g.b.x.toFixed(3), 亮: g.glow, 坏: +g.rows[0].fail.toFixed(3), y0: +g.y0.toFixed(1), y1: +g.y1.toFixed(1) }; } };
// 出现在屏幕上的东西：在哪、多大、什么颜色、多透明
const BOXES = (isP) => { const P = document.querySelector(isP ? '#ph' : '#phone').getBoundingClientRect(), L = isP ? { 题面: '.jn-q', 返回: '.scr>.tophd .cb', 提示: '.jn-h', 那句话: '.ch-a', 外面那句: '.jn-m', 成品: '.jn-o', 回复: '.jn-r p', 继续: '.jn-go', 宠物: '.pt', 气泡: '.pt__bub' } : { 题面: '.qs__stem', 返回: '.qs__disc', 提示: '.qs__hint', 那句话: '.qc__said', 外面那句: '.qs__say', 成品: '.qs__img', 回复: '.qs__p', 继续: '.qs__go', 宠物: '.rp', 气泡: '.rp__bub' }, o = {};
  Object.keys(L).forEach((k) => { const e = document.querySelector(L[k]); if (!e) return; const r = e.getBoundingClientRect(), c = getComputedStyle(e); let a = 1; for (let x = e; x && x.id !== 'ph' && x.id !== 'phone'; x = x.parentElement) a *= Number(getComputedStyle(x).opacity); if (!r.width || c.visibility === 'hidden' || a < 0.01) return; o[k] = [r.left - P.left, r.top - P.top, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(' ') + ` | ${c.fontSize}/${c.lineHeight} ${c.fontWeight} ${c.color} a${a.toFixed(2)}`; }); return o; };

function driver(name, page, clip) {
  const isP = name === 'proto', S = { shots: {}, log: {}, t: 0 };
  const step = (ms) => (isP ? page.clock.runFor(ms).then(() => page.evaluate((m) => PUMP(m), ms)) : page.evaluate(async (m) => { await SHOT.to(SHOT.t + m); PUMP(m); }, ms));
  const draw = (on) => page.evaluate((v) => PAY(v), on);
  S.go = async (ms) => { let left = Math.round(ms); while (left > 0) { const d = Math.min(33, left); await step(d); left -= d; S.t += d; } };
  S.shot = async (tag, ms = 34) => { await S.go(ms - 17); await draw(true); await S.go(17); S.shots[tag] = (await page.screenshot({ clip: { x: clip.x, y: clip.y, width: 390, height: 844 } })).toString('base64'); S.log[tag] = Object.assign({ 竹简: JSON.stringify(await page.evaluate(STATE[name])) }, await page.evaluate(BOXES, isP)); await draw(false); };
  S.geo = async () => { for (let i = 0; i < 200; i++) { const g = await page.evaluate(GEO[name]); if (g) return g; await S.go(33); } throw new Error(name + ' 等不到能动'); };
  const hand = (t, p) => page.evaluate(([k, q]) => F[k](q), [t, [p[0] + clip.x, p[1] + clip.y]]);
  // stop：走到几成时截一张
  S.drag = async (a, b, ms, stops = {}, hold) => { await hand('down', a); const N = Math.round(ms / 33); for (let i = 1; i <= N; i++) { await S.go(33); const u = i / N, s = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; await hand('move', [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]); for (const k of Object.keys(stops)) if (u >= stops[k] && !S.shots[k]) await S.shot(k); } if (hold) await S.shot(hold, 330); await S.go(66); await hand('up', b); };
  S.down = (p) => hand('down', p); S.up = (p) => hand('up', p); S.tap = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel); S.draw = draw; S.page = page; S.isP = isP; return S;
}

let homeIs; const HOME = new Promise((ok) => { homeIs = ok; });   // 故事里放成品图的地方，由故事页给；这里用原型量到的
async function walk(S) {
  const p = S.page, end = (k) => { if (LAST === k) throw new Error('到此为止'); };
  await S.draw(false);
  await S.shot('开场 0.3 秒', 300); await S.shot('开场 0.7 秒', 400); await S.shot('开场 1.2 秒', 500); await S.shot('开场 1.6 秒', 400); await S.shot('开场 2.9 秒', 1300); await S.go(500);
  if (!S.isP) await S.go(50);   // 外壳装上题比原型晚三帧，从这里起对齐，后面每一刻都是同一刻
  end('开场'); const q = await S.geo(), n = q.length, lo = q[n - 1].y0 + q[n - 1].H - 14, hi = q[0].y0 + 14; S.rows = q;
  await S.down([200, q[1].y0 + q[1].H / 2]); await S.shot('按下 0.1 秒', 100); await S.up([200, q[1].y0 + q[1].H / 2]); await S.shot('松开 0.25 秒', 250); await S.go(3400);
  if (!FIRST) {
  await S.drag([160, lo], [160, lo - len(q, 1, n)], 1080, { '推到一半': 0.5 }, '压扁'); end('拖动');
  await S.shot('刚压上', 200); await S.shot('开始坏', 800); await S.shot('坏到底', 420); await S.shot('弹开', 330); await S.shot('那句话', 1400); await S.shot('那句话 2', 1600); end('答错');
  await S.go(2600); await S.geo();
  }
  await S.drag([230, hi], [230, hi + len(q, 0, 2)], 860, { '坏过的被压': 0.35 }); await S.go(140); await S.drag([160, lo], [160, lo - len(q, 3, n)], 640);
  await S.shot('揭晓', 1050); await S.shot('收成', 700); const read = () => p.evaluate((x) => (x ? JN.X().ph === 'read' : SHOT.live.s.data.st.read), S.isP);
  await S.draw(true); for (let i = 0; i < 120 && !(await read()); i++) await S.go(17); await S.draw(false);
  await S.shot('缩到上面 0.2 秒', 200); await S.shot('接上回复 0.9 秒', 700); if (FIRST) for (let i = 0; i < 12; i++) await S.shot('宠物 ' + i, 83);   // 每 0.083 秒一格，看它压扁、弹起
  await S.shot('宠物压扁', 560); await S.shot('宠物弹起', 230); await S.shot('继续', 2000); end('答对');
  if (!S.isP) { const h = await HOME; await p.evaluate((v) => { SHOT.live.opt.home2 = v; }, h); }
  await S.tap(S.isP ? '.jn-go' : '.qs__go'); if (S.isP) { await p.waitForTimeout(200); homeIs(await p.evaluate(() => { const b = document.querySelector('.jnim').getBoundingClientRect(), o = document.querySelector('#ph').getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width }; })); } await S.shot('飞回 0.25 秒', S.isP ? 250 : 283); await S.shot('落下 0.65 秒', 400);
}
const SHEETS = { 开场: ['开场 0.3 秒', '开场 0.7 秒', '开场 1.2 秒', '开场 1.6 秒', '开场 2.9 秒'], 拖动: ['按下 0.1 秒', '松开 0.25 秒', '推到一半', '压扁'], 答错: ['开始坏', '坏到底', '弹开', '那句话', '坏过的被压'], 答对: ['揭晓', '收成', '缩到上面 0.2 秒', '接上回复 0.9 秒'], 收场: ['宠物压扁', '宠物弹起', '继续', '飞回 0.25 秒', '落下 0.65 秒'], 抽查: ['推到一半', '坏到底', '那句话', '收成', '继续'] };
const FN = { 开场: 'open', 拖动: 'drag', 答错: 'wrong', 答对: 'right', 收场: 'end', 抽查: 'mix' };

async function main() {
  const srv = await serve(path.join(PROTO, 'proto/run/site')), url = `http://127.0.0.1:${srv.address().port}`, launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
  const side = async (name, f) => { const b = await launch(), p = await b.newPage({ viewport: { width: name === 'proto' ? 1300 : 390, height: 900 } }); p.on('pageerror', (e) => errs.push(name + '：' + e.message)); let S; try { S = await f(p); await walk(S); } catch (e) { if (e.message !== '到此为止') errs.push(name + '：' + e.message); } await b.close(); homeIs(null); return S; };
  const proto = side('proto', async (p) => {
    await p.clock.install({ time: 1.7e12 }); await p.goto(url + '/index.html'); await p.evaluate(COMMON); await p.clock.pauseAt(1.7e12 + 60000); await p.evaluate(() => Promise.all(['400 34px Rub', '600 20px "CY WenKai"'].map((f) => document.fonts.load(f, '她'))));
    await p.evaluate(([l, c]) => { Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; let el = null; const go = (t, q) => { if (t === 'down') el = document.elementFromPoint(q[0], q[1]); el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: q[0], clientY: q[1] })); }; window.F = { down: (q) => go('down', q), move: (q) => go('move', q), up: (q) => go('up', q) }; RP.set(0, l, c === 'default' ? '' : c); RP.q('choice'); }, [look, pal]);
    for (let i = 0; i < 200 && !(await p.evaluate(() => !!JN.X())); i++) await p.clock.runFor(16);
    const c = await p.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; }); if (Math.abs(c.w - 390) > 0.5) throw new Error('原型的手机不是 390 宽'); return driver('proto', p, c);
  });
  const shell = side('shell', async (p) => {
    let html = buildPage(path.join(XCX, 'pages/playrun/components/q-shell')); html = html.html || html;
    const n = html.split("? 'choice-dot' : 'choice'").length; html = html.split("DOT_LOOKS.indexOf(look) >= 0 ? 'choice-dot' : 'choice'").join("'choice'"); if (n < 2) throw new Error('没找到选哪种选择题的那一行');
    await p.route('**/_shell', (r) => r.fulfill({ contentType: 'text/html', body: html })); await p.route(/\/peng\/.*\.webp/, (r) => { const m = /(\w+)(@\w+)?\.webp/.exec(r.request().url())[1], f = path.join(PROTO, 'proto/run/site/pet', m + '.webp'); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } }) : r.abort(); }); await p.goto(url + '/_shell'); await p.evaluate(COMMON); await p.evaluate(back(look, pal));
    await p.evaluate(() => Promise.all([['CyMaShan', 'mashan'], ['CyWenKai', 'wenkai-sub']].map(([n2, f]) => new FontFace(n2, `url(/assets/fonts/${f}.woff2)`, f === 'mashan' ? {} : { weight: '400 700' }).load().then((x) => document.fonts.add(x)))));
    await p.evaluate(async ([l, c]) => { let el = null; const go = (t, q) => { if (t === 'touchstart') el = document.elementFromPoint(q[0], q[1]); const x = new Touch({ identifier: 1, target: el, clientX: q[0], clientY: q[1] }); el.dispatchEvent(new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [x], changedTouches: [x] })); }; window.F = { down: (q) => go('touchstart', q), move: (q) => go('touchmove', q), up: (q) => go('touchend', q) }; await SHOT.open({ scene: 'walk-choice', look: l, pal: c, pet: 'peng' }); BACK(document.getElementById('phone')); const L = SHOT.live; let n2 = 0; const tick = () => { if (L.acts.length > n2) { n2 = L.acts.length; L.judge(); } SHOT.clock.raf(tick); }; tick(); }, [look, pal]);
    return driver('shell', p, { x: 0, y: 0 });
  });
  const [P, H] = await Promise.all([proto, shell]); srv.close();
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(), tag = look + (pal === 'default' ? '' : '-' + pal) + (FIRST ? '-first' : '');
  for (const k of Object.keys(SHEETS)) {
    const L = SHEETS[k].filter((x) => P.shots[x] || H.shots[x]); if (!L.length || (ONLY.length ? !ONLY.includes(k) : k === '抽查')) continue; const im = (S, x) => (S.shots[x] ? `<img src="data:image/png;base64,${S.shots[x]}">` : '<i></i>');
    const m = await b.newPage({ viewport: { width: L.length * 794 + 6, height: 880 } }); await m.setContent(`<style>body{margin:0;background:#777;font:15px/24px sans-serif;color:#fff}main{display:flex;gap:10px;padding:4px}div>div{display:flex;gap:4px}img,i{display:block;width:390px;height:844px}</style><main>${L.map((x) => `<div>${x}<div>${im(P, x)}${im(H, x)}</div></div>`).join('')}</main>`);
    const file = path.join(OUT, `${tag}-${FN[k]}.jpg`); let Q = 86; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 6; } while (fs.statSync(file).size > 300 * 1024 && Q > 20); console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024) + ' KB', 'Q' + (Q + 6)); await m.close();
  }
  if (FIRST) {
    const L = Object.keys(P.shots).filter((x) => /^宠物 \d/.test(x)), cell = (S, x) => `<div style="width:190px;height:260px;overflow:hidden;position:relative"><img style="position:absolute;left:-200px;top:-560px" src="data:image/png;base64,${S.shots[x]}"></div>`, m = await b.newPage({ viewport: { width: L.length * 194, height: 530 } });
    await m.setContent(`<style>body{margin:0;background:#777}main{display:flex;gap:4px}main>div{display:grid;gap:6px}</style><main>${L.map((x) => `<div>${cell(P, x)}${cell(H, x)}</div>`).join('')}</main>`); await m.screenshot({ path: path.join(OUT, tag + '-pet.jpg'), type: 'jpeg', quality: 80 });
  }
  await b.close(); fs.writeFileSync(path.join(process.env.LOG || require('os').tmpdir(), 'cmp-' + tag + '.json'), JSON.stringify({ rows: { 原型: P.rows, 小程序: H.rows }, at: Object.fromEntries(Object.keys(P.log).map((k) => [k, { 原型: P.log[k], 小程序: H.log[k] }])) }, null, 1));
  if (errs.length) { console.error([...new Set(errs)].join('\n')); process.exitCode = 1; }
}
main().catch((e) => { console.error(e); process.exit(1); });
