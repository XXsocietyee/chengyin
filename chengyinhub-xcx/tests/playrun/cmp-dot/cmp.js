#!/usr/bin/env node
'use strict';
// 圆形句号逐帧对：左网页右小程序，同一根手指、同一个阶段的同一秒。手指和假时钟的办法照 ../m5-0/walk.js。
//   git worktree add ../proto origin/proto/dice-run
//   node tests/playrun/cmp-dot/cmp.js stardust default --proto ../proto [--out 目录] [--only bad,right]
//   加 --first：不错过，直接一次答对，看宠物压扁再弹起；小程序另截等回执的样子。
//   加 --long：任务书定的十二个时刻拼一张长图 shots/<主题>.jpg，格上写两边各自的毫秒。TRACE=1 每一帧报一次转角，查示范从哪一刻起。
// 要装中文字体（Noto Sans / Serif CJK SC），两边都把它当苹方和宋体用。
// GATE=1 --long --raw 目录：多拍一格错 1 秒，再用 ../cmp-image/gate.js 拼原尺寸单格
// 每组时刻出一张，名字见 SHEET。日志里是每一帧两边各自走到哪。
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const XCX = path.resolve(__dirname, '../../..'), A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const PROTO = path.resolve(opt('--proto', path.join(XCX, '../../proto'))), OUT = path.resolve(opt('--out', path.join(__dirname, 'shots'))), TILE = opt('--tile', ''), RAW = opt('--raw', ''), FIRST = A.includes('--first') && !!A.splice(A.indexOf('--first'), 1), LONG = A.includes('--long') && !!A.splice(A.indexOf('--long'), 1);
const [look, pal = 'default'] = A, S1 = 16.5, MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };

