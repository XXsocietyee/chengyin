// proto/read-r7(REVIEW-r7-states 第 5 / 6 / 11 条 + 四种外观的正文块)的合同:值都取自原型 mp.html。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8')
const flow = require('../../pages/play/utils/flow-walk.js')

test('本章要走 N 站 · 约 M 分钟:第一站从上一章末站走过来的那段也算(原型 st.min 相加)', () => {
  const nodes = [
    { nodeId: 1, chapterId: 'c1', name: 'A', lat: 31.2, lng: 121.4, done: true },
    { nodeId: 2, chapterId: 'c2', name: 'B', lat: 31.204, lng: 121.4 },
    { nodeId: 3, chapterId: 'c2', name: 'C', lat: 31.205, lng: 121.4 },
  ]
  const r = flow.readingRoute(nodes, 'c2')
  assert.deepEqual(r.stops.map((s) => [s.n, s.now]), [[2, true], [3, false]])
  const inner = flow.readingRoute(nodes.slice(1), 'c2').minutes
  assert.ok(r.minutes > inner, '含 A→B 一段')
})

test('顶栏:有外观就一直有背包(原型 storyHud 恒有 bag),进度药丸贴右边圆钮,头像裁到脸', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /class="fx-story__act" wx:if="\{\{lookOn \|\| \(themeBag\.inventoryEnabled/)
  assert.match(wxml, /fx-story__chr \{\{companionInfo\.idle \? 'is-av' : ''\}\}/)
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.chfull\.is-proto \.hud2 \.theme-story-hud \{[^}]*align-self: flex-end;/)
  assert.match(css, /\.chfull\.is-proto \.fx-story__hd:not\(\.is-kit\) \{ align-items: flex-start;/)
  assert.match(css, /\.chfull\.is-proto \.look-city__credit \{ display: none; \}/, '3D 署名只在出发前')
})

test('正文块:正文图都是 hero 框可点大图;延伸阅读每行一张卡', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /wx:elif="\{\{item\.kind === 'image' && lookOn\}\}" class="hero hero--fit"/)
  assert.match(wxml, /class="chfull__opt-who" wx:if="\{\{lookOn && item\.who\}\}"/)
  assert.match(read('pages/play/index.js'), /this\.data\.lookOn \? lines\.map\(\(ln\) => \[ln\]\) : \[lines\]/)
  assert.match(read('pages/play/utils/play-look.js'), /selectAll\('\.hero'\)/)
  assert.match(read('pages/play/index.wxss'), /\.chfull\.is-proto \.chfull__opt \{ margin: 0 58rpx 8rpx;/)
})

test('截图 harness:阅读面等章首入场走完再拍,预览给一个玩家位置让罗盘下出距离', () => {
  const h = require('../../scripts/_shot_states.js')
  assert.deepEqual(h.STATE_STEPS.read.slice(4, 6), ['previewFix', 'settleRead'])
})

/** 极简 WXML 树:去注释,按引号感知地切标签(属性里的 > 不会截断),返回 { tag, attrs, children, parent }。 */
function wxmlTree(src) {
  const text = src.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '))
  const re = /<(\/?)([A-Za-z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g
  const root = { tag: '#root', attrs: '', children: [], parent: null }
  let cur = root, m
  while ((m = re.exec(text))) {
    const [, close, tag, attrs, self] = m
    if (close) {
      // 严格:闭合标签必须正好关掉栈顶,错一层就红(微信编译器不做容错配对)
      const line = text.slice(0, m.index).split('\n').length
      assert.equal(cur.tag, tag, '第 ' + line + ' 行 </' + tag + '> 关的是 <' + cur.tag + '>')
      cur = cur.parent
    } else {
      const node = { tag, attrs, children: [], parent: cur }
      cur.children.push(node)
      if (!self) cur = node
    }
  }
  assert.equal(cur, root, 'WXML 标签不配对')
  return root
}
const walk = (n, f) => { f(n); n.children.forEach((c) => walk(c, f)) }

test('r7b:WXML 严格解析——整页标签逐个配对;路线块是 chapterParas 循环 <block> 的第一个子节点、在不带条件的段落 view 之前,只看 item.routeBefore', () => {
  const root = wxmlTree(read('pages/play/index.wxml'))
  let route = null
  walk(root, (n) => { if (/class="ch-route ch-route--flow"/.test(n.attrs)) route = n })
  assert.ok(route, '有在流里的路线块')
  const loop = route.parent   // Skyline WP-A:每项包一层 .ch-li(scroll-view type="list" 的直接子节点 / list-item),它的父节点才是循环 <block>
  assert.match(loop.attrs, /class="ch-li[^"]*" list-item/)
  assert.equal(loop.parent.tag, 'block')
  assert.match(loop.parent.attrs, /wx:for="\{\{(?:chapterParas|plim\.head\(chapterParas, paraLimit\))\}\}"/)
  assert.equal(loop.children.indexOf(route), 0, '循环体里路线块排第一')
  const para = loop.children[1]
  assert.equal(para.tag, 'view')
  assert.match(para.attrs, /class="chfull__para /)
  assert.doesNotMatch(para.attrs, /wx:(if|elif|else)\b/, '段落 view 不带条件,一项一个')
  // 掷骰（没开就一个都不挂）：路上那颗骰子、支线跟在段落 view 后面，各自带条件
  loop.children.slice(2).forEach((n) => assert.match(n.attrs, /wx:if="\{\{dice\.(?:(mid|side) && dice\.\1\.at === index\b|plain\}\}")/, '段落后面只许多掷骰的三样：路上那颗、支线、骰子起不来时的按钮'))
  assert.match(route.attrs, /wx:if="\{\{item\.routeBefore && !\(dice\.leads\[chapter\.id\] && item\.route\.count === 1\)\}\}"/)
  let row = null
  walk(route, (n) => { if (/wx:for="\{\{item\.route\.stops\}\}"/.test(n.attrs)) row = n })
  assert.ok(row, '站点行按 item.route.stops 铺')
})

test('r7b:严格解析器自身——错配的闭合标签会红', () => {
  assert.throws(() => wxmlTree('<view><block><text>a</view></block>'), /关的是/)
  assert.doesNotThrow(() => wxmlTree('<view wx:if="{{a > b}}"><text>x</text><image src="a" /></view>'))
})

test('r7b:路线挂到第一段的下一项(routeBefore),_flowSync 刷新路线时一起改这一项', () => {
  const flow = require('../../pages/play/utils/flow-walk.js')
  const route = { minutes: 4, count: 2, stops: [{ id: 1 }, { id: 2 }] }
  const paras = flow.placeRoute([{ kind: 'text', routeAfter: true }, { kind: 'text' }, { kind: 'text' }], route)
  assert.deepEqual(paras.map((p) => !!p.routeBefore), [false, true, false])
  // 业主 12-14:本章没有站(count 0,如短路线上的「过去之灵」)就不挂「本章要走 0 站」
  assert.deepEqual(flow.placeRoute([{ kind: 'text', routeAfter: true }, { kind: 'text' }], { minutes: 0, count: 0, stops: [] }).map((p) => !!p.routeBefore), [false, false])
  assert.equal(paras[1].route, route)
  assert.match(read('pages/play/index.js'), /chapterParas: flowWalk\.placeRoute\(this\._castParas\(this\._carolParas\(items\)\)/)
  assert.match(read('pages/play/utils/flow-walk.js'), /findIndex\(\(p\) => p && p\.routeBefore\)[\s\S]{0,120}patch\['chapterParas\[' \+ k \+ '\]\.route'\] = patch\.chapterRoute/)
})
