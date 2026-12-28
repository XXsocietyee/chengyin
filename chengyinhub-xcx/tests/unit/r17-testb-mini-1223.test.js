'use strict';
// r17 Test B(DevTools,r17 jar)七条小修 + 业主 12-23 分享默认图 / 分享标题不留空 / 占位图换新。
require('../helpers/loaded-acts.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('1 城市日课:服务端「*」(各城通用题)不露星号 —— 显示首页记下的城市,没有就不写城市', () => {
  assert.match(read('subpackageTools/components/city-daily/index.js'), /if \(q && q\.city === '\*'\) q\.city = city;/);
  assert.match(read('subpackageTools/components/city-daily/index.wxml'), /#\{\{q\.no\}\}\{\{q\.city \? ' · ' \+ q\.city : ''\}\}/);
});

test('2 作者漏斗:站名自带「1 · 」时去掉,行首编号只出现一次', () => {
  const { funnel } = require('../../subpackageA/utils/topic-funnel.js');
  const t = funnel({ runs: 3, nodes: [{ nodeId: 1, order: 1, title: '1 · 起点' }, { nodeId: 2, order: 2, title: '2. 钟楼' }, { nodeId: 3, order: 3, title: '' }, { nodeId: 4, order: 4, title: '2026 年的信' }] }).nodes.map((x) => x.t);
  assert.deepEqual(t, ['起点', '钟楼', '节点 3', '2026 年的信']);
});

test('3 探索目标:周格定宽靠左,8 格最宽 483rpx < 右下 + 浮钮左缘 604rpx', () => {
  const css = read('subpackageTools/components/city-daily/index.wxss');
  assert.match(css, /\.dq-c \{ flex: 1; max-width: 46rpx; height: 46rpx;/);
  assert.ok(31 + 8 * 46 + 7 * 12 < 750 - 38 - 108);
});

test('4 完成面板:「查看全部」半屏打开时托盘 / 三颗按钮 / 完成都不画', () => {
  const w = read('pages/play/index.wxml');
  assert.match(w, /class="finsheet__dock [^"]*" wx:if="\{\{!finAll\}\}"/);
  assert.match(w, /<view class="finsheet__settle" wx:if="\{\{allDone && !isPreview && !isMock && topicId && !finAll\}\}">/);
  assert.match(w, /<view class="finsheet__cta" wx:if="\{\{!finAll\}\}" bindtap="closeFinish"/);
});

test('5 提示面板:服务端 tag 跟类型名一样时不再拼成「答案 · 答案」', () => {
  const { project } = require('../../pages/play/utils/play-help-panel.js');
  const rows = project({ enabled: true, layers: [{ level: 1, type: 'TEXT', usable: true, tag: '方向' }, { level: 2, type: 'ANSWER', usable: true, tag: '答案' }] }).rows;
  assert.deepEqual(rows.map((r) => [r.label, r.tag]), [['文字提示', '方向'], ['答案', '']]);
});

test('6 证词四颗按钮一排:内距收窄、不换行(上一句 / 下一句不再两行)', () => {
  assert.match(read('pages/playkit/style/deduce.wxss'), /\.dk__acts \.sbtn2 \{ flex: 1; min-width: 0; padding: 0 8rpx; white-space: nowrap; \}/);
});

test('7 整页空态(含「请先购买自玩通行证」)有标准 ‹,在 z200 幕布里面', () => {
  assert.match(read('pages/play/index.wxml'), /<view class="play-empty" wx:if="\{\{!loading && emptyTip\}\}"><view class="play-back cyb cyb--at" style="top:\{\{chrome\.backMid\}\}px;[^"]*" bindtap="goBackDetail" aria-role="button" aria-label="返回"/);
});

test('8 分享默认图 = OSS 5:4 图;占位图文件名不变', () => {
  const { ROAM_SHARE_COVER, roamMenuShare } = require('../../utils/roam-menu-share.js');
  assert.equal(ROAM_SHARE_COVER, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/share/cy-share-default-v1.png');
  assert.equal(roamMenuShare().imageUrl, ROAM_SHARE_COVER);
  assert.ok(fs.existsSync(path.join(ROOT, 'images/route_city_cover.png')));
});

test('9 分享标题不留空(空标题微信只写小程序名「城瘾 Hub」)', () => {
  const { buildActivityShare } = require('../../utils/activity-share.js');
  assert.equal(buildActivityShare({ id: 3, name: '  ' }).title, '精彩活动');
  const { placeShare } = require('../../utils/place-share.js');
  assert.equal(placeShare('poi', 5, ' ', '').title, '这个地点');
  assert.match(read('pages/index/index.js'), /return \{ title: title \|\| '城瘾 · 城市剧情定向，边走边解谜', path: path \|\| '\/pages\/index\/index', imageUrl: imageUrl \};/);
  assert.doesNotMatch(read('pages/index/index.js'), /title: '城瘾Hub'/, '线上首页右上角转发写死「城瘾Hub」的那一处在 r17 已改');
  assert.match(read('pages/topic/merchantinfo/merchantinfo.js'), /: name\) \|\| '城瘾城市路线',/);
  assert.match(read('subpackageMember/market/pass/index.js'), /name = String\(this\.data\.card\.name \|\| ''\)\.trim\(\) \|\| '城瘾通行证'/);
});

test('10 占位图换成业主的新图(812×487,15639 B)', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'images/route_city_cover.png'));
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), 'b226e9bca836d19472eb45ad3ee52911640a67c407083d7c8e9ddccf049e0762');
  assert.equal(buf.readUInt32BE(16), 812);
  assert.equal(buf.readUInt32BE(20), 487);
});

