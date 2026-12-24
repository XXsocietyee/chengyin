'use strict'
const test = require('node:test'), walk = require('./walk.js')
for (const k of walk.KINDS) test('不掷骰：' + k + ' 打开、答错、答对、继续、回故事、下一站能走', (t) => walk(t, k, false))
