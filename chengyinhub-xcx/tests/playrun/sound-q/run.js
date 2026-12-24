'use strict';
// 每种题 × 按下、对、错、完成：真的外壳加真的题组件，假时钟。外壳发出来的照总控那样送进 story/quiz-sound.js，听它叫了 core/sound.js 什么。
// kinds-1、kinds-2 各跑一半，好同时跑。SAY=1 打出每一声
const test = require('node:test'), assert = require('node:assert/strict');
const { ready } = require('../feel/phone.js'), { fake } = require('./fake.js');
const quiz = require('../../../pages/playrun/story/quiz-sound.js'), sound = require('../../../pages/playrun/core/sound.js'), { TABLE } = require('../../../pages/playrun/core/haptic.js');
const ALL = ['paper', 'stardust', 'survival', 'cyber'], at = (i) => ({ currentTarget: { dataset: { i } } });

const spell = (b) => async (P) => { const y = P.kid().play; y.tiles.tap(0); await P.go(900); y.tiles.tap(b); await P.go(900); y.tapGap(0); };
const table = (i) => async (P) => { P.kid().m.choose(i); P.kid().kick(); await P.go(300); P.s.onGo(); };
const rows = async (P, side) => { const m = P.kid()._e.model; for (const i of side.keys()) { m.tap(i); await P.go(80); if (side[i] < 0) { m.tap(i); await P.go(80); } } await P.go(500); for (let n = 0; n < 12; n += 1) { m.tap(-1); await P.go(250); } };
// look 哪几套画的是这种题；press 手落在读屏按钮的第几个；bad、good 怎么答错、答对，一共听到几次「对」
const K = {
  choice: { look: ['paper', 'cyber'], press: 0, bad: async (P) => P.kid().onPick(at(0)), good: async (P) => P.kid().onPick(at(2)) },
  'choice-dot': { look: ['stardust', 'survival'], press: 0, bad: async (P) => P.kid().onTap(at(2)), good: async (P) => P.kid().onTap(at(0)) },
  image: { look: ALL, press: 0, bad: async (P) => P.kid().onPick(at(0)), good: async (P) => P.kid().onPick(at(2)) },
  spell: { look: ALL, press: 0, bad: spell(5), good: spell(1) },
  order: { look: ALL, press: 1, bad: async (P) => P.kid().onRun(),
    good: async (P) => { const m = P.kid().game.model; for (let k = 0; k < 4; k += 1) { const s = m.order().indexOf('a' + (k + 1)); if (s !== k) { m.tap(s); await P.go(60); m.tap(k); await P.go(400); } } P.kid().onRun(); } },
  sorting: { look: ALL, press: 1, rights: 2, bad: (P) => rows(P, [1, 1, 1, 1]), good: async (P) => { await rows(P, [1, -1, 1, -1]); await P.go(1500); await rows(P, [1, -1]); } },   // 三类：分完一类响一次
  match: { look: ALL, press: 0, bad: async (P) => { const { m } = P.kid().r; m.tap(0); await P.go(300); m.tapLeft(1); }, good: async (P) => { const { m } = P.kid().r; for (let i = 0; i < 4; i += 1) { m.tap(i); await P.go(300); m.tapLeft(i); await P.go(2600); } } },
  story: { look: ALL, press: 0, rights: 0, good: async (P) => P.kid().onTap(at(1)) },
  table: { look: ALL, press: /守桥人/, bad: table(0), good: table(3) },
};

/** 一台手机：交一次就隔 300 毫秒回一次。log = 叫了什么、几级 */
async function open(name, look, more) {
  const P = await ready(name, look, 16, more), F = fake(), log = [], page = { data: { topicId: 1, themeBgmOn: true, dice: { look } }, _routeState: { sessionId: 's' } }, was = sound.play;
  global.wx.createWebAudioContext = F.wx.createWebAudioContext; Object.defineProperty(F, 'now', { get: () => P.now() / 1000 });
  sound.play = (n, o) => { const ok = was(n, o); if (ok) { log.push([P.now(), n, (o || {}).step || 0]); if (process.env.SAY) console.log(name, look, P.now(), n, (o || {}).step || 0); } return ok; };
  quiz.into(page); const fire = P.s.triggerEvent.bind(P.s); P.s.triggerEvent = (n, d, x) => { fire(n, d, x); if (n === 'feel') quiz.hear(d); };
  let asked = P.asked(), due = 0;
  const { go } = P;
  P.go = async (ms) => { for (let left = ms; left > 0; left -= 16) { await go(Math.min(16, left)); const a = P.asked(); if (a !== asked) { asked = a; due = P.now() + 300; } if (due && P.now() >= due) { due = 0; if (name === 'story') { P.kit = { ...P.kit, version: 2, ended: true, title: '', body: '她来了。' }; P.s.setProps(P.props()); } else P.judge(); } } };
  P.log = log; P.F = F; P.page = page; P.count = (n) => log.filter((x) => x[1] === n).length;
  P.over = () => { quiz.left(page); sound.play = was; delete global.wx.createWebAudioContext; P.free(); };
  return P;
}
const press = async (P, k) => { const L = P.keys(), q = k instanceof RegExp ? L.find((x) => x.n.at.class === 'qt__key' && k.test(x.name)) : L[k], n = P.log.length; if (P.name === 'spell') P.down([60, 600], { k: 0 }); else P.down([q.w ? q.x : 195, q.y]); await P.go(16); return P.log.slice(n).map((x) => x[1]); };

module.exports = (only) => only.forEach((name) => K[name].look.forEach((look) => {
  const X = K[name];
  test(`${name} ${look}：手一落下就响，只响一次`, async () => { const P = await open(name, look); try { assert.deepEqual(await press(P, X.press), ['touch']); } finally { P.over(); } });
  test(`${name} ${look}：答对，「对」${X.rights == null ? 1 : X.rights} 次，「完成」一次，在「对」后面；没有「错」`, async () => {
    const P = await open(name, look); try { await X.good(P); await P.go(9000); assert.equal(P.s._m.view().ph, 'read', '没做完');
      assert.equal(P.count('right'), X.rights == null ? 1 : X.rights); assert.equal(P.count('done'), 1); assert.equal(P.count('done2') + P.count('wrong'), 0); assert.equal(P.log.at(-1)[1], 'done'); assert.ok(P.F.most() <= 4);
    } finally { P.over(); }
  });
  if (X.bad) test(`${name} ${look}：答错，「错」一次，没有「对」和「完成」`, async () => {
    const P = await open(name, look); try { await X.bad(P); await P.go(6000); assert.equal(P.count('wrong'), 1); assert.equal(P.count('right') + P.count('done') + P.count('done2'), 0); assert.ok(P.F.most() <= 4); } finally { P.over(); }
  });
}));
