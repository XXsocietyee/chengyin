const test = require('node:test');
const assert = require('node:assert/strict');
const m = require('../../../chengyinhub-xcx/pages/playrun/skins/assets-manifest.js');
const { compare, dump } = require('../manifest-check.js');

const clips = () => ({
  COLS: 8,
  TIER: { stage: { w: 360, h: 381 }, small: { w: 240, h: 254 } },
  CLIP: Object.fromEntries(Object.entries(m.FRAMES).map(([k, n]) => [k, { n }])),
});

test('一样就过', () => assert.deepEqual(compare(m, clips()), []));

test('帧数、动作、格子、列数差一样都报', () => {
  let c = clips(); c.CLIP.walk.n = 17; assert.equal(compare(m, c).length, 10);
  c = clips(); delete c.CLIP.poke; assert.equal(compare(m, c).length, 1);
  c = clips(); c.TIER.small.h = 250; assert.equal(compare(m, c).length, 59);   // 阿蓬六张是方格，不跟着这一档
  c = clips(); c.COLS = 6; assert.equal(compare(m, c).length, 130);
});

test('有一个宠物和别的不一样会报', () => {
  const odd = { ...m, petArt: (p, a, s) => ({ ...m.petArt(p, a, s), ...(p === 'mian' ? { frames: 1 } : {}) }) };
  const bad = compare(odd, clips());
  assert.equal(bad.length, 26);
  assert.ok(bad.every((x) => x.startsWith('mian/')));
});

test('五个宠物各 27 张', () => assert.equal(dump(m).length, 135));
