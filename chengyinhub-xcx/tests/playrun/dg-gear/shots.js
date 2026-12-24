// 真的 pages/play 在无头浏览器里：宠物模式里开设置、背包、状态卡，看后面还在不在、动没动。用 dice/m7-n 的整屏工具。
// 先 git fetch origin dice/m7-n proto/dice-run（各带 :refs/remotes/origin/…）。node shots.js 主题 [输出目录] [--sky] [--root 小程序目录]；--sky 只是把页面的 Skyline 开关打开，层级仍按浏览器算
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process')
const X = path.join(__dirname, '../../..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'gear-')), av = process.argv.slice(2), sky = av.includes('--sky'), ri = av.indexOf('--root'), root = ri < 0 ? X : path.resolve(av.splice(ri, 2)[1])
process.on('exit', () => fs.rmSync(T, { recursive: true, force: true }))
const [look = 'stardust', out] = av.filter((a) => a[0] !== '-')
for (const f of ['shoot.js', 'pack.js', 'inpage.js']) fs.writeFileSync(path.join(T, f), execFileSync('git', ['show', 'origin/dice/m7-n:chengyinhub-xcx/tests/playrun/m7-n/' + f], { cwd: X, maxBuffer: 1 << 28 }))
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('工具变了：' + a); return s.replace(a, () => b) }
let s = fs.readFileSync(T + '/shoot.js', 'utf8'); s = s.slice(0, s.indexOf('\n;(async () => {')) + '\nmodule.exports = { proto, story, build, launch, pets, mini }\n'
s = swap(s, "STATES = require('./states.js')", 'STATES = global.STATES'); s = swap(s, 'H = 844', 'H = 867'); fs.writeFileSync(T + '/shoot.js', s)
let pk = fs.readFileSync(T + '/pack.js', 'utf8'); pk = swap(pk, '(over.has(f) ? over.get(f) : read(f, ...a))', "(over.has(f) ? over.get(f) : /back-guard.index\\.wxml$/.test(String(f)) ? shim(read(f, 'utf8')) : read(f, ...a))"); fs.writeFileSync(T + '/pack.js', pk)
const res = []
const page = (m, f) => m.ev('(' + f + ')(window.M7N.self)')
const PANELS = { 设置: ['(p) => p.openPSheet("settings")', '(p) => p.closePSheet()'], 背包: ['(p) => p.openThemeBackpack()', '(p) => p.closeThemeBackpack()'], 状态: ['(p) => p.openCharOverlay()', '(p) => p.closeCharOverlay()'] }
global.STATES = { 宠物: { prep(v) { v.dice(15); v.op('start', { pet: 'peng' }); v.op('points', { hp: 5, sta: 8, luck: 2 }) }, async mini(m) {
  const snap = async (n) => { await m.ev(() => window.SHOT.run(0)); await m.ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); const b = await m.page.screenshot(); if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, n + '-' + look + (sky ? '-sky' : '') + '.png'), b) } return b }
  await m.until("d.storyIntro.show && d.dice.ready || d.dice.scene === 'story'", '出发页或正文'); if (await m.is('d.storyIntro.show')) await m.tap('.st-intro__go')
  await m.until("d.dice.scene === 'story'", '进故事'); await m.adv(1200, 64); if (await m.is('d.chapterGate.show')) { await m.adv(2600, 64); await page(m, '(p) => p.continueChapterGate()'); await m.until('!d.chapterGate.show', '正文') }
  await m.until("M.part('run-pet') && !d.chEnter", '它走进来'); await m.adv(3000, 64)
  if (sky) await page(m, '(p) => p.setData({ sky: true })')
  await page(m, "(p) => p.onDicePet({ currentTarget: { dataset: { do: 'open' } } })"); await m.until("d.dice.scene === 'pet'", '宠物模式'); await m.adv(6000, 48); await snap('宠物模式')
  await m.ev(() => { const M = window.M7N, c = M.part('run-pet-mode'), g = c.selectComponent('#pet'); window.G0 = { c, g, k: c.k, cv: g._cv, says: 0 }; for (const n of ['open', 'shut', 'come', 'say']) { const f = c[n]; c[n] = (...a) => { window.G0.says += 1; return f.apply(c, a) } } })
  await m.ev(() => { window.LIFE = (x, k) => (x.__inst.def.page[k] || []).forEach((f) => f.call(x)) })
  const now = () => m.ev(() => { const M = window.M7N, c = M.part('run-pet-mode'), g = c.selectComponent('#pet'), o = window.G0, cs = getComputedStyle(document.querySelector('.dice-stage')); let e = document.elementFromPoint(195, 700), up = ''; while (e) { up += ' ' + (typeof e.className === 'string' ? e.className : ''); e = e.parentElement || (e.getRootNode && e.getRootNode().host) }
    return { same: c === o.c && g === o.g && c.k === o.k && g._cv === o.cv && c.data.on, seen: cs.visibility === 'visible' && cs.opacity === '1' && !!document.querySelector('.dice-bar'), over: / play-over/.test(up), t: c.k.now(), calls: o.says, px: g._cv.toDataURL().length + ':' + [...g._cv.toDataURL()].reduce((h, x) => (h * 31 + x.charCodeAt(0)) | 0, 0) } })
  const ok = (v, why) => { if (!v) throw new Error(why) }
  const odd = await m.ev(() => { const [a, b] = ['.play:not(.play-over)', '.play-over'].map((q) => { const o = {}; for (const [k, v] of document.querySelector(q).computedStyleMap()) if (/^(--|color$|font)/.test(k)) o[k] = String(v); return o }); return [Object.keys(a).filter((k) => k.startsWith('--')).length, ...new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => a[k] !== b[k]))] })
  ok(odd[0] > 50 && odd.length === 1, '搬出来以后颜色、字号变了：' + odd.join(' ')); res.push('面板拿到的变量和原来一样，' + odd[0] + ' 个')
  for (const [n, [on, off]] of Object.entries(PANELS)) for (let i = 1; i <= 3; i++) {
    const w = n + '第 ' + i + ' 次：'; await page(m, on); await m.adv(500, 32); const a = await now(); ok(a.same, w + '宠物模式拆了或画布还了'); ok(a.seen, w + '后面不见了'); ok(a.over, w + '面板没在最上面')
    if (i === 2) { await m.ev(() => { const o = window.G0; for (const x of [o.c, o.g]) window.LIFE(x, 'hide') }); await m.adv(400, 32); await m.ev(() => { for (const x of [window.G0.c, window.G0.g]) window.LIFE(x, 'show') }) }
    await m.adv(900, 32); const b = await now(); ok(b.t === a.t && b.px === a.px && b.calls === a.calls, w + '后面还在动 ' + JSON.stringify([a, b])); if (i === 1) await snap(n)
    await page(m, off); await m.adv(600, 32); const c = await now(); ok(c.same && c.seen && !c.over, w + '收起后不对 ' + JSON.stringify(c)); ok(c.t > b.t && c.t - b.t < 700, w + '没从停的那一格接着走'); ok(c.calls === b.calls, w + '又进场或又说话了'); res.push(w + '好，停住时钟 ' + (b.t - a.t) + '，收起后走了 ' + (c.t - b.t) + ' 毫秒')
  }
} } }
process.env.GIT_DIR = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: X, encoding: 'utf8' }).trim(); process.argv.push('--root', root); const tool = require(T + '/shoot.js')
;(async () => { const P = tool.proto(), ctx = { proto: P, story: tool.story(P), html: tool.build().html }, br = await tool.launch(); ctx.pets = await tool.pets(P, br)
  const r = await tool.mini(br, ctx, '宠物', look, { pal: 'default' }); await br.close(); console.log(res.join('\n')); if (r.bad) process.exitCode = 1; console.log(r.bad || '好', [...new Set((r.notes.errors || []).concat(r.notes.rep.e || [], r.notes.rep.err || []))].slice(0, 5)) })().catch((e) => { console.error(e); process.exit(1) })
