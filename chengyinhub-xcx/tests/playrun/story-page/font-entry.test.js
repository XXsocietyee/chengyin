'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { open, H } = require('./kit.js')

async function visit(t, style, resume, block = 0, hide = false) {
  const events = [], marks = new Set()
  const mark = k => { if (!marks.has(k)) { events.push(k); marks.add(k) } }
  const mount = H.makePage
  t.mock.method(H, 'makePage', (...args) => {
    getApp().globalData._firstClock = { mark, stop() {} }
    return mount(...args)
  })
  const w = await open({ rolls: [15], look: { style, palette: 'DEFAULT' }, wx(api) {
    api.env = { USER_DATA_PATH: 'wxfile://usr' }
    api.loadFontFace = o => o.family === 'CyWenKai' ? o.success() : o.fail()
    api.downloadFile = o => o.fail()
    api.getFileSystemManager = () => ({
      readFile(o) {
        if (!o.filePath.endsWith('.woff2')) return o.fail()
        events.push(o.filePath.split('/').pop().split('-').slice(1).join('-'))
        if (block) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, block); block = 0 }
        if (o.filePath.endsWith('lxgw-wenkai.woff2')) {
          const bytes = Buffer.alloc(815452)
          bytes.write('wOF2')
          return o.success({ data: bytes.toString('base64') })
        }
        o.fail()
      }
    })
  } })
  t.after(() => { w.close(); global.getCurrentPages = () => [] })
  if (resume) {
    const r = w.call('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' })
    assert.ok(r.data.suggest)
    assert.ok(w.call('POST', '/api/play/check/run/points', { topicId: 1, ...r.data.suggest }).data.stat)
    for (const stop of [1, 2]) {
      w.call('GET', '/dev/stop', { topicId: 1, stop, kind: 'image' })
      w.done.add(stop)
    }
  }
  global.getCurrentPages = () => [w.page]
  if (hide) {
    const set = w.page.setData
    w.page.setData = (patch, cb) => {
      if (hide && patch.chapterFull && patch.chapterParas?.length) {
        patch.chapterParas = patch.chapterParas.map(row => ({ ...row, in: false }))
        hide = false
      }
      return set(patch, cb)
    }
  }
  await w.enter()
  return { w, events, marks }
}
const brush = 'ma-shan-zheng.woff2'
test('星尘第三站续玩：读字阻塞逻辑线程两秒，首行渲染回调仍在读文件前', async t => {
  const { w, events, marks } = await visit(t, 'STARDUST', true, 2000)
  await w.until(() => marks.has('firstLine') && events.includes(brush), '首行和毛笔字 ' + events, 5000)
  assert.ok(events.indexOf('firstLine') < events.indexOf(brush), events.join(' '))
  assert.equal(events.filter(k => k === brush).length, 1)
})
test('有段落但首行还没露出时，进场动画结束也不能读字体', async t => {
  const { w, events } = await visit(t, 'STARDUST', true, 0, true)
  const p = w.page
  await w.until(() => p.data.order === 'read' && !p.data.chEnter, '进场动画结束')
  await require('./kit.js').sleep(120)
  assert.ok(!events.includes(brush), events.join(' '))
  p.setData({ chapterParas: p.data.chapterParas.map(row => ({ ...row, in: true })) })
  await w.until(() => events.includes(brush), '真正露出后再读')
  assert.ok(events.includes('firstLine') && events.indexOf('firstLine') < events.indexOf(brush))
})

test('新开局不等首行才取毛笔字，字体失败照样能按开局掷骰', async t => {
  const { w, events } = await visit(t, 'STARDUST', false)
  await w.until(() => w.scene === 'open' && events.includes(brush), '开局')
  assert.ok(!events.includes('firstLine'))
  await w.tap('run-duel')
  await w.until(() => w.run.start, '开局掷出')
})

test('纸本：文楷晚到本章不换，过章节门再用，不碰作者指定的字体', async t => {
  const { w, events } = await visit(t, 'PAPER', true)
  const d = w.page.data
  await w.until(() => d.dice.kai === 'CyWenKai', '文楷到')
  assert.ok(events.includes('firstLine') && events.indexOf('firstLine') < events.indexOf('lxgw-wenkai.woff2'))
  const before = d.chapter.id
  const locked = () => /\bpf-wait-kai\b/.test(d.pfCls)
  assert.ok(locked(), '晚到的字不能换到已铺出的这一章')
  const read = ext => require('node:fs').readFileSync(require.resolve('../../../pages/play/index.' + ext), 'utf8')
  assert.match(read('wxml'), /class="chfull [^"]*{{pfCls}}/)
  assert.match(read('wxss'), /\.story-font--hand [^{]+\.pf-wait-kai \.chfull__para:not\(\.chfull__para--wide\) \{ font-family: "Kaiti SC"/)
  await w.stop()
  assert.equal(d.chapter.id, before)
  assert.ok(locked())
  await w.stop()
  await w.until(() => w.page._chapterTrailNext, '下一章')
  await require('./kit.js').crossChapter(w)
  assert.notEqual(d.chapter.id, before)
  assert.equal(locked(), false)
})
