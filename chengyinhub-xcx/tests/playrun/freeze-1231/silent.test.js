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
  // 第四站由之前留下的题壳查共享画布，独立画布仍由题组件查。
  const hold = c => {
    const make = c.createSelectorQuery
    c.createSelectorQuery = () => {
      const q = make(), fields = q.fields, exec = q.exec
      let canvas = false
      q.fields = (o, f) => { if (o?.node) canvas = true; return fields(o, f) }
      q.exec = f => { if (canvas) pending++; else exec(f) }
      return q
    }
  }
  const shell = w.stage.c.kids['q-shell']
  if (shell) {
    // 前三站用无画布夹具，第四站恢复真实的超时回退。
    shell.onDead = component(shell.tag.file).onDead
    hold(shell)
  }
  component.before = (name, c) => { if (name.startsWith('q-')) hold(c) }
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
