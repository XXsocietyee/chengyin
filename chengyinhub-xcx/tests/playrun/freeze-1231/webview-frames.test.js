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

function replay({ frames, back, reduced, station, startTop, stuck }) {
  const $ = s => document.querySelector(s), errors = new Set(), animations = new Map()
  const opacity = el => {
    if (!el || getComputedStyle(el).visibility !== 'visible') return 0
    let a = 1
    for (; el; el = el.parentElement) a *= +getComputedStyle(el).opacity
    return a
  }
  // 浏览器自己计算优先级、时长、延迟和缓动。每次写入也单独量，免得两次更新挤在一帧漏掉。
  let first, fade = 0, count = 0, seen = 0, backIn = 0, last = 0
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
    if (ms > back && story > .01 && story < .99) fade++
    if (story > 0.01) {
      if (button > 0.01 || title > 0.01) errors.add(['故事和题面叠字', ms, ms - back, story, button, title].join(' '))
      const text = $('.chfull__para')
      const buttons = card ? [...card.querySelectorAll('.dc-go')] : []
      if (!text || !card || !(text.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING) || $('#diceLead .dc')) errors.add('站卡错序')
      if (buttons.length !== 2 || buttons.some(el => !opacity(el) || !el.offsetWidth || !el.offsetHeight)) errors.add('双按钮不全')
      if (card) {
        const y = card.getBoundingClientRect().top
        if (!stuck && Math.abs($('.chfull__scroll').scrollTop - startTop) > 1) errors.add('正文未归位')
        if (!first) {
          first = { card, y }
          if (station && (y < 0 || card.getBoundingClientRect().bottom > innerHeight)) errors.add('进题站卡不在视口内')
        }
        if (card !== first.card || !stuck && Math.abs(first.y - y) > 1) errors.add('站卡跳位或重建')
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
      window.PATCH([...page, ['shell', 'div', { class: 'wxc s-pages-playrun-components-q-shell-index' }, shell]], {})
      $('.chfull__scroll').scrollTop = y
      check(ms)
    }
    check(t)
    count++
  }
  if (!first || !seen || !backIn || last < .99) errors.add('缺少完整进退')
  if (station && fade < 5) errors.add('退题硬切')
  return { count, fade, y: first?.y, errors: [...errors] }
}

async function screen(t) {
  const chrome = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => chrome.close())
  const tab = await chrome.newPage({ viewport: { width: 390, height: 844 } })
  await tab.route('**/*', r => r.abort())
  const css = BASE + style([load(load(PLAY).using['run-stage']).using['q-shell'], load(PLAY).using['story-stop']])
  return async f => {
    await tab.setContent('<style>' + css + '</style><div id="app"></div>')
    await tab.evaluate(browser)
    return tab.evaluate(replay, f)
  }
}

test('WebView 真页和题壳每 16ms 进退，站卡双按钮、正文顺序、确认键同步', async t => {
  const play = await screen(t)
  for (const look of ['cyber', 'paper', 'survival', 'stardust']) {
    for (const kind of ['choice', 'image', 'spell', 'still']) {
      const result = await play(await film(kind === 'still' ? [look, 'choice', 'still'] : [look, kind]))
      t.diagnostic(look + ' ' + kind + ' ' + result.count)
      assert.deepEqual(result.errors, [], look + ' ' + kind + ' ' + result.errors)
    }
  }
})

test('WebView 第二站和第三章滚过正文，题中挡手势，退题时再次归零，读回后淡入，失败也淡入', async t => {
  const play = await screen(t)
  for (const [kind, station, mode] of [['image', 2, 'reset'], ['choice', 2, 'reset'], ['spell', 5, 'reset'], ['image', 2, 'stuck'], ['choice', 2, 'timeout']]) {
    await t.test([kind, station, mode].join(' '), async () => {
      const f = await film(['cyber', kind, mode, station])
      assert.equal(f.chapter, station === 2 ? 701 : 703)
      assert.ok(station === 2 ? f.startTop === 266 : f.startTop > 100)
      const result = await play(f)
      assert.equal(f.logs.length, 1)
      const log = f.logs[0]
      assert.equal(log.reason, { reset: 'aligned', stuck: 'limit', timeout: 'timeout' }[mode])
      assert.ok(f.writes.every(([ms, veil]) => ms >= f.back && veil), '只在退题揭幕前写')
      if (mode === 'reset') {
        assert.ok(f.writes.length >= 2)
        assert.ok(log.reads.slice(-2).every(r => Math.abs(r.scrollTop - f.startTop) <= 1))
      }
      t.diagnostic([kind, station, mode, f.startTop, result.y, f.writes.length, result.fade].join(' '))
      assert.deepEqual(result.errors, [])
    })
  }
})
