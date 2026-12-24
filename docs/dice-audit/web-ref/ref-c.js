#!/usr/bin/env node
'use strict';
// 网页对照图：6 分类、7 剧情。只拍网页，仓库里的网页一个字不改。
//   node docs/dice-audit/web-ref/ref-c.js <stardust|paper|survival|cyber> <sorting|story> <输出目录>
// 要 playwright 和 Noto Sans / Serif CJK。假时钟、手指、字体照 dice/q-last 的 tests/playrun/cmp-sorting/lib.js，剧情的手照 cmp-story/cmp.js。
// 网页把 844 写死在代码里。这里在发给浏览器的那一刻把「屏高」和从屏底量的数都加 23，题就真的按 867 排；「/ 844」是按屏高缩放的基准，不动。
const fs = require('fs'), path = require('path'), http = require('http'), { chromium } = require('playwright');
const SITE = path.resolve(__dirname, '../../../proto/run/site'), F = 16.5, W = 390, H = 867;
const [look, kind, OUT] = process.argv.slice(2), CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }[look], NO = { sorting: '6分类', story: '7剧情' }[kind];
const Q = {
  sorting: { k: 'sorting', q: '分一分失物', b: ['纸', '铁'], o: [['车票', 0], ['钥匙', 1], ['信封', 0], ['发卡', 1]], ok: '', no: ' ', h: [''] },
  story: { k: 'story', q: '', ok: '', no: '', h: [''], a: 'a', s: { a: { t: '门半掩着', b: '灯还亮着', e: 0, o: [['敲门', 'b'], ['推门', 'c']] }, b: { t: '有人应声', b: '进来吧', e: 1, o: [] }, c: { t: '没有人', b: '桌上有张纸', e: 1, o: [] } } },
}[kind];
const swap = (t, L) => L.reduce((s, [a, b, n]) => { const k = s.split(a).length - 1; if (k !== n) throw new Error(`网页换了写法：「${a}」有 ${k} 处，不是 ${n}`); return s.split(a).join(b); }, t);
function tall(name, t) {
  t = t.replace(/(?<![\d.])(?<!\/ ?)(?<!390 \* )844(?!\d)/g, '867').replace(/(?<![\d.])1688(?!\d)/g, '1734');
  if (name === 'q.js') t = swap(t, [
    ['FH = 422', 'FH = 434', 1], ['BOT = 800;', 'BOT = 823;', 1], ['1.-a.y/422.', '1.-a.y/433.5', 1],
    ['BB(vec2 q){return texture2D(B,q/vec2(390.,867.))', 'BB(vec2 q){return texture2D(B,q/vec2(390.,868.))', 1], ['FF(vec2 q){return texture2D(F,q/vec2(390.,867.))', 'FF(vec2 q){return texture2D(F,q/vec2(390.,868.))', 1],   // 半幅的场是 434 行，正好 868
    ['room(d, x.C.face), 806)', 'room(d, x.C.face), 829)', 1], ['q.y > 840', 'q.y > 863', 1]]);
  if (name === 'run.js') t = swap(t, [['794 - g().L.bot', '817 - g().L.bot', 1], ['Math.min(732, JN.u.rect(l)', 'Math.min(755, JN.u.rect(l)', 1], ['(740 - y) / 150', '(763 - y) / 150', 1], ['const G = [748,', 'const G = [771,', 1]]);
  if (name === 'run.css') t = swap(t, [['.jn-story .st-p{top:104px;height:740px', '.jn-story .st-p{top:104px;height:763px', 1]]);
  return t;
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(SITE, path.normalize(decodeURIComponent(q.url.split('?')[0]))), e = path.extname(f); if (!f.startsWith(SITE) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[e] || 'application/octet-stream' }); r.end(/\.(js|css|html)$/.test(e) && !f.includes('/lib/') ? tall(path.basename(f), fs.readFileSync(f, 'utf8')) : fs.readFileSync(f)); });

