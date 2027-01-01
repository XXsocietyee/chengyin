'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { fork } = require('node:child_process')
const { chromium } = require('playwright')
const { browser, style, BASE, PLAY, load } = require('../story-page/film-draw')

function film(args) {
  return new Promise((resolve, reject) => {
    const child = fork(require.resolve('./seat-film'), args)
    child.on('message', resolve)
    child.on('error', reject)
    child.on('exit', code => reject(Error(args + ' 录像中断 ' + code)))
  })
}

function replay({ frames, back, reduced }) {
  const $ = s => document.querySelector(s), errors = new Set(), animations = new Map()
  const opacity = el => {
    if (!el || getComputedStyle(el).visibility !== 'visible') return 0
    let a = 1
    for (; el; el = el.parentElement) a *= +getComputedStyle(el).opacity
    return a
  }
  // 浏览器自己计算优先级、时长、延迟和缓动。每次写入也单独量，免得两次更新挤在一帧漏掉。
  let first, top, count = 0, seen = 0, backIn = 0, last = 0
  function check(ms) {
    for (const a of document.getAnimations()) {
      if (!animations.has(a)) { a.pause(); animations.set(a, ms) }
      a.currentTime = ms - animations.get(a)
    }
    const card = $('#nextSeat .dc'), story = opacity($('.chfull__stage'))
    const button = opacity($('.qs__go.is-now')), title = opacity($('.qs__q'))
    if (button > 0.01) seen++
    if (reduced && story > 0 && story < 1) errors.add('减弱动态仍在淡入淡出')
    if (ms > back + 220 && button > 0.01) errors.add('确认键残留')
    if (story > 0.01) {
      if (button > 0.01 || title > 0.01) errors.add('故事和题面叠字')
      const text = $('.chfull__para')
      const buttons = card ? [...card.querySelectorAll('.dc-go')] : []
      if (!text || !card || !(text.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING) || $('#diceLead .dc')) errors.add('站卡错序')
      if (buttons.length !== 2 || buttons.some(el => !opacity(el) || !el.offsetWidth || !el.offsetHeight)) errors.add('双按钮不全')
      if (card) {
        const y = card.getBoundingClientRect().top - top
        if (!first) first = { card, y }
        if (card !== first.card || Math.abs(first.y - y) > 1) errors.add('站卡跳位或重建')
      }
      if (ms > back) backIn++
    }
    if (ms > back && story < last - .01) errors.add('故事再次闪退')
    if (ms > back) last = story
  }
  let i = 0
  for (let t = 0; t <= frames.at(-1)[0] + 640; t += 16) {
    while (i < frames.length && frames[i][0] <= t) {
      const [ms, page, shell, y] = frames[i++]
      top = y
      window.PATCH([...page, ['shell', 'div', { class: 'wxc s-pages-playrun-components-q-shell-index' }, shell]], {})
      check(ms)
    }
    check(t)
    count++
  }
  if (!first || !seen || !backIn || last < .99) errors.add('缺少完整进退')
  return { count, errors: [...errors] }
}

test('WebView 真页和题壳每 16ms 进退，站卡双按钮、正文顺序、确认键同步', async t => {
  const chrome = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => chrome.close())
  const tab = await chrome.newPage({ viewport: { width: 390, height: 844 } })
  await tab.route('**/*', r => r.abort())
  const css = BASE + style([load(load(PLAY).using['run-stage']).using['q-shell']])
  for (const look of ['cyber', 'paper', 'survival', 'stardust']) {
    for (const kind of ['choice', 'image', 'spell', 'still']) {
      await tab.setContent('<style>' + css + '</style><div id="app"></div>')
      await tab.evaluate(browser)
      const result = await tab.evaluate(replay, await film(kind === 'still' ? [look, 'choice', 'still'] : [look, kind]))
      t.diagnostic(look + ' ' + kind + ' ' + result.count)
      assert.deepEqual(result.errors, [], look + ' ' + kind + ' ' + result.errors)
    }
  }
})
