'use strict'
// 截图用的壳：真的总控、结局那一屏、路线图、护照。这里只把一局摆到「结局讲完、最后一屏」，再照 play-order.js 的先后往下说
const flow = require('../../../../pages/playrun/components/run-stage/engine/flow.js')
// 验收台没有手机的文件：掷骰那一屏下好的图照线上的地址给
const { store } = require('../../../../pages/playrun/components/run-pet/store.js'); store.path = (u) => u
const die = (n) => ({ n, ok: true, total: n, final: true, crit: false })
const RUN = { enabled: true, phase: 'DONE', stateVersion: 9, sessionId: 's', pet: 'peng', card: { serial: 'CY-0001', completedAt: '2026-12-24 21:00' }, start: die(12), mid: die(20), end: die(17), zero: [], echo: [], road: { over: true, now: 0 }, answers: [], deeds: [], items: [], stat: { hp: 3, sta: 5, luck: 3 }, say: {}, heals: {}, place: {}, ending: { version: 'good', lines: ['天亮以前，架子空了。', '最后一件东西，是你自己。'], card: '天亮以前' } }
Component({
  properties: { look: { type: String, value: 'stardust' } }, data: { info: null, said: [] },
  lifetimes: { attached() { globalThis.SEAM = this } },
  methods: {
    begin(o) { this.setData({ info: o.info }, () => { const c = this.selectComponent('#stage'), run = { ...RUN, pet: o.pet || 'peng' }; this.c = c; this.c.setData({ reduced: !!o.reduced }); Object.assign(c, { _api: {}, _bells: {}, _fails: 0, _reads: 0, _err() {}, _net() {} }); c._s = { ...flow.create({ book: true, map: true, reduced: !!o.reduced }), run, seen: run, lock: run.pet, scene: 'ending', step: 'last', resumed: true, fails: 0, reads: 0 }; c._go({ type: 'page', name: 'noop' }) }) },
    take() { this.c._go({ type: 'page', name: 'memento' }) },
    onPage(e) { const to = { 'tale-done': 'map', 'map-done': 'passport' }[e.detail.type]; this.data.said.push(e.detail.type); if (to) this.c.tell(to) },
    state() { const { d } = this.c.data; return { scene: this.c._s.scene, step: this.c._s.step, parts: Object.keys(d).join(' '), said: this.data.said.join(' '), book: ((this.c.selectComponent('#run-passport') || {}).data || {}).ready } },
  },
})
