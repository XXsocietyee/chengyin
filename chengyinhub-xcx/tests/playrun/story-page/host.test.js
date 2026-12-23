'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path')
const RUN = path.join(__dirname, '../../../pages/playrun')
const CT = process.env.DICE_CONTRACT || path.join(__dirname, '../../../../contract/dice-run')
const { createHost } = require(path.join(RUN, 'story/host.js')), P = require(path.join(RUN, 'story/place.js'))
const { createRunApi } = require(path.join(RUN, 'core/run-api.js')), { fakeClock } = require(path.join(RUN, 'core/clock.js'))
const mock = require(path.join(CT, 'mock-server.js'))
const tick = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)) }
let users = 0

/** 一个假的故事页：正文照站序铺，做完的站留记号。掷骰那一屏用脚本代替，请求走真的 run-api 和假服务器 */
function setup(dice, o = {}) {
  const user = 'page' + (++users), topicId = o.topic == null ? 1 : o.topic, clock = fakeClock(), data = {}, log = []
  const call = (m, p, q) => mock.call(user, m, p, Object.fromEntries(Object.entries(q || {}).map(([k, v]) => [k, String(v)])))
  if (dice) call('POST', '/dev/dice', { n: dice.join(',') })
  const send = async (url, m, q) => { log.push(m + ' ' + url.split('/').pop()); if (o.net && o.net()) throw { errMsg: 'fail' }; return call(m, url, q) }
  let host
  const set = (patch) => Object.keys(patch).forEach((k) => { const ks = k.split('.'); let t = data; ks.slice(0, -1).forEach((x) => { t = t[x] = Object.assign({}, t[x]) }); t[ks[ks.length - 1]] = patch[k] })
  const api = createRunApi({ send, topicId, onRun: (r) => host && host.onRun(r) })
  const page = { lock: (on) => log.push(on ? 'lock' : 'unlock'), relay() { lay() }, open: (k) => log.push('open ' + k), tell: (w) => log.push('tell ' + w) }
  host = createHost({ clock, api, set, page, reduced: !!o.reduced })
  const lay = () => { const r = host.run(); if (!r || !r.enabled) return; const list = []; r.answers.forEach((a) => { list.push({ kind: 'stopdone', nodeId: a.nodeId, name: '第' + a.stop + '站' }); for (let i = 1; i < 4; i++) list.push({ kind: 'text', bk: a.stop + '-' + i, text: a.stop + '-' + i + '。' }) }); host.laid(list, r.road.chapterId) }
  const dev = async (p, q) => { call('POST', '/dev/' + p, Object.assign({ topicId }, q)); const w = host.refresh(); await tick(); return w }
  const fall = async (dir) => { assert.ok(String(data.fall).startsWith(dir + '#'), '没有' + dir + '：' + data.fall); clock.adv(600); host.fallen(dir); await tick() }
  const out = async () => { await tick(); await fall('up'); clock.adv(500); await tick() }
  return { host, data, log, api, clock, dev, fall, out, tick, call }
}
/** 开局一掷加分点 */
async function begin(s) {
  await s.host.refresh(); await s.tick(); assert.equal(s.data.stage.kind, 'first'); assert.equal(s.data.stage.hold, true); await s.fall('down'); assert.equal(s.data.stage.hold, false)
  let r = (await s.api.start('peng')).run; if (r.phase === 'POINTS') r = (await s.api.points(r.suggest)).run
  s.host.stageDone({ kind: 'first' }); await s.out(); assert.equal(s.data.stage, null); return r
}
async function walk(s, till) { let g = 0; while (!till(s.host.run())) { assert.ok(g++ < 30, '走不到'); const r = s.host.run(); if (s.data.stage) { assert.equal(s.data.stage.kind, 'heal'); await s.fall('down'); await s.api.heal(r.zero.length > 1 ? 'all' : r.zero[0]); s.host.stageDone({ kind: 'heal' }); await s.out(); continue } await s.dev('stop', { kind: 'image' }) } }

