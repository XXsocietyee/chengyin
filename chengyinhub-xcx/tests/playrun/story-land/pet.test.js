'use strict'
// 第 57 条：故事页露出来那一刻起，点右上的头像一下就进宠物模式。每条重开一局，在露出来以后不同的时刻点。
// 没修时：成品图往回飞的那 0.64 秒里点了没人接；入场没走完时进是进了，宠物那一屏透明、按不动；从票夹演着进来的那一层还盖在最上面吃手指。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { start, road, sleep, X, draw } = require('./kit.js')
const wear = (l) => ({ look: { style: l.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + l + ' look-dice' }), tap = (p, what) => p.onDicePet({ type: 'tap', currentTarget: { dataset: { do: what || 'open' } } })
const cls = (d, re) => { let hit = null; const go = (l) => l.forEach((n) => { if (n[1] === '#' || hit) return; if (re.test((n[2] || {}).class || '')) hit = n; else go(n[3]) }); go(draw.tree(draw.PLAY, d, () => null)); return hit && hit[2] }
/** 开一局，正文露出来以后 ms 毫秒做 act */
async function shown(t, ms, act) {
  const w = await start(Object.assign({ cut: true, placed: true }, wear('stardust'))), p = w.page; t.after(() => w.close()); p.data.sky = true
  const load = p.loadData; p.loadData = function () { p.setData({ reducedMotion: false }); return load.apply(p, arguments) }
  let done = null; const set = p.setData; p.setData = (a, cb) => { set(a, cb); if (!done && p.data.order === 'read') { done = {}; setTimeout(() => { done.enter = p.data.chEnter; act(p, w); done.ok = 1 }, ms) } }
  await w.opening(); await w.until(() => done && done.ok, '点过了', 9000); return { w, p, enter: done.enter }
}
for (const [ms, enter] of [[0, 'hold'], [60, 'arm'], [600, 'on'], [2000, 'go'], [4000, '']]) test(`露出来以后 ${ms} 毫秒点头像（入场走到「${enter}」）：当场就进，那一屏看得见、按得动`, async (t) => {
  let at = ''; const { p, enter: was } = await shown(t, ms, (p) => { tap(p); at = p.data.dice.scene }); assert.equal(was, enter, '没点在想要的时候'); assert.equal(at, 'pet', '没有当场进')
  const c = cls(p.data, /\bdice-stage\b.*is-on/); assert.ok(c); assert.doesNotMatch(c.class, /is-late|is-hid/)
})
test('同一时候点罗盘、背包、更多：都当场有', async (t) => {
  const { p } = await shown(t, 0, () => {}); p.toggleSessionTools(); assert.equal(p.data.sessionToolsOpen, true); p.toggleSessionTools(); p.openThemeBackpack(); assert.equal(p.data.themeBackpackOpen, true); p.setData({ themeBackpackOpen: false })
  const was = [p.data.navMap, p.data.mapPopup.show, p.data.storyMap].join(); p.onNavTap(); assert.notEqual([p.data.navMap, p.data.mapPopup.show, p.data.storyMap].join(), was)
})
async function back(t) { const w = await road(wear('stardust')); t.after(() => w.close()); await w.go(); await w.give('choice', true); await w.read(); w.shell.onNext(); await sleep(15); assert.equal(w.page.data.dice.scene, 'quiz', '还在往回飞'); return w }
test('成品图还在往回飞就点头像：先记着、头像马上有样子，飞完自己进；只记一次', async (t) => {
  const w = await back(t), p = w.page, told = []; const tell = w.stage.c.tell; w.stage.c.tell = (n, q) => { if (n === 'pet-open') told.push(p.data.dice.scene); tell.call(w.stage.c, n, q) }
  tap(p); assert.equal(p.data.dice.held, true); assert.match(fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), /dice\.held \? ';opacity:\.6'/); tap(p); tap(p)
  await w.until(() => p.data.dice.scene === 'pet', '自己进', 3000); assert.equal(p.data.dice.held, false); assert.equal(told.filter((s) => s === 'story').length, 1)
  p._dicePet.close(); await w.until(() => p.data.dice.scene === 'story', '回故事', 4000); await sleep(100); assert.equal(p.data.dice.scene, 'story', '又自己进了一次')
})
test('记着的时候按了返回：作废', async (t) => {
  const w = await back(t), p = w.page; tap(p); p.openLeaveConfirm(); assert.equal(p.data.dice.held, false); await w.until(() => p.data.dice.scene === 'story', '飞完', 3000); await sleep(100); assert.equal(p.data.dice.scene, 'story')
})
test('从票夹演着进来的那一层：故事页露出来以后不再接手指，还没露出来照旧接', () => {
  const on = (order) => cls({ enterIn: { on: true, cv: true, pic: '', fade: 1 }, order }, /\benter-in\b/).style
  assert.match(on('read'), /pointer-events:none/); assert.doesNotMatch(on('enter'), /pointer-events/); assert.doesNotMatch(on('dice'), /pointer-events/)
})
