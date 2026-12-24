'use strict';
// 从屏幕左边 24 以内起手：点一下算，划过去不算开始拖。题面不收手势，放不下才能滚。
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const C = path.join(__dirname, '../../../pages/playrun/components');
const { edge } = require(path.join(C, 'q-kit/touch.js'));
const N = ['d', 'm', 'u', 'c'];
const make = () => { const log = []; return Object.assign({ log }, edge(Object.fromEntries(N.map((n) => [n, (e) => log.push(n + (e.changedTouches || []).map((t) => t.identifier).join(''))])), N)); };
const T = (id, x, y) => ({ identifier: id, clientX: x, clientY: y || 300 });
const ev = (ch, all) => ({ changedTouches: ch, touches: all || ch });

test('左边起手只点一下：照样算', () => { const o = make(); o.d(ev([T(1, 10)])); o.m(ev([T(1, 14)])); o.u(ev([T(1, 14)], [])); assert.deepEqual(o.log, ['d1', 'u1']); });
test('左边起手往右划：东西不跟，松手当没碰', () => { const o = make(); o.d(ev([T(1, 10)])); o.m(ev([T(1, 90)])); o.u(ev([T(1, 90)], [])); assert.deepEqual(o.log, ['d1', 'c1']); });
test('24 起照常拖', () => { const o = make(); o.d(ev([T(1, 24)])); o.m(ev([T(1, 90)])); o.u(ev([T(1, 90)], [])); assert.deepEqual(o.log, ['d1', 'm1', 'u1']); });
test('上一下没收到松手，先收掉，不连累下一下', () => { const o = make(); o.d(ev([T(1, 5)])); o.d(ev([T(1, 200)])); o.m(ev([T(1, 230)])); assert.deepEqual(o.log, ['d1', 'c1', 'd1', 'm1']); });
test('左边那根让开，另一根照常', () => { const o = make(), a = T(1, 5), b = T(2, 200); o.d(ev([a])); o.d(ev([b], [a, b])); o.m(ev([T(1, 60), T(2, 220)])); assert.deepEqual(o.log, ['d1', 'c1', 'd2', 'm2']); });

test('每种题的手势都过这一道，按下和拖成对', () => {
  for (const k of ['choice', 'dot', 'image', 'match', 'order', 'sorting', 'spell', 'story', 'table']) {
    const js = fs.readFileSync(path.join(C, `q-${k}/index.js`), 'utf8'), wx = fs.readFileSync(path.join(C, `q-${k}/index.wxml`), 'utf8');
    const all = new Set(Array.from(wx.matchAll(/(?:bind|catch):?touch(?:start|move|end)="(\w+)"/g), (m) => m[1]).filter((n) => n !== 'noop'));
    const names = new Set(Array.from(js.matchAll(/, \[('\w+'(?:, '\w+'){3})\](?:, \['\w+'(?:, '\w+')*\])?\)/g), (m) => m[1].replace(/'/g, '').split(', ')).flat());
    all.forEach((n) => assert.ok(names.has(n), `q-${k} 的 ${n} 没有过左边那一道`));
  }
});
test('题面不收手势；放不下才换成能滚的，不回弹', () => {
  const wx = fs.readFileSync(path.join(C, 'q-shell/index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(C, 'q-shell/index.wxss'), 'utf8');
  assert.match(wx, /<scroll-view wx:if="\{\{roll\}\}"[^>]*bounces="\{\{false\}\}"[^>]*class="qs__q is-roll"/);
  assert.match(wx, /<view wx:else class="qs__q"/);
  assert.match(ss, /\.qs__q\{[^}]*pointer-events:none/); assert.match(ss, /\.qs__q\.is-roll\{pointer-events:auto\}/);
});
test('题前说明放进题面；带资料图的先用现有画面', () => {
  const Q = require(path.join(C, 'q-shell/contract.js')), kit = { type: 'qa', mode: 'pick', prompt: '是哪一句？', lead: '灯灭之前她说过一句话。', options: [{ id: 'a', t: '甲' }, { id: 'b', t: '乙' }] };
  const d = Q.question(kit, 'paper', {}); assert.deepEqual([d.q, d.body], ['是哪一句？', '灯灭之前她说过一句话。']);
  assert.equal(Q.kindOf(Object.assign({}, kit, { referenceUrl: 'https://a/b.jpg' }), 'paper'), '');
});
