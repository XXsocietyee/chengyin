'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { root, looks, css, open } = require('./browser')
const { createEnv } = require('../pet/lib/host')
const { contrast } = require('../../../pages/playrun/skins')

function estimate(t, look) {
  const env = createEnv({ root })
  const kit = { type: 'estimate', title: '估一估', min: 0, max: 100 }
  const shell = env.make('pages/playkit/components/playkit/index', { show: true, modern: true, reduced: true, dice: true, kit, hintOn: true })
  t.after(() => shell.destroy())
  const c = [...shell.kids.values()].find(x => x.tag === 'cy-playkit-estimate')
  c.props({ art: 'crafted ' + look + ' still' })
  const find = name => c.find(n => n.at.bindtap === name)[0]
  return { find, move: () => c.tap(find('onNudge')) }
}

// 从真实 WXML 取状态和类名。量字色时保留组件自己的导入顺序和覆盖规则。
async function render(p, look, node, parent) {
  const w = p.viewportSize().width
  await p.setContent('<style>body{margin:0;--cy-type-body:16px}' + css(root + '/pages/playkit/components/playkit-estimate/index.wxss', w) +
    '</style><div class="crafted es gk still ' + look + '"><div class="' + parent + '"><div id="hit" class="' + node.at.class + '">' + node.at['aria-label'] + '</div></div></div>')
  return p.locator('#hit').evaluate(n => {
    const s = getComputedStyle(n), r = n.getBoundingClientRect()
    const hex = c => '#' + c.match(/\d+/g).map(x => Number(x).toString(16).padStart(2, '0')).join('')
    return { w: r.width, h: r.height, ink: hex(s.color), fill: hex(s.backgroundColor), opacity: s.opacity }
  })
}

test('八种玩法共用的确认按钮，点加减前后读屏状态和实际对比度一致', async t => {
  const p = await open(t), bad = []
  for (const look of looks) {
    const { find, move } = estimate(t, look)
    for (const disabled of [true, false]) {
      if (!disabled) move()
      const n = find('onSubmit')
      assert.equal(n.at['aria-label'], '确认')
      assert.equal(n.at['aria-disabled'], disabled)
      const q = await render(p, look, n, 'acts')
      assert.equal(q.opacity, '1')
      assert.ok(q.h >= 44 && q.w >= 44)
      // 纸本亮态是业主定过的红底白字（4.2），按粗体大字 3 比 1 核，不改颜色
      if (contrast(q.ink, q.fill) < (look === 'paper' && !disabled ? 3 : 4.5)) bad.push({ look, disabled, ...q })
    }
  }
  assert.deepEqual(bad, [])
})
test('小屏要个提示也能点满 44px', async t => {
  const p = await open(t)
  const { find } = estimate(t, 'stardust')
  const q = await render(p, 'stardust', find('onHint'), '')
  assert.ok(q.h >= 44 && q.w >= 44, JSON.stringify(q))
})
