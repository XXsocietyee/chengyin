'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { start, sleep, layers, X, VH } = require('../q-stuck/kit')
const { createEnv } = require('../pet/lib/host')

const read = file => fs.readFileSync(path.join(X, file + '.wxml'), 'utf8')
const story = read('pages/play/index')
const control = (source, match) => match.exec(source)[1]
const bagOpen = control(story, /id="storyBag"[^<]*?bindtap="(\w+)"/)
const bagClose = control(read('pages/play/theme-backpack'), /<proto-bag\b[^<]*?bind:close="(\w+)"/)
const pill = control(story, /class="gpill-hit"[^<]*?bindtap="\{\{carol \? '' : '(\w+)'/)
const chapterClose = control(story, /id="chpick"[^<]*?bind:close="(\w+)"/)
const leave = control(story, /<cy-back-guard show="\{\{!loading[^<]*?bind:back="(\w+)"/)
const station = control(read('pages/play/dice-card'), /class="dc-go dc-action"[^<]*?catchtap="(\w+)"/)
const quizClose = control(read('pages/playrun/components/q-shell/index'), /class="qs__back"[^<]*?bindtap="(\w+)"/)

function reading(w) {
  const { page, box } = w, d = page.data
  const lines = box.rows().filter(r => r.y + r.h > box.top && r.y < box.top + VH)
  return {
    chapter: d.chapter.id, top: box.top, stored: page._storyTop,
    lines: lines.map(r => [r.y - box.top, r.p.kind, r.p.text, r.p.nodeId])
  }
}

async function check(w, name, y, visit) {
  w.box.put(y, 'hand')
  await sleep(600)
  const before = reading(w)
  assert.ok(before.top > 0 && before.stored === before.top && before.lines.some(line => line[2]?.includes('合成段落')))
  const count = w.box.moves.length
  await visit()
  await w.until(() => w.scene === 'story' && layers(w).includes('故事'), name + '回到正文')
  await sleep(2100)
  assert.deepEqual(reading(w), before, name + '要回到同一段的同一位置')
  assert.deepEqual(w.box.moves.slice(count), [], name + '不能先跳走再回来')
  assert.ok(!w.page.data.leavePop.show)
}

// 多章点进度打开章节列表，单章同一个入口打开途中护照。走真实页面和组件事件，滚动布局由 q-stuck 模拟。
for (const style of ['stardust', 'paper', 'survival', 'cyber']) for (const single of [false, true]) for (const reducedMotion of [false, true]) {
  test(style + (single ? ' 单章护照' : ' 背包、章节列表、题目') + '退出后仍读同一行，减弱动态 ' + reducedMotion, async t => {
    const w = await start({ look: { style: style.toUpperCase(), palette: 'DEFAULT' }, body(d) {
      if (single) {
        const first = d.chapters[0]
        first.blocks = d.chapters.flatMap(ch => ch.blocks)
        d.chapters = [first]
        d.nodes.forEach(n => { n.chapterId = first.chapterId })
      }
      d.chapters[0].blocks.unshift(...Array.from({ length: 26 }, (_, i) => ({ type: 'text', key: 'line' + i, content: '合成段落' + i + '。' })))
    } })
    t.after(() => w.close())
    const p = w.page, d = p.data
    Object.assign(d, { reducedMotion, lookOn: true, lookClass: 'look--' + style + ' look-dice' })
    await w.opening()
    await w.door()
    await w.at(1)
    await sleep(1200)
    assert.equal(d.dice.look, style)
    assert.equal(d.reducedMotion, reducedMotion)
    assert.equal(d.chapterCards.length === 1, single)
    if (single) {
      await check(w, '护照', 730, async () => {
        p[pill]()
        await w.until(() => w.scene === 'book' && w.stage.c.data.d['run-passport'], '打开途中护照')
        await sleep(800)
        p[leave]()
      })
      return
    }
    const env = createEnv({ root: X })
    const close = async (file, props, handler) => {
      const panel = env.make(file + '/index', { ...props, reducedMotion })
      try {
        panel.on = (name, detail) => { if (name === 'close') p[handler]({ detail }) }
        await env.clock.wait(800)
        const guard = [...env.alive].find(c => c.find(n => n.tag === 'page-container').length)
        assert.ok(guard, '弹层必须接管返回')
        const root = guard.find(n => n.tag === 'page-container')[0]
        guard.fire(root, 'beforeleave')
        guard.fire(root, 'afterleave')
        await env.clock.wait(600)
      } finally { panel.destroy() }
    }
    await check(w, '背包', 510, async () => {
      p[bagOpen]()
      await w.until(() => d.themeBackpackOpen, '背包打开')
      await close('pages/playkit/components/proto-bag', { show: true, lookClass: d.lookClass, bag: d.themeBag }, bagClose)
      assert.equal(d.themeBackpackOpen, false)
    })
    await check(w, '章节列表', 940, async () => {
      p[pill]()
      await w.until(() => d.chapterPick.show, '列表打开')
      await close('components/proto-pop', { show: true, list: true, look: d.lookClass, acts: d.chapterPick.acts }, chapterClose)
      assert.equal(d.chapterPick.show, false)
    })
    const row = w.box.rows().find(r => r.p.kind === 'game')
    await check(w, '题目', row.y - 625, async () => {
      assert.ok(layers(w).includes('卡1'))
      p[station]({ currentTarget: { dataset: { nodeid: row.p.nodeId, ch: d.chapter.id } }, detail: { x: 280, y: 700 } })
      await w.until(() => w.ph === 'play' && layers(w).includes('题'), '题目可见', 7000)
      w.shell[quizClose]()
      await w.until(() => !d.playKit.show && !d.quiz.veil, '题目已关')
    })
  })
}
