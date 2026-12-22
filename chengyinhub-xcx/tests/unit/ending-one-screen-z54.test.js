'use strict';
// z54 业主(Q110i / Q110j,消失的她 结局 j7/j9):结局一屏不滚、顶上不留黑带、主视觉用真图不用字形徽章、有 ‹ 且第一下安卓返回就生效。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function reward(data, wonMedals, endingBadge) {
  const { methods } = require('../../pages/play/utils/play-stage-pops.js');
  const m = typeof methods === 'function' ? methods() : methods;
  return m._endingReward.call({ data, _wonMedals: wonMedals || [], _endingBadge: endingBadge || null, _themeReward: null });
}

test('结局主视觉:徽章没配图时借路线真图(封面 → 章节封面 → 最后走过那站的照片),名字仍是徽章名', () => {
  const nodes = [{ nodeId: 1, done: true, photo: 'https://x/a.jpg' }, { nodeId: 2, done: true, photo: 'https://x/b.jpg' }, { nodeId: 3, done: false, photo: 'https://x/c.jpg' }];
  const badge = { title: '旧印随行的守字人' };
  let r = reward({ mode: 1, nodes, topicCover: 'https://x/cover.jpg', chapter: { cover: 'https://x/ch.jpg' } }, [], badge);
  assert.equal(r.medal.img, 'https://x/cover.jpg');
  assert.equal(r.reward.name, '旧印随行的守字人');
  assert.equal(r.reward.img, '', '奖励名单里的图仍只认真配的徽章图,不把封面写成徽章图');
  r = reward({ mode: 1, nodes, topicCover: '', chapter: { cover: 'https://x/ch.jpg' } }, [], badge);
  assert.equal(r.medal.img, 'https://x/ch.jpg');
  r = reward({ mode: 1, nodes, topicCover: '', chapter: {} }, [], badge);
  assert.equal(r.medal.img, 'https://x/b.jpg', '最后一个走过的站');
  r = reward({ mode: 1, nodes: [], topicCover: '', chapter: {} }, [], badge);
  assert.equal(r.medal.img, '', '一张真图都没有才回落字形');
  r = reward({ mode: 1, nodes, topicCover: 'https://x/cover.jpg', chapter: {} }, [], null);
  assert.equal(r.medal.img, 'https://x/cover.jpg', '没有徽章也用路线封面,不用通用插图');
  assert.equal(r.reward, null);
});

test('结局:顶上只留胶囊那一行(padding-top = contentTop)、勋章区按屏高收、有 ‹;字形闪光只在没真图时出', () => {
  const w = read('pages/play/index.wxml');
  assert.match(w, /style="padding-top:\{\{previewEnding\.real \? chrome\.contentTop \+ 'px' :/);
  assert.doesNotMatch(w, /pv-ending__spk|<cy-frames/, '结局不再叠闪光 / 玻璃序列帧')
  assert.match(w, /<view class="play-back cyb cyb--at pv-ending__back" wx:if="\{\{previewEnding\.show && previewEnding\.real\}\}" style="top:\{\{chrome\.backMid\}\}px;[^"]*" bindtap="continueLifeEnding" aria-role="button" aria-label="返回"/);
  const css = read('pages/play/index.wxss');
  assert.match(css, /\.play--sky \.pv-ending__hero\{ height:22vh;/);
  assert.match(css, /\.play--sky \.pv-ending__medal\{ width:18vh; height:18vh; \}/);
  assert.match(read('pages/play/play-stage.wxss'), /\.pv-ending__medal \{[^}]*border-radius: 50%; overflow: hidden;/);
  assert.doesNotMatch(read('pages/play/play-stage.wxss'), /clip-path: polygon/)
  assert.match(css, /\.play--sky \.pv-ending__back\{ --sky-back:url\("data:image\/svg\+xml,[^"]*%23FFFFFF/);
});

test('结局:第一下安卓返回 = ‹ = 继续;整页离开守卫给结局和圣诞收尾页让位(确认框原来压在它们下面看不见)', () => {
  const w = read('pages/play/index.wxml');
  assert.match(w, /<cy-back-guard show="\{\{previewEnding\.show && previewEnding\.real\}\}" bind:back="continueLifeEnding" \/>/);
  const leave = /<cy-back-guard show="\{\{([^}]*)\}\}" bind:back="openLeaveConfirm" \/>/.exec(w)[1];
  assert.ok(leave.includes('!previewEnding.show'));
  assert.ok(leave.includes('!xmasFinale.show'));
  const xf = read('pages/playkit/components/xmas-finale/index.wxml');
  assert.match(xf, /<cy-back-guard show="\{\{!lotShow\}\}" bind:back="goBack" \/>/);
  assert.equal(JSON.parse(read('pages/playkit/components/xmas-finale/index.json')).usingComponents['cy-back-guard'], '/components/cy/back-guard/index');
});

test('圣诞收尾页徽章:用这一晚自己拍的照片(没拍用树图),都没有才回落字形', () => {
  const XE = require('../../pages/playkit/utils/xmas-end.js');
  assert.equal(XE.view({ photos: ['', 'https://x/me.jpg'] }).badge.img, 'https://x/me.jpg');
  assert.equal(XE.view({ photos: [], tiles: [{ src: '' }, { src: 'https://x/tree.jpg' }] }).badge.img, 'https://x/tree.jpg');
  assert.equal(XE.view({}).badge.img, '');
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /<image wx:if="\{\{ev\.badge\.img\}\}" class="xe-badge__g" src="\{\{ev\.badge\.img\}\}" mode="aspectFill" aria-hidden="true" \/><text wx:else class="xe-badge__g"/);
});

test('结局一屏预算:375×667(iPhone SE,contentTop 76px)上最长的组合(标题两行、正文四行、档案一行)也放得下', () => {
  // 数值取自上面的 WXSS(1rpx = 0.5px,22vh = 146.7px);档案一行 = 眉标 + 112rpx 缩略图行
  const rpx = 0.5, vh = 6.67;
  const parts = {
    top: 76, hero: 22 * vh + 16 * rpx, kicker: 21 * 1.4 * rpx,
    title: 19 * rpx + 2 * 56 * 1.28 * rpx, copy: 19 * rpx + 4 * 29 * 1.7 * rpx,
    archive: (40 + 28 + 26 * 1.4 + 24 + 112) * rpx, go: (40 + 104 + 24) * rpx,
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  assert.ok(total <= 667, '合计 ' + total.toFixed(0) + 'px');
});