test('从开局到结局：倒下、掷、立起，先后不乱，最后停在结局', async () => {
  const s = setup([15, 19, 18]); await begin(s); assert.ok(s.log.includes('open start'))
  await walk(s, (r) => r.canRoll === 'mid'); assert.equal(s.data.mid.d.state, 'idle'); assert.equal(s.data.side, null)
  const p = s.host.run().place; assert.equal(s.data.mid.d.text, p.afterStop + '-' + p.afterLine + '。')
  s.host.act('open-roll', { kind: 'mid', from: { x: 1, y: 2, w: 28 } }); assert.equal(s.data.mid.d.state, 'opening'); assert.deepEqual(s.data.stage.from, { x: 1, y: 2, w: 28 }); assert.equal(s.log[s.log.length - 1], 'lock')
  await s.fall('down'); await s.api.roll('mid'); assert.equal(s.data.mid.d.die, null, '掷完还没演完就露了点数')
  s.host.stageDone({ kind: 'mid' }); await s.out(); assert.equal(s.data.mid.d.state, 'done'); assert.equal(s.data.mid.d.die.n, 19); assert.ok(s.data.side.title); assert.equal(s.data.side.state, 'idle'); assert.equal(s.log.filter((x) => x === 'open start').length, 1)
  await walk(s, (r) => r.canRoll === 'end'); assert.equal(s.data.end.state, 'idle'); s.host.act('open-roll', { kind: 'end' }); await s.fall('down'); await s.api.roll('end'); assert.equal(s.data.ending, null, '没演完就给了结局')
  s.host.stageDone({ kind: 'end' }); await s.out(); assert.ok(s.log.includes('open ending')); assert.equal(s.data.ending.version, 'whole'); assert.equal(s.host.busy, ''); assert.equal(s.log.filter((x) => x === 'lock').length, s.log.filter((x) => x === 'unlock').length)
})
test('路上没掷过：没有支线，接下来照走', async () => { const s = setup([15, 6, 6, 6]); await begin(s); await walk(s, (r) => r.canRoll === 'mid'); s.host.act('open-roll', { kind: 'mid' }); await s.fall('down'); let r = (await s.api.roll('mid')).run; if (r.phase === 'ASK') r = (await s.api.accept('mid')).run; s.host.stageDone({ kind: 'mid' }); await s.out(); assert.equal(s.data.side, null); assert.equal(s.data.mid.d.die.ok, false); assert.ok(s.data.mid.d.miss) })
test('问要不要重掷时杀掉重进：自己打开那一屏，骰子不露点数', async () => {
  const s = setup([15, 6, 2]); await begin(s); await walk(s, (r) => r.canRoll === 'mid'); s.host.act('open-roll', { kind: 'mid' }); await s.fall('down'); const r = (await s.api.roll('mid')).run; assert.equal(r.phase, 'ASK'); s.data.stage = null; s.host.free()
  const again = createHost({ clock: s.clock = fakeClock(), api: s.api, set: (q) => Object.assign(s.data, q), page: { lock() {}, relay() {}, open() {}, tell() {} } }); await again.refresh(); await s.tick(); assert.equal(s.data.stage.kind, 'mid')
})
test('断网没掷成、玩家退出来：骰子还能点，滚动解锁，不算掷过', async () => {
  let down = false; const s = setup([15, 19], { net: () => down }); await begin(s); await walk(s, (r) => r.canRoll === 'mid'); s.host.act('open-roll', { kind: 'mid' }); await s.fall('down'); down = true; const a = await s.api.roll('mid'); assert.equal(a.ok, false); s.host.stageQuit('net'); await s.out(); assert.equal(s.data.mid.d.state, 'idle'); assert.ok(s.log.includes('tell net')); assert.equal(s.log[s.log.length - 1], 'unlock')
  down = false; assert.equal(await Promise.race([s.host.act('open-roll', { kind: 'mid' }), s.tick().then(() => 'opened')]), 'opened'); assert.equal(s.data.stage.kind, 'mid')
})
test('连点、动画没回话都不会卡住', async () => {
  const s = setup([15, 19]); await begin(s); await walk(s, (r) => r.canRoll === 'mid'); s.host.act('open-roll', { kind: 'mid' }); assert.equal(await s.host.act('open-roll', { kind: 'mid' }), false)
  s.clock.adv(900); await s.tick(); assert.equal(s.data.stage.hold, false); s.host.stageDone({ kind: 'mid' }); await s.tick(); s.clock.adv(900); await s.tick(); assert.equal(s.host.busy, '')
})
test('没配掷骰的旧主题：只读一次状态，什么都不放', async () => { const s = setup(null, { topic: 0 }); await s.host.refresh(); await s.tick(); assert.equal(s.host.run().enabled, false); assert.deepEqual(s.log, ['GET state']); assert.equal(s.data.stage, undefined); s.host.laid([{ kind: 'text', text: 'a' }], '1'); assert.equal(s.data.mid, null); assert.equal(s.data.on, false) })
test('接着上次：回到服务器记着的那一站那一章；走完了没有', async () => { const s = setup([15, 19, 18]); await s.host.refresh(); assert.equal(s.host.resumeAt(), null); await begin(s); await s.dev('stop', { kind: 'image' }); const a = s.host.resumeAt(); assert.equal(a.nodeId, s.host.run().road.nodeId); assert.ok(a.chapterId) })
test('段落 key：认章、认站，别的章里同名的不算', () => {
  const run = { place: { afterStop: 2, afterLine: 9, afterKey: 'k', afterChapter: '' }, answers: [{ stop: 1, nodeId: 'a' }, { stop: 2, nodeId: 'b' }] }
  const t = (bk) => ({ kind: 'text', bk, text: bk }), d = (nodeId) => ({ kind: 'stopdone', nodeId })
  assert.equal(P.midAt(run, [t('k'), d('a'), t('k'), d('b'), t('x'), t('k'), t('k'), t('y'), d('c'), t('k')], '7'), 6)
  run.place.afterChapter = '8'; assert.equal(P.midAt(run, [d('b'), t('k')], '7'), -1); assert.equal(P.midAt(run, [t('x'), t('k')], '8'), 1)
  run.place = { afterStop: 2, afterLine: 9, afterKey: '', afterChapter: '' }; assert.equal(P.midAt(run, [d('b'), t('1'), t('2')], '7'), 2); assert.equal(P.midAt(run, [d('a'), t('1')], '7'), -1); assert.equal(P.midAt(run, [d('b')], '7'), 0)
})
