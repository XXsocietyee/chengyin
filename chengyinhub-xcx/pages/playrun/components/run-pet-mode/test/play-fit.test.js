/* 小游戏看得清、不贴边、示范指得对。node --test test/play-fit.test.js */
const test = require('node:test'), assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../games/index.js'), C = require('../cam.js'), T = require('../things.js'), K = require('../ink.js'), W = require('../words.js'), S = require('../../scene-pic/scene.js'), { LOOKS, PALS } = require('../../../core/look.js'), { SIZE } = require('../../run-pet/pets.js');
const LEG = { turn: { thing: 'gramo' }, code: { thing: 'telegraph' }, strike: { thing: 'clock' }, catch: { thing: 'rail', count: 7 }, hide: { thing: 'portico', cover: 'column' }, toss: { thing: 'mailbox', count: 7 }, pose: { thing: 'camera' }, fit: { thing: 'frame' }, light: { thing: 'sign' }, dice: { thing: 'crate' }, d20: { thing: 'safe' }, ask: { thing: 'radio', ask: { items: [{ q: '一', say: '二' }] } } };
const SCREENS = [[390, 844], [320, 568], [430, 932]], start = (id, w, h, o) => G.get(id).start({ seed: 3, w, h, leg: { play: id, ...LEG[id] }, ...o }), go = (id, s, ms) => { for (let t = 0; t < ms; t += 32) s = G.get(id).step(s, 32); return s; };
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const HALF = Math.max(...Object.values(SIZE).map(q => q.half));
test.before(() => G.load());

test('五种配色的场景图上，数字、长短条、影子和进度点都看得清', () => {
  for (const look of LOOKS) for (const pal of PALS) {
    const back = look === 'stardust' ? [4, 5, 11] /* 宠物模式的星尘站在星空里 */ : S.tones(look, pal).mid, at = look + ' ' + pal, pip = K.vars(look, pal, back).match(/--pip:(#\w+)/)[1], word = (W.TINT || {})[K.turned && K.turned(look, pal) || look];
    assert(ratio(rgb(K.ink(look, pal).face), back) >= 3, at + ' 长短条和影子'); assert(ratio(rgb(K.ink(look, pal).lit), back) >= 1.8, at + ' 亮起来的'); assert(ratio(rgb(pip), back) >= 3, at + ' 进度点'); assert(ratio(rgb((word || K.ink(look, pal)).face), back) >= 3, at + ' 数字');
  }
});
test('宠物让到边上时，最宽的那只离屏边也有 11px；接东西时跑到头也是', () => {
  for (const [w, h] of SCREENS) for (const id of ['turn', 'code', 'strike', 'toss', 'd20', 'ask', 'catch']) {
    let s = start(id, w, h); if (id === 'catch') s = go(id, G.get(id).input(s, { type: 'down', x: 0, y: h * .8 }), 1500);
    const p = G.get(id).view(s).pet.pos, c = s.cam, left = c.w / 2 * (1 + p.x) - HALF * c.tall * p.near; assert(left >= 11, id + ' ' + w + ' 左边只剩 ' + left.toFixed(1));
  }
});
test('发报机整个在屏里', () => { for (const [w, h] of SCREENS) { const s = go('code', start('code', w, h), 600), b = C.box(s.cam, G.get('code').view(s).things[0]); assert(b.left + b.w <= w - 11, w + ' 右边只剩 ' + (w - b.left - b.w)); } });
test('躲猫猫右边那根柱子不顶到关闭键', () => { const s = start('hide', 390, 844), b = C.box(s.cam, G.get('hide').view(s).things[2]); assert(b.top > 244, '柱顶 ' + b.top); });
test('木头人的三个字从头到尾都在屏里，不跟着走近放大', () => {
  for (const [w, h] of SCREENS) { let s = G.get('light').input(start('light', w, h), { type: 'hold', on: true }), n = 0; while (!s.over && s.z < 30) { s = G.get('light').step(s, 32); if (s.st === 'watch') s = G.get('light').input(s, { type: 'hold', on: false }); else if (!s.hold) s = G.get('light').input(s, { type: 'hold', on: true }); const v = G.get('light').view(s); v.words.forEach(q => { n++; const k = s.cam.f / (q.d), x = w / 2 + q.x * k, r = q.u * .33 * k; assert(x - r > 8 && x + r < w - 8, w + ' 第 ' + q.text + ' 个字出屏'); }); } assert(n > 50); }
});
test('比大小的两个数离屏边有 11px', () => { for (const [w, h] of SCREENS) { let s = start('dice', w, h); for (let i = 0; i < 400 && !s.b; i++) { if (s.st === 'you') s = G.get('dice').input(s, { type: 'btn' }); s = G.get('dice').step(s, 32); } s = go('dice', s, 64); const l = G.get('dice').view(s).words; assert.strictEqual(l.length, 2); l.forEach(q => { const k = s.cam.f / q.d, e = Math.abs(q.x * k) + q.u * .33 * k; assert(w / 2 - e >= 11, w + ' 只剩 ' + (w / 2 - e)); }); } });
test('「对」：手指圈从宠物身上拖到影子里，停下来留在影子上；碰过就没了', () => {
  const g = G.get('fit'), a = go('fit', start('fit', 390, 844), 700), h = g.view(a).hint, to = C.box(a.cam, h.to), at = C.box(a.cam, h.at[0]); assert.strictEqual(h.kind, 'tap'); assert(!h.still); assert(Math.abs(at.x + h.pull[0] - to.x) < 1 && Math.abs(at.y + h.pull[1] - to.y) < 1);
  const z = g.view(go('fit', start('fit', 390, 844), 9000)).hint; assert(z.still); assert.deepStrictEqual(z.at[0], z.to); assert.strictEqual(g.view(g.input(a, { type: 'down', x: 200, y: 500 })).hint, null);
});
test('等服务器回话的三个点会停，不一直转', () => assert(!/infinite/.test(fs.readFileSync(path.join(__dirname, '../index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))));
