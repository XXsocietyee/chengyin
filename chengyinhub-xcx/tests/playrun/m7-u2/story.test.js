'use strict'
// #706 搬到新底上以后补的几样：听读收到左边又回来、圆记号的分母、支线那道题的进题过场、罗盘下的「本章走完」、宠物的长话全写出来
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, won, walk, opening, ask, shell, sleep, die, X } = require('../m7-aa/kit.js'), RUN = path.join(X, 'pages/playrun')
const { page, pick } = require('../../lib/wxml-nodes.js'), { playWxml } = require('../../lib/play-wxml.js')
const place = require(path.join(RUN, 'story/place.js')), bubble = require(path.join(RUN, 'components/run-pet/bubble.js')), side = require(path.join(RUN, 'components/story-side/model.js'))
const { createPet } = require(path.join(RUN, 'components/run-pet/core.js'))
const { LEFT } = require(path.join(X, 'pages/play/utils/dice-pet.js')), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')

test('圆记号的弧：分母是全部有对错的题，剧情、拍照、手记不算；做完的比配的多就按做完的', () => {
  const on = (k, more) => ({ vm: 0, advancedConfig: { schemaVersion: 1, [k]: { enabled: true, ...more } } })
  const nodes = [on('qa'), on('hangman'), on('sort'), on('match'), on('classify'), on('pricePair'), on('estimate'), { vm: 1 }, { vm: 3, advancedConfig: null }]
  assert.equal(place.asksOf(nodes), 9)
  assert.equal(place.asksOf([on('branch'), on('photoCheck'), on('note'), on('qa', { mode: 'shot' }), { vm: 2 }, { vm: 4 }, { vm: 5 }, { vm: 1, advancedConfig: null }, { advancedConfig: { qa: { enabled: false } } }]), 1); assert.equal(place.asksOf(null), 0)
  const answers = [1, 2].map((n) => ({ stop: n, nodeId: String(n), kind: 'choice', payload: { index: 0 } })), run = { answers, echo: [], side: { title: '', lines: [], done: true }, misses: { 2: 1 } }
  const clean = (asks) => place.echoOf(run, { nodeId: 1, name: '' }, null, asks).clean
  assert.deepEqual([clean(7), clean(4), clean(1), clean(0), clean(undefined)], [1 / 7, 1 / 4, 0.5, 0.5, 0.5]); assert.equal(place.sideOf(run, 'done', null, 4).clean, 1 / 4, '支线那颗同一个数')
})

test('真页面：八站里七道题，走完两站只画七分之二', async (t) => {
  const w = await open({ body: (d) => d.nodes.forEach((n, i) => { n.advancedConfigJson = JSON.stringify({ schemaVersion: 1, [i === 7 ? 'branch' : 'qa']: { enabled: true } }) }) }); t.after(() => w.close()); await opening(w); await w.stop(); await w.stop()
  await w.until(() => Object.keys(w.page.data.dice.echo || {}).length === 2, '两站的记号'); Object.values(w.page.data.dice.echo).forEach((e) => { const ok = w.run.answers.filter((a) => a.payload != null).length; assert.equal(e.clean, ok / 7) })
})

test('听读：收成小圆去左边，停 0.9 秒展开时一起回到中间', async (t) => {
  const w = await open(); t.after(() => w.close()); await opening(w); w.page.setData({ 'walkPill.voice': 'k', 'walkPill.on': 1 }); const p = () => w.page.data.walkPill
  const go = (y) => w.page._flowScroll({ detail: { scrollTop: y, scrollHeight: 9000 } }); go(300); go(304)
  assert.equal(p().min, true); assert.ok(p().ms.includes(LEFT), p().ms); await w.until(() => !p().min, '展开'); assert.ok(!p().ms.includes(LEFT), '展开了还留在左边')
})

test('支线那道题：打开时把前面那几行的位置给外壳；第一帧画好那几行就收掉，关了马上回来', async (t) => {
  const w = await open({ look: { style: 'PAPER' } }); t.after(() => w.close()); await won(w); const p = w.page, d = () => p.data.dice, find = p.selectComponent, went = []
  const L = () => [{ text: '甲', x: 29, y: 300, w: 330, h: 66, z: 18, lh: 33, ls: 0.3, weight: '400', col: 'rgb(1,2,3)', a: 1 }, { text: '乙', x: 29, y: 390, w: 330, h: 33, z: 18, lh: 33, ls: 0.3, weight: '400', col: 'rgb(1,2,3)', a: 1 }]
  p.selectComponent = (s) => (s === '#diceSide' ? { lines: () => { p.data.dice.kai = 'CyWenKai'; return Promise.resolve(L()) }, where: () => Promise.resolve(null) } : find(s))
  p.createSelectorQuery = () => { const q = { in: () => q, select: () => q, selectAll: () => q, fields: () => q, boundingClientRect: () => q, scrollOffset: () => q, exec: (f) => setImmediate(() => f && f([{ scrollTop: 1000, node: { scrollTo: (o) => went.push(o) } }])) }; return q }
  await ask(w); const H = global.wx.getWindowInfo().windowHeight
  assert.deepEqual(went, [{ top: Math.max(0, Math.round(1000 + 423 - H * 520 / 844)), animated: false }], '最后一行的底边停到 520/844')
  const from = shell(w).data.data.from; assert.equal(from.length, 2); assert.equal(from[0].f, '400 18px CyWenKai'); assert.equal(from[1].y, 390)
  assert.equal(d().side.d.out, undefined); shell(w).fireAct('ink'); await sleep(5); assert.deepEqual([d().side.d.out, d().veil, d().fold], [true, true, 'in'])
  p.openLeaveConfirm(); await w.until(() => w.scene === 'story', '收回来'); assert.deepEqual([d().side.d.out, d().side.d.state, d().veil], [undefined, 'idle', false])
})

