const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const wxml = fs.readFileSync(path.join(ROOT, 'pages/square/detail/index.wxml'), 'utf8');
const js = fs.readFileSync(path.join(ROOT, 'pages/square/detail/index.js'), 'utf8');

test('r16 B16:作者在详情头部看到「审核中」等生命周期状态', () => {
  assert.match(wxml, /<view class="ph-time">\{\{info\.formattedCreateTime\}\}\{\{isMine && info\.lifecycleLabel \? ' · ' \+ info\.lifecycleLabel : ''\}\}<\/view>/);
  const api = fs.readFileSync(path.join(ROOT, 'utils/community-post-api.js'), 'utf8');
  assert.match(api, /CHECKING: '审核中'/);
});

test('r16 B17:回复行写「回复 xxx」,回复按钮有可见文字与样式', () => {
  assert.match(wxml, /<text wx:if="\{\{item\.replyLabel\}\}" class="item-reply-to">\{\{item\.replyLabel\}\}：<\/text>\{\{item\.contents\}\}/);
  assert.match(wxml, /<button class="cy-spr comment-like"[^>]*bindtap="msgClick"[^>]*>\s*<cy-icon name="comment" size="32" \/>\s*<text>回复<\/text>/);
  const start = js.indexOf('function withReplyLabels');
  const end = js.indexOf('\nconst GONE_POST_MSG', start);
  const withReplyLabels = new Function(js.slice(start, end) + '; return withReplyLabels;')();
  const rows = [{ id: 57, memberNickname: '小王', parentId: 0 }, { id: 58, memberNickname: '小李', parentId: 57 },
    { id: 59, parentId: 1 }, { id: 60, parentId: 61 }, { id: 61, lifecycle: 'DELETED' }];
  withReplyLabels(rows, rows);
  assert.deepEqual(rows.map(r => r.replyLabel), ['', '回复 小王', '回复评论', '回复评论', '']);
});

test('r16 B31:畸形帖文 id / 俱乐部 id 不发请求,直接「链接无效」', () => {
  assert.match(js, /const idValid = \/\^\[1-9\]\[0-9\]\{0,18\}\$\/\.test\(rawId\)/);
  assert.match(js, /detailState: id \? 'loading' : \(rawId \? 'invalid' : 'missing-param'\)/);
  assert.ok(js.includes("if (/参数类型不匹配|参数\\[/.test(String(res.msg || ''))) { that.setData({ detailState: 'invalid'"), '服务端参数类型原文改成「链接无效」');
  assert.match(wxml, /wx:elif="\{\{detailState === 'invalid'\}\}">\s*<cy-empty[^>]*title="链接无效"/);
  const club = fs.readFileSync(path.join(ROOT, 'pages/club/detail/index.js'), 'utf8');
  assert.match(club, /const id = \/\^\[1-9\]\[0-9\]\{0,15\}\$\/\.test\(rawId\) && Number\.isSafeInteger\(Number\(rawId\)\) \? Number\(rawId\) : null;/);
  assert.match(club, /if \(rawId\) \{ this\.setData\(\{ detailLoaded: true, clubGoneText: '链接无效' \}\); return; \}/);
});
