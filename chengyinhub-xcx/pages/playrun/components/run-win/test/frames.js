/* 输赢那一下，网页和小程序同一毫秒、同一站位，抽点比颜色。不是测试用例，手动跑：
   node test/frames.js --proto <原型目录> --pets <宠物图目录，<宠物>/<动作>.webp> --out <目录> [--look a,b] [--case a,b] [--pal default] [--web] [--sheet 名字] [--w 390] [--reduced]
   网页那一半拍一次就存着（--web 重拍）；只改小程序时很快。
   网页里随滚动走的动画、随机数，假时钟推不动，先排掉。抽的点躲开两颗骰子（字和棱是骰子组的事），宠物身上的单算。 */
'use strict';
const fs = require('fs'), path = require('path'), process = require('process'), { argv, env } = process, SHOT = path.join(__dirname, '../../../../../scripts/dice-shot'), { bundle } = require(path.join(SHOT, 'bundle.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'));
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, has = k => argv.includes('--' + k), OUT = arg('out'), W = +arg('w', 390), H = +arg('h', 844), PAL = arg('pal', 'default'), still = has('reduced');
/* 每种结果一局：不带线索，加成只有三颗心。at 从分出高下那一刻数起 */
const CASES = {
  edge: { kind: 'mid', n: 13, at: [300, 640, 880, 1040, 1360, 1840] }, win: { kind: 'mid', n: 16, at: [240, 480, 640, 960, 1360, 1840] }, big: { kind: 'mid', n: 19, at: [160, 320, 480, 800, 1200, 1680] }, crit: { kind: 'mid', n: 20, at: [160, 400, 560, 720, 960, 1440, 2080] },
  near: { kind: 'mid', n: 12, at: [320, 640, 960, 1280, 1920] }, far: { kind: 'mid', n: 4, at: [240, 480, 800, 1120, 1600] }, one: { kind: 'mid', n: 1, at: [240, 480, 800, 1120, 1600] },
  lucky: { kind: 'mid', n: 2, luck: 3, at: [160, 400, 640, 880, 1120, 1520, 2080] }, full: { kind: 'mid', n: 4, luck: 5, at: [160, 400, 640, 880, 1120, 1520, 2080] },
  first: { kind: 'first', n: 11, at: [400, 1120, 1280, 1520, 2000] }, endwin: { kind: 'end', n: 20, at: [320, 560, 720, 960, 1440, 2160] }, endlose: { kind: 'end', n: 10, hp: 1, at: [400, 960, 1440, 2160] },
  zero: { kind: 'mid', n: 4, at: [16] }   // 还没开演：这时候的差是地面和骰子自己的，不算输赢的
};
const LOOKS = arg('look', 'stardust,paper,survival,cyber').split(','), names = arg('case', Object.keys(CASES).filter(k => k !== 'zero').join(',')).split(','), VT = `const ga=document.getAnimations.bind(document);document.getAnimations=()=>ga().filter(a=>a.timeline instanceof DocumentTimeline);${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);let sd=7;Math.random=()=>(sd=sd*48271%2147483647)/2147483647;window.__rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};`;
const site = path.join(arg('proto'), 'proto/run/site'), file = (l, c, t, s) => path.join(OUT, `${l}-${PAL}-${c}-${W}${still ? '-r' : ''}-${t}-${s}.png`), book = (l, c) => path.join(OUT, `${l}-${PAL}-${c}-${W}${still ? '-r' : ''}.json`);
/* 网页：真的走到分出高下，记下那一刻谁站在哪 */
async function web(b, look, name) {
  const q = CASES[name], { page, errors, close } = await openPage(b, { w: 1440, h: 1000, scale: 1, mounts: { '/': site } });
  try {
    await page.route(/\/run\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(site, 'run.js'), 'utf8').replace('p = new Float32Array(n * 3), r = Math.random', 'p = new Float32Array(n * 3), r = window.__rng(20 + s.L.k)').replace('1.5,26.);gl_Position', '1.5,13.);gl_Position') }));   // 尘和雪撒在同样的地方；最大 26 是按两倍屏写的，这里一倍屏拍，减半才是手机上看见的大小
    await page.addInitScript(VT); await page.goto(SITE + '/index.html'); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50 });
    const go = ms => page.evaluate(n => window.__vt.adv(n, 16), ms); await page.evaluate(() => { while (GAMES.length < 5) GAMES.push(GAMES[0]); }); await go(64); await page.addStyleTag({ content: '#ph{border-radius:0!important;-webkit-mask-image:none!important;mask-image:none!important}#ph .sb,#ph .cap{visibility:hidden!important}' });   // 圆角、电量、胶囊是手机自己的
    await page.evaluate(([q, look, pal, still, W, H]) => {
      if (still) document.querySelector('#ph').classList.add('reduced'); if (W !== 390) Object.assign(document.querySelector('#ph').style, { width: W + 'px', height: H + 'px' }); const D = DICE.open, P = WIN.play;
      DICE.open = o => { Object.assign(ST(), { hp: q.hp || 3, luck: q.luck || 0, sta: 5 }); o.bonus = q.kind === 'first' ? [] : Array.from({ length: q.hp || 3 }, () => ({ k: 'hp', n: 1 })); DICE.force = q.n; const r = D(o); DICE.force = q.n; window.__me = DICE.cur; return r; };
      WIN.play = c => { const X = c.X, m = X.toy.m.position, s = X.sc, r = c.rival.body.m.position, k = p => [Math.round(p.x * 1e4) / 1e4, Math.round((-130 - p.z) * 1e4) / 1e4];
        window.__at = { under: { c: STAGE.g3.u.dc.value.toArray().map(v => v * 255), a: STAGE.g3.u.da.value }, W: X.W(), H: X.H(), dz: -130 - X.ct[1], dx: X.ct[0], before: performance.now() - c.landed, die: [m.x, m.y, m.z + 130], rival: k(r), pet: [X.pos[0], -130 - X.pos[1]], opt: { kind: c.kind, ok: c.ok, n: c.n, total: c.total, need: c.need, crit: c.crit, lucky: c.lucky, luck: c.luck, again: false } };
        c.again = false; window.__t0 = performance.now(); const p = P(c); p.then(() => { window.__end = performance.now() - window.__t0; }); return p.then(() => new Promise(() => {})); };   // 演完停在那儿，不往下走
      RP.set(0, look, pal); RP.go(q.kind === 'first' ? 'start' : q.kind, '');
    }, [q, look, PAL, still, W, H]);
    if (q.kind === 'mid') { await go(1100); await page.evaluate(() => document.querySelector('#ph .dz-dot').click()); } else for (let i = 0; i < 80 && !(await page.evaluate(() => !!window.__me)); i++) await go(48);
    const until = async (f, w) => { for (let i = 0; i < 900; i++) { if (await page.evaluate(f)) return; await go(16); } throw new Error('没走到 ' + w); };
    await until(() => window.__me.st === 'wait', '能掷'); await page.evaluate(q => { DICE.force = q.n; window.__me.cast(); }, q); await until(() => window.__at, '分高下');
    const at = await page.evaluate(() => window.__at), ph = page.locator('#ph'), log = [], take = async f => { await page.evaluate(() => window.__vt.paint()); await ph.screenshot({ path: f }); }; let t = await page.evaluate(() => performance.now() - window.__t0);
    for (const k of q.at) { await go(k - t); t = k; await take(file(look, name, k, 'w')); log.push(await page.evaluate(() => { const m = window.__me, b = m.g3.petBox(), s = WIN.stage, a = m.die.at(), r = m.rival.at(), o = {}; Object.entries(s.U).forEach(([k, v]) => { if (typeof v.value === 'number') o[k] = v.value; }); Object.entries({ on: s.Pu.on, hers: s.Pu.hers, core: s.scr.core, veil: s.scr.veil, op: s.steps && s.steps.material.uniforms.op }).forEach(([k, v]) => { o[k] = v && v.value; }); return { die: a, foe: r, pet: b, z: s.z, act: m.a.state, U: o, solid: s.solid.value }; })); }
    await go(4200 - t); at.end = await page.evaluate(() => window.__end); await page.addStyleTag({ content: '.nodz .dz,.nodz .dz__dot{opacity:0!important;transition:none!important}' }); await page.evaluate(() => document.querySelector('#ph').classList.add('nodz')); await ph.screenshot({ path: file(look, name, 'bg', 'w') });
    fs.writeFileSync(book(look, name), JSON.stringify(Object.assign(at, { log, sky: await page.evaluate(() => getComputedStyle(document.querySelector('#ph .dz')).getPropertyValue('--sky')) }))); if (errors.length) console.log(look, name, '网页报错', errors[0]);
  } finally { await close(); }
}
let html = '';
async function mini(b, look, name) {
  const q = CASES[name], at = JSON.parse(fs.readFileSync(book(look, name))); html = html || `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:black}#p{position:relative;overflow:hidden}#w,canvas{position:absolute;inset:0;width:100%;height:100%}</style><div id="p"><div id="w"><canvas id="a"></canvas><canvas id="b"></canvas></div></div><script>${bundle(path.join(__dirname, 'frames-entry.js'), 'WINF')}</script>`;
  const { page, errors, close } = await openPage(b, { w: at.W, h: at.H, scale: 1, mounts: { '/page.html': html, '/pets': path.resolve(arg('pets')), '/out': path.resolve(OUT) } });
  try {
    await page.goto(SITE + '/page.html'); await page.evaluate(async ([o, w, bg]) => { const p = document.getElementById('p'); p.style.width = w.W + 'px'; p.style.height = w.H + 'px'; p.style.background = `url(${bg}) 0 0/100% 100%`; await new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = bg; }); window.M = await WINF.mount(o, w); }, [{ look, pal: PAL, pet: arg('pet', 'peng'), reduced: still }, at, `/out/${path.basename(file(look, name, 'bg', 'w'))}`]);
    const pos = []; for (const k of q.at) { const r = await page.evaluate(n => window.M.go(n), k); if (r.errs.length || r.gl) console.log(look, name, k, r.errs, r.gl); pos.push(r); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.locator('#p').screenshot({ path: file(look, name, k, 'm') });
      if (has('split')) for (const c of ['a', 'b']) { await page.evaluate(c => { document.getElementById(c).style.visibility = 'hidden'; }, c); await page.locator('#p').screenshot({ path: file(look, name, k, 'no-' + c) }); await page.evaluate(c => { document.getElementById(c).style.visibility = ''; }, c); } }
    if (errors.length) console.log(look, name, '小程序报错', errors[0]); return { at, pos };
  } finally { await close(); }
}
/* 抽点：横 9 竖 15 一格一点，每点取 9×9 的平均，地上取 29×29（碎石、水圈、砖缝是地面自己的，位置本来就对不齐）。躲开两颗骰子；宠物身子里的单算；其余按地平线分天和地 */
async function compare(b, look, name, r) {
  const q = CASES[name], { page, close } = await openPage(b, { w: 100, h: 100, scale: 1, mounts: { '/out': path.resolve(OUT), '/page.html': '<!doctype html><body>' } }), rows = [];
  try {
    await page.goto(SITE + '/page.html'); for (let i = 0; i < q.at.length; i++) {
      const k = q.at[i], L = r.at.log[i], P = r.pos[i]; rows.push(Object.assign({ look, name, t: k, z: L.z, act: L.act, U: [L.U, P.U, L.z, P.z, L.solid] }, await page.evaluate(async ([a, m, L, W, H, P]) => {
        const load = async s => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, W, H); return (cx, cy, r) => { const n = r * 2 + 1, d = x.getImageData(Math.round(cx) - r, Math.round(cy) - r, n, n).data, s = [0, 0, 0]; for (let j = 0; j < d.length; j += 4) for (let c = 0; c < 3; c++) s[c] += d[j + c] / n / n; return s.map(Math.round); }; };
        const A = await load(a), B = await load(m), out = { sky: [], gnd: [], pet: [] }, z = L.z, hz = 200 + (H - 350) * .1, near = (x, y, o) => o && Math.hypot(x - o.x, y - o.y) < o.r * z * 1.18 + 8, e = L.pet;
        const put = (k, x, y) => { const F = P.L, u = F.x + (x - F.x) / L.z * F.z, v = F.y + (y - F.y) / L.z * F.z - F.up, r = k === 'gnd' ? 14 : 4, p = A(x, y, r), m = B(u, v, r);/* 网页放开那一下会退到比整屏还小，小程序最小就是整屏：按各自的镜头找同一个地方 */ out[k].push([Math.round(x), Math.round(y), p, m, Math.max(...p.map((v, i) => Math.abs(v - m[i])))]); };
        for (let j = 0; j < 15; j++) for (let i = 0; i < 9; i++) { const x = (i + .5) * W / 9, y = 24 + j * (H - 48) / 14; if (near(x, y, L.die) || near(x, y, L.foe)) continue; if (Math.abs(x - e.x) < e.h * .62 && y > e.t - e.h * .3 && y < e.b + 14) continue; put(y < hz ? 'sky' : 'gnd', x, y); }
        for (const [u, v] of [[0, .3], [-.18, .35], [.18, .35], [0, .5], [-.15, .55], [.15, .55], [0, .7]]) { const x = e.x + u * e.h, y = e.b - v * e.h; if (!near(x, y, L.die) && !near(x, y, L.foe)) put('pet', x, y); }
        for (const [k, o] of [['mine', L.die], ['hers', L.foe]]) { out[k] = []; if (o) for (const [u, v] of [[-.6, 0], [.6, 0], [0, -.7], [0, .7]]) put(k, o.x + u * o.r, o.y + v * o.r); }
        return out;
      }, [`/out/${path.basename(file(look, name, k, 'w'))}`, `/out/${path.basename(file(look, name, k, 'm'))}`, L, r.at.W, r.at.H, P]), { off: [L.die.x - P.die.x, L.die.y - P.die.y, L.foe.x - P.foe.x, L.foe.y - P.foe.y, L.pet.b - P.pet.bottom, L.pet.t - P.pet.top].map(v => Math.round(v * 10) / 10) }));
    } return rows;
  } finally { await close(); }
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await launch(), jobs = LOOKS.flatMap(l => names.map(n => [l, n])), all = []; let bad = 0;
  const lane = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) try { if (has('web') || !fs.existsSync(book(...j))) await web(b, ...j); if (!has('only')) all.push(...await compare(b, ...j, await mini(b, ...j))); } catch (e) { bad++; console.log(...j, e.message.slice(0, 600)); } };
  await Promise.all(Array.from({ length: +env.LANES || 4 }, lane)); await b.close(); const mid = l => { const s = l.map(q => q[4]).sort((a, b) => a - b); return s.length ? `${s[s.length >> 1]}/${s[Math.floor(s.length * .9)]}/${s[s.length - 1]}` : '-'; };
  all.sort((a, b) => LOOKS.indexOf(a.look) - LOOKS.indexOf(b.look) || names.indexOf(a.name) - names.indexOf(b.name) || a.t - b.t); fs.writeFileSync(path.join(OUT, 'points.json'), JSON.stringify(all)); console.log('主题 例 毫秒 | 天 | 地 | 宠物 | 我的骰子 | 它的骰子（差几个色阶：中间/九成/最大）| 位置差');
  all.forEach(r => console.log([r.look, r.name, r.t].join(' ').padEnd(24), [r.sky, r.gnd, r.pet, r.mine, r.hers].map(l => mid(l).padEnd(11)).join(' '), r.off.join(','), r.act)); if (bad) process.exitCode = 1;
})();
