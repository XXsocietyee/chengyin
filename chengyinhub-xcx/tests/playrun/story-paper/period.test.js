'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { page } = require('../m7-i/render.js')
const { open } = require('../story-page/kit.js')
const { FX, cells } = require('../../../pages/playrun/story/ink.js')
const { row, text, cards } = require('../../../pages/play/utils/story-print.js')

// 业主 12/28 第 9 项覆盖旧预期：段中句号和西文点保留，普通与掷骰正文同规则。
const source = '“甲。”乙. 3.14，Dr. A “B.”… U.S.A.？「丙。」'
const shown = '“甲。”乙. 3.14，Dr. A “B.”… U.S.A.？「丙」'
const dice = { on: true, ready: true }
const data = { dice, chapterFull: true, chapter: {}, chapterGate: {}, chrome: {}, quiz: {}, playKit: {}, paraLimit: 16 }
const render = p => page({ ...data, chapterParas: [p] }, 'chfull')

test('段末只去一个中文句号，保留段中标点、收引号、括号和尾部空白', () => {
  assert.equal(text(source), shown)
  assert.equal(text('甲。乙。。'), '甲。乙。')
  assert.equal(text('（「甲。」）  \t'), '（「甲」）  \t')
  assert.equal(text('【“甲。”】　'), '【“甲”】　')
  assert.equal(text('甲。 “乙”'), '甲。 “乙”')
  for (const s of ['A. B. “C.”', '3.14. .5，v1.2.3，e.g. a.b/c.d……...！；、', '甲……', '乙...', '丙。……']) {
    assert.equal(text(s), s)
  }
})

test('逐行处理正文、延伸和揭示，逐字格沿用整段位置，圣诞颂歌保持原文', () => {
  const lines = ['甲。乙。', '「丙。」 ', '丁...', '（戊。）']
  const expected = ['甲。乙', '「丙」 ', '丁...', '（戊）']
  const p = { kind: 'text', text: lines.join('\r\n'), chars: ['甲。', '乙。\r\n「丙。', '」 \r\n丁...\r\n（戊。）'].map((ch, i) => ({ ch, i, w: 24 })) }
  for (const on of [false, true]) {
    const d = { dice: { on } }
    const view = row(p, d, true)
    assert.equal(view.print, expected.join('\r\n'))
    assert.equal(view.chars.map(c => c.ch).join(''), view.print)
    assert.deepEqual(view.chars.map(({ ch, ...rest }) => rest), p.chars.map(({ ch, ...rest }) => rest))
    assert.equal(row(p, { ...d, carol: true }, true), p)
    for (const kind of ['optional', 'reveal']) {
      const block = { kind, lines, peek: lines[0] }
      assert.deepEqual(row(block, d, true).lines, expected)
      assert.equal(row(block, { ...d, carol: true }, true), block)
    }
  }
})

for (const [look, fx] of Object.entries(FX)) test(look + '：逐字、快显、落定、减弱动态同文，保留读屏原句及时间', () => {
  const raw = { fx, chars: Array.from(source, (ch, i) => ({ ch, i, w: 24, k: i })) }
  for (const chars of [raw.chars, cells(raw, source, look, 1)]) {
    const p = { kind: 'text', i: 0, in: true, text: source, chars, fx, ink: chars === raw.chars ? '' : look }
    const saved = JSON.stringify(p), view = row(p, data)
    assert.equal(view.chars.map(c => c.ch).join(''), shown)
    view.chars.forEach((c, i) => assert.deepEqual({ ...c, ch: chars[i].ch }, chars[i]))
    for (const readSkip of [false, true]) {
      const html = page({ ...data, readSkip, chapterParas: [view] }, 'chfull')
      assert.ok(html.includes('class="tfx__sr">' + source + '</span>'))
      assert.ok(html.replace(/<[^>]+>/g, '').includes(shown))
    }
    assert.ok(render({ ...view, chars: null }).includes(shown))
    assert.equal(JSON.stringify(p), saved)
  }
  const long = { kind: 'text', text: source.repeat(20), i: 0, in: true }
  assert.ok(page({ ...data, reducedMotion: true, chapterParas: [row(long, data)] }, 'chfull').includes(source.repeat(19) + shown))
})

test('首字、回读、延伸阅读、非正文与未开掷骰的隔离', () => {
  const p = { kind: 'text', text: '甲。乙.。', drop: '甲', rest: '。乙.。' }
  assert.ok(render(row(p, data)).includes('甲</span>。乙.'))
  assert.equal(row({ kind: 'optional', lines: [source], peek: '雨。' }, data).lines[0], shown)
  assert.equal(row({ kind: 'reveal', lines: [source] }, data).lines[0], shown)
  for (const d of [{ dice: { on: false } }, { dice, carol: true }]) assert.equal(row(p, d), p)
  for (const kind of ['game', 'choice', 'kit', 'stopdone', 'audio']) {
    const other = { kind, text: source }
    assert.equal(row(other, data), other)
  }
})