const serve = (dirs) => new Promise((ok) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = dirs.map((d) => path.join(d, path.normalize(u))).find((x) => fs.existsSync(x) && fs.statSync(x).isFile()); if (!f) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

const COMMON = () => {
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { const el = a.effect.target; if (!el.closest('.jn,.qs')) { if (el.closest('#ph') && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); return; } if (a.playState !== 'paused') { a.pause(); a.currentTime = a.currentTime > 40 ? 0 : a.currentTime || 0; } const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
  window.FINGER = (mk) => { let el = null; return { down(p) { el = document.elementFromPoint(p[0], p[1]); mk(el, 'down', p); }, move(p) { if (el) mk(el, 'move', p); }, up(p) { if (el) mk(el, 'up', p); el = null; } }; };
};
// 两边各自报：走到哪个阶段、第几秒、圆在哪
const STATE = {
  proto: () => { const x = JN.X(), g = JN.play.G(); if (!x) return { ph: 'shut', t: 0 }; if (x.ph === 'read' || x.ph === 'end') return { ph: x.ph, t: 0 }; if (!g) return { ph: 'none', t: 0 }; return { ph: g.ph, t: g.ph === 'in' ? g.T || 0 : JN.now() - g.pt, tt: g.tt, C: g.C, RH: g.RH, r: g.r, z: g.lay.q.z, zs: g.o.map((q) => q.f.z), dot: g.lay.dot, sw: g.pk ? g.pk.sw : 0, rot: g.rot.x, o: g.o.map((q) => ({ a0: q.a0, need: g.M.need(q), t: q.t })) }; },
  shell: () => { const P = SHOT.live, k = P.kid(), v = P.s._m.view(), g = k && k.scene && k.scene.g; if (v.ph === 'read') return { ph: 'read', t: 0 }; if (v.ph === 'fly' || v.ph === 'done') return { ph: 'end', t: 0 }; if (!g) return { ph: v.ph === 'enter' ? 'in' : 'none', t: 0 }; return { ph: g.ph, t: g.t(), tt: g.tt, C: g.C, RH: g.RH, r: g.r, z: g.lay.q.z, zs: g.o.map((q) => q.f.z), dot: g.lay.dot, sw: g.pk ? g.pk.sw : 0, rot: g.rot.x, o: g.o.map((q) => ({ a0: q.a0, need: g.need(q), t: q.t })) }; },
};

// 两边都走整毫秒，16、17 轮着来：小程序的钟只认整毫秒，走 16.5 会每隔几帧多算 1 毫秒，两秒快出 70 毫秒
async function side(name, page, clip) {
  const isP = name === 'proto', S = { page, t: 0, pics: {}, log: [] };
  S.go = async (ms) => { for (let n = Math.max(1, Math.round(ms / S1)); n > 0; n--) { if (isP) { await page.clock.runFor(n % 2 ? 17 : 16); await page.evaluate((m) => PUMP(m), S1); } else { const k = Math.min(n, 6); await page.evaluate(async ([m, c, n0]) => { for (let i = 0; i < c; i++) { await SHOT.to(SHOT.t + ((n0 - i) % 2 ? 17 : 16)); PUMP(m); } }, [S1, k, n]); n -= k - 1; S.t += S1 * (k - 1); } S.t += S1; } };
  S.st = () => page.evaluate(STATE[name]);
  S.shot = async (tag, note) => { S.pics[tag] = await page.screenshot({ clip }); const s = await S.st(), r = (x) => Math.round(x * 100) / 100; S.log.push(`${tag}: ${note || ''} ${s.ph} ${r(s.t)}s 总 ${r(S.t / 1000)}s${s.C ? ` C${r(s.C)} RH${r(s.RH)} r${r(s.r)} 题${s.z} 圆字${s.zs} 胀${r(s.sw)} 转${r(s.rot)}` : ''}`); };
  // 走到某个阶段的第几秒
  // 小程序停下来会停帧，自己的钟不走，所以「能动」以后按外面的钟数
  S.to = async (ph, sec) => { let t0 = null; for (let i = 0; i < 900; i++) { const s = await S.st(); if (s.ph === ph) { if (t0 == null) t0 = S.t - s.t * 1000; if (ph === 'play') s.t = (S.t - t0) / 1000; if (s.t >= sec - 0.009) return s; } await S.go(s.ph === ph && sec - s.t > 0.15 ? (sec - s.t) * 1000 - 40 : S1); } throw new Error(`${name} 走不到 ${ph} ${sec}，停在 ${(await S.st()).ph}`); };
  S.arc = async (i, u0, u1, ms) => { const s = S.g, q = s.o[i], at = (u) => { const a = q.a0 + q.need * u * 1.02; return [195 + Math.cos(a) * s.RH + clip.x, s.C + Math.sin(a) * s.RH + clip.y]; }, io = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2); if (!u0) await page.evaluate((p) => F.down(p), at(0)); S.end = at(u1); for (let n = Math.round(ms / S1), k = 1; k <= n; k++) { await S.go(S1); await page.evaluate((p) => F.move(p), at(u0 + (u1 - u0) * io(k / n))); } };
  S.up = () => page.evaluate((p) => F.up(p), S.end);
  S.tap = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
  return S;
}

async function run(S, isP, shared) {
  const sel = isP ? { hint: '.jn-h', go: '.jn-go' } : { hint: '.qs__hint', go: '.qs__go' }, bad = 2, good = 0;
  if (FIRST) return first(S, isP); if (LONG) return long(S, isP);
  for (const [k, ms] of [['1a', 280], ['1b', 660], ['1c', 1220], ['1d', 1600]]) { await S.go(ms - S.t); await S.shot(k); }
  await S.go(2190 - S.t); await S.shot('1e'); S.g = await S.st(); await S.go(3600 - S.t); await S.shot('1g', '进来示范');
  await S.go(3900 + 2050 - S.t); await S.shot('1f', '五秒没动');
  await S.go(7290 - S.t);
  await S.arc(bad, 0, 0, 132); await S.shot('2a');
  await S.arc(bad, 0, 0.5, 400); await S.shot('3a'); await S.arc(bad, 0.5, 1, 400); await S.go(99); await S.shot('3b'); await S.up();
  await S.to('judge', 0.24); await S.shot('3c'); { const s = await S.to('judge', 0.62); await S.to('judge', s.tt + 0.3); } await S.shot('3d');
  { const s = await S.st(); await S.to('judge', s.tt + 0.58); } await S.shot('4a'); await S.to('bad', 0.1); await S.shot('4b'); await S.to('bad', 0.4); await S.shot('4c'); await S.to('bad', 0.72); await S.shot('4d'); await S.to('play', 0.5); await S.shot('4e'); await S.to('play', 1.3); await S.shot('4f', '宠物');
  await S.go(3000); await S.tap(sel.hint); if (!isP) await S.page.evaluate(() => { const P = SHOT.live; P.hints = P.hints.concat([P.opt.tip]); P.put(); }); await S.go(1100); await S.shot('4g', '提示');
  S.g = await S.st(); await S.arc(good, 0, 1, 700); await S.go(66); await S.up();
  for (const [k, ph, t] of [['5a', 'hit', 0.2], ['5b', 'hit', 0.42], ['5c', 'hit', 0.8], ['5d', 'hit', 1.6], ['5e', 'good', 0.34], ['5f', 'good', 0.85]]) { await S.to(ph, t); await S.shot(k); }
  await S.to('read', 0); await S.go(260); await S.shot('6a'); await S.go(740); await S.shot('6b'); await S.go(600); await S.shot('6c', '宠物'); await S.go(170); await S.shot('6d', '宠物'); await S.go(2400); await S.shot('6e');
  if (!isP) { const h = await shared.home; await S.page.evaluate((x) => { SHOT.live.opt.home2 = x; }, h); }
  await S.tap(sel.go); if (isP) { await S.page.waitForTimeout(200); await S.go(66); shared.put(await S.page.evaluate(() => { const e = document.querySelector('.jnim'), o = document.querySelector('#ph').getBoundingClientRect(), b = e.getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width }; })); } await S.go(isP ? 165 : 231); await S.shot('6f'); await S.go(480); await S.shot('6g');
}

