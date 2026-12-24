// 掷骰那一屏的整屏截图，场景图用 artifacts-wire/upload 里的。node artifacts-wire/tools/shot.js <输出目录> <清单.json>
// 清单一条一张：{ out, look, pal, scene: '开局', at: 1600, w, h, scale, net: 'ok' | 'off' | 毫秒（晚到多久，真时间）, pet, reduced }
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '../..'), X = path.join(R, 'chengyinhub-xcx')
const { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js')), { SITE, launch, openPage } = require(path.join(X, 'scripts/dice-shot/browser.js'))
;(async () => {
  const [out, file] = process.argv.slice(2), list = JSON.parse(fs.readFileSync(file, 'utf8')), pages = {}, b = await launch(); fs.mkdirSync(out, { recursive: true }); let bad = 0
  const one = async () => { for (let q = list.shift(); q; q = list.shift()) {
    const t0 = Date.now(), dir = path.join(X, 'pages/playrun/components', q.comp || 'run-duel'), made = pages[dir] || (pages[dir] = buildPage(dir, true)), w = q.w || 390, h = q.h || 844
    const { page, errors, close } = await openPage(b, { w, h, scale: q.scale || 2, mounts: { '/page.html': made.html.replace('const reply = (run, a) => desk.act(', 'const reply = (run, a) => (desk || (desk = createServer(CASES[window.CASE]))).act('),   // 演到一半假服务器不见了，照这一场补一台
      '/fs': '/' } })
    const PET = process.env.PETS || ''
    await page.route(/finale-scene\/v1\//, async (r) => { if (q.net === 'off') return r.abort(); const f = path.join(process.env.UP || path.join(R, 'artifacts-wire/upload'), path.basename(new URL(r.request().url()).pathname)); return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }) : r.abort() })
    if (PET) await page.route(/pets5-/, (r) => { const f = path.join(PET, new URL(r.request().url()).pathname.split('/').slice(-3).join('-')); return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }) : r.abort() })
    page.on('console', (m) => process.env.LOG && console.log(q.out, m.text().slice(0, 300)))
    await page.goto(SITE + '/page.html')
    // 故事页在底下：q.under 垫压暗的那一张，和 story/backdrop.js 铺的位置一样
    const P = require(path.join(X, 'pages/playrun/components/scene-pic/scene.js')), under = q.under && P.setOf(q.look, q.pal) && await P.story(q.look, q.pal || 'default')
    if (under) await page.addStyleTag({ content: `#phone{background-image:url(${under}) !important;background-repeat:no-repeat !important;${P.cover(w, h, 0).split(";").map((c) => c + " !important").join(";")}}` })
    if (q.pink) await page.addStyleTag({ content: '#phone{background:#ff00ff !important}' })   // 底下垫洋红：透出来就看得见
    const S = q.scene || '开局', at = [].concat(q.at || 1800)
    await page.evaluate((s) => { window.CASE = s }, S)
    const info = await page.evaluate((s) => window.SHOT.info(s), S)   // 要在打开以前问，它会把场景重摆一遍
    try {
      await page.evaluate((o) => window.SHOT.open(o), { scene: S, look: q.look, pal: q.pal || 'default', pet: q.pet || 'peng', reduced: !!q.reduced, force: ['pet'], w, h })
      const snap = (n) => page.locator('#phone').screenshot({ path: path.join(out, q.out + (n ? '-' + n : '') + '.png') })
      if (q.steps) { for (let i = 0; i < info.steps.length; i += 1) { const s = info.steps[i]; if (s.shot) await snap(s.shot); else await page.evaluate((k) => window.SHOT.step(k), i) } } else for (const t of at) { await page.evaluate((k) => window.SHOT.to(k), t); await page.waitForTimeout(60); await snap(at.length > 1 ? t : '') }
    } catch (e) { bad += 1; console.log(q.out, e.message.slice(0, 500)) }
    if (errors.length) { bad += 1; console.log(q.out, [...new Set(errors)].slice(0, 3).join('\n').slice(0, 600)) }
    console.log(q.out, Date.now() - t0, 'ms'); await close()
  } }
  await Promise.all([one(), one(), one()]); await b.close(); if (bad) process.exitCode = 1
})()
