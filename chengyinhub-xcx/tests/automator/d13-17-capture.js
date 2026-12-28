'use strict'

// 接入总控 kits.js 已连接的微信开发者工具。每次到达对应状态后调用 capture(mini, 私有目录, 编号, 阶段)。
// 四外观分别走 opening → win，另开一局走 opening → fail，结果等宠物站定。只拍已有状态，不写页面数据。
// D13 同步步数，达标再落章。D14 入场即读方向，转向并保持。D15 按住发声至计满。
// D16 按住松手，待结算或接受结果。D17 开表，原生键盘完成或确认，另测超时。
// 未达标、偏离、松手或读数失败不等于判负，没有失败回执的玩法留空。
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

const tags = {
  D13: ['walk', 'steps'], D14: ['compass'], D15: ['shout'],
  D16: ['journey-check'], D17: ['typein']
}

async function capture(mini, privateDir, id, phase) {
  assert.ok(Object.hasOwn(tags, id) && ['opening', 'win', 'fail'].includes(phase))
  const dir = fs.realpathSync(privateDir)
  for (let p = dir; ; p = path.dirname(p)) {
    assert.ok(!fs.existsSync(path.join(p, '.git')), '截图目录必须在仓库外')
    if (path.dirname(p) === p) break
  }

  const page = await mini.currentPage()
  assert.equal(page.path, 'pages/play/index')
  assert.ok(!await page.data('carol'))
  const look = /(?:^|\s)look--(stardust|paper|survival|cyber)(?:\s|$)/.exec(await page.data('lookClass'))
  assert.ok(look, '需要指定外观')
  const kit = await page.$('#playKit')
  const active = []
  for (const tag of tags[id]) {
    const selector = 'cy-playkit-' + tag
    if (kit && await kit.data('show')) {
      const child = await kit.$(selector)
      if (child && await child.data('show') && await child.data('full')) active.push(child)
    }
    if (id === 'D16') {
      for (const child of await page.$$(selector)) {
        if (await child.data('show') && await child.data('full')) active.push(child)
      }
    }
  }
  assert.equal(active.length, 1, '只允许一个可见的整屏玩法')
  const child = active[0]
  const stage = await child.$('#cy-play-stage')
  assert.ok(stage && await stage.data('show'))
  if (phase === 'opening') {
    assert.equal(await stage.data('resultAction'), '')
    if (id === 'D13') assert.ok(!await child.data('claimed'))
    if (id === 'D14') assert.ok(!await child.data('reported'))
    if (id === 'D15') assert.ok(!await child.data('running'))
    if (id === 'D16') assert.ok(!await child.data('receipt'))
    if (id === 'D17') assert.equal(await child.data('phase'), 'intro')
  } else {
    assert.equal(await stage.data('palShown'), true)
    assert.equal(await stage.data('resultAction'), phase === 'fail' && id !== 'D16' ? '再试一次' : '继续')
  }
  const file = path.join(dir, [look[1], id, phase].join('-') + '.png')
  assert.ok(!fs.existsSync(file), '保留已有截图')
  assert.equal(await stage.data('verdict'), phase === 'opening' ? '' : phase)
  await mini.screenshot({ path: file })
}

module.exports = { capture }
