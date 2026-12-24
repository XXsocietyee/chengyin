#!/usr/bin/env node
'use strict';
// 选图、连线：六个时刻，左网页右小程序，同一刻。手、假时钟、开页面都用 ../m5-0/walk.js 的。
//   git worktree add ../proto origin/proto/dice-run
//   node chengyinhub-xcx/tests/playrun/cmp-image/six.js image paper yellow [--out 目录] [--only 开场,答错]
//   加 --ink：先看过第二张，再圈错第四张，放手以后 600、1200、1800、2200、2600 毫秒各一格，拼成 ../guard/shots/<主题>.jpg（用 LAG=毫秒 让小程序晚这么久才收到回执）
//   加 --long：任务书定的那些时刻拼一张长图 shots/<主题>.jpg，格上写毫秒；RAW=目录 另存每一格
// KEEP=目录：网页那一版只拍一次；V=1：每拍一张说一声；XCX=目录：换一份小程序代码来拍（改之前的）
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const only = (() => { const i = process.argv.indexOf('--only'); return i < 0 ? null : process.argv.splice(i, 2)[1].split(','); })();
const LONG = process.argv.includes('--long') && !!process.argv.splice(process.argv.indexOf('--long'), 1);
const INK = process.argv.includes('--ink') && !!process.argv.splice(process.argv.indexOf('--ink'), 1), LAG = Number(process.env.LAG) || 0;
const { serve, COMMON, side, PROTO, XCX } = require('../m5-0/walk.js');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { ring } = require('../../../pages/playrun/components/q-image/engine/shape.js');
const { back } = require('../m5-0/back.js');
const { still, lines, settle, probe, told } = require('../m5-0/pump.js');
const A = process.argv.slice(2), i0 = A.indexOf('--out'), OUT = path.resolve(i0 < 0 ? path.join(__dirname, INK ? '../guard/shots' : 'shots') : A.splice(i0, 2)[1]), [kind, look, pal = 'default'] = A;

