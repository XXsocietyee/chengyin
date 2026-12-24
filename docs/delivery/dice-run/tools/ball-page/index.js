'use strict'
// 只给对照图用，见 index.wxml
const { reply } = require('../../../../../chengyinhub-xcx/pages/playrun/components/run-ball/demo.js')
const base = require('../../../../../chengyinhub-xcx/pages/playrun/core/base-behavior.js')
const flip = (v, a, b) => (v === a ? b : a)
Component({
  behaviors: [base],
  properties: { ball: { type: Object, value: null }, feel: { type: Object, value: null }, data: { type: Object, value: null }, lines: { type: Array, value: [] }, petMode: { type: String, value: 'corner' } },
  data: { quiet: false, dim: false, quake: '', geo: null, lean: '', over: false, bye: false },
  lifetimes: { attached() { wx.nextTick(() => this._geo()) } },
  methods: {
    _geo() { const p = this.selectComponent('#pet'); if (p && p.box) this.setData({ geo: { pet: p.box() } }) },
    onCue(e) {
      const { who, do: what, args } = e.detail
      if (who === 'pet') { const p = this.selectComponent('#pet'); if (p && p[what]) p[what](...args) } else if (what === 'quiet') this.setData({ quiet: args[0], bye: !args[0] }); else if (what === 'lean') this.setData({ lean: args[0].x || args[0].y ? 'transform:translate(' + args[0].x + 'px,' + args[0].y + 'px)' : '' }); else if (what === 'shake') this.setData({ quake: flip(this.data.quake, 'a', 'b') })
      this.fireFeel(what)
    },
    onStage(e) {
      if (e.detail.type === 'shake') this.setData({ quake: flip(this.data.quake, 'ha', 'hb') })
      else { this.setData({ dim: true }); setTimeout(() => this.setData({ dim: false }), e.detail.ms) }
    },
    onAct(e) { const { type, payload } = e.detail; this.fireAct(type, payload); if (type === 'heal') setTimeout(() => this.setData({ ball: reply(this.data.ball, payload) }), 16) }, onDone(e) { if (this.data.ball) this.setData({ over: true }); this.fireDone(e.detail) }, onFeel(e) { this.fireFeel(e.detail.name) },
  },
})
