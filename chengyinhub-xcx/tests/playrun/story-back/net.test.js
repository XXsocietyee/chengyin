'use strict'
// 第 58 条：交的那一刻断网。没修时：老题面板因为「结果没确认」又画出来（hidePanel 挡不住），遮罩压在题上，一碰就把玩法关了；网好了没人再交。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, KINDS, X } = require('../m7-q/kit.js')
const read = (f) => fs.readFileSync(path.join(X, f), 'utf8'), calc = (e, d) => new Function('d', 'with(d){return !!(' + e + ')}')(d)
const PAGE = read('pages/play/index.wxml'), TAG = /<cy-advanced-game id="advancedGame"[^>]*>/.exec(PAGE)[0], attr = (k) => (new RegExp(k + '="\\{\\{([^"]*)\\}\\}"').exec(TAG) || [0, 'false'])[1]
const both = (m) => '(' + m[1] + ') && (' + m[2] + ')', OLD = both(/^<block wx:if="\{\{([^"]*)\}\}"><block wx:if="\{\{([^"]*)\}\}">/.exec(read('pages/play/components/advanced-game/index.wxml'))), BAR = both(/<block wx:if="\{\{([^"]*)\}\}"><view wx:if="\{\{(netOff)\}\}"/.exec(read('pages/play/play-topbar.wxml')))
/** 题以外、说断网的那几层，照 wxml 自己的条件算：老面板（连遮罩）、总控的那一条、顶上的离线条 */
const over = (w) => { const d = w.page.data, g = w.game.data; return [calc(OLD, { show: d.advancedPlay.show, mute: calc(attr('mute'), d), hidePanel: calc(attr('hide-panel'), d), error: g.error, unknown: g.unknown }) && '老面板', w.stage.c && w.stage.c.data.notice && '总控：' + w.stage.c.data.notice.text, calc(BAR, d) && '离线条'].filter(Boolean) }
const said = (w) => (w.srv.sent.filter((s) => s[0] === 'action'))

/** 开到第一站的题，手里能切断网。told = 微信报不报断网 */
async function start(t, kind, o) {
  const w = await open(Object.assign({ dice: true, rolls: [15], kinds: [kind], lookClass: 'look--paper look-dice' }, o)), p = w.page, was = w.app.sendRequest; t.after(() => w.close())
  p.data.netOff = false; p._playOwner = p._playMember(); p._boundPlayOwner = () => p._playOwner; w.toasts = []; global.wx.showToast = (m) => w.toasts.push(m.title); w.bad = []; w.posts = 0; w.got = {}
  w.app.sendRequest = (r) => { const post = r.method === 'POST' && /advanced\/action|run\/check/.test(r.url); if (post) w.posts += 1; if (w.off) { setImmediate(() => r.fail({ errMsg: 'request:fail' })); return } if (post) { const k = r.url.split('/').pop(); w.got[k] = (w.got[k] || 0) + 1 } was(r) }
  const set = p.setData; p.setData = (x, cb) => { set(x, cb); if (w.off) over(w).forEach((n) => w.bad.push(n)) }
  w.net = (on, told) => { w.off = !on; if (told !== false) p.setData({ netOff: !on }) }
  await w.opening(); await w.start(1); return w
}
const kept = (w, why) => { assert.deepEqual([...new Set(w.bad)], [], why + '：盖在题上'); assert.deepEqual(over(w), []); assert.equal(w.page.data.advancedPlay.show, true, '玩法被关了'); if (w.kit.kit.type === 'branch') {
    assert.equal(w.kit.quiz, 'told'); assert.equal(w.page.data.quiz.veil, false); assert.equal(w.shell, null)
    assert.ok(w.kit.told.text && require('../m7-q/told.js').options(w).length)
  } else { assert.equal(w.kit.quiz, 'on'); assert.equal(w.page.data.quiz.veil, true, '故事叠出来了') }
   assert.deepEqual(w.toasts.filter((x) => /网|再交/.test(x)), []) }
