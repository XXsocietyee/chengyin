#!/usr/bin/env node
'use strict'
/* 二十种配色，网页的分点算亮纸还是暗纸（data-tone），和 run-points/engine/dress.js 的表对。node tone.js --site <proto/run/site> */
const path = require('node:path'), fs = require('node:fs'), X = path.join(__dirname, '../../../../../chengyinhub-xcx'), S = path.join(X, 'scripts/dice-shot')
const { SITE, launch, openPage } = require(path.join(S, 'browser.js')), { LOOKS, PALS } = require(path.join(X, 'pages/playrun/core/look.js')), { LIGHT } = require(path.join(X, 'pages/playrun/components/run-points/engine/dress.js')), site = path.resolve(process.argv[process.argv.indexOf('--site') + 1])
;(async () => {
  const b = await launch(); let bad = 0
  await Promise.all(LOOKS.map(async (look) => {
    const { page, close } = await openPage(b, { w: 1440, h: 1000, scale: 1, mounts: { '/': site } })
    await page.addInitScript(`${fs.readFileSync(path.join(S, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);`); await page.addInitScript(require('./gl.js')); await page.addInitScript(() => { window.__mute = true })
    await page.goto(`${SITE}/index.html`); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 30000 })
    for (const pal of PALS) { const t = await page.evaluate(async ([l, p]) => { while (GAMES.length < 5) GAMES.push(GAMES[0]); await __vt.adv(64, 32); RP.set(0, l, p); RP.go('start', '14'); for (let i = 0; i < 100; i++) { await __vt.adv(32, 32); const e = document.querySelector('.dz__pm'); if (e && e.dataset.tone) return e.dataset.tone } return '没量到' }, [look, pal]); const mine = LIGHT[look].includes(pal) ? 'light' : 'dark'; if (t !== mine) bad++; console.log(look, pal, t, t === mine ? '' : '← 小程序写的是 ' + mine) }
    await close()
  })); await b.close(); process.exitCode = bad ? 1 : 0
})()
