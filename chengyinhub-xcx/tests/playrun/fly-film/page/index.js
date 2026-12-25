'use strict'
// 截图、测试用的壳：真的 play-fly 页面方法（下清单、下片子、备着、起飞）+ 真的开场组件；结局那半是真的总控、路线图、护照（同 map-seam）。
const fly = require('../../../../pages/play/utils/play-fly.js').methods()
const flow = require('../../../../pages/playrun/components/run-stage/engine/flow.js'), { playOf } = require('../../../../pages/playrun/story/passport-play.js')
const { store } = require('../../../../pages/playrun/components/run-pet/store.js'); store.path = (u) => u
const die = (n) => ({ n, ok: true, total: n, final: true, crit: false })
const RUN = { enabled: true, phase: 'DONE', stateVersion: 9, sessionId: 's', pet: 'peng', card: { serial: 'CY-0001', completedAt: '2026-12-24 21:00' }, start: die(12), mid: die(20), end: die(17), zero: [], echo: [], road: { over: true, now: 0 }, answers: [], deeds: [], items: [], stat: { hp: 3, sta: 5, luck: 3 }, say: {}, heals: {}, place: {}, ending: { version: 'good', lines: ['走完了。'], card: '走完了' } }
Component({
  properties: { look: { type: String, value: 'paper' }, pal: { type: String, value: 'blue' } },
  data: { routeFly: { show: false }, reducedMotion: false, end: false, info: null },
  lifetimes: { created() { Object.keys(fly).forEach((k) => { if (!(k in this)) this[k] = fly[k] }) }, attached() { globalThis.FLY = this } },
  methods: {
    _flyPatchKm() {}, _briefBg() {}, _diceTell() {}, _runSessionScope: () => 's', _orderFlies: () => true,
    onRouteFlySet() { this.set = true }, onGo() { this.gone = true },
    /** 进页：拿到清单，开始下 */
    prep(o) {
      this._look = { style: this.data.look.toUpperCase(), palette: this.data.pal.toUpperCase() }; this._flyBase = o.base; this._filmBase = o.base.replace(/maps\/$/, 'film/'); this._topicMeta = { city: '样城', totalTime: 5400 }
      // 前几样页面方法自己读，这张壳不画，不走 setData
      Object.assign(this.data, { topicId: '1', topicName: '样片', nodes: o.nodes, chapterCards: [{ id: 1, title: '第一章' }], dice: { on: o.dice !== false, page: {} } }); this.setData({ reducedMotion: !!o.reduced }); this._flyPrep()
    },
    hold() { this._flyStart(null) }, fly() { return this._flyStart(() => {}) },
    /** 走完全部的站，停在结局最后一屏 */
    last(o = {}) {
      const page = { passport: { play: playOf(this.data, null), film: this._flyLayout && this._flyLayout.film, ticket: null } }
      this.setData({ routeFly: { show: false }, end: true, info: page }, () => { const c = this.selectComponent('#stage'); this.c = c; this.c.setData({ reduced: !!o.reduced }); Object.assign(c, { _api: {}, _bells: {}, _fails: 0, _reads: 0, _err() {}, _net() {} }); c._s = { ...flow.create({ book: true, map: true, reduced: !!o.reduced }), run: RUN, seen: RUN, lock: 'peng', scene: 'ending', step: 'last', resumed: true, fails: 0, reads: 0 }; c._go({ type: 'page', name: 'noop' }) })
    },
    take() { this.c._go({ type: 'page', name: 'memento' }) },
    onPage(e) { const to = { 'tale-done': 'map', 'map-done': 'passport' }[e.detail.type]; if (to) this.c.tell(to) },
    job() { const m = this.c && this.c.selectComponent('#run-map'); return m && m._job },
    state() { const { d } = this.c.data; return { scene: this.c._s.scene, step: this.c._s.step, parts: Object.keys(d).join(' ') } },
  },
})
