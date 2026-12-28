/* node chengyinhub-xcx/pages/playrun/components/run-pet/test/five.test.js —— 五只个头不一样：信、气泡、影子跟着各自的头和脚，不照阿蓬的数。真的 index.js、scene.js，假的画布。小程序不引用它。 */
const assert = require('assert'), fs = require('fs'), path = require('path'); let T = 0, D = null, put = [], got = [], lost = null, bad = 0; const frames = new Map(), next = []; let id = 0; const now0 = Date.now(); Date.now = () => now0 + T;
const im = () => { let s = ''; const o = { width: 240, height: 162 }; Object.defineProperty(o, 'src', { get: () => s, set(v) { s = v; if (v) { got.push(v); next.push(() => (lost && lost.test(v) ? o.onerror && o.onerror() : o.onload && o.onload())); } } }); return o; };
const ctx = () => new Proxy({ globalAlpha: 1, translate: (x, y) => put.push([x, y]) }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { if (k !== 'translate') o[k] = v; return true; } });
const make = (width, height) => { const x = ctx(); return { width, height, getContext: () => x, createImage: im, requestAnimationFrame: f => { frames.set(++id, f); return id; }, cancelAnimationFrame: i => frames.delete(i) }; };
{ const real = setTimeout; global.setTimeout = (f, ms, ...a) => (ms === 60 ? (frames.set(++id, f), id) : real(f, ms, ...a)); }   // 站着不动时歇的那 60 毫秒（index.js 的 NAP）也归这只假钟
global.getCurrentPages = () => [{ data: {} }]; global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), getAppBaseInfo: () => ({ fontSizeSetting: 16 }), nextTick: f => next.push(f), createOffscreenCanvas: o => make(o.width, o.height) }; global.Component = d => { D = d; }; global.Behavior = d => d; require('../index.js');
const { createPet, TALL, BOX } = require('../core.js'), { SIZE, SAY, speakAs } = require('../pets.js'), { MOOD } = require('../../../core/pet-words.js'), { createScene } = require('../../run-ground/scene.js'), { setBig } = require('../bubble.js'), PETS = Object.keys(SIZE);
/* 脚底在哪：待机那张图上量的，比画图的落脚点高几个身高（dice/pet-art） */
const FOOT = { peng: -.03, douya: .01, gudu: -.035, mashu: 0, mian: .01 };
const SAD = { peng: .8, douya: .75, gudu: .565, mashu: .62, mian: .68 };   // 垂着头时头顶多高，同样是图上量的
const flush = async () => { while (next.length) next.shift()(); for (let i = 0; i < 6; i++) await null; }, go = async ms => { for (let t = 0; t < ms; t += 16) { T += 16; const l = [...frames.values()]; frames.clear(); l.forEach(f => f(T)); await flush(); } };
const it = async (name, f) => { try { await f(); console.log('过  ' + name); } catch (e) { bad = 1; console.log('不过  ' + name + '：' + e.message); } };
/* 故事角落：说一句，气泡和身子各在哪 */
function corner(pet, text, W, H) { const v = {}, p = createPet({ W, H, pet, mode: 'corner', base: () => T, onView: q => Object.assign(v, q), emit() {} }); p.say(text); const n = k => +(v.say.match(new RegExp('(?:^|;)' + k + ':([\\d.-]+)px')) || [])[1], b = p.box(), top = n('top') || H - n('bottom') - n('min-height'); const r = { l: W - n('right') - n('min-width'), r: W - n('right'), top, bottom: top + n('min-height'), b, more: v.more, move: v.move }; p.stop(); return r; }
(async () => {
  await it('故事角落：信插在各自的头后面，影子挨着各自的脚', async () => {
    for (const pet of PETS) {
      const c = Object.create(D.methods), one = make(1, 1); c.data = { ...D.data, show: true, mode: 'corner', pet, look: 'paper', pal: 'default', data: {}, reduced: true }; c.setData = d => Object.assign(c.data, d); c.fireAct = c.fireFeel = c.fireDone = () => {};
      c.createSelectorQuery = () => { const q = { select: () => q, boundingClientRect: () => q, node: () => q, exec: f => f([{ width: 390, height: 844 }, { node: one }]) }; return q; }; D.lifetimes.attached.call(c); await flush(); c.carry('a'); await go(100); put = []; c._last = ''; while (!put.length) await go(16);
      const [sh, card] = put, head = BOX.y - SIZE[pet].top * TALL, foot = BOX.y - FOOT[pet] * TALL, low = card[1] + 44 * 162 / 240 / 2; assert(low > head + 4, pet + ' 信离头 ' + (head - low).toFixed(1)); assert(card[1] < head + 12, pet + ' 信沉到脸上'); assert(sh[1] - foot < 4.5 && sh[1] >= foot - 1, pet + ' 影子离脚 ' + (sh[1] - foot).toFixed(1)); D.lifetimes.detached.call(c);
    }
  });
  await it('故事角落：气泡挨着各自的头，不压脸、不出屏，字放大也说得完', async () => {
    for (const big of [1, 1.3]) for (const [W, H] of [[390, 844], [320, 568]]) for (const pet of PETS) { setBig(big);
      const all = MOOD[pet].concat(...Object.values(SAY).map(a => a.map(t => speakAs(t, pet)))); for (const t of all) { const q = corner(pet, t, W, H), at = [pet, W, big, t].join(' '), tall = q.b.h / SIZE[pet].top; assert(q.l >= 11 && q.r <= W - 11 && q.top >= 11 && q.bottom <= H - 11, at + ' 出屏'); assert(!q.more, at + ' 一次说不完'); assert(q.b.top - q.bottom < tall * .12, at + ' 悬在头上 ' + (q.b.top - q.bottom).toFixed(1)); assert(q.r <= q.b.x - tall * .4, at + ' 压着身子'); } } setBig(1);
  });
  await it('收起按钮离屏边至少 11', async () => { const css = fs.readFileSync(path.join(__dirname, '../index.wxss'), 'utf8').match(/\.rp__fold \{[^}]*left: (\d+)px[^}]*width: (\d+)px/), q = corner('peng', '痒！', 390, 844), x = +q.move.match(/translate\(([\d.]+)px/)[1], s = +q.move.match(/scale\(([\d.]+)/)[1]; const r = x + (+css[1] + +css[2] - BOX.x) * s; assert(r <= 390 - 11, '右边只剩 ' + (390 - r).toFixed(1)); });
  await it('宠物模式：气泡和信都挨着各自的头', async () => {
    for (const mode of ['free', 'arrive']) for (const pet of PETS) for (const card of [0, 1]) {
      let v = {}; const s = createScene({ base: () => T, make, load: im, sheets: () => ({ keep() {}, hold() {}, clear() {}, ready: () => true, failed: () => false, still: () => null, get: () => ({ width: 2880, height: 1524 }) }), W: 390, H: 844, pet, look: 'paper', pal: 'default', mode, reduced: true, scale: 1, onView: q => { v = q; }, emit() {} }), at = [mode, pet, card].join(' '); if (card) s.carry('a'); for (let i = 0; i < 40; i++) { T += 16; s.frame(); await flush(); } s.say('痒！', { ms: 0 }); const b = s.box(), tall = b.h / SIZE[pet].top, gap = b.top - (844 - v.at.b); assert(gap > 4 && gap < 16 + (card ? .27 * tall : 0), at + ' 气泡离头 ' + gap.toFixed(1));
      if (card) { await flush(); put = []; T += 16; s.frame(); s.paint(ctx()); assert(put.some(p => Math.abs(p[0] - b.x) < 1 && Math.abs(p[1] - b.top) < tall * .03), at + ' 信没在头顶'); } s.stop();
    }
  });
  await it('摸到小东西：吊牌整张在屏里', async () => { const m = require('../../run-pet-mode/pluck.js').behavior.methods; for (const [w, h, tall] of [[390, 844, 232], [320, 568, 160], [430, 932, 244]]) { const a = m.pkAt.call({ cam: () => ({ w, h, tall, hor: 100, foot: 600 }), data: { home: { pos: { x: 0, near: 1 } } }, pk: { got: { got: 'item' } } }); assert(a.to + a.s * 1.3 * .75 <= w - 11, w + ' 宽出屏 ' + (a.to + a.s * .975 - w).toFixed(1)); } assert(!('s' in global || 'g' in global), '漏了声明，手机上会崩'); });
  await it('矮屏：话不压在头上，答错了露得出脸', async () => {
    for (const pet of PETS) {
      let v = {}; const s = createScene({ base: () => T, make, W: 320, H: 568, pet, look: 'paper', pal: 'default', mode: 'free', reduced: true, scale: 1, roof: 72, onView: q => { v = q; }, emit() {} }); for (let i = 0; i < 40; i++) { T += 16; s.frame(); } s.say('看，我刨到的！', { ms: 0 }); const b = s.box(); assert(568 - v.at.b <= b.top - 8, pet + ' 压着头 ' + (568 - v.at.b - b.top).toFixed(1)); s.stop();
      const p = createPet({ W: 320, H: 568, safe: 0, pet, mode: 'quiz', reduced: true, base: () => T, onView() {}, emit() {} }); p.bad({ nth: 1, hp: 3 }); for (let i = 0; i < 40; i++) { T += 16; p.step(); } const q = p.box(), tall = q.h / SIZE[pet].top, under = (q.bottom - 568) / tall; assert(SAD[pet] - under > .4, pet + ' 只露 ' + (SAD[pet] - under).toFixed(2)); p.stop();
    }
  });
  frames.clear();   // 前面几条留在场上的宠物到点会睡，别混进来
  await it('换宠物、切后台再回来、缺一张图：要的画的都是选的那一只', async () => {
    const c = Object.create(D.methods); c.data = { ...D.data, show: true, mode: 'corner', pet: 'peng', look: 'paper', pal: 'default', data: {}, reduced: false }; c.setData = d => Object.assign(c.data, d); c.fireAct = c.fireFeel = c.fireDone = () => {}; c.createSelectorQuery = () => { const q = { select: () => q, boundingClientRect: () => q, node: () => q, exec: f => f([{ width: 390, height: 844 }, { node: make(1, 1) }]) }; return q; };
    D.lifetimes.attached.call(c); await flush(); await go(200); for (const pet of PETS.slice(1)) {
      got = []; c.data.pet = pet; D.observers['show, pet, mode'].call(c); await flush(); await go(300); c.act('cheer', 300); await go(600); D.pageLifetimes.hide.call(c); await go(300); D.pageLifetimes.show.call(c); await go(300);
      lost = /sniff/; c.act('sniff'); await go(600); lost = null; assert(got.length > 3 && got.every(u => u.includes('/' + pet + '/')), pet + ' 要了 ' + got.filter(u => !u.includes('/' + pet + '/'))); assert.strictEqual(c._core.actor.state.name, 'idle', pet + ' 缺图时该是自己待机');
    } D.lifetimes.detached.call(c);
  });
  process.exitCode = bad;
})().catch(e => { console.error(e); process.exit(1); });
