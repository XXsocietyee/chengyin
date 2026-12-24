'use strict';
// 选图自测：node chengyinhub-xcx/tests/playrun/m5-4/image.test.js
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const D = path.resolve(__dirname, '../../../pages/playrun/components/q-image');
const S = require(path.join(D, 'engine/shape.js'));
const { createModel } = require(path.join(D, 'engine/model.js'));
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const J = require('../m5/fake-judge.js');

const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
let ok = 0;
const test = (name, fn) => { fn(); ok += 1; console.log(`过  ${name}`); };

// 一局：假时钟，30 帧一秒
function game(o) {
  const log = [];
  const m = createModel(Object.assign({
    n: 4, look: 'paper', W: 390, H: 640, y0: 34, y1: 618, seed: 0, kick() {}, step() {},
    answer: (i) => log.push(['answer', i]), settle: (d) => log.push(['settle', d.ok, d.at || null]), feel: (n) => log.push(['feel', n]), busy: (on) => log.push(['busy', on]),
  }, o));
  let t = 0;
  const run = (sec) => { for (let i = 0; i < Math.round(sec * 30); i += 1) { t += 1 / 30; m.step(1 / 30, t); } };
  const draw = (P, up = true) => { m.down(1, P[0]); P.slice(1).forEach((p) => { m.move(1, p); run(1 / 30); }); if (up) m.up(1); };
  const loop = (i, k = 60) => S.ring(m.g.R[i], i, 60, 1).slice(0, k + 1).map((p) => [p[0], p[1]]);
  run(0.1);
  if (!o || !o.stay) { m.ready(new Array(m.g.n).fill(0.75)); run(0.7); }
  return { m, log, run, draw, loop, of: (k) => log.filter((x) => x[0] === k) };
}

test('画面停了几秒再画：第一笔还是圈，不会当成按住看；五秒后的示范从头演', () => {
  let away = 0; let t = 0;
  const g = game({ look: 'stardust', now: () => t + away });
  const step = (sec) => { for (let i = 0; i < Math.round(sec * 30); i += 1) { t += 1 / 30; g.m.step(1 / 30, t + away); } };
  t = g.m.now(); step(1); away = 6;                       // 六秒没走帧
  const P = g.loop(3); const inner = [g.m.g.R[3].x - g.m.g.R[3].w * 0.95, g.m.g.R[3].y - g.m.g.R[3].h * 0.95];
  g.m.down(1, inner); step(1 / 30); assert.strictEqual(g.m.g.lens.to, 0, '刚按下，还没到看的时候');
  P.slice(1).forEach((p) => { g.m.move(1, p); step(1 / 30); }); g.m.up(1); assert.strictEqual(g.of('answer').length, 1);
  const d = game({ look: 'stardust', now: () => t + away }); t = d.m.now(); away = 0;
  const run = (sec) => { for (let i = 0; i < Math.round(sec * 30); i += 1) { t += 1 / 30; d.m.step(1 / 30, t + away); } };
  d.m.demo(); run(6); away = 6; d.m.demo(); run(0.6); assert.ok(d.m.line().length > 5 && d.m.line().length < 60, '走到半路');
});
test('推近一次到位：有话贴上沿，没话停在「继续」上面的正中', () => {
  const at = (said) => { const g = game({ look: 'cyber', peak: -60, up: 100, top: 170, floor: 556, room: 616, say: () => said }); g.draw(g.loop(1)); g.m.receive({ kind: 'win', pick: 1 }); g.run(3); const a = g.of('settle')[0][2]; return [a.y + 12, a.h - 24]; };
  assert.ok(Math.abs(at(80)[0] + 60) < 0.01);
  const [y, h] = at(0); assert.ok(Math.abs(y + 170 - (170 + 556 - h) / 2) < 0.01 && y > -60, `${y} ${h}`);
});
test('2～4 张、横竖混着、五种屏幕都摆得下，不重叠，留得出画圈的缝', () => {
  [[320, 330], [360, 420], [390, 560], [430, 690], [390, 220]].forEach(([W, H]) => {
    [2, 3, 4].forEach((n) => {
      [0.45, 0.75, 1, 1.5, 2.2].forEach((a) => [0.45, 1, 2.2].forEach((b) => {
        const R = S.layout(Array.from({ length: n }, (_, i) => (i % 2 ? b : a)), 34, 34 + H, W);
        assert.strictEqual(R.length, n);
        R.forEach((r, i) => {
          assert.ok(r.w > 8 && r.h > 8 && r.x - r.w >= 12 && r.x + r.w <= W - 12 && r.y - r.h >= 33 && r.y + r.h <= 35 + H, `${W}×${H} ${n} 张 ${a}/${b}`);
          R.slice(i + 1).forEach((q) => assert.ok(Math.abs(q.x - r.x) - q.w - r.w > 14 || Math.abs(q.y - r.y) - q.h - r.h > 14, `挨得太近 ${W}×${H} ${n} ${a}/${b}`));
        });
      }));
    });
  });
});

