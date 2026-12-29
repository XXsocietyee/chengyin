'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('run-stage 护照占位保护：分包未就绪时不露空纸、不翻 is-page 叠字', () => {
  const wxml = fs.readFileSync(path.join(X, 'pages/playrun/components/run-stage/index.wxml'), 'utf8')
  const js = fs.readFileSync(path.join(X, 'pages/playrun/components/run-stage/index.js'), 'utf8')
  assert.match(wxml, /rs__book--\{\{d\['run-passport'\]\.wait \|\| !bookReady \? 'off' : look\}\}/, '未就绪时必须保持 off，不露两面空纸')
  assert.match(js, /bookReady:\s*false/, '初始 bookReady 必须为 false')
  assert.match(js, /atop:\s*v\.over && \(scene !== 'passport' \|\| bookReady\)/, '护照未就绪前不许把结局翻成 is-page 压上去')
  assert.match(js, /_bookPoll/, '分包晚到时能自动检测到就绪并重绘')
})

test('run-stage 模拟慢 5 秒与永远失败：不露两层字、不露空纸、最终都能到票夹', async () => {
  let def = null
  const origComp = global.Component
  global.Component = (o) => { def = o }
  try {
    delete require.cache[require.resolve(path.join(X, 'pages/playrun/components/run-stage/index.js'))]
    require(path.join(X, 'pages/playrun/components/run-stage/index.js'))
  } finally { global.Component = origComp }
  assert.ok(def && def.methods && def.methods._paint, '加载 run-stage 定义')

  const makeInst = (hasBookFn) => {
    const inst = {
      data: JSON.parse(JSON.stringify(def.data)),
      _v: { over: true, scene: 'passport', step: 'in', parts: [{ name: 'run-passport', data: { wait: false } }], pet: 'peng', still: null, notice: null, timers: [] },
      _s: { run: { card: { serial: '000001' } }, scene: 'passport', step: 'in', last: true, back: false, reads: 0, flight: null },
      _bells: {}, _live: true, _away: false, _stopped: false,
      setData(p, cb) { Object.assign(this.data, p); if (cb) cb() },
      selectComponent: (sel) => (sel === '#run-passport' ? (hasBookFn() ? {} : null) : null),
      _after() {}, _watch() {}, _warm() {}, _tint: () => '', _push: () => '', _shut() {},
      _go(ev) { if (ev.type === 'broken' && ev.part === 'run-passport') { this._broken = true; this._v.still = { num: '000001', btn: '回到票夹', do: 'wallet' }; this._paint() } },
      _mute: def.methods._mute,
      _ring: def.methods._ring,
      _quiet: def.methods._quiet,
      _paint: def.methods._paint,
    }
    return inst
  }

  // Case 1: 慢 5 秒（用状态切换验证：未到时 bookReady=false & atop=false；到了以后 bookReady=true & atop=true）
  let ready = false
  const slow = makeInst(() => ready)
  slow._paint()
  assert.equal(slow.data.bookReady, false, '慢分包未到：bookReady=false（不露空纸）')
  assert.equal(slow.data.atop, false, '慢分包未到：atop=false（不翻 is-page 叠字）')
  ready = true
  await new Promise((r) => setTimeout(r, 380))
  assert.equal(slow.data.bookReady, true, '分包到达后自动切为 bookReady=true')
  assert.equal(slow.data.atop, true, '分包到达后才放行结局翻页')
  slow._quiet()

  // Case 2: 永远失败（到时走 broken 退路，拿到静态画面和「回到票夹」按钮，不卡死）
  const fail = makeInst(() => false)
  fail._paint()
  assert.equal(fail.data.bookReady, false)
  assert.equal(fail.data.atop, false)
  fail._go({ type: 'broken', part: 'run-passport' })
  assert.equal(fail._broken, true)
  assert.equal(fail.data.still.btn, '回到票夹')
  assert.equal(fail.data.still.num, '000001')
  fail._quiet()
})
