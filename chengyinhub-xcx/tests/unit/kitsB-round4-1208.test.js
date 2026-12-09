/**
 * kitsB 第四轮(FEEDBACK-games-r5 第 1 条):内嵌的拍照打卡(qa 拍照档)是原型 qaShot → photoCheck 的取景构图,不是卡里一块虚线框。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('内嵌拍照打卡:高取景卡 + 题目压在卡上 + 从相册选 | 快门 的栏', () => {
  const wxml = read('pages/playkit/components/playkit-qa/index.wxml');
  assert.match(wxml, /<view class="qs__ttl" wx:if="\{\{inline\}\}">\{\{shotLead\}\}<\/view>/);
  assert.match(wxml, /wx:if="\{\{mode === 'shot' && !passed && !finished\}\}" class="qs__bar \{\{inline \? 'qs__bar--in' : ''\}\}"/);
  const wxss = read('pages/playkit/components/playkit-qa/index.wxss');
  assert.match(wxss, /\.qs__frame--inline \{ height: 904rpx; box-shadow: none; \}/);
  assert.doesNotMatch(wxss, /\.qs__frame--inline[^}]*dashed/);
  assert.match(wxss, /\.qs__bar--in \{ position: relative;/);
});

test('台面:qa 拍照档内嵌不套卡框(其余问答照旧)', () => {
  const src = read('pages/playkit/components/play-stage/index.js');
  assert.match(src, /CARD_TYPES\[kit\.type\]\) && !\(kit\.type === 'qa' && String\(kit\.mode \|\| ''\)\.toLowerCase\(\) === 'shot'\)/);
});