/** 每种题第一份答案：对的那一份（一步一判的是第一步） */
const first = (k) => (KINDS[k].steps ? KINDS[k].steps.right[0] : KINDS[k].right)
/** 逐项判、整份交各最多一次（选字、排序一次就全对，判完外壳接着交整份） */
const once = (w) => { const n = Object.values(w.got); assert.ok(n.length && n.every((x) => x === 1), JSON.stringify(w.got)) }
const held = w => w.kit.told ? w.page.data.netOff && w.kit.told.pick === first('story').index : w.ph === 'off' && w.shell.data.st.off
const judged = (w) => { if (w.kit.told) return w.kit.told.prev.length === 1 && w.kit.kit.writable
  const v = w.shell && w.shell._m.view(); return !!v && v.ph !== 'judging' && v.ph !== 'off' }

for (const kind of Object.keys(KINDS)) {
  test(kind + '：交的那一刻断网，网好了自己交上，不用点，只算一次', async (t) => {
    const w = await start(t, kind); w.net(false); w.answer(first(kind)); await w.until(() => held(w), '给「再交一次」', 3000); await sleep(400); assert.ok(held(w)); kept(w, '断着')
    const n = w.posts; await sleep(300); assert.equal(w.posts, n, '报了断网还一直发')
    w.net(true); await w.until(() => judged(w), '自己交上', 3000); await sleep(300); once(w); kept(w, '回来'); assert.ok(new Set(said(w).map((s) => s[1].idempotencyKey)).size <= 1)
  })
  test(kind + '：断着切后台再回来，网好了连点三下，只算一次', async (t) => {
    const w = await start(t, kind), p = w.page; w.net(false); w.answer(first(kind)); await w.until(() => held(w), '给「再交一次」', 3000)
    p.onHide(); await sleep(100); p.onShow(); await sleep(100); assert.ok(held(w), '题还在'); kept(w, '后台回来')
    w.net(true); for (let i = 0; i < 3; i += 1) { if (kind === 'story') w.answer(first(kind)); else w.shell.onRetry() } await w.until(() => judged(w), '交上', 3000); await sleep(400); once(w); kept(w, '点了三下')
  })
}
test('微信没报断网、就是发不出去：隔一阵自己再交', async (t) => {
  const w = await start(t, 'image'); w.net(false, false); w.answer(first('image')); await w.until(() => w.ph === 'off', '给「再交一次」', 3000); kept(w, '发不出去'); w.net(true, false); await w.until(() => judged(w), '自己交上', 4000); once(w)
})
test('其实到了、回话丢了：再交的是同一个编号，不多算一次', async (t) => {
  const w = await start(t, 'image'), was = w.app.sendRequest; let cut = true
  w.app.sendRequest = (r) => { if (!cut) return was(r); if (/advanced\/action/.test(r.url)) { was(Object.assign({}, r, { success: () => r.fail({ errMsg: 'request:fail' }) })); return } setImmediate(() => r.fail({ errMsg: 'request:fail' })) }
  w.answer(KINDS.image.wrong); await w.until(() => w.ph === 'off', '给「再交一次」', 3000); cut = false; await w.until(() => judged(w), '判下来', 4000); const keys = said(w).map((s) => s[1].idempotencyKey)
  assert.ok(keys.length > 1); assert.equal(new Set(keys).size, 1); assert.equal(w.srv.sessions[9001].state.image.attempts, 1); kept(w, '回话丢了')
})
test('服务器明白拒绝的：不自己再交，按钮留着', async (t) => {
  const w = await start(t, 'image'), was = w.app.sendRequest; let n = 0
  w.app.sendRequest = (r) => { if (/advanced\/action/.test(r.url)) { n += 1; setImmediate(() => r.successStatusAbnormal({ code: 400, msg: '不行' }, 400)); return } was(r) }
  w.answer(KINDS.image.right); await w.until(() => w.ph === 'off', '给「再交一次」', 3000); await sleep(1800); assert.equal(n, 1); assert.equal(w.ph, 'off'); assert.deepEqual(over(w), [])
})
test('没开掷骰：老面板、离线条的条件照旧', () => {
  const d = { dice: {}, playKit: { quiz: 'on', kit: {} }, advancedPlay: { show: true, inline: true }, chapterFull: true, netOff: true }; assert.equal(calc(attr('mute'), d), false); assert.equal(calc(BAR, d), true); assert.equal(calc(OLD, { show: true, mute: false, hidePanel: true, error: '', unknown: true }), true)
})
