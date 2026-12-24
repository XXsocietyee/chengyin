'use strict'
// 面板开着时左上返回钮：网页的在暗幕底下，跟着变暗；点它的地方点到的是暗幕，先收面板。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, opening } = require('../m7-bag/kit.js')
const X = path.join(__dirname, '../../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8'), WXML = read('pages/play/index.wxml'), CSS = read('pages/play/index.wxss'), SHEET = read('components/proto-pop/sheet/index.wxss')
const tag = (name) => new RegExp('<view (?=[^>]*class="' + name + ' )((?:"[^"]*"|[^>"])*)>').exec(WXML), at = (t, k) => new RegExp('(?:^| )' + k + '="([^"]*)"').exec(t[1])[1]
const calc = (e, d) => new Function('d', 'with(d){return (' + e + ')}')(new Proxy(d, { has: () => true, get: (o, k) => (k === Symbol.unscopables ? undefined : o[k]) })), fill = (s, d) => s.replace(/\{\{([^}]*)\}\}/g, (_, e) => calc(e, d))
const TOP = tag('rd-back'), LOW = tag('rd-low'), has = (t, d, c) => fill(at(t, 'class'), d).split(/\s+/).includes(c), shown = (d) => !!calc(/\{\{(.*)\}\}/.exec(at(LOW, 'wx:if'))[1], d)
const rule = (css, sel) => { const m = css.split('\n').find((l) => l.startsWith(sel + ' {')); assert.ok(m, sel); return m }

test('面板开着：上面那颗让开，暗幕底下那颗接替；收了就换回来', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); const d = () => w.page.data, look = () => [has(TOP, d(), 'is-low'), shown(d()) && has(LOW, d(), 'is-on')]
  assert.deepEqual(look(), [false, false])
  for (const [on, off] of [['openThemeBackpack', 'closeThemeBackpack'], ['openClueDrawer', 'closeClueDrawer'], ['openEvidenceCards', 'closeEvidenceCards'], ['toggleSessionTools', null]]) {
    w.page[on](); assert.deepEqual(look(), [true, true], on)
    if (off) { w.page[off](); assert.deepEqual(look(), [false, false], off) } else w.page.setData({ sessionToolsOpen: false })
  }
  w.page.openThemeBackpack(); w.page.openLeaveConfirm(); assert.deepEqual([d().themeBackpackOpen, !!d().leavePop.show], [false, false], '按返回先收面板'); assert.deepEqual(look(), [false, false])
  w.page.openLeaveConfirm(); assert.equal(d().leavePop.show, true, '再按才问')
})

test('两颗在同一个地方、同一套样子；底下那颗不接手指', () => {
  assert.match(at(LOW, 'class'), /^rd-low cyb cyb--at \{\{lookClass\}\}/); for (const s of ['top:{{chrome.backMid}}px', "dice.backFx || ''"]) for (const t of [TOP, LOW]) assert.ok(at(t, 'style').includes(s), s)
  assert.doesNotMatch(LOW[1], /bind|catch/); assert.match(rule(CSS, '.rd-back.is-low'), /opacity: 0;.*pointer-events: none/); assert.match(rule(CSS, '.rd-low'), /position: absolute;.*opacity: 0;.*pointer-events: none/)
  // 在故事页里（.chfull 106），面板的暗幕（107）盖得住；根上那颗 Skyline 里盖不住
  assert.ok(WXML.indexOf('class="rd-low') < WXML.indexOf('<include src="play-tools.wxml"')); assert.match(SHEET, /^\.shw \{[^}]*z-index: 107;/m)
})

test('收的时候等暗幕淡完再换：换的那一下比暗幕晚', () => {
  const s = (r) => +/opacity 0s \.(\d+)s/.exec(r)[1] / 100, veil = +/transition-duration: calc\(\.(\d+)s/.exec(rule(SHEET, '.is-dice.shw'))[1] / 100
  assert.equal(s(rule(CSS, '.rd-back.look-dice')), s(rule(CSS, '.rd-low'))); assert.ok(s(rule(CSS, '.rd-low')) >= veil && s(rule(CSS, '.rd-low')) <= 0.38)
})

test('没开掷骰：没有多出来的那颗，返回钮的类名和行内样式同原来', () => {
  for (const more of [{}, { themeBackpackOpen: true }, { sessionToolsOpen: true }, { clueDrawer: { show: true } }, { evidence: { show: true } }]) {
    const d = Object.assign({ dice: { on: false }, lookClass: 'look--paper', sky: false, chEnter: '', chrome: { backMid: 65 }, clueDrawer: { show: false }, evidence: { show: false } }, more)
    assert.equal(shown(d), false); assert.equal(fill(at(TOP, 'class'), d), 'rd-back cyb cyb--at look--paper  '); assert.equal(fill(at(TOP, 'style'), d), 'top:65px;')
  }
})

/** 把 morph.wxs 当普通脚本跑：时间自己给，看它往卡上挂了什么 */
function card(ds) {
  let t = 0, q = []; const cls = new Set(), css = [], state = {}, m = { exports: {} }
  new Function('module', 'getDate', read('components/proto-pop/morph.wxs'))(m, () => ({ getTime: () => t }))
  const inst = { getState: () => state, getDataset: () => ds, setStyle: (s) => css.push(s), addClass: (c) => cls.add(c), removeClass: (c) => cls.delete(c), requestAnimationFrame: (f) => q.push(f), getBoundingClientRect: () => ({ left: 8, top: 214, right: 382, bottom: 836, width: 374, height: 622 }) }
  return { cls, css, cmd: (v) => m.exports.sheetCmd(v, '', null, inst), to: (ms) => { for (; t < ms; t += 16) { const l = q; q = []; l.forEach((f) => f()) } } }
}
test('开了掷骰的底部卡：外形不动，120 毫秒后清内容，收的时候只收内容；没开的照旧从按钮长出来', () => {
  const a = card({ ms: 1, rad: 34 }); a.cmd('flat|1|200,100,42,42'); a.to(100); assert.ok(!a.cls.has('shm-in')); a.to(160); assert.ok(a.cls.has('shm-in')); a.cmd('close|1'); a.to(500); assert.ok(!a.cls.has('shm-in')); assert.ok(a.css.every((s) => !s['clip-path'] && !s.transform))
  const b = card({ ms: 1, rad: 34, rm: true }); b.cmd('flat|1|200,100,42,42'); assert.ok(b.cls.has('shm-in'), '减少动效直接到位')
  const c = card({ ms: 1, rad: 34 }); c.cmd('open|1|200,100,42,42'); assert.match(c.css[0]['clip-path'], /^inset\(/)
  assert.match(read('components/proto-pop/sheet/index.js'), /isDice\(this\.data\.look\) \? cmd\.replace\('open', 'flat'\) : cmd/)
})
