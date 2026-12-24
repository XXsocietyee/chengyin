// 用 m7-aa/shoot.js 拍，只把状态换成这里的。用法同它：node shoot.js --tool <dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <原型检出>/proto [--state 背包物品] [--look stardust] --out 目录
// 截图工具不认返回守卫那个 0 尺寸的 page-container，面板会整张空着：读进来的时候换成 view，源文件不动。
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), X = path.join(__dirname, '../../..')
const file = require.resolve('../m7-aa/states.js'), mine = require('./states.js'), m = new Module(file)
Object.assign(m, { filename: file, loaded: true, exports: mine }); require.cache[file] = m
const PATCH = { [path.join(X, 'components/cy/back-guard/index.wxml')]: ['<page-container', '<view'], [path.join(X, 'scripts/dice-shot/runtime.js')]: ['const SILENT = /^(hover-.*', 'const SILENT = /^(hover-.*|max-lines|overflow|show|duration|overlay|custom-style'] }
const read = fs.readFileSync
fs.readFileSync = (f, ...a) => { const s = read(f, ...a), p = PATCH[f]; if (!p) return s; if (!String(s).includes(p[0])) throw new Error('截图工具变了，找不到：' + p[0]); return String(s).split(p[0]).join(p[1]) }
require('../m7-aa/shoot.js')
