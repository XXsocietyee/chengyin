'use strict';
// 旧面板的真实组件和事件绑定。保留插槽内容，舞台及图标不参与本测试。
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../playrun/m5-0/load.js');
const { world } = require('../playrun/m5-0/wx.js');

const items = [0, 1, 2].map(i => ({ id: 'p' + i, t: '△', label: '△' }));
function open(t, name, props) {
  const component = load('pages/playkit/components/playkit-' + name);
  const env = world({ load: () => ({ ...component, using: {} }) });
  const c = env.mount(name, { show: true, reducedMotion: true, ...props });
  t.after(() => c.detach());
  const buttons = action => env.find(c, n => n.at.bindtap === action);
  const hover = action => buttons(action).map(({ n }) => n.at['hover-class']);
  const tap = (action, i = 0) => {
    const target = buttons(action)[i].n;
    assert.ok(env.tap(c, n => n === target));
  };
  return { c, hover, tap, submits: () => env.log.filter(([e]) => e === 'submit').length };
}

for (const inline of [true, false]) {
  test('旧问答减弱动效时按下仍能看见，选项只改选，确认才交一次 inline=' + inline, t => {
    const q = open(t, 'qa', { inline, mode: 'pick', options: items, audioUrl: 'synthetic' });
    assert.equal(q.hover('onToggleAudio')[0], 'qa__hint--press');
    assert.equal(q.hover('onPick')[0], 'qa__press');
    q.tap('onPick');
    q.tap('onPick', 1);
    assert.equal(q.submits(), 0);
    assert.equal(q.hover('onCta')[0], 'qa__press');
    q.tap('onCta');
    q.tap('onCta');
    assert.equal(q.submits(), 1);
  });
}

for (const reducedMotion of [false, true]) {
  test('旧排序首尾禁用方向不按压，可移动方向有反馈，换位不交卷 reduced=' + reducedMotion, t => {
    const q = open(t, 'sort', { items, reducedMotion });
    const active = reducedMotion ? 'gk-hint--press' : 'so__mv--press';
    assert.deepEqual(q.hover('onMove'), ['none', active, active, active, active, 'none']);
    q.tap('onMove', 0);
    q.tap('onMove', 5);
    assert.deepEqual(q.c.data.rows.map(r => r.id), items.map(r => r.id));
    q.tap('onMove', 1);
    assert.equal(q.c.data.rows[0].id, items[1].id);
    assert.equal(q.submits(), 0);
    assert.equal(q.hover('onSubmit')[0], reducedMotion ? 'gk-hint--press' : 'g-btn--press');
    q.tap('onSubmit');
    q.tap('onSubmit');
    assert.equal(q.submits(), 1);
  });
}
