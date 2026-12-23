/* 骰子替身：直接用静态画面那两颗，方法和 run-die/engine/die.js 一样 */
'use strict';
const { flatDie, flatRest } = require('../engine/flat.js');
module.exports = { makeDie: (s, o) => flatDie(s, o), restDie: (s, o) => flatRest(s, o) };
