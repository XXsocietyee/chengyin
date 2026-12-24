'use strict'
// 宠物模式里开设置、背包、状态卡：后面还是宠物模式，停住、收起接着走。真的故事页 + 真的 run-stage、run-pet-mode。看得见的那一半在 shots.js（真浏览器）。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), read = (f) => fs.readFileSync(path.join(X, 'pages/play', f), 'utf8')
const Module = require('node:module'), compile = Module.prototype._compile
Module.prototype._compile = function (src, file) { return compile.call(this, /playrun[\\/]components[\\/]run-(pet|ground)[\\/]/.test(file) ? src.replace(/\.node\(\)/g, '.fields({ node: true })') : src, file) }
const { open, sleep } = require('../story-page/kit.js'), W = require('../pet/lib/wxml.js')
const PANELS = { 设置: [(p) => p.openPSheet('settings'), (p) => p.closePSheet()], 背包: [(p) => p.onDicePet({ currentTarget: { dataset: { do: 'bag' } } }), (p) => p.closeThemeBackpack()], 状态: [(p) => p.setData({ 'charOv.show': true }), (p) => p.closeCharOverlay()], 奖励: [(p) => p.setData({ 'journeyRewards.show': true }), (p) => p.setData({ 'journeyRewards.show': false })], 提示: [(p) => p.setData({ 'helpPanel.show': true }), (p) => p.setData({ 'helpPanel.show': false })] }

async function inPet(t) {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); const p = w.page, set = p.setData
  p.setData = (q, cb) => { set(q, cb); if (w.stage.c && Object.keys(q).some((k) => k.startsWith('dice.page'))) w.stage.c.setData({ page: p.data.dice.page }) }
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事'); await w.until(() => p.data.dice.name, '资料到了')
  p.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => w.scene === 'pet', '宠物模式'); const c = w.stage.c.kids['run-pet-mode']; await w.until(() => c.data.on && !c.coming, '它出来了'); return { w, p, c }
}

test('每样面板开关三次：不拆、钟停在那一格、收起接着走、不重新进场不重新说话', async (t) => {
  const { w, p, c } = await inPet(t), k = c.k, calls = []; for (const n of ['open', 'shut', 'come']) { const f = c[n]; c[n] = (...a) => { calls.push(n); return f.apply(c, a) } }
  for (const [name, [on, off]] of Object.entries(PANELS)) for (let i = 1; i <= 3; i++) {
    const why = name + '第 ' + i + ' 次'; on(p); await w.until(() => c.data.ice, why + '停住'); const a = k.now(); await sleep(60); assert.equal(k.now(), a, why + '：钟还在走')
    assert.equal(w.stage.c.kids['run-pet-mode'], c); assert.equal(w.scene, 'pet'); off(p); await w.until(() => !c.data.ice, why + '接着走'); assert.equal(c.k, k, why + '：计时重来了'); await sleep(30); assert.ok(k.now() > a && k.now() - a < 2000, why + '：没从那一格接着走')
  }
  assert.deepEqual(calls, []); assert.equal(c.live, true)
})

test('面板开着切后台再回来还是停着；在后台收起，回来才走', async (t) => {
  const { w, p, c } = await inPet(t), life = (n) => { const f = PAGE[n]; f.call(c) }, k = c.k
  p.openPSheet('settings'); await w.until(() => c.data.ice, '停住'); const a = k.now(); life('hide'); await sleep(20); life('show'); await sleep(40); assert.equal(k.now(), a, '面板还开着就走了')
  life('hide'); p.closePSheet(); await w.until(() => !c.data.ice, '收起'); await sleep(30); assert.equal(k.now(), a, '在后台走了'); life('show'); await sleep(20); assert.ok(k.now() > a)
})
let PAGE; { const was = global.Component; global.Component = (d) => { PAGE = d.pageLifetimes }; const f = path.join(X, 'pages/playrun/components/run-pet-mode/index.js'); delete require.cache[require.resolve(f)]; require(f); delete require.cache[require.resolve(f)]; global.Component = was }

