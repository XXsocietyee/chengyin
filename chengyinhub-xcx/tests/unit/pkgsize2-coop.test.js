'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const { compileFunction } = require('node:vm')
const dir = path.resolve(__dirname, '../../pages/play')
const tick = () => new Promise(resolve => setImmediate(resolve))
function host(t) {
  const own = createRequire(path.join(dir, 'utils/coop-help-methods.js'))
  const loads = [], sent = []
  const local = id => own(id)
  local.async = id => new Promise((ok, fail) => loads.push({ id, fail, ready: () => ok(own(id)) }))
  const mod = { exports: {} }
  const before = global.wx
  global.wx = { showToast() {} }
  t.after(() => { global.wx = before })
  compileFunction(fs.readFileSync(path.join(dir, 'utils/coop-help-methods.js'), 'utf8'), ['module', 'require'])(mod, local)
  const cooperation = { gameSessionId: 12, authorityEpoch: 3, questions: [{ questKey: 'q', nodeId: 11, runtimeInstance: 'r', answerRevision: 2 }] }
  const page = {
    data: { themeBackpackOpen: true, themeBackpackTab: 'game', themeBag: { activityId: 10, scope: 'TEAM', cooperation } },
    ...mod.exports.methods(async (url, method, body) => {
      sent.push(body)
      return { code: 200, data: { remainingFreeUses: 2 } }
    }),
    setData(patch) {
      for (const [key, value] of Object.entries(patch)) {
        const parts = key.split('.'), last = parts.pop()
        parts.reduce((v, k) => v[k], this.data)[last] = value
      }
    }
  }
  const tag = fs.readFileSync(path.join(dir, 'theme-backpack.wxml'), 'utf8')
    .match(/<view [^>]*bindtap="(openCoopHelp)"[^>]*>/)
  assert.match(tag[0], /hover-class="cy-pressed"/)
  return { page, loads, sent, cooperation, tap: () => page[tag[1]]({ currentTarget: { dataset: { key: 'q' } } }) }
}

test('合作提示规则跟着背包分包走，答对待确认的字段仍同步可读，断网再点能看到剩余次数', async t => {
  const { loads, tap, cooperation, sent, page } = host(t)
  const shared = require('../../pages/play/utils/coop-help.js')
  assert.deepEqual(shared.resolveFields(cooperation, 'q'), { answerRevision: 2, runtimeInstance: 'r' })
  assert.equal(shared.helpBody, undefined)
  assert.equal(loads.length, 0)
  const a = tap()
  await tick()
  assert.match(loads[0].id, /subpackagePass\/play\/utils\/coop-help-acts\.js$/)
  loads[0].fail(Error('断网'))
  await a
  assert.equal(sent.length, 0)
  const b = tap(), c = tap()
  await tick()
  loads[1].ready()
  await Promise.all([b, c])
  assert.equal(sent.length, 1)
  assert.equal(sent[0].operation, 'VIEW')
  assert.equal(page.data.coopHelp.freeText, '本局剩余免费 2 次')
  page.closeCoopHelp()
  assert.equal(page.data.coopHelp, null)
})

for (const [label, leave] of Object.entries({
  关背包: page => { page.data.themeBackpackOpen = false },
  切任务: page => { page.data.themeBag.cooperation.questions[0].runtimeInstance = 'r2' }
})) test('下载中' + label + '不打开旧合作提示', async t => {
  const { page, sent, loads, tap } = host(t)
  const a = tap()
  await tick()
  leave(page)
  loads[0].ready()
  await a
  assert.equal(sent.length, 0)
  assert.ok(!page.data.coopHelp)
})