const INIT = () => {
  const HELD = '.jn,.fl-h,.pt', held = new WeakSet(), hold = (a) => { if (held.has(a)) return; held.add(a); a.pause(); a.currentTime = 0; }, an0 = Element.prototype.animate;
  Element.prototype.animate = function (...x) { const a = an0.apply(this, x); if (this.closest(HELD)) hold(a); return a; };
  document.addEventListener('transitionrun', (e) => { if (e.target.closest && e.target.closest(HELD)) e.target.getAnimations({ subtree: !!e.pseudoElement }).forEach(hold); }, true);
  document.addEventListener('animationstart', (e) => { if (e.target.closest && e.target.closest(HELD)) e.target.getAnimations().forEach(hold); }, true);
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { const el = a.effect.target, end = a.effect.getComputedTiming().endTime; if (!el.closest(HELD)) { if (el.closest('#ph') && Number.isFinite(end)) a.finish(); return; } hold(a); const t = Number(a.currentTime) + ms; if (Number.isFinite(end) && t >= end) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
  // 分类：不截图的帧先欠着不画（软件显卡慢），从清屏起整帧记下，要截图或题自己读画布时照样补上。剧情每帧都真画
  const G = WebGLRenderingContext.prototype, raw = {}, owed = new Map(); let on = true; const pay = (gl) => { const L = owed.get(gl); if (!L) return; owed.delete(gl); L.forEach(([k, x]) => raw[k].apply(gl, x)); };
  Object.getOwnPropertyNames(G).filter((k) => /^(uniform.*[fiv]|useProgram|viewport|activeTexture|bindTexture|enable|disable|blendFunc|bindBuffer|vertexAttribPointer|enableVertexAttribArray|clearColor|clear|drawArrays)$/.test(k)).forEach((k) => { raw[k] = G[k]; G[k] = function (...x) { if (!on) { if (k === 'clear') owed.set(this, []); const L = owed.get(this); if (L) { L.push([k, x.map((v) => (v && v.length != null && typeof v !== 'string' ? v.slice() : v))]); if (k === 'clear' || k === 'drawArrays') return; } } else if (k === 'clear') owed.delete(this); raw[k].apply(this, x); }; });
  window.PAY = (v) => { on = v; if (v) [...owed.keys()].forEach(pay); };
  const P2 = CanvasRenderingContext2D.prototype, i0 = P2.drawImage; P2.drawImage = function (c, ...x) { owed.forEach((_, gl) => { if (gl.canvas === c) pay(gl); }); return i0.call(this, c, ...x); };
  Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {};
  let el = null; window.HAND = (t, x, y) => { const r = document.querySelector('#ph').getBoundingClientRect(), p = [r.left + x, r.top + y]; if (t === 'down') el = document.elementFromPoint(...p); if (el) el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: p[0], clientY: p[1] })); if (t === 'up') el = null; };
  let v = 20261224; Math.random = () => (v = (v * 48271) % 2147483647) / 2147483647;   // 题里的随机定死
  window.STATE = () => {
    const x = JN.X(), o = { x: x ? x.ph : null, wrong: S.wrong, hp: ST().hp }; if (!x) { o.left = !!document.querySelector('.jn'); return o; }
    if (x.kind.id === 'sorting') { const G = x.ph === 'play' && JN.test.sorting.G(); if (G) Object.assign(o, { st: G.ph, can: G.ph === 'draw', tip: G.tip.slice(), rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w, ok: r.cls === G.round ? 1 : -1 })), lock: G.lock, top: G.L.top, bot: G.L.bot }); }
    else { const z = JN.story.z(); if (z && z.m) Object.assign(o, { st: z.st, can: x.ph === 'play' && z.st === 'go', o: z.m.o.map((r) => ({ y: r.y, lh: r.lh, l: r.lines.map((l) => [l.x, l.y, l.w]), s: r.s, L: r.L })) }); }
    if (x.ph === 'read') { const p = PET.p; if (/talk|cheer|sniff/.test(p.a.state)) x._acted = 1; const busy = document.getAnimations().some((a) => { const e = a.effect.target, end = a.effect.getComputedTiming().endTime; return e.closest('.jn,.pt') && Number.isFinite(end) && a.currentTime < end; }), go = document.querySelector('.jn-go'); o.calm = !busy && getComputedStyle(go).opacity === '1' && document.querySelector('#ph').classList.contains('by-in') && x._acted && p.a.state === 'idle'; }
    return o;
  };
};
const FONT = async () => { const L = [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']].flatMap(([f, n]) => [['Regular', '100 500'], ['Bold', '501 900']].map(([w, r]) => new FontFace(f, `local("${n}-${w}")`, { weight: r }))); await Promise.all(L.map((f) => f.load())); L.forEach((f) => document.fonts.add(f)); await Promise.all(['400 34px Rub', '600 20px "CY WenKai"'].map((f) => document.fonts.load(f, '她'))); };

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'], env: { ...process.env, FC_LANG: 'zh-cn' } }), p = await b.newPage({ viewport: { width: 1300, height: 941 }, deviceScaleFactor: 2 }), errs = [], rows = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.clock.install({ time: 1.7e12 }); await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.evaluate(INIT); await p.evaluate(FONT);
  await p.addStyleTag({ content: '#ph{border-radius:0!important;-webkit-mask-image:none!important;mask-image:none!important}' });
  await p.clock.pauseAt(1.7e12 + 6e5); await p.clock.runFor(1000);
  await p.evaluate(([k, l, d]) => { RP.set(0, l, ''); QUIZ.open(k, l, GAMES.findIndex((g) => g.id === '9900001'), null, d); }, [kind, look, Q]);
  for (let i = 0; i < 400 && !(await p.evaluate(() => !!JN.X())); i += 1) await p.clock.runFor(16);
  const clip = await p.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  console.log(CN, NO, '框', JSON.stringify(clip)); if (clip.width !== W || clip.height !== H || clip.x % 1 || clip.y % 1) throw new Error('框不是 390×867，或者没落在整像素上');
  await p.evaluate(() => { if (JN.X().kind.id === 'sorting') PAY(false); });
  let t = 0, z = 0, odd = 0, ph = 'open', at = null, over = 0; const st = () => p.evaluate(() => STATE());
  // 走一帧。成品刚摆好的那一帧不推动画，图还在原地
  const tick = async () => { odd ^= 1; await p.clock.runFor(odd ? 17 : 16); const s = await p.evaluate(([f, was]) => { const x = JN.X(), n = x ? x.ph : ''; if (S.world && S.world.flashAt) { S.world.flashAt = 1e9; S.world.strobe = []; } /* 末世不打闪，和网页自己翻页、掷骰时一个办法 */ PUMP(n === 'read' && was !== 'read' ? 0 : f); return n; }, [F, ph]); t += F; over = s === 'read' && ph !== 'read' ? 1 : 0; ph = s; };
  const wake = () => p.evaluate(() => PAY(true));
  const to = async (ms) => { while (z + ms - t > F * 1.5) await tick(); await wake(); await tick(); };
  const until = async (f, why, max = 20000) => { for (let i = 0; i < max; i += F) { const s = await st(); if (f(s)) { z = t; return s; } await tick(); } throw new Error(`等不到${why}：${JSON.stringify(await st())}`); };
  const snap = async (tag, from) => { const f = `${CN}-${NO}-${tag}.jpg`; await p.screenshot({ path: path.join(OUT, f), type: 'jpeg', quality: 92, clip }); rows.push({ f, from, ms: Math.round(t - z), at: at && at.map((v) => Math.round(v * 10) / 10), open: Math.round(can) }); if (kind === 'sorting') await p.evaluate(() => PAY(false)); };
  const hand = async (k, q) => { at = k === 'up' ? null : q; await p.evaluate(([a, x, y]) => HAND(a, x, y), [k, ...q]); };
  // 沿一串点走；ease 是两头慢中间快。mid(点)成立那一帧截；stop(状态)成立就停住按着
  const drag = async (P, ms, { ease, mid, stop } = {}) => {
    const L = [0]; for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const n = P.length - 1, N = Math.round(ms / F), pos = (u) => { const s = (ease ? (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) : u) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [0, 1].map((j) => P[i - 1][j] + (P[i][j] - P[i - 1][j]) * k); };
    z = t; await hand('down', P[0]); let shot = !mid;
    for (let i = 1; i <= N; i++) { await tick(); if (stop && stop(await st())) { z = t; return true; } await hand('move', pos(i / N)); if (!shot && mid(pos(i / N))) { shot = true; await wake(); await tick(); await snap('2划一半', '手按下'); if (stop && stop(await st())) throw new Error('截图那一帧就写完了'); } }
    if (stop) { await until(stop, '停'); return true; } return false;
  };
  let can = 0; await until((s) => s.can, '能动手'); can = t; z = t; await to(1000); await snap('1开场', '能动手');
  // 594 毫秒那一帧网页刚好从「放大」换到「碎」，画布空一帧；600 取紧挨着的下一帧（610），大心才在
  if (kind === 'sorting') {
    const line = (s, bad) => { const P = [s.tip]; s.rows.forEach((r, k) => { if (k < s.lock) return; const x = r.cx + (k === bad ? -r.ok : r.ok) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], s.rows[s.rows.length - 1].y1 + 60]); return P; }, wait = async (ms) => { z = t; while (t - z < ms - F / 2) await tick(); }, PULL = [[120, 480], [385, 480]];
    await wait(500); let s = await st(); const R = s.rows; console.log('纸', s.top, s.bot, '条', JSON.stringify(R)); const m = (R[1].y1 + R[2].y0) / 2;
    await drag(line(s, 3), 1800, { ease: 1, mid: (q) => q[1] >= m }); await wait(66); await hand('up', at); await wait(300);
    const w0 = (await st()).wrong; await drag(PULL, 1000, { ease: 1, stop: (q) => q.wrong > w0 }); at = at || PULL[1];
    await to(100); await snap('3答错100', '「错」那一帧'); await to(610); await snap('3答错600', '「错」那一帧'); while (t - z < 1000) await tick(); await hand('up', at); await to(2300); await snap('3答错2300', '「错」那一帧');
    const z0 = z; while (t - z0 < 5000) await tick(); s = await until((q) => q.can, '再动手'); await drag(line(s, -1), 900, { ease: 1 }); await wait(66); await hand('up', at); await wait(200);
    await drag(PULL, 1000, { ease: 1, stop: (q) => q.st === 'done' }); await hand('up', at);
  } else {
    const s = await st(), l = s.o[0].l[0], y = l[1] + s.o[0].lh / 2, x0 = l[0] + 4, x1 = l[0] + l[2] + 6; console.log('敲门', JSON.stringify(s.o[0]));
    await drag([[x0, y], [x1, y]], Math.max(500, l[2] * 4.2), { mid: (q) => q[0] >= (x0 + x1) / 2, stop: (q) => q.st === 'set' });
    await tick(); await snap('3写完', '写完那一帧');   // 写完那一帧网页自己不重画，下一帧才看得见写完
    await hand('up', at);
  }
  for (let i = 0; !over; i++) { if (i > 900) throw new Error('等不到成品'); await tick(); }
  z = t; await wake(); await snap('4答对', '成品摆好那一帧'); const z4 = t; await until((s) => s.calm, '站定'); const calm = t - z4; z = z4; await to(calm + 1000); await snap('5站定', '成品摆好那一帧');
  if (kind === 'story') {
    z = t; const z5 = t; await p.evaluate(() => document.querySelector('.jn-go').click()); await p.waitForTimeout(400); while ((await st()).left !== false) { if (t - z5 > 9000) throw new Error('落不回去'); await tick(); } const land = t - z5; z = z5; await to(land + 1000); await snap('6落回故事', '点「继续」');
  }
  fs.writeFileSync(path.join(OUT, `${CN}-${NO}.json`), JSON.stringify(rows, null, 1)); rows.forEach((r) => console.log(r.f, r.from, r.ms, JSON.stringify(r.at), r.open)); if (errs.length) console.log('页面报错', [...new Set(errs)]); await b.close(); srv.close();
})().catch((e) => { console.error(CN, NO, e); process.exit(1); });