test('圈合上才算答：每张都认得出，顺着画倒着画都行，只答一次', () => {
  [0, 1, 2, 3].forEach((i) => [false, true].forEach((back) => {
    const x = game();
    x.draw(back ? x.loop(i).reverse() : x.loop(i));
    assert.deepStrictEqual(x.of('answer'), [['answer', i]]);
    assert.strictEqual(x.m.g.ph, 'wait');
    x.draw(x.loop(0));
    assert.strictEqual(x.of('answer').length, 1, '等结果时又答了一次');
  }));
});

test('半圈、圈歪了、一笔圈住两张：散掉，不算作答', () => {
  const half = game();
  half.draw(half.loop(1, 36));
  half.run(1);
  assert.strictEqual(half.of('answer').length, 0);
  assert.strictEqual(half.m.g.ink, 1);
  assert.ok(!half.m.g.F.some((v, i) => i % 4 === 0 && v), '笔迹没散掉');
  const two = game();
  const [a, b] = two.m.g.R;
  const r = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: Math.abs(a.x - b.x) / 2 + a.w, h: a.h, a: 0 };
  two.draw(S.ring(r, 0, 80, 1).map((p) => [p[0], p[1]]));
  assert.strictEqual(two.of('answer').length, 0);
  const off = game();
  off.draw(off.loop(1).map(([x, y]) => [x, y + off.m.g.R[1].h * 0.9]));
  assert.strictEqual(off.of('answer').length, 0);
});

test('点一下、贴着图慢慢看：开镜片，不算作答', () => {
  const x = game();
  const r = x.m.g.R[2];
  x.m.down(1, [r.x, r.y]);
  x.m.up(1);
  x.run(0.4);
  assert.ok(x.m.g.lens.r > 50);
  x.draw(Array.from({ length: 80 }, (_, i) => [r.x + Math.cos(i / 6) * r.w * 0.4, r.y + Math.sin(i / 6) * r.h * 0.4]));
  assert.strictEqual(x.of('answer').length, 0);
});

test('等结果的时候看不出对错：四种材料，圈对的那张和圈错的那张一个样', () => {
  LOOKS.forEach((look) => {
    const x = game({ look });
    x.draw(x.loop(2));
    x.run(3);
    const { g } = x.m;
    assert.ok(g.ph === 'wait' && g.wait > 0 && g.wait <= 1 && g.win === 0 && g.badT === 0 && !g.bad.some(Boolean));
  });
});

test('错：坏完说一声，能接着圈；手快的先让手走；再圈对', () => {
  LOOKS.forEach((look) => {
    const x = game({ look });
    x.draw(x.loop(3));
    x.m.receive({ kind: 'wrong' });
    x.run(1);
    assert.strictEqual(x.of('settle').length, 0);
    x.draw(x.loop(2));                       // 还没演完，手已经画下一笔
    assert.deepStrictEqual(x.of('settle').map((s) => s[1]), [false]);
    assert.ok(x.m.g.bad[3] > 0);
    assert.deepStrictEqual(x.of('answer'), [['answer', 3], ['answer', 2]]);
    x.m.receive({ kind: 'win', pick: 2 });
    x.run(3.2);
    const last = x.of('settle')[1];
    assert.ok(last[1] && last[2].w > 100 && last[2].x >= 0 && last[2].x + last[2].w <= 390.01 && last[2].y + last[2].h <= 640.01);
    x.m.receive({ kind: 'win', pick: 2 });
    x.run(3.2);
    assert.strictEqual(x.of('settle').length, 2, '同一次对演了两遍');
  });
});

test('没交上：圈松开、作答还在；点一下圈着的那张，同一个答案再交', () => {
  const x = game();
  x.draw(x.loop(1));
  x.m.receive({ kind: 'back' });
  x.run(1);
  assert.strictEqual(x.m.g.ph, 'off');
  assert.strictEqual(x.m.g.pick, 1);
  x.m.down(1, [x.m.g.R[1].x, x.m.g.R[1].y]);
  x.m.up(1);
  assert.deepStrictEqual(x.of('answer'), [['answer', 1], ['answer', 1]]);
  x.m.receive({ kind: 'back' });
  x.m.rejoin(false);                         // 外壳的「再交一次」：外壳自己交，这里只把圈合上
  assert.strictEqual(x.m.g.ph, 'wait');
  assert.strictEqual(x.of('answer').length, 2);
  x.m.receive({ kind: 'back' });
  x.run(1);
  x.draw(x.loop(3));                         // 也可以改圈另一张
  assert.deepStrictEqual(x.of('answer')[2], ['answer', 3]);
});

