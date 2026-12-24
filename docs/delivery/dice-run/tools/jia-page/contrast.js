#!/usr/bin/env node
'use strict'
/* 恢复球：五颗空心、两颗大空心、左上角标题，和它们身后真实像素的对比。二十套配色都量，网页真故事页，量最差的那一点。
   node contrast.js --site <proto/run/site> [--look a,b] ；小程序的墨色、透明度、压暗和这里是同一组数 */
const fs = require('node:fs'), path = require('node:path')
const o = {}; for (let a = process.argv.slice(2), i = 0; i < a.length; i += 2) o[a[i].slice(2)] = a[i + 1]
const SHOT = path.join(__dirname, '../../../../../chengyinhub-xcx/scripts/dice-shot'), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js')), { PALS } = require('../../../../../chengyinhub-xcx/pages/playrun/core/look.js')
async function one(page, look, pal) {
  await page.evaluate(async ([l, p]) => { document.documentElement.classList.remove('k'); HEAL.stop(); RP.set(0, l, p); RP.go('snd'); await __vt.adv(2600, 60); document.querySelectorAll('.swal2-container').forEach((e) => e.remove()); Object.assign(ST(), { hp: 0, sta: 9, luck: 4 }); HEAL.open('hp'); await __vt.adv(700, 60); document.documentElement.classList.add('k'); await __vt.adv(32, 16); await __vt.paint() }, [look, pal])
  const b = await page.locator('#ph').boundingBox(), png = (await page.screenshot({ clip: b })).toString('base64')
  return page.evaluate(async (d) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode(); const c = document.createElement('canvas'); c.width = 390; c.height = 844; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 390, 844)
    const q = document.createElement('canvas').getContext('2d'), rgb = (s) => { q.fillStyle = s; q.fillRect(0, 0, 1, 1); return [...q.getImageData(0, 0, 1, 1).data].slice(0, 3) }, ink = rgb(getComputedStyle(document.querySelector('.bb__r i.off')).color), tit = rgb(getComputedStyle(document.querySelector('.dz-back .tophd__t')).color)
    const L = (c) => { const v = c.map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] }, con = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
    const worst = (x, y, w, h, col, a, dim = 0) => { const D = g.getImageData(x, y, w, h).data, all = []; for (let i = 0; i < D.length; i += 4) { const p = [D[i], D[i + 1], D[i + 2]].map((v, j) => v + ([8, 14, 24][j] - v) * dim); all.push(con(col.map((v, j) => v * a + p[j] * (1 - a)), p)) } all.sort((m, n) => m - n); return +all[Math.floor(all.length * .02)].toFixed(1) }
    const pad = ph().dataset.look === 'survival' && !ph().classList.contains('light-sb') ? .34 : 0   // 末世的大空心自己垫一圈暗
    return { 五颗空心: worst(105, 128, 180, 24, ink, .86), 大空心: Math.min(worst(60, 260, 130, 100, ink, 1, pad), worst(215, 400, 130, 110, ink, 1, pad)), 标题: worst(64, 62, 160, 24, tit, 1) }
  }, png)
}
;(async () => {
  const b = await launch(), rows = {}, t0 = Date.now()
  try { await Promise.all((o.look || 'stardust,paper,survival,cyber').split(',').map(async (look) => {
    const { page, close } = await openPage(b, { w: 1440, h: 1000, scale: 1, mounts: { '/': path.resolve(o.site) } })
    await page.addInitScript(() => { const all = document.getAnimations.bind(document); document.getAnimations = () => all().filter((x) => !x.timeline || x.timeline instanceof DocumentTimeline) }); await page.addInitScript(`${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);`)
    await page.goto(`${SITE}/index.html`); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 20000 })
    await page.evaluate(async () => { const s = document.createElement('style'); s.textContent = '.k .bb__c,.k .bb__r,.k .bb__p,.k .tophd{display:none!important}'; document.head.append(s); while (GAMES.length < 5) GAMES.push(GAMES[0]); await __vt.adv(64, 32) })
    for (const pal of PALS) try { rows[look + '/' + pal] = await one(page, look, pal) } catch (e) { rows[look + '/' + pal] = { 没量成: e.message.split('\n')[0] } }
    await close()
  })) } finally { await b.close() }
  console.log('| 主题 | 配色 | 五颗空心 | 大空心 | 标题 |\n|---|---|---|---|---|'); Object.keys(rows).sort().forEach((k) => { const r = rows[k]; console.log(`| ${k.replace('/', ' | ')} | ${r.没量成 || [r.五颗空心, r.大空心, r.标题].join(' | ')} |`) }); console.log('用时', Date.now() - t0)
})()
