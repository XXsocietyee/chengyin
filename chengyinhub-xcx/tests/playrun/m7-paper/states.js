'use strict'
// 一个状态：正文读到一半停住。拍两帧：整页；把字和按钮都藏起来，只剩后面那层（量数用）。
const START = 15, MID = 14
const opened = (s) => { s.dice(START); s.op('start', { pet: 'peng' }); if (!s.run().start.final) s.op('accept', { at: 'start' }); s.op('points', s.run().suggest) }
const LAYERS = '.pw-bg,.look-city,.look-city__veil,.pw-sheet,.pw-glass,.look-tex,.look-tint,.wfx'
const css = (keep, all) => `${all}{visibility:hidden!important}${keep}{visibility:visible!important}`
module.exports = {
  正文: {
    prep: (s) => { opened(s); s.stop(1) },
    async mini(m) {
      await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go'); await m.until("d.dice.scene === 'story' && d.chapterFull", '回到正文')
      if (await m.is('d.chapterGate.show')) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章') }
      await m.adv(6000); await m.ev(() => { const r = document.querySelector('#phone .chfull__scroll'); r.scrollTop = 420; r.dispatchEvent(new Event('scroll')) }); await m.adv(3000)
      await m.snap('整页')
      await m.ev((t) => { const s = document.createElement('style'); s.textContent = t; document.head.append(s); document.querySelectorAll('#phone *').forEach((e) => { if (e.shadowRoot) e.shadowRoot.append(s.cloneNode(true)) }) }, css(LAYERS.split(',').flatMap((x) => ['#phone ' + x, '#phone ' + x + ' *', x, x + ' *']).join(','), '#phone *,:host *'))
      await m.snap('只剩底')
    },
    async web(w) {
      await w.ev(() => { setInterval(() => { if (typeof S !== 'undefined' && S && S.world) { S.world.flashAt = 1e9; S.world.strobe = []; S.world.glowAt = 1e9 } }, 20) })
      await w.ev(() => document.documentElement.style.setProperty('--fit', 1))   // 审阅页把手机框缩小了一点，会把纸纹抹平
      await w.go('pic'); await w.adv(6000); await w.ev(() => { document.querySelector('#ph .rd').scrollTop = 420 }); await w.adv(3000)
      await w.snap('整页')
      await w.ev((t) => { const s = document.createElement('style'); s.textContent = t; document.head.append(s) }, css('#ph canvas.world,#ph .world--city,#ph .world--city *,#ph .fxl', '#ph *'))
      await w.snap('只剩底')
    },
  },
}