async function first(S, isP) {
  await S.go(5000); S.g = await S.st();   // 等进来那次示范演完
  if (!isP) await S.page.evaluate(() => { window.HOLD = true; });
  await S.arc(0, 0, 1, 700); await S.go(66); await S.up();
  if (!isP) { await S.go(1700); await S.shot('7a'); await S.go(1500); await S.shot('7b'); await S.page.evaluate(() => { window.HOLD = false; }); }
  await S.to('read', 0); for (const [k, ms] of [['8a', 700], ['8b', 1420], ['8c', 1550], ['8d', 1740], ['8e', 2300]]) { S.r0 = S.r0 || S.t; await S.go(ms - (S.t - S.r0)); await S.shot(k); }
}

// 十二个时刻：前六格从题打开数，后面从判完那一帧数
async function long(S, isP) {
  S.ms = {}; const cut = async (k, t0) => { await S.shot(k); S.ms[k] = Math.round(S.t - (t0 || 0)); };
  for (const [k, ms] of [['开场 1', 660], ['开场 2', 1220], ['开场 3', 1600], ['能动 2 秒', 4050], ['示范最大', 6340]]) { await S.go(ms - S.t); await cut(k); }
  if (process.env.TRACE) for (let i = 0; i < 40; i++) { await S.go(S1); const s = await S.st(); console.log(isP ? '网页' : '小程序', Math.round(S.t), s.rot.toFixed(3)); }
  await S.go(8600 - S.t); S.g = await S.st(); await S.arc(2, 0, 0.5, 400); await cut('拖到一半'); await S.arc(2, 0.5, 1, 400); await S.go(99); await S.up();
  await S.to('bad', 0); let t0 = S.t; await cut('判错', t0); await S.go(500); await cut('错 0.5 秒', t0); await S.go(500); if (process.env.GATE) await cut('错 1 秒', t0); await S.go(1000); await cut('错 2 秒', t0);
  await S.go(2000); S.g = await S.st(); await S.arc(0, 0, 1, 700); await S.go(66); await S.up();
  await S.to('hit', 0); t0 = S.t; await S.go(200); await cut('答对', t0); await S.go(800); await cut('对 1 秒', t0); await S.go(1000); await cut('对 2 秒', t0);
  await S.to('read', 0); await S.go(2600); await cut('读回复', t0);
}

