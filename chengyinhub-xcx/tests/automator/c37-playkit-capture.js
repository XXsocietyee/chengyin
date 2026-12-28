'use strict'

// 仅供总控的微信开发者工具离线样例页调用。复用 kits.js 已连接的 mp 和同题数据。
// await capture(mp, samples, dir)，samples[type] 的 open、pass、fail 均为经过 pickPlayKit 的完整视图。
// 每次先挂开场，再送同局回执。只截组件，不发提交、不触发重试，不把截图写进仓库。
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const theme = require('../../pages/play/utils/theme-look')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const types = ['qa', 'hangman', 'estimate', 'hidden', 'mixer', 'barter', 'testimony', 'streetseq']

module.exports = async function capture(mp, samples, dir) {
  const page = await mp.currentPage()
  assert.equal(page.path, 'pages/play/index')
  const before = await page.data()
  assert.ok(before.isMock && !before.carol && !before.playKit?.show, '仅在空闲的离线样例页运行')
  const dest = fs.realpathSync(dir)
  const root = path.resolve(__dirname, '../../..')
  assert.ok(!dest.startsWith(root + path.sep) && dest !== root, '截图只存仓库外')
  const out = fs.mkdtempSync(path.join(dest, 'c37-'))
  const hide = async () => {
    await page.setData({ playKit: { show: false, kit: null } })
    await wait(150)
  }
  try {
    for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
      await page.setData({ modern: true, lookOn: true, lookClass: theme.lookClass({ style: look.toUpperCase() }) })
      for (const [i, type] of types.entries()) {
        const name = 'C0' + (i + 1) + '-' + look
        const sample = samples[type]
        const { open } = sample
        if (type === 'streetseq') assert.equal(open.mode, 'tap', name)
        assert.ok(open.type === type && open.sessionId != null && !open.terminal, name)
        for (const state of ['pass', 'fail']) {
          const result = sample[state]
          assert.ok(result.type === type && result.sessionId === open.sessionId && result.nodeId === open.nodeId, name)
          await page.setData({ playKit: { show: true, kit: open } })
          await wait(1500)
          const shell = await page.$('#playKit')
          const child = await shell.$('cy-playkit-' + type)
          assert.ok(child && (await child.data()).art.includes('crafted ' + look), name + ' 走了旧版')
          const stage = await child.$('#cy-play-stage')
          assert.ok(stage && !(await stage.data()).resultAction, name + ' 提前结算')
          if (state === 'pass') await mp.screenshot({ path: path.join(out, name + '-open.png') })
          // 只有离线样例知道玩家点过的句子、证物和路线。缺少动作时不伪造这些成绩。
          if (type === 'testimony' || type === 'streetseq') {
            const steps = sample.steps?.[state]
            assert.ok(steps, name + ' 缺少选择过程')
            const tap = dataset => ({ currentTarget: { dataset } })
            if (type === 'testimony') {
              await child.callMethod('onGo', tap({ i: steps.index }))
              await child.callMethod('onEvidence', tap({ id: steps.evidenceId }))
              assert.ok((await child.data()).pin, name)
            } else {
              for (const id of steps) await child.callMethod('onPad', tap({ id }))
              assert.equal((await child.data()).trail.length, open.length, name)
            }
          }
          await page.setData({ 'playKit.kit': result })
          await wait(2200)
          const d = await stage.data()
          if (state === 'pass') assert.equal(d.resultAction, '继续', name)
          else if (result.terminal) assert.equal(d.resultAction, '再试一次', name)
          else assert.ok((result.attempts > (open.attempts || 0) || result.used > (open.used || 0) ||
            (type === 'hangman' && result.wrongFeedback && result.version > open.version)) && !d.resultAction, name)
          if (d.resultAction) assert.ok(d.palShown, name)
          await mp.screenshot({ path: path.join(out, name + '-' + state + '.png') })
          await hide()
        }
      }
    }
  } finally {
    await hide()
    const { playKit = null, lookOn = false, lookClass = '', modern = false } = before
    await page.setData({ playKit, lookOn, lookClass, modern })
  }
}
