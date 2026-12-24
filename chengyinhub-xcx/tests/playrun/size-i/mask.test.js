// 轮廓数据压过以后，解出来和压之前逐字一样。
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const zlib = require('node:zlib');
const MASK = require('../../../pages/playrun/components/run-win/engine/mask.js');
const { inflate } = require('../../../pages/playrun/core/inflate.js');

test('五个宠物的轮廓、格子、颜色和压之前逐字一样', () => {
  // 压之前整个模块 JSON.stringify 的 sha256
  assert.equal(createHash('sha256').update(JSON.stringify(MASK)).digest('hex'), 'f4c39c019e06c2ce398ffd71cde493ce25518e9acc64f36f728f66f9ad8af5c3');
});
test('没有的宠物还是 undefined；同一个宠物只解一次', () => {
  assert.equal(MASK.PETS.nobody, undefined);
  assert.equal(MASK.PETS.peng, MASK.PETS.peng);
});
test('inflate 和 zlib 解出来一样：长串、远处的重复、各种长度', () => {
  let s = 7;
  const rnd = (n) => { s = (s * 48271) % 2147483647; return s % n; };
  for (let k = 0; k < 40; k += 1) {
    let t = '';
    while (t.length < 3000 + k * 900) t += rnd(3) && t.length ? t.substr(rnd(t.length), 1 + rnd(400)) : String.fromCharCode(32 + rnd(95));
    const z = zlib.deflateRawSync(t, { level: 9 }).toString('base64').replace(/=+$/, '');
    assert.equal(inflate(z), t);
  }
});