const SHEET = LONG ? { long: ['开场 1', '开场 2', '开场 3', '能动 2 秒', '示范最大', '拖到一半', '判错', '错 0.5 秒', '错 2 秒', '答对', '对 1 秒', '对 2 秒', '读回复'] } : FIRST ? { '7-wait': ['7a', '7b'], '8-jump': ['8a', '8b', '8c', '8d', '8e'] } : { '1-open': ['1a', '1b', '1c', '1d'], '1-play': ['1e', '1g', '1f', '2a'], '3-drag': ['3a', '3b', '3c', '3d'], '4-wrong': ['4a', '4b', '4c', '4d'], '4-said': ['4e', '4f', '4g'], '5-burst': ['5a', '5b', '5c'], '5-shrink': ['5d', '5e', '5f'], '6-read': ['6a', '6b', '6e'], '6-fly': ['6f', '6g'] };
const NAMES = { '7a': '等回执 1.7s', '7b': '等回执 3.2s', '8a': '跑来 0.7s', '8b': '站定 1.42s', '8c': '压扁 1.55s', '8d': '弹起 1.74s', '8e': '落定 2.3s', '1a': '开场 0.28s', '1b': '开场 0.66s', '1c': '开场 1.22s', '1d': '开场 1.6s', '1e': '能动', '1g': '进来 3.6s', '1f': '五秒没动', '2a': '按下', '3a': '转到一半', '3b': '到底', '3c': '松手转回', '3d': '胀 0.3s', '4a': '鼓起', '4b': '瘪 0.1s', '4c': '瘪 0.4s', '4d': '让开 0.72s', '4e': '那句话', '4f': '宠物', '4g': '提示', '5a': '胀破 0.2s', '5b': '胀破 0.42s', '5c': '胀破 0.8s', '5d': '海报', '5e': '收回 0.34s', '5f': '收回 0.85s', '6a': '上移 0.26s', '6b': '回复 1s', '6c': '宠物 1.6s', '6d': '宠物 1.77s', '6e': '回复停住', '6f': '飞回 0.23s', '6g': '飞回 0.7s' };

