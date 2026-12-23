'use strict';
// 排序在小屏上的几种最挤的样子。给 ../shots.js 用。
const { scene, GO, eight, longText } = require('../../../../pages/playrun/components/q-order/demo.js');
const { area, note } = require('../area.js');

const MIX = ['h', 'c', 'a', 'f', 'b', 'g', 'e', 'd'];
const LINES = ['她把录音机抱到窗台上，喇叭朝着河，等灯灭了', '船笛响了三声，对岸有人举着灯站起来往这边看', '座位空了，带子还在转，票根夹在第十二页里面', '有人捡起它，擦干净，送到这儿登了记才离开', '雨停以后，渡口只剩她一个人，还在等末班船', '她对着空椅子说完一句，停了很久才按下停止'];
const six = Object.fromEntries(LINES.map((s, i) => ['abcdef'[i], s]));
const base = (o) => Object.assign({ area: (w) => area(w, 'order') }, o);
const SIX = base({ ids: ['f', 'c', 'a', 'e', 'b', 'd'], text: six, answer: 'abcdef'.split('') });
const LONG = base({ ids: MIX, text: longText, answer: eight, word: '听得见的声音' });
const BARE = { kit: { hasWord: false }, word: '', peek: false };
const run = (s) => s.at(GO, () => s.model.run());
const right = (s) => { s.at(GO, s.sort); s.at(3, () => s.model.run()); };
const hint = (chars) => (s) => s.at(GO, () => s.model.note(note(s.game.zone.w, 'order', chars)));
const all = (name, o) => ({
  [`${name}-开`]: scene([2300], () => {}, o),
  [`${name}-提示`]: scene([3800], hint(40), o),
  [`${name}-捋`]: scene([2900], (s) => s.drag(GO, s.tool, s.foot, 1.2, true), Object.assign({}, o, { wait: 0.1 })),
  [`${name}-错`]: scene([8500], run, o),
  [`${name}-对`]: scene([9500], right, o),
});

module.exports = { scenes: Object.assign({}, all('六条', SIX), all('八条', LONG), all('六条无词', Object.assign({}, SIX, BARE)), all('八条无词', Object.assign({}, LONG, BARE))) };