test('支线没有前面那几行、量不到：照样开，不给位置', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w); const find = w.page.selectComponent; let ask1 = 0
  w.page.selectComponent = (s) => (s === '#diceSide' ? { lines: () => { ask1 += 1; return Promise.resolve([]) } } : find(s)); await ask(w); assert.equal(ask1, 1); assert.equal('from' in shell(w).data.data, false)
})

test('那几行收掉、放回都不淡：画布和正文同一拍换', () => {
  assert.equal(side.view({ out: true }).out, true); assert.equal(side.view({}).out, false)
  const css = read('pages/playrun/components/story-side/index.wxss'), at = (s) => { const i = css.indexOf(s); assert.ok(i > 0, s); return i }
  assert.ok(at('.is-cut .sd__line { transition: none; }') > at('.is-on .sd__p, .is-on .sd__go {')); assert.ok(at('.is-out .sd__line { opacity: 0; }') > at('.is-cut .sd__line'))
  assert.match(read('pages/playrun/components/story-side/index.wxml'), /sd__p sd__line" wx:for="\{\{ps\}\}"/); assert.doesNotMatch(css, /sd--survival-white/); assert.match(css, /\.sd--cyber \.sd__t \{ text-shadow: 0 0 10rpx/)
})

test('这一章走完：罗盘下写「本章走完」，进了下一章就收；没开掷骰一个字不变', async (t) => {
  const w = await open(); t.after(() => w.close()); await opening(w); const d = () => w.page.data; assert.equal(d().dice.walked, '')
  await walk(w, () => w.done.size === 2); await w.until(() => d().dice.walked === '本章走完', '本章走完')
  w.page.onStoryDone(); await w.until(() => d().chapter.id === 702, '第二章'); await w.until(() => d().dice.walked === '', '收掉')
  const walked = (dice) => pick(page(playWxml())({ ...d(), nextNode: { nodeId: 1 }, storyDistText: '80 米', flowCompass: { state: '' }, dice }), 'compass__dist').map((n) => JSON.stringify(n))
  const on = walked({ ...d().dice, bar: '', seat: null, walked: '本章走完' }), off = walked({ on: false }); assert.equal(on.length, 1); assert.match(on[0], /本章走完/); assert.doesNotMatch(on[0], /80 米/); assert.equal(off.length, 1); assert.match(off[0], /80 米/); assert.doesNotMatch(off[0], /本章走完/)
})

test('宠物的长话一个字不省：一个框最多四行，放不下的接着说下一句，连起来还是原话，不出屏', () => {
  const said = '这儿有个味道，跟上次在渡口闻到的一样，你要不要再往前走两步，看看那盏灯底下还有没有别的东西？我觉得有。'
  for (const [W, H] of [[320, 568], [375, 667], [390, 844]]) {
    const heard = []
    for (let rest = said; rest;) {
      const b = bubble.layout(rest, { x: W - 60, y: H - 20, tall: 103, W, H, place: 'head' }); heard.push(b.lines.join('')); rest = b.rest
      assert.equal(b.lines.join(''), b.text, '框里的字和这回说的不一样'); assert.ok(b.lines.length <= 4 && b.size >= 13); if (heard.length === 1) assert.ok(b.lines.length > 2); assert.ok(b.left >= 12 && b.left + b.w <= W, W + ' ' + b.left + ' ' + b.w); assert.ok(heard.length <= 3, '一次最多三句')
    }
    assert.equal(heard.join(''), said, W + ' 少了字')
  }
})

test('真的宠物：放不下的后半句自己接着说出来，一个字不少', () => {
  const said = '这儿有个味道，跟上次在渡口闻到的一样，你要不要再往前走两步，看看那盏灯底下还有没有别的东西？我觉得有。'
  for (const [W, H] of [[320, 568], [375, 667], [390, 844]]) {
    let T = 0; const heard = [], more = []
    const p = createPet({ W, H, pet: 'peng', mode: 'corner', reduced: true, base: () => T, emit() {}, onView: (v) => { if (v.line && v.line !== heard[heard.length - 1]) { heard.push(v.line); more.push(v.more); assert.equal(v.lines.join(''), v.line) } } })
    p.say(said); for (; T < 20000; T += 16) p.step()
    p.stop(); assert.equal(heard.join(''), said, W + ' 少了字'); assert.deepEqual(more, heard.map((_, i) => i < heard.length - 1), '还有下一句的才给记号')
  }
})
