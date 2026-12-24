// 排序整条路的录像，另外多量三样：压暗那一层多浓、一排心亮着几颗、网页和小程序各报了几次「错」。录法、手势都是 ../m7-types-a/shoot.js 的，参数一样。
// 用法：node shoot.js --tool <dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <原型检出>/proto --state 排序-整条路 --look stardust --only web --out 目录 --film 目录    先 web 再 mini
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), FILM = path.join(__dirname, '../m7-q/film.js')
const MINI = "veil: (() => { const e = one('.qs__veil'); return e ? op(e) : null })(), hearts: root.querySelectorAll('.rf__i').length ? [...root.querySelectorAll('.rf__img')].filter((e) => !/rf__img--off/.test(e.className)).length : null, wrongs: (() => { const s = window.M7N.stage && window.M7N.stage(); if (!s) return 0; if (!s.__fin) { s.__fin = 1; window.__wrongs = 0; const g = s._go; s._go = function (e) { if (e && e.type === 'seen' && e.what === 'wrong') window.__wrongs += 1; return g.apply(this, arguments) } } return window.__wrongs || 0 })(), hp: (() => { const s = window.M7N.stage && window.M7N.stage(); return s && s.data.run && s.data.run.stat ? s.data.run.stat.hp : null })(), "
const WEB = "veil: (() => { const e = one('.jn'); return e ? Math.round(Number(getComputedStyle(e, '::before').opacity) * op(e) * 100) / 100 : null })(), hp: (0, eval)('ST().hp'), wrongs: (0, eval)('S.wrong'), "
// 工具的假微信里「文件管理」是个空壳，宠物图先下到手机那一步就永远等不到，画面上没有宠物。改成没有文件管理，图直接从网址取，和手机上下好以后一样
const read = fs.readFileSync, HOLE = "if (/^create|Manager$/.test(k)) return () => quiet()"
fs.readFileSync = (f, ...a) => { const s = read(f, ...a); if (!/m7-n[\\/]inpage\.js$/.test(String(f))) return s; if (!String(s).includes(HOLE)) throw new Error('工具变了，找不到假微信那一行'); return String(s).replace(HOLE, () => "if (k === 'getFileSystemManager') return () => null; " + HOLE) }
const js = Module._extensions['.js']
Module._extensions['.js'] = (m, f) => {
  if (f !== FILM) return js(m, f)
  let n = 0; const src = fs.readFileSync(f, 'utf8').replace(/return \{ sc: sc && sc\.scrollTop, /g, (s) => { n += 1; return s + (n === 1 ? MINI : WEB) }); if (n !== 2) throw new Error('录像工具变了，量的那两处找不到')
  m._compile(src, f)
}
require('../m7-types-a/shoot.js')
