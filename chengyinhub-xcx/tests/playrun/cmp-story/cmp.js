#!/usr/bin/env node
'use strict';
// 剧情选择和网页逐帧并排：左网页，右小程序，同一根手指，同一个状态走到同一刻。
//   git worktree add ../proto origin/proto/dice-run
//   node chengyinhub-xcx/tests/playrun/cmp-story/cmp.js paper yellow [--out 目录] [--keep 目录：网页那边截过的留着，下次不再截] [--only 7：只出哪几张，7 是抽查配色]
// 两边各自报「这个状态走了几秒」，按它对齐，所以断网、等服务器、进场快慢都不会把时刻错开。
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const { STEPS, TREE, OPEN } = require('./story.js');
const XCX = path.resolve(__dirname, '../../..'), A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const OUT = path.resolve(opt('--out', path.join(__dirname, 'shots'))), KEEP = opt('--keep', ''), ONLY = opt('--only', ''), PROTO = path.resolve(opt('--proto', path.join(XCX, '../../proto'))), SITE = path.join(PROTO, 'proto/run/site');
const [look, pal = 'default'] = A, FONTS = path.join(SITE, 'assets/fonts');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

/* 过渡跟着假时钟走；手指 */
const COMMON = () => {
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { const el = a.effect.target; if (!el.closest('.jn,.qs,.pt,.nx')) { if (el.closest('#ph') && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); return; } if (a.playState !== 'paused') { a.pause(); a.currentTime = 0; } const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
  // 不截图的帧不往屏幕上画（软件显卡太慢）。画面每帧都从状态重算，跳过不影响后面
  const G = WebGLRenderingContext.prototype, draw = G.drawArrays; G.drawArrays = function skip(...a) { if (!window.LAZY || this.getParameter(this.FRAMEBUFFER_BINDING)) draw.apply(this, a); };
  window.FINGER = (mk) => { let el = null; return { down(p) { el = document.elementFromPoint(p[0], p[1]); mk(el, 'down', p); }, move(p) { if (el) mk(el, 'move', p); }, up(p) { if (el) mk(el, 'up', p); el = null; } }; };
};
/* 现在是什么状态、走了几秒、几句话在哪 */
const PEEK = {
  proto: () => { const x = JN.X(), z = JN.story.z(); if (!x) return { st: 'home' }; if (x.ph === 'read') { window.T9 = window.T9 || JN.now(); return { st: 'read', age: JN.now() - window.T9 }; } window.T9 = 0; if (!z || !z.m) return { st: 'enter' }; const n = x.lt; return { st: z.st, age: n - { in: z.ti, go: z.tg, set: z.tc, fin: z.tf }[z.st], fs: [z.z.t, z.z.b, z.z.o], runs: z.runs.map((r) => ({ k: r.k, y: r.y, lh: r.lh, s: r.s, L: r.L, gone: r.gone, lines: r.lines.map((l) => ({ x: l.x, y: l.y, w: l.w, t: l.cs.map((q) => q.c).join('') })) })) }; },
  shell: () => { const s = SHOT.live.s, v = s._m.view(), now = SHOT.clock.now() / 1000; if (v.ph === 'fly' || v.ph === 'done') return { st: 'home' }; if (v.ph === 'read') { window.T9 = window.T9 || now; return { st: 'read', age: now - window.T9 }; } window.T9 = 0; const k = SHOT.live.kid(), z = k && k.m && k.m.z; if (!z) return { st: 'enter' }; const n = k.clk.now(); return { st: z.st, age: n - { in: z.ti, go: z.tg, set: z.tc, fin: z.tf }[z.st], fs: [z.z.t, z.z.b, z.z.o], runs: z.runs.map((r) => ({ k: r.k, y: r.y, lh: r.lh, s: r.s, L: r.L, gone: r.gone, lines: r.lines.map((l) => ({ x: l.x, y: l.y, w: l.w, t: l.cs.map((q) => q.c).join('') })) })) }; },
};

function side(name, page) {
  const P = name === 'proto', S = { name, page, shots: {}, info: {} };
  const step = (ms) => (P ? page.clock.runFor(ms).then(() => page.evaluate((m) => PUMP(m), ms)) : page.evaluate(async (m) => { await SHOT.to(SHOT.t + m); PUMP(m); }, ms));
  S.go = async (ms) => { for (let left = Math.round(ms); left > 0; left -= 16) await step(Math.min(16, left)); };
  S.peek = () => page.evaluate(PEEK[name]);
  /** 走到 st 这个状态的第 sec 秒 */
  S.until = async (st, sec) => { for (let i = 0; i < 900; i += 1) { const v = await S.peek(); if (v.st === st && v.age > sec - 0.001) return v; await S.go(16); } throw new Error(`${name} 等不到 ${st}`); };
  const lazy = (v) => page.evaluate((x) => { window.LAZY = x; }, v);
  S.shot = async (tag) => { await lazy(false); await S.go(16); S.shots[tag] = await page.screenshot({ clip: P ? S.clip : { x: 0, y: 0, width: 390, height: 844 } }); S.info[tag] = await S.peek(); await lazy(S.info[tag].st !== 'fin' && S.info[tag].st !== 'read'); };
  S.full = () => lazy(false);
  const at = (p) => (P ? [p[0] + S.clip.x, p[1] + S.clip.y] : p);
  S.down = (p) => { S.p = p; return page.evaluate((q) => F.down(q), at(p)); };
  S.move = async (p, ms) => { const a = S.p, n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i += 1) { await S.go(16); S.p = [a[0] + (p[0] - a[0]) * i / n, a[1] + (p[1] - a[1]) * i / n]; await page.evaluate((q) => F.move(q), at(S.p)); } };
  S.up = () => page.evaluate((q) => F.up(q), at(S.p));
  S.option = async (i) => (await S.peek()).runs.filter((r) => r.k === 'o')[i];
  S.write = async (i) => { const r = await S.option(i); for (const l of r.lines) { const y = l.y + r.lh / 2; await S.down([l.x + 4, y]); await S.move([l.x + l.w + 6, y], Math.max(500, l.w * 4.2)); for (let k = 0; k < 40; k += 1) { const v = await S.peek(); if (v.st !== 'go') { await S.up(); return; } if (l !== r.lines[r.lines.length - 1] && k > 3) break; await S.go(16); } await S.up(); } };
  return S;
}

