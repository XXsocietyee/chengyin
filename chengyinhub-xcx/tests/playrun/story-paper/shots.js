'use strict'
// 出图。node shots.js 出图目录 [网页那边拍好的目录]。五色停住、四套出字拼条、Skyline 两头盖字的样子（照 story-veil/model.js 摆的，不是真机）。
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright'), K = require('./page.js')
const V = require(path.join(K.X, 'pages/playrun/components/story-veil/model.js')), OUT = process.argv[2]
const LOOKS = [['paper', 'yellow'], ['stardust', 'default'], ['survival', 'default'], ['cyber', 'default']], AT = [150, 500, 1000, 1700, 2600, 6500]
;(async () => {
  const br = await chromium.launch(), kept = {}, all = K.PALS.map((p) => ['paper', p]).concat(LOOKS.slice(1))
  for (let i = 0; i < all.length; i += 3) await Promise.all(all.slice(i, i + 3).map(async (q) => { kept[q.join('-')] = await K.data(...q) }))
  await Promise.all(K.PALS.map(async (pal) => {
    const d = kept['paper-' + pal], p = await K.sheet(br, {}); await K.put(p, K.papered(K.settled(d))); await K.roll(p, 120); await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, 'm-' + pal + '.png') })
    if (pal !== 'yellow') return p.context().close()
    const q = K.papered(K.settled(d)).paper, e = { top: 150, bottom: 74 }, b = V.bands(e, 844, V.PAPER)
    await p.evaluate(([b, q]) => { const s = document.querySelector('.chfull__scroll'), v = document.createElement('div'); s.style.webkitMaskImage = s.style.maskImage = 'none'; v.style.cssText = 'position:absolute;inset:0;overflow:hidden;z-index:3'; v.innerHTML = b.map((k) => `<div style="position:absolute;left:0;right:0;overflow:hidden;top:${k.y}px;height:${k.h}px;opacity:${k.o};background:${q.tone}">${`<div style="position:absolute;left:-8px;right:-8px;top:${-8 - k.y}px;transform:translateY(-120px)">${q.list.map(() => `<img src="${q.src}" style="display:block;width:100%;height:${q.roll}px">`).join('')}</div>`}</div>`).join(''); document.querySelector('.chfull__stage').appendChild(v) }, [b, q])
    await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, 'sky-yellow.png') }); await p.context().close()
  }))
  await Promise.all(LOOKS.map(async ([look, pal]) => {
    const d = kept[look + '-' + pal], p = await K.sheet(br, {}); await K.put(p, look === 'paper' ? K.papered(K.wet(d)) : K.wet(d)); await K.roll(p, 60)
    const [t, h] = await p.evaluate(() => { const r = document.querySelector('.is-ink').getBoundingClientRect(); return [r.top, r.height] })
    for (const [i, ms] of AT.entries()) { await K.at(p, ms); await p.screenshot({ path: path.join(OUT, `mf-${look}-${pal}-${i}.png`), clip: { x: 0, y: t - 10, width: 390, height: h + 20 } }) }
    await p.context().close()
  }))
  await br.close(); process.exit()
})()
