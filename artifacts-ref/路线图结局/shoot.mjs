/* 对照图：路线图开场 / 第一章开场 / 结局 / 路线图结尾。时间由脚本拨（钟取自 proto/run/order.mjs，和 walk.mjs 同一只）。
   先起服务：python3 -m http.server 8811 --bind 127.0.0.1 --directory proto/run/site
   node shoot.mjs <stardust|cyber|paper|survival> <open|good|bad> <输出目录>   一套一段一个浏览器，可以并着跑 */
import {createRequire} from 'module'; import fs from 'fs';
const pw = createRequire(import.meta.url)(process.env.PW || 'playwright'), [,, look, part, out] = process.argv, NM = {stardust: '星尘', cyber: '城市', paper: '纸本', survival: '末世'}[look], W = 390, H = 867, PORT = process.env.PORT || 8811;
const src = fs.readFileSync(new URL('../../proto/run/order.mjs', import.meta.url), 'utf8'), clock = src.slice(src.indexOf('const clock = ') + 14, src.indexOf('\n};\n', src.indexOf('const clock = ')) + 2);
fs.mkdirSync(out, {recursive: true});
const b = await pw.chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}), p = await (await b.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 2})).newPage(), errs = [], w0 = Date.now();
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load/.test(m.text()) && errs.push(m.text().slice(0, 200))); await p.addInitScript(`(${clock})()`);
/* 不拍的那些小步不往屏幕上画三维（只跳过画到屏幕的那一下，离屏烘的图照画），时间照走；要拍的那一格整屏重画 */
await p.addInitScript(() => { window.__skip = 0; for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = C.prototype[n]; if (!f) continue; C.prototype[n] = function () { if (window.__skip && this.canvas.isConnected && !this.canvas.matches('.world') && this.getParameter(this.FRAMEBUFFER_BINDING) === null) return; return f.apply(this, arguments); }; } });
await p.goto(`http://127.0.0.1:${PORT}/index.html`); await p.waitForFunction(() => window.RP && document.fonts.status === 'loaded');
await p.evaluate(([w, h]) => { FIN.size(w, h); fitPhone = () => {}; document.documentElement.style.setProperty('--fit', 1); }, [W, H]);
await p.addStyleTag({content: '.twp,.twb{display:none!important}.stage{position:fixed!important;inset:0!important;padding:0!important;margin:0!important;display:block!important}.stage>*{margin:0!important}#ph{position:fixed!important;left:0!important;top:0!important;transform:none!important;margin:0!important;border-radius:0!important;box-shadow:none!important}'});
await p.evaluate(l => { STEPS.clear(GAMES[0].id); RP.set(GAMES.findIndex(g => g.id === '9900001'), l, ''); RP.go('whole', '15'); }, look);
await p.waitForFunction(() => document.querySelector('.wlt-go') && !document.querySelector('.scr.fade-out')); await p.waitForTimeout(1200);
if (part !== 'open') { /* 站到第三章讲完、结尾那一掷之前。这一趟走过的和页面自带的「跳到结局」同一份，只是结尾还没掷 */
  await p.evaluate(() => { const g = GAMES.find(x => x.id === '9900001'), c = RUNS[g.id]; FIN.kill(); startGame(g, true); STEPS.clear(g.id); S.opened = true; S.t0 = Date.now() - 52 * 6e4; S.stops.forEach(s => { s.done = true; s.result = '已完成'; s.at = FIN.hour(s.i); S.trace++; }); S.si = S.stops.length; S.ci = S.route.length - 1; Object.assign(ST(), {hp: 4, sta: 4, luck: 3}); ST().items = ['cake', 'charm', 'ticket'].map(id => ({id})); S.clues = [{t: c.clue}]; S._legs = {1: {got: 1, done: 1}, 2: {got: 1, done: 1}}; S.run = {start: {n: 12, ok: true, v: {hp: 3, sta: 6, luck: 3}}, mid: {n: 20, total: 20, ok: true}, side: 1}; openChapter(); });
  await p.waitForTimeout(1500); await p.evaluate(() => { const r = document.querySelector('#ph .rd'); r.scrollTop = r.scrollHeight; }); await p.waitForTimeout(700); }
await p.evaluate(() => __ck.man());

