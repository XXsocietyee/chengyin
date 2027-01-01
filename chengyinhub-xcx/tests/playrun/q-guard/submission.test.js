'use strict';
// node --test tests/playrun/q-guard/submission.test.js
// 真实外壳和题组件，沿用仓内的假时钟、画布与示例题。只数作答，保留 keep、提示等独立事件。
const test = require('node:test');
const assert = require('node:assert/strict');
const { phone } = require('../feel/phone.js');
const { LOOKS, SEND, ALL } = require('../q-quick/hands.js');
const { model, playing, at } = require('../hint-q/hands.js');
const pics = require('../../../pages/playrun/components/q-image/engine/pics.js');

const sent = (P) => P.acts.map(([, a]) => a).filter((a) => ['check', 'kitaction', 'side'].includes(a.type));
function idle(P) {
  assert.deepEqual(sent(P), []);
  assert.equal(P.done, null);
  assert.equal(P.s.data.phase, 'play');
  assert.ok(!P.acts.some(([, a]) => a.type === 'fallback'), '退回旧面板');
}

async function open(t, name, look, { multi = false, reduced = false } = {}) {
  const P = phone(16);
  t.after(() => P.free());
  P.open(name, null, look, { show: false, reduced });
  if (multi) P.kit.multi = true;
  P.s.setProps({ ...P.props(), show: true });
  for (let i = 0; i < 80 && !P.s.data.kind; i++) await P.go(50);
  assert.equal(P.s.data.kind, name);
  return P;
}

// 从控件起手，打断后再送一帧迟到的松手，不能把它当成确认。
function startPoint(P) {
  const k = P.kid();
  if (P.name === 'choice-dot') return k.scene.g.pos(k.scene.g.o[0]).slice(0, 2);
  if (P.name === 'sorting') {
    const g = k._e.model.G;
    return [g.tip[0], g.tip[1] - g.scroll];
  }
  if (P.name === 'match') {
    const r = k.r.boxes().right[0];
    return [r.x + r.w / 2, k.top + r.y + r.h / 2];
  }
  if (P.name === 'spell') return [64, 630];
  const key = P.keys()[0];
  return [key.x || 195, key.y];
}

for (const [name, looks] of Object.entries(LOOKS)) for (const look of looks) {
  test(`${name} ${look}：示范和拖动中断不交，超时连点仅按原内容重试一次`, async (t) => {
    const P = await open(t, name, look);
    const demo = () => P.kid() && model(P) && playing(P, name === 'choice-dot' ? 'choice' : name);
    for (let ms = 0; ms < 4200 && !demo(); ms += 32) await P.go(32);
    assert.ok(demo(), '未出现引导');
    await P.go(2400);
    idle(P);

    const k = P.kid(), tile = name === 'spell', [x, y] = startPoint(P);
    const down = t.mock.method(k, tile ? 'onTileDown' : 'onDown');
    P.down([x, y], tile ? { k: 0 } : null);
    assert.ok(down.mock.calls[0].result, '手势没有命中');
    for (let i = 1; i <= 6; i++) { P.move([x + 2 * i, y + 4 * i]); await P.go(16); }
    if (tile) k.onTileCancel(); else k.onCancel();
    P.up([x + 12, y + 24]);
    await P.go(1100);
    idle(P);

    // SEND 含读屏路径，只用作有效提交的对照。逐项判与整份提交分别计数。
    await SEND[name]({ kid: P.kid, go: P.go, dn: P.down, mv: P.move, up: P.up });
    await P.go(1600);
    assert.equal(sent(P).length, 1);
    const first = structuredClone(sent(P)[0]);
    assert.equal(first.type, ['order', 'match', 'sorting', 'spell'].includes(name) ? 'check' : 'kitaction');
    await P.go(8500);
    assert.equal(P.s.data.st.off, true);
    assert.deepEqual(sent(P), [first]);
    assert.ok(P.env.tap(P.s, 'qs__retry'));
    for (let i = 0; i < 3; i++) { await P.go(60); P.env.tap(P.s, 'qs__retry'); }
    await P.go(1400);
    assert.deepEqual(sent(P), [first, first]);
    assert.equal(P.s.data.phase, 'judging');
  });
}

