'use strict'
// 接缝记录器：真的票夹页、真的故事页，每 30 毫秒（假钟）一格，量三样：有没有空格（全黑、全白、只剩一片底色、出「加载中」）、多久没东西在动、露没露老页面。
// 用法：ENTER_ART=… ENTER_SITE=… node join.js 外观 走法 输出目录 [从几毫秒-到几毫秒]   走法见 CASES。段外照走、不画不截。STEP=60 可以放粗
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), HAVE = require('../../artifacts-gl/看/have.js')
const [look = 'star', name = '热', out, part = '0-6000'] = process.argv.slice(2), STEP = Number(process.env.STEP || 30), [from, to] = part.split('-').map(Number)
const cfg = (T, o) => T.pg.evaluate((q) => { const { off, ...c } = q; Object.assign(window.CFG, c); if (off !== undefined) window.STATE.off = off }, o)
/** 走到一半的一局：已经掷过、分过点 */
const played = async (T) => {
  const { data } = T.say('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' }); T.say('POST', '/api/play/check/run/points', { topicId: 1, ...data.suggest }); T.say('POST', '/dev/stop', { topicId: 1, stop: 1, kind: 'choice', clean: 1 })
  await T.pg.evaluate(() => { window.WX.setStorageSync('cy_run_progress', { 101: 1 }); const f = window.CALL; window.CALL = async (r) => { const x = await f(r); if (r.url === '/api/play/nodes') { x.data.nodes[0].done = true; Object.assign(x.data.routeState, { currentNodeId: 9002, recommendedNodeId: 9002, version: 2 }); x.data.routeState.nodeStates[9001] = 'DONE' } return x } })
}
/** 走完了的一局：结局掷过，票夹记着已通关 */
const over = async (T) => {
  T.say('GET', '/dev/sample', { topicId: 1, name: '圆满' })
  await T.pg.evaluate(() => { const f = window.CALL; window.WON = true; window.CALL = async (r) => { const x = await f(r); if (r.url === '/api/play/nodes') { x.data.nodes.forEach((n, i) => { n.done = true; n.doneAt = 1000 * (i + 1); n.latitude = 0.001 + i * 0.0009; n.longitude = 0.001 + (i % 3) * 0.0011 }); Object.assign(x.data.routeState, { status: 'COMPLETED', version: 9, sessionId: '9000001' }) } if (window.WON && r.url === '/api/registration/list' && x.data.rows[0]) Object.assign(x.data.rows[0], { clearState: 'CLEARED', topicCompleted: true }); return r.url === '/api/registration/info' ? { code: 200, data: { id: 101, ownerType: 1, ownerId: 1, registrationStatus: 2, paymentStatus: 2, clearState: 'CLEARED', topicCompleted: true, cmsTopic: { id: 1, name: '最后一件失物', imgUrl: '/img/cover1.jpg', productType: 1, diceOn: true } } } : x } })
}
const CASES = {
  热: {}, 早点: { early: 1 }, 头一次: { early: 1, o: { late: { pack: 5000, img: 5000 } } }, 头一次图晚: { early: 1, o: { late: { pack: 1000, img: 8000 } } },
  慢3: { o: { slow: 40 }, on: { 0: (T) => cfg(T, { slow: 3000 }) } }, 慢12: { on: { 0: (T) => cfg(T, { slow: 12000 }) } },
  断网再好: { on: { 0: (T) => cfg(T, { off: true }), 4000: (T) => cfg(T, { off: false }) } }, 断网: { on: { 0: (T) => cfg(T, { off: true }) } },
  减弱: { calm: 1 }, 画不了: { how: 'nogl' }, 连点: { on: { 60: (T) => T.pg.evaluate(() => window.SHOT.live.step({ tap: '.wl-start' })).catch(() => {}) } },
  切后台: { on: { 900: (T) => T.page('(p.onHide(),1)'), 1500: (T) => T.page('(p.onShow(),1)') } },
  演着返回: { on: { 1200: (T) => T.page('(p.onEnterTap({ touches: [{ clientX: 20, clientY: 20 }] }), 1)') } }, 查看记录: { over: 1 }, 查看记录慢3: { over: 1, on: { 0: (T) => cfg(T, { slow: 3000 }) } },
  继续: { going: 1 }, 继续慢3: { going: 1, on: { 0: (T) => cfg(T, { slow: 3000 }) } }, 继续慢12: { going: 1, on: { 0: (T) => cfg(T, { slow: 12000 }) } }, 继续头一次: { going: 1, early: 1, o: { late: { pack: 5000, img: 5000 } } },
}
const SEE = `(() => { const q = (s) => { const e = document.querySelector(s); return !!e && !!e.offsetWidth }; return [p.route.startsWith('sub') ? (d.enterOn ? '票夹演' : d.enterDim ? '票夹盖图' : d.entering ? '票夹旧动画' : d.enterWait ? '票夹浮着等' : '票夹') : d.enterIn && d.enterIn.on ? (d.enterIn.pic ? '故事页盖图' : '故事页演') : q('.play-loading') ? '骨架' : d.emptyTip ? '读不到' : d.order === 'dice' ? '骰子' + ((d.dice || {}).scene || '') : /ending|map|passport/.test((d.dice || {}).scene) ? d.dice.scene : (d.order || '') + ((d.routeFly || {}).show ? '地图' : (d.chapterGate || {}).show ? '章节门' : d.chapterFull ? '正文' : '空的'), Math.round(p._enter && p._enter.t || 0)] })()`
const MEASURE = async (b64) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), c = new OffscreenCanvas(97, 211), x = c.getContext('2d'); x.drawImage(im, 0, 0, 97, 211); const d = x.getImageData(0, 0, 97, 211).data; let m = 0, s = 0, q = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; m = Math.max(m, l); s += l; q += l * l } return [Math.round(m), +(s / n).toFixed(1), +Math.sqrt(Math.max(0, q / n - s * s / n / n)).toFixed(1)] }
async function film() {
  const C = CASES[name]; if (!C) throw new Error('没有这种走法 ' + name)
  if (out) { fs.mkdirSync(out, { recursive: true }) }
  const T = await L.open(Object.assign({ look, noGl: C.how ? 1 : 0, before: HAVE.patch('phone', C.how) }, C.o)), rows = [], eye = await T.pg.context().newPage()
  if (C.going) await played(T); if (C.over) await over(T)
  await T.go('/subpackageMember/signup/index')
  if (C.early || C.going || C.over) await T.until("d.walletState === 'ready' && (d.glassOn || !d.glassWant)", '票夹', 20000); else if (C.how) await T.until('p._enterBad', '知道画不了', 20000); else if (!C.calm) await T.until('p._enter && p._enter.ready', '备好', 20000)
  if (C.calm) { await T.until("d.walletState === 'ready'", '票夹'); await T.page('(p.setData({ reduced: true }), p._glassSync(), p._enterArm(), 1)') }
  if (!C.early) await T.run(400)
  const on = Object.entries(C.on || {}).map(([t, f]) => [+t, f]); let was = null
  for (const [t, f] of on.filter((q) => q[0] === 0)) await f(T, t)
  for (let t = 0; t <= to; t += STEP) {
    if (t === 0) await T.start(); else { await T.skip(t < from - STEP); await T.run(STEP) }
    for (const [at, f] of on) if (at && at >= t && at < t + STEP) await f(T)
    if (t < from) continue
    const s = (await T.page(SEE).catch(() => null)) || ['没页面', 0], load = await T.pg.evaluate(() => !!document.getElementById('native-loading')), b = await T.shot(), [max, avg, dev] = await eye.evaluate(MEASURE, b.toString('base64'))
    if (out) fs.writeFileSync(path.join(out, String(t).padStart(5, '0') + '.png'), b)
    rows.push({ t, at: load ? '加载中' : s[0], k: s[1], max, avg, dev, same: !!was && was.equals(b) }); was = b
  }
  const errors = T.errors.concat((await T.report()).errors).filter((x) => !/微信单边最多|clearAnimation/.test(x)); const end = await T.page('[p.route, d.order, (d.dice || {}).scene, d.emptyTip]'); await T.close()
  return { look, name, rows, errors, end }
}
/** 星尘掉进洞里那两百毫秒本来就黑 */
const hole = (r) => look === 'star' && /演|盖图/.test(r.at) && r.k >= 3300 && r.k <= 3450
function judge({ rows }) {
  const seg = [], still = [], empty = []; let n = 0
  rows.forEach((r) => {
    const z = seg[seg.length - 1]; if (z && z[0] === r.at) z[2] = r.t; else seg.push([r.at, r.t, r.t])
    if (r.same) n += STEP; else { if (n > 200) still.push([r.t - n - STEP, r.t - STEP, r.at]); n = 0 }
    if (r.at === '加载中' || r.max < 12 || r.avg < 0.6 || r.dev < 0.8) if (!hole(r)) empty.push(r.t)
  })
  if (n > 200) still.push([rows[rows.length - 1].t - n, '到底', rows[rows.length - 1].at])
  return { seg, still, empty }
}
module.exports = { played, over, cfg, SEE, MEASURE, STEP, CASES, film, judge }
if (require.main === module) film().then((r) => { const j = judge(r); if (out) fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify({ ...r, ...j })); console.log(look, name, part, '｜', j.seg.map((s) => s.join(' ')).join(' | '), '｜停住', j.still.map((s) => s.join('-')).join('，') || '没有', '｜空', j.empty.length ? j.empty.length + '格 ' + j.empty[0] + '…' + j.empty[j.empty.length - 1] : '没有', '｜末', r.end.join(), r.errors.slice(0, 2).join(' / ').slice(0, 300)); process.exit(0) }).catch((e) => { console.log('台子坏了', look, name, e.message.slice(0, 500)); process.exit(1) })
