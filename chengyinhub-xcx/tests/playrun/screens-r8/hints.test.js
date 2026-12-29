'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { root, css } = require('../access-1228/browser')
const { looks, open, screens } = require('./layout')
const { createEnv } = require('../pet/lib/host')

for (const type of ['qa', 'hangman']) test(type + ' 的提示入口至少 44px，点后触发提示或展开作者说明', async t => {
  const p = await open(t), bad = []
  const path = 'pages/playkit/components/playkit-' + type + '/index'
  const kit = type === 'qa' ? { mode: 'type' } : { inputMode: 'keyboard', slots: [{ kind: 'BLANK' }], howto: '按顺序填写' }
  for (const look of looks) {
    const shell = createEnv({ root }).make('pages/playkit/components/playkit/index', {
      kit: { ...kit, type, title: '填入文字' }, show: true, modern: true, hintOn: true
    })
    t.after(() => shell.destroy())
    const c = [...shell.kids.values()].find(x => x.tag === 'cy-playkit-' + type)
    c.props({ art: 'crafted ' + look + ' still' })
    const find = () => c.find(n => n.at.bindtap === (type === 'qa' ? 'onHint' : 'onToggleHowto'))[0]
    const n = find()
    assert.equal(n.at['aria-role'], 'button')
    for (const [width, height, scale] of screens) {
      await p.setViewportSize({ width, height })
      const style = css(root + '/' + path + '.wxss', width)
      const host = type === 'qa' ? 'qa' : 'hm hm--keys'
      await p.setContent('<style>*{animation:none!important;transition:none!important}body{--cy-type-body:' + 16 * scale + 'px}' + style +
        '</style><div class="crafted ' + look + ' ' + host + '"><div id="target" class="' + n.at.class + '">' +
        (n.at['aria-label'] || '填入文字') + '</div></div>')
      const r = await p.locator('#target').boundingBox()
      if (Math.min(r.width, r.height) < 44 || r.x < 0 || r.x + r.width > width) bad.push([width, look, r])
    }
    c.tap(n)
    if (type === 'qa') assert.equal(c.events.filter(e => e.n === 'hint').length, 1)
    else assert.ok(c.find(x => x.at.class?.includes('hm__how-body')).length)
  }
  assert.deepEqual(bad.slice(0, 2), [])
})
