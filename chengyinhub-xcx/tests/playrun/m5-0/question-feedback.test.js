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

test('新版选字的长反馈能滚，匾上下都不压字', () => {
  const { stemMax } = require('../../../pages/playrun/components/q-spell/model.js');
  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    const f = L.frame({ w, h, safe: h > 800 ? 34 : 0 }, { actionTop: 45, contentTop: 89, actionRight: 100 });
    for (const n of [4, 8, 10, 12, 16]) for (const height of [65, 150, 300]) {
      const qh = Math.min(height, stemMax(f, n));
      const a = L.under(L.area(f, qh, 'spell', true), f, { modern: true, kind: 'spell' });
      const t = tray(n, { ...a, trayTop: a.top + (w >= 390 ? 10 : 0), bottom: a.bottom - 2 });
      const msg = L.note('甲', f, qh, 'spell', 4, n, { tray: true });
      assert.ok(msg.long && msg.top + msg.h < t.y && t.x >= 0);
      for (const look of ['paper', 'survival', 'stardust', 'cyber']) {
        const end = t.y + t.h;
        const b = board(['', ''], { ...a, top: end + 14 }, a.bottom - 2, look, 2, 0);
        const top = b.y + b.sheet[1] / 2, foot = top + b.sheet[3] / 2;
        const fit = L.clearSheet({ top, foot }, f, msg) || { y: 0, k: 1 };
        const at = y => fit.y + (y - fit.y) * fit.k;
        const pet = L.buddy(f, true);
        assert.ok(at(top) > end && at(foot) <= h - pet.bottom - pet.by * 116, [w, h, n, height, look].join('/'));
      }
    }
  }
});

test('选字答对时宠物晚挂一帧，重试后也有欢呼和回应', () => {
  const { _good } = load('pages/playrun/components/q-shell').def.methods;
  const config = require('../../../pages/playrun/components/q-spell/pet.js');
  let now = 0, next;
  const lines = [];
  const host = {
    data: { pets: true }, properties: { modern: true, pet: 'peng' },
    _clk: { now: () => now }, _m: { view: () => ({ ph: 'read' }) },
    _stand: { by: .72, right: 22, bottom: 90 },
    _later: (key, delay, fn) => { next = () => { now += delay; fn(); }; },
    selectComponent: () => now ? { good: a => lines.push(a) } : null,
  };
  _good.call(host, { first: false }, 'spell', config, false);
  assert.equal(lines.length, 0);
  next();
  assert.equal(lines.length, 1);
  assert.ok(lines[0].first && config.ok.includes(lines[0].line));
});

test('答对在回执后至少停半秒才扫光，重复收场只亮一次', () => {
  const { onSettle } = load('pages/playrun/components/q-shell').def.methods;
  const receipt = { seq: 1 }, at = { x: 10, y: 40, w: 240, h: 60 };
  const marks = [];
  let now = 150, next;
  const host = {
    data: { q: { modern: true } }, _rightAt: 50, _offs: {},
    _clk: { now: () => now }, _m: { view: () => ({ ph: 'right', kind: 'spell', receipt }) },
    _later(key, delay, fn) { this._offs[key] = true; next = () => { delete this._offs[key]; now += delay; fn(); }; },
    setData: p => marks.push([now, p.shine]), _finish: () => marks.push('读回复'),
  };
  for (let i = 0; i < 2; i++) onSettle.call(host, { detail: { at, seq: 1 } });
  assert.deepEqual(marks, []);
  next();
  next();
  assert.deepEqual(marks, [[550, at], [1170, null], '读回复']);
});

test('B03 矮屏匾较高时，答错缩在原顶边和宠物之间', () => {
  const f = L.frame({ w: 320, h: 568, safe: 0 }, { actionTop: 45, contentTop: 89, actionRight: 100 });
  const top = f.goTop - 110, foot = f.goTop - 4;
  const fit = L.clearSheet({ top, foot }, f, {});
  const y = v => v * fit.k + fit.y * (1 - fit.k);
  assert.ok(y(top) >= top - .01);
  const room = L.clearSheet({ top, foot, tray: top - 52 }, f, {});
  assert.ok(room.k >= .5 && room.y + (top - room.y) * room.k > top - 52);
  assert.ok(y(foot) <= f.goTop - require('../../../pages/playrun/components/q-spell/model').clearance(f.h) + .01);
});

test('B03 选字答对回执一到宠物就来，成品读完不再来一次', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const shell = 'pages/playrun/components/q-shell', got = [], good = [];
  const env = world({
    load: d => load(d === shell ? d : d.endsWith('/run-pet') ? shell + '/pet-ph' : shell + '/ph'),
    measure: () => ({ width: 334, height: 64, left: 0, top: 0 }),
    before(i) { i._qsClock = { now: Date.now, after(ms, fn) { const id = setTimeout(fn, ms); return () => clearTimeout(id); } }; }
  });
  const data = { kit: clone(KITS.spell.kit), noEntry: true };
  const s = env.mount(shell, { modern: true, show: true, look: 'paper', pal: 'default', data, pet: 'peng' },
    { act: e => { if (e.detail.type === 'kitaction') got.push(e.detail.payload.detail); }, feel() {}, done() {} });
  try {
    s.selectComponent('.qs__pet').good = a => good.push(a);
    for (const label of ['渡', '口']) assert.ok(env.tap(s.selectComponent('.qs__kid'), n => n.at['aria-label'] === label));
    assert.equal(got.length, 1);
    assert.equal(good.length, 0);
    s.setProps({ data: { ...data, kit: require('./kits').whole('spell', data.kit, got[0]) } });
    assert.equal(s.data.phase, 'right');
    t.mock.timers.tick(200);
    assert.equal(good.length, 1);
    assert.equal(good[0].first, true);
    t.mock.timers.tick(3000);
    assert.equal(good.length, 1);
  } finally { s.detach(); }
});
