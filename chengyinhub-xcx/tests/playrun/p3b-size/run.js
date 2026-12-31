'use strict'
// 在仓库根运行 node chengyinhub-xcx/tests/playrun/p3b-size/run.js survival|cyber story|quiz320|quiz366|quiz430|book|play320|play366|play430
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { buildPage } = require('../../../scripts/dice-shot/page')
const { openPage, SITE } = require('../../../scripts/dice-shot/browser')
const { css, root } = require('../access-1228/browser')
const draw = require('../story-page/film-draw')
const passport = require('../passport-full/all/kit')
const [, , look, part] = process.argv
const failures = [], out = 'p3b-out'
const screens = [[320, 568], [366, 814], [430, 932]]
const components = path.resolve(__dirname, '../../../pages/playrun/components')
fs.mkdirSync(out, { recursive: true })
assert.ok(['survival', 'cyber'].includes(look) && ['book', ...screens.map(([w]) => 'quiz' + w), 'story', ...screens.map(([w]) => 'play' + w)].includes(part))
async function check(label, run) {
  try { await run() } catch (e) {
    console.error(label, e)
    failures.push([label, e.message])
  }
}

// 安全区由小程序 API 和 WXSS 共同提供。黑色刘海、手势条只用于对照截图。
async function shot(page, name, required, controls = required) {
  const { width, height } = page.viewportSize()
  const problems = await page.evaluate(({ required, controls, name }) => {
    document.getElementById('hardware')?.remove()
    const mask = document.createElement('aside')
    mask.id = 'hardware'
    mask.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none'
    mask.innerHTML = '<div style="margin:auto;background:black;width:128px;height:32px;border-radius:0 0 18px 18px"></div><div style="position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:126px;height:5px;background:black;border-radius:5px;box-shadow:0 0 1px white"></div>'
    document.body.appendChild(mask)
    const bad = []
    const visible = e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0
    if (![...document.querySelectorAll(required)].some(visible)) bad.push('没有显示 ' + required)
    if (controls) for (const e of document.querySelectorAll(controls)) {
      if (!visible(e)) continue
      const b = e.getBoundingClientRect()
      if (b.left < 0 || b.right > innerWidth || b.top < 47 || b.bottom > innerHeight - 34)
        bad.push([e.className, b.toJSON(), e.style.cssText, e.parentNode.style.cssText])
    }
    const rect = sel => document.querySelector(sel).getBoundingClientRect()
    const avoid = (a, b) => {
      if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
        bad.push(['遮挡', a.top, a.bottom, b.top, b.bottom])
    }
    if (name === 'station' || name === 'done') {
      const title = document.querySelector('.dc-title')
      if (title.scrollHeight > title.clientHeight + 1 || title.scrollWidth > title.clientWidth + 1) bad.push(['站名截断', title.scrollHeight, title.clientHeight])
    }
    if (name === 'items' && document.querySelector('.sh--cyber')) {
      const sheet = getComputedStyle(document.querySelector('.sh--cyber'))
      if (sheet.boxShadow.includes('inset') || !sheet.backgroundImage.includes('linear-gradient')) bad.push('背包硬线')
    }
    if (name === 'notice') {
      avoid(rect('.notice'), rect('.chh__t'))
      if (getComputedStyle(document.querySelector('.notice')).boxShadow.includes('inset')) bad.push('消息硬线')
    }
    if (name === 'wallet') avoid(rect('.wc__s'), rect('.wl-start'))
    if (name === 'horizontal') {
      const nodes = [...document.querySelectorAll('.cyt__node')].map(e => e.getBoundingClientRect())
      if (nodes.length !== 3 || !nodes.every((r, i) => r.top === nodes[0].top && (!i || r.left >= nodes[i-1].right))) bad.push('横向时间线')
    }
    if (name === 'agreement' && !document.querySelector('.agr-sheet__meta').innerText.includes('v2.2')) bad.push('注销版本')
    if (/^spell-(open|hint)$/.test(name)) {
      const stem = document.querySelector('.qs__q')
      if (stem.scrollHeight > stem.clientHeight + 1) bad.push(['拼字截字', stem.scrollHeight, stem.clientHeight])
    }
    if (/^choice-(open|hint|wrong)$/.test(name) && SHOT.live.s.data.kind === 'choice-dot') {
      const g = SHOT.live.kid().scene.g
      const top = Math.min(...g.live().map(q => { const [,y,r] = g.pos(q); return y - r }))
      if (top < g.top + g.lay.q.h) bad.push(['圆点盖题干', top, g.top + g.lay.q.h])
    }
    if (name.endsWith('-hint') && SHOT.live.s.data.area?.compact) {
      const hint = rect('.qs__say')
      avoid(hint, { ...SHOT.live.s.data.area, left: 0, right: innerWidth })
      avoid(hint, rect('.qs__go'))
    }
    if (name.endsWith('-wrong') || name.endsWith('-right')) {
      const s = SHOT.live.s.data, bubble = document.querySelector('.rp__say')
      if (bubble && visible(bubble)) {
        const r = rect('.rp__say')
        for (const e of document.querySelectorAll('.qs__go,.qs__hint,.qs__back')) if (visible(e)) avoid(r, e.getBoundingClientRect())
        if (name.endsWith('-wrong') && s.kind !== 'spell') avoid(r, { ...s.area, left: 0, right: innerWidth })
      }
      if (name === 'match-wrong') {
        const alpha = SHOT.live.kid().r.m.g.S.map(s => s.al)
        console.log('配对右栏', alpha)
        if (alpha.some(a => a < .8)) bad.push(['右栏过暗', alpha])
      }
    }
    return bad
  }, { required, controls, name })
  await page.screenshot({ path: out + '/' + width + '-' + name + '.png', scale: 'css' })
  if (problems.length) failures.push([width, height, name, problems])
}

