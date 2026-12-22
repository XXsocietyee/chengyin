// review-1221 K-P2-2:「要个提示」原来只在问答 / 猜数字 / 排序 / 连线 / 分类 / 填字里;
// 对照 / 猜图 / 找物 / 以物换物 / 混音 / 指认也有,点了走真的 onHint → triggerEvent('hint') → 分发器 onHint(页面开提示弹层)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const KIT = 'pages/playkit/components/';
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function load(kit) {
  let def = null;
  const prev = { C: global.Component, B: global.Behavior, wx: global.wx };
  global.Component = (d) => { def = d; };
  global.Behavior = (d) => d;
  global.wx = global.wx || { getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}) };
  const f = path.join(ROOT, KIT + 'playkit-' + kit + '/index.js');
  try { delete require.cache[require.resolve(f)]; require(f); } finally { global.Component = prev.C; global.Behavior = prev.B; global.wx = prev.wx; }
  return def;
}

for (const kit of ['compare', 'pricepair', 'hidden', 'barter', 'mixer', 'accusation']) {
  test(kit + ':卡里有「要个提示」,点了往上报 hint,分发器接上', () => {
    const def = load(kit);
    assert.deepEqual(def.properties.hintOn, { type: Boolean, value: false });
    const events = [];
    def.methods.onHint.call({ triggerEvent: (n) => events.push(n) });
    assert.deepEqual(events, ['hint']);
    const wxml = read(KIT + 'playkit-' + kit + '/index.wxml');
    assert.match(wxml, /<view class="gk-hint" wx:if="\{\{hintOn && [^"]+\}\}" bindtap="onHint" aria-role="button" aria-label="要个提示"/);
    const tag = read(KIT + 'playkit/index.wxml').match(new RegExp('<cy-playkit-' + kit + ' [\\s\\S]*?/>'))[0];
    assert.match(tag, /hint-on="\{\{hintOn\}\}" bind:hint="onHint"/);
  });
}
