'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { fork } = require('node:child_process')
const { browser } = require('../story-page/film-draw')
const sample = (...args) => new Promise((resolve, reject) => {
  const child = fork(require.resolve('./capture'), args)
  child.on('message', resolve)
  child.on('error', reject)
  child.on('exit', code => reject(Error('采样退出 ' + code)))
})
const capture = sample()
const count = rows => rows.reduce((s, [, tag, , kids]) => s + (tag === '#' ? 0 : 1 + count(kids)), 0)

test('热续玩 5/8，进页到淡入的页面数据和首屏节点预算', async t => {
  const { views, patches, readyBytes } = await capture
  const first = views[366].first
  const bytes = patches.reduce((s, [, n]) => s + n, 0)
  t.diagnostic(JSON.stringify({ bytes, nodes: count(first.rows), components: first.tags.length, readyBytes,
    readyNodes: count(views[366].ready.rows), storyNodes: count(views[366].last.rows) }))
  assert.ok(bytes <= 40000, String(bytes))
  assert.ok(count(first.rows) <= 235, String(count(first.rows)))
  assert.ok(first.tags.length <= 30)
  assert.ok(readyBytes <= 19)
})
test('淡入结束后才挂舞台和屏外站，补回历史和宠物', async t => {
  const { views, events, kids } = await capture
  const { first, last } = views[366]
  t.diagnostic(JSON.stringify({ events, tags: first.tags, kids }))
  assert.deepEqual(events.map(x => x[0]), ['enterIn.fade', 'enterIn', 'dice.ready'])
  assert.ok(events[1][1] - events[0][1] >= 400)
  assert.deepEqual(first.tags.filter(x => /^(run-|story-die|story-ending|panel-)/.test(x)), [])
  assert.ok(first.tags.filter(x => x === 'story-stop').length <= 2)
  assert.ok(first.tags.includes('story-stop'))
  assert.equal(last.tags.filter(x => x === 'story-stop').length, 6)
  assert.ok(kids.includes('run-pet'))
})

test('常规动效下同样先淡入，等高补挂屏外完成卡', async () => {
  const { views, events, patches } = await sample('motion')
  assert.deepEqual(events.map(x => x[0]), ['enterIn.fade', 'enterIn', 'dice.ready'])
  const { first, ready } = views[366]
  assert.ok(patches.reduce((s, [, n]) => s + n, 0) <= 40000)
  assert.ok(count(first.rows) <= 235)
  assert.equal(first.tags.filter(t => t === 'story-stop').length, 2)
  assert.equal(ready.tags.filter(t => t === 'story-stop').length, 6)
  assert.equal(first.tags.includes('run-stage'), false)
})

test('WebView 前后站卡位置和首帧开销', async t => {
  const { chromium } = require('playwright')
  const { views } = await capture
  const chrome = await chromium.launch()
  t.after(() => chrome.close())
  fs.mkdirSync('w1-out', { recursive: true })
  const results = []
  for (const width of [366, 320, 430]) {
    const { first, ready, last, css } = views[width]
    const tab = await chrome.newPage({ viewport: { width, height: 814 } })
    await tab.route('**/*', route => route.abort())
    const cdp = await tab.context().newCDPSession(tab)
    await tab.setContent('<style>' + css + '</style><div id="app"></div>')
    await tab.evaluate(browser)
    for (const rate of [6, 20]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate })
      const run = await tab.evaluate(async ({ first, last }) => {
        const root = document.querySelector('#app'), now = () => performance.now()
        const seat = () => document.querySelector('#nextSeat').getBoundingClientRect().top
        const frame = () => new Promise(ok => requestAnimationFrame(ok))
        window.PATCH([], {})
        void root.offsetHeight
        const t0 = now()
        window.PATCH(first.rows, {})
        const dom = now()
        const box = document.querySelector('.chfull__scroll')
        box.style.overflowAnchor = 'none'
        box.scrollTop = seat() - 260
        const y = seat(), layout = now()
        const images = [...root.querySelectorAll('img[src]')]
        const canvases = root.querySelectorAll('canvas').length
        const fonts = document.fonts.size
        const decoded = (await Promise.allSettled(images.map(i => i.decode()))).filter(r => r.status === 'fulfilled').length
        const decode = now()
        await document.fonts.ready
        const font = now()
        await frame()
        await frame()
        const paint = now()
        document.querySelector('.enter-in').style.opacity = 1
        await frame()
        document.querySelector('.enter-in').style.opacity = 0
        await new Promise(ok => setTimeout(ok, 420))
        const before = seat()
        window.positions = () => ['#nextSeat .dc-live', '#nextSeat .dc-action', '.chfull__para.dc-body']
          .map(s => [...document.querySelectorAll(s)].at(-1).getBoundingClientRect().top)
        const points = window.positions()
        return { y, before, points, dom: dom-t0, layout: layout-dom, decode: decode-layout, font: font-decode, frame: paint-t0,
          images: images.length, decoded, canvases, fonts, components: root.querySelectorAll('wx-c').length }
      }, { first, last })
      if (rate === 6) await tab.screenshot({ path: 'w1-out/' + width + '-before.png' })
      const after = await tab.evaluate(async ([mid, rows]) => {
        const t = performance.now()
        window.PATCH(mid, {})
        const filled = window.positions()
        window.PATCH(rows, {})
        const y = () => document.querySelector('#nextSeat').getBoundingClientRect().top
        const instant = y(), cost = performance.now()-t
        await new Promise(ok => setTimeout(ok, 550))
        return { instant, final: y(), cost, filled, settled: window.positions() }
      }, [ready.rows, last.rows])
      if (rate === 6) await tab.screenshot({ path: 'w1-out/' + width + '-after.png' })
      // 同一棵稳定的正文树，单独卸下再补回一组组件。含 PATCH 遍历及同步布局，几组耗时不可相加。
      const groups = await tab.evaluate(rows => {
        const measure = match => {
          const omit = list => list.filter(([, , a]) => !match(a)).map(v => v[3] ? [...v.slice(0, 3), omit(v[3])] : v)
          const partial = omit(rows)
          const values = []
          for (let i = 0; i < 5; i++) {
            window.PATCH(partial, {})
            void document.body.offsetHeight
            const start = performance.now()
            window.PATCH(rows, {})
            void document.body.offsetHeight
            values.push(performance.now() - start)
          }
          return values.sort((a,b) => a-b)[2]
        }
        return { noop: measure(() => false), stage: measure(a => a.id === 'diceStage'),
          pet: measure(a => a.id === 'pet'), die: measure(a => a.id === 'diceMid'),
          history: measure(a => a.id?.startsWith('echo-')), card: measure(a => a.id === 'nextSeat') }
      }, last.rows)
      results.push({ width, rate, ...run, ...after, groups })
      t.diagnostic(JSON.stringify(results.at(-1)))
    }
    await tab.close()
  }
  fs.writeFileSync('w1-out/results.json', JSON.stringify(results))
  for (const r of results) {
    for (const group of [r.filled, r.settled]) {
      assert.ok(group.every((y, i) => Math.abs(y - r.points[i]) <= 1), JSON.stringify(r))
    }
    assert.ok(r.before >= 0 && r.before < 814, JSON.stringify(r))
    assert.ok(Math.max(Math.abs(r.before-r.instant), Math.abs(r.before-r.final)) <= 1, JSON.stringify(r))
  }
})
