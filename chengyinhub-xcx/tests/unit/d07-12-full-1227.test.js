'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const kits = ['predict', 'ballshake', 'quiethold', 'bingo', 'dailysign', 'blindtaste'];

function mount(name, owner = {}) {
  let spec;
  const saved = { Component: global.Component, Behavior: global.Behavior, wx: global.wx };
  global.Component = c => { spec = c; };
  global.Behavior = b => b;
  global.wx = {};
  const path = require.resolve('../../pages/playkit/components/playkit-' + name + '/index.js');
  try {
    delete require.cache[path];
    require(path);
  } finally {
    Object.assign(global, saved);
  }
  const events = [], verdicts = [];
  const stage = {
    data: { verdict: '' },
    setData(p) { Object.assign(this.data, p); verdicts.push(p.verdict); },
  };
  const props = Object.fromEntries(Object.entries(spec.properties).map(([k, p]) => [k, p.value]));
  const c = Object.assign({
    data: { ...props, ...spec.data, show: true, reducedMotion: true, gkInl: false },
    renderer: 'skyline',
    selectOwnerComponent: () => ({ data: owner }),
    selectComponent: id => id === '#cy-play-stage' && stage,
    triggerEvent(type, detail) { events.push({ type, detail }); },
    setData(p) { Object.assign(this.data, p); },
  }, spec.methods);
  spec.lifetimes.attached.call(c);
  const watch = part => {
    const fields = Object.keys(spec.observers).find(k => k.split(', ').includes(part));
    spec.observers[fields].apply(c, fields.split(', ').map(k => c.data[k]));
  };
  return { c, watch, events, verdicts, ready: () => spec.lifetimes.ready.call(c) };
}

for (const type of kits) {
  test(type + ' 只在普通和掷骰整屏启用，内嵌和颂歌沿用原路径', () => {
    for (const dice of [true, false]) {
      assert.equal(mount(type, { dice }).c.data.full, true);
      assert.equal(mount(type, { dice, inline: true }).c.data.full, false);
      assert.equal(mount(type, { dice, carol: true }).c.data.full, false);
    }
  });
}

test('D07 滑动和换选不下注，确认一次，服务器揭晓后才交给台面', () => {
  for (const won of [true, false]) {
    const { c, watch, events, verdicts, ready } = mount('predict');
    c.data.options = Array.from({ length: 4 }, (_, i) => ({ key: String(i), meta: String(i + 1) }));
    watch('options');
    c.onArcStart({ touches: [{ clientX: 90, clientY: 0 }] });
    c.onArcEnd({ changedTouches: [{ clientX: 10, clientY: 1 }] });
    assert.equal(c.data.center, 1);
    for (const i of [0, 1]) c.onPick({ currentTarget: { dataset: { i } } });
    assert.equal(events.length, 0);
    assert.equal(c.data.cards[1].meta, c.data.options[1].meta);
    c.onCommit();
    c.onCommit();
    assert.deepEqual(events, [{ type: 'submit', detail: { key: c.data.options[1].key, index: 1 } }]);
    c.data.myOptionKey = events[0].detail.key;
    watch('myOptionKey');
    assert.deepEqual(verdicts, []);
    Object.assign(c.data, { settleStatus: 1, won });
    watch('settleStatus');
    ready();
    assert.deepEqual(verdicts, [won ? 'win' : 'fail']);
    c.onClose();
  }
});

test('D08 碰撞边界随窗口变化，内嵌仍跟原场地', () => {
  const previous = global.wx;
  try {
    for (const width of [320, 390, 430]) {
      global.wx = { getWindowInfo: () => ({ windowWidth: width, windowHeight: 844 }) };
      const { c } = mount('ballshake');
      c._measure();
      assert.deepEqual([c._w, c._h], [width, 844]);
      c.data.inline = true;
      c._measure();
      assert.deepEqual([c._w, c._h], [615 * width / 750, 769 * width / 750]);
    }
  } finally { global.wx = previous; }
});

test('D09 同一次配置回写不重置读数', () => {
  const { c, watch } = mount('quiethold');
  watch('seconds');
  c.data.left = '2.5';
  watch('seconds');
  assert.equal(c.data.left, '2.5');
});

test('D10 点击不点亮，按回执连线，回看不重复判定', () => {
  const { c, watch, verdicts, ready } = mount('bingo');
  c.data.cellSpecs = [{ how: '扫码' }];
  watch('filledPositions');
  c.onCell({ currentTarget: { dataset: { i: 0 } } });
  assert.equal(c.data.cells[0].kind, 'scan');
  assert.equal(c.data.count, 0);
  c.data.cells.forEach((v, i) => assert.equal(v.shade, i % 2 ? 'dark' : 'pale'));
  c.data.filledPositions = [0, 4, 8];
  watch('filledPositions');
  assert.equal(c.data.cells.filter(v => v.inLine && v.just).length, 3);
  watch('filledPositions');
  ready();
  assert.deepEqual(verdicts, ['win']);
  assert.equal(c.data.cells.some(v => v.just), false);
  c.onClose();
});

test('D11 只在收到领取回执后交给台面', () => {
  const { c, ready, verdicts, events } = mount('dailysign');
  ready();
  assert.deepEqual(verdicts, []);
  c.data.claimed = true;
  c._syncVerdict();
  ready();
  assert.deepEqual(verdicts, ['win']);
  assert.deepEqual(events, []);
});

test('D12 选项可改，回写不吞选择，按一次确认，失败后重新选，回看锁定', () => {
  const { c, watch, events, verdicts } = mount('blindtaste');
  assert.equal(mount('blindtaste', { inline: true }).c.data.stage, 0);
  watch('selectedKey');
  const pick = key => c.onPick({ currentTarget: { dataset: { key } } });
  pick('0');
  pick('1');
  watch('selectedKey');
  assert.equal(c.data.chosenKey, '1');
  assert.equal(events.length, 0);
  c.onConfirm();
  c.onConfirm();
  assert.equal(events.length, 1);
  c.data.attempts++;
  watch('attempts');
  c.onConfirm();
  assert.equal(events.length, 1);
  pick('0');
  c.onConfirm();
  assert.equal(events[1].type, 'answer');
  assert.equal(events[1].detail.key, c.data.chosenKey);
  c.setData({ selectedKey: events[1].detail.key });
  watch('selectedKey');
  c.onConfirm();
  assert.equal(events.length, 2);
  assert.deepEqual(verdicts, ['fail', '', 'win']);
});
