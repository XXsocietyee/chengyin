'use strict';
// 每种题怎么答一次交出去：node 的假手机（feel/phone.js）和浏览器（live.js）共用。P 要有 kid() 和 go(毫秒)；dn mv up 是手指
const at = (i) => ({ currentTarget: { dataset: { i } } });
const ALL = ['paper', 'stardust', 'survival', 'cyber'];
const LOOKS = { choice: ['paper', 'cyber'], 'choice-dot': ['stardust', 'survival'], image: ALL, spell: ALL, order: ALL, sorting: ALL, match: ALL, story: ALL };
// 量快慢时每种题挑一套，四套都轮到
const ONE = { choice: 'paper', 'choice-dot': 'stardust', image: 'survival', spell: 'cyber', order: 'stardust', sorting: 'paper', match: 'cyber', story: 'survival' };
const SEND = {
  choice: async (P) => { P.kid().onPick(at(0)); },
  'choice-dot': async (P) => { P.kid().onTap(at(2)); },
  image: async (P) => { P.kid().onPick(at(0)); },
  spell: async (P) => { const y = P.kid().play; y.tiles.tap(0); await P.go(900); y.tiles.tap(5); await P.go(900); y.tapGap(0); },
  order: async (P) => { for (let i = 0; i < 20 && !P.kid().game.model.g.sent; i += 1) { P.kid().onRun(); await P.go(200); } },
  sorting: async (P) => { const b = P.kid().data.box, h = (b.h - 60) / 50; P.dn([195, b.y + 60]); for (let n = 1; n <= 50; n += 1) { P.mv([195, b.y + 60 + n * h]); await P.go(16); } P.up([195, b.y + b.h]); await P.go(900); P.kid()._e.model.tap(-1); },
  match: async (P) => { const { m } = P.kid().r; m.tap(0); await P.go(300); m.tapLeft(m.g.S[0].slot === 0 ? 1 : 0); },
  story: async (P) => { P.kid().onTap(at(0)); },
};
module.exports = { LOOKS, ONE, SEND, ALL };
