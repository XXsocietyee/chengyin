'use strict'
// 没开掷骰的四套主题：背包、「我的状态」、结算三处和改动以前录的逐字一样。
const test = require('node:test'), assert = require('node:assert/strict')
const { walk, sum, LOOKS } = require('./off.js'), BASE = require('./off.base.json')
for (const k of LOOKS) test(k + '：三处的数据和改之前一样', async () => { assert.deepEqual(sum(await walk(k)), BASE[k]) })
