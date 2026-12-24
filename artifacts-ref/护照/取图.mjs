/* 护照对照图的取图脚本，只截图，不改页面。先起服务：
   python3 -m http.server 8811 --bind 127.0.0.1 --directory proto/run/site
   node 取图.mjs <输出目录> <stardust|cyber|paper|survival> <格子|关键|手翻> [一毫秒数组的 JSON，如 {"护照盖章":[580]}] */
import {createRequire} from 'module'; import fs from 'fs';
const rq = createRequire(import.meta.url), pw = rq(process.env.PW || 'playwright'), [,, dir, look, mode, only] = process.argv;
const NAME = {stardust: '星尘', cyber: '城市', paper: '纸本', survival: '末世'}[look], SEG = {pass: '护照飞进来', press: '护照盖章', tally: '护照清点', home: '护照合上'}, pad = v => String(Math.round(v)).padStart(5, '0'), errs = [];
fs.mkdirSync(dir, {recursive: true});
const b = await pw.chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
/* 手机那一块是 390×867；外面留宽，免得页面把它缩小 */
const p = await b.newPage({viewport: {width: 1500, height: 927}, deviceScaleFactor: 2, reducedMotion: 'no-preference'});
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load|ERR_/.test(m.text()) && errs.push(m.text()));
await p.goto(`http://127.0.0.1:${process.env.PORT || 8811}/index.html`); await p.waitForFunction(() => window.RP && document.fonts.status === 'loaded');
/* 真机是整屏直角：截图时去掉网页外框的圆角 */
await p.addStyleTag({content: '#ph{border-radius:0!important;-webkit-mask-image:none!important;mask-image:none!important}'});
await p.evaluate(([l, hand]) => { FIN.size(390, 867); RP.set(0, l, ''); const f = FIN.out; window.__go = () => { if (!hand) return f({still: 1, t: 0}); FIN.clk = performance.now(); f({from: 'tally'}); /* 手翻要真的在跑才接手；钟由脚本一格一格拨 */ return new Promise(r => { const w = () => FIN.run && FIN.run.draw && FIN.run.el.classList.contains('on') ? r() : setTimeout(w, 50); w(); }); }; FIN.out = () => 0; RP.go('out', ''); }, [look, mode === '手翻']);
await p.waitForTimeout(300); await p.evaluate(async () => { document.documentElement.style.setProperty('--fit', 1); await __go(); }); await p.waitForTimeout(900);
const T = await p.evaluate(() => BOOK_T), HIT = (T.press.look[look] || T.press).hit;
/* 拨到某一段的 t 毫秒；按钮淡入淡出是 CSS 的，也往前拨 step 毫秒，step=null 是直接走完 */
const draw = (k, t, step) => p.evaluate(async ([k, t, step]) => { const e = FIN.run.P.find(x => x.k === k); FIN.run.idle = 0; FIN.run.draw(e.a + (t >= e.ms ? e.ms - .01 : t)); document.getAnimations().forEach(a => { const end = a.effect.getComputedTiming().endTime; a.pause(); if (step == null) { if (isFinite(end)) a.finish(); } else { a.currentTime = (a.__in ? +a.currentTime : 0) + (a.__in ? step : 0); a.__in = 1; if (a.currentTime >= end) a.finish(); } }); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, [k, t, step]);
const box = await p.locator('#ph').boundingBox(), shot = n => p.screenshot({path: `${dir}/${NAME}-${n}.jpg`, type: 'jpeg', quality: 90, clip: {x: Math.round(box.x), y: Math.round(box.y), width: 390, height: 867}});
let n = 0; const PREV = {press: 'pass', home: 'tally', pass: 'map', tally: 'press'};
if (mode !== '手翻') {
  const c = (T.pass.cover[0] + T.pass.cover[1]) / 2, f = T.pass.flip, m = (f[0][0] + f[f.length - 1][0] + f[f.length - 1][1]) / 2;
  const KEY = {pass: [T.pass.land, c, m], press: [HIT], tally: [], home: [T.home.shut, T.home.rise[1]]}, want = only && JSON.parse(only);
  for (const k of Object.keys(SEG)) { const ms = T[k].ms; let ts = [];
    if (want) ts = want[SEG[k]] || []; else if (mode === '关键') ts = KEY[k].flatMap(t => [t - 33, t, t + 33]).filter(t => Math.round(t) % 200); else { for (let t = 0; t < ms; t += 200) ts.push(t); ts.push(ms); }
    if (!ts.length) continue; await draw(PREV[k], T[PREV[k]] ? T[PREV[k]].ms : 1e9, null); await p.evaluate(k => { FIN.run.done[k] = 1; }, PREV[k]); /* 上一个按钮按过了，从这一段的 0 毫秒开始淡 */ if (ts[0] > 0) await draw(k, 0, 0); let last = 0;
    for (const t of ts) { await draw(k, t, t >= ms ? null : t - last); last = t; await shot(`${SEG[k]}-${pad(t)}`); n++; } }
} else {
  /* 清点停稳，书归手；真的按下、往下拖，把第二页往前翻回第一页；每停一处，弹性那点弯度走稳了才截 */
  await p.evaluate(() => { window.__f = async (k, dt = 33) => { for (let i = 0; i < k; i++) { FIN.clk += dt; await new Promise(r => requestAnimationFrame(r)); } }; FIN.run.t = FIN.run.P.find(x => x.k === 'tally').a + BOOK_T.tally.ms - 40; });
  await p.evaluate(async () => { for (let i = 0; i < 60 && !TURN.dbg.on; i++) await __f(1); await __f(12); });
  const X = box.x + 195, y0 = box.y + 867 * .33, say = []; await p.mouse.move(X, y0); await p.mouse.down();
  let y = y0; for (const [name, deg] of [['翻起一点', 25], ['一半', 90], ['快翻过去', 150]]) { let got = 0; for (; y < box.y + 860; ) { y += 8; await p.mouse.move(X, y); got = await p.evaluate(async () => { await __f(2); return TURN.dbg.TOP - TURN.dbg.L[0].m; }); if (got >= deg) break; }
    got = await p.evaluate(async () => { await __f(14); return TURN.dbg.TOP - TURN.dbg.L[0].m; }); await shot('护照手翻-' + name); n++; say.push(`${name} 手指 y ${Math.round(y0 - box.y)}→${Math.round(y - box.y)}，翻了 ${got.toFixed(0)}°`); }
  console.log(say.join('；'));
}
await b.close(); console.log(NAME, mode, n + ' 张', errs.length ? '报错：' + [...new Set(errs)].join('\n') : '没有报错'); process.exit(errs.length ? 1 : 0);