test('地面：停住时不画、不走；后台回来也不自己走；画布不还', () => {
  let d; const was = global.Component; global.Component = (x) => { d = x }; const f = path.join(X, 'pages/playrun/components/run-ground/index.js'); delete require.cache[require.resolve(f)]; require(f); delete require.cache[require.resolve(f)]; global.Component = was
  const log = [], cv = { requestAnimationFrame: () => 7, cancelAnimationFrame: () => log.push('caf') }, g = Object.assign({}, d.methods, { _s: { pause: () => log.push('pause'), resume: () => log.push('resume') }, _cv: cv, _pace: () => ({ frame() {}, rest() {} }) })
  g._run(); assert.deepEqual(log, ['resume']); g.freeze(true); assert.ok(!g._raf); assert.ok(log.includes('pause')); log.length = 0; d.pageLifetimes.hide.call(g); d.pageLifetimes.show.call(g); assert.ok(!log.includes('resume')); assert.ok(!g._raf); g.freeze(false); assert.ok(log.includes('resume')); assert.equal(g._raf, 7); assert.equal(g._cv, cv)
})

test('层级：开着面板骰子层不藏，两种渲染都一样；面板只有一份，排在骰子层和顶栏后面', () => {
  const page = read('index.wxml').replace('<include src="dice-top.wxml" />', () => read('dice-top.wxml')).replace('<include src="play-topbar.wxml" />', () => read('play-topbar.wxml')).replace(/<include src="theme-backpack\.wxml" \/>/g, '<bag />').replace(/<include src="play-overlays\.wxml" \/>/g, '<char />')
  const base = { chapterFull: true, lookOn: true, kitReady: true, chrome: {}, playKit: {}, album: {}, advancedPlay: {}, journeyRewards: {}, casebook: {}, storyTasks: {}, flowCompass: {}, themeBag: { counts: {} }, dice: { on: true, ready: true, where: 'page', lock: true, scene: 'pet', bar: 'x' } }
  const env = { plim: { head: (l) => l, end: () => true }, img: { one: (x) => x, fit: (x) => x }, lk: { rows: () => [] }, hud: { topBanner: () => '' }, helpHere: { on: () => false }, ring: { svg: () => '' }, slines: {}, pfall: {} }
  const list = (d) => { const o = []; W.walk(W.expand(W.parse(page), { ...base, ...env, ...d }), (n) => { if (n.tag) o.push([n.tag, String((n.at || {}).class || '')]) }); return o }
  for (const sky of [false, true]) for (const d of [{ pSheet: 'settings' }, { themeBackpackOpen: true }]) {
    const l = list({ sky, ...d }), at = (f) => l.map((x, i) => (f(x) ? i : -1)).filter((i) => i >= 0), stage = at((x) => /dice-stage/.test(x[1])), bar = at((x) => /dice-bar/.test(x[1])), over = at((x) => /play-over/.test(x[1]))
    assert.equal(stage.length, 1); assert.doesNotMatch(l[stage[0]][1], /is-hid/, '骰子层藏了，后面会露出故事页'); assert.equal(bar.length, 1, '顶栏还在'); assert.equal(over.length, 1)
    for (const tag of ['bag', 'char', 'proto-sheets']) { const i = at((x) => x[0] === tag); assert.equal(i.length, 1, tag); assert.ok(i[0] > over[0] && over[0] > bar[0] && bar[0] > stage[0], tag + ' 排在前面了') }
  }
  const off = list({ dice: { on: false } }); assert.equal(off.filter((x) => /play-over/.test(x[1])).length, 0); for (const tag of ['bag', 'char', 'proto-sheets']) assert.equal(off.filter((x) => x[0] === tag).length, 1)
  const css = read('index.wxss'), z = (c) => +new RegExp('\\.' + c + ' \\{[^}]*z-index: (\\d+)').exec(css)[1]; assert.ok(z('play-over') > z('dice-stage') && z('play-over') > z('dice-bar') && z('play-over') > 108)
})