test('r17 走查:整局走完时 排行榜 / 评价 / 分享卡 那一行不压「成就」页签和「查看全部」—— WebView 跟在页签后面(常规流),Skyline 钉在托盘上且整页让出 323rpx', () => {
  const css = read('pages/play/index.wxss');
  const w = read('pages/play/index.wxml');
  const base = /\n\.finsheet__settle\{([^}]*)\}/.exec(css)[1];
  assert.doesNotMatch(base, /position:\s*fixed/, 'WebView 外层会滚,钉住就会压住页签');
  assert.match(css, /\.play--sky \.finsheet__settle\{ position:fixed; z-index:5; left:38rpx; right:38rpx; bottom:calc\(188rpx \+ env\(safe-area-inset-bottom\)\); margin:0; \}/);
  assert.match(css, /\.play--sky \.finsheet--two\{ max-height:calc\(100vh - 323rpx - env\(safe-area-inset-bottom\)\); \}/, 'Skyline 整页高让出托盘(323rpx = 两行按钮)');
  assert.match(css, /\.play--sky \.finsheet__dock--two\{ height:calc\(323rpx/);
  assert.doesNotMatch(css, /\n\.finsheet__dock--two\{/, 'WebView 托盘只托「完成」一行');
  assert.doesNotMatch(w, /finsheet__pad/, '占位块不再需要');
  // 那一行紧跟在页签(含「查看全部」)后面
  const pane = w.indexOf('class="fin-pane__more"'), row = w.indexOf('<view class="finsheet__settle"');
  assert.ok(pane > 0 && row > pane && !/<view class="fin-pane/.test(w.slice(pane + 30, row)), '页签之后就是这一行');
});

test('r17f 真机:Skyline 完成面板分页内容框按实量定高(大数字用类名藏、路线卡等比收、框里能滚);「查看记录」直达面板也有 ‹、返回回结局', () => {
  const w = read('pages/play/index.wxml');
  const css = read('pages/play/index.wxss');
  assert.match(css, /\n\.finsheet--card \.finsheet__grid \.fst--hero, \.finsheet--card \.finsheet__grid \.fst--dup\{ display:none; \}/, 'Skyline 不认相邻兄弟选择器');
  assert.match(w, /\{\{routeCard\.on && !newLifeOS\.show \? 'finsheet--card' : ''\}\}" wx:if="\{\{showFinish\}\}"/);
  assert.match(w, /<scroll-view class="fin-pane__sc" scroll-y="\{\{finAll \|\| sky\}\}" style="\{\{finAll \? '' : finFit\.sc\}\}"/);
  assert.match(w, /<scroll-view scroll-y="\{\{!sky \|\| finFit\.over\}\}"[^>]*class="finsheet /);
  assert.equal((w.match(/style="\{\{finFit\.rw\}\}"/g) || []).length, 2, '路线卡 / 地图盒');
  // _finFit:量出来的高给内容框;不够就收路线卡(3:4)
  const { methods, data } = require('../../pages/play/utils/play-stage-pops.js');
  const m = typeof methods === 'function' ? methods() : methods;
  assert.deepEqual(data.finFit, {});
  const rects = [{ top: 644, height: 100 }, { top: 744, height: 46 }, { top: 658 }, { top: 722 }, { height: 253 }, { bottom: 642 }];
  global.wx = { getWindowInfo: () => ({ windowHeight: 844 }), createSelectorQuery: () => { const q = { in: () => q, select: () => q, boundingClientRect: () => q, exec: (cb) => cb(rects) }; return q; } };
  const page = Object.assign({ _sky: true, data: { showFinish: true, finAll: false, finFit: {}, routeCard: { on: true, ready: true } }, setData(o) { Object.assign(this.data, o); } }, m);
  page._finFit(0);
  const f = page.data.finFit;
  assert.equal(f.h, 101); assert.equal(f.rh, 96); assert.equal(f.over, false);
  assert.match(f.rw, /^height:96px;max-height:none;width:72px;max-width:none$/);
  rects[0].top = 487; rects[1].top = 588; rects[4].height = 96; page._finFit(0);   // 收完之后再量:同一个结果,不来回跳
  assert.equal(page.data.finFit, f);
  page._sky = false; page.data.finFit = {}; page._finFit(0); assert.deepEqual(page.data.finFit, {}, 'WebView 不动');
  delete global.wx;
  const js = read('pages/play/index.js');
  assert.match(js, /if \(this\._finSeen && this\._finSeen\(\)\) \{ card\(true\); finish\(\); \} else card\(\);/, '回看:结局卡在面板后面备好(real、不显示)');
  assert.match(js, /const card = \(behind\) => \{[^\n]*this\._showEnding\(\{ show: !behind, real: true,/);
  assert.match(w, /<cy-back-guard show="\{\{showFinish && previewEnding\.real && !finAll\}\}" bind:back="backToEnding" \/>/);
});