async function openProto(b, port, errs) {
  const q = await b.newPage({ viewport: { width: 1300, height: 900 } }); q.on('pageerror', (e) => errs.push('网页：' + e.message));
  await q.clock.install({ time: 1.7e12 }); await q.goto(`http://127.0.0.1:${port}/index.html`); await q.evaluate(COMMON); await q.clock.pauseAt(1.7e12 + 60000);   // 不停住的话，截图花掉的真时间也会算进去
  await q.evaluate(async ([l, c, tree]) => { await Promise.all(['Rub', 'CY WenKai'].map((f) => document.fonts.load(`20px "${f}"`, '渡口'))); Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; window.F = FINGER((el, t, p) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: p[0], clientY: p[1] }))); const o = QUIZ.open; QUIZ.open = (k, lk, g, pl) => o(k, lk, g, pl, tree); RP.set(0, l, c === 'default' ? '' : c); RP.q('story'); }, [look, pal, TREE]);
  const S = side('proto', q); for (let i = 0; i < 200 && !(await q.evaluate(() => !!JN.X())); i += 1) await q.clock.runFor(16);
  S.clip = await q.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  if (Math.abs(S.clip.width - 390) > 0.5) throw new Error('网页的手机不是 390 宽');
  return S;
}
async function openShell(b, errs, home) {
  const page = buildPage(path.join(XCX, 'pages/playrun/components/q-shell')), f = path.join(os.tmpdir(), `cmp-story-${look}-${pal}-${process.pid}.html`), face = (n, file) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, file)).toString('base64')}) format("woff2");font-display:block}`;
  fs.writeFileSync(f, `${page.html || page}<style>${face('CyMaShan', 'mashan.woff2')}${face('CyWenKai', 'wenkai-sub.woff2')}</style>`);
  const s = await b.newPage({ viewport: { width: 390, height: 844 } }); s.on('pageerror', (e) => errs.push('小程序：' + e.message)); await s.route(/pets5-1\//, (r) => r.fulfill({ path: path.join(SITE, 'pet', /(\w+)@/.exec(r.request().url())[1] + '.webp'), headers: { 'access-control-allow-origin': '*' } })); await s.goto('file://' + f); fs.unlinkSync(f); await s.evaluate(COMMON); await s.evaluate(back(look, pal));
  await s.evaluate(async ([l, c, steps, open, h, tip]) => {
    await Promise.all(['CyMaShan', 'CyWenKai'].map((n) => document.fonts.load(`20px ${n}`, '渡口')));
    window.F = FINGER((el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [x], changedTouches: [x] })); });
    await SHOT.open({ scene: 'walk-story', look: l, pal: c, pet: 'peng' }); BACK(document.getElementById('phone')); const L = SHOT.live; let n = 0; L.opt.home2 = h; L.opt.tip = tip; L.set({ ...L.kit, ...steps[open] });
    const tick = () => { if (L.acts.length > n) { const a = L.acts[n]; n = L.acts.length; const i = L.kit.options.findIndex((o) => o.id === a.payload.detail.optionId); L.set({ ...L.kit, ...steps[steps[L.kit.stepId].to[i]], version: L.kit.version + 1 }); } SHOT.clock.raf(tick); }; tick();
  }, [look, pal, STEPS, OPEN, home, TREE.h[0]]);
  return side('shell', s);
}

async function run(S) {
  const P = S.name === 'proto';
  await S.until('in', 0.24); await S.shot('开场1'); await S.until('in', 0.56); await S.shot('开场2'); await S.until('in', 0.86); await S.shot('开场3');
  await S.until('go', 0.3); await S.page.evaluate((p) => { if (p) document.querySelector('.jn-h').click(); else { const L = SHOT.live; document.querySelector('.qs__hint').click(); L.hints = L.hints.concat([L.opt.tip]); L.put(); } }, P); await S.go(320); await S.shot('提示');
  let r = await S.option(0); const mid = (l) => l.y + r.lh / 2; await S.down([r.lines[0].x + 30, mid(r.lines[0])]); await S.go(288); await S.shot('按下');
  await S.move([r.lines[0].x + 34, mid(r.lines[0])], 160); r = await S.option(0); await S.move([r.lines[0].x + 44, mid(r.lines[0])], 160);
  await S.move([r.lines[0].x + r.lines[0].w * 0.6, mid(r.lines[0])], 640); await S.shot('写到一半'); await S.go(1280); await S.shot('停住');
  await S.move([r.lines[0].x + r.lines[0].w + 6, mid(r.lines[0])], 640); await S.go(480); await S.move([r.lines[1].x + 40, mid(r.lines[1])], 160); await S.go(320); await S.shot('换行'); await S.up(); await S.go(1040); await S.shot('退回去'); await S.go(2000);
  await S.write(0); await S.until('set', 0.12); await S.shot('定住1'); await S.until('set', 0.5); await S.shot('定住2'); await S.until('set', 0.84); await S.shot('定住3');
  await S.until('set', 1.32); await S.shot('下一段1'); await S.until('in', 0.4); await S.shot('下一段2'); await S.until('go', 0.5); await S.shot('下一段3');
  await S.write(1); await S.full(); await S.until('fin', 0.3); await S.shot('排回来'); await S.until('read', 0.4); await S.shot('接上结局'); await S.until('read', 1.9); await S.shot('宠物走来'); await S.until('read', 3.4); await S.shot('继续');
  await S.page.evaluate((s) => document.querySelector(s).click(), P ? '.jn-go' : '.qs__go'); if (P) await S.page.waitForTimeout(250); await S.go(240 + (P ? 0 : 48)); await S.shot('飞回去');
  if (P) S.home = await S.page.evaluate(() => { const o = document.querySelector('#ph').getBoundingClientRect(), g = document.querySelector('.jnim').getBoundingClientRect(); return { x: g.left - o.left, y: g.top - o.top, w: g.width }; });
  await S.go(700); await S.shot('落下');
}
const SHEETS = { 1: ['开场1', '开场2', '开场3'], 2: ['提示', '按下'], 3: ['写到一半', '停住', '换行', '退回去'], 4: ['定住1', '定住2', '定住3'], 5: ['下一段1', '下一段2', '下一段3'], 6: ['排回来', '接上结局', '宠物走来', '继续', '飞回去', '落下'], 7: ['停住', '定住2', '接上结局'] };
const NAMES = { 1: '开场', 2: '按下', 3: '拖动', 4: '定住', 5: '下一段', 6: '收场', 7: '配色' };

async function sheet(b, P, H) {
  fs.mkdirSync(OUT, { recursive: true });
  const src = (s, k) => (s.shots[k] ? `<img src="data:image/png;base64,${s.shots[k].toString('base64')}">` : '<div class="no"></div>'), only = ONLY || '123456';
  for (const n of Object.keys(SHEETS)) {
    if (!only.includes(n)) continue;
    const cols = SHEETS[n].length > 4 ? 3 : SHEETS[n].length === 4 ? 2 : SHEETS[n].length, m = await b.newPage({ viewport: { width: cols * 796 + 4, height: 800 } });
    await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:14px/20px sans-serif;color:#fff}main{display:flex;flex-wrap:wrap;gap:12px;padding:0 4px 4px}p{margin:0}img,.no{display:inline-block;width:390px;height:844px;margin-right:4px;vertical-align:top}main>div{width:784px;white-space:nowrap}</style><main>${SHEETS[n].map((k) => `<div><p>${k} · 左网页，右小程序</p>${src(P, k)}${src(H, k)}</div>`).join('')}</main>`);
    const file = path.join(OUT, `${n}-${NAMES[n]}-${look}${pal === 'default' ? '' : '-' + pal}.jpg`); let Q = 90; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 5; } while (fs.statSync(file).size > 300 * 1000 && Q > 25);
    await m.close(); console.log(path.basename(file), Math.round(fs.statSync(file).size / 1000) + ' KB', 'Q' + (Q + 5));
  }
}
/* 数字也对一遍：每句的位置、行距、断行、写到哪、退多少 */
function table(P, H) {
  const row = (r) => r.lines.map((l) => `${l.t}@${l.x.toFixed(1)},${l.y.toFixed(1)}`).join(' / ') + ` s${r.s.toFixed(0)}/${r.L.toFixed(0)} g${r.gone.toFixed(2)}`;
  Object.keys(P.info).forEach((k) => { const a = P.info[k], c = H.info[k]; if (!c) return; const L = [`${k}  ${a.st} ${(a.age || 0).toFixed(3)} | ${c.st} ${(c.age || 0).toFixed(3)}`]; if (String(a.fs) !== String(c.fs)) L.push(`   字号 ${a.fs} | ${c.fs}`); const x = a.runs || [], y = c.runs || []; for (let i = 0; i < Math.max(x.length, y.length); i += 1) { const u = x[i] ? row(x[i]) : '—', v = y[i] ? row(y[i]) : '—'; if (u !== v) L.push(`   网页 ${u}\n   小程 ${v}`); } console.log(L.join('\n')); });
}

