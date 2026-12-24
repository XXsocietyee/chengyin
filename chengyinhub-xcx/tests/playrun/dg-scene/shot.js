// 宠物模式站在场景图上，整屏截图。node tests/playrun/dg-scene/shot.js <输出目录> <清单.json>
// 清单一条一张：{ out, look, pal, pet, scene: '远', at, w, h, scale, net: 'ok' | 'off', reduced, comp }；XCX=<另一份 chengyinhub-xcx> 拍改之前的；PETS=<宠物切图目录，里面是 peng/idle.webp>
const fs = require('fs'), path = require('path'), X = process.env.XCX || path.join(__dirname, '../../..'), HERE = path.join(__dirname, '../../../..')
const { buildPage } = require(path.join(__dirname, '../../../scripts/dice-shot/page.js')), { SITE, launch, openPage } = require(path.join(__dirname, '../../../scripts/dice-shot/browser.js')), PETS = process.env.PETS || ''
const send = (r, f) => (fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }) : r.abort())
;(async () => {
  const [out, file] = process.argv.slice(2), list = JSON.parse(fs.readFileSync(file, 'utf8')), made = {}, b = await launch(); fs.mkdirSync(out, { recursive: true }); let bad = 0
  const one = async () => { for (let q = list.shift(); q; q = list.shift()) {
    const w = q.w || 390, h = q.h || 867, S = q.scene || '远', dir = path.join(X, 'pages/playrun/components', q.comp || 'run-pet-mode'), html = (made[dir] = made[dir] || buildPage(dir, true)).html.replace(/make\(\{ base: '' \}\)/g, 'make(undefined)')
    const { page, errors, lost, close } = await openPage(b, { w, h, scale: q.scale || 2, mounts: { '/page.html': html, '/fs': '/' } })
    await page.route(/finale-scene\/v1\//, (r) => (q.net === 'off' ? r.abort() : send(r, path.join(HERE, 'artifacts-wire/upload', path.basename(new URL(r.request().url()).pathname)))))
    await page.route(/\/pets5-1\//, (r) => { const [pet, f] = new URL(r.request().url()).pathname.split('/').slice(-2); return PETS && /@stage/.test(f) ? send(r, path.join(PETS, pet, f.split('@')[0] + '.webp')) : r.abort() })
    await page.route(/\/ground-1\//, (r) => send(r, path.join(HERE, 'tools/run-assets/pet-props', new URL(r.request().url()).pathname.split('/').slice(-2).join('/'))))
    try {
      await page.goto(SITE + '/page.html'); const at = [].concat(q.at || 3600)
      await page.evaluate((o) => { return window.SHOT.open(o) }, { scene: S, look: q.look, pal: q.pal || 'default', pet: q.pet || 'peng', reduced: !!q.reduced, force: ['pet'], w, h })
      if (q.steps) for (const s of q.steps) await page.evaluate((k) => window.SHOT.live.step(k), s)
      for (const t of at) { await page.evaluate((k) => window.SHOT.to(k), t); await page.waitForTimeout(700); await page.evaluate((k) => window.SHOT.to(k), t + 1200); await page.waitForTimeout(80); await page.locator('#phone').screenshot({ path: path.join(out, q.out + (at.length > 1 ? '-' + t : '') + '.png') }) }
    } catch (e) { bad += 1; console.log(q.out, e.message.slice(0, 500)) }
    if (errors.length) { bad += 1; console.log(q.out, [...new Set(errors)].slice(0, 3).join('\n').slice(0, 600)) }
    if (process.env.LOG) console.log(q.out, [...lost].join('\n').slice(0, 1500))
    await close()
  } }
  await Promise.all([one(), one()]); await b.close(); if (bad) process.exitCode = 1
})()
