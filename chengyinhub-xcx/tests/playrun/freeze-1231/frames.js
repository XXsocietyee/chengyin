'use strict'
// 将快钟隔离在子进程，Playwright 使用墙钟。保留页面自己的点击命中规则。
const { route, sleep, scroll } = require('./route')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const assert = require('node:assert/strict')

function frame(w, width) {
  const file = require.resolve('../story-page/film-draw')
  const source = fs.readFileSync(file, 'utf8').replace('v * 390 / 750', 'v * width / 750')
  const m = {}
  new Function('require', 'module', '__dirname', 'width', source)(createRequire(file), m, require('node:path').dirname(file), width)
  const draw = m.exports, layout = draw.load(draw.PLAY)
  Object.assign(layout.tpl, draw.load(require.resolve('../../../pages/play/dice-card.wxml')).tpl)
  // 透传 story-stop 的默认插槽。站卡图片来自浏览器中的 station-picture.render。
  delete layout.using['story-stop']
  const d = w.page.data, n = d.dice.cards[9004]
  assert.ok(n.place && n.goMap && !d.storyMap && scroll(d))
  const copy = { ...d, dice: { ...d.dice, cards: { ...d.dice.cards,
    9004: { ...n, picture: { src: 'station.png', narrow: width === 320 } } } } }
  const tree = draw.tree(draw.PLAY, copy, el => el.tag === 'run-stage' ? w.stage.c : null)
  const stage = layout.using['run-stage']
  const css = draw.BASE.replace('#app *{pointer-events:auto!important}', '') + draw.style([stage, draw.load(stage).using['run-pet']])
  return { width, tree, css, patch: String(draw.browser) }
}

async function capture(look, desk, width) {
  const w = await route(look, desk, width)
  try {
    const story = frame(w, width)
    w.tapCard()
    w.box.swipe(-150)
    await w.until(() => w.ph === 'play' && w.page._quizNow?.up && w.shell.data.data.hintOn, '第四站')
    const { data, modern, pet, pal, run } = w.shell.data
    const props = JSON.parse(JSON.stringify({ data, modern, pet, pal, run, look, show: true, reduced: false }))
    w.shell.onClose()
    await w.until(() => w.scene === 'story' && !w.page._quizNow, '第四站收题')
    await sleep(100)
    await w.check()
    return { props, story }
  } finally { w.close() }
}
capture(process.argv[2], process.argv[3] === 'desk', Number(process.argv[4])).then(result => process.stdout.write(JSON.stringify(result)))
