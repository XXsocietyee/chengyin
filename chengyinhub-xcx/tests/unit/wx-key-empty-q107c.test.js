'use strict'
// 真机 Q107c(z49 Android Skyline,消失的她 纸本 第一章):vConsole「[x39] Some keys are not unique while list updates: ""」。
// wx:key 只认 item 的属性名或 *this(官方 列表渲染 wx:key);写 wx:key="index" 取的是 item.index,元素上没有就全是 ""。
// 主因:章节门逐字解码(chapter-flip copy.k/t/d/stats)每字 { c, n } 用 wx:key="index",45ms 一刷,整屏重复 ""。
// 本测试跑 scripts/wx-key-scan.js:游玩页全部组件(含异步占位)与页面片段里,index / 下标名 / *this 作 key 的,
// 要么改成真有且唯一的属性,要么进 KNOWN 写明理由;新增的会在这里挂。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const scanner = require('../../scripts/wx-key-scan.js')

test('游玩页范围里没有会取到空值 / 重复值的 wx:key(KNOWN 条目都对得上源码)', () => {
  const issues = scanner.scan()
  assert.deepEqual(issues.map((x) => x.at + ' ' + x.list + ' ' + x.key + ' ' + x.why), [])
  assert.ok(scanner.files().length > 100, '范围是游玩页组件闭包,不是空集')
  assert.ok(scanner.files().includes('pages/playkit/components/chapter-flip/index.wxml'))
  assert.ok(scanner.files().includes('pages/playkit/components/playkit-qa/index.wxml'))
  assert.ok(scanner.files().includes('pages/play/play-help.wxml'))
})

test('负控:index / 下标名 / *this / 表达式作 key 都会被抓到,真属性与字面量不误报', () => {
  const chk = (src) => scanner.checkSource('x.wxml', src, null, {}).map((x) => x.key)
  assert.deepEqual(chk('<view wx:for="{{list}}" wx:key="index"></view>'), ['index'])
  assert.deepEqual(chk('<view wx:for="{{cells}}" wx:for-index="c" wx:key="c"></view>'), ['c'])
  assert.deepEqual(chk('<view wx:for="{{names}}" wx:key="*this"></view>'), ['*this'])
  assert.deepEqual(chk('<view wx:for="{{list}}" wx:key="{{item.id}}"></view>'), ['{{item.id}}'])
  assert.deepEqual(chk('<view wx:for="{{list}}" wx:key="id"></view>'), [])
  assert.deepEqual(chk('<view wx:for="{{[fbSeq]}}" wx:key="*this"></view>'), [], '单元素包装')
  assert.deepEqual(chk('<view wx:for="{{gres ? [badN] : []}}" wx:key="*this"></view>'), [], 'cond ? [x] : []')
  assert.deepEqual(chk('<view wx:for="{{[0, 1, 2]}}" wx:key="*this"></view>'), [], '不重字面量')
  assert.deepEqual(chk('<view wx:for="{{[1, 1]}}" wx:key="*this"></view>'), ['*this'], '重值字面量')
  assert.deepEqual(chk('<!-- <view wx:for="{{l}}" wx:key="index"></view> -->'), [], '注释不算')
})

test('主因:章节门逐字解码每字带位次 i,wx:key 用 i;印章 / 纪念卡 / 成就 / 收藏都带位次', () => {
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  const js = read('pages/playkit/components/chapter-flip/index.js')
  assert.ok(!/wx:key="index"/.test(wxml), 'chapter-flip 不再有 wx:key="index"')
  for (const f of ['k', 't', 'd']) assert.ok(wxml.includes('<text wx:for="{{copy.' + f + '}}" wx:key="i"'))
  assert.match(js, /jobs\.push\(\{ set: \(v\) => \{ v\.i = i; plan\[key\]\[i\] = v; \}/)
  assert.match(js, /stats: stats\.map\(\(_, j\) => \(\{ j, v: \[\], k: \[\] \}\)\)/)
  // 印章:重字(如「哈哈」)也不撞
  const sealSrc = js.match(/const keyedSeal = [^\n]+/)[0]
  const keyedSeal = new Function(sealSrc + '; return keyedSeal;')()
  const G = require('../../pages/playkit/utils/flip-gates.js')
  const lay = keyedSeal(G.sealLayout('哈哈哈哈'))
  lay.cols.forEach((col) => assert.deepEqual(col.ch.map((x) => x.k), col.ch.map((_, i) => i)))
  assert.deepEqual(lay.cols.map((c) => c.k), [0, 1])
})

test('答题字池那一页(playkit-qa):表头 / 表格格 / 波形 / 反馈图都带位次,原字符串字段不变', () => {
  const wxml = read('pages/playkit/components/playkit-qa/index.wxml')
  assert.ok(wxml.includes('wx:for="{{tableHead}}" wx:key="k">{{item.t}}'))
  assert.ok(wxml.includes('wx:for="{{item.cellRows}}" wx:for-item="cell" wx:key="c">{{cell.t}}'))
  assert.ok(wxml.includes('wx:for="{{waveBars}}" wx:key="k"'))
  assert.ok(wxml.includes('wx:for="{{feedbackShots}}" wx:key="k"'))
  assert.ok(!/wx:for-index="c" wx:key="c"/.test(wxml))
})

test('keyed():对象列表浅拷并带位次 _k,不改原对象;类数组对象照样摊平', () => {
  const { keyed } = require('../../pages/playkit/utils/kit-list.js')
  const src = [{ text: 'a' }, { text: 'a' }]
  const out = keyed(src)
  assert.deepEqual(out.map((x) => x._k), [0, 1])
  assert.equal(src[0]._k, undefined, '不写回原对象')
  assert.deepEqual(keyed({ 0: { t: 'x' }, 1: { t: 'y' } }).map((x) => x.t + x._k), ['x0', 'y1'])
  assert.deepEqual(keyed('x'), [])
})

test('走过的站名 / 章末变化:去空去重后按值本身作 key', () => {
  const arc = require('../../pages/play/utils/life-archive.js')
  const nodes = [{ name: 'A', done: true, lat: 1, lng: 1 }, { name: 'A', done: true, lat: 1, lng: 1 }, { name: '', done: true, lat: 1, lng: 1 }, { name: 'B', done: true, lat: 1, lng: 1 }]
  assert.deepEqual(arc.fromServer({}, nodes).stations, ['A', 'B'])
  const play = read('pages/play/index.js')
  assert.match(play, /Array\.from\(new Set\(d\.changed\.filter\(\(text\) => typeof text === 'string' && text\.trim\(\) !== ''\)\)\)/)
})

test('Q107d:空背包那句说明在 Skyline 下给定宽(居中 flex 列里不折行冲出留白);WebView 不挂 k--sky', () => {
  const wxml = read('pages/playkit/components/proto-bag/index.wxml')
  const wxss = read('pages/playkit/components/proto-bag/index.wxss')
  assert.ok(wxml.includes('<view class="pb-empty{{_sky ? \' k--sky\' : \'\'}}" wx:if="{{counts.empty}}">'))
  assert.match(wxss, /\.pb-empty\.k--sky \.pb-empty__b, \.pb-empty\.k--sky \.pb-empty__s \{ width: 100%; box-sizing: border-box; \}/)
  assert.ok(!/\.pb-empty__s \{[^}]*(min|max)\(/.test(wxss), '不用 min() / max()(Skyline 宽高里会算成 0)')
  assert.match(read('pages/playkit/components/proto-bag/index.js'), /behaviors: \[reducedMotionBehavior/, '_sky 来自 reduced-motion behavior')
})
