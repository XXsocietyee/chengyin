'use strict'
// 没开掷骰的主题：背包、线索、证据卡、任务、按返回，每一步的页面数据、请求、提示、几个按钮在不在，和改动前（plain.base.json，feat/dice-run 3dd434291 上重录的，feat 自己改过页面数据）一字不差。
const test = require('node:test'), assert = require('node:assert/strict')
const { walk, CASES, sum } = require('./plain.js'), { fetched } = require('../story-page/kit.js'), BASE = require('./plain.base.json')
for (const k of Object.keys(CASES)) test(k + '：每一步都和改动前一样，不取掷骰的分包', async () => {
  const got = await walk(CASES[k]); assert.equal(got.length, 39); assert.equal(fetched.length, 0)
  assert.ok(got.some((x) => x.data.themeBag.items.length === 2) && got.some((x) => x.data.evidence.count === 1) && got.some((x) => x.data.leavePop.show), '这一串没走到该走的地方')
  assert.deepEqual(sum(got), BASE[k])
})
