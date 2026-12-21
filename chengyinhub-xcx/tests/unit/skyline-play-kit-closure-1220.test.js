'use strict';
// Q22(z25 Skyline):pages/play 经 cy-playkit 间接用到的 pages/playkit 组件(qa/match/sort/classify…)整份 WXSS 缺失。
// 候选修法:pages/play 页面把 pages/playkit 里所有可达组件直接登记进 usingComponents,并各给占位(分包异步化)。
// 这里守住"可达闭包 = 已登记 + 已有占位",新增玩法时漏登记就红。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const rd = (p) => JSON.parse(fs.readFileSync(path.join(root, p + '.json'), 'utf8'));
const res = (from, ref) => (ref.startsWith('/') ? ref.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(from), ref)));
const fix = (p) => (fs.existsSync(path.join(root, p + '.json')) ? p : p + '/index');

test('pages/play 登记 pages/playkit 全部可达组件且都有占位', () => {
  const page = 'pages/play/index';
  const pj = rd(page);
  const declared = new Map(Object.entries(pj.usingComponents).map(([k, v]) => [fix(res(page, v)), k]));
  const seen = new Set();
  const q = [...declared.keys()].filter((p) => p.startsWith('pages/playkit/'));
  while (q.length) {
    const p = q.shift();
    if (seen.has(p)) continue;
    seen.add(p);
    for (const v of Object.values(rd(p).usingComponents || {})) {
      const c = fix(res(p, v));
      if (c.startsWith('pages/playkit/')) q.push(c);
    }
  }
  assert.ok(seen.has('pages/playkit/components/playkit-qa/index'));
  const missing = [...seen].filter((p) => !declared.has(p));
  assert.deepStrictEqual(missing, []);
  const noHold = [...seen].map((p) => declared.get(p)).filter((k) => !pj.componentPlaceholder[k]);
  assert.deepStrictEqual(noHold, []);
});
