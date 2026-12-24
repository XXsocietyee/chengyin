/* 组件外壳：假的 wx、假的页面，量画布怎么建、怎么换、怎么还 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), { canvas } = require('../../run-die/test/fake.js'), { ground } = require('./fake/ground.js'), { createServer, CASES } = require('../demo.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
require('vm').runInThisContext('this').Behavior = d => d; let def; const wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, statusBarHeight: 47, pixelRatio: 3, safeArea: { bottom: 810 } }), getMenuButtonBoundingClientRect: () => ({ left: 296, bottom: 87, width: 87 }), createOffscreenCanvas: () => { throw new Error('没有'); } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8'), { require: q => require(path.join(__dirname, '..', q)), Component: d => { def = d; }, wx, setTimeout, clearTimeout, Object, Math });
function mount(o) {
  const ev = [], cvs = new Map(), pet = ground(390, 844), all = Object.assign({}, def.behaviors[0].properties, def.properties), c = { data: JSON.parse(JSON.stringify(def.data)), ev, cvs, pet, triggerEvent: (n, d) => ev.push([n, d]), selectComponent: () => pet };
  Object.keys(all).forEach(k => { c.data[k] = all[k].value; }); c.properties = c.data; Object.assign(c, def.behaviors[0].methods, def.methods);
  const raf = () => { const v = canvas(); v.requestAnimationFrame = f => { v.live.raf = (v.live.raf || 0) + 1; return setTimeout(() => { v.live.raf--; f(); }, 8); }; v.cancelAnimationFrame = id => { v.live.raf--; clearTimeout(id); }; return v; };
  c.setData = (q, f) => { for (const k in q) { const m = /^(\w+)\[(\d+)\]\.(\w+)$/.exec(k); if (m) c.data[m[1]][m[2]] && (c.data[m[1]][m[2]][m[3]] = q[k]); else c.data[k] = q[k]; } if (f) setTimeout(f, 0); };
  c.createSelectorQuery = () => { const a = []; const q = { select: s => ({ boundingClientRect() { a.push(() => ({ left: 0, top: 0, width: 390, height: 844 })); return q; }, fields() { a.push(() => { if (!c.data.live || !c.data.cvs.length) return null; const id = c.data.cvs[0].id; if (!cvs.has(id)) cvs.set(id, raf()); return { node: cvs.get(id) }; }); return q; } }), exec: f => setTimeout(() => f(a.map(g => g())), 0) }; return q; };
  c.set = q => { Object.assign(c.data, q); for (const k in q) { const f = def.observers[k]; if (f) f.call(c, q[k]); } if ('look' in q || 'pal' in q) def.observers['look, pal'].call(c, c.data.look, c.data.pal); };
  def.lifetimes.attached.call(c); c.v = createServer(CASES[o.name]); c.set(Object.assign({ look: 'paper', run: c.v.state(), data: { kind: CASES[o.name].kind } }, o.more)); c.set({ show: true }); return c;
}
const left = c => [...c.cvs.values()].map(v => Object.values(v.live).reduce((a, b) => a + b, 0));
test('建一块、丢了换一块、收掉全还；一直只有一块掷骰画布；不铺底色', async t => {
  /* 机器忙的时候没准点：等到了再看，最多 5 秒。没过也要收干净，不然进程不退 */
  const c = mount({ name: 'mid-win' }), till = async (f, what) => { for (let i = 0; i < 250; i++) { if (f()) return; await wait(20); } assert.fail('没等到：' + what); }, now = () => c.cvs.get(c.data.cvs[0].id); t.after(() => def.lifetimes.detached.call(c));
  await till(() => c._s && c.data.cvs.length === 1, '建好'); assert.equal(c.cvs.size, 1); assert.equal(c.data.flat, false); assert.ok(!/--bg/.test(c.data.ink)); const one = now(); one.lost = true; await till(() => c.cvs.size === 2 && c._s && c.data.flat === false && left(c)[0] === 0, '换回立体的，旧的那块不剩东西'); assert.equal(c.data.cvs.length, 1);
  await wait(60); now().lost = true; await till(() => c.cvs.size === 3 && c._s && c.data.flat === false, '第二次换'); await wait(60); now().lost = true; await till(() => c.data.flat === true, '换平面的'); assert.equal(c.cvs.size, 3, '最多换两次'); assert.ok(c._s.busy, '平面的也在走');
  def.lifetimes.detached.call(c); await till(() => left(c).every(n => n === 0), '全还'); assert.equal(left(c).length, 3); assert.equal(c._timers.length, 0); assert.equal(c._s, null);
});
test('按在骰子上那块读屏按钮上往上甩：按着的时候它不能拆，松手掷出去才拆', async t => {
  const c = mount({ name: 'mid-win' }), till = async (f, what) => { for (let i = 0; i < 250; i++) { if (f()) return; await wait(20); } assert.fail('没等到：' + what); }, e = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] }); t.after(() => def.lifetimes.detached.call(c));
  await till(() => c._s && c.data.hand, '轮到玩家'); assert.equal(c.data.sr, true); const p = c._s.die.at(), y = p.y - p.r * .8; c.onDown(e(p.x, y)); await till(() => c._s.flow.held, '拎起来'); await wait(60); assert.equal(c.data.hand, false); assert.equal(c.data.sr, true, '按着的那块被拆了');
  for (let i = 1; i <= 5; i++) { c.onMove(e(p.x, y - i * 24)); await wait(16); } c.onUp(e(p.x, y - 120)); await till(() => c.ev.some(q => q[0] === 'act' && q[1].type === 'roll'), '掷出去'); await till(() => c.data.sr === false, '掷出去以后拆掉');
});
test('刚进来就拆掉、快速开关：什么都不剩', async () => {
  for (const ms of [0, 1, 4, 30]) { const c = mount({ name: 'mid-win' }); await wait(ms); c.set({ show: false }); await wait(ms); def.lifetimes.detached.call(c); await wait(30); assert.ok(left(c).every(n => n === 0), left(c).join()); assert.equal(c._s, null); }
});
test('拎着时页面隐藏：放回手里，不发请求；hold 放开才轮到玩家；换配色不重来', async () => {
  const c = mount({ name: 'mid-win', more: { hold: true } }); await wait(900); assert.equal(c.data.hand, false); assert.equal(c._s.flow.st, 'in'); c.set({ hold: false }); await wait(60); assert.equal(c.data.hand, true); const p = c._s.die.at(), e = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] }); c.onDown(e(p.x, p.y)); c.onMove(e(p.x + 30, p.y - 60)); await wait(40); assert.equal(c._s.flow.held, true); def.pageLifetimes.hide.call(c); assert.equal(c.ev.filter(q => q[0] === 'act').length, 0); const n = c.cvs.get(c.data.cvs[0].id).live.raf; assert.equal(n, 0, '后台不许跑'); def.pageLifetimes.show.call(c); await wait(60); assert.equal(c._s.flow.st, 'wait'); assert.equal(c.data.hand, true);
  c.set({ pal: 'yellow' }); await wait(60); assert.equal(c._s.flow.st, 'wait'); assert.equal(c._s.scene.pal, 'yellow'); assert.equal(c.data.flat, false); assert.equal(c.cvs.size, 1); def.lifetimes.detached.call(c); await wait(20); assert.deepEqual(left(c), [0]);
});
test('加成那几条：做成的事合成一条，数字是几件；心是实心的一颗；没加载出来的换成爪印', async () => {
  const c = mount({ name: 'mid-win', more: { data: { kind: 'mid', icons: { deed: { 1: '/x/cup.png' } } } } }); await wait(60); const row = c.data.why; assert.deepEqual(row.map(b => [b.t, b.n]), [['你还撑得住', '+4'], ['做成的事', '+2'], ['找到了线索', '+2']]); assert.equal(row[1].src, c.data.art.paw); assert.equal(row[0].src, c.data.art.heart); assert.equal(row[2].src, c.data.art.mod); c.onLostPic({ currentTarget: { dataset: { i: 0 } } }); await wait(40); assert.equal(c.data.why[0].src, c.data.art.paw); assert.equal(c.data.bits[0].src, c.data.art.paw); assert.equal(c.data.more, ''); def.lifetimes.detached.call(c);
  const e = mount({ name: 'end-win' }); await wait(80); assert.equal(e.data.more, '+4'); assert.match(e.data.moreAt, /translate/); def.lifetimes.detached.call(e);
});
test('连演 30 次：画布、程序、贴图、定时器都不涨', async () => {
  const c = mount({ name: 'mid-win', more: { reduced: true } }); for (let i = 0; i < 30; i++) { await wait(12); if (i % 3 === 0 && c._s) c._s.flow.cast(); await wait(4); c._free(); c.set({ show: true }); } def.lifetimes.detached.call(c); await wait(30); assert.ok(left(c).every(n => n === 0)); assert.equal(c._timers.length, 0);
});
/* 提前挂好：画布、程序、数字都在挂的时候做；点开的那一刻一样都不许再做 */
const park = (name, more) => mount({ name, more: Object.assign({ park: true }, more) }), made = c => [...c.cvs.values()].map(v => JSON.stringify(v.live)).join();
test('挂着：画布和程序都备好，一帧不走，不说话不出手；点开不再建任何东西，第一拍就动，照样演完', async () => {
  for (const [name, from] of [['first-win', null], ['mid-win', { x: 200, y: 500, r: 40 }]]) {
    const c = park(name); for (let i = 0; i < 400 && !(c._parked && !c._s.busy); i++) await wait(10); assert.ok(c._s && c._parked, name); assert.equal(c._s.busy, false, '该停下来了'); assert.equal(c.data.hand, false); assert.equal(c.data.bubOn, false); assert.equal(c.ev.length, 0); const cv = [...c.cvs.values()][0]; assert.equal(cv.live.raf || 0, 0, '挂着不许有帧在跑');
    const s = c._s, was = made(c), t = Date.now(); c.data.data = { kind: CASES[name].kind, from }; c.set({ park: false }); const ms = Date.now() - t; assert.equal(c._s, s, '用的就是挂着的那一份'); assert.equal(s.busy, true); assert.equal(c.cvs.size, 1); await wait(40); assert.equal(made(c).replace(/"raf":\d+/g, ''), was.replace(/"raf":\d+/g, ''), name + ' 点开以后又建了东西'); assert.ok(ms < 30, '点开这一下用了 ' + ms);
    await wait(1600); assert.equal(s.flow.st, 'wait', name); assert.equal(s.die.body.visible, true); assert.equal(c.data.hand, true); def.lifetimes.detached.call(c); await wait(30); assert.deepEqual(left(c), [0]);
  }
});
test('挂着时幸运变了、换了配色、切后台、没用上就走：都收得干净，点开的是新的', async () => {
  const c = park('mid-win'); await wait(120); const a = c._s, run = JSON.parse(JSON.stringify(c.data.run)); c.set({ run }); assert.equal(c._s, a, '内容没变不重挂'); run.stat.luck += 1; c.set({ run: JSON.parse(JSON.stringify(run)) }); await wait(120); assert.notEqual(c._s, a); assert.ok(c._parked);
  c.set({ pal: 'yellow' }); await wait(120); assert.equal(c._s.scene.pal, 'yellow'); def.pageLifetimes.hide.call(c); def.pageLifetimes.show.call(c); assert.equal(c._s.busy, false, '回到前台还是停着'); c.set({ park: false }); await wait(1500); assert.equal(c._s.flow.st, 'wait'); assert.equal(c._s.flow.luck, run.stat.luck); def.lifetimes.detached.call(c); await wait(30); assert.ok(left(c).every(n => n === 0));
  for (const ms of [0, 2, 20, 90]) { const d = park('mid-win'); await wait(ms); d.set({ show: false }); await wait(20); assert.ok(!d._s); def.lifetimes.detached.call(d); await wait(20); assert.ok(left(d).every(n => n === 0), ms + ''); }
  const e = park('mid-win'); e.set({ park: false }); await wait(1500); assert.equal(e._s.flow.st, 'wait', '还没挂好就点了，照常打开'); def.lifetimes.detached.call(e); await wait(30); assert.ok(left(e).every(n => n === 0));
});
test('加成一条响一声，一条比一条高；推光那几下不响；第几级也交给外面', async () => {
  const sound = require('../../../core/sound.js'), real = sound.play, log = []; sound.play = (n, o) => { log.push([n, o.step]); return true; };
  try {
    const c = mount({ name: 'mid-win' }); for (let i = 0; i < 300 && !(c._s && c._s.flow.st === 'wait'); i++) await wait(10); assert.equal(c._s.flow.st, 'wait');
    const S = c.ev.length; c._s.flow.cast([0, -1]); await wait(40); const a = c.ev.slice(S).find(e => e[0] === 'act' && e[1].type === 'roll'); assert.ok(a, 'roll 没发'); c.set({ run: c.v.act(a[1].type, a[1].payload) });
    for (let i = 0; i < 700 && !log.some(q => q[0] === 'done'); i++) await wait(10);
    const up = log.filter(q => q[0] === 'snap' && q[1] !== undefined).map(q => q[1]); assert.deepEqual(up, up.map((_, i) => i + 1)); assert.ok(up.length >= 2, JSON.stringify(log)); assert.equal(log.filter(q => q[0] === 'done').length, 1);
    assert.deepEqual(c.ev.filter(e => e[0] === 'feel' && e[1].step).map(e => e[1].step), up); assert.ok(log.length < up.length + 4, JSON.stringify(log)); def.lifetimes.detached.call(c);
  } finally { sound.play = real; }
});
test('从正文飞来的那颗落在亮的那颗上，等它真没了亮的才出来；手机回得慢也不叠着', async () => {
  for (const [name, slow] of [['end-win', 0], ['end-win', 130], ['mid-win', 130], ['end-win', 5000]]) {
    const c = mount({ name, more: { data: { kind: CASES[name].kind, from: { x: 176, y: 360, w: 40 } } } }), set = c.setData, see = []; let dot = false, on = false, both = 0, at = null, gone = 0;
    c.setData = (q, f) => { if ('dotOn' in q) setTimeout(() => { dot = q.dotOn; }, slow > 1000 ? 0 : slow); if (q.dotStyle && c._s) { const d = c._s.die.at(), m = /translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(q.dotStyle), y = +(/translateY\((-?[\d.]+)px/.exec(c.data.lens) || [0, 0])[1]; if (dot || !at) at = [+m[1] + 70 - d.x, +m[2] + 70 - d.y - y].map(Math.round); } set(q, f && (() => setTimeout(f, slow))); };
    for (let i = 0; i < 400 && !(c._s && c._s.flow.st === 'wait' && on); i++) { await wait(8); const s = c._s; if (!s) continue; on = !!s.die.body.visible; if (dot && on) both++; if (dot && at) see.push(at); if (on && !gone) gone = Date.now(); }
    assert.ok(on, name + slow + ' 亮的那颗没出来'); assert.ok(see.length > 10); assert.ok(both <= 1, name + slow + ' 叠了 ' + both + ' 格');
    const m = see.pop(); assert.ok(Math.hypot(m[0], m[1]) < 6, name + ' 落点差 ' + m); def.lifetimes.detached.call(c); await wait(20);
  }
});
