'use strict'
// 没开掷骰的主题：背包、「我的状态」、结算三处，每一步记下页面数据和三张卡读到的数。off.base.json 是改动以前（09f5533f7）录的。
// 重录：node off.js --save
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const { open, sleep, X } = require('../story-page/kit.js'), { component } = require('../story-page/mount.js')
const TIME = /(at|time|now|clock|elapsed)$/i
const clean = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'number' && (x > 1e11 || TIME.test(k)) || typeof x === 'string' && /^\d\d:\d\d$/.test(x) ? '#' : x)) || 'null')   // 几点、用时几秒不比
const VIEW = { sessionId: 's1', version: 1, status: 'ACTIVE', inventoryEnabled: true, hpEnabled: true, hp: 3, hpMax: 5, hpName: '生命', luckEnabled: true, luck: 1, luckMax: 3, stamina: 4, staminaMax: 6, capacity: 6, used: 2, allowDiscard: true, contents: [{ id: 'a', kind: 'ITEM', name: '旧钥匙', stat: 'hp', delta: 1 }, { id: 'b', kind: 'ITEM', name: '车票', content: '去程' }], pending: { p1: { itemId: 'c', name: '手电' } }, clues: [{ id: 'k', name: '灯塔', scope: 'TEAM', sources: [{ title: '第1站', blocks: [{ text: '灯还亮着' }] }] }] }
const CARD = { attributes: [{ stateKey: 'counter.hp', label: '生命值', value: 3, max: 5, percent: 60 }, { stateKey: 'counter.sta', label: '体力', value: 4, max: 6, percent: 66 }, { stateKey: 'counter.luck', label: '幸运值', value: 1, max: 3, percent: 33 }], rpg: null }

/** 真的结算卡、背包，读页面上现在的数 */
function sheet(page, kind) {
  global.getCurrentPages = () => [page]
  const c = component(path.join(X, 'pages/playkit/components/proto-sheets/index'), { kind: '', look: page.data.lookClass, reducedMotion: true }); c.draw = () => {}
  c.setData({ kind }); const v = c.data.v; global.getCurrentPages = () => []; return v
}
function bag(page) {
  const c = component(path.join(X, 'pages/playkit/components/proto-bag/index'), {}); c.draw = () => {}; c._attached = true; c.setData({ bag: page.data.themeBag, nodes: page.data.nodes, lookClass: page.data.lookClass, show: true })
  const d = c.data; return { stats: d.stats, items: (d.gridItems || []).map((i) => i.name), counts: d.counts }
}

async function walk(style) {
  const w = await open({ topic: 9, dice: false, look: { style, palette: 'DEFAULT' } }), p = w.page, out = {}
  p.refreshThemeBackpack = () => Promise.resolve(false)
  const mark = async (name) => { await sleep(80); const { dice, ...d } = p.data; out[name] = clean({ bag: bag(p), recap: sheet(p, 'recap'), record: sheet(p, 'record'), charOv: d.charOv, themeBag: d.themeBag, clue: d.clueDrawer, evidence: d.evidence, n: d.evidenceCount, on: d.bagRunOn, help: d.helpPanel, reward: d.pReward }) }
  await w.enter(); await mark('进故事')
  p._hudCard = CARD; p.setData({ hudChar: { state: 'ok', ava: '', attrs: CARD.attributes } })
  const round = async (t) => { p.openThemeBackpack(); await mark(t + '背包'); p.closeThemeBackpack(); p.openCharOverlay(); await mark(t + '状态'); p.closeCharOverlay(); p.openClueDrawer(); p.openEvidenceCards(); await mark(t + '线索'); p.closeClueDrawer(); p.closeEvidenceCards() }
  await round('空的'); await w.stop('choice'); await w.stop('choice'); await round('走两站'); p._applyThemeView(VIEW); await round('主题自己的'); await w.stop('choice'); await mark('再走一站')
  w.close(); return out
}
const LOOKS = ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']
const sum = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16)]))
module.exports = { walk, sum, LOOKS, sheet, bag }
if (require.main === module) (async () => { const all = {}; for (const k of LOOKS) all[k] = await walk(k); fs.writeFileSync(process.argv[2] === '--save' ? path.join(__dirname, 'off.base.json') : process.argv[2], JSON.stringify(process.argv[2] === '--save' ? Object.fromEntries(Object.entries(all).map(([k, v]) => [k, sum(v)])) : all, null, 1) + '\n'); process.exit(0) })()
