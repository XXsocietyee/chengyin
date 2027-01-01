'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { fork } = require('node:child_process')
const { chromium } = require('playwright')
const { browser } = require('../story-page/film-draw')
const tokens = require('node:fs').readFileSync(require.resolve('../../../style/tokens.wxss'), 'utf8')
const ease = /--cy-ease-standard:\s*([^;]+)/.exec(tokens)[1]
const duration = Number(/--cy-motion-read-transition:\s*(\d+)ms/.exec(tokens)[1])

function watch() {
  const $ = s => document.querySelector(s), animations = new Map()
  const samples = [], writes = [], errors = new Set()
  let clock = 0, box, line, answer, replyY, compass, faded, initialHeight
  function sample(ms) {
    for (const a of document.getAnimations()) {
      if (!animations.has(a)) { a.pause(); animations.set(a, ms) }
      a.currentTime = ms - animations.get(a)
    }
    if (!line.isConnected || !line.offsetHeight) throw Error('已读段落消失')
    const y = line.getBoundingClientRect().top
    samples.push([ms, y, box.scrollTop])
    // 应声由选项模板交给正文时，文字本身也不能单独挪行。
    const paragraph = $('.tp')
    if (paragraph) {
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
      for (let node; (node = walker.nextNode());) {
        const at = node.data.indexOf('有人应声')
        if (at < 0) continue
        const range = document.createRange()
        range.setStart(node, at)
        range.setEnd(node, at + 4)
        const offset = range.getBoundingClientRect().top - y
        answer ??= ms
        replyY ??= offset
        if (offset !== replyY) errors.add('应声单独移位 ' + (offset - replyY) + 'px')
      }
    }
    const dial = $('.chfull .fx-story__compass')
    if (dial && dial.offsetHeight && getComputedStyle(dial).visibility === 'visible') {
      compass ??= ms
      if (getComputedStyle(dial).position !== 'absolute') errors.add('罗盘占正文位置')
    }
    const fading = $('.tp__fade')
    if (fading) {
      faded = true
      if ($('.tp').offsetHeight !== initialHeight || !fading.offsetHeight) errors.add('选项淡出时高度改变')
    } else if (faded && answer == null) errors.add('应声前已撤去选项占位')
  }
  window.paint = ({ ms, events, reads }) => {
    while (clock + 16 < ms) sample(clock += 16)
    clock = ms
    for (const event of events) {
      if (event.page) window.PATCH(event.page, {})
      else {
        writes.push([ms, event.top, event.animated, samples.length])
        box.scrollTop = event.top
      }
      if (!box) {
        box = $('.chfull__scroll')
        line = [...box.querySelectorAll('.dc-body')].find(e => e.textContent.includes('你停在门外'))
        initialHeight = $('.tp').offsetHeight
        for (const a of document.getAnimations()) { a.pause(); animations.set(a, -5000) }
        box.scrollTop = box.scrollHeight
        if (!box.scrollTop || !line || line.getBoundingClientRect().top >= innerHeight) throw Error('末站没有滚至选项')
      }
      sample(ms)
    }
    if (!events.length) sample(ms)
    return { box: window.RECTS([{ s: '.chfull__scroll' }])[0], rects: reads.map(window.RECTS) }
  }
  const layoutErrors = errors
  window.result = ({ still, ease, ms, control }) => {
    while (clock < 4800) sample(clock += 16)
    const errors = new Set(layoutErrors)
    const start = samples[0], end = samples.at(-1), distance = end[2] - start[2]
    if (!faded || answer == null || compass == null) errors.add('缺少淡出、应声或罗盘')
    if (!(distance > 0) || !writes.length) errors.add('没有向下滚动')
    if (writes.some(w => w[2])) errors.add('原生默认动画没有指定标准曲线')
    if (still && writes.length !== 1) errors.add('减弱动态没有直接到位')
    if (!ease || !(ms >= 300 && ms <= 400)) throw Error('全局缓动或时长未加载')
    const ref = new Animation(new KeyframeEffect(null, [], { duration: ms, easing: ease, fill: 'both' }))
    const first = writes[0]?.[0]
    if (first < answer) errors.add('应声前抢滚')
    let prev = 0, y = start[1], worst = 0, at
    for (const [i, [t, actual]] of samples.entries()) {
      // 负控只改读数副本，验证连静止段单帧 1px 也能检出。
      const top = control && t === 2704 ? actual - 1 : actual
      ref.currentTime = t - (first ?? 0)
      const want = !writes.length || i < writes[0][3] ? 0 : still ? distance : Math.round(distance * ref.effect.getComputedTiming().progress)
      const extra = Math.abs(y - top) - Math.abs(want - prev)
      if (extra > worst) { worst = extra; at = t }
      if (start[1] - top !== want) errors.add('正文偏离全局曲线')
      prev = want
      y = top
    }
    if (worst > 0) errors.add(at + 'ms 单帧多移 ' + worst + 'px')
    return { count: samples.length, answer, compass, distance, first, worst, errors: [...errors] }
  }
}

async function run(tab, look, width, mode) {
  const child = fork(require.resolve('./door-film'), [look, width, mode])
  try {
    await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('exit', code => reject(Error('末站录像中断 ' + code)))
      child.on('message', async ({ ms, events, done, css, reads }) => {
        try {
          if (done) return resolve()
          if (css) {
            await tab.setContent('<style>' + css + '</style><div id="app"></div>')
            await tab.evaluate(browser)
            await tab.evaluate(watch)
          }
          const box = await tab.evaluate(e => window.paint(e), { ms, events, reads })
          if (process.env.DOOR_SHOTS && mode === 'normal' && width === 366 && (css || events.some(e => e.page) && ms > 0 && ms <= 400)) {
            await tab.screenshot({ path: process.env.DOOR_SHOTS + '/' + look + '-' + ms + '.png' })
          }
          child.send(box)
        } catch (err) { reject(err) }
      })
    })
    const opts = { still: mode === 'still', ease, ms: duration }
    const result = await tab.evaluate(opts => window.result(opts), opts)
    if (mode === 'normal') {
      const control = await tab.evaluate(opts => window.result(opts), { ...opts, control: true })
      assert.ok(control.errors.includes('2704ms 单帧多移 1px'))
    }
    return result
  } finally { if (child.connected) child.disconnect() }
}

for (const look of ['cyber', 'paper', 'survival', 'stardust']) {
  test('WebView 末站敲门逐帧 ' + look, async t => {
    const chrome = await chromium.launch()
    t.after(() => chrome.close())
    for (const width of [366, 320, 430]) {
      for (const mode of ['normal', 'slow', 'repeat', 'still']) {
        await t.test(width + ' ' + mode, async t => {
          const tab = await chrome.newPage({ viewport: { width, height: 814 } })
          t.after(() => tab.close())
          await tab.route('**/*', r => r.abort())
          const result = await run(tab, look, width, mode)
          t.diagnostic(JSON.stringify(result))
          if (process.env.DOOR_SHOTS && mode === 'normal') await tab.screenshot({ path: process.env.DOOR_SHOTS + '/' + look + width + '.png' })
          assert.deepEqual(result.errors, [])
        })
      }
    }
  })
}
