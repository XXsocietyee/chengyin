'use strict';
// 选字在小屏上的几种样子。给 ../shots.js 用。字是自己编的。
const { script, answer, slotsOf } = require('../../../../pages/playrun/components/q-spell/demo.js');
const { stubs } = require('../../spell-2/stubs.js');
const { area } = require('../area.js');

const kit = (word, miss, more, q) => ({ type: 'hangman', inputMode: 'pool', title: q || '牌子上缺的字是什么？', slots: slotsOf(word, miss), pool: Array.from(miss.map((i) => Array.from(word)[i]).join('') + more) });
const KITS = {
  五字: ['失物招领处', [1, 3], '人牌令勿头票'],
  两字: ['渡口', [0, 1], '山上桥头车站'],
  长句: ['末班船停了十一年座位上的录音机还在转', [1, 4, 6, 9, 13, 16], '桥头车站山上口河对岸灯等着有'],
  英文: ['HARBOUR', [0, 1, 2, 3, 4, 5, 6], 'TEMNSI'],
};
const go = (k) => { const [w, miss] = KITS[k], c = Array.from(w); return miss.slice(0, 2).map((i) => c[i]); };
const scenes = {};
if (typeof window !== 'undefined' && !window.wx) window.wx = { canvasToTempFilePath: (o) => o.success({ tempFilePath: '' }) }; // 答对要存成品图
Object.keys(KITS).forEach((k) => {
  const [w, miss, more] = KITS[k], old = kit(w, miss, more), A = (o) => Object.assign({ key: w, area: (W) => area(W, 'spell') }, o);
  scenes[`${k}-老题-开`] = { at: [700], mount: script(old, A(), []) };
  if (k === '英文') return;
  const fresh = stubs(old, w);
  scenes[`${k}-残笔-开`] = { at: [700], mount: script(fresh, A(), []) };
  if (miss.length === 2) scenes[`${k}-老题-错`] = { at: [6000], mount: script(old, A(), answer(go(k)[0], Array.from(more)[1], 2.6)) };
  if (miss.length === 2) scenes[`${k}-残笔-对`] = { at: [8000], mount: script(fresh, A(), answer(go(k)[0], go(k)[1], 2.6)) };
});
module.exports = { scenes, KITS, kit };
