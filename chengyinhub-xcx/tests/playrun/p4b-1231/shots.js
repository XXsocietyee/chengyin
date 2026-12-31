'use strict'
// 只在分支矩阵运行。题面数据取仓内样例，不在浏览器制造判定回包。
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname, '../../..')
const { KITS } = require('../feel/phone')
const { SHOTS } = require('../../../scripts/shot-matrix')
const { launch, openPage, SITE } = require('../../../scripts/dice-shot/browser')
const groups = [
  ['accusation', 'album', 'barter', 'branch', 'casebook', 'compare', 'bingo', 'blindtaste'],
  ['ballshake', 'coinflip', 'compass', 'countdown', 'dailysign', 'diceroll', 'd20', 'journeycheck'],
  ['classify', 'estimate', 'hangman', 'hidden', 'match', 'run-ball', 'run-duel'],
  ['choice', 'choice-dot', 'table', 'image', 'spell', 'order', 'q-match', 'sorting', 'story']
]
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p4b-'))
const out = path.resolve('p4b-shots')
const write = (file, data) => fs.writeFileSync(path.join(dir, file), data)
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const kitDir = 'pages/playkit/components/playkit'
const qDir = 'pages/playrun/components/q-shell'
function setup() {
  for (const name of ['scripts/dice-shot', 'pages/playkit', 'pages/playrun']) fs.cpSync(path.join(root, name), path.join(dir, name), { recursive: true })
  for (const name of ['subpackagePass', 'pages/play', 'utils', 'style', 'components', 'behaviors', 'images']) fs.symlinkSync(path.join(root, name), path.join(dir, name), 'dir')
  // WXML 的小程序绝对路径在截图编译器中应指向临时包的根。
  for (const file of ['pages/playkit/components/playkit-casebook/index.wxml']) {
    write(file, read(file).replace('"/pages/playkit/style/deduce.wxml"', '"../../style/deduce.wxml"'))
  }
  // 相册引用了拍照组件，浏览器没有微信 camera，取景分支一旦激活即报错。
  const photo = kitDir + '-photocheck/index.wxml'
  write(photo, read(photo).replace('<camera ', '<view id="native-camera" ').replace('</camera>', '</view>'))
  // 台面用微信关键帧隐藏重复的眉标和按钮。只实现实际调用的 opacity / scale。
  const runtime = 'scripts/dice-shot/runtime.js'
  const unsupported = "['animate', 'clearAnimation', "
  assert.ok(read(runtime).includes(unsupported))
  write(runtime, read(runtime).replace(unsupported, `
    const animations = new Map()
    self.clearAnimation = selector => {
      for (const a of animations.get(selector) || []) a.cancel()
      animations.delete(selector)
    }
    self.animate = (selector, frames, duration, done) => {
      self.clearAnimation(selector)
      const keys = frames.map(f => {
        if (Object.keys(f).some(k => !['scale', 'opacity', 'offset', 'ease'].includes(k))) throw Error('未适配的关键帧 ' + selector)
        return { opacity: f.opacity, transform: f.scale ? 'scale(' + f.scale + ')' : 'none', offset: f.offset, easing: f.ease || 'linear' }
      })
      animations.set(selector, [...el.querySelectorAll(selector)].map(e => e.animate(keys, { duration, fill: 'both' })))
      if (done) vt.setTimeout(done, duration)
    }
    ;[`))
  // 相册的拍照弹层用 descendant 关系追踪子面板。
  const code = fs.readFileSync(path.join(dir, runtime), 'utf8')
    .replace('if (o.scene.wx)', "R.fake.setStorageSync('play_reduced_motion', !!o.reduced); if (o.scene.wx)")
  write(runtime, code.replace("'externalClasses', ...LIFE", "'externalClasses', 'relations', ...LIFE")
    .replace('Object.assign(def.methods, d.methods);', `
      Object.assign(def.methods, d.methods)
      for (const [p, relation] of Object.entries(d.relations || {})) {
        if (relation.type !== 'descendant') throw nope('未实现组件关系 ' + p)
        const target = join(pack.name.slice(0, pack.name.lastIndexOf('/')), p)
        ;(def.descendants ||= []).push({ target, relation })
      }`)
    .replace('const life = (inst, k) =>', `
      function relations(inst, k) {
        const event = k === 'attached' ? 'linked' : k === 'detached' ? 'unlinked' : ''
        if (!event) return
        for (let host = inst.owner; host; host = host.owner) {
          for (const { target, relation } of host.def.descendants || []) {
            if (target === inst.def.name) relation[event]?.call(host.self, inst.self)
          }
        }
      }
      const life = (inst, k) => relations(inst, k) ||`))
  const cases = {}
  for (const name of groups.flat().filter(n => !groups[3].includes(n) && !n.startsWith('run-'))) {
    const shot = SHOTS.find(s => s.data?.kit?.type === name)
    let kit = shot && { ...shot.data.kit }
    if (name === 'journeycheck') kit = { ...require('../../../pages/publish/utils/publish/advanced-game-preview').buildSampleKit('check'), skill: '观察', allowedActions: ['ROLL_CHECK'] }
    if (name === 'd20') kit = { type: 'diceroll', mode: 'd20', dc: 12, modifier: 1, rollMode: 'normal' }
    if (name === 'dailysign') Object.assign(kit, { revealed: false, address: '', full: true })
    if (name === 'blindtaste') Object.assign(kit, { locked: false, selectedKey: '' })
    if (name === 'hangman') kit = KITS.hangman.kit
    if (name === 'diceroll') Object.assign(kit, { mode: 'd6', values: [], diceCount: 1 })
    if (name === 'coinflip') kit.face = ''
    assert.ok(kit, name)
    cases[name] = { component: true, props: { modern: true, dice: true, kit } }
  }
  // 用原分发器的 JS、原绑定与各组件。只打包本组可达的分支，避免引入扫码 XR。
  const config = JSON.parse(read(kitDir + '/index.json'))
  const keep = new Set(Object.values(cases).map(c => 'cy-playkit-' + c.props.kit.type.replace('journeycheck', 'journey-check')))
  for (const tag in config.usingComponents) if (tag.startsWith('cy-playkit-') && !keep.has(tag)) delete config.usingComponents[tag]
  write(kitDir + '/index.json', JSON.stringify(config))
  write(kitDir + '/index.wxml', read(kitDir + '/index.wxml').replace(/<(cy-playkit-[\w-]+)\s[\s\S]*?\/>/g, (s, tag) => keep.has(tag) ? s : ''))
  write(kitDir + '/demo.js', 'module.exports = { scenes: ' + JSON.stringify(cases) + ' }')
  const questions = {}
  for (const name of groups[3]) {
    const kit = { ...KITS[name.replace('q-', '')].kit }
    if (name === 'image') kit.options = kit.options.map((o, i) => ({ ...o, img: '/images/' + ['index-figma/nearby-card', 'index-figma/reco-hero', 'home-hero-club', 'home-hero-fog'][i] + '.jpg' }))
    questions[name] = { component: true, props: { modern: true, dice: true, run: require('../m5-0/kits').run(3), data: { kit, stop: 3, hintOn: true } } }
  }
  write(qDir + '/demo.js', 'module.exports = { scenes: ' + JSON.stringify(questions) + ' }')
  // 截图工具限制画布单边 1365，对应线上 2800 MB 档。保留运行时的其他系统信息。
  for (const folder of [kitDir, qDir, 'pages/playrun/components/run-ball', 'pages/playrun/components/run-duel']) {
    fs.appendFileSync(path.join(dir, folder, 'demo.js'), `
      ;for (const scene of Object.values(module.exports.scenes)) {
        const device = typeof wx !== 'undefined' && wx.getDeviceInfo ? wx.getDeviceInfo() : {}
        scene.wx = {
          ...scene.wx,
          getDeviceInfo: () => ({ ...device, memorySize: '2800' }),
          // 无网络字体时走生产回退逻辑。
          downloadFile(o) { o.fail?.({ errMsg: 'downloadFile:fail offline' }); o.complete?.(); return { abort() {} } },
          loadFontFace(o) { o.fail?.({ errMsg: 'loadFontFace:fail offline' }); o.complete?.() },
          checkIsOpenAccessibility(o) { o.success({ open: false }) },
          setNavigationBarColor({ frontColor }) {
            if (!['#000000', '#ffffff'].includes(frontColor)) throw new Error('状态栏颜色无效')
          }
        }
      }`)
  }
}
const cache = new Map()
function build(name) {
  const base = groups[3].includes(name) ? qDir : name.startsWith('run-') ? 'pages/playrun/components/' + name : kitDir
  if (!cache.has(base)) {
    const result = require(path.join(dir, 'scripts/dice-shot/page')).buildPage(path.join(dir, base), true)
    console.log(base, '样式检查记录', result.problems.length)
    fs.mkdirSync(out, { recursive: true })
    fs.writeFileSync(path.join(out, path.basename(base) + '.json'), JSON.stringify(result.problems, null, 2))
    cache.set(base, result.html)
  }
  return cache.get(base)
}
async function take(browser, name, w, reduced) {
  const h = 814
  const look = name === 'choice' ? 'paper' : 'stardust'
  const scene = ({ 'run-ball': '体力归零', 'run-duel': '开局' })[name] || name
  const view = await openPage(browser, { w, h, scale: 1, mounts: { '/host': build(name), '/fs': '/' } })
  const p = view.page
  const shot = state => p.screenshot({ path: path.join(out, name + '-' + w + '-' + state + '.png') })
  try {
    // 公网贴图离线时使用包内阿蓬。只对资源清单列出的动作模拟断网。
    const { petArt, FRAMES } = require('../../../pages/playrun/skins/assets-manifest')
    const motion = new Set(Object.keys(FRAMES).flatMap(a => ['small', 'stage'].map(s => petArt('peng', a, s).url)))
    const scenery = require('../../../pages/playrun/components/scene-pic/scene')
    if (name === 'run-duel') for (const layer of scenery.NAMES) motion.add(scenery.url(look, 'default', layer))
    await p.route(url => motion.has(url.href), r => r.abort('internetdisconnected'))
    await p.route(/\.(jpg|webp|png)$/, async r => {
      await new Promise(resolve => setTimeout(resolve, 600))
      await r.fallback()
    })
    await p.goto(SITE + '/host')
    // 组件独立挂载时也要带页面的设计变量，否则左右边距等会变成 auto。
    const tokens = read('style/tokens.wxss').replace(/\bpage\s*\{/g, '#phone {')
      .replace(/(-?\d*\.?\d+)rpx\b/g, (_, n) => n * w / 750 + 'px')
    await p.addStyleTag({ content: tokens })
    await p.evaluate(o => SHOT.open(o), { scene, w, h, reduced, look, pal: 'default', force: ['reduced'] })
    await p.evaluate(async () => {
      // 分段等浏览器把 WebGL 帧真正画出来，避免积压到截图时。
      for (let t = 260; t <= 2600; t += 260) {
        await SHOT.to(t)
        for (const cv of document.querySelectorAll('#phone canvas')) {
          const gl = cv.ctx
          if (gl?.finish) {
            gl.finish()
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
          }
        }
      }
    })
    await shot(reduced ? 'still' : 'open')
    const report = await p.evaluate(() => {
      if (document.querySelector('#native-camera')) throw new Error('需原生相机')
      const boxes = [...document.querySelectorAll('#phone *')].filter(x => x.at && x.at['aria-role'] === 'button').map(x => {
        const r = x.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return [x.className, Math.round(r.bottom), !!hit && x.contains(hit)]
      })
      return { boxes, errors: SHOT.report().errors, text: document.getElementById('phone').innerText.length }
    })
    console.log(name, w, reduced, JSON.stringify(report).slice(0, 580))
    if (name === 'dailysign') {
      if (!reduced) {
        const r = await p.locator('.ds__paper').boundingBox()
        const x = r.x + r.width / 2, y = r.y + r.height / 3
        await p.evaluate(async ([x, y]) => {
          await SHOT.live.step({ drag: [x, y, x, y + 120], ms: 420 })
          await SHOT.run(1000)
        }, [x, y])
      }
      assert.equal(await p.locator('.ds__paper.is-torn').count(), 1)
      assert.equal(await p.locator('.ds__alt').count(), 0)
      await shot(reduced ? 'torn-still' : 'torn')
    }
    if (name === 'bingo') {
      const title = await p.locator('.bg--full .gk__t').boundingBox()
      const back = await p.locator('.st__back').boundingBox()
      assert.equal(await p.locator('.bg--full .gres__t').count(), 1)
      assert.ok(title && back && (title.y >= back.y + back.height || title.x >= back.x + back.width),
        JSON.stringify({ title, back }))
    }
    if (name === 'classify') {
      const count = () => p.evaluate(() => SHOT.report().events.filter(e => e.name === 'kitaction' && e.detail.action === 'submit').length)
      for (const i of [0, 1, 2, 0]) {
        await p.evaluate(async i => {
          const r = document.querySelectorAll('.cf__bin-h')[i].getBoundingClientRect()
          await SHOT.live.step({ tap: [r.left + r.width / 2, r.top + r.height / 2] })
          await SHOT.run(500)
        }, i)
        assert.equal(await count(), 0)
      }
      const go = p.locator('.g-btn.gk-btn')
      assert.equal(await go.count(), 1)
      const r = await go.boundingBox()
      assert.ok(r && r.y + r.height <= h - 34, JSON.stringify(r))
      await shot(reduced ? 'ready-still' : 'ready')
      await p.evaluate(async () => {
        await SHOT.live.step({ tap: '.g-btn.gk-btn' })
        await SHOT.live.step({ tap: '.g-btn.gk-btn' })
      })
      assert.equal(await count(), 1)
    }
    if (groups[3].includes(name) && name !== 'story') {
      const button = p.locator('.qs__go')
      if (name === 'table') {
        assert.equal(await button.count(), 0)
        await p.evaluate(async () => {
          const r = document.querySelector('.qt__cut').parentElement.getBoundingClientRect()
          await SHOT.live.step({ tap: [r.left + r.width / 2, r.top + r.height / 2] })
          await SHOT.run(400)
        })
        assert.deepEqual(await p.evaluate(() => SHOT.report().events.filter(e => ['check', 'kitaction'].includes(e.detail?.type))), [])
      }
      assert.equal(await button.count(), 1)
      const rect = await button.boundingBox()
      assert.ok(rect && rect.y + rect.height <= h - 34, JSON.stringify(rect))
      await p.evaluate(async () => {
        await SHOT.live.step({ tap: '.qs__go' })
        await SHOT.run(300)
      })
      const sent = await p.evaluate(() => SHOT.report().events.filter(e => ['check', 'kitaction'].includes(e.detail?.type)))
      assert.equal(sent.length, name === 'table' ? 1 : 0)
    }
    await p.evaluate(async () => {
      await SHOT.live.step({ page: 'hide' })
      await SHOT.live.step({ page: 'show' })
      await SHOT.run(300)
      SHOT.live.free()
    })
    assert.deepEqual([...view.lost], [])
    assert.deepEqual([...view.errors, ...report.errors, ...await p.evaluate(() => SHOT.report().errors)], [])
  } finally { await view.close() }
}
// 同一份 PNG 另拼成核对图。构建日志也保留缩略图，方便看不能直接解压的构建。
async function contacts(browser) {
  const files = fs.readdirSync(out).filter(f => f.endsWith('.png')).sort()
  if (!files.length) return
  const page = await browser.newPage({ viewport: { width: 1040, height: 1210 } })
  try {
    for (let i = 0; i < files.length; i += 8) {
      const items = files.slice(i, i + 8).map(f => '<div>' + f + '<img src="data:image/png;base64,' +
        fs.readFileSync(path.join(out, f)).toString('base64') + '"></div>').join('')
      await page.setContent('<style>body{margin:0;background:#888;display:grid;grid-template-columns:repeat(4,260px);font:15px monospace;text-align:center}div{height:605px}img{display:block;max-width:258px;height:580px;object-fit:contain;margin:auto}</style>' + items)
      const jpg = await page.screenshot({ path: path.join(out, 'sheet-' + i + '.jpg'), type: 'jpeg', quality: 82 })
      const chunks = jpg.toString('base64').match(/.{1,6000}/g)
      console.log('::group::核对图 ' + i)
      chunks.forEach((s, j) => console.log('P4B_JPG', i, j, chunks.length, s))
      console.log('::endgroup::')
    }
  } finally { await page.close() }
}
async function main() {
  setup()
  if (process.argv[2] === 'compile') {
    for (const n of ['estimate', 'choice', 'run-duel', 'run-ball']) build(n)
    return
  }
  const browser = await launch()
  const failed = []
  try {
    const shard = Number(process.argv[2])
    // 画布题的逐帧渲染耗时较长，按题型分到四份。
    const list = [...(shard === 3 ? [] : groups[shard]), ...groups[3].filter((kind, i) => (kind === 'spell' ? 1 : i % 4) === shard)]
    for (const name of list) {
      for (const [w, reduced] of [[366, false], [320, false], [430, false], [366, true]]) {
        try { await take(browser, name, w, reduced) } catch (e) {
          console.error(name, w, e.stack.slice(0, 800))
          failed.push(name + '-' + w)
        }
      }
    }
    await contacts(browser)
  } finally { await browser.close() }
  assert.deepEqual(failed, [])
}
main().finally(() => fs.rmSync(dir, { recursive: true, force: true }))
