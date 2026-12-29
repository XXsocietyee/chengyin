'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { root, looks, css, open } = require('./browser')
const { createEnv } = require('../pet/lib/host')
const draw = require('../story-page/film-draw')
const { chapterPickActs } = require('../../../pages/play/utils/play-stage-pops')
const { protoChar } = require('../../../subpackagePass/play/utils/play-hud-overlays-acts')

const pop = 'components/proto-pop/index'
const bag = 'pages/playkit/components/proto-bag/index'
const mount = (file, data) => draw.tree(root + '/' + file, data, n => n.tag === 'proto-sheet' ? { data: {}, kids: {} } : null)
function find(rows, name) {
  for (const row of rows) {
    if (!Array.isArray(row)) continue
    if (row[2]?.class?.split(' ').includes(name)) return row
    const child = find(row[3] || [], name)
    if (child) return child
  }
}

async function render(p, look, name, rows, files) {
  const styles = ['pages/play/look-tokens', ...files].map(f => css(root + '/' + f + '.wxss', 320)).join('\n')
  await p.setContent('<style>body{margin:0;background:#141418}.pp__sv{overflow:auto}' + styles +
    '</style><div class="play look--' + look + ' look-dice look-palette--default" id="app"></div>')
  await p.evaluate(draw.browser)
  await p.evaluate(r => window.PATCH(r, 0), rows)
  await p.evaluate(() => {
    const sizes = Array.from(document.querySelectorAll('#app *'), n => [n, parseFloat(getComputedStyle(n).fontSize)])
    for (const [n, size] of sizes) n.style.fontSize = size * 1.3 + 'px'
  })
  if (process.env.ACCESS_SHOTS) await p.screenshot({ path: process.env.ACCESS_SHOTS + '/' + name + '-' + look + '.png' })
}

for (const list of [true, false]) test(list ? '章节列表长标题可换行，状态与按钮不挤压' : '角色卡两项操作完整，关闭与操作至少 44px', async t => {
  const page = await open(t)
  await page.route('https://**', r => r.abort())
  const issues = []
  for (const look of looks) {
    const view = protoChar({ attributes: ['生命', '体力', '幸运'].map(label => ({ label, value: 3, max: 5, percent: 60 })) }, { total: 15 })
    const acts = list ? chapterPickActs([{ title: '一段很长很长需要换行才能完整读到的章节标题' }, { title: '第二章' }, {}], ['completed', '', 'locked'], 1)
      : [{ text: '打开背包', ghost: true }, { text: '好的' }]
    const env = createEnv({ root })
    const c = env.make(pop, { show: true, look: 'look--' + look + ' look-dice', list, acts,
      title: list ? '跳到哪一章？' : view.title, kicker: list ? '切换章节' : '我的状态', closable: true, reducedMotion: true })
    const rows = mount(pop, { ...c.self.data, _in: true })
    c.destroy()
    if (!list) {
      const card = mount('pages/play/play-overlays', { charOv: { state: 'ok', view: { pop: view } } })
      find(rows, 'pp')[3].splice(-1, 0, find(card, 'ccp'))
    }
    await render(page, look, list ? 'chapters' : 'role', rows, ['pages/play/index', pop])
    const errors = await page.evaluate(count => {
      const errors = [], buttons = [...document.querySelectorAll('.pp__go')]
      if (buttons.length !== count) errors.push('数量')
      const close = getComputedStyle(document.querySelector('.pp__x'), '::after')
      if (Math.min(parseFloat(close.width), parseFloat(close.height)) < 44) errors.push('关闭')
      for (const b of buttons) {
        const r = b.getBoundingClientRect(), label = b.querySelector('.pp__go-t')
        if (r.height < 44 || r.width < 44 || r.bottom > innerHeight) errors.push('按钮 ' + r.height)
        if (label.scrollWidth > label.clientWidth + 1 || label.offsetHeight > r.height) errors.push('文字截断')
        if (b.matches('.is-off') && +getComputedStyle(b).opacity < 1) errors.push('锁定文字随底色淡出')
      }
      return errors
    }, acts.length)
    if (errors.length) issues.push([look, ...errors])
  }
  assert.deepEqual(issues, [])
})

test('掷骰背包关闭和页签热区至少 44px，页签不相交', async t => {
  const page = await open(t)
  const issues = []
  for (const look of looks) {
    const rows = mount(bag, { sheetOn: true, reducedMotion: true, diceCls: ' is-dice look-dice pb--' + look,
      tabs: ['物品', '线索', '任务', '收藏'].map(label => ({ label, key: label })), tabIndex: 1 })
    await render(page, look, 'tabs', [find(rows, 'pb')], [bag])
    const sizes = await page.evaluate(() => {
      const close = getComputedStyle(document.querySelector('.pb-x'), '::before')
      const tabs = [...document.querySelectorAll('.pb-tab')].map(n => n.getBoundingClientRect())
      return [parseFloat(close.width), parseFloat(close.height), ...tabs.map((r, i) => Math.min(r.height, r.width, (tabs[i+1]?.left ?? innerWidth) - r.left))]
    })
    if (sizes.length !== 6 || !sizes.every(v => v >= 44)) issues.push([look, ...sizes])
  }
  assert.deepEqual(issues, [])
})
