'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/pet.test.js
// 外壳 × 真的 run-pet：外壳里每一处调用都走一遍，参数对着它的 API.md 查，看它真的做了什么。
// run-pet 并进来以前从 origin/dice/pet-integ 取一份放到临时目录；两边都没有就跳过，退出码 0，最后一行写明没跑。
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { load, XCX } = require('./load.js'), { world } = require('./wx.js'), { KITS, clone, whole, run } = require('./kits.js');
const eq = assert.deepStrictEqual, RP = 'pages/playrun/components/run-pet', SH = 'pages/playrun/components/q-shell', REF = 'origin/dice/pet-integ';
let root = XCX, tmp = '', n = 0; const all = [], t = (name, f) => all.push([name, f]);
if (!fs.existsSync(path.join(XCX, RP, 'index.json'))) {
  try {
    const tar = execFileSync('git', ['archive', REF, 'chengyinhub-xcx/' + RP], { cwd: path.join(XCX, '..'), maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm5-0-pet-')); execFileSync('tar', ['-x', '-C', tmp], { input: tar }); root = path.join(tmp, 'chengyinhub-xcx'); ['core', 'skins'].forEach((d) => fs.cpSync(path.join(XCX, 'pages/playrun', d), path.join(root, 'pages/playrun', d), { recursive: true }));
  } catch (_) { console.log('没跑：本仓没有 run-pet，也取不到 ' + REF + '。先 git fetch origin dice/pet-integ:refs/remotes/' + REF); process.exit(0); }
}
process.on('exit', () => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

let now = 0, L = []; const clk = { now: () => now, after(ms, fn) { const x = { at: now + Math.max(0, ms), fn }; L.push(x); return () => { L = L.filter((y) => y !== x); }; } };
Date.now = () => 1.7e12 + now;   // run-pet 的画布时钟读它
const go = async (ms) => { const end = now + ms; for (;;) { const x = L.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; L = L.filter((y) => y !== x); now = Math.max(now, x.at); x.fn(); await null; await null; } now = end; await null; };
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const canvas = () => ({ width: 1, height: 1, getContext: () => ctx, requestAnimationFrame(f) { const x = { at: now + 16, fn: () => f(now) }; L.push(x); return x; }, cancelAnimationFrame(x) { L = L.filter((y) => y !== x); }, createImage() { const im = { width: 1920, height: 508 }; let s = ''; Object.defineProperty(im, 'src', { get: () => s, set(v) { s = v; if (v) clk.after(30, () => { if (s === v && im.onload) im.onload(); }); } }); return im; } });
const M = ['good', 'bad', 'gone', 'act', 'hush', 'hop', 'squash', 'lean'], ARGS = { good: ['first', 'line', 'by', 'right', 'bottom'], bad: ['nth', 'hp', 'hint', 'line', 'by', 'right', 'bottom', 'wait'] }, EXTRA = ['side', 'tight'];   // 题目自己站位带的两个，run-pet 不认也不碍事
const NODES = new WeakMap();
function page(name, o) {
  o = o || {}; const q = KITS[name], P = { calls: [], act: [], done: [], res: [], kit: Object.assign(clone(q.kit), o.kit), hints: [] };
  const env = world({ load: (d) => (d === RP || /\/pet-ph$/.test(d) ? load(RP, root) : load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : d)), before(i) { i._qsClock = clk; }, measure: (i, sel, k) => { if (k === 'rect') return { left: 0, top: 0, width: 390, height: sel === '.qs__stem' ? 64 : sel === '.qs__p' ? 51 : sel === '.qs__words' ? 21 : 844 }; if (!NODES.has(i)) NODES.set(i, canvas()); return { node: NODES.get(i), width: 170, height: 190 }; } });
  const props = () => ({ show: true, look: o.look || q.look, pal: 'default', pet: o.pet || 'peng', reduced: !!o.reduced, run: { stat: { hp: o.hp == null ? 4 : o.hp } }, data: { kit: P.kit, hintOn: true, hints: P.hints, from: [] } });
  const s = env.mount(SH, props(), { act: (e) => P.act.push(e.detail), done: (e) => P.done.push(e.detail), feel() {} });
  Object.assign(P, { s, env, put(x) { Object.assign(o, x); s.setProps(props()); }, answer(a) { s.onAnswer({ detail: { answer: a } }); const d = P.act.filter((x) => x.type === 'kitaction').pop().payload.detail; P.kit = name === 'story' ? { ...P.kit, version: 2, ended: true, title: '', body: '天亮了。', options: [] } : whole(name, P.kit, d); s.setProps(props()); }, settle(d) { s.onSettle({ detail: Object.assign({ seq: s.data.receipt.seq }, d) }); } });
  const p = P.pet = s.selectComponent('.qs__pet'); assert.ok(p, '外壳里有宠物'); M.forEach((m) => { const f = p[m]; assert.strictEqual(typeof f, 'function', 'run-pet 没有 ' + m); p[m] = (...a) => { P.calls.push([m, a[0], now]); const r = f(...a); if (r && r.then) r.then((v) => P.res.push([m, v])); return r; }; });
  P.last = (m) => P.calls.filter((c) => c[0] === m).pop(); P.name = () => p._core && p._core.actor.want; return P;
}
// 外壳先按说好的传、宠物组还没写进 API.md 的。它写进去以后这里会报，把那一个删掉
const SOON = { good: ['at', 'frames', 'turns', 'slow', 'then'], bad: ['slide', 'bub'] };
const check = (P) => P.calls.forEach(([m, a]) => { if (ARGS[m]) Object.keys(a).forEach((k) => assert.ok(ARGS[m].concat(EXTRA, SOON[m]).includes(k), m + ' 不认 ' + k)); });

t('答错：照各题的时机来一次，真的垂头、说那句话、缩回去', async () => { const P = page('choice'); await go(200); P.answer(KITS.choice.wrong); const t0 = now; await go(100); P.settle(); await go(1600); eq(P.last('bad'), undefined); await go(250); const c = P.last('bad'); eq(c[2] - t0, 1800); eq([c[1].nth, c[1].hint, c[1].wait], [1, false, 0]); await go(300); eq(P.name(), 'sad'); eq(P.pet.data.line, c[1].line); await go(4000); eq([P.pet.data.line, P.res], ['', [['bad', true]]]); check(P); });
t('时机从东西坏掉那一刻数，不从消息到的那一刻；排序等条有多高才站位', async () => { const P = page('order'); await go(200); P.answer(KITS.order.wrong); await go(2500); eq(P.last('bad'), undefined); P.s.onFeel({ detail: { name: 'wrong' } }); await go(1800); eq(P.last('bad'), undefined); P.settle({ box: { top: 311, h: 92, n: 4, sag: 21 } }); await go(100); eq(P.last('bad')[1].right, 272); check(P); });
t('第二次错：留下来，点它就是要提示', async () => { const P = page('choice'); await go(200); for (let i = 0; i < 2; i++) { P.answer({ index: i }); P.settle(); await go(i ? 2600 : 6000); } eq(P.last('bad')[1].hint, true); assert.ok(P.pet.data.line && P.pet.data.tap); P.pet.onSay(); eq(P.act.filter((x) => x.type === 'hint').length, 1); check(P); await go(3000); });
t('只剩一颗心换一句；没心了不来', async () => { let P = page('choice', { hp: 1 }); await go(200); P.answer(KITS.choice.wrong); P.settle(); await go(2300); eq(P.pet.data.line, '只剩一颗心了，慢慢来。'); P = page('choice', { hp: 0 }); await go(200); P.answer(KITS.choice.wrong); P.settle(); await go(3000); eq(P.last('bad'), undefined); });
t('等宠物组写的参数，写好了就从单子上拿掉', async () => { const api = fs.readFileSync(path.join(root, RP, 'API.md'), 'utf8').split('\n'); Object.keys(SOON).forEach((m) => { const row = api.find((l) => l.startsWith('| `' + m + '({')) || ''; SOON[m].forEach((k) => assert.ok(!new RegExp('[{ ,]' + k + '[,}]').test(row), m + ' 已经认 ' + k + '，删掉 SOON 里那个')); }); });
t('一次答对：一答对就动身，到各题写的 wait.ok 才欢呼，跳法交给它', async () => {
  const P = page('choice'); await go(200); P.answer(KITS.choice.right); await go(50); P.settle({}); const t0 = now; await go(120); const c = P.last('good'); assert.ok(c, '还没动身');
  eq([c[1].at, c[1].first, c[1].frames.ms], [1300, true, 620]); assert.ok(P.name() === 'walk' || P.name() === '', P.name());
  let at = 0; for (let i = 0; i < 200 && !at; i++) { await go(16); if (P.name() === 'cheer') at = now - t0; }
  const late = /x\.frames\b/.test(fs.readFileSync(path.join(root, RP, 'core.js'), 'utf8')); assert.ok(at && (!late || Math.abs(at - 1300) < 160), '欢呼在 ' + at + ' 毫秒');   // run-pet 收 at 以前，走到就欢呼
  await go(500); eq(P.calls.map((x) => x[0]), ['good']); assert.ok(P.pet.data.line); await go(3000); eq(P.res, [['good', true]]); check(P);
});
t('试过才对：走进来点点头，不压不跳', async () => { const P = page('choice'); await go(200); P.answer(KITS.choice.wrong); P.settle(); await go(6000); P.answer(KITS.choice.right); P.settle({}); await go(1700); eq([P.last('good')[1].first, P.name(), P.last('hop')], [false, 'talk', undefined]); await go(3000); check(P); });
t('剧情选择：走过来，不说话，然后闻一闻', async () => { const P = page('story'); await go(200); P.answer(KITS.story.right); P.settle({ said: [] }); let said = 0; for (let i = 0; i < 150; i++) { await go(40); if (P.pet.data.line) said += 1; } assert.ok(said <= 1, '说话了'); eq(P.calls.map((c) => c[0]), ['good', 'hush', 'act']); eq(P.last('act')[1], 'sniff'); check(P); });
t('点继续、关掉、换题：gone 一到就收干净，不留定时器', async () => { const P = page('choice'); await go(200); P.answer(KITS.choice.right); P.settle({ image: 'x.png', at: { x: 0, y: 300, w: 390, h: 120 } }); await go(2500); P.env.tap(P.s, 'qs__go'); eq(P.last('gone')[0], 'gone'); eq(P.pet.data.line, ''); await go(1000); eq(P.done.length, 1); const Q = page('choice'); await go(200); Q.answer(KITS.choice.wrong); Q.settle(); await go(2300); Q.put({}); Q.s.setProps({ show: false }); await go(1000); eq(Q.env.find(Q.s, (x) => (x.at.class || '') === 'qs__pet').length, 0); });
t('分类：帮着拽两下，歪得有限', async () => { const P = page('sorting'); await go(200); P.answer({ placement: { i1: 'b2', i2: 'b2', i3: 'b1', i4: 'b3' } }); P.settle({ box: { bottom: 700 } }); await go(1750); let top = 0; for (let i = 0; i < 120; i++) { await go(16); top = Math.max(top, Math.abs(P.pet._core.step().body.lean)); } eq(P.calls.filter((c) => c[0] === 'lean').length, 5); assert.ok(top > 0.05 && top < 0.3, '歪了 ' + top); });
t('五个宠物、减弱动态：都走得通', async () => { for (const pet of ['peng', 'douya', 'gudu', 'mashu', 'mian']) { const P = page('choice', { pet, reduced: pet === 'mian' }); await go(200); P.answer(KITS.choice.wrong); P.settle(); await go(7000); P.answer(KITS.choice.right); P.settle({}); await go(5000); eq(P.res, [['bad', true], ['good', true]], pet); check(P); } });
(async () => { for (const [name, f] of all) { await f(); n += 1; console.log('✓ ' + name); } console.log(n + ' 项全过（run-pet 取自 ' + (tmp ? REF : '本仓') + '）'); process.exit(0); })().catch((e) => { console.error(e); process.exit(1); });
