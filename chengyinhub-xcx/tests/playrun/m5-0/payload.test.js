'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/payload.test.js
// 真的加载现有 cy-playkit 和它的六种玩法组件，像玩家那样点出答案；同一份作答走外壳，比两边的 kitaction 逐字节一样。
const assert = require('assert');
const { bare } = require('./load.js');
const { world, Inst } = require('./wx.js');
const { Machine } = require('../../../pages/playrun/components/q-shell/machine.js');
const { KITS, clone } = require('./kits.js');
const K = 'pages/playkit/components/', env = world({ load: () => null });
const PROPS = { items: 'items', left: 'left', right: 'right', bins: 'bins' };
function old(dir, kit, act) {
  const got = [], shell = new Inst(bare(K + 'playkit'), env, { on: { kitaction: (e) => got.push(e.detail) } }); shell.attach({ show: true, inline: true, kit });
  const wire = { submit: (e) => shell.onSubmit(e), choose: (e) => shell.onChoose(e) }, def = bare(K + dir), c = new Inst(def, env, { on: wire }), p = { show: true };
  Object.keys(def.properties).forEach((k) => { if (k in kit) p[k] = kit[k]; }); c.attach(p); act(c, (d) => ({ currentTarget: { dataset: d } })); clearInterval(c._cdT); return got;
}
function now(kit, look, answers) { const m = Machine(); m.open({ kit, look, reduced: true }, 0); answers.forEach((a) => m.answer(a, 1)); return m.drain().filter((x) => x.type === 'kitaction').map((x) => x.payload); }
const cases = [
  ['单选（竹简）', 'choice', 'playkit-qa', (c, e) => { c.onPick(e({ i: 2 })); c.onCta(); }, [{ index: 2 }]],
  ['单选（句号）', 'choice-dot', 'playkit-qa', (c, e) => { c.onPick(e({ i: 0 })); c.onCta(); }, [{ index: 0 }]],
  ['单选，不判对错', 'choice', 'playkit-qa', (c, e) => { c.onPick(e({ i: 1 })); c.onCta(); }, [{ index: 1 }], { judge: false }],
  ['选图', 'image', 'playkit-qa', (c, e) => { c.onPick(e({ i: 3 })); c.onCta(); }, [{ index: 3 }]],
  ['选字 = 打字题字符池', 'spell', 'playkit-qa', (c, e) => { c.onPickPool(e({ k: 0 })); c.onPickPool(e({ k: 1 })); c.onCta(); }, [{ picks: { 0: '渡', 1: '口' } }]],
  ['选字 = 逐字猜词字母池', 'hangman', 'playkit-hangman', (c, e) => { c.onPickPool(e({ k: 0 })); c.onPickPool(e({ k: 2 })); if (!c._pending) c.onSubmit(); }, [{ picks: { 0: '渡', 1: '山' } }]],
  ['排序', 'order', 'playkit-sort', (c, e) => { c.onMove(e({ i: 0, d: 'down' })); c.onSubmit(); }, [{ order: ['a1', 'a3', 'a4', 'a2'] }]],
  ['连线，整份交', 'match', 'playkit-match', (c, e) => { [['l1', 'r2'], ['l2', 'r1'], ['l3', 'r3'], ['l4', 'r4']].forEach(([l, r]) => { c.onTapLeft(e({ id: l })); c.onTapRight(e({ id: r })); }); c.onSubmit(); }, [{ pairs: [['l1', 'r2'], ['l2', 'r1'], ['l3', 'r3'], ['l4', 'r4']] }], { stepJudge: false }],
  ['分类，整份交', 'sorting', 'playkit-classify', (c, e) => { ['b1', 'b2', 'b1', 'b3'].forEach((b) => c.onDropTop(e({ b }))); }, [{ placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b3' } }]],
  ['剧情选择', 'story', 'playkit-branch', (c, e) => { c.onPick(e({ i: 1 })); c.onConfirm(); }, [{ index: 1 }]],
];
cases.forEach(([name, q, dir, act, ans, more]) => {
  const kit = Object.assign(clone(KITS[q].kit), more), a = old(dir, kit, act), b = now(kit, KITS[q].look, ans);
  assert.strictEqual(a.length, 1, name + '：现有组件没发或多发 ' + JSON.stringify(a)); assert.strictEqual(JSON.stringify(b), JSON.stringify(a), name); console.log('✓ ' + name + '  ' + JSON.stringify(a[0]));
});
console.log(cases.length + ' 种载荷一样'); process.exit(0);