(async () => {
  const errs = [], b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), kept = KEEP && path.join(KEEP, `proto-${look}-${pal}.json`);
  let P = null, bad = null;
  const guard = async (S) => { try { const t = Date.now(); await run(S); console.log(S.name, Math.round((Date.now() - t) / 1000) + ' 秒'); } catch (e) { bad = e; } return S; };
  if (kept && fs.existsSync(kept)) { P = JSON.parse(fs.readFileSync(kept, 'utf8')); Object.keys(P.shots).forEach((k) => { P.shots[k] = Buffer.from(P.shots[k], 'base64'); }); } else {
    const srv = await serve(SITE); P = await guard(await openProto(b, srv.address().port, errs)); await P.page.close(); srv.close();
    if (kept && !bad) { fs.mkdirSync(KEEP, { recursive: true }); fs.writeFileSync(kept, JSON.stringify({ shots: Object.fromEntries(Object.entries(P.shots).map(([k, v]) => [k, v.toString('base64')])), info: P.info, home: P.home })); }
  }
  const H = await guard(await openShell(b, errs, P.home)); await sheet(b, P, H); table(P, H); await b.close();
  if (errs.length) console.log([...new Set(errs)].join('\n')); if (bad) throw bad;
})().catch((e) => { console.error(e); process.exit(1); });
