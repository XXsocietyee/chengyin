// 选字、排序、分类整条路的录像，开着掷骰。跑的是 ../m7-q/shoot.js 和 film.js，参数一样，状态名「选字-整条路」「排序-整条路」「分类-整条路」。
// 先录网页（--only web），再录小程序（--only mini）：小程序照网页每一下按下的那一帧按。
// 用法：node shoot.js --tool <M7-n>/tests/playrun/m7-n --proto <proto> --state 选字-整条路 --look stardust --only web --out 目录 --film 目录
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(__dirname, '../../..'), MOCK = path.join(X, '../contract/dice-run/mock-server.js'), RT = path.join(X, 'scripts/dice-shot/runtime.js')
// 只在内存里换：假服务器的答案和那句话换成《最后一件失物》这三站的；截图工具把手指交出来，好一帧一帧地拖
const SWAP = {
  [MOCK]: [[/\nconst ANSWER = [^\n]*/, "\nconst ANSWER = { match: [['a', '1'], ['b', '2'], ['c', '3'], ['d', '4']], sorting: { cats: ['x', 'y'], placement: { a: 'x', b: 'y', c: 'x', d: 'y' } }, order: ['a', 'b', 'c', 'd'], spell: '渡口' }"], [/\nconst FAIL = [^\n]*/, "\nconst FAIL = { match: '再翻翻簿子。', sorting: '有一件放错了边。', order: '有一处接不上，再听一遍。', spell: '船从哪儿开？' }"],
    [/words: r\.done[^\n]*?\)\), log:/, "words: Object.entries(v.judges).filter(([, j]) => j.kind === 'order' && j.result === 'solved').map(([n]) => ({ stop: +n, text: '末班船' })), log:"]],   // 真服务器判对就给大词（DiceRunStory.words）
  [RT]: [['  R.fire = fire;', '  R.fire = fire; R.finger = () => finger;'],
    // 工具每次都把对象属性重送一遍，微信只送改过的；重送会让选字正拖着的字块掉下来（差别.md 里记了）
    ["(a[k] !== inst.props[k] || (a[k] && typeof a[k] === 'object'))", "((inst.js = inst.js || {}), a[k] && typeof a[k] === 'object' ? inst.js[k] !== JSON.stringify(a[k]) && ((inst.js[k] = JSON.stringify(a[k])), true) : a[k] !== inst.props[k])"]],
}
const read = fs.readFileSync, swap = (f) => SWAP[f].reduce((s, [a, b]) => { const t = s.replace(a, () => b); if (t === s) throw new Error('要换的那行找不到了：' + f); return t }, read(f, 'utf8'))
fs.readFileSync = (f, ...a) => (SWAP[f] ? swap(f) : read(f, ...a))
const js = Module._extensions['.js']; Module._extensions['.js'] = (m, f) => (f === MOCK ? m._compile(swap(f), f) : js(m, f))
require('./hands.js').plug(require('../m7-q/film.js'))
require('../m7-q/shoot.js')
