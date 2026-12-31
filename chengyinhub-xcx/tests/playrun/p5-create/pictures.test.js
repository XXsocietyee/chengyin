'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')
const host = require('../../helpers/route-playthrough-page')
const draw = require('../story-page/film-draw')
const editor = require('../../../pages/publish/utils/publish/pro-editor-story')
const continuous = require('../../../pages/play/utils/story-continuous')
const root = draw.X
const assets = ['home-banner-2.jpg', 'home-hero-club.jpg', 'home-hero-fog.jpg', 'home-hero-friends.jpg',
  'home-hero-shop.jpg', 'home-route-city-placeholder.jpg', 'home-route-free-placeholder.jpg', 'route_city_cover.png', 'cy_logo_mark.png']
const photos = assets.map(name => ({ url: 'https://pictures.example.test/' + name }))
const scenes = ['current', 'prior', 'preview', 'album', 'detail']
const glass = path.join(root, 'pages/playkit/components/album-glass/index')
const source = base => fs.readFileSync(base, 'utf8')
const xml = source(draw.PLAY + '.wxml')

function show(scene, width) {
  host.installGlobals()
  wx.getWindowInfo = wx.getSystemInfoSync = () => ({ windowWidth: width, windowHeight: 814 })
  const page = host.makePage(host.loadPageConfig(), { topicId: 1 })
  const chapter = editor.materializeChapter({ name: '测试章', nodes: [], blocks: [
    { type: 'gallery', layout: 9, key: 'grid', images: photos },
    { type: 'divider', key: 'break' },
    { type: 'dream', key: 'album', images: photos.slice(0, 6) }
  ] })
  const blocks = editor.toPayloadChapter(chapter).blocks
  Object.assign(page.data, { chapter: { id: 1, blocks }, lookOn: true, isPreview: scene === 'preview' })
  page.openChapterFull()
  const rows = scene === 'prior' ? continuous.chapterItems({ blocks }) : page.data.chapterParas
  if (scene === 'prior') page.data.chapterPrior = [{ items: rows }]
  assert.deepEqual(rows.map(item => item.kind), ['grid', 'divider', 'dream'])
  return { page, rows }
}

function template(name, data) {
  const file = draw.load(draw.PLAY), original = file.tree
  file.tree = file.tpl[name]
  try { return draw.tree(draw.PLAY, data, () => null, name) } finally { file.tree = original }
}

async function mountGlass(tab, album) {
  const modules = {}
  for (const dep of ['../../utils/album-lens.js', '../../utils/gesture-physics.js', '../../utils/kit-list.js', '../../../../utils/motion-preference.js']) {
    modules[dep] = source(path.resolve(path.dirname(glass), dep))
  }
  await tab.evaluate(({ album, modules, code }) => {
    const load = name => {
      const m = { exports: {} }
      new Function('module', modules[name])(m)
      return m.exports
    }
    let def
    const makeCanvas = canvas => {
      canvas.createImage = () => new Image()
      return canvas
    }
    const wx = { getWindowInfo: () => ({ pixelRatio: 1, windowWidth: innerWidth }),
      createOffscreenCanvas: ({ width, height }) => Object.assign(makeCanvas(document.createElement('canvas')), { width, height }) }
    new Function('Component', 'require', 'wx', code)(value => { def = value }, load, wx)
    const canvas = makeCanvas(document.querySelector('#ag'))
    const c = window.glass = { ...def.methods, data: album, setData(p) { Object.assign(this.data, p) },
      triggerEvent(name, data) { this.event = data.cur },
      createSelectorQuery() { return { select() { return this }, fields() { return this },
        exec(cb) { cb([{ node: canvas }]) } } } }
    def.lifetimes.attached.call(c)
    def.lifetimes.ready.call(c)
    for (const type of ['start', 'move', 'end']) {
      canvas.addEventListener('touch' + type, e => c['onTouch' + type[0].toUpperCase() + type.slice(1)](e))
    }
    window.dispose = () => def.lifetimes.detached.call(c)
  }, { album, code: source(glass + '.js'), modules })
}