const half = (page, n) => page.evaluate(async (name) => { const i = new Image(); i.src = `/pet/${name}.webp`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL().split(',')[1]; }, n).then((x) => Buffer.from(x, 'base64'));
// 两边用同一副字，不然浏览器各自找替代字，量出来的宽和字形都不一样
const FONT = async () => { const L = [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']].flatMap(([f, n]) => [['Regular', '100 500'], ['Bold', '501 900']].map(([w, r]) => new FontFace(f, `local("${n}-${w}")`, { weight: r }))); await Promise.all(L.map((f) => f.load())); L.forEach((f) => document.fonts.add(f)); };

async function main() {
  const srv = await serve([path.join(PROTO, 'proto/run/site')]), b = await chromium.launch({ executablePath: process.env.DICE_SHOT_BROWSER || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
  const watch = (n, p) => p.on('pageerror', (e) => errs.push(n + '：' + e.message));
  const q = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 2 }); watch('网页', q); await q.clock.install({ time: 1.7e12 }); await q.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await q.evaluate(COMMON); await q.evaluate(FONT); await q.clock.pauseAt(1.7e12 + 6e5); await q.clock.runFor(1000);
  await q.evaluate(([l, c]) => { Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; window.F = FINGER((el, t, p) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: p[0], clientY: p[1] }))); RP.set(0, l, c === 'default' ? '' : c); RP.q('choice-dot'); }, [look, pal]);
  for (let i = 0; i < 300 && !(await q.evaluate(() => !!JN.X())); i++) await q.clock.runFor(16);
  const box = await q.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }), P = await side('proto', q, box);
  const tip = await q.evaluate(() => { const h = JN.X().data.h[0]; return h.text || h; }), from = await q.evaluate(() => JN.X().story.reduce((o, c) => { const l = o[c.ln]; if (l) { l.text += c.c; l.w = c.x + c.w - l.x + 2; } else o[c.ln] = { text: c.c, x: c.x, y: c.t + c.h / 2 - c.z * 0.9, z: c.z, lh: c.z * 1.8, h: c.z * 1.8, f: c.f, col: c.col, w: c.w }; return o; }, []));
  const m = await b.newPage({ viewport: { width: 400, height: 844 } }); await m.goto(`http://127.0.0.1:${srv.address().port}/pet/none`);
  const html = path.join(os.tmpdir(), `cmp-dot-${look}-${pal}-${process.pid}.html`), page = buildPage(path.join(XCX, 'pages/playrun/components/q-shell')); fs.writeFileSync(html, (page.html || page).replace('<!doctype html>', '<!doctype html><html lang="zh-CN">').replace("DOT_LOOKS.indexOf(look) >= 0 ? 'choice-dot' : 'choice'", "'choice-dot'").replace("from: o.entry ? from(o.name, env.W) : []", 'from: window.WALK_FROM'));   // 故事那几行字用网页量出来的位置
  const s = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch('小程序', s);
  // 宠物的图在云上，这里连不到：拿网页那一套缩一半顶上，格子和动作一样
  await s.route(/\/peng\/(\w+)@small\.webp/, async (r) => { const n = /peng\/(\w+)@/.exec(r.request().url())[1]; r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: await half(m, n) }); });
  await s.goto('file://' + html); await s.evaluate(COMMON); await s.evaluate(back(look, pal)); await s.evaluate(FONT);
  await s.evaluate(async ([l, c, tip2, fr]) => { window.F = FINGER((el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [x], changedTouches: [x] })); }); window.WALK_FROM = fr; await SHOT.open({ scene: 'walk-choice-dot', look: l, pal: c, pet: 'peng' }); BACK(document.getElementById('phone')); const L = SHOT.live; L.opt.tip = tip2; let n = 0; const tick = () => { if (L.acts.length > n && !window.HOLD) { n = L.acts.length; L.judge(); } SHOT.clock.raf(tick); }; tick(); }, [look, pal, tip, from]);
  const H = await side('shell', s, { x: 0, y: 0, width: 390, height: 844 });
  const shared = {}; shared.home = new Promise((ok) => { shared.put = ok; });
  const fails = (await Promise.all([run(P, true, shared), run(H, false, shared)].map((r) => r.then(() => null, (e) => e)))).filter(Boolean); fs.unlinkSync(html);
  P.log.forEach((l, i) => console.log('网页   ' + l + '\n小程序 ' + (H.log[i] || '')));
  fs.mkdirSync(OUT, { recursive: true }); const im = (x) => (x ? `<img src="data:image/png;base64,${x.toString('base64')}">` : '<i></i>');
  if (LONG) {
    const L = SHEET.long, n = 7, cell = (S, t) => `<figure><p>${S === P ? '网页' : '小程序'} ${S.ms && S.ms[t] != null ? S.ms[t] + ' ms' : '没拍到'}</p>${im(S.pics[t])}</figure>`; await m.setViewportSize({ width: n * 498 + 6, height: 900 });
    await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:13px/18px "Noto Sans CJK SC";color:#fff}main{display:flex;flex-wrap:wrap;gap:10px 6px;padding:4px}section{width:492px}h4{margin:0;font-size:15px}section>div{display:flex;gap:4px}figure,p{margin:0}img,i{width:244px;height:528px;display:block}</style><main>${L.map((t) => `<section><h4>${t}</h4><div>${cell(P, t)}${cell(H, t)}</div></section>`).join('')}</main>`);
    const file = path.join(OUT, `${look}${pal === 'default' ? '' : '-' + pal}.jpg`); let Q = 88; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 6; } while (fs.statSync(file).size > 400 * 1000 && Q > 30); console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024) + ' KB', 'Q' + (Q + 6));
  } else for (const k of Object.keys(SHEET)) {
    if (TILE && !TILE.split(',').includes(k)) continue; const L = SHEET[k]; await m.setViewportSize({ width: L.length * 796 - 8, height: 866 });
    await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:14px/22px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:8px}section{width:788px;display:flex;flex-wrap:wrap;gap:0 8px}p{margin:0;width:390px}img,i{width:390px;height:844px;display:block;background:#777}</style><main>${L.map((t) => `<section><p>${NAMES[t]} · 网页</p><p>小程序</p>${im(P.pics[t])}${im(H.pics[t])}</section>`).join('')}</main>`);
    const file = path.join(OUT, `${look}${pal === 'default' ? '' : '-' + pal}-${k}.jpg`); let Q = 90; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q }); Q -= 6; } while (fs.statSync(file).size > 300 * 1024 && Q > 40); console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024) + ' KB');
  }
  if (RAW) { fs.mkdirSync(RAW, { recursive: true }); for (const [n, x] of [['p', P], ['m', H]]) Object.keys(x.pics).forEach((t) => fs.writeFileSync(path.join(RAW, `${look}-${pal}-${t}-${n}.png`), x.pics[t])); }
  await b.close(); srv.close(); if (errs.length) console.log('报错：', [...new Set(errs)].join('\n')); if (fails.length) { console.error(fails.map((e) => e.stack).join('\n')); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
