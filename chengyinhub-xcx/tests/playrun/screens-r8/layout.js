'use strict'
const { root, css, looks, open } = require('../access-1228/browser')
const draw = require('../story-page/film-draw')
const screens = [[320, 568, 1], [430, 932, 1], [440, 956, 1], [320, 568, 1.3]]

async function show(p, [width, height, scale], file, data, label, look = 'paper', styles = file) {
  await p.setViewportSize({ width, height })
  const rows = draw.tree(root + '/' + file, data, n => n.tag === 'proto-sheet' ? { data: {}, kids: {} } : null)
  if (file.endsWith('/proto-bag/index')) {
    const [host] = draw.tree(root + '/pages/play/theme-backpack', { chapterFull: true, kitReady: true, carol: data.carol }, () => null)
    const children = rows.splice(0)
    rows.push(['host', 'div', host[2], children])
  }
  const style = ['style/tokens', 'style/lib', 'pages/play/look-tokens', ...(file.endsWith('/proto-bag/index') ? ['pages/play/theme-backpack'] : []), styles].map(f => css(root + '/' + f + '.wxss', width)).join('\n')
  await p.setContent('<style>body{margin:0;background:#202020}'+ style.replace(/\bpage\s*\{/g, 'body{').replaceAll('env(safe-area-inset-bottom)', width >= 430 ? '34px' : '0px') +
    '</style><div class="play look--' + look + '" id="app"></div>')
  await p.evaluate(draw.browser)
  await p.evaluate(({ rows, scale }) => {
    window.PATCH(rows, {})
    if (scale > 1) {
      const sizes = Array.from(document.querySelectorAll('#app *'), n => [n, parseFloat(getComputedStyle(n).fontSize)])
      for (const [n, v] of sizes) n.style.fontSize = v * scale + 'px'
    }
  }, { rows, scale })
  if (process.env.R8_SHOTS) await p.screenshot({ path: process.env.R8_SHOTS + '/' + label + '-' + look + '-' + width + '-' + scale + '.png' })
}

async function targets(p, selector) {
  return p.locator(selector).evaluateAll(nodes => nodes.map(n => {
    const { x, y, width, height, right, bottom } = n.getBoundingClientRect()
    const center = document.elementFromPoint(x + width / 2, y + height / 2)
    return { name: n.className, x, y, width, height, right, bottom, hit: n.contains(center),
      overflow: n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1 }
  }))
}

module.exports = { looks, open, screens, show, targets }
