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
  const problems = await page.evaluate(({ required, controls }) => {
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
    return bad
  }, { required, controls })
  await page.screenshot({ path: out + '/' + width + '-' + name + '.png', scale: 'css' })
  if (problems.length) failures.push([width, height, name, problems])
}

async function component(browser, w, h, key, scene, label, required, controls, pet = 'peng') {
  const pack = key === 'run-map' ? require('./map').route() : buildPage(path.join(components, key))
  assert.deepEqual(pack.problems, [])
  const html = pack.html.replace('const tall = H >= 800;', 'const tall = true;')
  const view = await openPage(browser, { w, h, scale: 1, mounts: { '/page': html, '/fs': '/' } })
  try {
    const p = view.page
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
    await shot(p, label, required, controls)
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
        await check([w, 'story'], () => require('./story').story({ browser, look, w, h, shot, check, states }))
        for (const pet of ['peng', 'mian', 'mashu', 'douya', 'gudu']) {
          await check([w, pet], () => component(browser, w, h, 'run-pet', 'corner-long', 'pet-' + pet, '.rp__say', '.rp__say,.rp__fold', pet))
        }
      } else if (part.startsWith('play')) {
        if (part === 'play' + w) await play(browser, w, h)
      }
      else {
        await check([w, 'route'], () => component(browser, w, h, 'run-map', 'route', 'route', '.rm.is-on .rm__cv', ''))
        await check([w, 'book'], () => book(k, w, h))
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
  const rows = draw.tree(root + '/' + file, data, () => null)
  const styles = ['style/tokens', 'style/lib', 'pages/play/look-tokens', file]
    .map(f => css(root + '/' + f + '.wxss', w)).join('\n')
    .replace(/\bpage\s*\{/g, 'body{').replaceAll('env(safe-area-inset-bottom)', '34px')
    .replaceAll('env(safe-area-inset-top)', '47px')
  await p.setContent('<style>body{margin:0}' + styles + '</style><div class="play look--' + look + '" id="app"></div>')
  await p.evaluate(draw.browser)
  await p.evaluate(rows => window.PATCH(rows, {}), rows)
}
