'use strict'
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { launch } = require('../../../scripts/dice-shot/browser')
const { page } = require('../q-quick/page')
const { KITS } = require('../m5-0/kits')
const look = process.argv[2]

// 只取仓内图片，覆盖真实解码、裁剪、贴图。题目与回执用已有样例。
const options = ['club', 'fog', 'shop', 'friends'].map((name, i) => ({
  ...KITS.image.kit.options[i],
  img: 'data:image/jpeg;base64,' + fs.readFileSync(__dirname + '/../../../images/home-hero-' + name + '.jpg', 'base64')
}))
async function run() {
  const b = await launch()
  fs.mkdirSync('p7-shots', { recursive: true })
  try {
    const images = [], errors = []
    for (const w of [366, 320, 430]) {
      const q = await page(b, { name: 'image', look, w, h: 814, more: { entry: true, kit: { options } } })
      const shot = phase => q.p.screenshot({ path: 'p7-shots/' + [look, w, phase].join('-') + '.jpg', quality: 90 })
      try {
        await q.p.evaluate(() => {
          P.s.setProps({ modern: true })
          // 独立挂题壳时缺了故事宿主。透明题壳下方用该题实际收到的主题底色。
          const bg = getComputedStyle(document.querySelector('.qs')).getPropertyValue('--pr-bg')
          if (!bg) throw Error('题壳缺少主题底色')
          document.getElementById('phone').style.backgroundColor = bg
        })
        await q.p.waitForFunction(() => P.kid()?.data.rows.length === 4 && P.s.data.pets && P.kid()?.r?.m.g.ph === 'play')
        await q.p.waitForTimeout(1700)
        assert.ok(await q.p.evaluate(() => !!P.kid().st.gl))
        await shot('play')
        await q.p.evaluate(() => P.kid().onPick({ currentTarget: { dataset: { i: 2 } } }))
        await q.p.waitForFunction(() => P.s.data.go && !P.s.data.goWait && !P.s._moving())
        await q.p.evaluate(() => P.s.onGo())
        await q.p.waitForFunction(() => P.acts.length)
        await q.p.evaluate(() => {
          // 只记时点和状态，不输出图像地址、题文或回执正文。
          const t = performance.now(), mark = () => Math.round(performance.now() - t)
          const s = P.s, log = window.p7 = {}, settle = s.onSettle, read = s._read
          s.onSettle = function (e) {
            log.settle = [mark(), !!e.detail?.image, !!e.detail?.at, this._ph]
            return settle.call(this, e)
          }
          s._read = function (v, late) {
            log.read = [mark(), !!v.image, !!v.at, !!late]
            return read.call(this, v, late)
          }
          P.judge()
        })
        await q.p.waitForFunction(() => P.s.data.st.read && P.s.data.st.ready)
        await q.p.waitForFunction(() => P.s.data.img && !P.s.data.img.hold)
        await q.p.waitForTimeout(900)
        console.log(look, w, await q.p.evaluate(() => window.p7))
        await shot('ready')
        await q.p.evaluate(() => P.s.onNext())
        await q.p.waitForFunction(() => !!P.done)
        assert.deepEqual(q.bad, [])
      } catch (error) {
        errors.push(error)
        console.error(look, w, error.stack, q.bad)
        console.error(await q.p.evaluate(() => ({
          trace: window.p7, hasResult: !!P.s._m.view().image, phase: P.s._ph, moving: P.s._moving(), ready: P.s.data.st.ready,
          img: !!P.s.data.img, hold: P.s.data.img?.hold, pet: P.s.data.pets,
          go: !!P.s.data.go, wait: P.s.data.goWait, acts: P.acts.length,
          child: P.kid()?.r?.m.g.ph, done: !!P.done
        })))
        await shot('failed')
      } finally { await q.close() }
      for (const phase of ['play', 'ready']) {
        const file = 'p7-shots/' + [look, w, phase].join('-') + '.jpg'
        images.push(fs.existsSync(file) ? fs.readFileSync(file, 'base64') : '')
      }
    }
    // 同一批截图的预览也保存在任务日志里，便于没有 ZIP 读取器的客户端复核。
    const preview = await b.newPage({ viewport: { width: 1116, height: 1628 } })
    await preview.setContent('<style>body{margin:0}img{vertical-align:top}</style>' +
      [0, 2, 4, 1, 3, 5].map(i => images[i] ? '<img src="data:image/jpeg;base64,' + images[i] + '">' :
        '<div style="display:inline-block;vertical-align:top;height:814px;width:' + [366, 320, 430][i >> 1] + 'px">未到达截图步骤</div>').join(''))
    const jpg = await preview.screenshot({ type: 'jpeg', quality: 76 })
    for (const chunk of jpg.toString('base64').match(/.{1,4096}/g)) console.log('P7JPG ' + chunk)
    if (errors.length) throw new AggregateError(errors, look)
  } finally { await b.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
