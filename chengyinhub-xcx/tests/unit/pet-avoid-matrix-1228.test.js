'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createPet } = require('../../pages/playrun/components/run-pet/core.js');

const ROOT = path.join(__dirname, '../..');
let component;
global.Behavior = (b) => b;
global.Component = (c) => { component = c; };
require('../../pages/playrun/components/run-pet/index.js');
delete global.Component;
delete global.Behavior;

function rig(t, rectsBySel, { look = 'paper', stay = null, stayBox = null } = {}) {
  const W = 390, H = 844, ticks = [];
  const page = {
    data: { chapterFull: true, chrome: { contentTop: 94 }, dice: { scene: 'story', look, cards: {}, leads: {}, stay } },
    createSelectorQuery() {
      const rows = [];
      return {
        selectAll(sel) { rows.push(rectsBySel[sel] || []); return this; },
        select(sel) { rows.push(sel === '#dc-stay' ? stayBox : null); return this; },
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

function assertNotCovering(clearance, targetRect, H = 844, high = 158) {
  if (/visibility:hidden/.test(clearance)) return;
  const m = /translateY\((-?\d+)px\)/.exec(clearance);
  const dy = m ? Number(m[1]) : 0;
  const petBottom = H + dy;
  const petTop = petBottom - high;
  const overlaps = targetRect.bottom > petTop && targetRect.top < petBottom;
  assert.equal(overlaps, false, `宠物 [${petTop}, ${petBottom}] 不应遮挡 [${targetRect.top}, ${targetRect.bottom}] (clearance=${clearance})`);
}

for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  for (const [label, cardBottom] of [['屏幕里', 760], ['刚好到底', 844], ['超出', 960]]) {
    test(`run-pet 避让矩阵：${look} × 卡底${label}(${cardBottom})`, (t) => {
      const btn = { top: cardBottom - 68, bottom: cardBottom - 20, left: 220, right: 365, width: 145, height: 48 };
      const mapField = { top: cardBottom - 410, bottom: cardBottom - 80, left: 15, right: 375, width: 360, height: 330 };
      const body = { top: 150, bottom: 260, left: 24, right: 366, width: 342, height: 110 };
      const c = rig(t, { '.dc-go': [btn], '.dc-live .dc-field': [mapField], '.dc-body': [body] }, { look });
      if (btn.top < 844 && btn.bottom > 94) assertNotCovering(c, btn);
      if (mapField.top < 844 && mapField.bottom > 94) assertNotCovering(c, mapField);
    });
  }
}

test('run-pet 不把 dice.stay 隐藏掉的常驻卡（#dc-stay）算进避让', (t) => {
  const hiddenBtn = { top: 750, bottom: 798, left: 220, right: 365, width: 145, height: 48 };
  const stayBox = { top: 400, bottom: 820, left: 15, right: 375, width: 360, height: 420 };
  const c = rig(t, { '.dc-go': [hiddenBtn] }, { stay: { on: false, pin: true, m: { id: 'stay' } }, stayBox });
  assert.equal(c, '', '隐藏的 dice.stay 卡片按钮不应该触发避让');
});

test('pages/play _settleStory 滚动停稳后重新调用 _dicePet.avoid()', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8');
  const m = src.match(/_settleStory\(\)\s*\{[\s\S]{0,300}/);
  assert.ok(m && /_dicePet\?\.avoid/.test(m[0]), '_settleStory() 必须重新调用 _dicePet.avoid()');
});
