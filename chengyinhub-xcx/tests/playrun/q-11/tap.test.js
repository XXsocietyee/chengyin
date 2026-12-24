'use strict';
// 给读屏的透明按钮，手指碰一下不许交（q-11 第二节）。真外壳、真题组件、假时钟。
// 假手机不做命中测试：「手指点一下」= 题面照常收到按下松手，按钮自己收得到手指（wxss 没写 pointer-events:none）时再加一下 bindtap。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { ready } = require('../feel/phone.js');
const DIR = path.join(__dirname, '../../../pages/playrun/components');
/** 这一类按钮手指点得到吗 */
const touchable = (kind, cls) => !String(cls).split(/\s+/).some((c) => c && new RegExp(`\\.${c}\\s*\\{[^}]*pointer-events\\s*:\\s*none`).test(fs.readFileSync(path.join(DIR, kind, 'index.wxss'), 'utf8')));
const finger = async (P, kind, key, p) => { P.down(p); await P.go(60); P.up(p); if (touchable(kind, key.n.at.class)) P.env.tap(P.kid(), (n) => n === key.n); await P.go(200); };
const reader = async (P, key) => { P.env.tap(P.kid(), (n) => n === key.n); await P.go(200); };
const open = async (name, look, fn) => { const P = await ready(name, look, 16); try { await fn(P); } finally { P.free(); } };

for (const look of ['stardust', 'survival']) {
  test(`圆点 ${look}：手指点一下圆不交，读屏点一下照样交`, () => open('choice-dot', look, async (P) => {
    const k = P.keys()[0];
    await finger(P, 'q-dot', k, [k.x, k.y]); await finger(P, 'q-dot', P.keys()[0], [k.x, k.y]); await P.go(3000);
    assert.equal(P.asked(), undefined, '手指点了两下就交了');
    await reader(P, P.keys()[0]); await P.go(3000);
    assert.ok(P.asked(), '读屏交不了');
  }));
}

for (const look of ['paper', 'cyber']) {
  test(`竹简 ${look}：同一句 3 秒内点两下只顶一下，读屏点一下照样交`, () => open('choice', look, async (P) => {
    const k = P.keys()[1], y = k.y + P.kid().m.g.rows[0].H / 2;   // 按钮只写了 top，高度照这一行
    const p = [195, P.kid().m.g.rows[1].y + 20];
    void y;
    await finger(P, 'q-choice', k, p); await finger(P, 'q-choice', k, p); await finger(P, 'q-choice', k, p); await P.go(3000);
    assert.equal(P.asked(), undefined);
    P.kid().onPick({ currentTarget: { dataset: { i: 1 } } }); await P.go(3000);
    assert.ok(P.asked(), '读屏交不了');
  }));
}

for (const look of ['paper', 'stardust', 'survival', 'cyber']) {
  const tool = (P) => P.keys().find((x) => x.name === '从头捋到尾');
  test(`排序 ${look}：手指点一下工具不捋，点两条不换位置；读屏都行`, () => open('order', look, async (P) => {
    const g = () => P.kid().game, order = () => g().model.order().join();
    const was = order(), t = g().model.g.tool;
    await finger(P, 'q-order', tool(P), [t.x, t.y - 6]);
    for (const i of [0, 1]) { const k = P.keys()[i]; await finger(P, 'q-order', k, [100, k.y]); }
    await P.go(4000);
    assert.equal(P.asked(), undefined, '手指点一下工具就交了');
    assert.equal(order(), was, '手指点两条就换了位置');
    await reader(P, P.keys()[0]); await reader(P, P.keys()[1]); await P.go(600);
    assert.notEqual(order(), was, '读屏换不了位置');
    await reader(P, tool(P)); await P.go(6000);
    assert.ok(P.asked(), '读屏捋不了');
  }));

  test(`分类 ${look}：没划线先点中间一句不分边；划满以后手指点句换边、点题头不交；读屏照样能交`, () => open('sorting', look, async (P) => {
    const m = () => P.kid()._e.model, sides = () => m().G.L.rows.map((r) => r.side);
    const mid = (i) => { const r = m().G.L.rows[i]; return [195, (r.y0 + r.y1) / 2 - m().G.scroll]; };
    await finger(P, 'q-sorting', P.keys()[3], mid(2));
    assert.deepEqual(sides(), [0, 0, 0, 0]);
    for (let i = 0; i < 4; i += 1) await reader(P, P.keys()[i + 1]);
    assert.ok(sides().every((s) => s), '读屏分不了边');
    const was = sides();
    await finger(P, 'q-sorting', P.keys()[2], mid(1));
    assert.deepEqual(sides(), was.map((s, i) => (i === 1 ? -s : s)), '划满以后手指点句子没换边');
    await finger(P, 'q-sorting', P.keys()[0], [195, m().G.L.top + 6 - m().G.scroll]); await P.go(2000);
    assert.equal(P.asked(), undefined, '手指点题头就交了');
    await reader(P, P.keys()[0]); for (let n = 0; n < 12; n += 1) { m().tap(-1); await P.go(250); }
    assert.ok(P.asked(), '读屏分不开');
  }));
}
