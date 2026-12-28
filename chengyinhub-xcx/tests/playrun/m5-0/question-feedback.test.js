'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');
const { world } = require('./wx.js');
const { clone, KITS, run } = require('./kits.js');
const L = require('../../../pages/playrun/components/q-shell/layout.js');
const { board, tray } = require('../../../pages/playrun/components/q-spell/model.js');
const { layout, hit } = require('../../../pages/playrun/components/q-image/engine/shape.js');

test('星尘只给独立普通题铺底，掷骰题不叠加状态或白星', () => {
  const shell = 'pages/playrun/components/q-shell';
  const env = world({
    load: d => load(d === shell ? d : d.endsWith('/run-pet') ? shell + '/pet-ph' : shell + '/ph'),
    measure: () => ({ width: 334, height: 64, left: 0, top: 0 }),
  });
  for (const [stop, dice, sky] of [[undefined, false, true], [undefined, true, false], [0, false, false], [1, true, false]]) {
    const data = { kit: clone(KITS['choice-dot'].kit), noEntry: true, stop };
    const s = env.mount(shell, { modern: true, show: true, look: 'stardust', pal: 'default', data, run: dice ? run() : null }, { act() {}, feel() {}, done() {} });
    try {
      const count = name => env.find(s, n => (n.at.class || '').split(/\s+/).includes(name)).length;
      assert.equal(count('qs__veil'), 1);
      assert.equal(count('is-sky'), Number(sky));
      s.setData({ st: { read: true }, img: { hold: false } });
      env.flush();
      assert.equal(count('qs__star'), 0);
      assert.equal(env.find(s, n => n.tag === 'run-hp').length, 0);
      assert.equal(s.selectComponent('.qs__kid'), null);
    } finally { s.detach(); }
  }
});

test('四图放大后点击中心仍命中原图', () => {
  for (const dice of [false, true]) {
    const args = [[1, 1, 1, 1], 150, 734, 390, dice];
    const old = layout(...args), next = layout(...args, true);
    next.forEach((r, i) => {
      assert.ok(r.w > old[i].w);
      assert.equal(hit(next, [r.x, r.y]), i);
    });
  }
});

test('选字答错后匾不盖字盘和宠物，宠物站在按钮上方', () => {
  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    const f = L.frame({ w, h, safe: h > 800 ? 34 : 0 }, { actionTop: 45, contentTop: 89, actionRight: 100 });
    const seat = L.buddy(f, true);
    assert.ok(seat.bottom > f.goH + f.goBottom);
    const a = L.under(L.area(f, 65, 'spell', true), f, { modern: true, kind: 'spell' });
    const tiles = tray(8, { ...a, trayTop: a.top + (w >= 390 ? 10 : 0), bottom: a.bottom - 2 }, 0, false);
    const end = tiles.y + tiles.h;
    for (const look of ['stardust', 'survival', 'paper', 'cyber']) {
      const b = board(['', ''], { ...a, top: end + 14 }, a.bottom - 2, look, 2, 0);
      const top = b.y + b.sheet[1] / 2, foot = top + b.sheet[3] / 2;
      const fit = L.clearSheet({ top, foot }, f, {}) || { y: 0, k: 1 };
      const at = y => fit.y + (y - fit.y) * fit.k;
      assert.ok(at(top) > end);
      assert.ok(at(foot) <= h - seat.bottom - seat.by * 116);
    }
  }
});