async function tap(P, p) {
  P.down(p);
  await P.go(48);
  P.up(p);
  await P.go(80);
}

// 从上往下压到只剩最后一行，先不松手。
async function press(P) {
  const { rows, FLAT } = P.kid().m.g;
  const y = rows[0].y0 + 10;
  const distance = rows.slice(0, -1).reduce((d, r) => d + r.H - FLAT, 12);
  P.down([195, y]);
  for (let i = 1; i <= 36; i++) {
    P.move([195, y + distance * i / 36]);
    await P.go(16);
  }
  await P.go(600);
  assert.equal(P.kid().m.g.one?.i, rows.length - 1);
  idle(P);
  return [195, y + distance];
}

for (const look of LOOKS.choice) {
  for (const reduced of [false, true]) {
    test(`L3-077 ${look} reduced=${reduced}：示范中连点、压到底取消均不交，再压松手只交一次`, async (t) => {
      const P = await open(t, 'choice', look, { reduced });
      await P.go(4200);
      const k = P.kid(), rows = k.m.g.rows;
      const point = () => [195, rows[1].y + k.m.height(rows[1]) / 2];
      await tap(P, point());
      await P.go(2450);
      assert.ok(rows[0].dim > 0.9 && !rows[1].dim, '示范应留下刚点的那句');
      for (let i = 0; i < 4; i++) await tap(P, point());
      await P.go(1000);
      idle(P);
      assert.equal(k.m.g.sel, null);

      const cancelled = await press(P);
      k.onCancel();
      P.up(cancelled);
      await P.go(1100);
      idle(P);
      assert.ok(rows.every((r) => r.s < 0.01), '取消后没有展开');

      const end = await press(P);
      P.up(end);
      P.up(end);
      await P.go(900);
      const i = rows.length - 1;
      assert.equal(sent(P).length, 1);
      assert.deepEqual(sent(P)[0].payload.detail, { mode: 'pick', index: i, optionId: rows[i].id });
    });
  }
}

for (const look of ALL) {
  test(`选图 ${look}：缺一张时不接受选择，超时用文字，原图迟到不替玩家选择`, async (t) => {
    // 题面测量后可能重建画布，每批四张都阻塞最后一张。
    const take = pics.take;
    let count = 0, release, batchAt;
    const gate = new Promise((resolve) => { release = resolve; });
    t.mock.method(pics, 'take', (...args) => {
      batchAt = Date.now();
      const image = take(...args);
      return ++count % 4 === 0 ? gate.then(() => image) : image;
    });
    const card = t.mock.method(pics, 'card'), crop = t.mock.method(pics, 'crop');
    const P = await open(t, 'image', look);
    // 量完题面可能重建画布，按最后一批取图的时间核对 800ms 普通图接管边界。
    const opened = Date.now();
    await P.go(500);
    await P.go(batchAt + 799 - Date.now());
    const k = P.kid(), m = k.r.m;
    assert.equal(m.g.ph, 'load');
    assert.deepEqual(m.g.here, [true, true, true, false]);
    const r = m.g.R[0], p = [r.x, k.top + r.y];
    P.down(p);
    P.move([p[0] + 18, p[1]]);
    k.onPick(at(0));
    assert.equal(m.g.ph, 'load');
    idle(P);
    await P.go(1);
    assert.equal(m.g.ph, 'play');
    assert.equal(k.data.plain, true);
    assert.equal(k.data.backup[3].src, P.kit.options[3].img);
    const initial = k.data.rows.map(row => row.box);
    for (const ms of [3600, 7000, 9200]) {
      await P.go(opened + ms - Date.now());
      assert.equal(m.g.ph, 'play');
      assert.deepEqual(k.data.rows.map(row => row.box), initial);
      idle(P);
    }
    assert.equal(k.data.rows.length, 4);
    assert.equal(card.mock.calls.at(-1).arguments[1], P.kit.options[3].alt);
    const before = crop.mock.callCount();
    const boxes = k.data.rows.map((row) => row.box);
    P.up(p);
    release();
    await P.go(600);
    assert.equal(crop.mock.callCount(), before + 1, '迟到的图没有替换文字卡');
    assert.deepEqual(k.data.rows.map((row) => row.box), boxes);
    idle(P);
    k.onPick(at(3));
    await P.go(1800);
    assert.equal(sent(P).length, 1);
    assert.equal(sent(P)[0].payload.detail.optionId, P.kit.options[3].id);
  });
}

