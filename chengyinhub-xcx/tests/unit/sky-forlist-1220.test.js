// 真机 z27 Skyline:glass-easel「for-list data … got type "undefined"」一趟路线 ×4180。
// 静态根因:故事行 <text wx:if="{{item.chars}}" wx:for="{{item.chars}}"> —— 同一节点上 wx:for 先于 wx:if 求值,
//   每一行没有逐字动效(chars)的正文在每次整表渲染都报一次。改成外包 <block wx:if> + wx:else。
// 另:插槽里常驻渲染的主题半屏(cy-sheet show 关着内容也在)与几处组件属性对象里的列表默认 []。
// 诊断:开发版 Skyline 写入后 wx:for 数据源不是数组 → 每条一次 console.info('[sky-diag] for-undefined', 路径)(vConsole 可筛)。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')
const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs[\s\S]*?<\/wxs>/g, '')

function pageFiles() {
  const out = [], todo = ['pages/play/index.wxml']
  while (todo.length) {
    const f = todo.shift(); if (out.includes(f)) continue; out.push(f)
    for (const m of read(f).matchAll(/<include\s+src="([^"]+)"/g)) todo.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])))
  }
  return out
}
function scanSources() {
  const files = pageFiles(), alias = new Set(['item', 'index']), src = new Set()
  for (const f of files) for (const m of read(f).matchAll(/wx:for-(?:item|index)="([^"]+)"/g)) alias.add(m[1])
  for (const f of files) for (const m of strip(read(f)).matchAll(/wx:for="\{\{\s*([^}]+?)\s*\}\}"/g)) {
    const e = m[1]
    if (/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(e) && !alias.has(e.split('.')[0])) src.add(e)
  }
  return [...src].sort()
}

test('for-src.js 与游玩页 wxml(含 include)里 wx:for 的数据源路径逐条相同', () => {
  assert.deepEqual([...require('../../pages/play/utils/for-src.js')], scanSources())
})

test('故事行逐字动效:wx:if 挪到外包 block(同节点 wx:for 先求值,没有 chars 的行每次都报 undefined)', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<block wx:if="\{\{item\.chars\}\}"><text wx:for="\{\{item\.chars\}\}" wx:for-item="c" wx:key="k" class="tfx__c[^>]*>\{\{c\.ch\}\}<\/text><\/block><block wx:else><text wx:if="\{\{item\.drop\}\}"/)
  assert.doesNotMatch(w, /<text wx:if="\{\{item\.chars\}\}" wx:for=/)
})

test('同一节点 wx:if + wx:for 的,数据源都在初值里是数组(不靠 wx:if 挡)', () => {
  // 剩下的几处:blastShards / layers / introList / themeBag.planRows 初值都是 [](theme-backpack 归一 planRows)
  const re = /<[a-zA-Z][\w-]*\b(?:[^>"']|"[^"]*"|'[^']*')*\bwx:for="\{\{([^}]+)\}\}"(?:[^>"']|"[^"]*"|'[^']*')*>/g
  const both = []
  for (const f of pageFiles()) for (const m of strip(read(f)).matchAll(re)) if (/\bwx:(?:if|elif)=/.test(m[0])) both.push(m[1])
  assert.ok(!both.includes('item.chars'))
})

test('常驻插槽 / 组件属性对象里的列表兜底 []', () => {
  const tb = read('pages/play/theme-backpack.wxml')
  for (const k of ['themeQuestChoice.choices', 'themeRewardPreview.pack.owners', 'themePendingClaim.owned', 'themeTradeForm.items']) assert.ok(tb.includes('wx:for="{{' + k + ' || []}}"'), k)
  const tr = read('pages/playkit/components/cy/theme-records/index.wxml')
  assert.equal(read('pages/topic/components/cy/theme-records/index.wxml'), tr, '分包副本逐字一致')
  for (const k of ['card.items', 'card.medals', 'card.epilogues']) assert.ok(tr.includes('wx:for="{{' + k + ' || []}}"'), k)
  assert.ok(read('pages/playkit/components/playkit/index.wxml').includes('wx:for="{{kit.terminalImages || []}}"'))
  const ps = read('pages/playkit/components/proto-sheets/index.wxml')
  for (const k of ['v.facts', 'v.chips', 'v.stats']) assert.ok(ps.includes('wx:for="{{' + k + ' || []}}"'), k)
  const xf = read('pages/playkit/components/xmas-finale/index.wxml')
  assert.ok(xf.includes('wx:for="{{info.tiles || []}}"'))   // lot.rows 由 XE.grid 恒给数组
})

function diagPage(env) {
  const infos = []
  const saved = { wx: global.wx, info: console.info, warn: console.warn }
  global.wx = { worklet: null, getAccountInfoSync: () => ({ miniProgram: { envVersion: env } }), setStorageSync() {} }
  console.info = (...a) => infos.push(a); console.warn = () => {}
  delete require.cache[require.resolve('../../pages/play/utils/story-sky.js')]
  const { methods } = require('../../pages/play/utils/story-sky.js')
  const page = { data: { themeBag: { actionRows: [] } }, setData(d, cb) { for (const k in d) { const ps = k.split('.'); let o = this.data; ps.slice(0, -1).forEach((p) => { o = o[p] = o[p] || {} }); o[ps[ps.length - 1]] = d[k] } if (cb) cb() } }
  page._skyDiag = methods._skyDiag
  page._skyDiag()
  return { page, infos, restore() { global.wx = saved.wx; console.info = saved.info; console.warn = saved.warn } }
}

test('开发版:写入后 wx:for 数据源不是数组 → 每条路径只打一次 [sky-diag] for-undefined;是数组不打', () => {
  const { page, infos, restore } = diagPage('develop')
  try {
    let cbHit = 0
    page.setData({ themeBag: { actionRows: [], clues: [], planRows: [], planMaterials: [], planGlobalActions: [], challengeNodes: [], tradeRows: [], tradeTargets: [] } }, () => cbHit++)
    assert.equal(infos.length, 0); assert.equal(cbHit, 1, '原回调照常')
    page.setData({ themeBag: { actionRows: [] } })
    const got = infos.map((a) => a[1]).sort()
    assert.deepEqual(got, ['themeBag.challengeNodes', 'themeBag.clues', 'themeBag.planGlobalActions', 'themeBag.planMaterials', 'themeBag.planRows', 'themeBag.tradeRows', 'themeBag.tradeTargets'])
    assert.ok(infos.every((a) => a[0] === '[sky-diag] for-undefined' && a.length === 2))
    page.setData({ themeBag: null }); page.setData({ seatTiles: undefined })
    assert.equal(infos.filter((a) => a[1] === 'themeBag.clues').length, 1, '同一路径只打一次')
    assert.ok(infos.some((a) => a[1] === 'seatTiles'))
    page.setData({ 'chapterRoute.stops': [1] })
    assert.ok(!infos.some((a) => a[1] === 'chapterRoute.stops'))
  } finally { restore() }
})

test('正式版不装诊断(setData 原样)', () => {
  const { page, infos, restore } = diagPage('release')
  try { page.setData({ seatTiles: undefined }); assert.equal(infos.length, 0) } finally { restore() }
})
