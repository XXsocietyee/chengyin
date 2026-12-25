'use strict';
// node tests/playrun/fit-320b/spell.test.js：选字在小屏上。画布是假的（字 = 一个「十」），量位置、痕迹和笔画。
const assert = require('node:assert');
const { fakeCanvas } = require('../m5-1/fake-canvas.js');
const fonts = [];
// 假画布只会写字；残笔是填出来的多边形，这里补上（奇偶规则，一行一行填）
function paint(x) {
  let L = [], done = null; const get = x.getImageData;
  x.beginPath = () => { L = []; }; x.moveTo = (a, b) => { L.push([[a, b]]); }; x.lineTo = (a, b) => { L[L.length - 1].push([a, b]); };
  x.fill = (rule) => { if (rule === 'evenodd') done = L; };
  x.getImageData = (a, b, W, H) => {
    if (!done) return get(a, b, W, H);
    const d = new Uint8ClampedArray(W * H * 4);
    for (let j = 0; j < H; j += 1) {
      const X = [], y = j + 0.5;
      done.forEach((p) => p.forEach(([x0, y0], i) => { const [x1, y1] = p[(i + 1) % p.length]; if ((y0 <= y) !== (y1 <= y)) X.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)); }));
      X.sort((m, n) => m - n);
      for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.round(X[k])); i < Math.min(W, X[k + 1]); i += 1) d[(j * W + i) * 4 + 3] = 255;
    }
    return { data: d, width: W, height: H };
  };
}
global.wx = {
  createOffscreenCanvas(o) {
    const c = fakeCanvas(o.width, o.height), get = c.getContext;
    c.getContext = (t) => { const x = get(t); if (x && !x.spy) { x.spy = true; const f = x.fillText; x.fillText = (s, ...a) => { fonts.push([s, x.font]); f(s, ...a); }; paint(x); } return x; };
    return c;
  },
  canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://a.png' }),
};
const DIR = '../../../pages/playrun/components/';
const contract = require(`${DIR}q-shell/contract.js`);
const cue = require(`${DIR}q-shell/cue.js`);
const { Clock } = require(`${DIR}q-kit/clock.js`);
const { Play } = require(`${DIR}q-spell/draw.js`);
const { tray, board, Model } = require(`${DIR}q-spell/model.js`);
const pet = require(`${DIR}q-spell/pet.js`);
const { lead } = require(`${DIR}q-kit/lead.js`);
const { web } = require(`${DIR}run-pet/bubble.js`);
const { area } = require('./area.js');
const { KITS, kit } = require('./spell/demo.js');
const { stubs } = require('../spell-2/stubs.js');

let count = 0;
const t = (name, fn) => { fn(); count += 1; console.log(`✓ ${name}`); };
const of = (k) => kit(...KITS[k]);
function open(k, look, w = 320, rows = 1) {
  const data = contract.question(k, look, { run: { enabled: true, judge: null }, stop: 2 }), ui = {}, clock = Clock();
  const play = Play({ canvas: fakeCanvas(10, 10), webgl: false, data, area: area(w, 'spell', rows), look, pal: 'default', reduced: false, clock, out: { set: (p) => Object.assign(ui, p), fire() {} } });
  const s = play.state(), { B, m } = s, D = B.RW / B.W;
  const at = (i) => { const q = i % B.co; return { x: B.px + 18 * D + q * B.cw, y: B.py + 13 * D + Math.floor(i / B.co) * B.ch }; };
  // 一格里看得见几成。inset 往里收，不算毛边
  const seen = (i, inset) => { const c = at(i); let a = 0, n = 0; for (let y = Math.ceil((c.y + inset) / 4); y * 4 < c.y + B.ch - inset; y += 1) for (let x = Math.ceil((c.x + inset) / 4); x * 4 < c.x + B.cw - inset; x += 1) { a += m.R[y * m.gw + x]; n += 1; } return a / n; };
  return { play, ui, B, m, D, at, seen, L: s.L };
}
// 残笔擦到一点不剩的题
const bald = (k) => { const c = JSON.parse(JSON.stringify(k)); c.slots.forEach((s) => { if (s.stub) { const [x, y] = s.stub.box; s.stub.d = [[x, y, x + 4, y, x + 4, y + 4]]; } }); return c; };
const each = (looks, fn) => [320, 390].forEach((w) => looks.forEach((k) => fn(w, k, `${w} ${k}`)));

