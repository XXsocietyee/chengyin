'use strict'
// 背包、底部卡、工具卡、列表卡的 wxml 按同一份数据展开成节点，取指纹。node same.js <另一份检出的 chengyinhub-xcx> 重录 same.base.json（现在这份录自 feat/dice-run 5f3403be0）
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { page } = require('../../lib/wxml-nodes.js')
const FILES = { 背包: 'pages/playkit/components/proto-bag', 底部卡: 'components/proto-pop/sheet', 工具卡: 'pages/play/components/tools-sheet', 列表卡: 'pages/playkit/components/list-sheet' }
const NODES = [{ id: 1, name: '没有签的那一件', done: true, imgUrl: 'https://x.test/a.jpg', chapterId: 1 }, { id: 2, name: '洇开的两个字', done: true, chapterId: 2 }, { id: 3, name: '断成四截的带子', chapterId: 2 }]
const BAG = { capacity: 6, used: 2, items: [{ id: 'a', name: '桂花糕', initial: '桂', art: 'https://x.test/cake.png', effectText: '体力 +2', canUse: true, canDiscard: true }, { id: 'b', name: '旧车票', initial: '旧', effectText: '纪念品' }], pendingRows: [{ id: 'p', name: '护身符', fx: '幸运值 +1', canClaim: true, quantity: 1 }], valueRows: [{ key: 'hp', value: 4, max: 5, name: '生命值' }], healRow: { title: '归零挑战', text: '先休息' }, taskRows: [{ id: 't', state: 'now', mark: '5', name: '阁楼的箱子', text: '正在前往' }], clues: [] }
const ROWS = [{ a: '1', t: '第 3 张', d: '没有签的那一件' }], PICS = [{ photo: 'https://x.test/a.jpg', name: '没有签的那一件' }]
/** 真的组件代码跑一遍，拿到它喂给 wxml 的数据。随机数固定，两边毛边一样 */
function make(X, dir, props) {
  const file = path.join(X, dir, 'index.js'); let def; const was = [global.Component, global.Behavior, global.wx, Math.random]
  global.Component = (d) => { def = d }; global.Behavior = (d) => d; global.wx = { getStorageSync: () => '' }; Math.random = () => 0.42
  try {
    delete require.cache[require.resolve(file)]; require(file)
    const c = { ...def.methods, data: { reducedMotion: false, _sky: false }, triggerEvent() {}, setData(p, cb) { Object.assign(this.data, p); if (cb) cb.call(this) }, selectComponent: () => null, createSelectorQuery: () => ({ select: () => ({ boundingClientRect: (f) => ({ exec: () => f({ width: 374, height: 600 }) }) }) }) }
    Object.keys(def.properties).forEach((k) => { c.data[k] = def.properties[k].value }); Object.assign(c.data, JSON.parse(JSON.stringify(def.data || {})), props)
    Object.keys(def.observers || {}).filter((k) => k !== 'show' && k !== 'show, out').forEach((k) => def.observers[k].apply(c, k.split(', ').map((n) => c.data[n])))
    if (dir.endsWith('/sheet')) { c._open(); if (c.data._kind === 'paper' && !c.data._tear && !c.data._paper) c._deckle(c._seq) }
    if (c._sheetT) clearTimeout(c._sheetT)
    return c.data
  } finally { [global.Component, global.Behavior, global.wx, Math.random] = was }
}
// <include> 就地换成那一份（背包的收藏那几枚在 stamps.wxml 里）
const wxml = (f) => fs.readFileSync(f, 'utf8').replace(/<include src="([^"]+)"\s*\/>/g, (_, s) => wxml(path.join(path.dirname(f), s)))
const nodes = (X, dir, props) => { const f = path.join(X, dir, 'index.wxml'); return page(wxml(f), path.dirname(f))(make(X, dir, props)) }
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'].flatMap((s) => ['default', 'red', 'white'].map((p) => `look--${s} look-palette--${p}`)).concat('')
function all(X, more = '') {
  const out = {}, put = (n, dir, props) => { out[n] = nodes(X, dir, props) }
  for (const l of LOOKS) { const look = l + more, bag = { bag: more ? BAG : { ...BAG, healRow: null }, tabs: [{ key: 'items', label: '物品' }, { key: 'clues', label: '线索' }, { key: 'game', label: '任务' }], lookClass: look, nodes: NODES, city: '白塔渡口', show: true, sheetOn: true }
    put(`背包 ${l}`, FILES.背包, bag); put(`背包点开 ${l}`, FILES.背包, { ...bag, detail: BAG.items[0], tab: 'items' })
    put(`底部卡 ${l}`, FILES.底部卡, { show: true, look, kicker: '背包', title: '标题', topGap: 88 }); put(`底部卡中性 ${l}`, FILES.底部卡, { show: true, look, neutral: true, title: '标题' })
    put(`工具卡 ${l}`, FILES.工具卡, { show: true, look }); for (const [n, rows] of [['行', ROWS], ['照片', PICS], ['空', []]]) put(`列表卡${n} ${l}`, FILES.列表卡, { show: true, look, rows, empty: '空的' }) }
  // 页面上摆这几张卡的两段。没开掷骰时页面里没有 dice，微信里 dice.on 就是「没有」；这里的展开器会报错，给个空的
  const d = { dice: {}, kitReady: true, lookOn: true, lookClass: 'look--paper look-palette--red', themeBackpackOpen: true, themeBackpackTab: 'game', themeBag: { ...BAG, taskRows: null, counts: { clues: 1, actionRows: 0 }, clues: [{ id: 'k', name: '灯塔', content: '灯还亮着' }], actionRows: [], names: {} }, chrome: {}, clueDrawer: { show: true, rows: ROWS }, evidence: { show: true, count: 1, rows: PICS }, nodes: NODES }
  for (const f of ['theme-backpack', 'play-help']) out['页面 ' + f] = page(fs.readFileSync(path.join(X, 'pages/play', f + '.wxml'), 'utf8'), path.join(X, 'pages/play'))(d)
  return out
}
// 后来加的几个传值：没开掷骰时值就是这一个，屏上什么都不多。比之前去掉，底稿不重录；值不对、多了别的，照样红
const EXTRA = { 'list-sheet': { class: '' }, 'proto-sheet': { head: true }, 'proto-bag': { drop: null, 'bind:dropopen': 'openRewardCollection', 'bind:dropnext': 'closeRewardDrop' }, view: { 'data-t': '好的' } }
const noSlot = (l) => l.map((c) => (Array.isArray(c) && Array.isArray(c[0]) ? noSlot(c) : c)).filter((c) => !/^\["slot",\{\}(,\[\])?\]$/.test(JSON.stringify(c)))   // 列表卡中间那个空插槽
const bare = (v) => (!Array.isArray(v) ? v : typeof v[0] === 'string' && v[1] && typeof v[1] === 'object' && !Array.isArray(v[1])
  ? [v[0], Object.fromEntries(Object.entries(v[1]).filter(([k, x]) => !((EXTRA[v[0]] || {})[k] === x && k in (EXTRA[v[0]] || {})))), ...(/^ls ls--/.test(v[1].class) ? noSlot(v.slice(2)) : v.slice(2)).map(bare)]
  : v.map(bare))
const sum = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, crypto.createHash('sha256').update(JSON.stringify(bare(v))).digest('hex').slice(0, 16)]))
module.exports = { all, sum, bare, nodes, FILES, BAG, NODES }
if (require.main === module) fs.writeFileSync(path.join(__dirname, 'same.base.json'), JSON.stringify(sum(all(path.resolve(process.argv[2]))), null, 1) + '\n')
