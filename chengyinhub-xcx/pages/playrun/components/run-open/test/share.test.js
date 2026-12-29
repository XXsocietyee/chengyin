'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { world } = require('./kit/mount.js'), { run } = require('../demo.js');
const xml = require('node:fs').readFileSync(require.resolve('../index.wxml'), 'utf8');
const hurry = xml.match(/class="ro__tap"[^>]*bindtap="(\w+)"/)[1];

for (const mode of ['分两点', '快进', '返回', '减弱动态']) test('开局 4 到 6：' + mode, async () => {
  const w = world();
  try {
    const state = run({ n: 4, ok: false });
    const m = w.mount(require('node:path').join(__dirname, '..'), {
      run: state, show: true, data: { step: 'after' }, reduced: mode === '减弱动态',
      geo: { rival: { x: 260, y: 300 }, die: { x: 140, y: 450 } },
    });
    await w.T.go(330);
    const sparks = () => m.data.sparks;
    assert.match(xml, /class="ro__sp"[^>]+wx:for="{{sparks}}"[^>]+style="{{item.css}}"/);
    assert.equal(sparks().length, mode === '减弱动态' ? 0 : 1);
    if (mode === '返回') {
      m.set({ data: { step: 'after', back: true } });
    } else if (mode === '快进') {
      m.call(hurry); m.call(hurry);
    } else if (mode === '分两点') {
      const first = sparks()[0].css;
      m.set({ run: { ...state } });
      await w.T.go(120);
      assert.deepEqual(sparks().map(a => a.id), [0, 1]);
      assert.notEqual(sparks()[0].css, first);
      await w.T.go(160);
      assert.deepEqual(sparks().map(a => a.id), [1]);
    }
    await w.T.go(1600);
    assert.deepEqual(sparks(), []);
    assert.deepEqual(m.of('cue').filter(e => e.do === 'face').map(e => e.args[0]), mode === '返回' ? [] : ['5', '6']);
    assert.equal(m.of('done').length, mode === '返回' ? 0 : 1);
    m.detach();
  } finally { w.end(); }
});
