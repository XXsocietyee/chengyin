'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { route } = require('./route')
const { component } = require('../story-page/mount')

test('城市桌面第四站，进题滑动后画布节点一直不回，切前台仍能退题', async t => {
  const w = await route('cyber', true)
  const before = component.before
  t.after(() => { component.before = before; w.close() })
  let pending = 0
  // 挂真实题壳和 onDead。只扣住第四站题组件查画布节点的返回。
  component.before = (name, c) => {
    if (!/^q-(?!shell)/.test(name)) return
    const make = c.createSelectorQuery
    c.createSelectorQuery = () => {
      const q = make(), fields = q.fields, exec = q.exec
      let canvas = false
      q.fields = (o, f) => { if (o?.node) canvas = true; return fields(o, f) }
      q.exec = f => { if (canvas) pending++; else exec(f) }
      return q
    }
  }
  w.tapCard()
  await w.until(() => w.page._quizNow?.sent, '发题')
  w.box.swipe(-100)
  await w.until(() => pending > 0, '请求画布')
  w.hide()
  w.show()
  await w.until(() => w.old() || w.shell?._kid()?.data.plain, '切到可操作的面板')
  if (w.old()) w.page.closePlayKit()
  else w.shell.onClose()
  await w.until(() => !w.page._quizNow && w.scene === 'story' && !w.page.data.advancedPlay.show && !w.shell?.data.on, '退回正文并完成题壳退场')
  assert.deepEqual([...w.done], [1, 2, 3])
  await w.check()
})
