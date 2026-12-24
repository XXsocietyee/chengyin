'use strict'
// 没开掷骰的主题：头几次进来，屏上依次是哪一层，新旧比。不走假服务器的掷骰，只看页面数据。
// ROOT=<被审> BASE=<旧> node review/scripts/19-plain-first.js
const path = require('node:path'), { execFileSync } = require('node:child_process')
const ms = (n) => new Promise((r) => setTimeout(r, n))
async function one(root) {
  const { open } = require(path.join(root, 'chengyinhub-xcx/tests/playrun/story-page/kit.js'))
  const layer = (d) => d.routeFly && d.routeFly.show ? '路线' : d.chapterFull && d.chapterGate.show ? '章节门' : d.storyIntro.show ? '出发页' : !d.chapterFull ? '地图' : d.order && d.order !== 'read' ? '空底' : '正文'
  const out = []
  async function door(name, o, act) {
    const w = await open(Object.assign({ dice: false, topic: 9, stay: true }, o)), p = w.page, rows = [], t0 = Date.now()
    p.data.lookOn = o.look0 !== false; p.data.reducedMotion = !!o.rm; p._flyLayout = { path: [[0, 0], [1, 1]], stopPts: [[0, 0], [1, 1]] }
    const sel = p.selectComponent; p.selectComponent = (s) => (s === '#routeFly' ? { seek() {} } : sel(s))
    const raw = p.setData, look = () => { const l = layer(p.data); if (!rows.length || rows[rows.length - 1].l !== l) rows.push({ l, at: Date.now() - t0 }) }
    p.setData = function (q, cb) { raw.call(p, q, () => { look(); if (cb) cb() }) }
    p.loadData(true); await ms(250); if (p.data.storyIntro.show) p.setData({ 'storyIntro.brief': true })
    await act(p, w); await ms(300)
    const end = Date.now() - t0, seen = rows.filter((r, i) => r.l !== '空底' && (i + 1 < rows.length ? rows[i + 1].at : end) - r.at >= 60).map((r) => r.l)   // 一闪就过（不到 60 毫秒）的和空底不算
    out.push({ name, seq: seen.filter((l, i) => l !== seen[i - 1]), times: rows.map((r) => r.l + '@' + r.at).join(' '), paras: p.data.chapterParas.map((x) => x.text || x.kind).join('|'), order: p.data.order })
    const store = w.kept(); w.close(); return { store, user: w.user }
  }
  const start = async (p) => { if (p.data.storyIntro.show) p.startStoryIntro(); await ms(700) }
  const fly = async (p) => { if (p.data.routeFly.show) { await ms(1500); p.onRouteFlyGo(); await ms(600) } }
  const gate = async (p) => { for (let i = 0; i < 10 && !p.data.chapterGate.show; i++) await ms(60); if (p.data.chapterGate.show) { await ms(1300); p.continueChapterGate(); await ms(900) } }
  const full = async (p) => { await start(p); await fly(p); await gate(p) }
  let k = await door('头一次', {}, full); await door('再进', k, async (p) => { await ms(500) })
  k = await door('点了开始，看路线时退出', { topic: 10 }, start); await door('　再进', Object.assign({ topic: 10 }, k), async () => ms(900))
  k = await door('看到章节门时退出', { topic: 11 }, async (p) => { await start(p); await fly(p); await ms(300) }); await door('　再进', Object.assign({ topic: 11 }, k), async () => ms(900))
  await door('减弱动态 头一次', { topic: 12, rm: true, store: { play_reduced_motion: true } }, full)
  await door('没选风格 头一次', { topic: 13, look0: false }, full)
  return out
}
if (process.argv[2] === 'one') one(path.resolve(process.argv[3])).then((r) => { process.stdout.write('@@' + JSON.stringify(r)); process.exit(0) }, (e) => { console.error(e); process.exit(1) })
else {
  const get = (d) => JSON.parse(execFileSync(process.execPath, [__filename, 'one', path.resolve(d)], { maxBuffer: 1 << 28, encoding: 'utf8' }).split('@@').pop())
  const a = get(process.env.BASE), b = get(process.env.ROOT); let bad = 0
  a.forEach((x, i) => { const y = b[i], ok = x.seq.join() === y.seq.join() && x.paras === y.paras; if (!ok) bad += 1; console.log((ok ? '好　' : '坏　') + x.name + '\n      旧 ' + x.times + '\n      新 ' + y.times + (x.paras === y.paras ? '' : '\n      正文不一样 ' + x.paras.slice(0, 80) + ' ← → ' + y.paras.slice(0, 80))) })
  console.log(bad ? '—— ' + bad + ' 条不一样' : '—— 全一样'); process.exit(bad ? 1 : 0)
}
