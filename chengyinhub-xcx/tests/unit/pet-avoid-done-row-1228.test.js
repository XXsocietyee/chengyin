'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPet } = require('../../pages/playrun/components/run-pet/core.js');

let component;
global.Behavior = (b) => b;
global.Component = (c) => { component = c; };
require('../../pages/playrun/components/run-pet/index.js');
delete global.Component;
delete global.Behavior;

function rig(t, rectsBySel, look = 'stardust') {
  const W = 390, H = 844, ticks = [];
  const page = {
    data: { chapterFull: true, dice: { scene: 'story', look, cards: {}, leads: {} } },
    createSelectorQuery() {
      const rows = [];
      return {
        selectAll(sel) { rows.push(rectsBySel[sel] || []); return this; },
        boundingClientRect() {},
        exec(cb) { cb(rows); },
      };
    },
  };
  global.getCurrentPages = () => [page];
  global.wx = { getWindowInfo: () => ({ windowWidth: W, windowHeight: H }), nextTick: (f) => ticks.push(f) };
  t.after(() => { delete global.getCurrentPages; delete global.wx; });
  const pet = {
    ...component.methods,
    _on: true,
    data: { ...component.data, mode: 'corner', storyCard: true, look },
    setData(p) { Object.assign(this.data, p); },
  };
  pet._core = createPet({ base: () => 0, W, H, mode: 'corner', storyCard: true, onView() {}, emit() {} });
  pet.avoid();
  while (ticks.length) ticks.shift()();
  return pet.data.clearance;
}

for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  test(`run-pet avoid() 在 ${look} 外观下避让已完成行的右侧文字与箭头`, (t) => {
    const titleRect = [{ top: 710, bottom: 752, left: 260, right: 365, width: 105, height: 42 }];
    const c1 = rig(t, { '.dc-done .dc-title': titleRect }, look);
    assert.match(c1, /translateY\(-\d+px\)/, `${look}: 应避让 .dc-done .dc-title`);

    const resultRect = [{ top: 756, bottom: 790, left: 250, right: 368, width: 118, height: 34 }];
    const c2 = rig(t, { '.dc-done .dc-result': resultRect }, look);
    assert.match(c2, /translateY\(-\d+px\)/, `${look}: 应避让 .dc-done .dc-result`);

    const arrowRect = [{ top: 740, bottom: 784, left: 326, right: 370, width: 44, height: 44 }];
    const c3 = rig(t, { '.dc-done .dc-arrow': arrowRect }, look);
    assert.match(c3, /translateY\(-\d+px\)/, `${look}: 应避让 .dc-done .dc-arrow`);

    const countRect = [{ top: 756, bottom: 790, left: 300, right: 365, width: 65, height: 34 }];
    const c4 = rig(t, { '.dc-done .dc-count': countRect }, look);
    assert.match(c4, /translateY\(-\d+px\)/, `${look}: 应避让 .dc-done .dc-count`);
  });
}

test('run-pet avoid() 左侧文字不触发无谓避让', (t) => {
  const leftOnly = [{ top: 720, bottom: 760, left: 30, right: 180, width: 150, height: 40 }];
  assert.equal(rig(t, { '.dc-done .dc-title': leftOnly, '.dc-done .dc-result': leftOnly }), '');
});