let shots = [], marks = [], seg = null; const now = () => p.evaluate(() => __ck.t);
/* 走 dt 毫秒，回来说现在画面上有什么 */
const step = (dt, act, skip = 1) => p.evaluate(async ([dt, act, skip]) => { window.__skip = skip; const P = document.querySelector('#ph'), q = s => [...P.querySelectorAll(s)].pop(); if (act) { const e = q(act); e && e.click(); } __ck.step(dt); __ck.sweep(0); await __ck.rest(); __ck.sweep(0);
  const vis = e => { let o = 1; for (; e && e !== P; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return 0; o *= +s.opacity; } return o; }, F = FIN.run, c = DICE.cur, v = __see(), rd = q('.rd'), g = q('.gate:not(.out)');
  const btn = ['.gate:not(.out) .gate__c.on .gate__go', '.op2__popw.on .op2__go', '.dz__quit', '.dz__act .pri', '.dz__flat:not(.done)'].find(s => { const e = q(s); return e && vis(e) > .5; });
  const go = q('.ec-go'), y = go && go.getBoundingClientRect();
  return {t: __ck.t, btn, lab: btn && q(btn).textContent, st: c && c.st, landed: c && c.landed, op: vis(q('.scr.op')) > 0 && !!q('.scr.op'), gate: !!g, story: v.story, words: v.words, dice: v.dice, ending: S.inEnding && !F, ft: F && F.P ? F.t : null, F: !!F, map: F && F.P && F.P[0].ms, scr: SCR && SCR.className, solo: !!(SCR && SCR.classList.contains('ec-quiet')), top: rd && Math.round(rd.scrollTop), max: rd && rd.scrollHeight - rd.clientHeight, go: go && vis(go) > .95 && y.bottom < P.offsetHeight - 40, hid: rd ? [...rd.querySelectorAll('.ln')].filter(e => { const r = e.getBoundingClientRect(); if (r.bottom < 60 || r.top > P.offsetHeight - 60) return 0; if (vis(e) < .95) return 1; return [...e.querySelectorAll('span')].some(x => +getComputedStyle(x).opacity < .95); }).length : 0}; }, [dt, act, skip]);
const mark = (k, s) => { const ms = seg ? Math.round(s.t - seg.t0) : 0; marks.push([seg && seg.n, ms, k]); console.log(`${NM} ${part} ${seg ? seg.n : '-'} ${ms} ${k}  〔真 ${Math.round((Date.now() - w0) / 1000)} 秒〕`); };
const snap = async (t, g = seg) => { const ms = Math.round(t - g.t0), f = `${NM}-${g.n}-${String(ms).padStart(5, '0')}.jpg`; await p.screenshot({path: `${out}/${f}`, type: 'jpeg', quality: 90}); shots.push(f); };
let seg2 = null; const begin = (n, t0, ev) => { seg = {n, t0, ev, nx: t0}; }, end = s => { mark('这一段完', s); seg = null; };
/* 起点那一格：发现它出现时已经过了不到一小步，当场整屏重画一次，算 0 毫秒 */
const zero = async () => { await step(.02, null, 0); await snap(seg.t0); seg.nx = seg.t0 + seg.ev; };
/* 走一小步，永远正好停在该拍的那一格上 */
const tick = async (act, max = 40) => { const G = [seg, seg2].filter(Boolean), n = await now(); for (const g of G) while (g.nx < n + .02) g.nx += g.ev; const nx = Math.min(...G.map(g => g.nx), Infinity), dt = Math.min(max, nx - n), s = await step(dt, act, nx - n <= max && !(seg && seg.hush) ? 0 : 1); for (const g of G) if (Math.abs(s.t - g.nx) < .02) { if (!g.hush) await snap(s.t, g); g.nx += g.ev; } return s; };
const save = () => { fs.writeFileSync(`${out}/${NM}-${part}.json`, JSON.stringify({look, part, marks, shots, errs: [...new Set(errs)]})); };

