// 用 m7-aa/shoot.js 拍，只把状态换成这里的。用法同它：node shoot.js --tool <dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n [--state 背包物品] [--look stardust] --out 目录
'use strict'
const Module = require('node:module'), file = require.resolve('../m7-aa/states.js'), mine = require('./states.js'), m = new Module(file)
Object.assign(m, { filename: file, loaded: true, exports: mine }); require.cache[file] = m
require('../m7-aa/shoot.js')