async function component(browser, w, h, key, scene, label, required, controls, pet = 'peng', done) {
  const pack = key === 'run-map' ? require('./map').route() : buildPage(path.join(components, key))
  assert.deepEqual(pack.problems, [])
  let html = pack.html.replace('const tall = H >= 800;', 'const tall = true;')
  if (label === 'opening-low') {
    assert.ok(html.includes("model: 'dice-shot'"))
    html = html.replace("model: 'dice-shot'", "model: 'dice-shot', memorySize: 2800")
  }
  const view = await openPage(browser, { w, h, scale: 1, mounts: { '/page': html, '/fs': '/' } })
  try {
    const p = view.page
    if (key === 'run-pet') await require('./samples').samples(p, pet)
    await p.goto(SITE + '/page')
    let exhausted
    if (label === 'exhausted') {
      // 最后一次重掷消耗最后一点体力。接受仍未通过的结果，使用结局组件实际收到的遗憾版本。
      const demo = require(path.join(components, 'run-duel/demo'))
      const desk = demo.createServer({ kind: 'end', stat: { sta: 1 }, dice: [5, 6] })
      desk.act('roll', { at: 'end' })
      desk.act('reroll', { at: 'end', seq: 0 })
      const run = desk.act('accept', { at: 'end' })
      assert.deepEqual([run.stat.sta, run.phase, run.end.ok, run.end.final], [0, 'DONE', false, true])
      exhausted = { ...require(path.join(components, 'story-ending/demo')).states[scene].data, die: run.end }
    }
    await p.evaluate(async ({ exhausted, ...o }) => {
      await SHOT.open(o)
      if (exhausted) await SHOT.live.step({ props: { data: exhausted } })
      if (o.scene === 'route') await SHOT.to(2400)
      else if (o.scene === 'corner-long') {
        await SHOT.live.step({ props: { storyCard: true } })
        await SHOT.to(400)
        await SHOT.step(0)
        await SHOT.to(1500)
      } else if (o.scene === '开局') await SHOT.to(2300)
      else if (o.scene === '体力归零' || o.scene === '摇着' || o.scene.startsWith('end-')) {
        for (let i = 0; i < SHOT.steps.length; i++) {
          if (SHOT.steps[i].shot) break
          await SHOT.step(i)
        }
      } else {
        await SHOT.live.step({ props: { part: 'last' } })
        await SHOT.to(8000)
      }
    }, { exhausted, look, w, h, scene, pal: 'default', pet })
    if (key === 'run-pet') {
      assert.ok(done)
      const src = fs.readFileSync(out + '/' + w + '-done.png').toString('base64')
      const petData = await p.evaluate(() => document.querySelector('wx-host').inst.self.data)
      assert.ok(petData.line && petData.storyCard, '先让故事角宠开口，再验正文避让')
      const placement = require('../../../pages/playrun/components/run-pet/clearance').place(
        [done.rows], done.words, w, h, done.top, petData, 1, { inset: 34 })
      await p.evaluate(async ({ src, placement }) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + src
        await img.decode()
        document.querySelector('#phone').style.backgroundImage = 'url(' + img.src + ')'
        document.querySelector('wx-host').inst.self.setData(placement)
        await SHOT.run(32)
      }, { src, placement })
      if (placement.quiet) {
        assert.equal(await p.locator('.rp__say').count(), 0)
        required = '.rp__cv'
      } else {
        const b = await p.locator('.rp__say').boundingBox()
        assert.ok(b && !done.words.some(r => r.left < b.x + b.width && r.right > b.x && r.top < b.y + b.height && r.bottom > b.y))
      }
    }
    await shot(p, label, required, controls)
    if (key === 'run-pet') await require('./samples').checkPet(p, done.rect)
    if (key === 'run-map' || key === 'run-duel') console.log(w, label, await p.evaluate(() =>
      [...document.querySelectorAll('canvas')].map(c => [c.width, c.height, c.clientWidth, c.clientHeight])))
    if (key === 'story-ending') {
      assert.equal(await p.locator('.se__take').innerText(), '收下纪念')
      await p.evaluate(() => SHOT.live.step({ tap: '.se__take' }))
      await shot(p, 'take-' + label, '.se__take.is-down')
    }
    assert.deepEqual([...view.errors, ...await p.evaluate(() => SHOT.report().errors)], [])
  } finally { await view.close() }
}

