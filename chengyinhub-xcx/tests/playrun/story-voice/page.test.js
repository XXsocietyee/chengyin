'use strict'
// 真的故事页：哪一句定下来、念头认领到想通、宠物让一让、退出再进、翻回前几章、没开微信运动、没开掷骰的一份对照。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, read, walk, sleep, T, SAY, LOW, X } = require('./kit.js'), { may } = require(path.join(X, 'pages/play/utils/story-tail.js'))
const V = require(path.join(X, 'pages/playrun/story/voice.js')), ALL = ['规矩：' + SAY.规矩, '窗外：' + SAY.窗外, '心：' + SAY.心, '门后：有人来过。']

test('按作者排的先后一处一行；血和幸运报给组件', async (t) => {
  const w = await open(); t.after(() => w.close()); await read(w); await w.until(() => w.rows().length === 4, '念头也来了'); assert.deepEqual(w.rows(), ALL)
  const p = w.page.data.chapterParas; assert.ok(p.every((x) => !('src' in x) && !('when' in x) && !('gone' in x)), '只给服务器和页面看的不留在画面数据里'); assert.equal(w.page.data.dice.low, w.run.stat.hp === 1); assert.equal(w.page.data.dice.lit, w.run.stat.luck >= 4)
  w.page.onDiceRun({ detail: { run: Object.assign({}, w.run, { stat: { hp: 1, sta: 3, luck: 4 } }) } }); assert.deepEqual([w.page.data.dice.low, w.page.data.dice.lit], [true, true])
})
test('读过的那句定下来：血变了、服务器换了句子、不给了，都还是它；没读过的换', async (t) => {
  const w = await open(); t.after(() => w.close()); await read(w); w.hear('心'); await sleep(20); assert.equal(w.row('心').v.old, true)
  w.s.hp = 1; w.page.loadData(); await sleep(120); assert.ok(w.rows().includes('心：' + SAY.心)); assert.ok(!w.rows().includes('心：' + LOW)); w.s.none = true; w.page.loadData(); await sleep(120); assert.deepEqual(w.rows().slice(0, 3), ALL.slice(0, 3), '还在原处')
  const q = await open({ hp: 3 }); t.after(() => q.close()); await read(q); q.s.hp = 1; q.page.loadData(); await sleep(120); assert.ok(q.rows().includes('心：' + LOW), '没读过，照现在的血')
})
test('退出再进是同一句，亮的还是亮的，不再出一遍', async (t) => {
  const s = { hp: 3 }, w = await open(s); await read(w); w.hear('窗外', true); w.hear('心'); await sleep(20); const store = w.kept(), { user, done } = w; w.close()
  s.hp = 1; const again = await open(s, { user, done, store }); t.after(() => again.close()); await again.enter(); await again.until(() => again.page.data.chapterParas.some((p) => p.v), '回到故事'); await sleep(40)
  assert.deepEqual([again.row('心').v.text, again.row('心').v.old, again.row('窗外').v.lit, !!again.row('规矩').v.old], [SAY.心, true, true, false])
})
test('翻回前一章：声音、念头都在，还是读过的那句', async (t) => {
  const s = {}, w = await open(s); t.after(() => w.close()); await read(w); await w.until(() => w.rows().length === 4, '念头'); ['规矩', '窗外', '心', 'g:'].forEach((k) => w.hear(k)); await sleep(20); s.hp = 1
  await walk(w, (r) => r.road.now === 3); w.page.onStoryDone(); await w.until(() => w.page.data.chapterPrior.length, '到第二章')
  const v = w.page.data.chapterPrior[0].items.filter((x) => x.v); assert.deepEqual(v.filter((x) => x.kind === 'voice').map((x) => x.v.who + '：' + x.v.text), ALL.slice(0, 3)); assert.equal(v.filter((x) => x.v.k === 'g:door').length, 1); assert.ok(v.every((x) => x.v.old)); assert.deepEqual(w.page.data.chapterPrior[0].items.map((x) => x.k), w.page.data.chapterPrior[0].items.map((_, i) => i))
})
test('念头：读到才出「获得」，只一次；进线索；重铺、重进都不再来', async (t) => {
  const s = {}, w = await open(s); await read(w); await w.until(() => w.row('g:'), '认领到了'); assert.equal(s.sync.filter((x) => x.claim.length).length, 1); assert.deepEqual(w.gains, []); assert.ok(!w.page.data.themeBag.clues.some((c) => c.name === T.name), '没读到，线索里还没有'); await w.page.loadClueBook(); assert.ok(!JSON.stringify(w.page.data.clueBook || {}).includes(T.name) && !JSON.stringify(w.page.data.clueBook || {}).includes(T.desc), '没读到，一个字都不露'); w.page.openClueDrawer(); assert.ok(!w.page.data.clueDrawer.rows.some((r) => r.t === T.desc)); w.page.closeClueDrawer()
  w.hear('g:'); w.hear('g:'); await sleep(30); assert.deepEqual(w.gains, ['获得 门后 有人来过。']); w.page._bagAgain(); assert.ok(!w.page.data.themeBag.clues.some((c) => c.name === T.name), '念头不放进背包那一份'); await w.page.loadClueBook(); assert.deepEqual(w.page.data.clueBook.thoughts.map((x) => x.name), [T.name], '「线索」页后半只出一遍'); await w.again(); assert.equal(w.row('g:').v.old, true); assert.equal(w.rows().filter((x) => x.startsWith('门后')).length, 1); assert.equal(s.sync.filter((x) => x.claim.length).length, 1)
  w.page.openClueDrawer(); assert.ok(w.page.data.clueDrawer.rows.some((r) => r.t === T.desc && r.d === T.name))
  const store = w.kept(), { user, done } = w; w.close(); const b = await open(s, { user, done, store }); t.after(() => b.close()); await b.enter(); await b.until(() => b.row('g:'), '回来'); assert.equal(b.row('g:').v.old, true); assert.deepEqual(b.gains, [])
})
test('走够步：正读到的地方下面一行「想通了」，只一次，重进还在原处', async (t) => {
  const s = { run: 1 }, w = await open(s); await read(w); await w.until(() => w.row('g:'), '认领到了'); w.hear('g:'); await sleep(20)
  const id = String(w.page.data.chapter.id), top = w.page.data.chapterParas.findIndex((p) => p.v && p.v.who === '窗外'); w.page._saveReadingPos(w.page.data.chapterParas[top]); await sleep(20); w.page._under = null
  s.thoughts = [Object.assign({}, T, { progress: 100, done: true, bonus: [{ k: 'luck', n: 1 }] })]; await w.page._syncThoughts([], () => true); await w.until(() => w.row('d:'), '想通了')
  const at = w.page.data.chapterParas.findIndex((p) => p.v && p.v.done); assert.equal(at, top + 2); assert.equal(w.row('d:').v.old, false); w.hear('d:'); await sleep(20); await w.again(); assert.equal(w.page.data.chapterParas.findIndex((p) => p.v && p.v.done), at); assert.equal(w.row('d:').v.old, true); assert.equal(w.rows().filter((x) => x.startsWith('想通了')).length, 1); assert.deepEqual(w.gains, ['获得 门后 有人来过。'], '想通了不另弹一张')
  w.page.openClueDrawer(); assert.equal(w.page.data.clueDrawer.rows.find((r) => r.t === T.desc).d, T.name + ' · 想通了 · 幸运 +1'); w.page.closeClueDrawer(); await w.page.loadClueBook(); assert.deepEqual(w.page.data.clueBook.thoughts.map((x) => [x.name, x.done]), [[T.name, true]]); assert.ok(id)
  const store = w.kept(), { user, done } = w; w.close(); const b = await open(s, { user, done, store }); t.after(() => b.close()); await b.enter(); await b.until(() => b.row('d:'), '回来'); assert.equal(b.row('d:').v.old, true); assert.equal(b.page.data.chapterParas.findIndex((p) => p.v && p.v.done), at)
})
test('没开微信运动、授权了却取不到数、认领没发出去：都能往下玩，不弹不卡', async (t) => {
  for (const s of [{}, { run: 0 }, { lost: true }]) {
    const w = await open(s); t.after(() => w.close()); await read(w); await sleep(60); assert.equal(!!w.row('g:'), !s.lost); if (!s.lost) assert.ok(!s.sync[0].encryptedData)
    assert.ok(!/步/.test(JSON.stringify(w.page.data.chapterParas))); const n = w.done.size; await w.stop(); assert.equal(w.done.size, n + 1); assert.equal(w.page.data.chapterFull, true)
  }
})
test('声音出字和之后两秒，宠物不冒话，说着的收掉，该说的排在后面', async (t) => {
  const w = await open(); t.after(() => w.close()); await read(w); const pet = w.stage.c.kids.pet || w.stage.c.selectComponent('#pet'); assert.ok(pet, '角落里有它'); const say = [], t0 = Date.now(); pet.say = (x) => say.push([Date.now() - t0, x]); pet.hush = () => say.push([Date.now() - t0, 'hush'])
  w.hear('规矩'); w.page._dicePet.landed(); await sleep(230); assert.deepEqual(say.map((x) => x[1]), ['hush']); await sleep(260); assert.ok(say.length > 1, '后来还是说了'); assert.ok(say[1][0] >= 2750, '等了 ' + say[1][0])
})
test('正文停在最底下：换样子也先垫高', () => { assert.deepEqual(may({ 'chapterParas[3].v': {} }), ['chapterParas[3].v']); assert.deepEqual(may({ 'chapterParas[3].in': true }), []) })
test('没开掷骰：不碰，还是原来那几块', async (t) => {
  const w = await open({}, { topic: 9, dice: false }); t.after(() => w.close()); await w.enter(); await w.until(() => w.page.data.chapterParas.some((p) => p.kind === 'voice'), '铺好'); await w.until(() => w.page.data.chapterParas.some((p) => p.kind === 'thought'), '念头')
  const p = w.page.data.chapterParas; assert.ok(p.every((x) => !('v' in x) && !('src' in x))); assert.equal(w.page._voiceLay, undefined); assert.deepEqual(p.filter((x) => x.kind === 'voice').map((x) => [x.who, x.color, x.text]), [['规矩', '#B9A7FF', SAY.规矩], ['窗外', '#5CD6C8', SAY.窗外], ['心', '#FF9F80', SAY.心]]); assert.equal(p.find((x) => x.kind === 'thought').need, 100)
  const x = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'); assert.equal((x.match(/<story-(voice|thought) wx:elif="\{\{item\.v/g) || []).length, 4, '四处都由 item.v 管着')
})
test('摆放：同一处只出一句；读过去的地方不冒新的；站没做完不越过去', () => {
  const src = (o) => Object.assign({ type: 'voice', who: '心' }, o), items = [{ kind: 'text', bk: 'a' }, { kind: 'voice', who: '心', text: '一', src: src({ at: 'x', when: {} }) }, { kind: 'voice', who: '心', text: '二', src: src({ at: 'x', when: {} }) }, { kind: 'text', bk: 'b' }, { kind: 'game', nodeId: 1 }]
  const run = (o, list = JSON.parse(JSON.stringify(items))) => { const put = V.lay(list, Object.assign({ kept: {}, thoughts: [], ch: '1', readAt: -1, past: -1, fresh: true }, o)); return [list.map((x) => (x.v ? x.v.text || x.v.name : x.kind)), put] }
  assert.deepEqual(run({ thoughts: [{ key: 'q', name: '通', done: true }], under: { a: 'ka', n: 0, o: 1 } })[0], ['text', '一', '通', 'text', 'game'], '量到了屏幕中间那段，就放它下面'); assert.deepEqual(run({ thoughts: [{ key: 'q', name: '通', done: true }], under: { a: 'n1', n: 0, o: 0 } })[0], ['text', '一', 'text', '通', 'game'])
  assert.deepEqual(run({})[0], ['text', '一', 'text', 'game']); assert.deepEqual(run({ past: 3 })[0], ['text', 'text', 'game'])
  const t = [{ key: 'q', name: '通', done: true }]; assert.deepEqual(run({ readAt: 3, past: 3, thoughts: t, kept: { vo: { 1: { '@x': { t: '旧', w: '心', a: 'ka', n: 0, o: 0 } } } } }), [['text', '旧', 'text', '通', 'game'], { q: { c: '1', a: 'kb', n: 0, o: 0 } }]); assert.deepEqual(run({ thoughts: t, fresh: false })[0], ['text', '一', 'text', 'game'])
})
