'use strict'
// 逐字出字：拆格、写完换回整段、Skyline 上滑到才写而且绝不空着；样式里不用 Skyline 靠不住的写法。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), { cells, spend, FX } = require(path.join(X, 'pages/playrun/story/ink.js')), R = require(path.join(X, 'pages/playrun/story/reading.js'))
const sleep = (n) => new Promise((r) => setTimeout(r, n))
const raw = (t, fx) => ({ fx: fx || 'type', chars: Array.from(t).map((ch, k) => ({ k, i: k, w: 30, ch })) })

test('一格一个字；标点跟前一个，前引号跟后一个，英文数字整个词，破折号不拆，一个字不少', () => {
  const t = '她说：「今晚——是 Lost & Found 的最后一夜……」（第3.5章），走吧。', c = cells(raw(t), t, 'paper', 1)
  assert.equal(c.map((x) => x.ch).join('|'), '她|说：|「今|晚|——|是 |Lost |& |Found |的|最|后|一|夜……」|（第|3.5|章），|走|吧。')
  assert.equal(c.map((x) => x.ch).join(''), t); assert.deepEqual(c.map((x) => x.k), c.map((_, i) => i)); c.slice(1).forEach((x, i) => assert.ok(x.t > c[i].t, '后面的字先出了'))
})
test('每套外观只接自己那种；作者另选的、带换行的不接', () => {
  Object.entries(FX).forEach(([look, fx]) => assert.ok(cells(raw('一二三', fx), '一二三', look, 1), look))
  assert.equal(cells(raw('一二三', 'wind'), '一二三', 'survival', 1), null); assert.equal(cells(raw('一\n二'), '一\n二', 'paper', 1), null); assert.equal(cells({}, '一', 'paper', 1), null)
})

/** 只有显字这一半的假页 */
function page(o) {
  const p = Object.assign({ data: Object.assign({ dice: { on: true, look: 'paper' }, chapterFull: true, chapterGate: {}, chapterParas: [], chapter: {} }, o.data), _look: o.look || { style: 'PAPER' }, _sky: !!o.sky, _skySeen: {}, typed: [], _markTyped(k) { this.typed.push(k) }, _settleStory() {},
    _textFx: (item) => Object.assign(raw(item.text), { typedKey: 'k' + item.text }),
    setData(q) { Object.entries(q).forEach(([k, v]) => { const m = /^chapterParas\[(\d+)\]\.(\w+)$/.exec(k); assert.ok(m, '没写明字段：' + k); this.data.chapterParas[m[1]][m[2]] = v }) } }, {})
  R.into(p); const add = (t) => { const i = p.data.chapterParas.length, item = { kind: 'text', text: t }; p.data.chapterParas.push(Object.assign({ i, in: !!p._sky || p.data.reducedMotion }, item, p._textFx(item, i))) }
  o.texts.forEach(add); return p
}
test('写完换回一整段系统的字，首字下沉不会忽然冒出来', async () => {
  const p = page({ texts: ['短句。'] }), l = p.data.chapterParas[0]; l.drop = '短'; assert.equal(l.ink, 'paper'); assert.equal(p._penBusy(l, 0, [], {}), false); l.in = true
  await sleep(300); assert.ok(l.chars, '还没干就换了'); await sleep(spend(l, 1)); assert.equal(l.chars, null); assert.equal(l.drop, ''); assert.equal(l.text, '短句。')
})
test('Skyline：没滑到先不写；看见了却一直没轮到，几秒内直接给出整段', async (t) => {
  const p = page({ sky: true, texts: ['第一段。', '第二段。'] }); t.after(() => { p._playDisposed = true })
  assert.deepEqual(p.data.chapterParas.map((l) => l.in), [false, false]); p._skySeen = { 'chapter-block-0': 1 }
  await sleep(3400); assert.deepEqual(p.data.chapterParas.map((l) => [l.in, !!l.chars]), [[true, false], [false, true]]); assert.deepEqual(p.typed, ['k第一段。'])
})
test('Skyline：观察器一个都没报，也不空着', async (t) => {
  const p = page({ sky: true, texts: ['第一段。', '第二段。'] }); t.after(() => { p._playDisposed = true }); await sleep(3400)
  assert.ok(p.data.chapterParas.every((l) => l.in && !l.chars)); await sleep(1000); assert.equal(p._inkT, 0, '都出来了还在看')
})
test('减弱动态直接是整段；作者自己挑了动效的、没开掷骰的不动', () => {
  const a = page({ texts: ['一二三。'], data: { reducedMotion: true } }).data.chapterParas[0]; assert.equal(a.chars, undefined); assert.equal(a.in, true)
  const b = page({ texts: ['一二三。'], look: { style: 'PAPER', textFx: 'type' } }).data.chapterParas[0]; assert.equal(b.ink, undefined); assert.equal(b.chars.length, 4)
  const c = page({ texts: ['一二三。'], data: { dice: { on: false } } }).data.chapterParas[0]; assert.equal(c.ink, undefined)
})

test('样式：.ik 只动透明度，不用 clip-path、filter、混合模式、关键帧、手写曲线', () => {
  const css = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), rules = css.match(/[^{}]*\{[^{}]*\}/g).filter((r) => /\.ik\b|\.ik__|\.ik--/.test(r.split('{')[0]))
  assert.ok(rules.length > 15); rules.forEach((r) => { assert.doesNotMatch(r, /clip-path|filter:|mix-blend|animation|cubic-bezier|steps\(|url\(|gradient/, r); (r.match(/transition:([^;}]+)/g) || []).forEach((t) => assert.match(t, /transition: (opacity [^,]+|none)$/, r)) })
})
test('读屏：一格一格的藏起来，整句由一份念', () => {
  const x = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'); assert.match(x, /<view wx:if="\{\{item\.chars && item\.ink\}\}" class="ik ik--\{\{item\.ink\}\}" aria-hidden="true">/); assert.match(x, /<text wx:if="\{\{item\.chars\}\}" class="tfx__sr">\{\{item\.text\}\}<\/text>/)
})

test('从题里回来：读回复时先不写，也不会等久了自己露；落地才写，又铺一遍接着写，写完的不再拆成一格一格', async (t) => {
  for (const sky of [false, true]) {
    const p = page({ sky, texts: [] }); t.after(() => { p._playDisposed = true }); p._landWait = { id: '9001', at: 0, fx: {} }
    const item = { kind: 'text', text: '短句。' }, r = p._textFx(item, 1); assert.equal(r.ink, 'paper'); assert.equal(r.in, false); assert.ok(!('in' in p._landWait.fx['短句。']), '再铺一遍会把写着的藏起来')
    p.data.chapterParas.push({ i: 0, kind: 'stopdone', in: true }, Object.assign({ i: 1 }, item, r)); await sleep(sky ? 4200 : 50); const l = p.data.chapterParas[1]; assert.ok(l.chars && !l.in, '还在读回复就露出来了')
    p._landGo(); if (sky) await sleep(450); else { assert.equal(p._penBusy(l, 1, [], {}), false); l.in = true }
    assert.equal(l.in, true); assert.ok(p._textFx(item, 1).chars, '正写着又铺一遍，断了'); await sleep(spend(l, 1) + 50); assert.equal(l.chars, null); assert.equal(p._textFx(item, 1).chars, undefined, '写完的又拆开了')
  }
})