let s = await step(20), hold = 0, last = '', cast = 0; const lim = () => { if (Date.now() - w0 > 14 * 6e4) throw new Error('太久'); };
const press = (ms = 800) => { if (s.btn && s.btn + s.lab === last) { if (s.t - hold > ms) { mark('点「' + s.lab + '」', s); last = ''; hold = s.t + 1e9; return '#ph ' .slice(0, 0) + s.btn; } } else { last = s.btn ? s.btn + s.lab : ''; hold = s.t; if (s.btn) mark('出现「' + s.lab + '」，等人点', s); } return null; };
try {
  if (part === 'open') {
    s = await step(20, '.wlt-go'); while (!s.op) { lim(); const a = press(500); if (s.st === 'wait' && !s.btn) { cast++ > 20 && (cast = -1e4, await p.evaluate(() => { DICE.force = 15; DICE.cur.cast([.05, -1.3]); })); } s = await step(s.st === 'done' && !s.btn ? 20 : 40, a); }
    begin('路线图开场', s.t, 200); mark('路线图出现', s); await zero(); let g = 0;
    while (s.op) { lim(); const a = press(); s = await tick(a); if (s.gate && !g) { g = s.t; mark('第一章封面开始盖上来', s); await step(.05, null, 0); seg2 = {n: '第一章开场', t0: g, ev: 400, nx: g + 400}; await snap(g, seg2); } }
    while (Math.abs(seg.nx - seg.ev - s.t) > .02) s = await tick(); end(s);
    /* 第一章从封面开始盖上来算 0 */ seg = seg2; seg2 = null; mark('路线图收干净', s); let w = 0, st = 0, seen = 0;
    while (!st || s.t - st < 3600) { lim(); const a = press(); s = await tick(a); if (s.words && !w) { w = s.t; mark('第一章的字开始出来', s); } if (s.story && !s.words && !st) { st = s.t; mark('故事页整页', s); } }
    end(s);
  } else {
    await p.evaluate(() => leaveChapter()); let go = 0;
    while (!go) { lim(); s = await step(40); if (s.st === 'wait' && cast++ > 20) { await p.evaluate(n => { DICE.force = n; DICE.cur.cast([.05, -1.3]); }, part === 'good' ? 17 : 5); go = 1; } }
    while (s.st !== 'sum') { lim(); s = await step(20); }
    begin(part === 'good' ? '结局' : '结局坏', s.landed, 200); mark('最后一掷停稳', s); await zero(); let e = 0, dr = 0, top = -1, still = s.t, solo = 0, end1 = 0, wait = 0, hid = -1;
    while (s.ft == null || s.ft <= 0) { lim(); let a = press(1200); if (s.ending && !e) { e = s.t; mark('结局页出现', s); } if (s.solo && !solo) { solo = 1; mark('写过的那句开始', s); }
      if (s.top !== top || s.hid !== hid) { hid = s.hid; if (s.top !== top && solo && !dr && !s.solo) { dr = 1; mark('那句话让开，正文上来', s); } top = s.top; still = s.t; }
      if (e && !s.F && !wait) { const idle = s.t - still; if (s.go && idle > 1000) { mark('最底下，点「收下」', s); a = '.ec-go'; wait = 1; } else if (!s.go && s.top < s.max - 1 && (idle > 1400 && s.t - e > 1500 && !s.solo || end1)) { if (!end1) { mark('这一页停稳，开始往下滑', s); end1 = 1; } await p.evaluate(() => { const r = [...document.querySelectorAll('#ph .rd')].pop(); r.dispatchEvent(new WheelEvent('wheel', {deltaY: 9, bubbles: true})); r.scrollTop += 9; }); } }
      seg.hush = e && !s.F && !wait && !s.solo && !end1 && s.t - still > 1000; if (process.env.LOG) console.error(JSON.stringify(s)); s = await tick(a); }
    const T0 = s.t - s.ft; end(s); if (part === 'good' || process.env.MAP) { begin('路线图结尾', T0, 200); mark('路线图出现', s); await zero(); while (s.ft != null && s.ft < s.map + 60) { lim(); s = await tick(null); } end(s); }
  }
} catch (e) { errs.push('脚本 ' + e.message.split('\n')[0]); console.error(e.stack, JSON.stringify(s)); await p.screenshot({path: `${out}/卡住-${look}-${part}.jpg`, type: 'jpeg'}).catch(() => {}); }
save(); console.log(`${NM} ${part} ${shots.length} 张，${Math.round((Date.now() - w0) / 1000)} 秒，报错 ${errs.length} ${[...new Set(errs)].join(' | ')}`); await b.close();
