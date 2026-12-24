'use strict'
// 真页面走到结局：带经纬度的先演路线图再到护照；一站都不带的直接护照；画不出来、半路返回都接得住
const test = require('node:test'), assert = require('node:assert/strict'), { open, sleep } = require('./kit.js'), { component } = require('./mount.js')
const GO = { rolls: [15, 19, 18], ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } }, geo = (d) => d.nodes.forEach((n, i) => { n.latitude = .001 + i * .001; n.longitude = .001 + (i % 3) * .0007 })
async function end(t, o, then) {
  const w = await open({ ...GO, ...o }); if (then) then(t); t.after(() => w.close()); const roll = async (kind) => { if (kind) w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } }); const k = kind || 'start'; await w.tap('run-duel'); await w.until(() => w.run[k], '掷出'); if (!w.run[k].final) await w.tap('run-duel', 1); await w.tap('run-duel') }
  await w.enter(); await roll(); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事')
  for (const kind of ['mid', 'end']) { for (let g = 0; w.run.canRoll !== kind || w.scene !== 'story'; g++) { assert.ok(g < 20, '走不到'); if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop(); await sleep(150) } await roll(kind); await w.until(() => w.scene !== 'duel', '掷完') }
  if (w.scene === 'ending') await w.tap('story-ending'); await w.until(() => w.page.data.chapterParas.some((p) => p.text === '故事讲完了。'), '讲结局'); w.page.onStoryDone(); await w.until(() => w.scene === 'ending', '最后一屏')
  w.scenes = () => w.log.filter((l) => /^view (ending|map|passport|card)/.test(l)).map((l) => l.slice(5).split('/')[0]).filter((s, i, a) => s !== a[i - 1]); return w
}
const hold = (t) => { const was = component.before; t.after(() => { component.before = was }); const set = component.before; component.before = (name, k) => { if (set) set(name, k); if (name === 'run-map') k._mount = () => {} } }   // 这里没有画布：让它挂着，走到哪由用例说

test('最后一掷 → 结局讲完 → 路线图 → 护照', async (t) => {
  const w = await end(t, { body: geo }, hold); await w.tap('story-ending'); await w.until(() => w.scene === 'map', '路线图'); assert.equal(w.page.data.dice.lock, true); assert.equal(w.page.data.dice.veil, true)
  const s = w.stage.c, kid = () => s.kids['run-map'], say = (step) => kid().triggerEvent('act', { type: 'map', payload: { step, x: 100, y: 200 } }); assert.ok(kid(), '真的 run-map 没挂上'); assert.equal(kid().data.data.stops.length, 8); assert.equal(kid().data.data.stops[1].lat, .002); assert.ok(s.kids['story-ending'], '结局那一屏要留到缩完')
  say('up'); assert.match(s.data.leaf, /translate\(.*scale/); kid().triggerEvent('done', {}); await w.until(() => w.scene === 'passport', '护照'); assert.equal(s.data.d['run-map'].out, undefined); assert.equal(s.data.leaf !== '', true)
  await w.until(() => !s.data.d['run-map'] || s.data.d['run-map'].out, '护照出来了就收拢'); if (kid()) say('gone'); assert.equal(s.data.d['run-map'], undefined); assert.equal(s.data.leaf, ''); assert.deepEqual(w.scenes().slice(-3), ['ending', 'map', 'passport'])
})
test('半路返回到故事最后，再点从头演，结局那一屏不带着上回缩小的样子', async (t) => {
  const w = await end(t, { body: geo }, hold); await w.tap('story-ending'); await w.until(() => w.scene === 'map', '路线图'); w.stage.c.kids['run-map'].triggerEvent('act', { type: 'map', payload: { step: 'up', x: 1, y: 1 } })
  assert.equal(w.page._diceBack(), true); await w.until(() => w.scene === 'read', '返回'); assert.equal(w.stage.c.kids['run-map'].data.data.warm, true, '只剩先备着的那份'); assert.equal(w.stage.c.data.leaf, ''); assert.equal(w.page.data.dice.veil, false); w.page._diceTail(); await w.until(() => w.scene === 'map', '再演一遍')
})
test('这台手机画不出来：直接到护照', async (t) => { const w = await end(t, { body: geo }); await w.tap('story-ending'); await w.until(() => w.scene === 'passport', '护照'); assert.ok(w.log.includes('page map-done')) })
test('没有一站带经纬度：不演路线图', async (t) => { const w = await end(t); await w.tap('story-ending'); await w.until(() => w.scene === 'passport', '护照'); assert.ok(!w.scenes().includes('map')) })
