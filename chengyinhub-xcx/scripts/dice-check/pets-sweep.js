#!/usr/bin/env node
'use strict';
/* 五个宠物、小屏、少见的点数：整套看一遍（r4-b）。只看，不改组件。在 chengyinhub-xcx 下跑：
     node scripts/dice-check/pets-sweep.js land [--times 200] [--margin 16] [--lens clamp]
        骰子停下来、镜头推近以后，整颗在不在屏幕里。四种屏宽各掷 times 次。真的状态机、骰子、镜头，配假钟，不画。
        --margin：把 sim.js 里的留边临时换成这个数再掷（只在内存里换），用来找该改成多少
        --lens clamp：把 win.js 里镜头盯着的那个点临时往骰子那边挪，挪到骰子不出边为止，用来比另一种改法
     node scripts/dice-check/pets-sweep.js art  --sheets <pet-art 目录>      五个宠物的切图：脚底、头顶、左右碰没碰到格子边
     node scripts/dice-check/pets-sweep.js shots --sheets <pet-art 目录> [--proto <原型 site 目录>] --jobs <清单.json> --out <目录>
        真的 run-duel + run-open + run-ground，用 dice-shot 的假小程序跑；给了 proto 的条目同时截网页 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { fork } = require('node:child_process');
const PLAY = path.resolve(__dirname, '../../pages/playrun'), COMP = path.join(PLAY, 'components');
const SIZES = [[320, 568], [375, 667], [390, 844], [430, 932]], EDGE = "- R - 16 * q / o.cam.f";
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };

/* ---------- 落点 ---------- */
async function landOne({ W, H, times, margin, lens }) {
  const swap = (file, from, to) => { const f = path.join(COMP, file), Module = require('node:module'), src = fs.readFileSync(f, 'utf8'); if (src.split(from).length !== 2) throw new Error(`${file} 里找不到要换的那一句，代码变了：${from}`); const m = new Module(f, null); m.filename = f; m.paths = []; m.loaded = true; require.cache[f] = m; m._compile(src.replace(from, to), f); };
  if (margin !== undefined) swap('run-die/engine/sim.js', EDGE, `- R - ${+margin} * q / o.cam.f`);
  if (lens === 'clamp') swap('run-win/engine/win.js', 'L = { z, x: who.x,', 'fit = (x => { const q = z - 1; if (q < 1e-4) return x; const lo = (at0.r * z + 4 - at0.x) , hi = view.W - at0.r * z - 4 - at0.x; return clamp(x, at0.x - hi / q, at0.x - lo / q); }), L = { z, x: fit(who.x),');
  { const g = require(path.join(COMP, 'run-die/engine/glyph.js')), blank = { id: null, sub() {}, free() {} }; g.atlas = () => ({ tex: blank, left: 0, work() {} }); g.single = () => blank; }
  const { rig } = require(path.join(COMP, 'run-duel/test/rig.js')), { createServer } = require(path.join(COMP, 'run-duel/demo.js')), { VX, qv } = require(path.join(COMP, 'run-die/engine/geom.js')), { seed } = require(path.join(COMP, 'run-die/test/help.js'));
  seed(20261223 + W);
  const rows = [];
  for (let i = 0; i < times; i++) {
    const kind = ['mid', 'end', 'first'][i % 3], n = 1 + i % 20, luck = [0, 1, 3, 5][Math.floor(i / 3) % 4], hp = 1 + i % 5, v = createServer({ kind, dice: [n], stat: { hp, sta: 5, luck }, deeds: [[], [1], [1, 2], [1, 2, 4]][i % 4], sideDone: i % 2 === 0, clue: i % 5 !== 0 });
    const x = rig({ kind, run: v.state(), W, H, look: ['stardust', 'paper', 'survival', 'cyber'][i % 4], frame: 16, net: (t, p) => ({ ms: 150, run: v.act(t, p) }) });
    await x.until('wait'); x.s.flow.cast(i % 4 ? [Math.random() * 3.2 - 1.6, -Math.random() * 3] : undefined); await x.until(['sum', 'show']);
    /* 骰子十二个角在屏幕上最外面到哪；镜头推近是整块画布绕一个点放大，再往上挪 */
    const rect = zoom => { const B = x.s.die.body, V = x.s.scene.view, m = zoom && /origin:([-\d.]+)px ([-\d.]+)px;transform:translateY\(([-\d.]+)px\) scale\(([\d.]+)\)/.exec(x.view.lens || ''), ps = VX.map(q => { const r = qv(B.q, q), p = V.proj(B.p[0] + r[0] * B.R, B.p[1] + r[1] * B.R, B.p[2] + r[2] * B.R); return m ? { x: +m[1] + (p.x - m[1]) * m[4], y: +m[2] + (p.y - m[2]) * m[4] + +m[3] } : p; }); return { l: Math.min(...ps.map(p => p.x)), r: Math.max(...ps.map(p => p.x)), b: Math.max(...ps.map(p => p.y)), z: m ? +m[4] : 1 }; };
    const still = rect(false), at = x.s.die.at(); let over = { l: -99, r: -99, b: -999 }, zAt = 1, long = 0, big = 1;
    for (let t = 0; t < 6000 && !/^(ask|done)$/.test(x.s.flow.st); t += 16) { await x.go(16); const q = rect(true), l = -q.l, r = q.r - W, b = q.b - H; if (Math.max(l, r) > Math.max(over.l, over.r)) zAt = q.z; big = Math.max(big, q.z); if (Math.max(l, r, b) > 0.5) long += 16; over = { l: Math.max(over.l, l), r: Math.max(over.r, r), b: Math.max(over.b, b) }; }
    const d = x.s.flow.cur || {}; rows.push({ i, kind, n, luck, ok: d.ok, x: at.x, y: at.y, r: at.r, still, over, z: zAt, big, long, rx: x.s.rival.at().x }); x.free();
  }
  return { W, H, rows };
}
async function land() {
  const times = +opt('times', 200), margin = opt('margin'), lens = opt('lens'), all = {};
  const run = o => new Promise((res, rej) => { const c = fork(__filename, ['land-child'], { env: { ...process.env, SWEEP: JSON.stringify({ ...o, times, margin, lens }) } }); let got = null; c.on('message', m => { got = m; }); c.on('exit', code => (got ? res(got) : rej(new Error('子进程退出 ' + code)))); });
  await Promise.all(SIZES.map(async ([W, H]) => { all[W] = await run({ W, H }); }));
  const out = {};
  SIZES.forEach(([W]) => {
    const R = all[W].rows, cut = R.filter(q => Math.max(q.over.l, q.over.r) > 0.5), max = (a, f) => a.reduce((m, q) => Math.max(m, f(q)), 0);
    out[W] = { 掷: R.length, 切掉: cut.length, 右边: cut.filter(q => q.over.r > 0.5).length, 左边: cut.filter(q => q.over.l > 0.5).length, 下边: R.filter(q => q.over.b > 0.5).length, 最多切: +max(cut, q => Math.max(q.over.l, q.over.r)).toFixed(1), 落定那一刻就出边: R.filter(q => q.still.l < 0 || q.still.r > W).length, 最久切多少毫秒: max(cut, q => q.long), 离边最近: +Math.min(...R.map(q => Math.min(q.still.l, W - q.still.r))).toFixed(1), 最大推近: +max(R, q => q.big).toFixed(3) };
  });
  console.table(out); const f = opt('json'); if (f) fs.writeFileSync(f, JSON.stringify({ margin, lens, out, rows: all }));
}

