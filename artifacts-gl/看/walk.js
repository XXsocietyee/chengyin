'use strict'
// 从票夹按「开始游戏」走到掷骰屏，每 50 毫秒（假时钟）截一格：连续两格整屏全黑就红；没真的演、退回短版、抛错、丢扩展也红。
// 用法：ENTER_ART=… node walk.js 外观 哪种手机 输出目录 [怎么点]
//   哪种手机：full 不动；phone 业主那台有的单子；bare 只剩 OES_standard_derivatives
//   怎么点：ready 备好再点；early 票夹一露出来就点；calm 减弱动态；nogl 进场画布给不出 WebGL；nogl2 游戏页那块给不出；slow 接口慢 2 秒；first 新装的手机，分包、图都晚 5 秒到，票夹一露出来就点；last 同上，但故事页的分包最后到（骰子的到了以后再 9 秒），票早飞起来了
const fs = require('fs'), path = require('path'), assert = require('assert')
const L = require('../../artifacts-enter/all/看/lib.js')
const HAVE = require('./have.js')
const [look, phone, out, how = 'ready', part = ''] = process.argv.slice(2), STEP = 50, [from, to] = part ? part.split('-').map(Number) : [0, 999]   // 软件显卡慢：可以写「第几格-第几格」分段各跑各的，段和段搭一格；段外照走、不画
/** 一格：最亮的点、平均、明暗差多少。只看这三个数就分得出全黑、整片一个颜色 */
const MEASURE = async (b64) => { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob()), c = new OffscreenCanvas(97, 211), x = c.getContext('2d'); x.drawImage(im, 0, 0, 97, 211); const d = x.getImageData(0, 0, 97, 211).data; let m = 0, s = 0, q = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; m = Math.max(m, l); s += l; q += l * l } let k = 7; for (let i = 0; i < d.length; i += 4) k = (Math.imul(k, 31) + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return [Math.round(m), +(s / n).toFixed(1), +Math.sqrt(Math.max(0, q / n - s * s / n / n)).toFixed(1), k] }
;(async () => {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true })
  const T = await L.open({ look, noGl: /^nogl/.test(how) ? 1 : 0, slow: how === 'slow' ? 2000 : 0, late: { first: { pack: 5000, img: 5000 }, last: { pack: { subpackagePass: 1000, 'pages/playrun': 4000, 'pages/play': 9000, other: 1000 }, img: 1000 } }[how] || null, before: HAVE.patch(phone, how) }), rows = [], bad = []
  const eye = await (await T.pg.context().newPage())
  await T.go('/subpackageMember/signup/index')
  if (how === 'ready' || how === 'slow' || how === 'nogl2') { await T.until('p._enter && (p._enter.ready || p._enterBad)', '备好', 20000); await T.run(300) } else if (how === 'nogl') { await T.until('p._enterBad', '知道画不了', 20000); await T.run(300) } else await T.until(how === 'calm' ? "d.walletState === 'ready'" : 'd.glassOn', '票夹出来', 20000)
  if (how === 'calm') { await T.page('(p.setData({ reduced: true }), p._glassSync(), p._enterArm(), 1)'); await T.run(300) }
  const why = await T.page('p._enterBad'), grab = async (tag) => { const b = await T.pg.screenshot({ type: 'jpeg', quality: 85 }), [max, avg, dev, sum] = await eye.evaluate(MEASURE, b.toString('base64')); fs.writeFileSync(path.join(out, String(rows.length).padStart(3, '0') + '-' + tag + '.jpg'), b); rows.push({ ms: (rows.length - 1) * STEP, tag, max, avg, dev, sum }) }
  await (from <= 0 ? grab('w-0') : rows.push({ ms: -STEP, tag: 'w-0', skip: 1 }))
  await T.page("(() => { const G = WebGLRenderingContext.prototype, f = G.clear, set = p.setData, log = (window.LIFT = []); let n = 0, on = false; G.clear = function (m) { if (on && this.canvas.closest && this.canvas.closest('.enter') && this.getParameter(this.FRAMEBUFFER_BINDING) === null) n += 1; return f.call(this, m) }; p.setData = function (o, c) { if (o.enterOn) { on = true; n = 0 } if (o.enterShow) { log.push(n); on = false } return set.call(this, o, c) }; return 1 })()")
  await T.start()
  let tail = 0, on = false
  while (tail < 6 && rows.length < 460 && rows.length <= to) {
    await T.run(STEP)
    if (await T.pg.evaluate(() => { const l = window.LOADING; window.LOADING = !!document.getElementById('native-loading'); return l })) { if (!bad.length) bad.push('出了「加载中」和黑屏 ' + (rows.length - 1) * STEP) }
    const s = await T.page("[p.route.startsWith('sub') ? (d.enterOn ? 'wx' : d.enterDim ? 'wd' : 'w') : d.enterIn && d.enterIn.on ? (d.enterIn.pic ? 'pp' : 'px') : 'p', Math.round(p._enter && p._enter.t || 0), d.order, !!(d.dice && d.dice.ready)]")
    const mine = rows.length >= from && rows.length <= to, moving = s && (s[0] === 'px' || s[0] === 'wx' && (s[1] < 2150 || how === 'last' && rows.length < 245))   // 快换页就照画：下一步里游戏页会开始烤骰子
    await T.skip(moving && !(rows.length + 1 >= from && rows.length + 1 <= to))   // 备东西的时候照画，只有演着的时候才跳
    if (!mine) { rows.push({ ms: (rows.length - 1) * STEP, tag: s ? s[0] + '-' + s[1] : 'none', skip: 1 }); if (s && s[0] === 'px' && s[1]) on = true; if (s && s[0] === 'p' && s[2] === 'dice' && s[3]) tail += 1; continue }
    if (!s) { await grab('none'); continue }
    if (s[0] === 'px' && s[1]) on = true
    if (s[0] === 'p' && s[2] === 'dice' && s[3]) tail += 1
    await grab(s[0] + '-' + s[1])
  }
  const lift = await T.pg.evaluate(() => window.LIFT || []), glx = await T.pg.evaluate(() => window.ASKED || []), errors = T.errors.concat((await T.report()).errors).filter((x) => !/微信单边最多/.test(x))
  // 黑：最亮的点都不到 12，或者平均不到 0.6（整屏黑、只剩一点灯也算）。星尘掉进洞里那一段本来就黑：只放过进场自己的 3300–3450 毫秒，连换页在内最多 4 格（200 毫秒）；游戏页那块画不出来的，要等骰子屏开出来，6 格
  const black = (r) => !r.skip && (r.max < 12 || r.avg < 0.6), own = (r) => look === 'star' && /^(wx|pp|px)-/.test(r.tag) && +r.tag.split('-')[1] >= 3300 && +r.tag.split('-')[1] <= 3450
  if (lift.some((n) => n < 2) || (rows.some((r) => r.tag.startsWith('wx')) && !lift.length)) bad.push('画布没画满两格就露出来了 ' + lift)
  rows.forEach((r, i) => { const p = rows[i - 1]; if (p && black(r) && black(p) && !(own(r) && own(p))) bad.push('连着两格全黑 ' + r.ms + ' ' + r.tag); if (p && !r.skip && !p.skip && r.dev < 0.8 && p.dev < 0.8 && !(own(r) && own(p))) bad.push('连着两格整片一个颜色 ' + r.ms + ' ' + r.tag) })
  rows.forEach((r) => { if (!r.skip && r.avg > 250 && r.dev < 0.8) bad.push('整屏白 ' + r.ms); if (black(r) && !own(r)) bad.push('整屏黑 ' + r.ms + ' ' + r.tag) })
  // 点下 0.1 秒内就动；点了以后没有一秒完全不动
  if (/^(first|last)$/.test(how) && from <= 0 && rows.slice(1, 4).every((r) => r.sum === rows[0].sum)) bad.push('点下去 100 毫秒还没动')
  if (/^(first|last)$/.test(how)) for (let i = 1, n = 0; i < rows.length; i += 1) { const r = rows[i], p = rows[i - 1]; n = !r.skip && !p.skip && r.sum === p.sum && r.tag !== 'p-0' ? n + 1 : 0; if (n * STEP >= 1000) { bad.push('一秒没动 ' + r.ms + ' ' + r.tag); n = 0 } }
  const dark = rows.filter((r) => black(r) && own(r)); if (dark.length > (how === 'nogl2' ? 6 : 4)) bad.push('洞里黑太久 ' + dark.length * STEP)
  if (errors.length) bad.push('报错 ' + errors[0].slice(0, 300))
  const cut = rows.length > to   // 这一段截完就收，后面归别的段
  if (tail < 6 && !cut) bad.push('没走到掷骰')
  const full = !['calm', 'nogl', 'nogl2'].includes(how)
  if (full && (why || !cut && (!on || !rows.some((r) => r.tag.startsWith('wx'))))) bad.push('没真的演 ' + why)
  fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify({ look, phone, how, why, asked: glx, rows, bad }))
  const kinds = []; rows.forEach((r) => { const k = r.tag.split('-')[0], z = kinds[kinds.length - 1]; if (z && z[0] === k) z[2] = r.ms; else kinds.push([k, r.ms, r.ms]) })
  console.log(bad.length ? '不过' : '过', look, phone, how, part, rows.filter((r) => !r.skip).length + '/' + rows.length + '格', kinds.map((k) => k.join(' ')).join(' | '), '黑的', rows.filter(black).map((r) => r.ms).join() || '没有', bad.slice(0, 4).join('；'))
  await T.close(); process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.log('不过', look, phone, how, e.message.slice(0, 400)); process.exit(1) })
