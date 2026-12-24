// 录「答对 → 读回复 → 点继续 → 回到故事」，开着掷骰。录法、手势都是 ../m7-types-b/film.js 的，参数一样；多一个 --was：录改动以前的样子。
// 截图台是普通浏览器，这里照手机补一条：.chfull__stage 上动画样式给的 opacity:1 盖过内联的（dice-run.js _diceFallSky），滚动层那一句当成在手机上算。只在内存里换。
// 用法：node film.js --tool <dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <原型检出>/proto --kind choice --look stardust --only mini --out 目录 --film 目录 [--was]    先 --only web 再 --only mini
'use strict'
const fs = require('node:fs'), path = require('node:path'), X = path.join(__dirname, '../../..'), was = process.argv.indexOf('--was'); if (was > 0) process.argv.splice(was, 1)
process.env.FILM_PART = process.env.FILM_PART || '34'
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('找不到要换的那一句：' + a); return s.replace(a, () => b) }
const HIDE = '{{sky && dice.on && playKit.quiz', EDIT = {
  [path.join(X, 'pages/play/index.wxml')]: (s) => swap(s, HIDE, was > 0 ? '{{false && playKit.quiz' : '{{dice.on && playKit.quiz'),
  [path.join(X, 'pages/play/index.wxss')]: (s) => s + '\n.chfull__stage{opacity:1 !important}\n',
  [path.join(X, 'pages/playrun/story/quiz.js')]: (s) => (was > 0 ? swap(s, '  _quizLead() {', '  _quizLead() { return') : s),
}
const read = fs.readFileSync; fs.readFileSync = (f, ...a) => (EDIT[f] ? EDIT[f](String(read(f, 'utf8'))) : read(f, ...a))
require('../m7-types-b/film.js')
