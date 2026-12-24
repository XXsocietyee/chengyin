/* 立体字：弹着立起来、倒下去躺住、到点收走；不在单子里的自己倒。node test/words.test.js */
const assert = require('assert'), { createWords } = require('../words.js'), C = require('../cam.js'), space = require('../../run-pet/space.js');
const log = [], pen = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: t.length * 60 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...a) => { if (k === 'drawImage') { assert(a.slice(1).every(n => Number.isFinite(n)), '坏数 ' + a.slice(1)); log.push(a); } } });
const make = (width, height) => { const x = pen(); return { width, height, getContext: () => x }; }, cam = C.make(390, 844), view = space.view('play', 390, 844);
const one = o => Object.assign({ id: 'a', text: '3', d: 52, x: 0, u: 12, hv: 3, v: -5 }, o), run = (W, list, look, ms, o) => { for (let t = 0; t < ms; t += 33) W.sync(typeof list === 'function' ? list(t) : list, Object.assign({ look, dt: .033 }, o)); };
const paint = W => { log.length = 0; W.items(cam).forEach(q => q.draw(pen(), view, 1)); return log.length; }; let bad = 0;
const ok = (n, f) => { try { f(); console.log('过\t' + n); } catch (e) { bad++; console.log('没过\t' + n + '\t' + e.message); } };
for (const look of ['paper', 'cyber', 'survival', 'stardust']) ok(look + '：立起来、有厚度、倒下去、收走', () => {
  let puff = 0; const W = createWords(make), o = { puff: () => puff++ }; run(W, [one()], look, 1500, o); const b = W.list[0]; assert.strictEqual(W.list.length, 1); assert(Math.abs(b.a - Math.PI / 2) < .06, '没立直 ' + b.a); assert(paint(W) >= 8, '没有厚度');
  run(W, [one({ down: 1 })], look, 300, o); if (look !== 'stardust') { run(W, [], look, 900, o); assert(b.a < .02, '没躺平 ' + b.a); assert(paint(W) > 20); assert(puff > 0, '落地没扬尘'); } run(W, [], look, 5400, o); assert.strictEqual(W.list.length, 0, '没收走');
});
ok('不在单子里的自己倒；同一个位置换了字，旧的倒、新的立', () => { const W = createWords(make); run(W, [one()], 'paper', 900); run(W, [one({ text: '5' })], 'paper', 200); assert.strictEqual(W.list.length, 2); assert(W.list[0].down != null && W.list[1].down == null); });
ok('人往前走，字留在原地；走过去了就收', () => { const W = createWords(make); run(W, [one()], 'paper', 900); const n = W.items(cam)[0].near; run(W, [], 'paper', 300, { walk: 20 }); assert(W.items(cam)[0].near > n); run(W, [], 'paper', 100, { walk: 50 }); assert.strictEqual(W.list.length, 0); });
ok('减弱动态：直接立着、直接躺下，不蹦', () => { const W = createWords(make); run(W, [one()], 'paper', 40, { still: true }); assert.strictEqual(W.list[0].a, Math.PI / 2); assert.strictEqual(W.list[0].hop, 0); run(W, [], 'paper', 40, { still: true }); assert.strictEqual(W.list[0].a, 0); });
ok('全收掉', () => { const W = createWords(make); run(W, [one()], 'paper', 300); paint(W); W.clear(); assert.strictEqual(W.items(cam).length, 0); });
process.exitCode = bad ? 1 : 0;
