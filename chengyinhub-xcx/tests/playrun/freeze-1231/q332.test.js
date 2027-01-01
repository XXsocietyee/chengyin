'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const boot = require('../../../pages/play/utils/play-boot')
const tail = require('../../../pages/play/utils/story-tail').methods()
const trace = require('../../../pages/playrun/story/q332')
const xml = require('node:fs').readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8')
const expr = re => new Function('d', 'with(d){return !!(' + re.exec(xml)[1] + ')}')
const y = expr(/class="chfull__scroll [^>]*?scroll-y="{{([^}]+)}}"/)

test('诊断只记录，区分 6→7 丢点、先归零没建点、往上插章和主动滚动', t => {
  const rows = [], before = global.wx
  t.after(() => { global.wx = before })
  global.wx = { getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop' } }), _q332: r => rows.push(r) }
  const p = { ...tail, renderer: 'webview', data: { chapterFull: true, doneCount: 6, chapter: { id: 3 },
    dice: {}, playKit: {}, quiz: {}, chapterParas: [] }, _storyTop: 1100,
    setData(v) { Object.assign(this.data, v) } }
  boot.wrapParaLimit(p)
  trace.attach(p)
  p.setData({ dice: { scene: 'ball', lock: true } })
  assert.equal(p._readPoint.top, 1100)
  p.setData({ doneCount: 7 })
  assert.equal(p._readPoint, null)
  p._storyTop = 0
  p.setData({ dice: { scene: 'story' }, chapterPrior: [{ id: 1, items: [{ text: '不要打出' }] }], chapterParas: [] })
  assert.ok(rows.some(r => r.ev === 'drop' && r.key.includes('doneCount')))
  assert.ok(rows.some(r => r.ev === 'skip' && r.key === 'zero'))
  assert.deepEqual(rows.findLast(r => r.ev === 'chapterPrior').value, [[1,1,0]])
  assert.ok(!JSON.stringify(rows).includes('不要打出'))
  p._storyTop = 550
  p.setData({ dice: { scene: 'pet', lock: true } })
  p._qFade({ target: { dataset: { pane: 'pet' } }, timeStamp: 430 })
  const writes = []
  p._storyTo({ scrollTo: o => writes.push(o.top) }, { top: 640, animated: false })
  assert.deepEqual(writes, [640])
  assert.deepEqual(rows.slice(-3).map(r=>r.ev), ['fadeEnd','drop','scrollTo'])
  assert.ok(rows.every((r,i) => r.s === i+1 && Number.isInteger(r.t)))
  const sky = { renderer: 'skyline' }
  trace.attach(sky)
  assert.equal(sky._q332, undefined)
})

test('原版的锁和日志条件一致', () => {
  for (let i = 0; i < 64; i++) {
    const d = { dice:{ lock:i&1, slip:i&2 }, quiz:{ lock:i&4, returning:i&8 }, playKit:{ quiz:i&16, show:i&32 }, sky:false }
    assert.equal(y(d),trace.gate(d))
  }
})