test('真实故事页：章门、页内章名与下一章显示一致，地图和原文保留', async t => {
  const title = '甲。B.乙。', name = '甲。B.乙'
  const w = await open({ rolls: [15], look: { style: 'STARDUST', palette: 'DEFAULT' }, body(d) {
    d.chapters[0].name = title
    d.chapters[0].blocks[0].content = source
  } })
  t.after(() => w.close())
  const p = w.page
  await w.enter()
  await w.tap('run-duel')
  await w.until(() => w.run.start, '掷骰')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel')
  await w.tap('run-open')
  await w.tap('run-points')
  await w.until(() => w.run.stat, '分点')
  await w.tap('run-points')
  await w.until(() => p.data.chapterGate.info && p.data.chapterGate.info.title, '章门')
  assert.equal(p.data.chapterGate.info.title, name)
  assert.equal(p.data.chapter.name, title)
  assert.equal(p.data.chapterGate.title, name)
  assert.ok(p.data.chapterGate.faces[1].label.endsWith(name.slice(0, 6)))
  assert.equal(p.data.chapterCards[0].title, title)
  const previous = { ...data, chapterCards: [{ title }, { title: '新章。' }] }
  assert.deepEqual(cards(previous).map(c => c.title), [name, '新章'])
  assert.equal(previous.chapterCards[0].title, title)
  assert.equal(p.data.chapterParas.find(q => q.text === source).print, shown)
  const html = page({ ...p.data, storyMap: true }, 'chfull')
  assert.ok(html.includes('class="chh__t">' + name + '</span>'))
  assert.match(html, /class="story-map__hdt cyb-t"[^>]*>甲。B\.乙。/)
  const next = { way: { kind: 'next', title } }
  p._way = () => next
  assert.equal(p._dicePage().way().way.title, name)
  assert.equal(next.way.title, title)
})

test('第二章章门简介：先取原首句，再只对掷骰显示去句号', async t => {
  const w = await open()
  t.after(() => w.close())
  const p = w.page
  for (const [on, carol, description, expected] of [
    [true, false, '雨停了 3.14。下一句。', '雨停了 3.14'],
    [true, false, '“A.” Dr. B.', '“A.” Dr. B.'],
    [false, false, '雨停了。', '雨停了。'],
    [true, true, '雨停了。', '雨停了。'],
  ]) {
    const card = { id: 702, title: '窗边', description }
    p.setData({ 'dice.on': on, carol, reducedMotion: true, chapterCards: [{ id: 701 }, card], chapter: p._chapterFromCard(card) })
    p.showChapterGate()
    assert.equal(p.data.chapterGate.info.number, '02')
    assert.equal(p.data.chapterGate.info.desc, expected)
    assert.equal(p.data.chapter.description, description)
    assert.equal(p.data.chapterCards[1].description, description)
  }
})

test('同页切换：非掷骰不增加标题字段，换章和圣诞不沿用上次的显示标题', async t => {
  const w = await open({ dice: false })
  t.after(() => w.close())
  const p = w.page
  for (const [id, on, carol, name, title] of [
    [1, false, false, '原章。', '原章。'],
    [2, true, false, '风起。', '风起'],
    [3, true, false, '甲.', '甲.'],
    [4, true, true, '雪落。', '雪落。'],
    [5, false, false, '纸页。', '纸页。'],
    [6, true, false, '云开。', '云开'],
  ]) {
    if (on && !p.data.dice.on) p.setData({ dice: { on: true, ready: true } })
    if (!on) p._diceBoot({})
    const chapter = { id, name, description: '窗边。下一句。', blocks: [{ type: 'text', content: source }] }
    p.setData({ chapter, chapterCards: [{ id, title: name }], order: 'read', lookOn: true, reducedMotion: true, carol })
    p.openChapterFull()
    const html = page(p.data, 'chfull')
    assert.ok(html.includes('class="chh__t">' + title + '</span>'))
    if (on) assert.equal(html.match(/class="theme-nm"[^>]*>([^<]*)</)[1], title)
    else { assert.equal(p.data.dice.on, false); assert.deepEqual(Object.keys(p.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []) }
    assert.equal(Object.hasOwn(p.data, 'storyTitle'), false)
    assert.equal(p.data.chapter.name, name)
    assert.equal(p.data.chapterGate.info.desc, on && !carol ? '窗边' : '窗边。')
    const row = p.data.chapterParas.find(q => q.text === source)
    assert.equal(row.print, carol ? undefined : shown)
  }
})
