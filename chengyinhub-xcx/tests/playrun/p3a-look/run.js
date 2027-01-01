'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { buildPage } = require('../../../scripts/dice-shot/page')
const X = path.resolve(__dirname, '../../..')
const origin = 'http://dice.shot'

// 只从同仓已发布的样图读取。把小图集按 manifest 的格宽缩放，避免换宠时沿用阿蓬。
async function assets(browser, offline, readArt) {
  const p = await browser.newPage()
  const cache = new Map()
  async function read(file, small) {
    const src = await readArt(file)
    if (!small) return src
    const data = await p.evaluate(async s => {
      const i = new Image()
      i.src = 'data:image/webp;base64,' + s
      await i.decode()
      const c = document.createElement('canvas')
      c.width = i.width * 2 / 3
      c.height = i.height * 2 / 3
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height)
      return c.toDataURL('image/webp', 0.96).split(',')[1]
    }, src.toString('base64'))
    return Buffer.from(data, 'base64')
  }
  return async (route, html) => {
    const u = new URL(route.request().url())
    const name = decodeURIComponent(u.pathname)
    if (u.origin === origin && name === '/') return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' })
    if (u.origin === origin && name === '/pages/playrun/components/run-pet/still/peng.webp') {
      return route.fulfill({ path: X + name })
    }
    const m = name.match(/\/pets5-([12])\/(\w+)\/(\w+)@(stage|small)\.webp$/)
    if (m && offline) return route.abort()
    if (m) {
      const file = m[1] === '2' ? 'pet-art/peng2/' + m[3] + '@stage.webp' : 'pet-art/' + m[2] + '/' + m[3] + '.webp'
      if (!cache.has(name)) cache.set(name, read(file, m[4] === 'small'))
      return route.fulfill({ body: await cache.get(name), contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } })
    }
    if (u.origin === origin && /^\/assets\/(sample|fonts)\/[\w.-]+$/.test(name)) return route.fulfill({ path: 'proto/run/site' + name })
    if (u.origin === origin && name.startsWith('/fs' + X + '/')) return route.fulfill({ path: name.slice(3) })
    return route.abort()
  }
}

async function frame(p) {
  await p.addStyleTag({ content: [
    'body::before,body::after{content:"";position:fixed;z-index:2147483647;pointer-events:none;left:50%;transform:translateX(-50%);background:black}',
    'body::before{top:0;width:148px;height:32px;border-radius:0 0 19px 19px}',
    'body::after{bottom:8px;width:134px;height:5px;border-radius:5px;box-shadow:0 0 1px white}'
  ].join('') })
}

async function run(look, group, width, targets = [], { offline = false, out = 'shots', readArt = fs.readFileSync } = {}) {
  assert.ok(['stardust', 'paper'].includes(look))
  assert.ok(['quiz', 'journey'].includes(group))
  assert.ok(!width || [366, 320, 430].includes(Number(width)))
  const drive = require('./' + group)
  const failures = []
  fs.mkdirSync(out, { recursive: true })
  // 不传 executablePath，Playwright 自己选择配套的 chrome-headless-shell。
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  try {
    const serve = await assets(browser, offline, readArt)
    for (const [w, h] of [[366, 814], [320, 712], [430, 932]]) {
      if (width && w !== Number(width)) continue
      const viewport = { width: w, height: h }
      const report = []
      const pending = new Set(targets)
      const check = async (name, fn) => {
        if (targets.length && !pending.delete(name)) return
        console.log(look, w, name)
        try { await fn() } catch (e) {
          failures.push([w, name, e.message])
          console.error(name, e.stack)
        }
      }
      const shot = async (p, key, detail = {}) => {
        const name = look + '-' + w + '-' + key
        console.log(name, JSON.stringify({ pet: detail.pet, ink: detail.ink, overlap: detail.overlap, next: detail.btns?.find(b => b.name === '继续'), bad: detail.bad }))
        const start = Date.now()
        await p.screenshot({ path: path.join(out, name + '.png') })
        console.log(name, '截图毫秒', Date.now() - start)
        report.push({ name, ...detail })
        fs.writeFileSync(path.join(out, look + '-' + w + '.json'), JSON.stringify(report, null, 2))
      }
      async function scene(dir, name, pet, fn, round) {
        const built = buildPage(dir)
        assert.deepEqual(built.problems, [])
        const p = await browser.newPage({ viewport })
        const errors = []
        p.on('pageerror', e => errors.push(e.message))
        try {
          const html = built.html.replace('const tall = H >= 800;', 'const tall = true;')
          await p.route('**/*', r => serve(r, html))
          await p.goto(origin)
          await frame(p)
          await p.evaluate(async cfg => {
            window.CHROME_BOX = { bar: 47, top: 51, safe: 34 }
            const prop = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
            Object.defineProperty(HTMLImageElement.prototype, 'src', { ...prop, set(v) {
              const m = String(v).match(/\/pets5-[12]\/\w+\/\w+@\w+\.webp$/)
              prop.set.call(this, m ? m[0] : v)
            } })
            window.round = cfg.round
            await SHOT.open(cfg)
          }, { scene: name, w, h, look, pet, pal: 'default', force: ['pet'], round })
          await fn(p)
          assert.deepEqual([...errors, ...await p.evaluate(() => SHOT.report().errors)], [])
        } finally { await p.close() }
      }
      await drive({ look, w, h, browser, viewport, check, shot, frame, scene, X })
      assert.deepEqual([...pending], [], '未知场景')
      if (!report.length) failures.push([w, '没有截图'])
    }
    assert.deepEqual(failures, [])
  } finally { await browser.close() }
}
module.exports = { run }
if (require.main === module) run(process.argv[2], process.argv[3], process.argv[4], process.argv.slice(5)).catch(e => { console.error(e); process.exitCode = 1 })