// 云端没有显卡，一帧要画几百毫秒：不截的帧只走时间不画，截之前那一帧才画
// 两边用同一副黑体、宋体，和 ../cmp-dot/cmp.js 一样
const FONT = async () => { const L = [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']].flatMap(([f, n]) => [['Regular', '100 500'], ['Bold', '501 900']].map(([w, r]) => new FontFace(f, `local("${n}-${w}")`, { weight: r }))); await Promise.all(L.map((f) => f.load())); L.forEach((f) => document.fonts.add(f)); };
const LAZY = () => { window.DRAW = 1; const P = WebGLRenderingContext.prototype, d = P.drawArrays; P.drawArrays = function (...a) { if (window.DRAW || !this.canvas.isConnected || this.getParameter(this.FRAMEBUFFER_BINDING)) d.apply(this, a); }; };
const lazy = (S) => { const shot = S.shot; S.draw = (on) => S.page.evaluate((v) => { window.DRAW = v; const x = window.JN && JN.X && JN.X(); if (x) { x.six = x.loop[0] || x.six; if (v && x.six) x.kick(x.six); } const k = window.SHOT && SHOT.live.kid(); if (v && k && k.r && k.r.kick) k.r.kick(); }, on); S.shot = async (k) => { await S.draw(1); await S.go(33); await shot(k); await S.draw(0); if (process.env.V) console.log(S.name, k, Math.round(S.t), Math.round(performance.now())); }; return S; };
// 连线：右边五条的次序两边一样，多出来一条
const ORD = [2, 0, 4, 3, 1], MATCH = { k: 'match', q: '他们各丢了什么？', o: [['屋里太安静了', '收音机'], ['夜里看不成书', '台灯'], ['信写好了，寄不出去', '邮票'], ['那句话只录过一遍', '录音带']], x: ['一只旧手套'], ok: '最后一个就是她。簿子上记着名字：阿禾。', no: '再看看他少了什么。', h: ['少了它，才会有那句话。'] };
const touch = (el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [x], changedTouches: [x] })); };
let storyIs; const STORY = new Promise((ok) => { storyIs = ok; });   // 故事那几行字从哪里起，用网页量到的
async function proto(b, port) {
  const p = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: process.env.GATE ? 2 : 1 }); await p.route((u) => u.hostname !== '127.0.0.1' && u.protocol.startsWith('http'), (r) => r.abort()); await p.clock.install({ time: 1.7e12 }); await p.goto(`http://127.0.0.1:${port}/index.html`); await p.evaluate(COMMON); await still(p); await p.evaluate(LAZY); await p.evaluate(FONT); await p.clock.pauseAt(1.7e12 + 60000);   // 不停住的话假时钟还会跟着真时间走，云端画得慢，网页就跑到前面去了
 
  await p.evaluate(([l, c, k, o, m]) => { Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; window.F = FINGER((el, t, q) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: q[0], clientY: q[1] }))); RP.set(0, l, c === 'default' ? '' : c); if (k === 'image') { RP.q(k); return; }
    Math.random = () => 0.5; JN.seedless = () => o; QUIZ.open(k, l, 0, c === 'default' ? null : c, m); }, [look, pal, kind, ORD, MATCH]);
  const S = await side('proto', p); await settle(p);
  S.clip = await p.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  S.go0 = () => p.waitForTimeout(150);
  storyIs(await p.evaluate(lines));
  return lazy(Object.assign(S, { name: '网页' }));
}
async function shell(b) {
  const html = path.join(os.tmpdir(), `six-${look}-${pal}-${process.pid}.html`); fs.writeFileSync(html, buildPage(path.join(process.env.XCX || XCX, 'pages/playrun/components/q-shell')).html.replace("from: o.entry ? from(o.name, env.W) : []", 'from: window.WALK_FROM || (o.entry ? from(o.name, env.W) : [])'));
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.GATE ? 2 : 1 }), site = path.join(PROTO, 'proto/run/site'), give = (r, f) => (fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await p.route(/pets5-1\//, (r) => give(r, path.join(site, 'pet', /pets5-1\/\w+\/(\w+)@/.exec(r.request().url())[1] + '.webp'))); await p.route(/sample\.test\//, (r) => give(r, path.join(site, 'assets/sample', path.basename(r.request().url()))));
  await p.goto('file://' + html); await p.evaluate(COMMON); await still(p); await p.evaluate(LAZY); await p.evaluate(FONT); await p.evaluate(back(look, pal)); const F64 = (n) => fs.readFileSync(path.join(site, 'assets/fonts', n)).toString('base64');
  await p.addStyleTag({ content: [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${F64(f)}) format('woff2')}`).join('') }); await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai'].map((n) => document.fonts.load('20px ' + n, '末班船她'))));
  await p.evaluate(`window.F = FINGER(${touch})`); await p.evaluate((f) => { window.WALK_FROM = f; }, await STORY);
  await p.evaluate(async ([l, c, k, o, lag]) => {
    Math.random = () => (k === 'image' ? 0.01 : 0.5);   // 示范从第一张开始，和原型同一张
    const mk = document.createElement.bind(document); window.Image = function () { return Object.assign(mk('img'), { crossOrigin: 'anonymous' }); };   // 样例图不能弄脏画布，不然贴图传不上去
    await SHOT.open({ scene: 'walk-' + k, look: l, pal: c, pet: 'peng' }); BACK(document.getElementById('phone'));
    const L = SHOT.live; if (k === 'match') { const R = L.kit.right.concat({ id: 'x1', label: '一只旧手套' }); L.set({ ...L.kit, right: o.map((i) => R[i]) }); } let n = 0; const tick = () => { if (L.acts.length > n) { n = L.acts.length; if (lag) L.at(lag, () => L.judge()); else L.judge(); } SHOT.clock.raf(tick); }; tick();
  }, [look, pal, kind, ORD, LAG]);
  fs.unlinkSync(html);
  return Object.assign(lazy(await side('shell', p)), { go0: () => p.waitForTimeout(150), name: '小程序' });
}

// 手停在半路，截完再走。P 是一串点，cut 是走到哪几成停
async function path_(S, isP, P, ms, cut, tag) {
  const off = isP ? [S.clip.x, S.clip.y] : [0, 0], n = P.length - 1, at = (u) => { const k = Math.min(n - 1e-6, u * n), i = Math.floor(k), t = k - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * t + off[0], P[i][1] + (P[i + 1][1] - P[i][1]) * t + off[1]]; };
  await S.page.evaluate((p) => F.down(p), at(0)); const N = Math.round(ms / 33);
  for (let i = 1; i <= N; i++) { await S.go(33); await S.page.evaluate((p) => F.move(p), at(i / N)); const c = cut.findIndex((x) => Math.round(x * N) === i); if (c >= 0) await S.shot(tag[c]); }
  S.last = at(1);
}
const lift = (S) => S.page.evaluate((p) => F.up(p), S.last);
const reading = (isP) => (isP ? () => JN.X() && JN.X().ph === 'read' : () => SHOT.live.s.data.st.read);

async function run(S, isP, home) {
  const p = S.page, box = (r) => [r.x, r.y, r.w, r.h].map((v) => Math.round(v * 10) / 10);
  if (!isP) await S.page.waitForTimeout(100); await S.go(450); await S.shot('开场 1'); await S.go(500); await S.shot('开场 2');
  if (isP) { for (let i = 0; i < 60 && !(await p.evaluate(() => { const G = JN.kinds.image._.G(); if (G) G.cyc = 0; return !!G; })); i++) await S.go(33); }
  await S.go0(); await S.go(600); await S.go0(); await S.shot('开场 3');
  const c = isP ? 'JN.kinds.image._.G()' : '(SHOT.live.kid()||{r:{m:{}}}).r.m.g';
  for (let i = 0; i < 120 && !(await p.evaluate(`${c}.lens.r>40&&${c}.ph==='play'`)); i++) await S.go(33); S.log.push(['示范镜片', Math.round(S.t)]); await S.go(500); await S.shot('示范 1'); await S.go(1700); await S.shot('示范 2');
  await S.go(1300); if (isP) await S.geo();
  const g = await S.geo(), R = g.R, a = R[1]; S.log.push(['图', R.map(box)]);
  // 按下：图里按住不动
  const L = [[a.x - a.w * 0.45, a.y + 6], [a.x - a.w * 0.45, a.y + 6.5]];
  await path_(S, isP, L, 330, [1], ['按下']);
  // 在图里慢慢看过去，放手
  await lift(S); await S.go(500);
  await path_(S, isP, Array.from({ length: 24 }, (_, i) => [a.x + a.w * (-0.6 + i * 0.05), a.y + Math.sin(i / 3.2) * a.h * 0.4]), 900, [0.6], ['按下 2']); await lift(S); await S.go(400); await S.shot('拖动 1');
  // 圈到一半、快合上，接着就圈错
  const loop = (i) => ring(R[i], i, 60, 0).map((q) => [q[0], q[1]]);
  await path_(S, isP, loop(3), 1300, [0.5, 0.86], ['拖动 2', '拖动 3']); await lift(S);
  S.log.push(['错 圈合上', S.t]); await S.go(260); await S.shot('答错 1'); await S.go(660); await S.shot('答错 2'); await S.go(1900); await S.shot('答错 3'); await S.go(3000); await S.shot('圈错过的');
  await path_(S, isP, loop(2), 1300, [], []); await lift(S); const t0 = S.t;
  await S.go(330); await S.shot('答对 1'); await S.go(700); await S.shot('答对 2'); await S.go(800); await S.shot('答对 3');
  for (let i = 0; i < 160 && !(await p.evaluate(reading(isP))); i++) { if (await p.evaluate(`!!${c}&&${c}.win>2.6`)) await S.draw(1); await S.go(33); } await S.go0(); S.log.push(['读回复，圈合上以后', S.t - t0]); await S.go(1000); await S.shot('答对 4');
  await S.go(2600); await S.shot('收场 1');
  S.log.push(await p.evaluate((x) => { const o = document.querySelector(x ? '#ph' : '#phone').getBoundingClientRect(), r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left - o.left, q.top - o.top, q.width, q.height].map((v) => Math.round(v * 10) / 10); }; return x ? { 图: r('.jn-o'), 字: r('.jn-r p'), 继续: r('.jn-go') } : { 图: r('.qs__img'), 字: r('.qs__p'), 继续: r('.qs__go') }; }, isP));
  if (home) await p.evaluate((h) => { SHOT.live.opt.home2 = h; }, home);
  await S.tap(isP ? '.jn-go' : '.qs__go'); await S.go0(); await S.go(isP ? 231 : 264); await S.shot('收场 2');
  if (isP) S.home = await p.evaluate(() => { const o = document.querySelector('#ph').getBoundingClientRect(), q = document.querySelector('.jnim').getBoundingClientRect(); return { x: q.left - o.left, y: q.top - o.top, w: q.width }; });
}

// 开场和示范从题打开数，「拖到一半」从手按下数，后面从圈合上那一帧数
const T_ = (isP) => (isP ? 'JN.kinds.image._.G()' : '(SHOT.live.kid()||{r:{m:{}}}).r.m.g');
async function long(S, isP) {
  const p = S.page, c = T_(isP); S.ms = {}; probe(S, isP); const cut = async (k, t0) => { if (S.mark) { S.mark(k); return; } await S.shot(k); S.ms[k] = Math.round(S.t - (t0 || 0)); }, till = async (ph) => { for (let i = 0; i < 200; i++) { if (await p.evaluate(`!!${c}&&${c}.ph==='${ph}'`)) return; await S.go(17); } throw new Error('等不到 ' + ph); };
  // FADE=1：不截图，每 17 毫秒记一次图淡入到几成、题面多透明，量开场收掉以后两边差几毫秒
  if (process.env.FADE) { const L = []; if (!isP) await p.waitForTimeout(100); while (S.t < 1700) { await S.go(17); await S.go0(); L.push([Math.round(S.t), await p.evaluate(`(${c}||{inn:0}).inn.toFixed(2)+'/'+(+getComputedStyle(document.querySelector('${isP ? '.jn-q' : '.qs__q'}')).opacity).toFixed(2)`)]); } console.log(isP ? '网页  ' : '小程序', L.filter((x) => x[0] > 850).map((x) => x.join(':')).join(' ')); return; }
  // LENS=1：不截图，每 17 毫秒记一次示范镜片的半径和横坐标，量两边差几帧
  if (process.env.LENS) { const L = []; while (S.t < 2400) { await S.go(17); await S.go0(); if (isP) await p.evaluate(() => { const G = JN.kinds.image._.G(); if (G) G.cyc = 0; }); L.push([Math.round(S.t), await p.evaluate(`(${c}||{lens:{r:0,x:0}}).lens.r.toFixed(1)+'/'+(${c}||{lens:{x:0}}).lens.x.toFixed(1)`)]); } S.log.push(L.filter((x) => !/^0\.0/.test(x[1])).map((x) => x.join(':')).join(' ')); return; }
  if (!isP) await p.waitForTimeout(100); const seed = () => isP && p.evaluate(() => { const G = JN.kinds.image._.G(); if (G) G.cyc = 0; });
  for (const [k, ms] of [['开场 1', 450], ['开场 2', 950], ['开场 3', 1500], ['示范镜片', 2200], ['能动 2 秒', 2950], ['示范最大', 4000]]) { while (S.t < ms - 33) { await S.go(Math.min(33, ms - 33 - S.t)); await S.go0(); await seed(); } await cut(k); }
  if (isP) await S.geo(); await S.go(4900 - S.t); const { R } = await S.geo(), loop = (i) => ring(R[i], i, 60, 0).map((q) => [q[0], q[1]]);
  if (process.env.LINE) { await require('./line.js').lines(S, isP, { c, till, path_, lift, loop }); return; }
  if (process.env.PETS) { await pets(S, isP, c, till, loop); return; }
  await S.go(6000 - S.t); let t0 = S.t; await path_(S, isP, loop(3), 1300, [0.5], ['拖到一半']); S.ms['拖到一半'] = Math.round(650); await lift(S); await till('bad'); t0 = S.t;
  await cut('判错', t0); await S.go(500 - 33 - (S.t - t0)); await cut('错 0.5 秒', t0); if (process.env.GATE) { await S.go(1000 - 33 - (S.t - t0)); await cut('错 1 秒', t0); } await S.go(2000 - 33 - (S.t - t0)); await cut('错 2 秒', t0); await S.go(3000);
  await path_(S, isP, loop(2), 1300, [], []); await lift(S); await till('win'); t0 = S.t; if (process.env.CAM) { const L = []; while (S.t - t0 < 2600) { L.push([Math.round(S.t - t0), await p.evaluate(`[${c}.win, ...${c}.cam].map((v) => +v.toFixed(2)).join('/')`)]); await S.go(50); } console.log(isP ? '网页  ' : '小程序', L.map((x) => x.join(':')).join(' ')); return; }   /* CAM=1：不截图，判对以后每 50 毫秒记一次推近走到哪 */ await cut('答对', t0); await S.go(1000 - 33 - (S.t - t0)); await cut('对 1 秒', t0); await S.go(2000 - 33 - (S.t - t0)); await cut('对 2 秒', t0);
  for (let i = 0; i < 160 && !(await p.evaluate(reading(isP))); i++) { await S.draw(1); await S.go(33); } await S.go0(); await S.go(2500); await cut('读回复', t0);
  S.log.push(await p.evaluate((x) => { const o = document.querySelector(x ? '#ph' : '#phone').getBoundingClientRect(), r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left - o.left, q.top - o.top, q.width, q.height].map((v) => Math.round(v * 10) / 10); }; return x ? { 图: r('.jn-o'), 字: r('.jn-r p'), 继续: r('.jn-go') } : { 图: r('.qs__img'), 字: r('.qs__p'), 继续: r('.qs__go') }; }, isP));
}

// PETS=ok 一次圈对，PETS=ok2 圈错过再圈对：不截图，从判对那一刻起每 17 毫秒看一次宠物在做哪个动作、气泡在不在，只打印变了的那几刻
async function pets(S, isP, c, till, loop) {
  const p = S.page, L = []; await S.go(6000 - S.t);
  if (process.env.PETS === 'ok2') { await path_(S, isP, loop(3), 1300, [], []); await lift(S); await till('bad'); await S.go(5000); }
  await path_(S, isP, loop(2), 1300, [], []); await lift(S); await till('win'); const t0 = S.t; let was = '';
  while (S.t - t0 < 8200) {
    await S.draw((await p.evaluate(`!!${c}&&${c}.win>2.5`)) ? 1 : 0); await S.go(17); await S.go0();
    const v = await p.evaluate((x) => {
      if (x) { const q = PET.p, C = document.querySelector('#ph').classList, on = C.contains('by-ok') && C.contains('by-in'); return [JN.X().ph === 'read' ? '读' : '演', on ? q.a.state : '-', on && q.el.querySelector('.pt__bub').classList.contains('on') ? '气泡' : '-']; }
      const s = SHOT.live.s, q = s.selectComponent('.qs__pet'), k = q && q._core; return [s.data.st.read ? '读' : '演', !k || k.away ? '-' : k.actor.state.name || '等图', k && q.data.line ? '气泡' : '-'];
    }, isP);
    if (v.join() !== was) { was = v.join(); L.push([Math.round(S.t - t0), ...v]); }
  }
  const read = (L.find((x) => x[1] === '读') || [0])[0]; console.log(`${isP ? '网页  ' : '小程序'} ${look} ${process.env.PETS}\n` + L.map((x) => `  判对后 ${x[0]}（读回复后 ${x[0] - read}）：${x.slice(1).join(' ')}`).join('\n'));
}

// 先在第二张上看一遍留下湿痕，再圈错第四张；都从放手那一刻数。每一格另记第二张上还剩多少「看过」、圈还剩多少墨
async function ink(S, isP) {
  const p = S.page, c = T_(isP); S.ms = {}; if (!isP) await p.waitForTimeout(100); for (let i = 0; i < 60; i++) { await S.go(66); await S.go0(); if (i > 5 && await p.evaluate(`!!${c}&&${c}.ph==='play'`)) break; } await S.go(6000 - S.t);
  const { R } = await S.geo(), a = R[1], left = () => p.evaluate(([x, r]) => { const g = x ? JN.kinds.image._.G() : SHOT.live.kid().r.m.g, top = x ? 0 : SHOT.live.kid().top, W = x ? 390 : g.fw, k = x ? 1 : 0.5, H = g.F.length / 4 / W; let s = 0, n = 0, q = 0; for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const i = (y * W + X) * 4, px = (X + 0.5) / k, py = (y + 0.5) / k + top; q = Math.max(q, g.F[i]); if (Math.abs(px - r.x) < r.w && Math.abs(py - r.y) < r.h) { s += g.F[i + 2]; n++; } } return [Math.round(s / n * 10) / 10, q, g.ph]; }, [isP, a]);
  await path_(S, isP, Array.from({ length: 24 }, (_, i) => [a.x + a.w * (-0.6 + i * 0.05), a.y + Math.sin(i / 3.2) * a.h * 0.4]), 900, [], []); await lift(S); S.log.push(['看完', S.t, await left()]); await S.go(400);
  await path_(S, isP, ring(R[3], 3, 60, 0).map((q) => [q[0], q[1]]), 1300, [], []); await lift(S); const t0 = S.t; S.log.push(['圈完', S.t, await left()]);
  for (const ms of [600, 1200, 1800, 2200, 2600]) { await S.go(ms - 33 - (S.t - t0)); const k = `放手后 ${ms}`; if (process.env.NUM) await S.go(33); else await S.shot(k); S.ms[k] = Math.round(S.t - t0); S.log.push([k, S.ms[k], await left()]); }
}

// 连线：先推错一条，再从上到下一行一行推对
async function runMatch(S, isP, home) {
  const p = S.page, geo = () => p.evaluate((x) => { if (x) { const G = JN.test.match.G(); return G && { H: G.H, y: G.top + G.oy, ox: G.ox, split: G.split && G.S.every((s) => Math.abs(s.vx) < 2 && s.x > 0), S: G.S.map((s) => ({ i: s.i, slot: s.slot, x: s.x })), sel: 0 }; } const k = SHOT.live.kid(), r = k && k.r; return r && { H: r.m.g.H, y: k.top + r.y, ox: r.m.g.ox, split: r.m.g.split && r.m.g.S.every((s) => Math.abs(s.vx) < 2 && s.x > 0), S: r.m.g.S.map((s) => ({ i: +s.i, slot: s.slot, x: s.x })) }; }, isP);
  await S.go(450); await S.shot('开场 1'); await S.go(400); await S.shot('开场 2'); await S.go(600); await S.shot('开场 3'); await S.go(1200); S.log.push(['摆好', await geo()]);
  const push = async (i, k, tag, cut) => { const g = await geo(), s = g.S.find((q) => q.i === (isP ? i : ORD.indexOf(i))), x = 300 + s.x + g.ox, y = (r) => g.y + (r + 0.5) * g.H, P = [[x, y(s.slot)], ...(s.slot === k ? [] : [[x, y(k)]]), [x - 19, y(k)], [x - 34, y(k)]]; await path_(S, isP, P, 600, cut || [], tag || []); await S.go(165); };
  await push(2, 0, ['按下', '拖着走'], [0.1, 0.5]); await S.shot('碰上 1'); await S.go(200); await lift(S); await S.shot('碰上 2'); await S.go(330); await S.shot('弹开 1'); await S.go(330); await S.shot('弹开 2'); await S.go(1700); await S.shot('弹开 3'); await S.go(3600);
  await push(0, 0, ['拖着走 2', '拖着走 3'], [0.25, 0.55]); await lift(S); await S.go(300); await S.shot('咬死 1'); await S.go(330); await S.shot('咬死 2'); await S.go(1500); await S.shot('咬死 3');
  for (let k = 1; k < 4; k++) { await push(k, k); await lift(S); if (k < 3) await S.go(1300); } S.log.push(['最后一条', S.t]);
  await S.go(330); await S.shot('淡掉 1'); await S.go(870); await S.shot('淡掉 2'); await S.go(700); await S.shot('收成 1'); await S.draw(1);
  for (let i = 0; i < 160 && !(await p.evaluate(reading(isP))); i++) await S.go(33); await S.go0(); S.log.push(['读回复', S.t]); await S.go(900); await S.shot('收成 2'); await S.go(2600); await S.shot('收成 3');
}

async function main() {
  const srv = await serve(path.join(PROTO, 'proto/run/site')), b = await chromium.launch({ executablePath: process.env.DICE_SHOT_BROWSER || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
  const one = async (S, isP, home) => { S.page.on('pageerror', (e) => errs.push(e.message)); try { await (kind === 'image' ? (INK ? ink : LONG ? long : run) : runMatch)(S, isP, home); } catch (e) { errs.push((isP ? '网页 ' : '小程序 ') + e.message); await S.shot('停在这里'); } return S; };
  // 网页那一版不变，拍过一次就留着
  const kept = process.env.KEEP && path.join(process.env.KEEP, `${INK ? 'ink-' : LONG ? 'long-' : ''}${kind === 'image' ? '' : kind + '-'}${look}-${pal}.json`), old = kept && fs.existsSync(kept) && JSON.parse(fs.readFileSync(kept, 'utf8'), (k, v) => (v && v.type === 'Buffer' ? Buffer.from(v.data) : v));
  if (old) storyIs(old.story);
  const [P, H] = await Promise.all([old || proto(b, srv.address().port).then((S) => one(S, true)), shell(b).then((S) => one(S, false, { x: 24, y: 156, w: 342 }))]);
  if (kept && !old) fs.writeFileSync(kept, JSON.stringify({ shots: P.shots, log: P.log, home: P.home, ms: P.ms, story: await STORY }));
  const at = (S, k) => { const x = S.shots.find((y) => y[0] === k); return x ? `<img src="data:image/png;base64,${x[1].toString('base64')}">` : '<i></i>'; };
  const tags = [...new Set(P.shots.concat(H.shots).map((x) => x[0]))], G = {}; tags.forEach((k) => { const n = k.split(' ')[0]; (G[{ 示范: '开场示范', 圈错过的: '答错' }[n] || n] = G[{ 示范: '开场示范', 圈错过的: '答错' }[n] || n] || []).push(k); });
  fs.mkdirSync(OUT, { recursive: true });
  if (process.env.PROBE) { told(P, H); if (errs.length) console.log('报错', errs.join('\n')); await b.close(); srv.close(); return; }
  if (LONG || INK) {
    const L = tags, n = INK ? 5 : 7, get = (S, t) => (S.shots.find((y) => y[0] === t) || [])[1], cell = (S, t) => `<figure><p>${S === P ? '网页' : '小程序'} ${S.ms && S.ms[t] != null ? S.ms[t] + ' ms' : '没拍到'}</p>${at(S, t)}</figure>`, m = await b.newPage({ viewport: { width: n * 498 + 6, height: INK ? 100 : 900 } });
    await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:13px/18px "Noto Sans CJK SC";color:#fff}main{display:flex;flex-wrap:wrap;gap:10px 6px;padding:4px}section{width:492px}h4{margin:0;font-size:15px}section>div{display:flex;gap:4px}figure,p{margin:0}img,i{width:244px;height:528px;display:block}</style><main>${L.map((t) => `<section><h4>${t}</h4><div>${cell(P, t)}${cell(H, t)}</div></section>`).join('')}</main>`);
    const f = path.join(OUT, `${look}${pal === 'default' ? '' : '-' + pal}.jpg`); let q = 88; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(f).size > 400 * 1000 && q > 30); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1024) + ' KB', 'Q' + (q + 6)); await m.close();
    if (process.env.RAW) { fs.mkdirSync(process.env.RAW, { recursive: true }); [['p', P], ['m', H]].forEach(([s, X]) => L.forEach((t) => get(X, t) && fs.writeFileSync(path.join(process.env.RAW, `${look}-default-${t}-${s}.png`), get(X, t)))); }
  } else for (const n of Object.keys(G)) {
    if (only && !only.includes(n)) continue;
    const w = G[n].length * 796 - 8, m = await b.newPage({ viewport: { width: w, height: 844 } }); await m.setContent(`<style>body{margin:0;background:#f0f;display:flex;gap:8px;width:${w}px}div{display:flex;gap:4px}img,i{width:390px;height:844px;display:block}</style>${G[n].map((k) => `<div>${at(P, k)}${at(H, k)}</div>`).join('')}`);
    const f = path.join(OUT, `${kind === 'image' ? '' : kind + '-'}${look}${pal === 'default' ? '' : '-' + pal}-${n}.jpg`); let q = 90; do { await m.screenshot({ path: f, type: 'jpeg', quality: q }); q -= 6; } while (fs.statSync(f).size > 300 * 1024 && q > 20); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1024) + ' KB', 'Q' + (q + 6)); await m.close();
  }
  console.log('网页   ', JSON.stringify(P.log), JSON.stringify(P.home)); console.log('小程序 ', JSON.stringify(H.log)); if (errs.length) console.log('报错', errs.join('\n'));
  await b.close(); srv.close(); process.exitCode = errs.length ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exit(1); });
