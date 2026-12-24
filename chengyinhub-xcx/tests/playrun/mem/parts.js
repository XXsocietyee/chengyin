'use strict'
// 一整局没走到的屏，单个挂上、演一会儿、拆掉。cut 是演到第几毫秒走：刚进来、图在路上、演到一半、演完都试。
const path = require('node:path')
const { component, fast, sleep } = require('../story-page/mount.js'), H = require('../../helpers/route-playthrough-page.js'), { give, watch } = require('./nodes.js')
const { KITS, clone } = require('../m5-0/kits.js'), contract = require('../../../pages/playrun/components/q-shell/contract.js')
const X = path.join(__dirname, '../../..'), RUN = 'pages/playrun/components/', KIT = 'pages/playkit/components/'
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], CUTS = [0, 30, 90, 600, 2600]
const ms = (n) => sleep(n / 10)

/** 每一份账开头：装一个新的假微信 */
function phone(book) {
  H.installGlobals(); book.into(global.wx); component.before = null; watch(book)
  Object.assign(global.wx, { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, statusBarHeight: 47, pixelRatio: 3, safeArea: { top: 47, bottom: 810 } }), getDeviceInfo: () => ({ benchmarkLevel: 30 }) })
  global.getApp = () => ({ globalData: {} }); global.getCurrentPages = () => []; fast()
}
/** 挂一个：先挂画布再走 attached */
function mount(book, file, props) {
  const f = path.join(X, file), c = component(f, Object.assign({}, props)); give(c, f, book)
  c.animate = c.clearAnimation = () => {}; c.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe() {}, disconnect() {} })
  c.up(); return c
}

const NAME = { choice: 'q-choice', 'choice-dot': 'q-dot', image: 'q-image', spell: 'q-spell', hangman: 'q-spell', order: 'q-order', match: 'q-match', sorting: 'q-sorting', story: 'q-story' }
const AREA = { w: 390, h: 844, top: 200, bottom: 700, dpr: 3 }
/** 一道题：进来，答对，出成品图。turn 是中途换一次配色，同一块画布要能接着画 */
async function quiz(book, look, kind, cut, turn) {
  const k = KITS[kind], kit = clone(k.kit), data = contract.question(kit, look), none = contract.receipt(kit, data)
  const c = mount(book, RUN + NAME[kind] + '/index', { show: true, look, pal: 'default', data, area: AREA, receipt: none })
  let settled = null; c.ears.settle = (e) => { settled = e.detail }
  await ms(Math.min(cut, 1400))
  if (turn) { c.setData({ pal: 'red' }); await ms(900) }
  if (cut > 1400) {
    const did = kind === 'order' ? { order: k.answer || k.right.order } : kind === 'match' ? { pairs: k.answer } : kind === 'sorting' ? { placement: k.answer.placement, cats: {} } : null
    if (did) c.setData({ data: Object.assign({}, data, { done: did }) })
    const won = Object.assign({}, kit, { passed: true, solved: true, attempts: 1, feedback: k.ok, lastOptionId: (k.key || {}).id || (kind === 'story' ? kit.options[0].id : '') })
    c.setData({ phase: 'right', receipt: Object.assign(contract.receipt(won, data), { seq: 1 }) }); await ms(cut - 1400)
  }
  c.gone(); await ms(300); return settled
}
const look2 = (look, palette) => ({ style: look.toUpperCase(), palette: palette || 'DEFAULT' })
const PIC = (n) => 'https://x/pic' + n + '.jpg', FACES = [0, 1, 2].map((i) => ({ cover: PIC(i), style: ['riso', 'engrave', 'gold'][i], label: '最后一件失物', photos: [PIC(10 + i), PIC(20 + i)] }))
const INFO = { number: '02', kicker: '第二章', title: '渡口', desc: '末班船', stats: [{ v: '3', k: '站' }] }, LEG = { play: 'strike', stop: 3, m: 0, m0: 300, arrived: true, got: true, thing: 'clock', part: 'hand', carry: 'card' }
const RUN2 = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], pet: 'mian' }, SAID = { kind: 'said', station: '渡口', said: [{ text: '你还在等那班船吗', fs: 26, lines: ['你还在等', '那班船吗'], dwell: '01230123', after: [] }] }
/** 名字 → 挂什么；do 是挂上以后还要做的 */
const PARTS = {
  开章: (look) => ({ file: KIT + 'chapter-flip/index', props: { mode: 'gate', look: look2(look), info: INFO, faces: FACES } }),
  上一章完成: (look) => ({ file: KIT + 'chapter-flip/index', props: { mode: 'gate', look: look2(look), info: INFO, faces: FACES, endInfo: INFO }, do: async (c) => { await ms(1500); if (c.onNext) c.onNext(); else if (c.onTap) c.onTap() } }),
  通关翻页: (look) => ({ file: KIT + 'chapter-flip/index', props: { mode: 'finale', look: look2(look), info: INFO, faces: FACES } }),
  宠物模式: (look) => ({ file: RUN + 'run-pet-mode/index', props: { show: true, look, run: RUN2, data: { leg: LEG, anchor: { ch: 1, y: 42 }, seed: 5, art: { base: 'x/' } } }, do: async (c) => { await ms(1200); if (c.start) c.start() } }),
  手写的话: (look) => ({ file: RUN + 'story-echo/index', props: { show: true, look, data: SAID } }),
  三颗骰子: (look) => ({ file: RUN + 'run-card/trio/index', props: { show: true, look, data: { dice: [{ kind: 'start', n: 15, total: 15, ok: true, final: true }], said: SAID.said[0] } } }),
  纪念卡分享: (look) => ({ file: RUN + 'run-card/index', props: { show: true, look, data: { title: '最后一件失物', photo: PIC(3), said: SAID.said[0], dice: [{ kind: 'start', n: 15, total: 15, ok: true, final: true }], actions: [{ type: 'share', text: '分享' }] } }, do: async (c) => { await ms(200); c.onAct({ currentTarget: { dataset: { type: 'share' } } }) } }),
  入场码: () => ({ file: 'pages/play/components/cy/dot-qr/index', props: { src: PIC(1) } }),
}
async function part(book, name, look, cut) {
  const q = PARTS[name](look), c = mount(book, q.file, q.props), busy = q.do ? q.do(c) : null
  await ms(cut); c.gone(); await busy; await ms(300)
}
module.exports = { part, PARTS, phone, mount, quiz, ms, LOOKS, CUTS, NAME, RUN, KIT, sleep }
