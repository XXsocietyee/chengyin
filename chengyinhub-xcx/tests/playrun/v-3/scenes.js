'use strict';
// 键盘题的截图场景：同一张桌子（q-spell/demo.js 的 table），手换成键盘。
const { KITS } = require('../m5-0/kits.js');
const ANY = Object.assign({}, KITS.spell.kit, { title: '捡到的地方是哪儿？', letterPool: null });
const cells = (text, miss) => Array.from(text).map((c, i) => ({ i, kind: miss.indexOf(i) >= 0 ? 'BLANK' : /[\s·]/.test(c) ? 'SEPARATOR' : 'PREFILLED', ch: miss.indexOf(i) >= 0 ? '' : c }));
const BOARD = { type: 'hangman', version: 1, inputMode: 'keyboard', title: '登记簿封皮上写着什么？', slots: cells('失物招领处', [1, 3]), pool: [], solved: false, feedback: '', wrongFeedback: '', failureSeq: 0 };
const LINE = '末班船停了十一年，座位上的录音机还在转，她在对岸等着有人把带子送过河去，听得见吗？';
const LONG = LINE.repeat(4).slice(0, 140), EN = 'The last ferry stopped eleven years ago, and the tape is still turning.';
const MAX = Object.assign({}, BOARD, { slots: cells(LINE.slice(0, 40), [1, 4, 13, 22, 38]) });

/** 一个字一个字打：at 秒开键盘，隔 0.18 秒一个，打完停 0.3 秒收 */
const typing = (word, at, stay) => {
  const L = Array.from(word), S = [[at, (t) => t.play.keys(true)]];
  L.forEach((_, i) => S.push([at + 0.15 + i * 0.18, (t) => t.play.type(L.slice(0, i + 1).join(''))]));
  if (!stay) S.push([at + 0.45 + L.length * 0.18, (t) => t.play.keys(false)]);
  return S;
};
const paste = (word, at, stay) => [[at, (t) => t.play.keys(true)], [at + 0.1, (t) => t.play.type(word)]].concat(stay ? [] : [[at + 0.4, (t) => t.play.keys(false)]]);
module.exports = { ANY, BOARD, MAX, LONG, EN, typing, paste };
