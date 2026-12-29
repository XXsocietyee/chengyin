'use strict'
// 故事页的替身：正文是编的，类名 was 是旧的、new 是结局。最后一掷往后的接线全是真的（dice-run.js、play-order.js、page-fall.js、playrun/story/host.js、look.js、总控和里面的组件）
const dice = require('../../../../pages/play/utils/dice-run.js'), order = require('../../../../pages/play/utils/play-order.js'), PF = require('../../../../pages/play/utils/page-fall.js'), world = require('../../../../pages/play/utils/proto-world.js'), LC = require('../../../../pages/play/utils/look-colors.js')
const { createHost } = require('../../../../pages/playrun/story/host.js'), { createLook } = require('../../../../pages/playrun/story/look.js'), { playOf } = require('../../../../pages/playrun/story/passport-play.js'), { store } = require('../../../../pages/playrun/components/run-pet/store.js')
const SAMPLE = require('../../../../../contract/dice-run/samples.json')
store.path = (u) => u   // 验收台没有手机的文件：掷骰那一屏下好的图照地址给
const C = globalThis.CFG, NAMES = ['甲站桥头', '乙处', '丙处的灯', '丁处', '戊处', '己处', '辛处', '庚站渡口'], OLD = '这是上一章的正文，收场的时候不该看见。\n灯一盏一盏灭了，最后只剩门口那一盏。\n有人在柜台上留了一把钥匙，没有写名字。\n雨停以后，街上安静得能听见钟。'
const run = (name) => ({ ...SAMPLE[name], ...(C.said ? null : { echo: [] }) }), after = (ms, v) => new Promise((ok) => setTimeout(() => ok(v), ms))
let done = false
/** 掷完那份：C.end = 赢（不给也是）、平（刚好够）、输、掷出20、幸运 */
const over = () => { const r = run(C.end === '输' ? '遗憾' : '圆满'); const as = (o) => ({ ...r, end: { ...r.end, ...o } }); if (C.end === '掷出20') return as({ n: 20, total: 26, crit: true }); if (C.end === '幸运') return as({ n: 2, total: 9, lucky: true }); return C.end === '平' ? { ...r, end: { ...r.end, total: r.end.need } } : r }
const send = (url) => {
  if (globalThis.OFF) return after(60, { netFail: true, code: -1 })
  if (/journey\/ending/.test(url)) return after(C.ask || 60, { code: 200, data: C.chapter ? { chapter: { id: 9, name: '结局', blocks: [{ type: 'text', key: 'e', content: '天慢慢亮了。门口那盏灯还开着，钥匙不见了。' }] } } : {} })
  if (/\/roll$/.test(url)) done = true
  return after(80, { code: 200, data: done ? over() : run('结尾可以掷') })
}
const real = dice.methods(send, { toast() {} }), keep = {}
;['_diceSet', '_diceVeilSky', '_diceTip', '_diceTell', '_dicePage', '_diceTale', '_diceEndAsk', '_diceEndingChapter', '_diceTail', '_diceWait', '_taleHush', 'onDiceFeel'].forEach((k) => { keep[k] = real[k] })
Component({
  data: { inkc: '', topicId: 4, topicName: '样例路线', topicCover: '', tone: '', worldBg: '', stage: '', text: OLD, ending: false, order: 'read', reducedMotion: !!C.calm, chEnter: '', chapterGate: {}, chapterFull: true, nodes: NAMES.map((name, i) => ({ name, lat: .001 + i * .0009, lng: .001 + (i % 3) * .0011, done: true, doneAt: i + 1, picUrl: '', imgUrl: i % 3 && !C.bare ? `https://web/pic${i}.jpg` : '' })), chapterCards: [], chapter: { id: 1, atmosphereClass: '' }, themeBag: {}, walkPill: {},
    dice: { on: true, ready: true, look: C.look, pal: 'default', scene: 'story', lock: false, veil: false, fall: '', h: 844, page: { ending: { name: '样例路线' } } } },
  lifetimes: { attached() { globalThis.STORY = this } },
  // onDiceFeel 也是真的：末世那套倒下落地时 playrun/story/look.js 会叫它
  methods: { ...keep, _afterFrom: order.methods._afterFrom, _afterDone: order.methods._afterDone,
    _runSessionScope: () => 's', _diceSpot() {}, _playMember: () => '', _boundPlayOwner: () => '', _syncStatusBar() {}, _seatLay() {}, _skyBind() {}, _chapterWeather: () => 'clear', measureChapter() {}, _tiltStart() {}, _wayOver: () => true, _way: () => null, _wayMiss: () => null, _quizHud: () => null, _saveToAlbum() {},
    begin() {
      if (C.calm) wx.setStorageSync('play_reduced_motion', true)
      const { h, hz, f } = { h: 844, ...PF.lens(844) }; this._look = { style: C.look.toUpperCase(), palette: 'DEFAULT', dice: true }; this._lookKey = C.look; this._sky = !C.web; if (C.sky) this.data.sky = true   // 手机上：新章落稳以前正文藏着（dice.hush）。dice-run.js 自己读，这张壳不画，不走 setData
      this._diceG = { p: wx.worklet.shared(0), v: wx.worklet.shared(0), on: 0, H: { value: h }, hz: { value: hz }, f: { value: f } }; this.setData({ tone: LC.colorsFor(this._look).bg, inkc: LC.colorsFor(this._look).ink })
      const up = PF.fallUpdater(this._diceG, C.look), paint = () => { const s = up(), d = this.data.dice, inline = d.veil ? 0 : 1; const css = `transform:${s.transform};filter:${s.filter};opacity:${C.web ? Math.min(inline, s.opacity) : s.opacity}`; if (css !== this.data.stage) this.setData({ stage: css }) }   // 手机上动画样式盖过内联的
      setInterval(paint, 16)
      this._diceKit = { asksOf: () => 0, haptic: { play() {} } }; this._diceLook = createLook({ world, page: this }); this._diceLook.laid()
      this._dice = createHost({ set: (p) => this._diceSet(p), page: this._dicePage() }); this._dice.laid(); this._diceStage = this.selectComponent('#diceStage')
      this._diceStage.start({ send, topicId: 4, taleDone: false, passport: true, map: !C.flat })
    },
    selectAllComponents: () => [],
    roll() { this._diceTell('open-roll', { kind: 'end' }) },
    cast() { this._diceStage.selectComponent('#run-duel').onCast() },
    _playEndingChapter(ch, next) { this._next = next; setTimeout(() => { this.data.chapter = Object.assign({ ending: true }, ch); this.setData({ ending: true, text: ch.blocks.map((b) => b.content || b.text).join('\n') }) }, 50) },
    /** 故事页收到一下点：结局那一章读完了往下 */
    tap() { if (this._diceTail()) return; if (this._next) { const f = this._next; this._next = null; f() } },
    _diceGoWallet() { globalThis.WALLET = true }, _wayGo() {}, _sideHome() {}, _sideFrom() {}, doRelogin() {}, goBackDetail() {},
    _diceBook() { this.setData({ 'dice.page.passport': { play: playOf(this.data, this._run), ticket: null, map: null } }) },
    onRun(e) { this._run = e.detail.run; this._dice.run(this._run); if ((this._run || {}).phase === 'DONE') { this._diceBook(); if (globalThis.LOG && !globalThis.LOG.done) globalThis.LOG.done = Date.now(); } },
    onView(e) { const v = e.detail; this.setData({ 'dice.hud': v.scene === 'duel' && v.step !== 'leave' ? 'is-dz' : v.mute ? 'is-dz is-mute' : '' }); if (v.scene === 'ending' && v.step === 'solo' || v.scene === 'duel' && v.kind === 'end' && v.step === 'leave' && !v.back) this._diceEndAsk().catch(() => {}); this._dice.view(v); this._diceLook.view() },
    onPage(e) { this._dice.page(e.detail.type, e.detail.payload) },
  },
})
