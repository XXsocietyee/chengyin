'use strict'
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { back } = require('../m5-0/back')

// 录像台默认宽 390，用设备宽度换算页面、内联样式和组件的 rpx。
function renderer(w) {
  const file = require.resolve('../story-page/film-draw')
  const mod = new (require('node:module'))(file, module)
  mod.filename = file
  mod.paths = module.paths
  mod._compile(fs.readFileSync(file, 'utf8')
    .replace('v * 390 / 750', 'v * ' + w + ' / 750')
    .replace("if (n.tag === 'include')", "if (n.tag === 'story-stop') { out.push(...build(n.kids, d, L, kid, key + '/')); return } if (n.tag === 'include')"), file)
  return mod.exports
}

async function states({ w, h, look, render }) {
  const kit = require('../m7-bag/kit')
  const { component } = require('../story-page/mount')
  const game = await kit.open({
    look: { style: look.toUpperCase(), palette: 'DEFAULT' },
    wx(api) {
      const win = { windowWidth: w, screenWidth: w, windowHeight: h, screenHeight: h, statusBarHeight: 47,
        pixelRatio: 2, platform: 'ios', safeArea: { left: 0, right: w, top: 47, bottom: h - 34, width: w, height: h - 81 } }
      api.getWindowInfo = api.getSystemInfoSync = () => win
      api.getMenuButtonBoundingClientRect = () => ({ left: w - 94, right: w - 7, top: 51, bottom: 83, width: 87, height: 32 })
    },
    body(d) {
      d.chapters[0].name = '最后一夜'
      d.chapters[0].blocks[0].content = '墙上的钟停在了七点。门边的抽屉里，躺着一张褪了色的票。\n窗外的灯亮了一下，又灭了。'
      d.nodes[0].name = '最里面那间挂满蓝色和黄色纸灯笼的旧物招领处临时接待窗口'
      d.nodes[1].name = '钟表铺'
    }
  })
  const page = game.page, d = page.data, mounted = []
  const shot = (key, children = {}) => render(key, d, children)
  try {
    await kit.opening(game)
    await game.until(() => d.order === 'read' && !d.chEnter && !d.chapterGate.show, '章名落位')
    await kit.sleep(500)
    await shot('chapter')
    await shot('station')
    const paras = d.chapterParas
    page.setData({ chapterParas: [...paras, { kind: 'choice', i: paras.length, q: '要把票交给谁？',
      opts: [{ n: 1, t: '还给等在门口的人' }, { n: 2, t: '交给值班的店员' }] }], paraLimit: paras.length + 1 })
    await shot('choice')
    page.setData({ chapterParas: paras, routeNotice: '已重新连接' })
    await shot('notice')
    page.setData({ routeNotice: '' })
    await game.right()
    await game.until(() => game.items().length && d.chapterParas.some(x => x.kind === 'stopdone'), '第一站完成')
    await kit.sleep(600)
    await shot('done')
    const cards = d.chapterCards
    page.setData({ chapterCards: [...cards, ...['晚钟', '灯影', '尾声'].map((name, i) => ({ id: 800 + i, name, locked: true }))] })
    page.onPassPill()
    assert.equal(d.chapterPick.acts.length, 7)
    const popup = component(kit.X + '/components/proto-pop/index', {})
    mounted.push(popup)
    popup.up()
    popup.setData({ show: true, list: true, look: d.lookClass, title: '跳到哪一章？', kicker: '切换章节', acts: d.chapterPick.acts })
    await kit.sleep(160)
    await shot('chapters', { chpick: popup })
    page.closeChapterPick()
    page.setData({ chapterCards: cards })
    const bag = component(kit.X + '/pages/playkit/components/proto-bag/index', {})
    // 挂载器未区分条件分支，按当前外观只挂背包实际用的抽屉。
    const sheet = component(kit.X + '/components/proto-pop/sheet/index', {})
    sheet.up()
    bag.kids.pbSheet = sheet
    bag.draw = () => sheet.setData({ show: bag.data.sheetOn, look: bag.data.sheetLook, switching: true, head: false, reducedMotion: true })
    mounted.push(bag)
    bag.up()
    bag.setData({ bag: d.themeBag, nodes: d.nodes, tabs: d.themeBagTabs, lookClass: d.lookClass })
    assert.ok(bag.issueCollectible(d.nodes[0]))
    await game.until(() => bag.data.flyPhase === 'marked', '盖印')
    await shot('collect', { 'proto-bag': bag })
    page.openThemeBackpack()
    bag.setData({ show: true, reducedMotion: true })
    for (const tab of d.themeBagTabs) {
      page.setData({ themeBackpackTab: tab.key })
      bag.setData({ tab: tab.key })
      await kit.sleep(150)
      await shot('bag-' + tab.key, { 'proto-bag': bag })
    }
    page.closeThemeBackpack()
    page.setData({ cast: { on: true, card: { name: '小林', met: true, voice: 'audio', show: true, in: true,
      face: { initial: '林' }, bioClues: ['喜欢收集旧书和明信片'], conversations: [{ items: [{ text: '你好' }] }] } } })
    await shot('cast')
  } finally {
    mounted.forEach(c => c.gone())
    game.close()
  }
}

module.exports = async ({ w, h, look, browser, viewport, frame, shot, check, X }) => {
  const draw = renderer(w)
  const page = draw.load(draw.PLAY)
  Object.assign(page.tpl, draw.load(X + '/pages/play/dice-card').tpl)
  const bag = X + '/pages/playkit/components/proto-bag/index'
  const sheet = X + '/components/proto-pop/sheet/index'
  const pop = X + '/components/proto-pop/index'
  const pack = draw.load(X + '/pages/play/theme-backpack.wxml')
  pack.using['proto-bag'] = bag
  const p = await browser.newPage({ viewport })
  try {
    await p.route('**/*', route => route.abort())
    await p.setContent('<!doctype html><body><div id="app"></div></body>')
    await p.addStyleTag({ content: draw.BASE + draw.style([bag, sheet, pop]).replace(/env\(safe-area-inset-bottom[^)]*\)/g, '34px') })
    await frame(p)
    await p.evaluate(draw.browser)
    await p.evaluate(back(look, 'default'))
    await states({ w, h, look, render: async (key, data, children) => check(key, async () => {
      const rows = draw.tree(draw.PLAY, data, n => children[n.attrs.id] || children[n.tag] || null)
      await p.evaluate(([rows, key]) => {
        PATCH(rows, {})
        const q = s => document.querySelector(s)
        const story = q('.chfull')
        if (story && !story.querySelector('.pw-sheet,.pw-bg')) BACK(story)
        const scroll = q('.chfull__scroll')
        if (scroll) scroll.scrollTop = key === 'chapter' ? 0 : scroll.scrollHeight
        const list = q('.sh__list')
        if (list) {
          const host = list.closest('wx-c')
          for (const child of [...host.children]) if (!child.contains(list)) list.append(child)
          for (const slot of document.querySelectorAll('.tb-root [slot]')) {
            const pane = q('.pb-pane.on')
            if (pane && key === 'bag-' + (slot.slot === 'tasks' ? 'game' : slot.slot)) pane.append(slot)
            else slot.remove()
          }
        }
      }, [rows, key])
      await p.waitForTimeout(600)
      const content = await p.locator('#app').innerText()
      await shot(p, key, { content })
      assert.ok(content.trim(), key)
    }) })
  } finally { await p.close() }
}
module.exports.states = states
