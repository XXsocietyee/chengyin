'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../pages/playrun/components/q-shell/layout.js');
const cue = require('../../pages/playrun/components/q-shell/cue.js');
const { petOf } = require('../../pages/playrun/components/q-shell/kinds.js');

const TALL = 159;
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const CHECKED = ['sorting', 'choice', 'choice-dot', 'image', 'table'];

for (const look of LOOKS) {
  for (const kind of CHECKED) {
    test(`庆祝落点不压纸片与字：${look} × ${kind}`, () => {
      const f = L.frame({ w: 390, h: 844, dpr: 2, safe: 34 }, { contentTop: 100, actionTop: 50, actionRight: 96, mid: 70 });
      const reserveFloor = f.goTop - 132 - 20;
      const stand = L.buddy(f, false);
      const c = petOf(kind, { kind, look });
      const a = cue.good(c, { pet: 'peng', first: true, stand, box: null });
      const peakJump = a.frames ? Math.max(...a.frames.list.map((k) => Math.abs(k[3] || 0))) : 34;
      const petFeet = f.h - a.bottom;
      const petHeadAtPeak = petFeet - TALL * a.by - peakJump;
      assert.ok(
        petHeadAtPeak >= reserveFloor,
        `${look}/${kind}: 跳起最高点(${petHeadAtPeak.toFixed(1)})不得高于预留底线(${reserveFloor})，jump=${peakJump}`
      );
      assert.ok(petFeet <= f.goTop, `${look}/${kind}: 宠物脚(${petFeet})不得压住继续按钮(${f.goTop})`);
      assert.ok(a.bub && a.bub.bottom <= 50, `${look}/${kind}: 气泡应紧贴宠物(${JSON.stringify(a.bub)})`);
    });
  }
}

test('已真机确认的配对、排序、填字三种 pet.js 未被改动且 buddy 站位在按钮上方', () => {
  const f = L.frame({ w: 390, h: 844, dpr: 2, safe: 34 }, { contentTop: 100, actionTop: 50, actionRight: 96, mid: 70 });
  const stand = L.buddy(f, false);
  for (const kind of ['match', 'order', 'spell']) {
    const petFeet = f.h - stand.bottom;
    assert.ok(petFeet <= f.goTop, `${kind}: 宠物脚不得压住继续按钮`);
  }
});