test('示范不作答，手一碰就停；最多两次，碰过再也不演', () => {
  const x = game();
  x.m.demo();
  x.run(3.4);
  assert.strictEqual(x.of('answer').length, 0);
  x.m.demo();
  x.run(0.5);
  assert.ok(x.m.line().length > 5);
  x.draw(x.loop(0));
  assert.deepStrictEqual(x.of('answer'), [['answer', 0]]);
  x.m.receive({ kind: 'back' });
  x.run(1);
  const rest = x.m.line().length;
  x.m.demo();
  x.run(0.5);
  assert.strictEqual(x.m.line().length, rest, '碰过还在演');
  x.run(2.5);
  assert.strictEqual(x.of('answer').length, 1);
  assert.strictEqual(x.m.g.ph, 'off');
  const y = game();
  for (let i = 0; i < 2; i += 1) { y.m.demo(); y.run(5); }
  y.m.demo();
  y.run(1);
  assert.strictEqual(y.m.line().length, 0, '第三次还在演');
});

test('来电打断：这一笔不算，回到能动', () => {
  const x = game();
  x.draw(x.loop(1, 45), false);
  x.m.cancel();
  x.run(1);
  assert.strictEqual(x.of('busy').pop()[1], false);
  x.draw(x.loop(1));
  assert.strictEqual(x.of('answer').length, 1);
});

test('图没到不收手，示范先记着；重进已答对的直接是完成的样子', () => {
  const x = game({ stay: true });
  assert.strictEqual(x.m.down(1, [100, 100]), false);
  x.m.demo();
  x.m.ready([0.75, 1.5, 1, 0.6]);
  x.run(0.8);
  assert.ok(x.m.g.lens.r > 5, '图到了以后没补上示范');
  const y = game({ stay: true });
  y.m.restore({ right: 2, wrong: [0] });
  y.m.ready([1, 1, 1, 1]);
  assert.strictEqual(y.m.g.ph, 'end');
  assert.ok(y.of('settle')[0][1] && y.m.g.bad[0] > 0);
  assert.strictEqual(y.of('answer').length, 0);
});

test('减弱动态：对和错都马上是最后的样子', () => {
  const x = game({ reduced: true });
  x.draw(x.loop(2));
  x.m.receive({ kind: 'win', pick: 2 });
  x.run(0.1);
  assert.strictEqual(x.m.g.ph, 'end');
  const y = game({ reduced: true });
  y.draw(y.loop(1));
  y.m.receive({ kind: 'wrong' });
  y.run(1);
  assert.strictEqual(y.m.g.ph, 'play');
});

test('动完就停，不空转', () => {
  const x = game();
  x.run(6);
  assert.strictEqual(x.m.step(1 / 30, 100), false);
});

test('读屏：点一下就圈上', () => { const x = game(); x.m.choose(3); assert.deepStrictEqual(x.of('answer'), [['answer', 3]]); });

test('提交和现有选图逐字段一样；对错由假服务器回', () => {
  const kit = { type: 'qa', mode: 'pick', title: '哪一件？', options: ['a', 'b', 'c'].map((id) => ({ id, t: '', img: `/${id}.jpg`, alt: id })) };
  const q = C.question(kit, 'paper');
  assert.strictEqual(q.kind, 'image');
  const s = C.submit(q, { index: 1 });
  assert.deepStrictEqual(s, { via: 'kit', action: 'submit', detail: { mode: 'pick', index: 1, optionId: 'b' } });
  assert.ok(!C.receipt(J.kit(kit, s.detail, { id: 'c' }), q).all);
  assert.ok(C.receipt(J.kit(kit, C.submit(q, { index: 2 }).detail, { id: 'c' }), q).all);
});

test('图的像素不在手机里读；宠物台词不写死名字', () => {
  const src = fs.readdirSync(path.join(D, 'engine')).map((f) => fs.readFileSync(path.join(D, 'engine', f), 'utf8')).join('\n');
  assert.ok(!/getImageData/.test(src));
  const pet = require(path.join(D, 'pet.js'));
  assert.ok(!/阿蓬/.test(JSON.stringify(pet)));
  const at = pet.spot(null, { low: 700, floor: 718 }); assert.deepStrictEqual([at.right, at.bottom, at.by, at.slide.up, at.bub.bottom], [8, 0, 0.72, 25, 29]);
});

console.log(`\n${ok} 项都过`);
