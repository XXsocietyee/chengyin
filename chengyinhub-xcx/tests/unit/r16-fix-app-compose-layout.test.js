const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '../../pages/square/components/cy/post-compose/index.wxss'), 'utf8');

test('r16 B15:图片格一行四格按列宽均分,删除 × 绝对定位在格子右上角', () => {
  assert.match(css, /\.cmp-pic \{[^}]*width: calc\(\(100% - 3 \* var\(--cy-space-2\)\) \/ 4\);[^}]*padding-top: calc\(\(100% - 3 \* var\(--cy-space-2\)\) \/ 4\);/);
  assert.match(css, /\.cmp-pic-img \{[^}]*position: absolute;[^}]*width: 100%;[^}]*height: 100%;/);
  // z22:改为单类 .cmp-pic-x(后代选择器真机未生效)
  assert.match(css, /\.cmp-pic-x \{[^}]*position: absolute;[^}]*top: var\(--cy-space-1\);[^}]*right: var\(--cy-space-1\);/);
});

test('r16 B21:俱乐部模式计数显示 /300,超长在提交前拦下并提示', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/square/components/cy/post-compose/index.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../../pages/square/components/cy/post-compose/index.js'), 'utf8');
  assert.match(wxml, /\{\{contentLen \|\| 0\}\}\/\{\{clubId \? 300 : 8000\}\}/);
  assert.match(js, /const CLUB_POST_MAX_LEN = 300;/);
  const gate = js.indexOf('content.length > CLUB_POST_MAX_LEN');
  assert.ok(gate > 0 && gate < js.indexOf('that.publishClubPost(content)'), '超长闸在俱乐部发布之前');
  assert.ok(gate < js.indexOf('that._submitting = true;', gate - 400), '超长闸在置提交中之前,不会卡住按钮');
});