/* ---------- 真的组件放进浏览器 ---------- */
const CLUE = '录音机底下压着半张船票，日期是十一年前的今天。';
/* 临时搭一个外壳：run-duel 上面盖 run-open，照两份 HOOK.md 接。样例服务器用 run-duel/demo.js 的，200 毫秒回一次 */
function hostDir(sheets, proto) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pets-sweep-')), rel = f => { const r = path.relative(d, path.join(COMP, f)); return r.startsWith('.') ? r : './' + r; }, put = (n, t) => fs.writeFileSync(path.join(d, n), t);
  fs.mkdirSync(path.join(d, 'pets')); fs.readdirSync(sheets).forEach(p => { fs.mkdirSync(path.join(d, 'pets', p)); fs.readdirSync(path.join(sheets, p)).forEach(f => fs.symlinkSync(path.resolve(sheets, p, f), path.join(d, 'pets', p, f.replace('.webp', '@stage.webp')))); });
  /* 切图分支里没有 talk、walk：阿蓬的拿网页那一份补上，另外四个没有，照组件自己的退路走（换成 idle） */
  if (proto) ['talk', 'walk'].forEach(k => { const f = path.join(d, 'pets/peng', k + '@stage.webp'), w = path.join(proto, 'pet', k + '.webp'); if (!fs.existsSync(f) && fs.existsSync(w)) fs.symlinkSync(w, f); });
  put('index.json', JSON.stringify({ component: true, usingComponents: { 'run-duel': rel('run-duel/index'), 'run-open': rel('run-open/index') } }));
  put('index.wxml', `<run-duel id="duel" show="{{on}}" look="{{look}}" pal="{{pal}}" pet="{{pet}}" reduced="{{reduced}}" run="{{run}}" result="{{result}}" data="{{duel}}" bind:act="onAct" bind:done="onDone" />
<run-open id="open" show="{{after}}" look="{{look}}" pal="{{pal}}" pet="{{pet}}" reduced="{{reduced}}" run="{{run}}" data="{{step}}" geo="{{geo}}" bind:cue="onCue" />`);
  put('index.js', `const { createServer } = require('${rel('run-duel/demo.js')}');
Component({ properties: { look: String, pal: String, pet: String, reduced: Boolean, job: Object }, data: { on: false, after: false, step: { step: 'after' }, geo: null, run: null, result: null, duel: null },
  lifetimes: { attached() { const j = this.data.job; this._v = createServer(Object.assign({}, j.c, { pet: this.data.pet })); this._say = j.say; const run = this._fix(this._v.state()); this.setData({ run, duel: { kind: j.c.kind, icons: j.icons || {} } }, () => this.setData({ on: true })); } },
  methods: { _fix(r) { if (this._say) { r.say.start = r.say.mid = r.say.end = this._say; } if (this.data.job.clue) r.clue = r.clue && this.data.job.clue; return r; }, onAct(e) { const r = this._fix(this._v.act(e.detail.type, e.detail.payload)); setTimeout(() => this.setData({ result: r, run: r }), 200); },
    onDone(e) { if (e.detail.kind !== 'first') return; this.setData({ geo: this.selectComponent('#duel').geo(), after: true }); }, onCue(e) { const d = e.detail; this.selectComponent('#duel').cue(d.who, d.do, d.args); } } });`);
  put('demo.js', `const { PET_BASE } = require('${path.relative(d, path.join(PLAY, 'skins/assets-manifest.js'))}');
const s = { component: true, props: null, assets: {} }; s.assets[PET_BASE] = './pets/'; module.exports = { scenes: { duel: s } };`);
  return d;
}
/* 不截图的时候不真的画立体的那块，快很多；开头那一小段要画，骰子脚下的光要读一次画面 */
function lazy() { [window.WebGLRenderingContext, window.WebGL2RenderingContext].forEach(G => G && ['drawArrays', 'drawElements'].forEach(k => { const f = G.prototype[k]; G.prototype[k] = function (...a) { if (!window.__skip) f.apply(this, a); }; })); const ga = document.getAnimations; document.getAnimations = function () { return ga.call(this).filter(a => a.timeline === document.timeline); }; let s = 7; Math.random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; }
/* 网页里跑：两边同一套说法。st() 现在到哪了；look() 量这一刻各样东西在哪 */
function helper() {
  const phone = document.getElementById('phone') || document.getElementById('ph'), web = phone.id === 'ph', box = () => phone.getBoundingClientRect(), z = () => box().width / (web ? 390 : box().width);
  const rect = e => { const r = e.getBoundingClientRect(), b = box(), k = z(); return { l: (r.left - b.left) / k, t: (r.top - b.top) / k, r: (r.right - b.left) / k, b: (r.bottom - b.top) / k }; }, all = q => [...phone.querySelectorAll(q)], seen = e => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const self = n => { const e = [...document.querySelectorAll('wx-host')].find(q => q.inst && q.inst.def.name.includes(n)); return e && e.inst.self; }, duel = () => (web ? DICE.cur : self('run-duel/')._s), marks = {}, v = web ? window.__vt : null, vt = () => v || window.SHOT.vt;
  const st = () => { if (web) { const d = DICE.cur; return !d ? 'gone' : d.st; } const s = duel(); return s ? s.flow.st : 'gone'; };
  const note = () => { const t = vt().now(), s = st(); if (marks[s] === undefined) marks[s] = t; if (web) { const d = DICE.cur; if (d && d.landed && marks.land === undefined) marks.land = d.landed; if (d && d.landed && marks.verdict === undefined && /show|done/.test(s)) marks.verdict = t; } else { if (s === 'sum' && marks.land === undefined) marks.land = t; if (s === 'show' && marks.verdict === undefined) marks.verdict = t; } if (marks.paper === undefined && all('.dz__paper,.ro__paper').some(seen)) marks.paper = t; if (marks.ready === undefined && all('.dz__clue,.ro__btn').some(seen)) marks.ready = t; };
  const SW = window.SW = {
    marks, st,
    async go(ms, step) { for (let t = 0; t < ms; t += step || 16) { await vt().adv(Math.min(step || 16, ms - t), 16); note(); } },
    async until(k, max) { note(); for (let t = 0; t < (max || 25000) && marks[k] === undefined; t += 16) await SW.go(16); if (marks[k] === undefined) throw new Error('没等到 ' + k + '，停在 ' + st()); },
    async at(k, ms) { await SW.until(k); const left = marks[k] + ms - vt().now(); if (left > 0) await SW.go(left); },
    cast(a) { if (web) DICE.cur.cast(a); else duel().flow.cast(a); },
    keep() { if (!web) self('run-duel/')._leave = () => {}; },
    actor() { if (web) { const a = DICE.cur && DICE.cur.a; return a ? { name: a.state, fix: a.fix } : null; } const g = self('run-ground/'), s = g && g._s && g._s.actor.state; return s && { name: s.name, frame: s.frame, flip: s.flip, prev: s.prev, mix: s.mix }; },
    look() {
      const d = duel(), o = { st: st(), t: vt().now() - (marks.land || 0), actor: SW.actor() }; if (!d) return o; const one = q => all(q).filter(seen).map(rect), at = q => q && q.at && q.at();
      if (web) { const b = d.g3.petBox(); o.pet = { x: b.x, top: b.t, bottom: b.b, w: b.w, h: b.h }; o.die = at(d.die); o.rival = at(d.rival); } else { o.pet = d.pet.box(); o.die = at(d.die); o.rival = at(d.rival); o.lens = self('run-duel/').data.lens; }
      o.bub = one(web ? '.pm__bub:not(.off)' : '.dz__bub:not(.off)')[0]; o.tip = web ? null : one('.dz__bub:not(.off) .dz__tip')[0]; o.text = web ? '' : (self('run-duel/').data.bubLines || ''); o.font = o.bub ? parseFloat(getComputedStyle(all(web ? '.pm__bub' : '.dz__bub')[0]).fontSize) : 0;
      o.row = one('.dz__b:not(.used)'); o.star = one('.dz__star2')[0]; o.quit = one('.dz__quit')[0]; o.lead = one(web ? '.dz__lead i' : '.dz__ch'); o.paper = one('.dz__paper,.ro__paper')[0]; o.btn = one('.ro__btn,.dz__btn.pri:not(.dz__star2)')[0]; return o;
    }
  };
}
/* 一条：{id, pet, look, pal, W, H, c:{kind, dice, stat, deeds…}, say, clue, reduced, cast, shots:[[从哪一刻起, 多少毫秒, 名字]], film:{from, ms, to?, only:'mix'}, web:true} */
async function runJob(browser, html, job, o) {
  const { openPage, SITE } = require('../dice-shot/browser.js'), out = o.out, W = job.W || 390, H = job.H || 844, sides = [];
  const film = async (page, tag, res) => {
    const f = job.film; if (!f) return; await page.evaluate(k => window.SW.until(k), f.from); const n = Math.ceil(f.ms / 40); res.film = [];
    for (let i = 0; i < n; i++) { await page.evaluate(() => { window.__skip = true; return window.SW.go(40, 40); }); const l = await page.evaluate(() => { const a = window.SW.look(); return { t: Math.round(a.t), st: a.st, a: a.actor, pet: a.pet }; }); if (l.st === 'gone' || !l.pet) break; if (f.shot && (!f.when || (l.t >= f.when[0] && l.t <= f.when[1])) && (f.every || (l.a && l.a.prev))) { const b = l.pet, p = await page.evaluate(() => { const r = (document.getElementById('phone') || document.getElementById('ph')).getBoundingClientRect(); return [r.left, r.top]; }), h = b.h * 1.45; l.file = `${job.id}${tag}-f${String(l.t).padStart(5, '0')}.png`; await page.screenshot({ path: path.join(out, l.file), clip: { x: Math.max(0, p[0] + b.x - h / 2), y: Math.max(0, p[1] + b.bottom - h * 0.92), width: h, height: h } }); } res.film.push(l); }
  };
  const play = async (page, tag, res, sel) => {
    await page.evaluate(() => { window.__skip = false; return window.SW.until('wait'); }); await page.evaluate(() => { window.SW.keep(); return window.SW.go(320); });
    let thrown = false; const toss = async () => { if (!thrown) { thrown = true; await page.evaluate(a => { window.__skip = true; window.SW.cast(a); }, job.cast || [0.12, -1.3]); } };
    if (job.film && job.film.from === 'wait') await film(page, tag, res);
    for (const [from, ms, name] of job.shots || []) { if (from !== 'wait') await toss(); await page.evaluate(async ([k, m]) => { window.__skip = true; await window.SW.at(k, m - 48); window.__skip = false; await window.SW.go(48); }, [from, ms]); const l = await page.evaluate(() => window.SW.look()); l.name = name; l.file = `${job.id}${tag}-${name}.png`; res.looks.push(l); await page.locator(sel).screenshot({ path: path.join(out, l.file) }); }
    if (job.film && job.film.from !== 'wait') { await toss(); await film(page, tag, res); }
    res.marks = await page.evaluate(() => window.SW.marks);
  };
  let icons = job.icons;
  if (job.web && o.proto) {
    const res = { side: 'web', looks: [] }, { page, errors, close } = await openPage(browser, { w: 1440, h: 1000, scale: 1, mounts: { '/': o.proto } }); sides.push(res);
    try {
      await page.addInitScript(`${fs.readFileSync(path.join(__dirname, '../dice-shot/vtime.js'), 'utf8')};window.__vt=makeVTime(true);(${lazy})();`); await page.goto(`${SITE}/index.html`); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 30000 });
      await page.evaluate(() => { window.__skip = true; while (GAMES.length < 5) GAMES.push(GAMES[0]); return window.__vt.adv(64); }); errors.length = 0; await page.evaluate(`(${helper})()`);
      icons = await page.evaluate(async ([j, clue]) => { // 同一组数：不走故事，直接照样例服务器那一份打开
        const c = j.c, go = ms => window.__vt.adv(ms, 32); RUNS['*'].clue = c.kind === 'first' && c.clue === false ? '' : (j.clue || clue); RUNS['*'].say = j.say || RUNS['*'].say; window.RP.set(0, j.look, j.pal || 'default'); const n0 = c.dice[0]; let pics = null;
        if (c.kind === 'first') { window.RP.go('start', String(n0)); await go(100); } else {
          window.RP.go('mid', ''); await go(700); window.__skip = false; Object.assign(ST(), c.stat); const deeds = LEGS.of ? S.stops.slice(0, 3).map(s => LEGS.of(s)).map(l => (l.o ? PLAY3.pic('o', l.o) : PLAY3.pic('p', l.part))) : [], letter = PLAY3.pic('c', 'letter'); pics = { deed: {}, clue: letter, side: letter }; (c.deeds || []).forEach((k, i) => { pics.deed[k] = deeds[i % 3]; });
          const b = Array.from({ length: c.stat.hp }, () => ({ k: 'hp', n: 1 })).concat((c.deeds || []).map(k => ({ k: 'pic', n: 1, src: pics.deed[k] }))); if (c.kind === 'mid' && c.clue !== false) b.push({ k: 'clue', n: 2, src: letter }); if (c.kind === 'end' && c.sideDone) b.push({ k: 'side', n: 2, src: letter });
          DICE.force = n0; DICE.open({ need: c.kind === 'end' ? 22 : 16, end: c.kind === 'end' ? 1 : 0, say: j.say || (c.kind === 'end' ? '最后一次，我陪你掷。' : '那边好像有东西，要不要看看？'), sayEnd: j.say || '最后一次，我陪你掷。', bonus: b });
        } return pics;
      }, [job, CLUE]) || icons;
      await play(page, '-网页', res, '#ph'); res.errors = errors.slice(0, 3);
    } catch (e) { res.fail = e.message.split('\n')[0]; } await close();
  }
  if (icons) { delete icons.clue; }
  const res = { side: 'xcx', looks: [] }, { page, errors, lost, close } = await openPage(browser, { w: W, h: H, scale: 1, mounts: { '/page.html': html, '/fs': '/' } }); sides.push(res);
  try {
    await page.addInitScript(`(${lazy})()`); await page.goto(`${SITE}/page.html`); await page.evaluate(`(${helper})()`);
    await page.evaluate(([j, W2, H2, ic]) => { window.JOB = { c: j.c, say: j.say, clue: j.clue, icons: ic || {} }; const was = window.SCENES; window.SCENES = d => { const s = was(d); s.duel.props = { job: window.JOB }; return s; }; return window.SHOT.open({ scene: 'duel', look: j.look, pal: j.pal || 'default', pet: j.pet || 'peng', reduced: !!j.reduced, force: j.reduced ? ['reduced'] : [], w: W2, h: H2 }); }, [job, W, H, icons]);
    await play(page, '', res, '#phone'); const rep = await page.evaluate(() => window.SHOT.report()); res.errors = [...new Set([...errors, ...rep.errors])].slice(0, 5); res.lost = [...lost].map(u => u.split('/').slice(-2).join('/'));
  } catch (e) { res.fail = e.message.split('\n')[0]; } await close();
  return { ...job, W, H, sides };
}
async function shots() {
  const { launch } = require('../dice-shot/browser.js'), { buildPage } = require('../dice-shot/page.js'), sheets = path.resolve(opt('sheets')), out = path.resolve(opt('out', 'pets-sweep-out')), proto = opt('proto') && path.resolve(opt('proto')), list = JSON.parse(fs.readFileSync(opt('jobs'), 'utf8')), done = [];
  fs.mkdirSync(out, { recursive: true }); const dir = hostDir(sheets, proto), { html, problems } = buildPage(dir, true), browser = await launch(); if (problems.length) console.log('样式留意：' + problems.join('；'));
  const one = async () => { for (let j = list.shift(); j; j = list.shift()) { const t = Date.now(), r = await runJob(browser, html, j, { out, proto }); done.push(r); fs.writeFileSync(path.join(out, j.id + '.json'), JSON.stringify(r, null, 1)); console.log(j.id, Math.round((Date.now() - t) / 100) / 10 + 's', r.sides.map(s => s.side + (s.fail ? ' 失败：' + s.fail : ' ' + s.looks.length + ' 张') + (s.errors && s.errors.length ? ' 报错：' + s.errors.join('；').slice(0, 300) : '')).join(' | ')); if (r.sides.some(s => s.fail)) process.exitCode = 1; } };
  await Promise.all(Array.from({ length: +opt('par', 3) }, one)); await browser.close(); fs.rmSync(dir, { recursive: true });
}

const cmd = process.argv[2];
if (cmd === 'land-child') landOne(JSON.parse(process.env.SWEEP)).then(r => process.send(r, () => process.exit(0)), e => { console.error(e); process.exit(1); });
else if (cmd === 'land') land().catch(e => { console.error(e); process.exit(1); });
else if (cmd === 'shots') shots().catch(e => { console.error(e); process.exit(1); });
