'use strict';
// 排序题的逻辑：node 直接跑。不碰画布，时间手动走。
const assert = require('node:assert');
const DIR = '../../../pages/playrun/components/q-order/';
const { layout, wrap, LX } = require(DIR + 'layout.js');
const { createModel } = require(DIR + 'model.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const F = require('../m5/fake-judge.js');
const pet = require(DIR + 'pet.js');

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
  t(`${look}：只在断开的那道缝裂开，捋完才说错，条还在原位，能接着换`, () => {
    const r = rig(look, { ids: ['a', 'b', 'd', 'c'] });
    r.run(2.5);
    r.swipe(0.4);
    r.m.receipt({ ok: false, wrong: ['d', 'c'], seq: 1 });
    let first = 0;
    for (let i = 0; i < 400 && !r.g.over; i += 1) {
      r.run(0.0165);
      if (!first && Object.keys(r.g.fault).length) first = r.g.front;
      if (!r.g.over) assert.strictEqual(r.of('settle').length, 0);
    }
    assert(first > r.lay.top + 2 * r.lay.h - 8 && first < r.lay.top + 3 * r.lay.h, `裂在 ${first}`);
    assert.deepStrictEqual(Object.keys(r.g.fault), ['2', '3']);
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
  assert(r.g.front < r.lay.top);
});
t('交了松手也会自己捋完；等结果时条拿不动', () => {
  const r = rig('survival');
  r.run(2.5);
  r.swipe(0.3, r.lay.top + r.lay.h);
  r.m.up();
  assert.strictEqual(r.m.down([100, r.lay.top + r.lay.h * 2.5]), false);
  r.run(1);
  r.m.receipt({ ok: false, wrong: null, seq: 1 });
  r.run(4);
  assert.strictEqual(r.of('settle').length, 1);
  assert.strictEqual(r.of('answer').length, 1);
});
t('没说断在哪：捋到底以前不裂，到底整张一起松', () => {
  const r = rig('cyber');
  r.run(2.5);
  r.swipe(0.3);
  r.m.receipt({ ok: false, wrong: null, seq: 1 });
  while (!r.g.over) { assert.strictEqual(Object.keys(r.g.fault).length, 0); r.run(0.0165); }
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
console.log(done.map((n) => `✓ ${n}`).join('\n') + `\n${done.length} 项全过`);