async function swipe(tab, from, to, expected) {
  const canvas = tab.locator('#ag')
  for (const [type, x] of [['touchstart', from], ['touchmove', to], ['touchend', to]]) {
    const touches = [{ identifier: 1, clientX: x, clientY: 310 }]
    await canvas.dispatchEvent(type, { touches: type === 'touchend' ? [] : touches, changedTouches: touches })
  }
  await tab.waitForFunction(i => glass.data.current === i && glass.event === i && glass._pos === i &&
    glass._imgs[glass.data.images[i].url]?.ok && !glass._raf, expected)
}

for (const scene of process.env.P5_SCENE ? [process.env.P5_SCENE] : scenes) test('故事图片 ' + scene, async t => {
  assert.ok(scenes.includes(scene))
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => browser.close())
  for (const width of [366, 320, 430]) {
    const tab = await browser.newPage({ viewport: { width, height: 814 }, hasTouch: true })
    const errors = []
    tab.on('pageerror', e => errors.push(e.message))
    await tab.route('**/*', route => {
      const url = new URL(route.request().url()), file = url.pathname.slice(1)
      if (url.hostname === 'pictures.example.test' && assets.includes(file))
        return route.fulfill({ path: path.join(root, 'images', file) })
      return route.abort()
    })
    const css = draw.style([]).replace(/(-?\d+\.\d{3})px/g, (_, v) => Number(v) * width / 390 + 'px')
    const albumCSS = source(glass + '.wxss').replace(/([\d.]+)rpx/g, (_, v) => Number(v) * width / 750 + 'px')
    await tab.setContent('<style>' + draw.BASE + css + albumCSS +
      '.reader{height:100%;overflow-y:auto}.reader:before,.reader:after{display:block;content:"";height:70vh}' +
      '.chfull__album-strip{display:flex;overflow-x:auto}.chfull__album-strip>div{display:block;flex:0 0 44%}.chfull__album-img{display:block}</style>' +
      '<div id="app" class="play look--stardust"></div>')
    await tab.evaluate(draw.browser)
    const { page, rows } = show(scene, width)
    const prior = scene === 'prior' ? 0 : undefined
    const gridPath = prior === 0 ? 'chapterPrior[0].items[0]' : 'chapterParas[0]'
    const paint = async () => {
      const body = [
        ...template('photoGrid', { item: rows[0], path: gridPath, gridSize: width / 3 }),
        ...template('photoAlbum', { item: rows[2], pos: 2, prior })
      ]
      const layers = [['book', 'div', { class: 'chfull is-proto' }, [
        ['scroll', 'div', { class: 'reader' }, [['row', 'div', { class: prior === 0 ? 'chprior__w chprior__w--hero' : 'chfull__para chfull__para--hero is-in' }, body]]]
      ]]]
      if (page.data.album.show) {
        const file = draw.load(draw.PLAY)
        const find = nodes => nodes.flatMap(n => n.attrs?.class === 'album' ? [n] : find(n.kids || []))
        const old = file.tree
        file.tree = find(old)
        try {
          layers.push(...draw.tree(draw.PLAY, page.data, () => ({ data: { ...page.data.album, current: page.data.album.cur }, kids: {} }), 'overlay'))
        } finally { file.tree = old }
      }
      await tab.evaluate(tree => window.PATCH(tree, {}), layers)
    }
    const shot = async label => {
      if (!process.env.P5_SHOTS) return
      fs.mkdirSync(process.env.P5_SHOTS, { recursive: true })
      await tab.screenshot({ path: path.join(process.env.P5_SHOTS, scene + '-' + width + '-' + label + '.png') })
    }
    if (scene === 'detail') {
      const base = path.join(root, 'pages/topic/index/index')
      const file = draw.load(base), old = file.tree
      const find = nodes => nodes.flatMap(n => n.attrs?.['wx:if']?.includes('info.chapterCards.length') ? [n] : find(n.kids || []))
      const chapters = page.data.chapter.blocks.filter(b => b.images).map((b, i) => ({
        id: i + 1, name: i ? '相册' : '九宫格', templateCount: 1, blocks: [{ ...b, images: b.images.slice(i) }]
      }))
      const info = { chaptersList: chapters, chapterCards: require('../../../pages/topic/utils/chapter-cards').buildChapterCards(chapters) }
      const cards = require('../../../pages/topic/utils/topic-motion').buildStoryCards(info)
      assert.deepEqual(cards.map(c => c.img), photos.slice(0, 2).map(p => p.url))
      file.tree = find(old)
      let tree
      try { tree = draw.tree(base, { info }, () => null, 'detail') } finally { file.tree = old }
      await tab.addStyleTag({ content: source(base + '.wxss').replace(/([\d.]+)rpx/g, (_, v) => Number(v) * width / 750 + 'px') })
      await tab.evaluate(tree => {
        document.getElementById('app').className = 'theme-dark topic'
        window.PATCH(tree, {})
      }, tree)
      const pics = tab.locator('.chap-card .pic')
      assert.equal(await pics.count(), 2)
      assert.deepEqual(await pics.evaluateAll(els => Promise.all(els.map(async el => {
        await el.decode()
        return el.src
      }))), cards.map(c => c.img))
      await shot('cards')
      assert.deepEqual(errors, [])
      await tab.close()
      continue
    }
    await paint()
    await tab.locator('.reader').evaluate(el => { el.scrollTop = 470 })
    const cells = tab.locator('.story-grid__cell')
    assert.equal(await cells.count(), 9)
    const positions = await cells.evaluateAll(list => list.map(el => el.getBoundingClientRect().toJSON()))
    assert.equal(new Set(positions.map(p => Math.round(p.y))).size, 3)
    assert.ok(positions.every(p => p.left >= 0 && p.right <= width + 1 && p.width > 60))
    await tab.locator('.story-grid__img').evaluateAll(list => Promise.all(list.map(img => img.decode())))
    assert.equal(await tab.locator('.story-grid__img').count(), 9)
    const scroll = () => tab.locator('.reader').evaluate(el => el.scrollTop)
    const top = await scroll()
    if (scene !== 'album') {
      await shot('grid')
      const fifth = cells.nth(4)
      await fifth.click()
      let preview
      wx.previewImage = options => { preview = options }
      const method = xml.match(/class="story-grid__cell"[^>]+catchtap="(\w+)"/)[1]
      page[method]({ currentTarget: { dataset: { url: await fifth.getAttribute('data-url'), urls: rows[0].urls } } })
      assert.equal(preview.current, photos[4].url)
      assert.deepEqual(preview.urls, photos.map(im => im.url))
      if (scene === 'current') {
        rows[0].urls[4] = 'https://pictures.example.test/missing.jpg'
        await paint()
        const failed = fifth.locator('img')
        await tab.waitForFunction(() => [...document.querySelectorAll('.story-grid__img')].some(im => im.complete && !im.naturalWidth))
        page.onImgRenditionError({ currentTarget: { dataset: await failed.evaluate(el => ({ ...el.dataset })) } })
        await paint()
        assert.equal(await fifth.locator('img').count(), 0)
        assert.equal(await cells.count(), 9)
        await shot('error')
      }
    } else {
      const fifth = tab.locator('.chfull__album-tile').nth(4)
      await fifth.click()
      const id = await fifth.getAttribute('mark:shot')
      page.openAlbum({ currentTarget: { dataset: { i: 2 } }, mark: { shot: id } })
      assert.equal(page.data.album.cur, 4)
      await paint()
      await mountGlass(tab, page.data.album)
      await tab.waitForFunction(url => window.glass._imgs[url]?.ok && !window.glass._raf, photos[4].url)
      // 状态比画布先更新。核对屏幕中央实际显示的照片，不能只比较页码。
      const center = () => tab.screenshot({ clip: { x: width / 2 - 40, y: 280, width: 80, height: 80 } })
      const start = await center()
      await shot('five')
      await swipe(tab, width * .8, width * .2, 5)
      assert.ok(!start.equals(await center()), '第六张还停在第五张')
      await shot('six')
      await swipe(tab, width * .2, width * .8, 4)
      assert.ok(start.equals(await center()), '回滑未恢复第五张')
      await shot('back')
      const missing = 'https://pictures.example.test/missing.jpg'
      await tab.evaluate(url => {
        const glass = window.glass
        glass.data.images[4].url = url
        glass._paint()
      }, missing)
      await tab.waitForFunction(url => window.glass._imgs[url]?.failed, missing)
      await tab.evaluate(() => window.glass._paint())
      await shot('error')
      await tab.locator('.album__close').click()
      await tab.evaluate(() => window.dispose())
      page.closeAlbum()
      await paint()
      assert.equal(await tab.locator('.album').count(), 0)
    }
    assert.equal(await scroll(), top)
    assert.deepEqual(errors, [])
    await tab.close()
  }
})
