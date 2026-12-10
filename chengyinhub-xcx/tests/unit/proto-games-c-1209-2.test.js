// AUDIT-GAMES lane C(2026-12-09 games-c-2):拍照 / 拍照题 / D20 自定 DC 的文案与结算句照原型。
//  · qaShot G:232 → G:227:过了说「通过审核，照片收进证据卡」
//  · photoCheck 出卡 G:227:「藏品卡已收进背包」
//  · d20 D:268 眉标「检定 · 属性」、D:329 算式写属性名、D:334-336 结算句(成败只读回执)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '../../pages/playkit/components');
const read = (kit, ext) => fs.readFileSync(path.join(DIR, kit, 'index.' + ext), 'utf8');

test('qaShot: 过了那一句照原型 photoCheck', () => {
  assert.match(read('playkit-qa', 'js'), /const HEAD_SHOT = '通过审核，照片收进证据卡';/);
});

test('photoCheck: 出卡那一句「藏品卡已收进背包」', () => {
  const m = read('playkit-photocheck', 'wxml');
  assert.match(m, /'藏品卡已收进背包'/);
  assert.doesNotMatch(m, /已收进藏品册'/);
});

test('d20: 眉标「检定 · 属性」在题目上面,算式写属性不写「加值」', () => {
  const m = read('playkit-diceroll', 'wxml');
  assert.match(m, /<view class="d20__kick pe pe--blur">检定 · 属性<\/view>\s*<view class="d20__title/);
  assert.match(m, /\{\{d20\.op\}\}属性 <text class="d20__b">\{\{d20\.bonus\}\}<\/text>/);
  // FEEDBACK 1210-d:结算句是原型 finish → api.ok 那一行(成功 ✓ + 一句,失败安静一句),停稳一拍后才出
  assert.match(m, /<view wx:if="\{\{d20Done\}\}" class="gk-res \{\{d20\.ok \? '' : 'gk-res--quiet'\}\} pk-in"[^>]*>\s*<cy-gk-mark wx:if="\{\{d20\.ok\}\}"[^>]*\/>\s*<view class="gk-res__t">\{\{d20\.settle\}\}<\/view>/);
});

test('d20: 结算句只读回执 success,失败也说故事继续', () => {
  const src = read('playkit-diceroll', 'js');
  const body = src.slice(src.indexOf('function trackPct'), src.indexOf('const reducedMotionBehavior'));
  const d20View = vm.runInNewContext(body + ';d20View');
  const v = (total, kept, success, dc = 12, mod = 2) => d20View({ total, kept, values: [kept], success }, dc, mod).settle;
  assert.equal(v(21, 19, true), '检定成功，过线 9 点');
  assert.equal(v(12, 10, true), '检定成功，正好过线');
  assert.equal(v(22, 20, true), '天然 20，大成功！');
  assert.equal(v(8, 6, false), '失败了，但故事继续');
  assert.equal(v(3, 1, false), '天然 1。失败了，但故事继续');
  // 客户端不判:回执说失败,哪怕算出来过线也不说成功
  assert.equal(v(15, 13, false), '失败了，但故事继续');
});
