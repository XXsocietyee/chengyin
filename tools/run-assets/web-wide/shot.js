// 两版网页在同一时刻截图。node shot.js <site 目录> <输出目录> <场景> [倍数]
// 时钟、随机数、CSS 动画都由这里一步步推着走，所以两版停在同一帧。
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [, , root, out, scene, dpr = '2'] = process.argv;
const T = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2'};
const shim = () => {
  let now = 1000, id = 1, seed = 7; const E0 = 1766500000000, tm = new Map(), D = Date, raf0 = window.requestAnimationFrame.bind(window); let raf = new Map();
  performance.now = () => now; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(E0 + now); } static now() { return E0 + now; } };
  const add = rep => (f, ms, ...a) => { const i = id++; tm.set(i, {f, a, t: now + Math.max(1, +ms || 0), rep: rep ? Math.max(1, +ms || 0) : 0}); return i; };
  window.setTimeout = add(0); window.setInterval = add(1); window.clearTimeout = window.clearInterval = i => { tm.delete(i); };
  window.requestAnimationFrame = f => { const i = id++; raf.set(i, f); return i; }; window.cancelAnimationFrame = i => { raf.delete(i); };
  const seen = new WeakSet(), anim = dt => document.getAnimations().forEach(a => { try { if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; return; } const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity, t = (+a.currentTime || 0) + dt; if (t >= end) a.finish(); else a.currentTime = t; } catch (e) {} });
  window.__step = dt => new Promise(done => { const to = now + dt;
    for (let n = 0; n < 5000; n++) { let k = null, q = null; for (const [i, v] of tm) if (v.t <= to && (!q || v.t < q.t || v.t === q.t && i < k)) { k = i; q = v; } if (!q) break; now = Math.max(now, q.t); q.rep ? q.t += q.rep : tm.delete(k); try { typeof q.f === 'function' && q.f(...q.a); } catch (e) { console.error(e); } }
    now = to; const r = raf; raf = new Map(); anim(dt); r.forEach(f => { try { f(now); } catch (e) { console.error(e); } }); raf0(() => done()); });
};
const click = t => `[...document.querySelectorAll('.twp button')].find(b=>b.textContent==='${t}').click()`;
const pose = k => `PET.actors.forEach(a=>{a._set=a._set||a.set;a._set('${k}',99999);a.set=()=>{}})`;
const S = {
  flat: {go: click('声音'), wait: 3000, then: "document.querySelector('.pt__hit').click()", wait2: 3500, nogl: 1, shots: ['idle', 'sad', 'talk']},
  story: {go: click('声音'), wait: 7000, shots: ['idle', 'sad', 'sleep', 'talk']},
  pet: {go: click('声音'), wait: 3000, then: "document.querySelector('.pt__hit').click()", wait2: 3500, shots: ['idle', 'sad', 'sleep']},
  talk: {go: click('声音'), wait: 3000, then: "document.querySelector('.pt__hit').click()", wait2: 3500, say: 1, shots: ['talk']},
  dice: {go: click('开局'), wait: 6000, shots: ['idle', 'cheer']},
  ball: {go: click('归零'), wait: 6500, shots: ['idle', 'sad', 'cheer']},
  fit: {go: click('声音'), wait: 3000, then: "document.querySelector('.pt__hit').click()", wait2: 2500, fit: 1, shots: ['idle']},
  pose: {go: click('声音'), wait: 3000, then: "document.querySelector('.pt__hit').click()", wait2: 2500, fit: 'pose', shots: ['sad']},
};
const s = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0].replace(/\/$/, '/index.html'))); fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, {'content-type': T[path.extname(p)] || 'text/plain'}); r.end(b); }); }).listen(0, async () => {
  fs.mkdirSync(out, {recursive: true}); const b = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']}), g = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: +dpr}); let bad = 0;
  g.on('pageerror', e => { bad++; console.log(scene, 'ERR', e.message.slice(0, 200)); }); g.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && console.log(scene, 'LOG', m.text().slice(0, 300)));
  await g.addInitScript(shim); if (S[scene].nogl) await g.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k) { return /webgl/.test(k) ? null : o.apply(this, arguments); }; }); await g.goto(`http://127.0.0.1:${s.address().port}/`, {waitUntil: 'load'});
  const run = async (ms, dt = 100) => g.evaluate(async ([n, dt]) => { for (let i = 0; i < n; i++) await __step(dt); }, [Math.ceil(ms / dt), dt]);
  await g.evaluate(async () => { await document.fonts.ready; for (const k of ['idle', 'walk', 'sniff', 'cheer', 'sad', 'sleep', 'talk', 'poke', 'walkf', 'walkr', 'walks', 'walkb', 'walkq']) await PET.sheet(k).decode(); });
  const c = S[scene]; await run(500); await g.evaluate(c.go); await run(c.wait); if (c.then) { await g.evaluate(c.then); await run(c.wait2); }
  if (c.fit) { const k = c.fit === 1 ? 'fit' : c.fit; console.log(scene, await g.evaluate(k => { const w = PET.w, of = LEGS.of; LEGS.of = s => { const l = of(s); return l && {...l, play: k}; }; w.jump(10); return Object.keys(w).join(); }, k)); await run(4000); await g.evaluate(() => { PET.w.start(); }); await run(3500); console.log(scene, JSON.stringify(await g.evaluate(() => PET.w.g3 && PET.w.g3.state))); }
  for (const k of c.shots) { await g.evaluate(pose(k)); if (c.fit === 'pose') { await run(300); await g.evaluate(() => document.querySelector('.pm__act button').click()); } if (c.say) await g.evaluate("PET.w.say?PET.w.say('等等我，我跟你走。'):0"); await run(900); await g.screenshot({path: `${out}/${scene}-${k}.png`, animations: 'allow', caret: 'hide'}); }
  console.log(scene, 'ok', bad, JSON.stringify(await g.evaluate(() => [...PET.actors].map(a => [a.state, a.cv.width, a.cv.getBoundingClientRect().toJSON()].flat().map(v => v && v.x != null ? [v.x, v.y, v.width, v.height].map(n => +n.toFixed(2)) : v))))); await b.close(); s.close();
});
