'use strict';
// z30 真机 圣诞颂歌·西安(device Q59):顶栏 5/5,收尾「这一晚，你走过 4 站」。
// 根因:#406 把「走过 N 棵树」改成「走过 N 站」,数还是圣诞球那几格(去掉了幽灵选择站);顶栏按 doneCount / total(含选择站)。
// 改:收尾另带 stops = doneCount(与顶栏同口径);「N 棵树 · M 张」与圣诞球格子仍按树。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const XCX = path.resolve(__dirname, '../..');
const XE = require('../../pages/playkit/utils/xmas-end.js');

// 西安 9921501:4 棵树 + 第 24 号幽灵选择站(hook_text「跟哪个幽灵走」),5 站全走完
const T = 9921501;
const nodes = [20, 21, 22, 23, 24].map((o) => ({ nodeId: T + o, name: '站' + o, done: true, hookText: o === 24 ? '跟哪个幽灵走' : '' }));

function model(extra) {
  global.wx = { getStorageSync() { return null; }, setStorageSync() {} };
  try {
    delete require.cache[require.resolve('../../pages/play/utils/xmas-play.js')];
    const XP = require('../../pages/play/utils/xmas-play.js');
    return XP.finaleModel({ data: Object.assign({ topicId: String(T), topicName: '圣诞颂歌 · 西安 · 南门 · 南大街一带', nodes, carol: true }, extra), _routeState: { sessionId: 9 } });
  } finally { delete global.wx; }
}

test('收尾「走过 N 站」与顶栏同口径:5/5 写 5 站(选择站也算一站);圣诞球与「N 棵树」仍是 4', () => {
  const m = model({ doneCount: 5, total: 5 });
  assert.equal(m.tiles.length, 4);
  assert.equal(m.walked, 4);
  assert.equal(m.stops, 5);
  const v = XE.view(m);
  assert.equal(v.line, '这一晚，你走过 5 站。');
  assert.equal(v.count, '4 棵树 · 0 张');
});

test('没有 doneCount 时按节点 done 数;旧调用只给 walked 照旧', () => {
  assert.equal(model({}).stops, 5);
  assert.equal(XE.view({ walked: 3 }).line, '这一晚，你走过 3 站。');
});

test('圣诞球那一屏的同一句也读 stops', () => {
  const wxml = fs.readFileSync(path.join(XCX, 'pages/playkit/components/xmas-finale/index.wxml'), 'utf8');
  assert.match(wxml, /走过 \{\{info\.stops != null \? info\.stops : info\.walked\}\} 站/);
});