async function play(browser, w, h) {
  for (const row of [
    ['run-duel', '开局', 'opening-low', '.dz', '.dz__quit'],
    ['run-duel', '开局', 'opening', '.dz', '.dz__quit'],
    ['run-duel', 'end-win', 'roll', '.dz', '.dz__quit'],
    ['run-ball', '体力归零', 'zero', '.rb', '.rb__btn'],
    ['run-ball', '摇着', 'ball', '.rb', '.rb__btn'],
    ['story-ending', '遗憾', 'exhausted', '.se__last.is-on', '.se__p,.se__take'],
    ...['圆满', '遗憾', '圆满幸运'].map((scene, i) => ['story-ending', scene, ['win', 'lose', 'lucky'][i], '.se__last.is-on', '.se__p,.se__take'])
  ]) await check([w, row[2]], () => component(browser, w, h, ...row))
}

async function book(k, w, h) {
  const { p, info } = await k.open({ look, size: [w, h], name: '全有', dpr: 1 })
  try {
    assert.equal(info.error, 0)
    assert.ok(info.n > 0)
    for (let i = 0; i < info.n; i++) await p.evaluate(i => fetchSheet(i), i)
    for (const [scene, ms] of [['pass', 5600], ['press', 1100], ['tally', 3420]]) {
      assert.equal(await p.evaluate(([key, time]) => {
        book.scene(key, time)
        gl.finish()
        return gl.getError()
      }, [scene, ms]), 0)
      await shot(p, scene, 'canvas', '')
      if (scene === 'tally' && look === 'survival') {
        const ink = await p.evaluate(() => {
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, bytes = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
          let dark = 0
          for (let y = Math.floor(h * .32); y < h * .55; y++)
            for (let x = Math.floor(w * .22); x < w * .76; x++)
              if (bytes[(y*w+x)*4] < 120) dark++
          return dark / (w*h)
        })
        console.log(w, '清点墨迹', ink)
        if (ink < .005) failures.push([w, '清点空白', ink])
        assert.equal(await p.evaluate(n => go(n + opened.tail.length + 1), info.n), 0)
        await shot(p, 'turn-end', 'canvas', '')
      }
    }
    await p.evaluate(async () => { await fetchSheet(0) })
    assert.equal(await p.evaluate(() => go(0)), 0)
    await shot(p, 'passport', 'canvas', '')
  } finally { await p.close() }
}

