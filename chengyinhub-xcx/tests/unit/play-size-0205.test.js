'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { flat, refs } = require('../../scripts/wxss-merge-check')
const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8')

test('六种玩法就地共用判定记号和回弹，减弱动态仍覆盖普通按压', () => {
  const sources = new Set()
  for (const name of ['estimate', 'hidden', 'predict', 'pricepair', 'profile', 'random']) {
    const file = 'pages/playkit/components/playkit-' + name + '/index.wxss'
    const css = flat(file, read)
    const active = css.match(/\.gk \.sbtn2--press\s*\{[^}]*\}/g)
    assert.equal(active?.length, 1, name)
    assert.match(active[0], /opacity: 1; transform: scale\(\.975, \.96\); transition: transform var\(--liq-in,/)
    assert.match(css, /\.gmark-d \{ margin: 8rpx 0 19rpx; \}/)
    assert.match(css, /\.gk \.sbtn2 \{ transition: opacity \.2s ease, transform var\(--liq-out,/)
    const reduced = css.slice(css.indexOf(active[0]) + active[0].length)
    assert.match(reduced, /\.gk\.gk--reduced \.sbtn2 \{ transition: none; \}/)
    assert.match(reduced, /\.gk\.gk--reduced \.sbtn2--press \{ transform: none; opacity: \.85; \}/)
    for (const f of [file, ...refs(file, read(file))]) {
      if (read(f).includes(active[0])) sources.add(f)
    }
  }
  assert.equal(sources.size, 1, '六份相同的规则应只在玩法包内保留一份')
  assert.match([...sources][0], /^pages\/playkit\/style\//)
})

test('雷达仍用图片，故事页不再给旧地图留定位样式', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<image class="radar__img"[^>]+src="{{radarImg}}"/)
  assert.doesNotMatch(wxml + read('pages/play/index.wxss'), /fx-story__radar-map/)
})

test('故事页同值按压和松手回弹各保留一份，回弹条件不变', () => {
  const css = read('pages/play/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [state, classes] of [
    ['press', ['fx-story__compass', 'tb-button--flex', 'chfull__audio', 'navtop__x', 'fx-packwrap', 'gp2__opt-audio', 'woo__coupon']],
    ['release', ['chprior__fold', 'net-tap', 'fx-prow', 'cast-back', 'nxd__t']]
  ]) {
    const selectors = classes.map(c => '.' + c + (state === 'release' ? ':not(.cy-pressed)' : ''))
    const groups = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
      .filter(m => m[2].trim() === 'transition: var(--cy-tr-' + state + ');')
      .map(m => m[1].split(',').map(s => s.trim()))
      .filter(g => g.some(s => selectors.includes(s)))
    assert.equal(groups.length, 1, state)
    for (const sel of selectors) assert.ok(groups[0].includes(sel), sel)
  }
})

test('时段提醒和街道顺序保留现有倒计时、脚印，去掉已无节点的胶囊和走过态', () => {
  const time = 'pages/playkit/components/playkit-timewindow/'
  const street = 'pages/playkit/components/playkit-streetseq/'
  assert.match(read(time + 'body.wxml'), /class="pk-figure tw__clock"/)
  assert.match(read(street + 'index.wxml'), /wx:if="{{walking}}" class="prints"/)
  const clockCss = flat(time + 'index.wxss', read)
  const streetCss = flat(street + 'index.wxss', read)
  assert.match(clockCss, /\.pk-figure\s*\{[^}]*var\(--cy-font-numeric\)/)
  assert.match(streetCss, /\.still \.prints\s*\{animation:none/)
  assert.doesNotMatch(clockCss, /\.pk-pill\b/)
  assert.doesNotMatch(streetCss, /\.step\.walked\b/)
})

test('换物四个位置共用同一份图形，交出物品取自己的图，其余取当前行', () => {
  const base = 'pages/playkit/components/playkit-barter/index'
  const file = path.join(__dirname, '../..', base + '.wxml')
  const { compileWxml } = require('../../scripts/dice-shot/wxml')
  const built = compileWxml(file, JSON.parse(read(base + '.json')).usingComponents, { wxs: () => 0 })
  const src = read(base + '.wxml')
  assert.equal((src.match(/class="stroke scallop"/g) || []).length, 1)
  assert.deepEqual([...src.matchAll(/<template is="barterPic" data="{{pic:([^}]+)}}"/g)].map(m => m[1]),
    ['item.pic', 'v.givenPic', 'item.pic', 'item.pic'])
  assert.match(src, /<image wx:if="{{pic\.src}}"[^>]+src="{{pic\.src}}"[^>]+aria-hidden="true"/)
  assert.match(src, /wx:elif="{{pic\.kind}}" class="sketch draw-{{pic\.kind}}"/)
  assert.match(src, /wx:else class="sketch badge-letter" aria-hidden="true">{{pic\.glyph}}/)
  assert.match(built, /"barterPic"/)
})

for (const name of ['shout', 'quiethold', 'typein']) {
  test(name + ' 判对保留结果和继续按钮，不再为已停用的收卡排队，判错仍淡出', () => {
    const base = 'pages/playkit/components/playkit-' + name + '/index'
    const tasks = new Map()
    let def
    require('node:vm').runInNewContext(read(base + '.js'), {
      Component: d => { def = d }, require: () => ({}), wx: { createSelectorQuery() {} },
      setTimeout(fn, ms) { tasks.set(ms, fn); return ms },
      clearTimeout(ms) { tasks.delete(ms) }
    })
    const data = { full: false }
    const c = { ...def.methods, data, setData(p) { Object.assign(data, p) } }
    const waves = []
    const stage = { ring: bad => waves.push(bad), nudge: () => waves.push(true) }
    c._result(stage, false, '错', '')
    assert.equal(data.res.fade, false)
    tasks.get(2200)()
    assert.equal(data.res.fade, true)
    tasks.get(500)()
    assert.equal(data.res, null)
    tasks.clear()
    c._result(stage, true, '对', '完成')
    assert.deepEqual(waves, [true, false])
    assert.equal(data.res.ok, true)
    assert.equal(data.res.t, '对')
    const button = read(base + '.wxml').match(/<view wx:if="{{([^}]+)}}"[^>]*aria-label="继续"/)
    assert.equal(button?.[1], name === 'quiethold' ? '!full && res.ok' : 'res.ok')
    assert.equal(tasks.size, 0)
  })
}
