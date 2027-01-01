'use strict'
const assert = require('node:assert/strict')
const { launch } = require('../passport-full/all/kit')
const fly = require('../fly-film/rig')
const { show } = require('../screens-r8/layout')
const { back } = require('../m5-0/back')

module.exports = async ctx => {
  const { w, h, look, viewport, frame, shot, check, scene, browser, X } = ctx
  for (const [component, name, label, ms] of [
    ['run-duel', '开局', 'opening', 1800],
    ['run-duel', 'end-win', 'last-roll', 1800],
    ['story-ending', '圆满', 'win', 7000],
    ['story-ending', '遗憾', 'loss', 7000],
    ['story-ending', '圆满幸运', 'lucky', 7000]
  ]) await check(label, () => scene(X + '/pages/playrun/components/' + component, name, 'peng', async p => {
    await p.evaluate(back(look, 'default'))
    await p.evaluate(async time => {
      BACK(document.querySelector('#phone'))
      if (document.querySelector('.se')) await SHOT.live.step({ props: { part: 'last' } })
      await SHOT.to(time)
    }, ms)
    await shot(p, label)
    if (component === 'story-ending') assert.ok(await p.locator('.se__take').isVisible())
  }))
  await check('route', async () => {
    const t = await fly.open(browser, { w, h, look, pal: 'default', files: await fly.sample(browser), scale: 1 })
    try {
      await frame(t.p)
      await t.until(() => {
        const f = (FLY._flyLayout || {}).film
        return f && f.src && f.first && f.last && f.map && f.end
      }, '路线样片')
      await t.at(() => FLY.last())
      await t.go(400)
      await t.until(() => (FLY.job() || {}).full, '底图', 30000)
      await t.at(() => FLY.take())
      await t.go(4760)
      await shot(t.p, 'route')
      assert.deepEqual(t.errs, [])
    } finally { await t.close() }
  })
  await check('book', async () => {
    const kit = await launch()
    try {
      const { p, info } = await kit.open({ size: [w, h], name: '全有', look, dpr: 1 })
      await frame(p)
      for (let i = 0; i < info.n; i++) await p.evaluate(j => fetchSheet(j), i)
      for (const [key, ms] of [['pass', 5500], ['press', 680], ['tally', 3400]]) {
        const error = await p.evaluate(([k, t]) => { book.scene(k, t); gl.finish(); return gl.getError() }, [key, ms])
        await shot(p, key)
        assert.equal(error, 0)
      }
      assert.deepEqual(kit.errs, [])
    } finally { await kit.close() }
  })
  await check('wallet', async () => {
    const p = await browser.newPage({ viewport })
    try {
      await p.route('**/*', r => r.abort())
      await show(p, [w, h, 1], 'subpackageMember/signup/index', {
        navTop: 51, walletState: 'ready', currentSwiperTicket: 0,
        ticketList: [{ wTitle: '最后一件失物', wSub: '练习场', wKey: 'demo', wGo: '开始游戏' }],
        currentTeam: { title: '一队', joinedCount: 2, maxMembers: 4 }
      }, 'wallet', look)
      await frame(p)
      await shot(p, 'wallet')
      const button = await p.locator('.wl-start').boundingBox()
      assert.ok(button && button.y + button.height <= h - 34, JSON.stringify(button))
    } finally { await p.close() }
  })
  await check('story', () => require('./story')(ctx))
}
