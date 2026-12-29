'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('playwright')
const read = file => fs.readFileSync(require.resolve('../../../pages/play/' + file), 'utf8')
const page = read('index.wxml')
const nt = {}
new Function('module', read('utils/wxs/note-top.wxs'))(nt)
const layer = page.match(/<block wx:if="\{\{(.*?)\}\}">\s*<view class="play-timebar"/)
const bars = [...page.matchAll(/<view class="play-timebar" wx:(?:if|elif)="\{\{(.*?)\}\}" style="([^"]+)"/g)]
const root = page.match(/^<view class="[^"]+" style="([^"]+)"/)[1]
const toast = read('cast-play.wxml').match(/class="casttoast" style="([^"]+)"/)[1]
const css = ['flow.wxss', 'index.wxss', 'cast-play.wxss'].map(read).join('\n')
const calc = (expr, d) => new Function('d', 'with(d){return (' + expr + ')}')(new Proxy(d, {
  has: (_, k) => typeof k === 'string'
}))

test('普通阅读时罗盘、横条、对白分行，断网期间不叠第二条通知，保留颂歌原位置', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => browser.close())
  const tab = await browser.newPage()
  for (const width of [320, 430]) for (const navMap of [false, true]) {
    const px = s => s.replace(/([\d.]+)rpx/g, (_, n) => Number(n) * width / 750 + 'px')
    const row = parseFloat(px(nt.exports.top(76, {}, navMap, true)).split('+')[1]) + 76
    for (const patch of [{}, { routeNotice: '重试' }, { timeBanner: '即将结束' },
      { routeNotice: '重试', netOff: true }, { timeBanner: '即将结束', routeCopy: true }, { carol: true }]) {
      const d = { nt: nt.exports, chrome: { contentTop: 76, sheetTop: 60 }, chapterFull: true, navMap,
        dice: { on: false }, cast: { on: true, toast: { active: {} } }, playKit: {}, ...patch }
      const render = s => px(s.replace(/\{\{(.*?)\}\}/g, (_, expr) => calc(expr, d) || ''))
      const bar = (!layer || calc(layer[1], d)) && bars.find(m => calc(m[1], d))
      const busy = d.routeCopy || d.netOff
      assert.equal(!!bar, !!(!busy && (d.routeNotice || d.timeBanner)))
      await tab.setContent('<style>' + px(css) + '</style><div class="play" style="--cy-color-bg-page:#181818;--cy-color-overlay:rgba(0,0,0,.6);' + render(root) + '">' +
        (bar ? '<div class="play-timebar" style="' + render(bar[2]) + '">横条</div>' : '') +
        '<div class="casttoast" style="' + render(toast) + '">对白</div></div>')
      const top = await tab.locator('.casttoast').evaluate(el => el.getBoundingClientRect().top)
      if (bar) {
        const material = await tab.locator('.play-timebar').evaluate(el => getComputedStyle(el).backgroundColor)
        assert.match(material, /^rgb\(/, '滚动到通知下面的字不能透出来')
        const box = await tab.locator('.play-timebar').boundingBox()
        assert.ok(Math.abs(box.y - row) < 1 && box.y + box.height <= top, JSON.stringify({ box, row, top }))
      }
      const expected = d.carol ? 196 * width / 750 : row + (bar || busy ? 112 * width / 750 : 0)
      assert.ok(Math.abs(top - expected) < 1, JSON.stringify({ top, expected }))
    }
  }
})

test('对白和倒计时不抢工具、提示、背包的点击，关面板后恢复', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => browser.close())
  const tab = await browser.newPage()
  for (const on of [true, false]) for (const patch of [{ sessionToolsOpen: true }, { pSheet: 'hints' }, { themeBackpackOpen: true }, {}]) {
    const d = { nt: nt.exports, chrome: { contentTop: 76, sheetTop: 60 }, chapterFull: true, dice: { on },
      cast: { on: true, toast: { active: {} } }, playKit: {}, timeBanner: '即将结束', ...patch }
    const render = s => s.replace(/\{\{(.*?)\}\}/g, (_, expr) => calc(expr, d) || '')
    await tab.setContent('<style>' + css + '</style><div class="play" style="' + render(root) + '">' +
      '<div class="play-timebar" style="' + render(bars[1][2]) + '">横条</div>' +
      '<div class="casttoast" style="' + render(toast) + '">对白</div></div>')
    for (const sel of ['.casttoast', '.play-timebar']) {
      assert.equal(await tab.locator(sel).isVisible(), !Object.keys(patch).length, sel + JSON.stringify(patch))
    }
  }
})

test('掷骰正文的缓存重试、路线重试各自给对白留一行，两条同时来只出缓存重试', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => browser.close())
  const tab = await browser.newPage()
  for (const patch of [{ routeCopy: true }, { routeNotice: '重试' }, { netOff: true, routeNotice: '重试' },
    { routeCopy: true, routeNotice: '重试' }, {}]) {
    const d = { nt: nt.exports, chrome: { contentTop: 76, sheetTop: 60 }, chapterFull: true,
      dice: { on: true, scene: 'story' }, cast: { on: true, toast: { active: {} } }, playKit: {}, ...patch }
    const render = s => s.replace(/\{\{(.*?)\}\}/g, (_, expr) => calc(expr, d) || '').replaceAll('rpx', 'px')
    assert.equal(!!(calc(layer[1], d) && calc(bars[0][1], d)), !!(d.routeNotice && !d.netOff && !d.routeCopy))
    await tab.setContent('<style>' + css + '</style><div class="play" style="' + render(root) + '">' +
      '<div class="casttoast" style="' + render(toast) + '">对白</div></div>')
    assert.equal((await tab.locator('.casttoast').boundingBox()).y, 76 + 152 + (Object.keys(patch).length ? 112 : 0))
  }
})
