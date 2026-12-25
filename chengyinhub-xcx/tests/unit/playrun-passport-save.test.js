'use strict';
// 护照路线卡那一页的「保存图片」：和「分享」是同一张图，带着路径发给故事页；画不成要说一声
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const X = path.resolve(__dirname, '../..');
let def; global.Behavior = (b) => b; global.Component = (c) => { def = c; };
require(path.join(X, 'subpackagePass/run-passport/index.js'));
const M = def.methods;

function book(pic) {
  const sent = [], job = { all: [], clock: { wait: async () => {} } };
  const c = { ...M, data: { busy: false, lifted: false }, _job: job, shot: 0, setData(d) { Object.assign(this.data, d); }, fireFeel() {}, fireAct: (type, payload) => sent.push([type, payload]), async _shoot() { this.shot += 1; if (pic instanceof Error) throw pic; return pic; } };
  const tap = async (type) => { c.onAct({ currentTarget: { dataset: { type } } }); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)); };
  return { c, sent, tap };
}

test('点「保存图片」：带着画好的那张图发出去，再点「分享」不重画', async () => {
  const b = book('wxfile://trip.jpg');
  await b.tap('save'); assert.deepEqual(b.sent, [['save', { path: 'wxfile://trip.jpg' }]]); assert.equal(b.c.data.busy, false);
  await b.tap('share'); assert.deepEqual(b.sent[1], ['share', { path: 'wxfile://trip.jpg' }]); assert.equal(b.c.shot, 1);
});
test('没画好：说一声，不是没反应；再点还能再试', async () => {
  for (const bad of ['', new Error('x')]) { const b = book(bad); await b.tap('save'); assert.equal(b.sent[0][0], 'share-failed'); await b.tap('save'); assert.equal(b.c.shot, 2); }
});
test('正在画的时候再点不发第二次；手里拿着一样时点不动', async () => {
  const b = book('p'); b.c.data.busy = true; await b.tap('save'); assert.deepEqual(b.sent, []);
  b.c.data.busy = false; b.c.data.lifted = true; await b.tap('save'); assert.deepEqual(b.sent, []);
});
