#!/usr/bin/env node
'use strict';
// 给真机对比用的网页图：选择、选图、选字。只拍 proto/run/site，不改它：844 高换成 867 是送页面的时候在内存里换的。
//   node docs/dice-audit/web-ref/ref-a.js <stardust|paper|survival|cyber> <choice|image|spell> --out <放图的目录>
// 假时钟、手指、字体、走法照 dice/q-last 的 tests/playrun/cmp-sorting/lib.js、cmp-run/cmp.js、cmp-choice、cmp-dot、cmp-image/six.js、cmp-spell。要 playwright、python3+Pillow、Noto CJK。
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process'), { chromium } = require('playwright');
const A = process.argv.slice(2), oi = A.indexOf('--out'), OUT = path.resolve(oi < 0 ? 'ref-out' : A.splice(oi, 2)[1]), [look, base] = A;
const SITE = path.resolve(__dirname, '../../../proto/run/site'), W = 390, H = 867, F = 16.5;
const LOOK = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }[look], NAME = { choice: '1选择', image: '2选图', spell: '3选字' }[base];
const kind = base === 'choice' && (look === 'stardust' || look === 'survival') ? 'choice-dot' : base;
const im = (n) => `assets/sample/${n}.jpg`, h = ['提示'];   // h 只为让「提示」按钮在，没点过，这两个字不会出现在别处
const Q = {
  choice: { q: '柜台上少了哪一件？', o: [['铜铃', 0, '铃还在'], ['怀表', 1, ''], ['钢笔', 0, '']], ok: '对，表不见了', no: '铃还在', h },
  image: { q: '哪一张是码头？', im: ['clock', 'radio', 'tape-a'].map(im), a: 1, ok: '', no: '', h },
  spell: { q: '把少掉的字补上。', text: '等她来', ans: '等来', miss: [0, 2], pool: ['等', '来', '去', '我', '回', '墙'], ok: '', no: '', h },
}[base];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
// 屏高 844 → 867。「/ 844」「844 / 390」「390 * 844」是比例的基准，不是屏高，不换
// 题里还有几处照着屏底写死的数，一起往下挪 23；小程序那边也是这么按屏高算的（q-image 的 h - 38，q-kit/entry 的 H - 40）
const LOW = [['g.C = 834', 'g.C = 857'], ['430, 884', '430, 907'], ['CX, 852', 'CX, 875'], ['Math.min(748', 'Math.min(771'], ['x.y0 + 58, 806', 'x.y0 + 58, 829'], ['me.y0, 804', 'me.y0, 827']];
const deep = (s) => LOW.reduce((t, [a, c]) => { if (t.split(a).length !== 2) throw new Error('网页换了写法：' + a); return t.replace(a, c); }, s);
const tall = (s) => s.replace(/(?<![\w.])(?<!\/ )(?<!390 \* )844(?=px|\b)(?! \/ 390)/g, String(H)).replace(/q\.y > 840/g, `q.y > ${H - 4}`).replace(/(?<![\w.])1688(?!\d)/g, String(H * 2)).replace(/: 806; return \{right: 8, bottom: clamp\(\(806/, ': 829; return {right: 8, bottom: clamp((829');
const serve = () => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(SITE, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(SITE) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); if (/index\.html$|\/(q|run|play3d)\.js$/.test(f)) r.end((/\/q\.js$/.test(f) ? deep : String)(tall(fs.readFileSync(f, 'utf8')))); else fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });

const COMMON = () => {
  const HELD = '.jn,.fl-h,.pt', held = new WeakSet(), HOLD1 = (a) => { if (held.has(a)) return; held.add(a); a.pause(); a.currentTime = 0; }, an0 = Element.prototype.animate;
  Element.prototype.animate = function (...x) { const a = an0.apply(this, x); if (this.closest(HELD)) HOLD1(a); return a; };
  document.addEventListener('transitionrun', (e) => { if (e.target.closest && e.target.closest(HELD)) e.target.getAnimations({ subtree: !!e.pseudoElement }).forEach(HOLD1); }, true);
  document.addEventListener('animationstart', (e) => { if (e.target.closest && e.target.closest(HELD)) e.target.getAnimations().forEach(HOLD1); }, true);
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { const el = a.effect.target; if (!el.closest(HELD)) { if (el.closest('#ph') && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); return; } HOLD1(a); const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
  // 不截图的帧欠着不画（软件显卡慢），截图或题自己读画布时补上，画的内容不变
  const G = WebGLRenderingContext.prototype, raw = {}, owed = new Map(); let on = true;
  const pay = (gl) => { const L = owed.get(gl); if (!L) return; owed.delete(gl); L.forEach(([k, x]) => raw[k].apply(gl, x)); };
  Object.getOwnPropertyNames(G).filter((k) => /^(uniform.*[fiv]|useProgram|viewport|activeTexture|bindTexture|enable|disable|blendFunc|bindBuffer|vertexAttribPointer|enableVertexAttribArray|clearColor|clear|drawArrays)$/.test(k)).forEach((k) => { raw[k] = G[k]; G[k] = function (...x) { if (!on) { if (k === 'clear') owed.set(this, []); const L = owed.get(this); if (L) { L.push([k, x.map((v) => (v && v.length != null && typeof v !== 'string' ? v.slice() : v))]); if (k === 'clear' || k === 'drawArrays') return; } } else if (k === 'clear') owed.delete(this); raw[k].apply(this, x); }; });
  const t0 = G.copyTexImage2D; G.copyTexImage2D = function (...x) { pay(this); t0.apply(this, x); };
  window.PAY = (v) => { on = v; if (v) [...owed.keys()].forEach(pay); };
  const P2 = CanvasRenderingContext2D.prototype, i0 = P2.drawImage; P2.drawImage = function (c, ...x) { owed.forEach((_, gl) => { if (gl.canvas === c) pay(gl); }); return i0.call(this, c, ...x); };
  const r0 = G.readPixels; G.readPixels = function (...x) { pay(this); return r0.apply(this, x); };
  const u0 = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = function (...x) { owed.forEach((_, gl) => { if (gl.canvas === this) pay(gl); }); return u0.apply(this, x); };
  Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {};
  let el = null; const send = (t, q) => el && el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: q[0], clientY: q[1] }));
  window.F = { down(p) { el = document.elementFromPoint(p[0], p[1]); send('down', p); }, move(p) { send('move', p); }, up(p) { send('up', p); el = null; } };
};
const FONT = async () => { const L = [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']].flatMap(([f, n]) => [['Regular', '100 500'], ['Bold', '501 900']].map(([w, r]) => new FontFace(f, `local("${n}-${w}")`, { weight: r }))); await Promise.all(L.map((f) => f.load())); L.forEach((f) => document.fonts.add(f)); };
const ST0 = (k) => {   // 这一帧：能动没有、错了几次、读没读、宠物在哪、还有没有没演完的
  const X = JN.X(), G = !X ? null : k === 'choice' ? JN.test.choice.G() : k === 'choice-dot' ? JN.play.G() : k === 'image' ? JN.kinds.image._.G() : X.ph === 'play' ? JN.test.spell.G() : null, P = document.querySelector('#ph').getBoundingClientRect(), pt = document.querySelector('.pt'), go = document.querySelector('.jn-go'), b = pt && pt.getBoundingClientRect();
  return { ph: X && X.ph, can: !!G && (k === 'choice' ? !G.intro && !G.busy : k === 'spell' ? true : k === 'image' ? G.ph === 'play' && !!G.R : G.ph === 'play'), wrong: S.wrong, pet: b ? [b.left - P.left, b.top - P.top, b.width, Number(getComputedStyle(pt).opacity)].map((v) => Math.round(v * 10) / 10).join() : '', petc: pt ? pt.className : '', go: go ? Number(getComputedStyle(go).opacity) : 0, moving: document.getAnimations().filter((a) => a.effect.target && a.effect.target.closest('.jn') && a.playState !== 'finished' && Number.isFinite(a.effect.getComputedTiming().endTime)).length, bub: ((document.querySelector('.pt__bub') || {}).textContent || '').trim(), said: ((document.querySelector('.jn-m') || {}).textContent || '').trim() };
};

(async () => {
  const srv = await serve(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] }), p = await b.newPage({ viewport: { width: 1300, height: 961 }, deviceScaleFactor: 2 }), errs = [], rows = [];
  p.setDefaultTimeout(20000); p.on('pageerror', (e) => errs.push(e.message)); fs.mkdirSync(OUT, { recursive: true });
  await p.clock.install({ time: 1.7e12 }); await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.evaluate(COMMON); await p.evaluate(FONT);
  await p.addStyleTag({ content: '.phone{border-radius:0!important;-webkit-mask-image:none!important;mask-image:none!important}.fitbox::before{display:none!important}' });   // 只要屏里的画面，不要圆角和外框
  await p.evaluate(() => Promise.all(['400 34px Rub', '600 20px "CY WenKai"'].map((f) => document.fonts.load(f, '她'))));
  await p.clock.pauseAt(1.7e12 + 6e5); await p.clock.runFor(1000);
  await p.evaluate(([k, l, q]) => { RP.set(0, l, ''); QUIZ.open(k, l, GAMES.findIndex((g) => g.id === '9900001'), null, q); }, [kind, look, Q]);
  let pre = 0; while (!(await p.evaluate(() => !!JN.X()))) { if ((pre += 16) > 6000) throw new Error('题没打开'); await p.clock.runFor(16); }
  await p.evaluate(() => { ST().hp = 5; });
  const box = await p.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }); if (Math.abs(box.width - W) > 0.01 || Math.abs(box.height - H) > 0.01) throw new Error('框不是 390×867：' + JSON.stringify(box));
  const env = await p.evaluate(() => ({ dice: !!(S.run && S.run.start), look: document.querySelector('#ph').dataset.look, pal: document.querySelector('#ph').dataset.pal || '', pet: (EXTRA['9900001'].char || {}).n, hp: ST().hp, cls: document.querySelector('#ph').className }));
  await p.evaluate(() => PAY(false));
  let t = 0, odd = 0, z = 0, where = '没按'; const st = () => p.evaluate(ST0, kind), pt = (q) => q.map((v) => Math.round(v)).join(',');
  const frame = async (n = 1) => { for (; n > 0; n--) { odd ^= 1; await p.clock.runFor(odd ? 17 : 16); await p.evaluate((m) => PUMP(m), F); t += F; } };
  const go = (ms) => frame(Math.round(ms / F));
  const shot = async (tag, from) => { await p.evaluate(() => PAY(true)); const f = path.join(OUT, `${LOOK}-${NAME}-${tag}.jpg`), png = path.join(OUT, `.${process.pid}.png`); await p.screenshot({ path: png, clip: box }); await p.evaluate(() => PAY(false)); execFileSync('python3', ['-c', 'import sys;from PIL import Image;i=Image.open(sys.argv[1]).convert("RGB");assert i.size==(780,1734),i.size;i.save(sys.argv[2],quality=92)', png, f]); fs.unlinkSync(png); const s = await st(); if (await ev(() => !!document.querySelector('#ph .walk.on'))) throw new Error('宠物页开了'); rows.push({ file: path.basename(f), from, ms: Math.round(t - z), hand: where, bub: s.bub, said: s.said }); };
  const until = async (f, why, max = 15000) => { for (let i = 0; i < max; i += F) { const s = await st(); if (f(s)) return s; await frame(); } throw new Error('等不到' + why + JSON.stringify(await st())); };
  const hand = async (k, q) => { await p.evaluate(([a, c]) => window.F[a](c), [k, [q[0] + box.x, q[1] + box.y]]); where = k === 'up' ? '已松手，最后在 ' + pt(q) : '按着 ' + pt(q); };
  const io = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  // 沿一串点走；half：走到一半（路程的一半）停下拍一张；stop：到了就停
  const drag = async (P, ms, { half, stop, hold } = {}) => {
    const L = [0]; for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const n = L.length - 1, at = (u) => { const s = io(u) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [0, 1].map((j) => P[i - 1][j] + (P[i][j] - P[i - 1][j]) * k); };
    const z0 = z; await hand('down', P[0]); if (half) z = t; const N = 2 * Math.round(ms / F / 2); for (let i = 1; i <= N; i++) { await hand('move', at(i / N)); await frame(); if (half && i === N / 2) { await shot('2划一半', '手按下那一刻'); z = z0; } if (stop && stop(await st())) return at(i / N); }
    if (!hold) { await go(66); await hand('up', at(1)); } return at(1);
  };
  const ev = (f, a) => p.evaluate(f, a), bad = (s) => s.wrong > w0;

  // 1 开场
  z = t; const can = await until((s) => s.can, '能动'), open = Math.round(t); z = t; await go(1000); await shot('1开场', '能动手那一刻'); await go((base === 'spell' ? 1500 : 2500) - 1000); await until((s) => s.can, '能动');
  const w0 = can.wrong; let end = null;
  const SLAB = () => ev(() => JN.test.choice.G().it.map((q) => ({ y0: q.y0, H: q.H }))), DOTS = () => ev(() => { const g = JN.play.G(); return { C: g.C, RH: g.RH, o: ['铜铃', '怀表'].map((n) => g.o.find((q) => q.t === n)).map((q) => ({ a0: q.a0, need: g.M.need(q) })) }; }), LOOP = (i) => ev((k) => JN.kinds.image._.path(JN.kinds.image._.G(), k, 60).map((q) => [q[0], q[1]]), i);
  const arc = (g, i) => Array.from({ length: 25 }, (_, k) => { const a = g.o[i].a0 + g.o[i].need * k / 24 * 1.02; return [195 + Math.cos(a) * g.RH * 0.6, g.C + Math.sin(a) * g.RH * 0.6]; });   // 走里圈：网页做题时没关掉故事页「往左滑 70 像素开宠物页」，沿圆心走会碰上；题只看角度，画面一样
  const calm = async () => { for (let i = 0, n = 0; n < 6; i++) { n = await ev(() => { const g = JN.play.G(); return Math.abs(g.rot.x) < 0.01 && !g.tz; }) ? n + 1 : 0; await frame(); if (i > 400) throw new Error('圆一直在晃'); } };   // 圆自己晃着示范的时候按下去，转的角度会被抵掉一截
  const len = (q, a, c) => { let d = 5; for (let j = a; j < c; j++) d += q[j].H - 11; return d; };
  const cells = () => ev(() => { const G = JN.test.spell.G(), r = JN.u.rect(G.x.live.querySelector('canvas')), k = r.w / G.RW; return G.vs.map((v) => ({ x: r.x + v.x * k, y: r.y + v.y * k, w: G.cw * k, h: G.ch * k })); });
  const carry = async (c, q, half) => { const a = await ev((x) => { const r = JN.u.rect([...document.querySelectorAll('.sp-t button')].find((e) => e.textContent === x && !e.classList.contains('out'))); return [r.x + r.w / 2, r.y + r.h / 2]; }, c), e = [q.x + q.w / 2, q.y + q.h / 2 + 26]; await drag([a, [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], e], 500, { half }); };
  const rub = (q, o) => drag(Array.from({ length: 7 }, (_, j) => [q.x + q.w * (j % 2 ? 0.97 : 0.03), q.y + q.h * (0.04 + 0.92 * j / 6)]), 1100, o);
  // 2 划一半 + 走到答错
  if (kind === 'choice') { const q = await SLAB(), n = q.length, lo = q[n - 1].y0 + q[n - 1].H - 14; await drag([[160, lo], [160, lo - len(q, 1, n)]], 1080, { half: 1 }); }
  if (kind === 'choice-dot') await calm(), await drag(arc(await DOTS(), 0), 800, { half: 1 });
  if (kind === 'image') { end = await drag(await LOOP(0), 1300, { half: 1, stop: bad, hold: 1 }); if (!bad(await st())) { await go(66); await hand('up', end); end = null; } }
  if (kind === 'spell') { const c = await cells(); await carry('来', c[0], 1); await go(500); await rub(c[0]); await carry('等', c[1]); await go(400); await rub(c[1]); }
  await until(bad, '错'); z = t; if (end) await hand('up', end);
  for (const m of [100, 600, 2300]) { await go(m - (t - z)); if (m === 600 && !(await ev(() => { const c = document.querySelector('.fl-c'); return !!c && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 40); }))) await frame();   /* 大心飞到位和碎开之间网页空一帧，正好落在上面就多走一帧 */ await shot(`3答错${m}`, '「错」那一帧'); }
  // 再答对
  await go(3000); await until((s) => s.can, '能动');
  if (kind === 'choice') { const q = await SLAB(), n = q.length, hi = q[0].y0 + 14, lo = q[n - 1].y0 + q[n - 1].H - 14; await drag([[230, hi], [230, hi + len(q, 0, 1)]], 640); await go(140); await drag([[160, lo], [160, lo - len(q, 2, n)]], 640); }
  if (kind === 'choice-dot') { await calm(); const g = await DOTS(); await drag(arc(g, 1), 700); }
  if (kind === 'image') await drag(await LOOP(1), 1300);
  if (kind === 'spell') { const c = await cells(); for (const q of c) { const o = [q.x + q.w / 2, q.y + q.h / 2]; await hand('down', o); await go(66); await hand('up', o); await go(150); } const left = await ev(() => JN.test.spell.G().vs.filter((v) => v.ch).length); if (left) console.log(`${LOOK} 选字：点一下没拿回来 ${left} 个，直接换上去`); await go(300); await carry('等', c[0]); await go(400); await rub(c[0]); await carry('来', c[1]); await go(400); await rub(c[1]); }
  z = t; for (let i = 0; ; i++) { odd ^= 1; await p.clock.runFor(odd ? 17 : 16); t += F; if (await ev(() => JN.X() && JN.X().ph === 'read')) break; await p.evaluate((m) => PUMP(m), F); if (i > 420) throw new Error('等不到成品：' + JSON.stringify(await st())); }
  await p.evaluate(() => PUMP(0)); const won = t; await shot('4答对', '松手那一刻'); z = won;   // 飞起来的过渡停在 0
  let still = 0, rest = 0, last = ''; for (let i = 0; still < 297; i++) { await frame(); const s = await st(), now = JSON.stringify([s.pet, s.petc, s.go, s.moving]); still = now === last && s.go === 1 && !s.moving && s.pet && !/ 0$/.test(s.pet) ? still + F : 0; last = now; if (i > 900) throw new Error('站不定：' + now); }
  rest = Math.round(t - won - still); await go(1000 - still); await shot('5站定', '成品摆好那一帧');
  const s = await st(); fs.writeFileSync(path.join(OUT, `${LOOK}-${NAME}.json`), JSON.stringify({ look: LOOK, name: NAME, kind, box: [box.width, box.height], env, open, rest, rows, errs, end: s }, null, 1));
  console.log(LOOK, NAME, '开场', open, JSON.stringify(env), rows.map((r) => `\n  ${r.file} ${r.from} ${r.ms} | ${r.hand} | ${r.said} | ${r.bub}`).join(''), errs.length ? '\n报错 ' + [...new Set(errs)].join('；') : ''); await b.close(); srv.close();
})().catch((e) => { console.error(LOOK, NAME, e); process.exit(1); });