t('6 末世：给好的字、服务器揭开的字开场整格都在，空位没被擦开；别的主题照旧', () => each(['survival', 'paper'], (w, look, m) => {
  const k = of('五字');
  k.slots[1] = { i: 1, kind: 'FILLED', ch: '物' };
  const g = open(k, look, w), pad = 5 * g.D;
  if (look === 'paper') { assert(g.seen(0, pad) < 0.05, m); g.play.free(); return; }
  [0, 1, 2, 4].forEach((i) => assert(g.seen(i, pad) > 0.95, `${m} 第 ${i} 格只看得见 ${g.seen(i, pad)}`));
  const v = g.play.model.vs[1];
  assert(!g.play.model.char(v) && g.seen(3, g.B.cw * 0.3) < 0.1, `${m} 空位开了 ${g.seen(3, g.B.cw * 0.3)}`);
  g.play.free();
}));
t('7 末世：没有残笔的空位四周有一圈淡的，比给好的字暗；有残笔的照网页不画圈，只剩一点的照样有；纸本、星尘没有', () => each(['survival', 'paper', 'stardust'], (w, look, m) => {
  [[of('两字'), 1], [stubs(of('两字'), '渡口'), 0], [bald(stubs(of('两字'), '渡口')), 1], [of('长句'), 1]].forEach(([k, rim]) => {
    const g = open(k, look, w);
    g.play.model.vs.filter((v) => !g.play.model.char(v)).forEach((v) => {
      const dir = new Array(8).fill(0), c = g.at(v.slot), { B } = g;
      for (let y = Math.ceil(c.y / 4); y * 4 < c.y + B.ch; y += 1) for (let x = Math.ceil(c.x / 4); x * 4 < c.x + B.cw; x += 1) { const a = Math.atan2((y * 4 - c.y) / B.ch - 0.5 - v.o[1], (x * 4 - c.x) / B.cw - 0.5 - v.o[0]), q = Math.floor((a / Math.PI + 1) * 4) % 8; dir[q] = Math.max(dir[q], g.m.R[y * g.m.gw + x]); }
      if (look !== 'survival' || !rim) assert(dir.every((r) => r === 0), `${m} 多画了`);
      else assert(dir.every((r) => r > 0.3), `${m} 第 ${v.slot} 格那圈断了 ${dir.map((r) => r.toFixed(2))}`);
    });
    g.play.free();
  });
}));
t('7 城市：缺口边上没有那圈灯管，照网页；有没有残笔、剩多少都一样', () => [320, 390].forEach((w) => {
  // 沿着缺口走一圈，最暗的那一处有多亮：有圈就处处都亮
  const low = (g, v) => { let a = 1; for (let k = 0; k < 64; k += 1) { let b = 0; [0.9, 0.94, 0.98].forEach((r) => { const q = (k / 32) * Math.PI, x = Math.round(g.B.cw * (0.5 + v.o[0] + Math.cos(q) * r * 0.39)), y = Math.round(g.B.ch * (0.5 + v.o[1] + Math.sin(q) * r * 0.374)); if (x >= 0 && y >= 0 && x < g.B.cw && y < g.B.ch) b = Math.max(b, g.m.g[(v.y + y) * g.B.RW + v.x + x]); else b = 1; }); a = Math.min(a, b); } return a; };
  const q = stubs(of('五字'), '失物招领处'), [a, b, c] = [of('五字'), q, bald(q)].map((k) => { const g = open(k, 'cyber', w), n = low(g, g.play.model.vs[0]); assert(k === q ? g.play.model.vs[0].stub : true); g.play.free(); return n; });
  assert(a === 0 && b === 0 && c === 0, `${w} ${a} ${b} ${c}`);
}));
t('8 全是拉丁字母：匾和字块都用端正的字体；汉字、数字、混着的照旧', () => each(['survival', 'cyber', 'paper', 'stardust'], (w, look, m) => {
  const abc = (word, more) => Model(contract.question(kit(word, [0, 1], more), look, {})).abc;
  assert.deepStrictEqual([abc('PORT A', 'XYZ'), abc('1987', '0245'), abc('A7', 'B3'), abc('渡口', '山上'), abc('PORT', '山')], [true, false, false, false, false]);
  fonts.length = 0;
  const k = kit('HARBOUR', [0, 1], 'TEM');
  const g = open(k, look, w);
  assert(g.ui.tiles.every((x) => /font-family:-apple-system/.test(x.style)), m);
  assert(fonts.length > 0 && fonts.every(([, f]) => /-apple-system/.test(f)), `${m} ${fonts[0]}`);
  g.play.free();
  const z = open(of('两字'), look, w);
  assert(z.ui.tiles.every((x) => !/font-family/.test(x.style)), m);
  z.play.free();
}));
t('9 星尘小格：错位收一半，还是看得出错；大格和别的主题照旧', () => {
  const gap = (look, w, word) => { // 判错以后，里面那一块比原来移了几成格宽
    const g = open(word === '四字' ? kit('失物招领', [1, 3], '山上口河门灯') : of(word), look, w), { model } = g.play, v = model.vs[0];
    model.vs.forEach((x) => g.play.tiles.tap(model.tiles.findIndex((b) => !b.v)));
    g.play.apply('play', { seq: 0, fail: 0 });
    const mid = () => { let s = 0, n = 0; const y = v.y + Math.round(g.B.ch * (0.5 + v.o[1]) - g.B.ch * 0.22); for (let x = Math.round(g.B.cw * 0.25); x < g.B.cw * 0.85; x += 1) { const a = g.m.g[y * g.B.RW + v.x + x]; s += a * x; n += a; } return s / n / g.B.cw; };
    const a = mid();
    g.play.apply('wrong', { seq: 1, fail: 0, ok: false, wrong: [String(v.i)] });
    const r = { cw: g.B.cw / g.D, by: mid() - a };
    g.play.free();
    return r;
  };
  const small = gap('stardust', 320, '四字'), big = gap('stardust', 390, '五字'), stone = gap('survival', 320, '四字');
  assert(small.cw < 60 && big.cw >= 60 && stone.cw < 60, JSON.stringify([small, big, stone]));
  assert(small.by > 0.06 && small.by < 0.1, `小格移了 ${small.by}`);
  assert(big.by > 0.13 && stone.by > 0.13, JSON.stringify([big, stone]));
});
t('10 宠物：站着的话，脚不碰字块、气泡不压匾；站不下就到字块底下露头，不说话', () => {
  let tight = 0, stand = 0;
  const g0 = open(of('五字'), 'survival'), a0 = area(320, 'spell'), foot0 = g0.B.y + (g0.B.py + g0.B.ph) / g0.D + 3, box0 = { H: a0.h, n: 8 };
  const got = pet.spot(a0, box0);
  pet.mark(a0, foot0, null, 64);
  assert.deepStrictEqual(pet.spot(a0, box0), got, '匾摆好以后自己记下沿');
  g0.play.free();
  each(['survival', 'paper'], (w, look, m) => ['五字', '两字', '长句', '英文'].forEach((k) => [1, 2, 3].forEach((rows) => {
    // 和 draw.js 同一个算法摆匾，不画
    const a = area(w, 'spell', rows), n = of(k).pool.length, a2 = { ...a, bottom: a.bottom - 2 }, side = lead(w, true, true), L2 = tray(n, a2, side), B2 = board(of(k).slots.map((x) => x.ch), a2, L2.y - 12, look, 2, side), g = { L: L2, B: B2, D: 2 };
    pet.mark(a, B2.y + (B2.py + B2.ph) / 2 + 3, null, side);
    const s = pet.spot(a, { H: a.h, n }), tag = `${m} ${k} 题面 ${rows} 行`;
    const foot = a.h - s.bottom, tall = 103.3 * s.by, right = w - s.right, low = g.B.y + (g.B.py + g.B.ph) / g.D;
    if (w === 390) { // 站位的算法照旧，跟着让开屏边以后的字块盘
      const L = tray(n, a, side);
      assert.deepStrictEqual(s, { right: Math.round(w - (L.x + L.w) - 8), bottom: Math.round(a.h - L.y + 1), by: 0.44 }, tag);
    } else if (s.tight) {
      tight += 1;
      for (let i = 0; i < n; i += 1) { const q = g.L.at(i); assert(foot - tall >= q.y + g.L.size || right - tall * 0.8 >= q.x + g.L.size, `${tag} 头碰到第 ${i} 块`); }
      assert(a.h - (foot - tall) >= 12, `${tag} 只露出 ${a.h - (foot - tall)}`);
      assert.strictEqual(cue.bad(pet, { area: a, box: { H: a.h, n }, nth: 1, hp: 5 }).line, '', tag);
    } else {
      stand += 1;
      const top = Math.min(...pet.bad.concat('HP 只剩 1 了，慢慢来。').map((line) => { const b = web(line, pet.bub, { x: right - 75 * s.by, y: foot, s: s.by, W: w, H: a.h }); return a.h - b.bottom - b.h; })); // 真宠物的气泡算法
      assert(foot <= g.L.y - 2 && top >= low, `${tag} 脚 ${foot} 字块 ${g.L.y} 气泡顶 ${top} 匾到 ${low}`);
    }
  })));
  assert(tight > 3 && stand > 3, `${tight} ${stand}`);
});
console.log(`${count} 项全过`);
