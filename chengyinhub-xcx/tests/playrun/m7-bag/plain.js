'use strict'
// 没开掷骰的主题：走站、开背包（换三页、用、丢、装）、线索、证据卡、各处按返回，每一步记下页面的全部数据、发过的请求、提示，和 wxml 里那几个按钮在不在。
// node plain.js --save 重录 plain.base.json；现在这份录自 f855299fc，在 dice/story-all（708eff6d3）上重录过，一字不差。dice/tests-10 上又重录过：和 feat/dice-run 逐字段比，只多了 tail、trailOff、remindOff、finFit、look.dice 五个空初值。node plain.js 文件 = 存整份，给两边逐字比
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
let seed = 7; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const kit = require('../story-page/kit.js'), { sleep, X } = kit
const L = ['index', 'play-tools'].map((f) => fs.readFileSync(path.join(X, 'pages/play', f + '.wxml'), 'utf8')).join('\n')   // 「更多」里的行在 play-tools.wxml
const calc = (e, d) => new Function('d', 'with(d){return !!(' + e + ')}')(new Proxy(d, { has: (o, k) => typeof k === 'string', get: (o, k) => (k === Symbol.unscopables ? undefined : o[k]) }))
const rows = (d) => ['openThemeBackpack', 'openClueDrawer', 'openCasebook', 'openEvidenceCards'].map((tap) => [tap, ...[...L.matchAll(new RegExp('wx:if="\\{\\{([^"]*)\\}\\}" bindtap="' + tap + '"', 'g'))].map((m) => calc(m[1], d))])
const TIME = /(at|time|now|clock|elapsed)$/i
const clean = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'function' || (typeof x === 'number' && (x > 1e11 || TIME.test(k))) || (typeof x === 'string' && /^\d\d:\d\d$/.test(x)) ? '#' : x) ?? null))   // 几点、用时几分几秒不比
/** 主题自己配了物品的那一份背包 */
const VIEW = (n) => ({ sessionId: 's1', version: n, status: 'ACTIVE', inventoryEnabled: true, hpEnabled: true, hp: 3, hpMax: 5, luckEnabled: true, luck: 1, luckMax: 3, capacity: 6, used: 2, allowDiscard: true, contents: [{ id: 'a', kind: 'ITEM', name: '旧钥匙', stat: 'hp', delta: 1 }, { id: 'b', kind: 'ITEM', name: '车票', content: '去程' }].slice(0, n), pending: { p1: { itemId: 'c', name: '手电' } }, clues: [{ id: 'k', name: '灯塔', scope: 'TEAM', sources: [{ title: '第1站', blocks: [{ text: '灯还亮着' }] }] }] })

async function walk(o) {
  seed = 7; const out = [], toasts = []
  // 旧指纹记录的是每站均未用提示，缺少记录现在表示未知。
  const body = (d) => d.nodes.forEach((n, i) => { n.usedHints = []; n.passText = i % 2 ? '' : '作者写的第 ' + (i + 1) + ' 句'; if (i === 0) n.picUrl = 'https://x.test/a.jpg' })
  const w = await kit.open({ user: 'bagtrace', topic: 9, dice: false, body, look: { style: o.style, palette: 'DEFAULT' } }), p = w.page
  p.refreshThemeBackpack = () => Promise.resolve(false)   // kit 把它换成了空的，这里动作没成时要接着它往下走
  global.wx.showToast = (t) => toasts.push(t.title)
  const mark = async (name) => { await sleep(out.length ? 120 : 500); const d = clean(p.data); out.push({ name, data: d, rows: rows(p.data), log: w.log.slice(), toasts: toasts.slice() }) }
  await w.enter(); await mark('进故事')
  const round = async (tag) => {
    p.openThemeBackpack(); await mark(tag + '背包'); for (const key of ['clues', 'game', 'items']) { p.changeThemeBackpackTab({ detail: { key } }); await mark(tag + '背包 ' + key) }
    for (const [operation, id] of [['USE', 'a'], ['DISCARD', 'b'], ['RECEIVE', 'p1']]) { await p.onThemeBagAction({ detail: { operation, id } }); p._themePending = null; await mark(tag + operation) }
    p.closeThemeBackpack(); p.openClueDrawer(); await mark(tag + '线索'); p.openLeaveConfirm(); await mark(tag + '线索开着按返回'); p.closeLeaveConfirm(); p.closeClueDrawer()
    p.openEvidenceCards(); await mark(tag + '证据卡'); p.closeEvidenceCards(); p.openThemeGameplay(); await mark(tag + '任务'); p.closeThemeBackpack()
  }
  await round('没有东西 '); await w.stop('choice'); await w.stop('choice'); await mark('走完两站'); await round('走完两站 ')
  p._applyThemeView(VIEW(1)); await mark('主题自己的背包'); p._applyThemeView(VIEW(2)); await mark('多了一件'); await round('主题自己的背包 '); await w.stop('choice'); await mark('再走一站')
  p.openLeaveConfirm(); await mark('按返回'); w.close(); return out
}
const CASES = { 星尘: { style: 'STARDUST' }, 纸本: { style: 'PAPER' }, 末世: { style: 'SURVIVAL' }, 城市: { style: 'CYBER' } }
// 玩法包放行时机由首次进场测试核对。只在指纹副本上还原旧值。
const sum = (steps) => Object.fromEntries(steps.map((x) => {
  const step = { ...x, data: { ...x.data, kitGrace: false } }
  return [x.name, crypto.createHash('sha256').update(JSON.stringify(step)).digest('hex').slice(0, 16)]
}))
module.exports = { walk, CASES, sum }
if (require.main === module) (async () => { const all = {}; for (const k of Object.keys(CASES)) all[k] = await walk(CASES[k]); const save = process.argv[2] === '--save'; fs.writeFileSync(save ? path.join(__dirname, 'plain.base.json') : process.argv[2], JSON.stringify(save ? Object.fromEntries(Object.entries(all).map(([k, v]) => [k, sum(v)])) : all, null, save ? 1 : 0) + '\n'); process.exit(0) })()
