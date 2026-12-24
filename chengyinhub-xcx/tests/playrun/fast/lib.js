'use strict'
/* 量「快不快」：真组件装进假的小程序里真的玩，数 setData、数动的时候新开的画布和新取的图、量按下到有反应。
   假的钟，每格 16 毫秒：量出来的是「第几格」，不是手机上的帧数。 */
const path = require('path'), XCX = path.resolve(__dirname, '../../..'), { createEnv } = require('../pet/lib/host.js')
const DIR = 'pages/playrun/components/run-pet-mode/index', RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], pet: 'mian' }, TICK = 16
const LEG = { turn: { thing: 'gramo', part: 'crank' }, code: { thing: 'telegraph' }, strike: { thing: 'clock', part: 'hand' }, catch: { thing: 'mailbox', item: 'letter' }, hide: { thing: 'portico' }, toss: { thing: 'well', item: 'coin' }, hop: { thing: 'doll' }, pose: { thing: 'camera' }, fit: { thing: 'boat' }, light: { thing: 'tree' }, watch: { thing: 'clock' }, dice: { thing: 'crate' }, d20: { thing: 'crate', dc: 12 }, ask: { thing: 'doll', ask: { open: '你好呀，坐下来说说话。', items: [{ q: '一', say: '这一句说得长一点，好让它多说一会儿。' }, { q: '二', say: '好。' }] } } }

async function open(play, o = {}) {
  const e = createEnv({ root: XCX, step: 1 }), leg = play && { play, stop: 3, m: o.road ? 300 : 0, m0: 300, arrived: !o.road, got: !o.road, carry: 'card', ...LEG[play] }
  const i = e.make(DIR, { show: true, look: o.look || 'paper', run: RUN, data: { leg, anchor: 1, seed: 5, art: { base: 'x' } } }), s = i.self, x = { e, i, s, tied: {} }
  /* Skyline：记下绑了哪些、读得出每个选择器眼下的样式 */
  if (o.sky) for (const c of [s, s.selectComponent('#pet')]) { c.renderer = 'skyline'; c.applyAnimatedStyle = (sel, f) => { x.tied[sel] = f } }
  x.tick = (n = 1) => e.clock.tick(TICK * n); x.wait = (ms) => e.clock.wait(ms)
  x.node = (cls) => i.find((n) => String(n.at.class || '').split(/\s+/).includes(cls))[0]
  /* 看得见的变化：任何一个组件 setData、发震动、画布上画的不一样了 */
  const sets = () => [...e.alive].reduce((n, q) => n + q.sets, 0)
  x.count = () => ({ sets: sets(), cv: e.canvases.length, im: e.images.size, feel: i.events.filter((q) => q.n === 'feel').length })
  x.since = (a) => { const b = x.count(); return Object.fromEntries(Object.keys(b).map((k) => [k, b[k] - a[k]])) }
  /* 从按下到第一样变化，毫秒 */
  x.react = async (f) => { const a = x.count(), d = x.drawn(); f(); for (let t = 0; t <= 1000; t += TICK) { const b = x.since(a); if (b.sets || b.feel || x.drawn() !== d) return t; await x.tick() } return Infinity }
  x.drawn = () => { const g = s.selectComponent('#pet'), sc = g && g._s; return JSON.stringify([s.sig, sc && [sc.at(), sc.box(), sc.fx && sc.fx.live, sc.st && sc.st.name, sc.body && [sc.body.squash, sc.body.lean, sc.body.swing]], i.sets]) }
  await x.wait(o.wait || 3200); return x
}
module.exports = { XCX, TICK, LEG, RUN, open }
