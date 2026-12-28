/* node chengyinhub-xcx/pages/playrun/components/run-pet/test/corner.test.js —— 故事角落的气泡和头顶那张纸：真的 index.js，假的画布和 wx。小程序不引用它。 */
const assert = require('assert'); let T = 0, D = null; const frames = new Map(), next = []; let id = 0; const now0 = Date.now(); Date.now = () => now0 + T;
const im = () => { let s = ''; const o = { width: 240, height: 162 }; Object.defineProperty(o, 'src', { get: () => s, set(v) { s = v; if (v) next.push(() => o.onload && o.onload()); } }); return o; };
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const cv = { getContext: () => ctx, createImage: im, requestAnimationFrame: f => { frames.set(++id, f); return id; }, cancelAnimationFrame: i => frames.delete(i) };
{ const real = setTimeout; global.setTimeout = (f, ms, ...a) => (ms === 60 ? (frames.set(++id, f), id) : real(f, ms, ...a)); }   // 站着不动时歇的那 60 毫秒（index.js 的 NAP）也归这只假钟
global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), getAppBaseInfo: () => ({ fontSizeSetting: 16 }), nextTick: f => next.push(f) }; global.Behavior = d => d; global.Component = d => { D = d; }; require('../index.js');
const { layout, setBig } = require('../bubble.js'), { TABLE } = require('../../../core/haptic.js'), { LONG } = require('../demo.js');
const flush = async () => { while (next.length) next.shift()(); for (let i = 0; i < 4; i++) await null; }, go = async ms => { for (let t = 0; t < ms; t += 16) { T += 16; const l = [...frames.values()]; frames.clear(); l.forEach(f => f(T)); await flush(); } };
async function make(x) {
  const ev = [], c = Object.create(D.methods); c.data = { ...D.data, show: true, mode: 'corner', pet: 'peng', look: 'paper', pal: 'default', data: {}, reduced: false, ...x }; c.setData = d => Object.assign(c.data, d);
  c.fireAct = t => ev.push(t); c.fireFeel = n => ev.push('feel:' + n); c.fireDone = () => {}; c.createSelectorQuery = () => { const q = { select: () => q, boundingClientRect: () => q, node: () => q, exec: f => f([{ width: 390, height: 844 }, { node: cv }]) }; return q; };
  D.lifetimes.attached.call(c); await flush(); await go(100); return { c, d: c.data, ev };
}
(async () => {
  { const { c, d } = await make(); c.say('痒！', { ms: 500 }); assert(d.line === '痒！' && d.tail === 'hr'); await go(300); c.say('还来！', { ms: 500 }); await go(16); assert(d.line === '还来！' && d.tail === 'hr', '换一句不该重弹');
    await go(520); assert(/ is-bye$/.test(d.tail) && d.line, '说完先淡'); await go(240); assert.strictEqual(d.line, '');
    c.say('甲', { ms: 500 }); await go(100); c.hush(); await go(100); assert(/is-bye/.test(d.tail)); c.say('乙', { ms: 900 }); assert.strictEqual(d.tail, 'hr'); c.hush(); await go(32); c.say('丙', { ms: 900 }); await go(400); assert(d.line === '丙' && d.tail === 'hr', '前一次的淡出不能把新的一句拿走'); console.log('过  说、换、收：换句不重弹，淡 200 毫秒，新的一句不会被旧的收走'); }
  { const { c, d, ev } = await make(); c.say('痒！', { ms: 5000 }); await go(100); c.onFold(); await go(16); assert(d.tucked && /is-bye is-push/.test(d.tail)); await go(300); assert.strictEqual(d.line, ''); c.onTap(); assert(!d.tucked && d.line && / is-pull$/.test(d.tail)); await go(3400); assert.strictEqual(d.line, ''); c.say('痒！'); assert.strictEqual(d.tail, 'hr');
    ev.filter(e => /^feel:/.test(e)).forEach(e => assert(TABLE[e.slice(5)], '震动名字表里没有 ' + e)); console.log('过  收起、叫回：气泡跟着身子走；震动名字表里都有'); }
  { const { c, d } = await make({ reduced: true }); c.say('痒！', { ms: 300 }); assert(/is-quiet/.test(d.tail)); await go(400); assert.strictEqual(d.line, ''); const q = await make({ mode: 'quiz' }); q.c.good({ first: true, line: '甲' }); await go(4000); assert(!/is-/.test(q.d.tail) || q.d.line === ''); console.log('过  减弱动态不弹不淡；做题照旧'); }
  { const { c } = await make(); c.carry('a'); c.carry('b'); await go(32); assert.strictEqual(c._card.src, 'b'); c.carry(''); assert.strictEqual(c._card, null); c.say('痒！', { ms: 300 }); c.data.show = false; D.observers['show, pet, mode'].call(c); await go(600); assert.strictEqual(c.data.line, ''); console.log('过  头顶的纸只留最后一张；离开时气泡一起收'); }
  for (const k of [1, 1.3]) { setBig(k); for (const W of [320, 390]) for (let x = 30; x <= W - 30; x += 10) { const b = layout(LONG, { x, y: 820, tall: 93, W, H: 844, place: 'head' }); assert(b.left >= 0 && b.left + b.w <= W && b.lines.join('') + b.rest === LONG && b.lines.length <= 4 && b.size >= 13, `${k} ${W} ${x}`); } } setBig(1);
  { const h = t => layout(t, { x: 332, y: 823, tall: 93, W: 390, H: 844, place: 'head' }), b = h(LONG); assert.deepStrictEqual(b.lines, ['绕了一大圈，又绕了一小圈，', '总算找着了。']); assert(b.w <= 212 && b.w >= 13 * 13.5 + 27); assert.strictEqual(h('痒！').size, 13.5); console.log('过  断行和网页一样；字放大 1.3 倍、站到哪儿都不出屏；哪儿都不截字'); }
})().catch(e => { console.error(e); process.exit(1); });
