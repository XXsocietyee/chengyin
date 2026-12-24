'use strict'
// 返回：宠物模式、小游戏、背包、地图、恢复球、掷骰这几屏按返回，要先回到故事里刚才那一行；再验收起、睡着、快到站几种状态退出重进、离开页面后不留定时器。
// 左上角返回、边缘侧滑、安卓返回键走的是同一套：wxml 里第一个 show 为真的守卫（cy-back-guard）。这里真的算守卫的条件，再叫它绑的方法。
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(path.resolve(process.env.ROOT), 'chengyinhub-xcx')
const _c = Module.prototype._compile
Module.prototype._compile = function (src, file) { return _c.call(this, /playrun[\\/]components[\\/]run-(pet|ground)[\\/]/.test(file) ? src.replace(/\.node\(\)/g, '.fields({ node: true })') : src, file) }
const L = require('./lib.js'), { open, opening, act, sleep, D, must, run, end, calm } = L
const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const guards = [...src.matchAll(/<cy-back-guard\b([^>]*?)\/>/g)].map((m) => ({ show: /show="\{\{([\s\S]*?)\}\}"/.exec(m[1])[1], back: /bind:back="(\w+)"/.exec(m[1])[1], pri: +(/priority="\{\{(\d+)/.exec(m[1]) || [0, 0])[1], off: /wx:if="\{\{sky\}\}"/.test(m[1]) }))
// 没有的字段在 wxml 里就是空，不报错
const soft = (o) => (o && typeof o === 'object' ? new Proxy(o, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : t[k] === undefined ? '' : t[k]) }) : o)
const calc = (e, d) => { try { return !!new Function('d', 'with(d){return (' + e + ')}')(soft(d)) } catch (x) { throw new Error('守卫的条件算不出：' + x.message) } }
/** 现在按系统返回，谁接 */
const who = (w) => { const on = guards.filter((g) => !g.off && calc(g.show, w.page.data)).sort((a, b) => b.pri - a.pri); return on.map((g) => g.back) }
const sys = (w) => { const h = who(w)[0]; if (!h) return '没人接（直接退出主题）'; w.page[h](); return h }
const mode = (w) => w.stage.c.kids['run-pet-mode'], corner = (w) => w.stage.c.kids['run-pet']
const where = (w) => w.scene + (w.page.data.leavePop.show ? '+问要不要离开' : '') + (w.page.data.storyMap ? '+地图' : '') + (w.page.data.themeBackpackOpen ? '+背包' : '')
const LINE = /scroll|paraLimit|chapterParas|chapterFull$|intoView/i
async function start(o) { const w = await open(Object.assign({ rolls: [15] }, o)); const set = w.page.setData; w.moved = []; w.page.setData = (p, cb) => { Object.keys(p).forEach((k) => { if (w.rec && LINE.test(k)) w.moved.push(k) }); set(p, cb); if (w.stage.c && Object.keys(p).some((k) => k.startsWith('dice.page'))) w.stage.c.setData({ page: w.page.data.dice.page }) }; await (o && o.ball ? opening(w).catch(() => {}) : opening(w)); await w.until(() => D(w).name, '宠物资料'); w.page.setData({ chEnter: '', 'chapterGate.show': false }); w.page._chEnterPending = null; await sleep(500); return w }
const toPet = async (w) => { w.page.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => w.scene === 'pet' && mode(w) && mode(w).data.on, '宠物模式') }

run('宠物模式按系统返回 → 故事，不动那一行，不自动再开', async () => {
  const w = await start(); w.rec = 1; await toPet(w); const h = sys(w); await w.until(() => w.scene === 'story', '回故事'); await sleep(500)
  must(w.scene === 'story' && !w.page.data.leavePop.show, where(w)); must(!w.moved.length, '动了 ' + [...new Set(w.moved)]); await toPet(w); w.close(); return h + ' → 故事；再点能进'
})
run('宠物模式里开着小游戏按返回 → 故事，再点能玩', async () => {
  const w = await start(); w.page.setData({ nextNode: { ...w.page.data.nextNode, lat: 31.2, lng: 121.4 }, flowCompass: { needle: 0, state: 'here' } }); w.page._loc = { latitude: 31.2, longitude: 121.4 }
  const r = { ...w.run, leg: { stop: 1, thing: 'gate', part: '', play: 'strike', count: 5, paper: 'note' }, deeds: [] }; w.page._dicePet.run(r); w.rec = 1; await toPet(w); const m = mode(w); await sleep(600)
  const go = () => { const c = mode(w); const f = c.play && c.play.length < 3 ? c.play : c.start; if (!f) throw new Error('没有开始'); f.call(c) }; go(); await sleep(120); must(mode(w).gs, '小游戏没开起来 face=' + m.data.face)
  sys(w); await w.until(() => w.scene === 'story', '回故事'); await sleep(200); must(!m.k && !m.gs, '钟没停'); must(!w.moved.length, '动了 ' + w.moved); await toPet(w); must(!mode(w).gs, '自动又开了'); w.page._dicePet.run(r); await sleep(500); go(); await sleep(100); must(mode(w).gs, '再点不能玩'); w.close(); return '好'
})
run('宠物模式的组件还没挂上来就按返回', async () => {
  const w = await start(); await toPet(w); const s = w.stage.c.selectComponent; w.stage.c.selectComponent = (id) => (id === '#run-pet-mode' ? null : s(id)); sys(w); await sleep(80); const at = where(w); w.stage.c.selectComponent = s; w.close(); must(!/离开/.test(at), at); return at
})
run('故事里开背包按返回', async () => { const w = await start(); w.page.openThemeBackpack(); const g = who(w); const at = where(w); w.page.closeThemeBackpack(); await sleep(60); const b = where(w); w.close(); must(b === 'story', b); must(!g.includes('openLeaveConfirm'), '整页守卫没让位'); return at + ' → ' + b + '；页面守卫让位给背包自己的：' + (g.join() || '无') })
run('宠物模式里开背包，关掉以后在哪', async () => { const w = await start(); await toPet(w); w.page._dicePet.bag(); const at = where(w); w.page.closeThemeBackpack(); await sleep(60); const b = where(w); w.close(); return at + ' → ' + b })
run('故事里开地图按系统返回', async () => { const w = await start(); w.page.setData({ fmNodes: [{ lat: 31, lng: 121 }] }); w.rec = 1; w.page.openStoryMap(); const h = sys(w); await sleep(60); const b = where(w); const mv = w.moved.join(); w.close(); must(b === 'story', b); must(!mv, mv); return h + ' → ' + b })
run('恢复球按返回 → 应该回故事', async () => {
  const w = await start({ ball: 1, patch: (r) => { if (r.stat && r.phase === 'PLAY') { r.zero = ['hp']; r.stat.hp = 0 } } }); await w.until(() => w.scene === 'ball', '恢复球', 6000).catch(() => {}); must(w.scene === 'ball', '没到恢复球 ' + where(w)); const h = sys(w); await sleep(80); const at = where(w); w.close(); must(!/离开/.test(at) && /^story/.test(at), h + ' → ' + at); return at
})
run('路上掷骰按返回（记一下，不在业主点名的几屏里）', async () => { const w = await start(); let g = 0; while (w.run.canRoll !== 'mid' && g++ < 7) await w.stop(); act(w, 'open-roll', { kind: 'mid', from: null }); await w.until(() => w.scene === 'duel', '掷骰'); const h = sys(w); const at = where(w); w.close(); return h + ' → ' + at })
run('支线的题按返回 → 应该回故事', async () => {
  const w = await open({ rolls: [15, 19, 18] }); await opening(w); await L.walk(w, 3); await L.roll(w, 'mid'); await sleep(80); act(w, 'open-question', { where: 'side' }); await w.until(() => w.scene === 'quiz' && w.stage.c.kids['q-shell'], '支线题'); await sleep(200)
  const h = sys(w); await sleep(80); const at = where(w), own = w.stage.c.kids['q-shell'] && typeof w.stage.c.kids['q-shell'].onClose; w.close(); must(!/离开/.test(at), h + ' → ' + at + '（题自己的返回方法 onClose：' + own + '）'); return at
})
run('收起 → 宠物模式 → 回来还收着', async () => { const w = await start(); corner(w).onFold(); await toPet(w); sys(w); await w.until(() => w.scene === 'story' && corner(w), '回'); await sleep(300); const t = corner(w).data.tucked; w.close(); must(t, '展开了'); return '还收着' })
run('睡着 → 掷骰 / 宠物模式 → 回来是醒的，之后还会再睡', async () => {
  const w = await start(); const seen = []; const tap = (c) => { const f = c.act; c.act = (...a) => { seen.push(a[0]); return f.apply(c, a) } }; tap(corner(w)); await w.until(() => seen.includes('sleep'), '睡着', 9000); await toPet(w); sys(w); await w.until(() => w.scene === 'story' && corner(w), '回'); seen.length = 0; tap(corner(w)); await sleep(500); must(!seen.includes('sleep'), '回来还睡'); await w.until(() => seen.includes('sleep'), '再睡', 9000); w.close(); return '好'
})
run('快到站 → 宠物模式 → 回来接着闻，不重复说', async () => {
  const w = await start(), said = []; const spy = () => { const c = corner(w), f = c.say, a = c.act; c.say = (...x) => { said.push('说'); return f.apply(c, x) }; c.act = (...x) => { said.push(x[0]); return a.apply(c, x) } }
  w.page.setData({ nextNode: { ...w.page.data.nextNode, lat: 31.2, lng: 121.4 } }); spy(); w.page._loc = { latitude: 31.2005, longitude: 121.4 }; w.page._dicePet.locate(); await w.until(() => said.includes('sniff'), '闻', 6000); await sleep(500); const a = said.join(); said.length = 0
  await toPet(w); sys(w); await w.until(() => w.scene === 'story' && corner(w), '回'); spy(); await sleep(500); w.close(); must(said.includes('sniff'), '不闻了 ' + said); must(!said.includes('说'), '又说了一遍'); return a + ' ｜ 回来 ' + said.join()
})
run('离开页面后：不再写页面、不留定时器', async () => {
  const live = new Set(), S = global.setTimeout, C = global.clearTimeout, I = global.setInterval, CI = global.clearInterval
  const w = await start(); global.setTimeout = (f, ms, ...a) => { const id = S((...b) => { live.delete(id); f(...b) }, ms, ...a); live.add(id); id.__at = new Error().stack; return id }; global.clearTimeout = (id) => { live.delete(id); C(id) }; global.setInterval = (f, ms) => { const id = I(f, ms); live.add(id); id.__at = new Error().stack; return id }; global.clearInterval = (id) => { live.delete(id); CI(id) }
  await toPet(w); await sleep(100); sys(w); await sleep(10); w.page._playDisposed = true; w.page._diceFree(); w.stage.c.gone(); let n = 0; const set = w.page.setData; w.page.setData = (p, cb) => { if (Object.keys(p).some((k) => /^dice|walkPill/.test(k))) n += 1; set(p, cb) }; await sleep(20)
  const left = [...live].filter((id) => /dice-|playrun/.test(id.__at || '')); await sleep(400); global.setTimeout = S; global.clearTimeout = C; global.setInterval = I; global.clearInterval = CI; must(!n, '离开后还写了 ' + n + ' 次'); must(!left.length, '还留着 ' + left.length + ' 个：' + left.map((x) => (/(dice-[\w.]+|playrun\/[\w/.-]+):\d+/.exec(x.__at) || [])[0])); return '干净'
})
end()
