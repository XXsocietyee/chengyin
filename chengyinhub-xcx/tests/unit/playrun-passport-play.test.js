'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { playOf } = require('../../pages/playrun/story/passport-play.js');
const panel = require('../../pages/playrun/components/panel-items/index.js');

const run = { enabled: true, sessionId: 'a', pet: 'peng', stat: {}, caps: {}, zero: [], gifts: [], road: {}, echo: [], words: [], start: { ok: true }, side: { title: '旧信', gift: '信封背面有个日期' }, clue: '表停在十点',
  mid: null, ending: { lines: ['门开了。', '灯还亮着。'], version: 'A' }, end: { final: true, n: 12 }, answers: [{ nodeId: '1', stop: 1, payload: { said: '答案甲' } }],
  items: [{ stop: 1, in: 'bag', id: 'tea', name: '热茶', stat: 'hp', d: 1, img: 't.png' }, { stop: 2, in: 'bag', name: '一把钥匙' }, { stop: 2, from: 'x', in: 'gone', name: '丢掉的' }] };
const nodes = [{ nodeId: 1, chapterId: 7, name: '旧书店', lat: 1, lng: 2, done: true, doneAt: 5, picUrl: 'mine.jpg,b.jpg' }, { nodeId: 2, chapterId: 8, name: '码头', done: true, imgUrl: 'stop.jpg' }];
const story = { enabled: true, inventoryEnabled: true, items: [], pendingRows: [], clues: [{ id: 'c', name: '纸条', content: '往北走' }] };

test('站、图、背包、线索、结局那句都给，用的是背包那一屏同一份', () => {
  const themeBag = panel.bag(story, run, { nodes, chapterId: 7, art: (n) => (n.includes('钥匙') ? 'key.png' : '') });
  const p = playOf({ nodes, chapterCards: [{ id: 7, cover: 'c7.jpg,x.jpg' }], chapter: { id: 8, cover: 'c8.jpg' }, topicName: '失物', topicCover: 'cover.jpg', themeBag, dice: { page: { ending: {} } } }, run);
  assert.equal(p.cover, 'cover.jpg');
  assert.equal(p.ending, '灯还亮着。');
  assert.deepEqual(p.nodes.map((n) => [n.name, n.picUrl, n.imgUrl, n.chapterImg]), [['旧书店', 'mine.jpg', '', 'c7.jpg'], ['码头', '', 'stop.jpg', 'c8.jpg']]);
  assert.deepEqual(p.bag.items.map((i) => [i.name, i.image]), [['热茶', 't.png'], ['一把钥匙', 'key.png']]);
  assert.deepEqual(p.bag.clues, ['往北走', '表停在十点', '信封背面有个日期']);
  assert.ok(!JSON.stringify(p).includes('答案甲'), '答案不给');
});

test('什么都没有也不抛，全是空的', () => {
  const p = playOf({ dice: {} }, null);
  assert.deepEqual(p, { topicName: '', cover: '', ending: '', nodes: [], bag: { items: [], clues: [] } });
});
