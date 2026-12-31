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
  const cases = {}
  for (const name of groups.flat().filter(n => !groups[3].includes(n) && !n.startsWith('run-'))) {
    const shot = SHOTS.find(s => s.data?.kit?.type === name)
    let kit = shot && { ...shot.data.kit }
    if (name === 'journeycheck') kit = { ...require('../../../pages/publish/utils/publish/advanced-game-preview').buildSampleKit('check'), skill: '观察', allowedActions: ['ROLL_CHECK'] }
    if (name === 'd20') kit = { type: 'diceroll', mode: 'd20', dc: 12, modifier: 1, rollMode: 'normal' }
    if (name === 'dailysign') Object.assign(kit, { revealed: false, address: '', full: true })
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
    if (name === 'image') kit.options = kit.options.map((o, i) => ({ ...o, img: '/images/index-figma/' + ['nearby-card', 'reco-hero'][i % 2] + '.jpg' }))
    questions[name] = { component: true, props: { modern: true, dice: true, run: require('../m5-0/kits').run(3), data: { kit, stop: 3, hintOn: true } } }
  }
  write(qDir + '/demo.js', 'module.exports = { scenes: ' + JSON.stringify(questions) + ' }')
  // 截图工具限制画布单边 1365，对应线上 2800 MB 档。保留运行时的其他系统信息。
  for (const folder of [kitDir, qDir, 'pages/playrun/components/run-ball', 'pages/playrun/components/run-duel']) {
    fs.appendFileSync(path.join(dir, folder, 'demo.js'), `
      ;for (const scene of Object.values(module.exports.scenes)) {
        const device = typeof wx === 'undefined' ? {} : wx.getDeviceInfo()
        scene.wx = {
          ...scene.wx,
          getDeviceInfo: () => ({ ...device, memorySize: '2800' }),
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
    await p.route(/\.(jpg|webp|png)$/, async r => {
      await new Promise(resolve => setTimeout(resolve, 600))
      await r.fallback()
    })
    await p.goto(SITE + '/host')
    await p.evaluate(o => SHOT.open(o), { scene, w, h, reduced, look, pal: 'default', force: ['reduced'] })
    await p.evaluate(() => SHOT.to(2600))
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
    if (groups[3].includes(name) && name !== 'story') {
      const button = p.locator('.qs__go')
      assert.equal(await button.count(), 1)
      const rect = await button.boundingBox()
      assert.ok(rect && rect.y + rect.height <= h - 34, JSON.stringify(rect))
      await p.evaluate(async () => {
        await SHOT.live.step({ tap: '.qs__go' })
        await SHOT.run(300)
      })
      const sent = await p.evaluate(() => SHOT.report().events.filter(e => ['check', 'kitaction'].includes(e.detail?.type)))
      assert.deepEqual(sent, [])
    }
    await p.evaluate(async () => {
      await SHOT.live.step({ page: 'hide' })
      await SHOT.live.step({ page: 'show' })
      await SHOT.run(300)
      SHOT.live.free()
    })
    assert.deepEqual([...view.errors, ...report.errors], [])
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
    const list = [...(shard === 3 ? [] : groups[shard]), ...groups[3].filter((_, i) => i % 4 === shard)]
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
