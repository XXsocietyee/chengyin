'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const { createEnv } = require('../pet/lib/host')
const { resolveMenuChrome } = require('../../../utils/nav-safe-area')
const root = path.resolve(__dirname, '../../..')
const stop = 'pages/playrun/components/story-stop/index'
const cue = 'pages/playkit/components/cast-moment/index'
const pop = 'components/proto-pop/index'
const sheet = 'components/proto-pop/sheet/index'
const bag = 'pages/playkit/components/proto-bag/index'

// film-draw 的录像固定为 390 宽。每个屏幕单独加载同一份展开器，只换 rpx 的基准宽度。
function renderer(w) {
  const filename = require.resolve('../story-page/film-draw')
  const src = fs.readFileSync(filename, 'utf8')
  assert.ok(src.includes('v * 390 / 750'))
  const mod = {}
  new Function('module', 'require', '__dirname', src.replace('v * 390 / 750', 'v * ' + w + ' / 750'))(
    mod, createRequire(filename), path.dirname(filename))
  const draw = mod.exports
  Object.assign(draw.load(draw.PLAY).tpl, draw.load(root + '/pages/play/dice-card').tpl)
  return draw
}
const safe = s => s.replaceAll('env(safe-area-inset-bottom)', '34px').replaceAll('env(safe-area-inset-top)', '47px')

function find(rows, test) {
  for (const row of rows) {
    if (!row[3]) continue
    if (test(row[2])) return row
    const next = find(row[3], test)
    if (next) return next
  }
}
const byClass = (rows, name) => find(rows, a => String(a.class).split(' ').includes(name))

// 使用组件自身的属性观察器和 WXML，补上录像工具不分发的具名插槽。
async function panel(draw, env, d, tab) {
  const popup = !tab
  const host = env.make(popup ? pop : bag, popup
    ? { show: d.chapterPick.show, look: d.lookClass, acts: d.chapterPick.acts, list: true,
        kicker: '切换章节', title: '跳到哪一章？', reducedMotion: true }
    : { show: d.themeBackpackOpen, bag: d.themeBag, nodes: d.nodes, tabs: d.themeBagTabs,
        tab, lookClass: d.lookClass, reducedMotion: true })
  try {
    await env.clock.wait(600)
    const tree = (file, data, resolve = () => null) => draw.tree(root + '/' + file, data, resolve)
    if (popup) return tree(pop, host.self.data)
    const shell = [...host.kids.values()].find(c => c.tag === 'proto-sheet')
    const frame = tree(sheet, shell.self.data)
    // 录像器不派发 change:cmd。交给原 WXS 处理减弱动态的打开指令。
    const box = byClass(frame, 'sh')[2]
    draw.load(root + '/' + sheet).mods.mo.sheetCmd(shell.self.data._cmd, '', null, {
      getState: () => ({}), getDataset: () => ({ rm: true }),
      addClass: name => { box.class += ' ' + name },
      setStyle: styles => { box.style += Object.entries(styles).map(([k, v]) => k + ':' + v + ';').join('') }
    })
    assert.match(box.class, /shm-in/)
    const body = tree(bag, host.self.data, n => n.tag === 'proto-sheet' ? { data: {}, kids: {} } : null)
    const content = byClass(body, 'pb')
    const slot = tree('pages/play/theme-backpack', { ...d, themeBackpackTab: tab })
    if (tab !== 'items') {
      const pane = find(body, a => a.class?.includes('pb-pane on'))
      const inside = find(slot, a => a.slot === (tab === 'game' ? 'tasks' : tab))
      assert.ok(inside && pane)
      pane[3].push(inside)
    }
    byClass(frame, 'sh__list')[3].push(content)
    return frame
  } finally { host.destroy() }
}

