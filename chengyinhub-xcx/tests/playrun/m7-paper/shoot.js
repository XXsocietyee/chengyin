// 并排图：左网页，右小程序，390×844 不缩放。打开浏览器、编译页面、拼图都是 m7-aa/shoot.js（它又用 M7-n 的），这里只换成自己的状态。
// 用法：node shoot.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --look paper --pal red --out 目录
'use strict'
const path = require('node:path'), Module = require('node:module')
const f = path.join(__dirname, '../m7-aa/states.js'), m = new Module(f); m.filename = f; m.loaded = true; m.exports = require('./states.js'); require.cache[f] = m
require('../m7-aa/shoot.js')