for (const name of ['choice', 'choice-dot', 'image']) for (const look of LOOKS[name]) {
  async function selected(t) {
    const P = await open(t, name, look, { multi: true });
    await P.go(3700);
    const k = P.kid();
    assert.equal(k.data.data.multi, true);
    assert.equal(P.s.data.go, '');
    for (const i of [2, 0]) {
      if (name === 'choice') {
        const r = k.m.g.rows[i];
        await tap(P, [195, r.y + r.H / 2]);
      } else if (name === 'choice-dot') k.onTap(at(i));
      else k.onPick(at(i));
      await P.go(600);
    }
    assert.equal(k.save().on.length, 2);
    assert.equal(P.s.data.go, '提交');
    idle(P);
    return P;
  }

  test(`多选 ${name} ${look}：未确认就退出，重进保留选择和提交按钮，不自动交`, async (t) => {
    const P = await selected(t), k = P.kid(), kept = structuredClone(k.save().on);
    P.s.setProps({ show: false });
    await P.go(1000);
    P.s.setProps({ show: true });
    await P.go(6500);
    assert.notEqual(P.kid(), k);
    idle(P);
    assert.deepEqual(P.kid().save().on, kept);
    assert.equal(P.s.data.go, '提交', '已选项恢复后应能直接提交');
    assert.ok(P.env.tap(P.s, 'is-now'));
    await P.go(600);
    assert.equal(sent(P).length, 1);
    assert.deepEqual(sent(P)[0].payload.detail.optionIds, [0, 2].map((i) => P.kit.options[i].id));
  });

  test(`多选 ${name} ${look}：连点确认只交一次，失败后只重交原选择一次`, async (t) => {
    const P = await selected(t);
    const confirm = async () => {
      for (let i = 0; i < 3; i++) { assert.ok(P.env.tap(P.s, 'is-now')); await P.go(80); }
      await P.go(600);
    };
    await confirm();
    assert.equal(sent(P).length, 1);
    const first = structuredClone(sent(P)[0]);
    assert.deepEqual(first.payload.detail, { mode: 'pick', optionIds: [0, 2].map((i) => P.kit.options[i].id) });
    P.kit = { ...P.kit, failureSeq: P.kit.failureSeq + 1 };
    P.s.setProps({ ...P.props(), show: true });
    await P.go(1500);
    assert.equal(P.s.data.go, '重试');
    assert.deepEqual(sent(P), [first]);
    await confirm();
    assert.deepEqual(sent(P), [first, first]);
  });
}

for (const look of LOOKS.choice) {
  test(`L3-077 ${look}：判错后重进，连点和读屏都不重交错项，仍能选别行`, async (t) => {
    const P = await open(t, 'choice', look);
    await P.go(3700);
    P.tap(1);
    await P.go(600);
    assert.equal(sent(P).length, 1);
    P.judge();
    await P.go(5000);
    P.s.setProps({ show: false });
    await P.go(1000);
    P.s.setProps({ show: true });
    await P.go(4000);
    const { rows } = P.kid().m.g;
    assert.equal(rows[1].fail, 1);
    for (const i of [1, 1, 2, 2]) await tap(P, [195, rows[i].y + 20]);
    P.tap(1);
    await P.go(650);
    assert.equal(sent(P).length, 1);
    assert.equal(P.s.data.phase, 'play');
    P.tap(2);
    await P.go(700);
    assert.equal(sent(P).length, 2);
    assert.equal(sent(P)[1].payload.detail.optionId, rows[2].id);
  });
}
