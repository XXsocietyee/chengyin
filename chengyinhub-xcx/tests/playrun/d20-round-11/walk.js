'use strict';
/* global T, SCENE, DEMO, window, document, getComputedStyle */
// 真的 run-stage 上把每一颗、每种情形走一遍，边走边量，边截图。
// node tests/playrun/d20-round-11/walk.js --pets <宠物图目录，下面是 peng/idle.webp> --out <目录> [--look a,b] [--at start,mid,end] [--case 补一点,认输] [--size 390x844] [--reduced] [--big 1.3] [--noshot]
// 出 <out>/<外观>-<哪颗>-<情形>-<时刻>.jpg 和 <out>/<外观>.json。每条都要：100 毫秒内动起来、停得下来、往下走了、互相不叠、不贴边、加起来等于服务器给的
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'); void chromium;
const X = path.resolve(__dirname, '../../..'), SHOT = path.join(X, 'scripts/dice-shot'), { buildPage } = require(path.join(SHOT, 'page.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, on = (k) => process.argv.includes('--' + k);
const LOOKS = arg('look', 'stardust,paper,survival,cyber').split(','), AT = arg('at', 'start,mid,end').split(','), ONLY = arg('case', ''), OUT = path.resolve(arg('out', '/tmp/walk')), PETS = arg('pets', ''), [W, H] = arg('size', '390x844').split('x').map(Number), BIG = arg('big', '');
const P = { hp: 3, sta: 6, luck: 3 };
/** dice 按 mid 写，end 另写一份；do 是每次问起时按什么 */
const CASES = {
  掷过: { mid: [14], end: [19], start: [15] }, 没过: { start: [4] }, 掷出20: { mid: [20], end: [20], start: [20] }, 掷出1: { mid: [1], end: [1], start: [1], points: { hp: 3, sta: 6, luck: 0 }, do: ['认了'] },
  加值: { mid: [12], end: [18], mods: true }, 优势: { mid: [6, 15], end: [8, 19], mode: 'advantage' }, 劣势: { mid: [19, 5], end: [19, 6], mode: 'disadvantage', do: ['认了'] },
  再掷: { mid: [5, 15], end: [6, 19], do: ['再掷'] }, 摇球: { mid: [5, 5, 15], end: [6, 6, 19], points: { hp: 3, sta: 1, luck: 3 }, do: ['再掷', '摇球', '再掷'] },
  补一点: { mid: [10], end: [18], do: ['补'] }, 连补: { mid: [8], end: [16], do: ['补', '补', '补'] }, 认输: { mid: [5], end: [6], do: ['认了'] },
  断网: { mid: [14], end: [19], start: [15], net: 'down' }, 丢回执: { mid: [14], end: [19], start: [15], net: 'lost' }, 切后台: { mid: [14], end: [19], start: [15], hide: true }, 返回: { mid: [5], end: [6], back: true, do: ['认了'] },
};
const PRE = `const ga=document.getAnimations.bind(document);document.getAnimations=()=>ga().filter(a=>a.timeline instanceof DocumentTimeline);let sd=7;Math.random=()=>(sd=sd*48271%2147483647)/2147483647;`;

/* 页面里跑的：开一局、往前走、量 */
const kit = () => {
  const T = window.T = {}, vt = () => SHOT.vt;
  T.open = async (c, look, o) => {
    await SHOT.open({ scene: '台', look, pal: 'default', pet: 'peng', reduced: o.reduced, w: o.W, h: o.H, force: ['pet'] });
    T.sv = DEMO.createServer(c); T.h = window.HOST; T.s = T.h.stage(); T.s.start({ send: T.sv.send, topicId: 4, taleDone: true, passport: false });
  };
  T.d = () => T.s && T.s.selectComponent('#run-duel'); T.f = () => { const d = T.d(); return d && d._s ? d._s : null; };
  T.st = () => { const f = T.f(), v = T.s._v || {}; return { scene: v.scene, step: v.step || '', st: f ? f.flow.st : '', run: T.sv.full(), still: !!v.still, notice: v.notice && v.notice.text || '', parts: (v.parts || []).map((p) => p.name) }; };
  /* 软件渲染慢：平时隔 160 毫秒才真画一格，截图前再画最新的 */
  const calm = () => { const f = T.f(), S = f && f.scene; if (!S || S.__calm) return; const draw = S.draw; let last = -1; S.__calm = draw; S.draw = function () { if (!T.now && S.t - last < 0.16) return; last = S.t; draw.apply(S, arguments); }; };
  T.go = async (ms) => { for (let t = 0; t < ms; t += 64) { calm(); await vt().adv(Math.min(64, ms - t), 16); } };
  T.until = async (src, max) => { const f = new Function('s', 'k', 'return (' + src + ')(s)'); let t = 0; for (; t < max; t += 64) { const s = T.st(); if (f(s)) return [t, s]; await T.go(64); } return [-1, T.st()]; };
  T.draw = async () => { T.now = true; await vt().adv(16, 16); T.now = false; };
  const vis = (e) => { let o = 1; for (let q = e; q && q.id !== 'phone'; q = q.parentElement) { const s = getComputedStyle(q); o *= +s.opacity; if (s.visibility === 'hidden' || s.display === 'none') return 0; } return o; };
  /* 屏上看得见的几样各在哪。返回互相叠的、贴边的 */
  T.look = () => {
    const base = document.getElementById('phone').getBoundingClientRect(), W = base.width, H = base.height, L = [], q = (n, sel) => document.querySelectorAll('#phone ' + sel).forEach((e, i) => { const r = e.getBoundingClientRect(); if (r.width > 2 && r.height > 2 && vis(e) > 0.5) L.push({ n: n + i, k: n, x: r.left - base.left, y: r.top - base.top, r: r.right - base.left, b: r.bottom - base.top, cut: e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible' }); });
    q('原因', '.dz__wy'); q('气泡', '.dz__bub'); q('再掷', '.dz__star2'); q('钮', '.dz__quit'); q('加值', '.dz__b:not(.used)'); q('大字', '.dz__bigw'); q('大字下', '.dz__bign'); q('提示', '.dz__guide'); q('条', '.rs__note');
    const bad = [], f = T.f();
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], w = Math.min(a.r, b.r) - Math.max(a.x, b.x), h = Math.min(a.b, b.b) - Math.max(a.y, b.y); if (w > 1.5 && h > (/提示/.test(a.n + b.n) ? 26 : 1.5)   /* 提示和加值的框带着留白，字离得远 */) bad.push(`${a.n}叠${b.n} ${Math.round(w)}×${Math.round(h)}`); }
    L.forEach((a) => { if (!/^大字/.test(a.k) && (a.x < 10.5 || a.r > W - 10.5 || a.b > H + 0.5 || a.y < 0)) bad.push(`${a.n}贴边 ${Math.round(a.x)},${Math.round(W - a.r)},${Math.round(a.y)},${Math.round(H - a.b)}`); if (['再掷', '钮'].includes(a.k) && (a.r - a.x < 43.5 || a.b - a.y < 43.5)) bad.push(`${a.n}太小`); });
    if (f) { const p = f.pet.box && f.pet.box(), d = f.die.at(); if (/^(sum|show|ask|wait)$/.test(f.flow.st)) { if (p) { const hit = (c) => { const x = Math.max(p.l === undefined ? p.x - p.w / 2 : p.l, Math.min(c.x, p.l === undefined ? p.x + p.w / 2 : p.l + p.w)), y = Math.max(p.t, Math.min(c.y, p.b)); return c.r - Math.hypot(c.x - x, c.y - y); }; const v = hit(d); if (v > 6) bad.push(`宠物碰骰子 ${Math.round(v)}`); }
      L.filter((a) => a.k === '气泡' || a.k === '原因' || a.k === '再掷').forEach((a) => { const x = Math.max(a.x, Math.min(d.x, a.r)), y = Math.max(a.y, Math.min(d.y, a.b)), v = d.r - Math.hypot(d.x - x, d.y - y); if (v > 6) bad.push(`${a.n}压骰子 ${Math.round(v)}`); }); if (d.x - d.r < 11 || d.x + d.r > W - 11) bad.push('骰子贴边 ' + Math.round(d.x - d.r) + ',' + Math.round(W - d.x - d.r)); } }
    return bad;
  };
  T.boxes = () => { const f = T.f(); return f && { pet: f.pet.box(), die: f.die.at(), foe: f.rival.at() }; };
  T.duel = (m) => T.d()[m](); T.page = (n, p) => T.s.tell(n, p); T.life = (k) => { [T.s, T.d()].forEach((c) => { if (!c) return; const f = c.__inst ? c.__inst.def.page[k] : null; (f || []).forEach((g) => g.call(c)); }); };
  T.heal = () => { const b = T.s.selectComponent('#run-ball'); b.triggerEvent('act', { type: 'heal', payload: { what: 'sta', seq: (T.s._s.run.heals || {}).sta || 0, ball: 1 } }); };
};

async function walk(page, look, at, name) {
  const c = CASES[name], dice = c[at], log = { look, at, name, bad: [], ms: 0 }, shot = async (k) => { if (on('noshot')) return; await page.evaluate(async () => { await T.draw(); await SHOT.run(0); }); await page.locator('#phone').screenshot({ path: path.join(OUT, `${look}-${at}-${name}-${k}.jpg`), type: 'jpeg', quality: 86 }); };
  const ev = (f, a) => page.evaluate(f, a), st = () => ev(() => T.st()), go = async (ms) => { log.ms += ms; await ev((n) => T.go(n), ms); }, bad = (t) => { if (!log.bad.includes(t)) log.bad.push(t); }, look1 = async (k) => (await ev(() => T.look())).forEach((t) => bad(k + '：' + t));
  const until = async (f, why, max = 30000) => { const [t, s] = await ev(([q, m]) => T.until(q, m), [f.toString().replace('SCENE', JSON.stringify(at === 'start' ? 'open' : 'duel')), max]); if (t >= 0) { log.ms += t; return s; } throw new Error(`等不到${why}：${s.scene}/${s.step} ${s.st} ${s.notice}`); };
  await ev(([cc, l, o]) => T.open(cc, l, o), [{ at, dice, points: c.points || P, mods: !!c.mods, mode: c.mode }, look, { W, H, reduced: on('reduced') }]); await go(400);
  if (at !== 'start') { await until((s) => s.scene === 'story', '故事'); await ev((k) => T.page('open-roll', { kind: k, from: null }), at); }
  const cast = async (n) => {
    await until((s) => s.st === 'wait', '轮到你'); await go(700); await look1('掷之前'); if (!n) await shot('1掷之前');
    if (c.net && !n) await ev((k) => { T.sv.net = k; }, c.net);
    const a = await ev(() => T.boxes()); await ev(() => T.duel('onCast')); await go(96); const b = await ev(() => T.boxes()), mv = Math.hypot(a.die.x - b.die.x, a.die.y - b.die.y); if (!(mv > 2 || Math.abs(a.die.r - b.die.r) > 1)) bad(`100 毫秒没动 ${mv.toFixed(1)}`);
    await go(500); if (!n) await shot('2滚着');
    if (c.net && !n) { await go(2500); await look1('断网'); await ev(() => { T.sv.net = ''; }); }
    if (c.hide && !n) { await ev(() => T.life('hide')); await go(4000); await ev(() => T.life('show')); }
    if (c.back && !n) { const r = await st(); if (r.st !== 'net' && r.st !== 'roll') bad('返回时已经停了'); await ev(() => T.page('back')); await until((s) => s.scene === 'story', '返回落到故事'); await go(300); const s = await st(); if (s.scene !== 'story') bad('返回以后自己又弹'); await shot('3返回'); await ev((k) => T.page('open-roll', { kind: k, from: null }), at); return; }
    await until((s) => /^(sum|show|ask|done)$/.test(s.st) || s.scene !== SCENE, '停稳', 45000); await go(200); await look1('停稳'); if (!n) await shot('3停稳');
  };
  const over = async (k, won) => {   // 赢输大字出来
    const s = await until(won ? (q) => q.st === 'show' || q.scene === 'story' || q.step === 'leave' : (q) => /^(show|ask|done)$/.test(q.st) || q.scene === 'story' || q.step === 'leave' || q.step === 'after', '输赢'); if (s.st === 'show') { await go(900); await look1('输赢'); await shot(k); const f = await ev(() => { const x = T.f(); return x && { shown: x.flow.shown, total: x.flow.cur && x.flow.cur.total, fum: !!(x.flow.cur && x.flow.cur.fumble) }; }); if (f && !f.fum && f.shown !== f.total) bad(`加起来 ${f.shown} 不等于 ${f.total}`); }
  };
  await cast(0); if (!c.back) await over('4输赢');
  let i = 0; const todo = at === 'start' ? [] : (c.do || []).slice();
  while (todo.length) {
    const s = await until((q) => q.st === 'ask' || q.scene === 'story' || q.scene === 'ending' || q.scene === 'read', '问你'); if (s.st !== 'ask') { if (todo.length) bad('没问完就走了：' + todo.join()); break; }
    await go(1500); await look1('问你'); if (!i) await shot('5问你'); await go(3200); await look1('它走近了'); const act = todo.shift(); i += 1;
    if (act === '认了') await ev(() => T.duel('onAccept')); if (act === '再掷') { await ev(() => T.duel('onAgain')); await cast(i); await over('6再掷完'); }
    if (act === '补') { const n = (await st()).run[at].nudges; await ev(() => { T.duel('onNudge'); T.duel('onNudge'); }); await until(at === 'mid' ? `(q) => q.run.mid.nudges > ${n}` : `(q) => q.run.end.nudges > ${n}`, '补上'); if ((await st()).run[at].nudges !== n + 1) bad('点两下扣了两次'); await go(160); await look1('补着'); if (i === 1) await shot('6补上'); if (!todo.length) await over('7补够了', true); else await go(600); }
    if (act === '摇球') { await ev(() => T.duel('onAgain')); await until((q) => q.parts.includes('run-ball'), '恢复球'); await go(900); await shot('6恢复球'); for (let k = 0; k < 6 && (await st()).run.zero.includes('sta'); k += 1) { await ev(() => T.heal()); await go(400); } await until((q) => q.scene === 'duel' && q.st === 'ask', '补完回掷骰', 20000); await go(300); await look1('补完'); await shot('7补完'); }
  }
  const end = await until({ start: (s) => s.step === 'after' || s.scene === 'points', mid: (s) => s.scene === 'story', end: (s) => ['ending', 'read'].includes(s.scene) }[at], '往下走', 45000); await go(500); if (end.still) bad('换成了静态画面'); if (end.notice) bad('还挂着提示：' + end.notice); if (at !== 'end') await shot('9往下走');
  const die = end.run[at]; log.ok = die.ok; if (!die.final) bad('没定'); if (die.bonus.reduce((a, b) => a + b.n, die.n) !== die.total && !die.crit && !die.lucky) bad('服务器这一份加起来不对'); return log;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const html = buildPage(path.join(__dirname, 'stage'), true).html.replace(/acts: \{ peng: \[[^\]]*\] \}/, 'acts: {}').replace('(api && api.getFileSystemManager && api.getFileSystemManager()) || null', 'null'), b = await launch(); let red = 0;
  await Promise.all(LOOKS.map(async (look) => {
    const rows = [];
    for (const at of AT) for (const name of Object.keys(CASES)) {
      if (!CASES[name][at] || (ONLY && !ONLY.split(',').includes(name)) || (at === 'start' && CASES[name].back)) continue;
      const { page, errors, close } = await openPage(b, { w: W, h: H, scale: on('noshot') ? 1 : 2, mounts: { '/page.html': html } });
      if (PETS) await page.route((u) => /\/pets5-\d\//.test(u.href), (r) => { const f = path.join(PETS, new URL(r.request().url()).pathname.split('/').slice(-2).join('/').replace(/@\w+/, '')); return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }) : r.abort(); });
      await page.addInitScript(PRE); if (BIG) await page.addInitScript(`window.__big=${BIG}`); await page.goto(SITE + '/page.html'); await page.evaluate(kit); let row;
      try { row = await walk(page, look, at, name); } catch (e) { row = { look, at, name, bad: ['走不下去 ' + e.message.split('\n')[0]] }; await page.locator('#phone').screenshot({ path: path.join(OUT, `${look}-${at}-${name}-卡住.jpg`), type: 'jpeg' }).catch(() => {}); }
      const rep = await page.evaluate(() => SHOT.report()).catch(() => ({ errors: [] })); [...new Set([...rep.errors, ...errors])].filter((e) => !/单边最多/.test(e)).slice(0, 3).forEach((e) => row.bad.push('报错 ' + String(e).slice(0, 160)));
      rows.push(row); if (row.bad.length) red += 1; console.log(row.bad.length ? '✗' : '✓', look, at, name, row.ms || '', row.bad.join('；')); await close();
    }
    fs.writeFileSync(path.join(OUT, `${look}.json`), JSON.stringify(rows, null, 1));
  }));
  await b.close(); if (red) process.exitCode = 1;
})();