async function main() {
  let states
  if (part === 'story') {
    const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'p3b-'))
    const file = path.join(tmp, 'states.json')
    require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'states.js'), look, file])
    states = JSON.parse(fs.readFileSync(file))
  }
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const k = part === 'book' && await passport.launch()
  try {
    for (const [w, h] of screens) {
      if (part.startsWith('quiz') && part !== 'quiz' + w) continue
      if (part === 'quiz' + w) await check([w, 'quiz'], () => require('./questions').questions({ browser, w, h, look, shot, check }))
      else if (part === 'story') {
        let done
        await check([w, 'story'], async () => { done = await require('./story').story({ browser, look, w, h, shot, check, states }) })
        for (const pet of ['peng', 'mian', 'mashu', 'douya', 'gudu']) {
          await check([w, pet], () => component(browser, w, h, 'run-pet', 'corner-long', 'pet-' + pet, '.rp__say', '.rp__say,.rp__fold', pet, done))
        }
      } else if (part.startsWith('play')) {
        if (part === 'play' + w) await play(browser, w, h)
      }
      else {
        await check([w, 'route'], () => component(browser, w, h, 'run-map', 'route', 'route', '.rm.is-on .rm__cv', ''))
        await check([w, 'book'], () => book(k, w, h))
        if (look === 'cyber') for (const mode of ['horizontal', 'vertical', 'agreement']) {
          await check([w, mode], async () => {
            const file = mode === 'agreement' ? 'components/cy/agreement-sheet/index' : 'pages/club/components/cy/timeline/index'
            const nodes = ['申请已提交', '资料审核', '完成'].map((title, i) => ({ title, status: ['done','doing','todo'][i] }))
            const env = require('../pet/lib/host').createEnv({ root, size: { w, h } })
            const host = env.make(file, mode === 'agreement' ? { show: true, type: 'deregister' } : { nodes, mode })
            const p = await browser.newPage()
            try {
              await show(p, [w,h], file, host.self.data)
              if (mode !== 'agreement') await p.addStyleTag({ content: '#app{padding:60px 16px 34px}' })
              if (mode === 'agreement') await p.locator('.agr-sheet__meta').evaluate(e => e.scrollIntoView())
              await shot(p, mode, mode === 'agreement' ? '.agr-sheet__meta' : '.cyt__node', '')
            } finally { host.destroy(); await p.close() }
          })
        }
        await check([w, 'wallet'], async () => {
          const p = await browser.newPage()
          await show(p, [w, h, 1], 'subpackageMember/signup/index', { navTop: 51, walletState: 'ready', currentSwiperTicket: 0,
            ticketList: [{ wTitle: '最后一件失物', wSub: '练习场', wKey: 'demo', wGo: '开始游戏' }],
            currentTeam: { title: '一队', joinedCount: 2, maxMembers: 4 } }, 'wallet', look)
          await shot(p, 'wallet', '.wl-start', '.wl-start,.team-entry')
          await p.close()
        })
      }
    }
    if (part === 'play430' || part === 'book') {
      const row = part === 'book' ? ['run-map', 'route', 'route', '.rm.is-on .rm__cv', ''] : ['run-duel', '开局', 'opening', '.dz', '.dz__quit']
      if (part === 'play430') await check([440, 'opening-low'], () => component(browser, 440, 956, 'run-duel', '开局', 'opening-low', '.dz', '.dz__quit'))
      await check([440, row[2]], () => component(browser, 440, 956, ...row))
    }
    if (k) failures.push(...k.errs)
  } finally {
    if (k) await k.close()
    await browser.close()
    fs.writeFileSync(out + '/results.json', JSON.stringify(failures, null, 2))
  }
  assert.deepEqual(failures, [])
}
main().catch(e => { console.error(e); process.exitCode = 1 })

async function show(p, [w, h], file, data) {
  await p.setViewportSize({ width: w, height: h })
  const rows = draw.tree(root + '/' + file, data, n => n.tag === 'cy-scene-sheet' ? { data: {}, kids: {} } : null)
  const styles = ['style/tokens', 'style/lib', 'pages/play/look-tokens', file]
    .map(f => css(root + '/' + f + '.wxss', w)).join('\n')
    .replace(/\bpage\s*\{/g, 'body{').replaceAll('env(safe-area-inset-bottom)', '34px')
    .replaceAll('env(safe-area-inset-top)', '47px')
  await p.setContent('<style>body{margin:0}' + styles + '</style><div class="play look--' + look + '" id="app"></div>')
  await p.evaluate(draw.browser)
  await p.evaluate(rows => window.PATCH(rows, {}), rows)
}
