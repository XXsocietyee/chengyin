'use strict'
// 空位、goStop、三个点、圆点的零件，外加没开掷骰的一份对照
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), X = path.join(__dirname, '../../..')
const { nextStop, lay } = require(path.join(X, 'pages/play/utils/dice-seat.js')), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const N = (id, o) => Object.assign({ nodeId: id, name: '第' + id + '件', chapterId: 7 }, o), D = (o) => Object.assign({ chapter: { id: 7 }, nodes: [N(1), N(2)], nextNode: N(1), chapterParas: [{ kind: 'text' }] }, o)
test('下一站：刚做完还没回话的往后找；试玩、结局、都走完、正文停在别的玩法上都没有；停在它自己那一块上有', () => {
  assert.equal(nextStop(D()).nodeId, 1); assert.equal(nextStop(D(), '1').nodeId, 2); assert.equal(nextStop(D({ nodes: [N(1, { done: true }), N(2)] })).nodeId, 2); assert.equal(nextStop(D({ nodes: [N(1, { done: true }), N(2)] }), '', true), null, '分支路线不猜')
  for (const o of [{ isPreview: true }, { isMock: true }, { allDone: true }, { nextNode: null }, { chapter: { ending: true } }, { chapter: { opening: true } }, { chapterParas: [] }, { chapterParas: [{ kind: 'kit', nodeId: 1 }] }, { chapterParas: [{ kind: 'choice' }] }]) assert.equal(nextStop(D(o)), null, JSON.stringify(o))
  assert.equal(nextStop(D({ chapterParas: [{ kind: 'game', nodeId: 1 }] })).nodeId, 1); assert.equal(nextStop(D({ nodes: [N(1, { done: true })] }), '1'), null)
})
test('空位只增不减：正文没接长以前，矮了、没了都照原来的高占着', () => {
  let s = lay(null, { id: 1, own: false }, 88, 'a'); assert.deepEqual([s.h, s.see], [88, true]); s = lay(s, { id: 1, own: false }, 108, 'a'); assert.equal(s.h, 108); s = lay(s, { id: 1, own: false }, 88, 'a'); assert.equal(s.h, 108)
  s = lay(s, null, 88, 'a'); assert.deepEqual([s.h, s.see], [108, false]); assert.equal(lay(s, { id: 2, own: false }, 88, 'b').h, 88, '接长了才收'); assert.equal(lay(s, null, 88, 'b'), null)
  assert.equal(lay(lay(null, { id: 1, own: true }, 88, 'a'), { id: 1, own: false }, 88, 'a').h, 196, '自己放的那张换成罗盘卡')
})
/** 只有 goStop 要的那几样的假页面 */
function page(o) {
  const p = Object.assign({ data: Object.assign(D(), { dice: { on: true }, act: {}, advancedPlay: {}, paraLimit: 9 }), did: 0, _diceSet(x) { Object.assign(this.data.dice, x) }, selectComponent: () => null, continueChapterStory() { this.did += 1; return Promise.resolve() } }, require(path.join(X, 'pages/play/utils/dice-seat.js')).methods, o); return p
}
test('goStop：没开掷骰的、做完的、没有的站不接；弹窗问着的时候不算在等；开了题就清掉', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'] }); const go = (ms) => t.mock.timers.tick(ms)
  const off = page(); off.data.dice = { on: false }; assert.equal(off.goStop(1), false); assert.deepEqual(off.data.dice, { on: false }); assert.equal(off.did, 0)
  const p = page(); assert.equal(p.goStop(9), false); let ask = true; p.selectComponent = () => ({ data: { show: ask } }); assert.equal(p.goStop('1'), true); assert.deepEqual(p.data.dice.going, { id: '1', state: 'sent' }); go(100); assert.equal(p.data.dice.going, null); go(9000); assert.equal(p.data.dice.going, null, '看弹窗的时间不算'); ask = false; p._locationRequesting = true; go(100); assert.equal(p.data.dice.going.state, 'sent'); go(700); assert.equal(p.data.dice.going.state, 'wait'); go(7400); assert.equal(p.data.dice.going.state, 'late')
  assert.equal(p.goStop(1), true, '再试一次'); assert.equal(p.did, 2); p.data.advancedPlay = { show: true, node: { nodeId: 1 } }; go(100); assert.equal(p.data.dice.going, null)
  const cut = page(); cut.data.netOff = true; cut.goStop(1); go(100); assert.equal(cut.data.dice.going.state, 'late'); cut._themeHidden = true; go(100); assert.equal(cut.data.dice.going, null, '离页')
  const next = page(); next.goStop(1); next.data.nodes[0].done = true; next.data.nextNode = N(2); assert.equal(next.goStop(2), true, '上一站的没收掉，挡住了下一站')
  const no = page(); no.goStop(1); go(300); assert.equal(no.data.dice.going, null, '被拦下、说过原因了'); assert.equal(no._goMute(1), false)
})
test('gate：整格在屏、服务器认的就是它、字写完了才真；出屏就假', () => {
  let eye; const p = page({ createIntersectionObserver: () => ({ relativeToViewport() { return this }, observe(s, f) { assert.equal(s, '#nextSeat'); eye = f }, disconnect() {} }) }); p._seatLay(); assert.equal(p.data.dice.gate, false); eye({ intersectionRatio: 0.5 }); assert.equal(p.data.dice.gate, false); eye({ intersectionRatio: 1 }); assert.equal(p.data.dice.gate, true)
  p.data.nextNode = N(2); p._seatGate(); assert.equal(p.data.dice.gate, false); p.data.nextNode = N(1); p._penFree = Date.now() + 1e5; p._seatGate(); assert.equal(p.data.dice.gate, false, '还在写'); clearTimeout(p._seatT); p._penFree = 0; eye({ intersectionRatio: 0 }); assert.equal(p.data.dice.gate, false)
})
test('落卡时字藏成透明，手机报空位不在：不算；字回来还说不在才算；放行过的不因为又写一句就收', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const go = (ms) => t.mock.timers.tick(ms); let eye, n = 0
  const p = page({ createIntersectionObserver: () => ({ relativeToViewport() { return this }, observe(s, f) { eye = f }, disconnect() {} }) }), was = p._diceSet; p._diceSet = function (x) { if (x.gate === false) n += 1; was.call(this, x) }
  p._seatLay(); eye({ intersectionRatio: 1 }); assert.equal(p.data.dice.gate, true); n = 0
  p.data.dice.soft = 'transition:opacity .16s;opacity:0;'; eye({ intersectionRatio: 0 }); go(400); assert.equal(p.data.dice.gate, true); p.data.dice.soft = 'transition:opacity .22s;'; eye({ intersectionRatio: 1 }); go(2000); assert.deepEqual([p.data.dice.gate, n], [true, 0], '绕圈了')
  p._penFree = Date.now() + 1e5; p._seatGate(); assert.equal(p.data.dice.gate, true, '又写一句，卡别收')
  p.data.dice.soft = 'opacity:0;'; eye({ intersectionRatio: 0 }); p.data.dice.soft = ''; go(600); assert.equal(p.data.dice.gate, false, '真滑走了'); p._playDisposed = true
})
test('下一站在下一章、新章还没接进来：先不放自己那张，接进来直接是这一站的；真接不进来过 1.5 秒照放', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const p = page(); p.data.dice.seatH = 108; p.data.nodes = [N(1, { done: true }), N(2, { chapterId: 8, address: '街口' })]; p.data.nextNode = N(2, { chapterId: 8, address: '街口' })
  p._seatLay(); assert.ok(!p.data.dice.seat); t.mock.timers.tick(400); assert.ok(!p.data.dice.seat, '闪了一下旧卡')
  p.data.chapter = { id: 8 }; p._seatLay(); assert.deepEqual([p.data.dice.seat.id, p.data.dice.seat.see, p.data.dice.seat.own], [2, true, false])
  const q = page(); q.data.dice.seatH = 108; q.data.nodes = p.data.nodes; q.data.nextNode = p.data.nextNode; q._seatLay(); t.mock.timers.tick(1600); assert.deepEqual([q.data.dice.seat.id, q.data.dice.seat.own], [2, true], '没有入口了'); p._playDisposed = q._playDisposed = true
})
test('手指只到空位这一层：按点在哪替卡说', () => {
  const at = [], p = page({ selectComponent: (s) => (s === '#nextCard' ? { hit: (x, y) => at.push([x, y]) } : null) }); p._seatTap({ detail: { x: 1, y: 2 } }); assert.deepEqual(at, [], '还没有那张卡')
  p.data.dice.inn = {}; p._seatTap({ detail: { x: 1, y: 2 } }); p._seatTap({ changedTouches: [{ clientX: 3, clientY: 0 }], detail: { x: 9, y: 9 } }); assert.deepEqual(at, [[1, 2], [3, 0]]); const w = read('pages/play/index.wxml'); assert.match(w, /id="nextSeat"[^>]*bindtouchstart="onNextDown" catchtap="onNextTap"/); assert.match(w, /data-card="diceNav"[^>]*bindtouchstart="onNextDown" catchtap="onNextTap"[^>]*><story-next id="diceNav"/)
  const low = []; p.selectComponent = () => ({ down: (x) => low.push(x) }); p._seatTap({ detail: { x: 7, y: 2 } }, 'down'); assert.deepEqual(low, [7], '按下去就先变样'); const taken = read('pages/play/index.js'); ['onNextTap', 'onNextDown'].forEach((k) => assert.ok(!new RegExp('^  ' + k + '\\(', 'm').test(taken), k + ' 和页面自己的重名'))
  const nav = []; p.data.dice.inn = null; p.selectComponent = (s) => (s === '#diceNav' ? { hit: (x) => nav.push(x) } : null); p._seatTap({ currentTarget: { dataset: { card: 'diceNav' } }, detail: { x: 5, y: 6 } }); assert.deepEqual(nav, [5], '顶栏那颗罗盘也一样')
})
test('没开掷骰的：空位不画；「去起点」卡、章末那一行、站卡的灰底还是原来那几样', () => {
  const w = read('pages/play/index.wxml'); assert.match(w, /<view wx:if="\{\{dice\.seat && \(dice\.on \|\| modern && dice\.cards\[dice\.seat\.id\]\)\}\}" id="nextSeat"/); assert.doesNotMatch(w, /dice\.stay/); assert.match(w, /item\.kind === 'gostart'\}\}" class="nxd"><text class="nxd__k">去起点/); assert.equal((w.match(/wx:elif="\{\{!dice\.on\}\}" class="sheet-(cover__ss|kit__img) photo-tex"/g) || []).length, 2)
  const s = require('../../../pages/play/utils/run-start-mode.js').methods(), items = [], p = Object.assign({}, s, { data: { dice: { on: true }, nextNode: N(1), nodes: [N(1, { lat: 1, lng: 1 })], chapter: { id: 7 } }, _savedStart() { this.saved = 1 } }); p._placeGoStart(items, false); assert.deepEqual([items.length, p.saved], [0, 1])
})
test('剧情题：描满后 0.6 秒没回才出三个点，轮着亮；回来就收；减弱动态只停在那里；没开掷骰的不画', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const was = global.Component; let def; global.Behavior = global.Behavior || ((b) => b); global.Component = (d) => { def = d }; const f = path.join(X, 'pages/playrun/components/q-story/index.js'); delete require.cache[f]; require(f); global.Component = was; const go = (ms) => t.mock.timers.tick(ms)
  const make = (o) => { const c = Object.assign({ data: { dots: null }, ready: true, properties: Object.assign({ dice: true, reduced: false, area: { w: 390 } }, o), setData(x) { Object.entries(x).forEach(([k, v]) => { if (k === 'dots.k') this.data.dots.k = v; else this.data[k] = v }) } }); c.dots = def.methods.dots; return c }
  const c = make(); c.dots(true); go(590); assert.equal(c.data.dots, null); go(20); assert.equal(c.data.dots.k, 0); go(320); assert.equal(c.data.dots.k, 1); go(320); assert.equal(c.data.dots.k, 2); c.dots(false); assert.equal(c.data.dots, null); go(2000); assert.equal(c.data.dots, null)
  const r = make({ reduced: true }); r.dots(true); go(600); go(3000); assert.equal(r.data.dots.k, 0); const n = make({ dice: false }); n.dots(true); go(3000); assert.equal(n.data.dots, null)
})
test('其余几种题：等久了自己明暗，都接在同一个 0.6 秒上', () => { for (const f of ['q-choice/engine/model.js', 'q-choice/engine/multi.js', 'q-dot/engine/model.js', 'q-dot/engine/many.js', 'q-image/engine/model.js', 'q-spell/draw.js', 'q-order/draw.js', 'q-match/engine/model.js', 'q-sorting/model.js']) assert.match(read('pages/playrun/components/' + f), /breath\(/, f) })
test('站名前那颗圆点：没画好以前空着，画不出来才是素圆', () => { assert.match(read('pages/playrun/components/story-echo/index.wxml'), /class="ec__dot" wx:elif="\{\{bare\}\}"/) })
test('手机上开题：补的那一格等题把正文盖住了才接上，免得列表弹回第一章；没有新题面的、开发者工具里照旧马上补', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const fn = (x) => (typeof x === 'function' ? x(() => Promise.resolve({})) : x), m = fn(require('../../../pages/play/utils/play-quiz.js').methods), quiz = fn(require('../../../pages/playrun/story/quiz.js').methods)
  const make = (o) => { const p = Object.assign({}, m, quiz, { _runSessionScope: () => ({}), _sessionKey: () => 's', _quizC: {}, _storyTop: 900, stays: [], _quizStay(x) { this.stays.push(x) }, _startOpened() {}, data: Object.assign({ sky: true, chapterFull: true, dice: { on: true }, playKit: {}, quiz: {}, paraLimit: 2, advancedPlay: { show: true, node: { nodeId: 5 } }, chapterParas: [{ kind: 'text', blk: 1, text: '一' }, { kind: 'text', blk: 1, text: '二' }] }, o), setData(x, cb) { Object.entries(x).forEach(([k, v]) => { const n = /^chapterParas\[(\d+)\]$/.exec(k), q = k.split('.'); if (n) this.data.chapterParas = this.data.chapterParas.concat([v]); else if (q[1]) this.data[q[0]][q[1]] = v; else this.data[k] = v }); if (cb) cb() } }); p._quizWill = () => p.will !== false; return p }
  const N5 = { nodeId: 5, name: '站' }, a = make(); a._quizSeat(N5); assert.equal(a.data.chapterParas.length, 2); assert.deepEqual(a._quizOwn(), { lo: 0, hi: 1 }, '照样找得到这一站自己的话')
  a._quizNow = {}; a._quizVeil(a._quizNow); assert.equal(a.data.chapterParas.length, 2); t.mock.timers.tick(340); assert.equal(a.data.chapterParas.length, 3); assert.deepEqual([a.data.chapterParas[2].seat, a.stays], [1, [900]]); a._quizSeatNow(); assert.equal(a.data.chapterParas.length, 3)
  const stale = make(); stale._quizSeat(N5); stale._quizVeil({}); t.mock.timers.tick(340)
  assert.equal(stale.data.chapterParas.length, 2, '过期的题不得追加占位')
  const b = make(); b._quizSeat(N5); b._quizNow = null; b.data.quiz = {}; b._quizDrop(); assert.equal(b.data.chapterParas.length, 3, '题没起来：马上补')
  // 真机 1224：开题回了 500，那一行一直没补，提示和重试没地方显示
  const src = read('pages/play/index.js'), e = make(); e.onStart = new Function('e', src.split('onAdvancedStartError(e) {')[1].split('}); }')[0] + '})'); e.data.advancedPlay = { inline: true }; e._quizSeat(N5); assert.equal(e.data.chapterParas.length, 2); e.onStart({ detail: { error: '忙' } }); assert.equal(e.data.chapterParas.length, 3, '没打开也要补上那一行')
  const c = make(); c.will = false; c._quizSeat(N5); assert.equal(c.data.chapterParas.length, 3); const d = make({ sky: false }); d._quizSeat(N5); assert.equal(d.data.chapterParas.length, 3)
})
test('手机上开题不叫滚：列表锁着时一叫滚就归零、翻回第一章；开发者工具里照旧', (t) => {
  const had = global.wx; global.wx = had || {}; t.after(() => { global.wx = had }); const quiz = require('../../../pages/playrun/story/quiz.js').methods, m = typeof quiz === 'function' ? quiz(() => Promise.resolve({})) : quiz
  for (const [sky, n] of [[true, 0], [false, 1]]) {
    const went = [], got = [], p = Object.assign({}, m, { data: { sky, dice: { on: true }, chapterFull: true, advancedPlay: { node: { nodeId: 1 } }, chapterParas: [{ kind: 'text', i: 0 }, { kind: 'game', nodeId: 1, i: 1 }] }, _storyTop: 900, setData(x) { Object.assign(this.data, x) }, createSelectorQuery() {}, _quizNode: () => '1' })
    p._quizRects = (s, cb) => cb({ scrollTop: 0, node: { scrollTo: (o) => went.push(o.top) } }, [{ bottom: 200, height: 30 }]); p._quizAim(false, (x) => got.push(x)); assert.deepEqual([went.length, got], [n, [false]], 'sky ' + sky)
  }
})
test('正文自己滚：手机上列表锁着就先放开、滚完再锁回；没锁、开发者工具、没开掷骰的直接滚；没有别的地方绕过它', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { _storyTo, _storySlip } = require('../../../pages/play/utils/story-tail.js').methods()
  const expr = read('pages/play/index.wxml').match(/class="chfull__scroll [^>]*?scroll-y="{{([^}]+)}}"/)[1]
  const locked = new Function('d', 'with(d){return !(' + expr + ')}')
  assert.equal(locked({ dice: { lock: true }, quiz: { returning: true } }), false, '退题归位不被总控锁住')
  const run = (o) => { const log = [], p = { _storyTo, _storySlip, data: Object.assign({ sky: true, dice: { on: true, lock: false }, quiz: {}, playKit: {} }, o), setData(x, cb) { if ('dice.slip' in x) this.data.dice.slip = x['dice.slip']; if (cb) cb() } }; p._storyTo({ scrollTo: (a) => log.push([a.top, locked(p.data)]) }, { top: 9, animated: false }); return [p, log] }
  for (const o of [{ dice: { on: true, lock: true } }, { quiz: { lock: true }, playKit: { quiz: true, show: true } }]) { const [p, log] = run(o); assert.deepEqual(log, [[9, false]], '滚的那一刻没锁'); t.mock.timers.tick(100); assert.equal(locked(p.data), true, '滚完锁回') }
  for (const o of [{}, { sky: false, dice: { on: true, lock: true } }]) { const [p, log] = run(o); assert.equal(log.length, 1); assert.equal(p.data.dice.slip, undefined) }
  for (const f of ['quiz.js', 'reading.js']) assert.equal((read('pages/playrun/story/' + f).match(/[^.\w]node\.scrollTo\(\{|box\.node\.scrollTo\(\{|_quizBox\.scrollTo\(\{/g) || []).length, f === 'quiz.js' ? 1 : 0, f + '：手机上不走的那一处除外')
})

test('掷完接着讲结局：新章落稳以前正文藏着，不露第一章；章名开始演、章名在屏上、满 1.2 秒，哪个先到就露', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e6 }); const fs = require('node:fs'), path = require('node:path'), read = (p) => fs.readFileSync(path.join(__dirname, '../../..', p), 'utf8')
  assert.match(read('pages/play/index.wxml'), /class="chfull__scroll[^>]*dice\.hush \? ';opacity:0'/); const run = read('pages/play/utils/dice-run.js'), tale = run.slice(run.indexOf('  _diceTale(o) {'), run.indexOf('  _taleHush(t0) {')); assert.ok(tale.indexOf('hush: true') < tale.indexOf('if (stand) stand()'), '先藏再立起来')
  const { _taleHush } = require('../../../pages/play/utils/dice-run.js').methods(() => Promise.resolve({}), {})
  const go = (o, head) => { const p = { _taleHush, data: Object.assign({ sky: true, dice: { on: true, hush: true, h: 800 }, chapter: { ending: true }, chapterGate: { show: false }, chEnter: '' }, o), _diceSet(x) { Object.assign(this.data.dice, x) }, createSelectorQuery: () => ({ select: () => ({ boundingClientRect: () => ({ exec: (f) => { const y = head(); if (y != null) f([{ top: y }]) } }) }) }) }; p._taleHush(Date.now()); return p }
  let y = null; const land = go({}, () => y); t.mock.timers.tick(400); assert.equal(land.data.dice.hush, true, '还没落稳就露了'); y = -900; t.mock.timers.tick(120); assert.equal(land.data.dice.hush, true, '章名还在屏外就露了'); y = 220; t.mock.timers.tick(120); assert.equal(land.data.dice.hush, false)
  const old = go({ chapter: {} }, () => 200); t.mock.timers.tick(300); assert.equal(old.data.dice.hush, true, '旧章的章名不算'); old.data.chEnter = 'in'; t.mock.timers.tick(60); assert.equal(old.data.dice.hush, false)
  const lost = go({}, () => null); t.mock.timers.tick(1100); assert.equal(lost.data.dice.hush, true); t.mock.timers.tick(200); assert.equal(lost.data.dice.hush, false, '一直藏着')
})

test('锁着时落到新章名：先放开再对准，对完锁回；没开掷骰的照原来', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e6 }); const { _storySlip } = require('../../../pages/play/utils/story-tail.js').methods(), { _landCurrent } = require('../../../pages/play/utils/story-continuous.js').methods
  const run = (dice, slip) => { const log = [], p = { _landCurrent, data: { sky: true, dice, quiz: {}, playKit: {}, chapter: { id: 3 }, chapterPrior: [{ id: 1 }] }, setData(x, cb) { for (const k in x) if (k === 'dice.slip') this.data.dice.slip = x[k]; else if (x[k]) log.push([x[k], !!this.data.dice.slip]); if (cb) cb() } }; if (slip) p._storySlip = _storySlip; p._landCurrent(); return [p, log] }
  const [p, log] = run({ on: true, lock: true }, true); assert.deepEqual(log[0], ['chapter-cur', true]); p._playDisposed = true; const [q] = run({ on: true, lock: true }, true); q._storyTouchAt = Infinity; t.mock.timers.tick(700); assert.equal(q.data.dice.slip, false, '没锁回去')
  assert.deepEqual(run({ on: false }, false)[1], [['chapter-cur', false]])
})
