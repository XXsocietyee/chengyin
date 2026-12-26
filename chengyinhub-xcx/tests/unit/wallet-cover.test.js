'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const was = { getApp: global.getApp, Page: global.Page, wx: global.wx };
const app = { globalData: {}, getImgUrl: src => src.startsWith('upload/') ? '/assets/' + src : '' };
let page;
global.getApp = () => app;
global.Page = p => { page = p; };
global.wx = { getStorageSync: () => '' };
require('../../subpackageMember/signup/index.js');
test.after(() => Object.assign(global, was));

function ticket(source, activity = false) {
  const row = { id: 31, ownerId: 4, registrationStatus: 2, paymentStatus: 2,
    [activity ? 'cmsActivity' : 'cmsTopic']: { id: 4, productType: 1, ...source } };
  const p = { ...page, data: structuredClone(page.data), setData(o) { Object.assign(this.data, o); },
    _topic: { list: activity ? [] : [row], state: 'ready' }, _activity: { list: activity ? [row] : [], state: 'ready' },
    _prefetchPlay() {}, _glassSync() {}, _playEnter() {}, _showQrIfNoGame() {} };
  p.rebuildTicketList();
  return p.data.ticketList[0];
}

for (const diceOn of [true, false]) test('城市票仅有轮播图，取本票首图且不改变进场选择，diceOn=' + diceOn, () => {
  const card = ticket({ diceOn, imgUrl: '', imgArr: 'upload/a.jpg,upload/b.jpg' });
  assert.equal(card.wImg, '/assets/upload/a.jpg');
  assert.equal(card.wEnter, diceOn ? 'STARDUST' : undefined);
  assert.equal(card.wSoft, undefined);
  assert.equal(card.wGo, '开始游戏');
  assert.equal('imgArr' in card, false);
});

test('主封面优先，主题和场次均跳过空白或不可用的候选图', () => {
  const imgArr = [' ', null, 'invalid', 'upload/b.jpg'];
  assert.equal(ticket({ imgUrl: '/original.jpg', imgArr }).wImg, '/original.jpg');
  assert.equal(ticket({ imgUrl: ' ', imgArr }).wImg, '/assets/upload/b.jpg');
  assert.equal(ticket({ imgUrl: null, imgArr: JSON.stringify(imgArr) }, true).wImg, '/assets/upload/b.jpg');
});

test('没有可用照片时保留空值，不借其他票的缓存图或伪造封面', () => {
  app.globalData.ticketPic = { url: '/other.jpg', path: '/other-local.jpg' };
  for (const imgArr of [undefined, null, ' , ', [], '[', '[]', [{ url: '/other.jpg' }]]) {
    assert.equal(ticket({ imgUrl: '', imgArr }).wImg, '');
  }
});
