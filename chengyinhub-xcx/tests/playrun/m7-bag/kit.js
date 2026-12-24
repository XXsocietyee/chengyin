'use strict'
// 真故事页（story-page/kit.js）上打开背包、线索、证据卡：按钮在不在看页面 wxml 的条件，手指按在真的 proto-bag 上。
const fs = require('node:fs'), path = require('node:path')
const rig = require('../m7-f/rig.js')
const base = require('../m7-aa/kit.js'), { X } = base
const WXML = ['index', 'play-tools'].map((f) => fs.readFileSync(path.join(X, 'pages/play', f + '.wxml'), 'utf8')).join('\n')   // 「更多」里的行在 play-tools.wxml
const calc = (e, d) => new Function('d', 'with(d){return !!(' + e + ')}')(new Proxy(d, { has: () => true, get: (o, k) => (k === Symbol.unscopables ? undefined : o[k]) }))
/** 页面上绑着这个方法的那几个按钮，现在有几个看得见 */
const seen = (w, tap) => [...WXML.matchAll(new RegExp('wx:if="\\{\\{([^"]*)\\}\\}" bindtap="' + tap + '"', 'g'))].filter((m) => calc(m[1], w.page.data)).length
/** 站点带上题面和照片：第 1 站拍照，其余的选项 a 是玩家选的那句 */
const PICK = '她以为带子没送到'
const body = (d) => d.nodes.forEach((n, i) => { n.advancedConfigJson = JSON.stringify({ enabled: true, qa: { options: [{ id: 'a', text: PICK }, { id: 'b', text: '她早就忘了' }] } }); if (i === 0 && n.done) n.picUrl = 'https://example.com/a.jpg' })
const toasts = [], d = (w) => w.page.data
async function open(o) {
  const w = await base.open(Object.assign({ body }, o)); toasts.length = 0
  global.wx.showToast = (t) => toasts.push(t.title)
  w.toasts = toasts; w.items = () => w.page.data.themeBag.items.map((i) => i.name); w.stats = () => w.page.data.themeBag.valueRows.map((r) => r.value)
  /** 走完下一站，这道题一次答对，有东西送 */
  w.right = async (kind) => { const n = w.done.size + 1; w.call('GET', '/dev/stop', { topicId: d(w).topicId, stop: n, kind: kind || 'choice', clean: 1 }); w.done.add(n); w.page.loadData(); await base.sleep(170) }
  w.op = (op) => w.log.filter((l) => l === 'POST /api/play/check/run/' + op).length
  /** 点开背包里那一件，按「使用／丢弃」；按钮不在、或者正忙就按不到 */
  w.press = (operation, id) => {
    const bag = rig.bagOf(w.page)
    bag.setData({ busy: w.page.data.themeBagBusy })
    if (operation === 'USE' || operation === 'DISCARD') bag.openItem({ currentTarget: { dataset: { id } } })
    const b = flat(bag.tree()).find((x) => Array.isArray(x) && x[1] && x[1]['data-operation'] === operation); if (!b) return false
    const n = bag.events.length; bag.onAction({ currentTarget: { dataset: { operation, id: b[1]['data-id'] || id } } })
    if (bag.events.length === n) return false
    w.page.onThemeBagAction({ detail: bag.events[bag.events.length - 1][1] }); return true
  }
  return w
}
const flat = (t) => (Array.isArray(t) ? [t].concat(...t.map(flat)) : [])
/** 线索卡、证据卡现在画着什么 */
const sheet = (rows, empty) => rig.sheetOf(rows, empty).tree()
module.exports = { ...base, open, seen, sheet, PICK, rig }
