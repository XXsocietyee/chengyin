'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { open } = require('./kit.js')
const boot = require('../../../pages/play/utils/play-boot.js')

async function visit(t, style, resume, block = 0) {
  const events = [], marks = new Set()
  const mark = k => { if (!marks.has(k)) { events.push(k); marks.add(k) } }
  const w = await open({ rolls: [15], look: { style, palette: 'DEFAULT' }, wx(api) {
    api.env = { USER_DATA_PATH: 'wxfile://usr' }
    api.loadFontFace = o => o.fail()
    api.downloadFile = o => o.fail()
    api.getFileSystemManager = () => ({
      readFile(o) {
        if (!o.filePath.endsWith('.woff2')) return o.fail()
        events.push(o.filePath.split('/').pop().split('-').slice(1).join('-'))
        if (block) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, block); block = 0 }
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
  w.app.globalData._firstClock = { mark, stop() {} }
  boot.boot(w.page)   // 挂上手机同一套首行观察器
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
test('新开局不等首行才取毛笔字，字体失败照样能按开局掷骰', async t => {
  const { w, events } = await visit(t, 'STARDUST', false)
  await w.until(() => w.scene === 'open' && events.includes(brush), '开局')
  assert.ok(!events.includes('firstLine'))
  await w.tap('run-duel')
  await w.until(() => w.run.start, '开局掷出')
})
