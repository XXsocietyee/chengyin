'use strict'
// 只给对照图用，见 index.wxml
const { reply } = require('../../../../../chengyinhub-xcx/pages/playrun/components/run-duel/demo.js')
const { tuneSuggest } = require('./demo.js')
const { skin } = require('../../../../../chengyinhub-xcx/pages/playrun/skins/index.js')
const base = require('../../../../../chengyinhub-xcx/pages/playrun/core/base-behavior.js')
Component({
  behaviors: [base],
  properties: { duel: { type: Object, value: null }, kind: { type: String, value: '' }, ball: { type: Object, value: null }, icons: { type: Object, value: null } },
  data: { step: '', openData: {}, duelData: {}, geo: null, lean: '', petLean: '', quake: '', back: '', name: '最后一件失物' },
  lifetimes: { attached() {
    const d = this.data, k = skin(d.look, d.pal), n = [1, 3, 5].map((i) => parseInt(k.ink.slice(i, i + 2), 16)).join(',')
    this.setData({ name: '最后一件失物' + (d.kind === 'first' ? '' : ' · 最后一夜'), back: 'top:74px;--cyb-ink:' + k.ink + ';--cyb-ink-rgb:' + n + (k.light ? ';--cyb-bg:rgba(255,252,244,.7)' : ''), duelData: { kind: d.kind, icons: d.icons || {} }, step: d.kind === 'first' ? 'lead' : '', openData: { step: 'lead' } })
    wx.nextTick(() => { const p = this.selectComponent('#pet'); if (p && p.box) this.setData({ geo: { pet: p.box() } }) })
  } },
  methods: {
    _geo() { const q = this.selectComponent('#run-duel'); if (q && q.geo) this.setData({ geo: q.geo() }) },
    onAct(e) {
      const a = e.detail; this.fireAct(a.type, a.payload); if (a.type === 'refresh') return
      if (this.data.kind === 'first') this.setData({ step: 'roll', openData: { step: 'roll' } })
      setTimeout(() => this.setData({ duel: tuneSuggest(reply(this.data.duel, a)) }), 16)
    },
    onDone(e) { this.fireDone(e.detail); if (this.data.kind === 'first') { this._geo(); this.setData({ step: 'after', openData: { step: 'after' } }) } },
    onOpened() { this._geo(); this.setData({ step: 'points' }) },
    onCue(e) {
      const { who, do: what, args } = e.detail, v = args && args[0]
      if (who !== 'page') { const q = this.selectComponent('#run-duel'), p = this.selectComponent('#pet'); if (q) { q.cue(who, what, args); this._geo() } else if (p && p[what]) p[what](...args); return }
      const { W, H } = { W: wx.getWindowInfo().windowWidth, H: wx.getWindowInfo().windowHeight }
      if (what === 'shake') this.setData({ quake: this.data.quake === 'a' ? 'b' : 'a' })
      if (what === 'lean') this.setData({ lean: v.x || v.y ? 'transform:translate(' + v.x + 'px,' + v.y + 'px) scale(' + (1 + 2 * Math.max(Math.abs(v.x) / W, Math.abs(v.y) / H)) + ')' : '', petLean: v.x || v.y ? 'transform:translate(' + v.pet + 'px,' + v.y + 'px)' : '' })
    },
  },
})
