'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { shell } = require('./shell.js');
const markup = fs.readFileSync(require.resolve('../index.wxml'), 'utf8');
const cast = markup.match(/class="dz__sr"[^>]+bindtap="(\w+)"/)[1];

for (const reduced of [false, true]) test('9 加 8 过 16：' + (reduced ? '减弱动态只结算' : '逐颗带尾巴，停一下才飞过线那颗'), async () => {
  const s = shell({ name: 'mid-leap', props: { reduced } });
  try {
    await s.until('wait');
    await s.go(200);
    const d = s.data;
    assert.equal(d.packed, true);
    assert.equal(d.tiles.length, 7);
    assert.match(markup, /wx:for="{{tiles}}"[\s\S]*?{{wake\[index\]}}[\s\S]*?!used\[item.group\][\s\S]*?{{drift\[index\]}}/);
    s.c[cast]();
    await s.go(200);
    const [a] = s.of('act');
    assert.equal(a.type, 'roll');
    s.set({ run: s.v.act(a.type, a.payload) });
    const starts = d.tiles.map(() => []), trails = new Set(), active = new Set();
    let previous = 0;
    for (let t = 0; t < 5200; t += 16) {
      await s.go(16);
      d.tiles.forEach(({ group }, i) => {
        if (d.used[group] || !d.drift[i]) active.delete(i);
        else {
          if (!active.has(i)) starts[i].push(t);
          active.add(i);
          if (d.wake[i]) trails.add(i);
        }
      });
      if (!previous && d.used[1]) previous = t;
    }
    assert.deepEqual(d.used, [true, true, true]);
    assert.equal(trails.size, reduced ? 0 : 7);
    assert.deepEqual(starts.map(x => x.length), Array(7).fill(reduced ? 0 : 1));
    if (!reduced) {
      assert.ok(previous && starts[6][0] - previous >= 384 && starts[6][0] - previous <= 432);
      assert.ok(starts[0][0] < starts[3][0]);
    }
    assert.ok(d.wake.every(x => !x));
    assert.equal(s.of('act').filter(a => a.type === 'roll').length, 1);
  } finally { s.detach(); s.w.end(); }
});