async function story({ browser, look, w, h, shot, check, states }) {
  const draw = renderer(w)
  const env = createEnv({ root, size: { w, h } })
  const p = await browser.newPage({ viewport: { width: w, height: h } })
  await p.route('**/*', r => {
    const m = /^https:\/\/chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com\/upload\/xfer-20261207\/items\/(cake|charm)\.png$/.exec(r.request().url())
    return m ? r.fulfill({ path: path.join(root, '../assets/xfer-20261207/items', m[1] + '.png') }) : r.abort()
  })
  // 站卡是页面插入 story-stop 的 slot，仍由页面的 dice-card.wxss 管理。
  const styles = draw.style([stop, cue].map(f => root + '/' + f))
    .replace('to (.wxc > *)', 'to (.wxc > *:not(.stop-anchor))')
  const { css } = require('../access-1228/browser')
  const extra = [pop, sheet, bag].map(f => css(root + '/' + f + '.wxss', w)).join('\n')
  const chrome = { ...resolveMenuChrome({ windowWidth: w, statusBarHeight: 47 }, { left: w - 94, top: 51, bottom: 83 }), backMid: 67 }
  let done
  const render = async (name, tab) => {
    const d = { ...states[name], chrome, castMoment: {} }
    const rows = draw.tree(draw.PLAY, d, (n, x) => {
      if (n.tag === 'story-stop' && x.m) {
        const c = env.make(stop, { show: true, look, data: x.m, reduced: true })
        const data = c.self.data
        c.destroy()
        return { data, kids: {} }
      }
      if (n.tag === 'cy-cast-moment') return { data: { moment: d.storyCue, entered: true }, kids: {} }
      return null
    })
    if (tab || name === 'chapters') {
      const frame = await panel(draw, env, d, tab)
      rows[0][3].push(['overlay', 'div', { class: tab ? 'tb-root tb-story' : d.lookClass }, frame])
    }
    await p.setContent('<style>' + safe(draw.BASE + styles + extra) + '</style><div id="app"></div>')
    await p.evaluate(draw.browser)
    await p.evaluate(rows => {
      window.PATCH(rows, {})
      for (const c of document.querySelectorAll('.wxc')) {
        const slot = c.querySelector(':scope > .stop-anchor')
        const card = c.querySelector(':scope > .dc')
        if (card && slot) {
          if (slot.classList.contains('stop-line')) card.remove()
          else slot.appendChild(card)
        }
      }
      for (const a of document.getAnimations()) if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish()
    }, rows)
  }
  try {
    await check([w, 'first'], async () => {
      await render('first')
      await shot(p, 'chapter', '.chh__t', '.fx-story__t,.chh__t')
      await p.locator('.dc-action').first().evaluate(e => e.scrollIntoView({ block: 'center' }))
      await shot(p, 'station', '.dc-title', '.dc-action')
    })
    await check([w, 'done'], async () => {
      await render('done')
      await shot(p, 'done', '.stop-line__done,.dc-result', '')
      // 用这张图量到的行宽、高度和横坐标，滚到与角宠重叠的位置再验让位。
      const rect = await p.locator('.stop-line__done,.dc-result').first().boundingBox()
      assert.ok(rect?.height > 0 && rect.width > 0)
      const clearance = require('../../../pages/playrun/components/run-pet/clearance')
      const rows = await p.locator('.dc-done .dc-title,.dc-done .dc-result,.stop-line__done').evaluateAll(es => es.map(e => e.getBoundingClientRect().toJSON()))
      assert.ok(rows.length >= 2)
      const words = await p.locator('.dc-body').evaluateAll(es => es.map(e => e.getBoundingClientRect().toJSON()))
      assert.ok(words.length)
      done = { rect, rows, words, top: chrome.contentTop }
      for (const top of [h - 136, h - 78]) {
        const row = { ...rect, left: rect.x, right: rect.x + rect.width, top, bottom: top + rect.height }
        const style = clearance([[row]], w, h, chrome.contentTop, { line: true }, 1, { inset: 34 })
        const foot = h + Number(/translateY\((-?\d+)px\)/.exec(style)?.[1])
        assert.ok(foot <= row.top, '已完成和角宠重叠 ' + style)
      }
    })
    for (const tab of ['items', 'clues', 'game']) await check([w, tab], async () => {
      await render('bag', tab)
      if (tab === 'items') {
        assert.equal(await p.locator('img.pb-art').count(), 2)
        await p.locator('img.pb-art').evaluateAll(images => Promise.all(images.map(im => im.decode())))
      }
      await shot(p, tab, '.pb-tab.on', '.pb-tab,.pb-x')
    })
    await check([w, 'chapters'], async () => {
      assert.deepEqual([states.chapters.doneCount, states.chapters.total], [2, 7])
      await render('chapters')
      await shot(p, 'chapters', '.pp__go', '.pp__go,.pp__x')
    })
    await check([w, 'notice'], async () => {
      await render('notice')
      await shot(p, 'notice', '.notice')
      const drop = p.locator('.chfull__drop').first()
      if (await drop.count()) {
        const r = await drop.boundingBox(), next = await p.locator('.dc').first().boundingBox()
        if (r && next) assert.ok(r.y + r.height <= next.y, '首字下沿被站卡切掉')
      }
      const a = await p.locator('.notice').boundingBox(), b = await p.locator('#storyBag').boundingBox()
      const m = { ...states.notice.storyCue, target: { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
      const c = env.make(cue, { moment: m })
      c.self.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: cb => ({ exec: () => cb({ ...a, left: a.x, top: a.y }) }) }) })
      c.self.aim()
      assert.ok(states.flight.storyCue.go && c.self.data.flight)
      await p.evaluate(style => {
        const n = document.querySelector('.notice')
        n.closest('.cue').classList.add('go')
        n.style.cssText = style
        const anims = n.getAnimations()
        if (!anims.some(a => a.transitionProperty === 'transform')) throw new Error('没有入袋动画')
        for (const anim of anims) { anim.pause(); anim.currentTime = 250 }
      }, c.self.data.flight)
      await shot(p, 'flight', '.notice', '')
      const mid = await p.locator('.notice').boundingBox()
      assert.ok(mid.width < a.width && mid.width > a.width * .08)
      c.destroy()
    })
    await check([w, 'actor'], async () => {
      await render('actor')
      await shot(p, 'actor', '.cast-name', '.cast-back,.cast-action')
    })
    return done
  } finally { await p.close() }
}
module.exports = { story, panel, renderer }
