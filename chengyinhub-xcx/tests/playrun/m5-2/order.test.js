'use strict';
// 排序题的逻辑：node 直接跑。不碰画布，时间手动走。
const assert = require('node:assert');
const DIR = '../../../pages/playrun/components/q-order/';
const { layout, wrap, LX, MAT } = require(DIR + 'layout.js');
const { createModel } = require(DIR + 'model.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const F = require('../m5/fake-judge.js');
const pet = require(DIR + 'pet.js');
const S = require('../../../pages/playrun/components/q-shell/layout.js');

const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const px = (font, s) => { // 汉字一个字宽，英文数字按 0.56
  const fs = parseFloat(font.split(' ')[1]);
  return Array.from(s).reduce((n, ch) => n + (ch.charCodeAt(0) < 128 ? 0.56 : 1) * fs, 0);
};
const area = (w = 390, bottom = 804, top = 179) => ({ w, h: bottom + 40, top, bottom, dpr: 2 });
const ids = (n) => 'abcdefgh'.slice(0, n).split('');
const done = [];
const t = (name, fn) => { fn(); done.push(name); };

function rig(look, over) {
  const o = Object.assign({ ids: ['d', 'b', 'a', 'c'] }, over);
  const log = [];
  const lay = layout(o.ids.map((id) => `${id}这一条`), area(), look, 'x', px);
  const m = createModel(Object.assign({ lay, on: (name, d) => log.push([name, d]) }, o));
  let T = 0;
  const run = (sec) => { for (let i = Math.round(sec / 0.0165); i > 0; i -= 1) { T += 0.0165; m.tick(0.0165, T); } };
  const of = (name) => log.filter((x) => x[0] === name).map((x) => x[1]);
  const X = LX + lay.cx;
  const swipe = (sec, to) => {
    const y = m.g.tool.y - 10;
    assert(m.down([X, y]));
    for (let i = 1; i <= 20; i += 1) { m.drag([X, y + ((to || lay.top + lay.H + 40) - y) * i / 20]); run(sec / 20); }
  };
  return { idle: (sec) => { T += sec; }, m, g: m.g, lay, log, run, of, swipe, X };
}

t('答错以后按一下工具：痕迹收掉，也说一声手来了', () => { const r = rig('survival'); r.run(2.5); r.swipe(0.4); r.m.receipt({ ok: false, wrong: ['b', 'a'], seq: 1 }); r.m.up(); r.run(4); assert(r.g.over); r.log.length = 0; assert(r.m.down([r.m.g.tool.x, r.m.g.tool.y - 8])); assert.deepStrictEqual(r.of('busy'), [true, false]); assert(!r.g.over); });
LOOKS.forEach((look) => {
  t(`${look}：捋完接不上，再碰它：工具贴着最后一条底边等痕迹散完，才弹回上面（照网页）`, () => {
    const r = rig(look, { ids: ['a', 'b', 'd', 'c'] });
    r.run(2.5); r.swipe(0.4); r.m.receipt({ ok: false, wrong: ['d'], seq: 1 }); r.m.up(); r.m.run();
    for (let i = 0; i < 600 && !r.g.over; i += 1) r.run(0.0165);
    r.run(2); assert(r.g.over);
    r.m.down([r.X, r.g.tool.y - 5]); r.m.up();
    let n = 0;
    for (r.run(0.0165); r.g.clr; r.run(0.0165)) { n += 1; assert.strictEqual(r.g.tool.y, r.g.end); }
    assert(n > 3, '痕迹没在散');
    r.run(2); assert(Math.abs(r.g.tool.y - r.lay.top - 30) < 14, '没弹回去');
  });
});

LOOKS.forEach((look) => {
  t(`${look}：回执没到，工具停在第一道缝前面，不露对错`, () => {
    const r = rig(look);
    r.run(2.5);
    assert.strictEqual(r.g.ph, 'play');
    r.swipe(1);
    r.run(4);
    assert.deepStrictEqual(r.of('answer'), [{ order: ['d', 'b', 'a', 'c'] }]);
    assert(r.g.front < r.lay.top + r.lay.h, '越过了第一道缝');
    assert(r.g.tool.y < r.lay.top + r.lay.h + 6);
    assert.deepStrictEqual([Object.keys(r.g.fault).length, r.of('settle').length, r.of('step').length], [0, 0, 0]);
  });
  t(`${look}：结果一到，断开的缝同一刻一起裂；捋完才说错，条还在原位，能接着换`, () => {
    const r = rig(look, { ids: ['a', 'b', 'd', 'c'] });
    r.run(2.5);
    r.swipe(0.4);
    r.m.receipt({ ok: false, wrong: ['d', 'c'], seq: 1 });
    r.run(0.0165);
    assert.deepStrictEqual([Object.keys(r.g.fault), new Set(Object.values(r.g.fault)).size, r.of('feel').filter((x) => x === 'seam').length], [['2', '3'], 1, 1]);
    for (let i = 0; i < 400 && !r.g.over; i += 1) {
      assert.deepStrictEqual([r.of('settle').length, r.of('feel').includes('wrong')], [0, false]);
      r.run(0.0165);
    }
    assert.strictEqual(r.of('feel').filter((x) => x === 'wrong').length, 1, '捋到底那一刻才说「错」');
    r.run(2);
    assert.deepStrictEqual(r.of('settle'), [{ seq: 1, ok: false }]);
    assert.deepStrictEqual(r.m.order(), ['a', 'b', 'd', 'c']);
    r.m.phase('play');
    assert(r.m.down([100, r.m.at(2).y + 10]));
    assert.strictEqual(Object.keys(r.g.fault).length, 0);
    r.m.drag([100, r.m.at(2).y + 10 + r.lay.h]);
    r.run(0.5);
    r.m.up();
    r.run(1);
    assert.deepStrictEqual(r.m.order(), ['a', 'b', 'c', 'd']);
  });
  t(`${look}：答对捋到底，合上以后才算完`, () => {
    const r = rig(look, { ids: ['a', 'b', 'c'] });
    r.run(2.5);
    r.swipe(0.6);
    r.m.receipt({ ok: true, wrong: null, seq: 3 });
    r.run(3);
    assert(r.g.go > 0);
    assert.strictEqual(r.of('settle').length, 0);
    r.m.done();
    assert.deepStrictEqual(r.of('settle'), [{ seq: 3, ok: true }]);
    assert.deepStrictEqual(r.of('step').map((x) => x.n), [1, 2, 3]);
  });
});

t('碰一下工具不算交', () => {
  const r = rig('paper');
  r.run(2.5);
  r.m.down([r.X, r.g.tool.y - 10]);
  r.run(0.3);
  r.m.up();
  r.run(1);
  assert.strictEqual(r.of('answer').length, 0);
  const y = r.g.tool.y;
  r.run(2);
  assert.strictEqual(r.g.tool.y, y);
  r.m.down([100, r.lay.top + r.lay.h * 2.5]); r.run(0.6); r.m.up(); r.run(1);
  assert(r.g.front < r.lay.top, '挪条以后痕迹要散');
  assert.strictEqual(r.of('answer').length, 0);
});
t('没到第一道缝就松手：停住，不交；接着捋才交', () => {
  const r = rig('paper');
  r.run(2.5);
  r.swipe(0.3, r.lay.top + r.lay.h * 0.8 - 20);
  r.m.up();
  const y = r.g.tool.y;
  r.run(3);
  assert.deepStrictEqual([r.of('answer').length, r.g.tool.y], [0, y]);
  r.swipe(0.4);
  assert.strictEqual(r.of('answer').length, 1);
});
t('结果没到就松手：工具停在松手的地方；结果一到就裂，工具从那里自己捋完，一步不往回；再挪条就散', () => {
  [[1.5, 0], [0.75, 1]].forEach(([to, late]) => { // 捋过缝再松手；结果没到就松手
    const r = rig('paper', { ids: ['b', 'a', 'c', 'd'] });
    r.run(2.5);
    r.swipe(0.4, r.lay.top + r.lay.h * (to + 0.4));
    const y0 = r.g.tool.y;
    if (late) { r.m.up(); r.run(1); assert.strictEqual(r.g.tool.y, y0); }
    r.m.receipt({ ok: false, wrong: ['d', 'a'], seq: 1 });
    if (!late) r.m.up();
    r.run(0.0165);
    assert.deepStrictEqual(Object.keys(r.g.fault), ['1', '3']);
    for (let i = 0, y = y0; i < 400 && !r.g.over; i += 1) { r.run(0.0165); assert(r.g.tool.y >= y, '往回走了'); ({ y } = r.g.tool); }
    r.run(2);
    assert.deepStrictEqual([r.of('settle'), r.of('busy').pop()], [[{ seq: 1, ok: false }], false]);
    r.m.phase('play');
    assert(r.m.down([100, r.lay.top + r.lay.h * 2.6]));
    r.m.up(); r.run(1);
    assert.deepStrictEqual([Object.keys(r.g.fault).length, r.of('settle').length], [0, 1]);
  });
});
t('等结果时条拿不动；点「从头捋到尾」替他捋完', () => {
  const r = rig('survival');
  r.run(2.5);
  r.swipe(0.3, r.lay.top + r.lay.h);
  r.m.up();
  assert.strictEqual(r.m.down([100, r.lay.top + r.lay.h * 2.5]), false);
  r.run(1);
  r.m.receipt({ ok: false, wrong: null, seq: 1 });
  r.m.run();
  r.run(4);
  assert.strictEqual(r.of('settle').length, 1);
  assert.strictEqual(r.of('answer').length, 1);
});
t('没说断在哪：结果一到整张一起松', () => {
  const r = rig('cyber');
  r.run(2.5);
  r.swipe(0.3);
  r.m.receipt({ ok: false, wrong: null, seq: 1 });
  r.run(0.0165);
  assert.strictEqual(new Set(Object.values(r.g.fault)).size, 1);
  assert.strictEqual(Object.keys(r.g.fault).length, 3);
});
t('没交上：痕迹收掉，顺序留着，再交一模一样', () => {
  const r = rig('stardust');
  r.run(2.5);
  r.m.tap(0);
  r.m.tap(2);
  r.run(1);
  r.swipe(0.4);
  r.m.fail();
  r.run(1.5);
  assert.strictEqual(r.g.sent, null);
  assert(r.g.front < r.lay.top);
  r.m.run();
  r.run(1);
  const a = r.of('answer');
  assert.strictEqual(a.length, 2);
  assert.strictEqual(JSON.stringify(a[0]), JSON.stringify(a[1]));
});
t('点着也能排：点起一条，再点一个位置；点工具就交', () => {
  const r = rig('paper');
  r.run(2.5);
  r.m.tap(2); // a 到最前
  r.m.tap(0);
  r.m.tap(1); // d 到最后
  r.m.tap(3);
  assert.deepStrictEqual(r.m.order(), ['a', 'b', 'c', 'd']);
  r.m.run();
  r.run(0.2);
  assert.deepStrictEqual(r.of('answer'), [{ order: ['a', 'b', 'c', 'd'] }]);
});
t('减弱动态：不做示范，条一直整整齐齐', () => {
  const r = rig('paper', { reduced: true });
  r.run(1);
  const y = r.m.at(1).y;
  assert.strictEqual(r.m.demo(), false);
  r.run(0.5);
  assert.strictEqual(r.m.at(1).y, y);
});
t('示范只演动作：不换位置、不交；手一碰就停', () => {
  const r = rig('paper');
  r.run(2.5);
  r.idle(30); // 玩家半分钟没动，画面早停了
  assert.strictEqual(r.m.demo(), true);
  r.run(0.7);
  assert(r.m.at(1).y > r.lay.top + r.lay.h + 10, '没提起来');
  r.m.down([100, r.lay.top + 5]);
  assert.strictEqual(r.g.demo, null);
  r.m.up();
  r.run(2);
  assert.strictEqual(r.m.demo(), true);
  r.run(3);
  assert.deepStrictEqual(r.m.order(), ['d', 'b', 'a', 'c']);
  assert.strictEqual(r.of('answer').length, 0);
});
t('来电打断：放下就是放下，不卡在手里', () => {
  const r = rig('stardust');
  r.run(2.5);
  r.m.down([100, r.lay.top + 10]);
  r.m.drag([100, r.lay.top + 60]);
  r.run(0.2);
  r.m.up();
  r.m.up();
  r.run(3);
  assert.strictEqual(r.g.hold, null);
  r.g.s.forEach((s) => assert.strictEqual(s.y, r.lay.top + s.slot * r.lay.h));
  assert.deepStrictEqual(r.of('busy'), [true, false]);
});
LOOKS.forEach((look) => [false, true].forEach((reduced) => t(`${look}${reduced ? '，减弱动态：捋到底马上说演完，宠物和那句话不再等' : '：捋到底照平常等一会儿再说演完'}`, () => {
  const r = rig(look, { reduced });
  r.run(2.5); r.swipe(0.4); r.m.receipt({ ok: false, wrong: ['b'], seq: 1 }); r.m.up();
  for (let i = 0; i < 600 && !r.g.over; i += 1) r.run(0.0165);
  assert(r.g.over);
  let n = 0;
  while (!r.of('settle').length && n < 200) { r.run(0.0165); n += 1; }
  const want = reduced ? 0 : { paper: 1.35, survival: 0.3, cyber: 0.55, stardust: 1.3 }[look];
  assert(Math.abs(n * 0.0165 - want) < 0.035, `等了 ${(n * 0.0165).toFixed(2)} 秒`);
})));
t('减弱动态：打开就能动', () => {
  const r = rig('cyber', { reduced: true });
  r.run(0.05);
  assert.strictEqual(r.g.ph, 'play');
  assert.strictEqual(r.g.s[0].a, 1);
});
t('重进：按做过的顺序摆；坏数据退回原样', () => {
  assert.deepStrictEqual(rig('paper', { order: ['a', 'b', 'c', 'd'], solved: true }).m.order(), ['a', 'b', 'c', 'd']);
  assert.strictEqual(rig('paper', { solved: true }).g.ph, 'done');
  assert.deepStrictEqual(rig('paper', { order: ['a', 'b', 'x', 'd'] }).m.order(), ['d', 'b', 'a', 'c']);
});
t('跳到演完：错和对都给结果', () => {
  const a = rig('paper');
  a.run(2.5); a.swipe(0.3); a.m.receipt({ ok: false, wrong: ['b'], seq: 1 });
  assert.strictEqual(a.m.skip(), false);
  a.run(0.1);
  assert.strictEqual(a.of('settle').length, 1);
  const b = rig('paper');
  b.run(2.5); b.swipe(0.3); b.m.receipt({ ok: true, wrong: null, seq: 1 });
  assert.strictEqual(b.m.skip(), true);
});
t('和合同对得上：真判题器走一遍错再对', () => {
  const kit = { type: 'sort', prompt: '先后', items: ['d', 'b', 'a', 'c'].map((id) => ({ id, label: id })) };
  let st = { run: { enabled: true }, stop: 3 };
  const data = C.question(kit, 'paper', st);
  const r = rig('paper');
  const judge = () => {
    st = F.check(st, C.submit(data, r.of('answer').pop()).payload, ['a', 'b', 'c', 'd']);
    const q = C.receipt(kit, data, st);
    r.m.receipt(q);
    return q;
  };
  r.run(2.5); r.m.run(); r.run(0.5);
  assert.strictEqual(judge().ok, false);
  r.run(4);
  assert.deepStrictEqual(Object.keys(r.g.fault), ['1', '2', '3']);
  r.m.tap(2); r.m.tap(0); r.m.tap(1); r.m.tap(3);
  r.run(1); r.m.run(); r.run(0.5);
  assert.strictEqual(judge().all, true);
  r.run(4);
  assert(r.g.go > 0);
});
t('2～8 条、每条 40 字，320 / 390 / 430 宽都放得下，字不小于 11 px', () => {
  const long = '她把录音机抱到窗台上，喇叭朝着河，等对岸的灯灭了又亮，才按下去，一直听到天快亮为止'.slice(0, 40);
  assert.strictEqual(long.length, 40);
  [[320, 528, 170], [390, 804, 179], [430, 892, 190]].forEach(([w, bottom, top]) => LOOKS.forEach((look) => {
    for (let n = 2; n <= 8; n += 1) {
      const L = layout(ids(n).map(() => long), area(w, bottom, top), look, 'x', px);
      assert(L.top >= top && L.top + L.H <= bottom, `${w} ${look} ${n} 出界`);
      assert(L.fs >= 11, `${w} ${look} ${n} 条字只有 ${L.fs}`);
      L.L.forEach((rows) => {
        assert(rows.length * L.lh <= L.h, `${w} ${look} ${n} 条太高：${rows.length} 行 ${L.lh} > ${L.h}`);
        rows.forEach((s) => assert(px(L.font, s) <= L.tw + L.fs, `${s} 太宽`));
        assert.strictEqual(rows.join(''), long);
      });
    }
  }));
});
t('折行：英文数字不拆，标点不在行首，超长的单词才拆', () => {
  const w = (s) => s.length * 10;
  assert.deepStrictEqual(wrap(w, '到了1998年，走', 60), ['到了1998', '年，走']);
  assert(wrap(w, '一二三四五六，七', 60).every((l) => !/^，/.test(l)));
  assert(wrap(w, 'abcdefghijklmnop', 60).every((l) => l.length <= 6));
});
t('宠物的话不写死名字；排得满就只露头', () => {
  assert(!/阿蓬/.test(JSON.stringify(pet)));
  assert.strictEqual(pet.spot(area(), { top: 283, h: 92, n: 4 }).tight, false);
  assert.strictEqual(pet.spot(area(), { top: 217, h: 72, n: 8 }).tight, true);
});
t('大字答对以前不出现在组件的任何文字里', () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(require.resolve(DIR + 'index.js'), 'utf8');
  assert.strictEqual((js.match(/data\.word/g) || []).length, 1); // 只有 follow() 里、判对以后那一处
  assert(/if \(r\.all \|\| \(r\.ok && data\)\) game\.setWord\(data\.word\)/.test(js));
  assert(!/console\./.test(js + fs.readFileSync(require.resolve(DIR + 'draw.js'), 'utf8')));
});
// ---- 答错以后露出错位的字：假画布跑真的 draw.js，记下画过哪些字 ----
const { createOrder } = require(DIR + 'draw.js');
const { createStrips, palette } = require(DIR + 'strips.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');
const { fakeClock } = require('../../../pages/playrun/core/clock.js');
const WORD = '末班船';
const rowOf = (y) => (y * 7) % 251; // 假的字形：每一行一个深浅，裁到哪一段看得出来
function paper2d(texts) {
  const img = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const own = {
    measureText: (s) => ({ width: Array.from(s).length * 14 }),
    fillText: (s) => texts.push(s),
    createImageData: img,
    getImageData(_x, _y, w, h) {
      const m = img(w, h);
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) m.data[(y * w + x) * 4 + 3] = rowOf(y);
      return m;
    },
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(own, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
function board(look, over) {
  const texts = [];
  const doc = { createElement: () => { const c = { ownerDocument: doc, width: 1, height: 1 }; const x = paper2d(texts); c.getContext = () => x; return c; } };
  const clock = fakeClock(45);
  const log = [];
  const game = createOrder(Object.assign({
    canvas: doc.createElement(), clock, look, pal: 'default', area: Object.assign(area(320, 480), { dpr: 1 }), on: (n, d) => log.push([n, d]),
    data: Object.assign({ items: ['d', 'b', 'a', 'c'].map((id) => ({ id, label: `${id}一条` })), word: '', peek: null }, over),
  }, over && over.reduced ? { reduced: true } : null));
  const run = (sec) => { for (let i = Math.round(sec / 0.045); i > 0; i -= 1) clock.adv(45); };
  const until = (f, sec) => { for (let i = Math.round(sec / 0.045); i > 0 && !f(); i -= 1) clock.adv(45); assert(f(), `等不到 ${f}`); };
  const drew = () => Array.from(WORD).some((c) => texts.includes(c));
  return { clock, game, g: game.model.g, L: game.layout, log, run, until, drew };
}
const PEEK = { text: WORD, at: { a: 0, b: 1, c: 2, d: 3 } };
const MISS = { ok: false, wrong: ['b', 'a', 'c'], seq: 1 };
const swept = (b) => { b.until(() => b.g.ph === 'play' && !b.g.clr, 6); b.game.model.run(); b.game.kick(); b.run(1.2); };

['paper', 'survival', 'stardust'].forEach((look) => t(`${look}：每条裁到的是自己该有的那一段`, () => {
  const lay = layout(['一', '二', '三'], area(), look, 'x', px);
  const C2 = colors(look, 'default');
  const make = (w, h) => { const canvas = { width: Math.ceil(w), height: Math.ceil(h) }; return { canvas, ctx: paper2d([]), free() {} }; };
  const S = createStrips(Object.assign({}, lay, { C: C2, K: palette(C2), make, font: '14px x' }));
  const parts = lay.L.map((l, i) => S.mk(i, lay.h, [l]));
  const at = [2, 0, 1];
  let bloomed = 0;
  S.wordJobs(WORD, parts.map((p, i) => [() => p, at[i] * lay.h]), () => { bloomed += 1; }).forEach((f) => f());
  assert.strictEqual(bloomed, 1);
  parts.forEach((p, i) => {
    const k = p.rh >> 1;
    const got = p.M[k * p.rw + (p.rw >> 1)];
    assert(Math.abs(got - rowOf(at[i] * lay.h * 2 + k) / 255) < 1e-6, `第 ${i} 条裁错了`);
  });
}));
LOOKS.forEach((look) => t(`${look}：开场只有最上面那条露出自己那一截；挪过条就收，一个字都没画`, () => {
  const lay = layout(['一', '二', '三'], area(), look, 'x', px);
  const C2 = colors(look, 'default');
  const path = [];
  const make = (w, h) => { const c = paper2d([]); const x = new Proxy(c, { get: (o, k) => (k === 'lineTo' ? (...p) => path.push(p) : o[k]), set: (o, k, v) => { o[k] = v; return true; } }); return { canvas: { width: Math.ceil(w), height: Math.ceil(h) }, ctx: x, free() {} }; };
  const S = createStrips(Object.assign({}, lay, { C: C2, K: palette(C2), make, font: '14px x' }));
  const parts = lay.L.map((l, i) => S.mk(i, lay.h, [l]));
  path.length = 0;
  S.firstJob(parts[0]);
  assert(path.length > 40 && path.every(([x, y]) => x > 26 && x < 26 + lay.cw && y > 0 && y < lay.h), '那一笔出了自己那一条');
  const full = (p) => p.M.some((v) => v > 0);
  assert.deepStrictEqual([full(parts[0]), full(parts[1]), parts[0].solo], [true, false, true]);
  S.solo(parts[0]);
  assert.deepStrictEqual([full(parts[0]), parts[0].solo], [false, false]);
  const b = board(look);
  b.until(() => b.g.ph === 'play' && !b.g.clr, 6);
  assert(!b.drew());
  swept(b);
  b.game.receipt(MISS); b.game.setPeek(PEEK);
  b.until(() => b.g.over, 12);
}));
LOOKS.forEach((look) => t(`${look}：第一次错，缝先裂，错位的字做好了工具才过第一道缝；判以前一个字都没画`, () => {
  const b = board(look);
  swept(b);
  const line = b.L.top + b.L.h;
  assert(b.g.waiting && b.g.front < line && !b.drew());
  b.game.receipt(MISS);
  b.game.setPeek(PEEK);
  b.run(0.18);
  assert(b.drew());
  assert(b.g.front < line, '字还没做好就过去了');
  assert.deepStrictEqual(Object.keys(b.g.fault), ['1', '2', '3']);
  b.until(() => b.g.over, 6);
  b.run(1.6);
  assert.deepStrictEqual(b.log.filter((x) => x[0] === 'settle').map((x) => x[1]), [{ seq: 1, ok: false }]);
  assert.strictEqual(b.game.word, ''); // 读屏念的那个词，答对才有
  b.game.model.down([100, b.L.top + 10]);
  b.game.kick();
  b.run(0.5);
  assert(b.g.front < b.L.top && !Object.keys(b.g.fault).length, '手一动没散');
  b.game.free();
}));
t('没有 peek：和以前一样，一个字都不画', () => {
  const b = board('paper');
  swept(b);
  b.game.receipt(MISS);
  b.game.setPeek(null);
  b.until(() => b.g.over, 4);
  b.run(1.6);
  assert(!b.drew());
});
t('重进时已经错过：打开就备好字；再错、再对都接得上', () => {
  const b = board('paper', { peek: PEEK });
  b.until(() => b.g.ph === 'play' && !b.g.clr, 6);
  assert(b.drew());
  assert.strictEqual(b.game.word, '');
  swept(b);
  b.game.receipt(MISS);
  b.game.setPeek(Object.assign({}, PEEK)); // 同一份重复给，不重做
  b.until(() => b.g.over, 2);
  b.run(1.5);
  b.g.s.forEach((s) => { s.slot = PEEK.at[s.id]; });
  b.game.model.run();
  b.game.kick();
  b.run(2);
  b.game.receipt({ ok: true, wrong: null, seq: 2 });
  b.game.setWord(WORD);
  assert.strictEqual(b.game.word, WORD);
  b.until(() => b.g.ph === 'done', 9);
});
t('减弱动态、跳到演完：错位的字也露得出来', () => {
  const b = board('survival', { peek: PEEK, reduced: true });
  swept(b);
  b.game.receipt(MISS);
  b.game.skip();
  b.run(0.2);
  assert(b.g.over && b.g.front > b.L.top + b.L.H);
  assert.deepStrictEqual(Object.keys(b.g.fault), ['1', '2', '3']);
});
t('错位的字不进读屏和状态', () => {
  const js = require('node:fs').readFileSync(require.resolve(DIR + 'index.js'), 'utf8');
  assert.strictEqual((js.match(/peek/gi) || []).length, 2); // 只有 follow() 里转给画布那一行
  assert(/else if \(data\) game\.setPeek\(data\.peek\);/.test(js));
});
t('组件发出去的 answer，外壳和合同接得住', () => {
  let def = null;
  const was = global.Component;
  global.Component = (d) => { def = d; };
  require(DIR + 'index.js');
  global.Component = was;
  const kit = { type: 'sort', prompt: '先后', items: ['b', 'a'].map((id) => ({ id, label: id })) };
  const out = [];
  def.methods.hear.call({ on: true, triggerEvent: (n, d) => out.push([n, d]) }, 'answer', { order: ['a', 'b'] });
  assert.strictEqual(out[0][0], 'answer');
  for (const step of [true, false]) {
    const q = C.question(kit, 'paper', step ? { run: { enabled: true, words: [] }, stop: 3 } : {});
    const s = C.submit(q, out[0][1].answer);
    assert(s && JSON.stringify(s).includes('["a","b"]'), '外壳收不到顺序');
  }
});
t('地方够的时候，和网页落在同一处', () => {
  const m = (f, x) => Array.from(x).length * parseFloat(/([\d.]+)px/.exec(f)[1]);
  const four = ['有人捡起它，送到这儿', '船笛响了，她跑下船去', '姑娘坐下来，按了录音', '座位空了，带子还在转'];
  // 网页：题面底 155，条顶 283（390×844）。top 由外壳给，排序是题面底 + 24
  const f = { w: 390, h: 844, bottom: 806 };
  assert.strictEqual(layout(four, S.area(Object.assign({ qTop: 0, qMax: 999 }, f), 155, 'order'), 'stardust', 'x', m).top, 283);
  for (const top of [160, 207, 300, 420]) {
    const L = layout(four, { w: 390, h: 844, top, bottom: 828 }, 'stardust', 'x', m);
    assert(L.top >= top + 38 && L.top + L.H <= 828, String(top));
  }
});
LOOKS.forEach((look) => {
  // review 09-A：手早就到底，结果晚一秒来，原来停在第一道缝等满 60 秒
  t(`${look}：捋到底松手，结果晚到，自己走完；对错都一样`, () => {
    [60, 600, 1000, 3000].forEach((late) => [true, false].forEach((ok) => {
      const r = rig(look, { ids: ['a', 'b', 'd', 'c'] });
      r.run(2.5);
      r.swipe(1.2);
      r.m.up();
      r.run(late / 1000);
      assert(r.g.front < r.lay.top + r.lay.h, '没结果就过了第一道缝');
      r.m.receipt({ ok, wrong: ok ? null : ['d', 'c'], seq: 1 });
      r.run(5);
      assert(r.g.over, `${late} 毫秒到：没走完`);
      if (!ok) assert.strictEqual(r.of('settle').length, 1);
    }));
  });
  t(`${look}：只捋到一半松手，停着；五秒没动示范一下，痕迹不往前走，再捋接着走`, () => {
    const r = rig(look);
    r.run(2.5);
    r.swipe(0.4, r.lay.top + r.lay.h * 1.5);
    r.m.receipt({ ok: true, seq: 1 });
    r.run(0.6);
    r.m.up();
    r.run(0.3);
    const [front, y] = [r.g.front, r.g.tool.y];
    let most = 0;
    for (let i = 0; i < 380; i += 1) { r.run(0.0165); most = Math.max(most, r.g.tool.y - y); }
    assert(most > 8, `没示范：${most}`);
    assert(!r.g.over && Math.abs(r.g.front - front) < 0.5, '示范把痕迹带走了');
    r.run(1);
    assert(Math.abs(r.g.tool.y - y) < 0.5, '示范完没回原处');
    r.swipe(1);
    r.m.up();
    r.run(3);
    assert(r.g.over);
  });
});
LOOKS.forEach((look) => [false, true].forEach((reduced) => t(`${look}${reduced ? '，减弱动态' : ''}：手按着，结果晚来，放行以后一帧最多走 16，到底不比原来晚`, () => {
  const WAS = { stardust: 479, paper: 495, survival: 396, cyber: 396 }[look]; // 改以前从结果到了数到底，毫秒，加一帧
  [600, 900, 1600].forEach((late) => {
    const r = rig(look, { reduced }), top = 1500 / 16.5; let sent = 0, got = 0, over = 0, most = 0, now = 0; r.run(2.5);
    const y0 = r.g.tool.y - 8, y1 = r.lay.top + r.lay.H + 38; r.m.down([r.X, y0]);
    for (let i = 1; i < 400 && !over; i += 1) {
      const u = Math.min(1, i / top); r.m.drag([r.X, y0 + (y1 - y0) * (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2)]);
      if (!sent && r.of('answer').length) sent = now; if (sent && !got && now - sent >= late) { r.m.receipt({ ok: false, wrong: ['b'], seq: 1 }); got = now; }
      const was = r.g.tool.y; r.run(0.0165); now += 16.5; if (r.g.over) over = now; else most = Math.max(most, Math.abs(r.g.tool.y - was));
    }
    assert(over, '没到底'); assert(most <= 16, `一帧跳了 ${most}`); assert(over - got <= WAS, `晚 ${late}：${over - got} 才到底`);
  });
})));
[true, false].forEach((early) => t(`手一直按着等在缝前，${early ? '结果先到、错位的字晚半秒' : '字早备好、结果晚半秒'}：放行以后慢慢跟上手，一帧不跳`, () => {
  let ready = !early;
  const none = () => {};
  const r = rig('stardust', { fx: new Proxy({ ready: () => ready }, { get: (o, k) => (k in o ? o[k] : none) }) });
  const res = () => r.m.receipt({ ok: false, wrong: ['b', 'a', 'c'], seq: 1 });
  r.run(2.5);
  r.swipe(0.4);
  if (early) res();
  r.run(0.5);
  const from = r.g.tool.y;
  assert(from < r.lay.top + r.lay.h + 1, '没等就过了第一道缝');
  if (early) ready = true; else res();
  let most = 0;
  for (let i = 0; i < 40; i += 1) { const y = r.g.tool.y; r.run(0.0165); most = Math.max(most, r.g.tool.y - y); }
  assert(r.g.tool.y - from > 150, `没跟上手：${r.g.tool.y - from}`);
  assert(most < (r.g.tool.y - from) * 0.3, `一帧跳了 ${most}`);
}));
// 网页 kinds/order/kind.js：工具一路跟着手，走过一道缝裂一道，前沿到底那一刻才说「错」。同一只手，两边差不能超过两帧
LOOKS.forEach((look) => t(`${look}：第一次答错，「错」和网页同一刻，都从捋到底算，差不过两帧`, () => {
  const b = board(look), F = 1 / 60, { L, g } = b, q = MAT[look], m = b.game.model;
  b.until(() => g.ph === 'play' && !g.clr, 6); b.run(0.5);
  const y0 = g.tool.y - 8, y1 = L.top + L.H + 38, hand = (u) => y0 + (y1 - y0) * (u < 0.5 ? 2 * u * u : 1 - Math.pow(2 - 2 * u, 2) / 2);
  const web = { y: g.tool.y, front: L.top - 10, past: {}, at: 0 }, rest = g.tool.y;
  const sag = (T) => Object.values(web.past).reduce((n, f) => { const a = Math.min(1, (T - f) / (look === 'survival' ? 0.1 : look === 'cyber' ? 0.08 : 0.9)); return n + q.gap * a * (look === 'survival' ? 1 : a * (2 - a)); }, 0);
  assert(m.down([LX + L.cx, y0])); let mine = 0, asked = false;
  for (let i = 1; i <= 240 && !(mine && web.at); i += 1) {
    const T = i * F, y = hand(Math.min(1, T / 1.5)), end = L.top + L.H + 8 + sag(T);
    m.drag([LX + L.cx, y]); b.game.kick(); b.clock.adv(1000 / 60);
    if (!asked && b.log.some((x) => x[0] === 'answer')) { asked = true; b.game.receipt(MISS); b.game.setPeek(PEEK); }
    if (!mine && b.log.some((x) => x[0] === 'feel' && x[1] === 'wrong')) mine = T;
    if (web.at) continue;
    web.y = Math.max(rest, Math.min(end, y + (rest - y0) * Math.exp(-6 * T)));
    let nf = Math.min(web.y, web.front + q.vmax * F); if (web.y >= end - 1 && nf > end - 1) nf = end + 2;
    for (let k = 1; k < L.n; k += 1) if (web.front < L.top + k * L.h && nf >= L.top + k * L.h) web.past[k] = T;
    web.front = nf; if (nf > end) web.at = T;
  }
  assert(mine && web.at && Math.abs(mine - web.at) <= 2.01 * F, `网页 ${Math.round(web.at * 1000)}，小程序 ${Math.round(mine * 1000)}`);
  assert.deepStrictEqual([b.log.filter((x) => x[1] === 'wrong').length, b.log.filter((x) => x[1] === 'seam').length], [1, 1]);
}));
t('裂开以后没捋完就去挪条：从挪的那一刻说「错」，只说一次', () => {
  const r = rig('paper'); r.run(2.5); r.swipe(0.4, r.lay.top + r.lay.h * 0.9); r.m.up(); r.m.receipt({ ok: false, wrong: ['b'], seq: 1 }); r.run(0.0165);
  assert(!r.of('feel').includes('wrong')); r.m.down([100, r.lay.top + r.lay.h * 2.6]); r.m.up(); r.run(1);
  assert.deepStrictEqual([r.of('feel').filter((x) => x === 'wrong').length, r.of('settle').length], [1, 1]);
});
LOOKS.forEach((look) => t(`${look}：痕迹散了马上示范，工具照样走回去，不停在半空`, () => {
  const b = board(look);
  b.until(() => b.g.ph === 'play' && !b.g.clr, 6);
  const { tool } = b.g, home = tool.y;
  tool.y = home + 200; tool.vy = 0;
  assert.strictEqual(b.game.model.demo(), true); b.game.kick(); b.run(1);
  assert(b.g.demo && Math.abs(tool.y - home) < 20, `示范到一半工具还在 ${tool.y - home}`);
  b.run(3); b.g.moved = true; tool.y += 60;
  assert.strictEqual(b.game.model.demo(), false, '工具自己演的，要等它回到位');
}));
console.log(done.map((n) => `✓ ${n}`).join('\n') + `\n${done.length} 项全过`);
