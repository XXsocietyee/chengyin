/* 输赢大字：三套材质画得出来、画不出来用白字、出来以后不换；位置和网页同一行，时刻和网页同一刻 */
'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path'), L = require('../engine/letter.js'), { word, dressed, SIZE } = require('../engine/word.js'), { rig } = require('../../run-duel/test/rig.js'), { createServer } = require('../../run-duel/demo.js');
const pen = log => (w, h) => { const c = { width: w, height: h, draws: 0 }, x = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? s => ({ width: 60 }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k === 'drawImage' ? () => { c.draws++; } : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); c.getContext = () => x; log.push(c); return c; };
test('纸本、末世、城市，赢和输各一张；星尘不画；画完只剩那一张', () => {
  A.equal(L.has('stardust'), false); A.equal(L.draw({ look: 'stardust', make: pen([]) }), null);
  for (const look of ['paper', 'survival', 'cyber']) for (const ok of [true, false]) for (const light of [false, true]) { const log = [], text = ok ? '你赢了！' : '你输了', d = L.draw({ look, ok, light, text, px: 60, make: pen(log) }), n = [...text].length; A.equal(d.W, Math.ceil(n * 60 + (n - 1) * 1.2 + 52)); A.equal(d.H, 118); A.ok(d.canvas.width <= 1365 && d.canvas.width === d.W * 2); A.ok(log.length <= 9, `${look} 用了 ${log.length} 张`); A.deepEqual(log.filter(c => c.width > 1), [d.canvas]); d.free(); A.ok(log.every(c => c.width === 1)); }
});
test('量不到字、画布给不出来：抛出去，由外面换回白字，小画布全还', () => {
  const log = [], bad = (w, h) => { const c = pen(log)(w, h), g = c.getContext(); g.measureText = () => ({ width: 0 }); return c; }; A.throws(() => L.draw({ look: 'paper', ok: true, text: '你赢了！', px: 60, make: bad }));
  A.throws(() => L.draw({ look: 'paper', ok: true, text: '你赢了！', px: 60, make: () => { throw new Error('没有'); } }));
  const q = { px: 60, w: '你赢了！', cls: 'win' }; A.equal(dressed(q, null), q); A.equal(dressed(q, undefined).src, undefined);
});
test('图对着那行字的正中，字缩了图跟着缩；「18 比 11」那行不动', () => {
  const q = word({ W: 390, H: 867, safe: 34, die: { x: 195, y: 500, r: 60 }, rival: { x: 300, y: 380, r: 47 }, ok: true, n: 18, total: 18, need: 11, look: 'paper', pal: 'default' }), d = dressed(q, { src: 'a.png', W: 296, H: 118, px: 60 }); A.equal(q.px, 60); A.match(d.at, /width:296px;height:118px;margin-left:-148px;top:-26px/); A.deepEqual([d.a, d.b, d.css, d.s, d.say], [q.a, q.b, q.css, q.s, q.say]); A.match(d.hide, /transparent/);
  const s = dressed(Object.assign({}, q, { px: 30 }), { src: 'a.png', W: 296, H: 118, px: 60 }); A.match(s.at, /width:148px;height:59px/);
});
/* 网页 guide.css 的 .dz__word：离底 44（矮屏 26），60 / 46 号字，行高 1.1，下面隔 8 是 22 的比分。在网页上量过 390×844：大字顶 704、比分顶 778；停稳到出字 192 毫秒 */
test('四种屏宽：大字、比分和网页在同一行；开局从停稳到出字和网页同一刻', async () => {
  for (const [W, H, safe] of [[320, 568, 0], [360, 640, 0], [390, 844, 34], [390, 867, 34], [430, 932, 34]]) for (const n of [18, 6]) {
    const v = createServer({ kind: 'first', dice: [n] }), x = rig({ kind: 'first', run: v.state(), W, H, safe, net: (t, p) => ({ ms: 100, run: v.act(t, p) }) }); await x.until('wait'); await x.go(300); x.s.flow.cast([0.1, -1]); let t = 0; for (let i = 0; i < 900 && !x.view.big; i++) await x.go(16); t = x.clock.now() - x.s.flow.landed;
    const q = x.view.big, top = +/top:(\d+)px/.exec(q.css)[1], low = H < 620, web = Math.round(H - (low ? 26 : 44) - SIZE(H) * 1.1 - 30); A.equal(q.px, SIZE(H), `${W}×${H} 字缩了`); A.ok(Math.abs(top - web) <= 1, `${W}×${H} 大字顶 ${top}，网页 ${web}`); A.ok(Math.abs(t - 192) <= 16, `${W}×${H} 出字 ${t}`); if (W === 390 && H === 844) A.equal(top, 704); x.free();
  }
});
test('先画好、先取好：等你掷以前就开始画；出来时没好就用白字，中途不换', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../run-duel/index.js'), 'utf8'), w = fs.readFileSync(path.join(__dirname, '../../run-duel/index.wxml'), 'utf8'); A.match(s, /this\._later\(\(\) => this\._letters\(\), 700\)/); A.match(s, /was && !was\.src/); A.match(w, /class="dz__pre"[^>]*bindload="onLetter"/); A.match(w, /wx:if="\{\{big\.src\}\}" class="dz__art"/);
});
