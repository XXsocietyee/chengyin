'use strict'
const fs = require('node:fs'), path = require('node:path')
const START = 15, TOP = process.argv.includes('stardust') ? 700 : 420, STEP = Number(process.env.SKY_STEP), SEC = Number(process.env.SKY_SEC), DIR = path.join(process.env.SKY_FILM, process.env.SKY_NAME)
const opened = (s) => { s.dice(START); s.op('start', { pet: 'peng' }); if (!s.run().start.final) s.op('accept', { at: 'start' }); s.op('points', s.run().suggest) }
const SEED = () => { let a = 20261224; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
/** 手机左右慢慢歪一个来回，6 秒一圈 */
const lean = (t) => Math.sin(t / 6000 * 2 * Math.PI)
async function reel(who, adv, shot, each) {
  const dir = path.join(DIR, who); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
  for (let i = 0, t = 0; t < SEC * 1000; i += 1, t += STEP) { if (each) await each(t); fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), await shot()); await adv(STEP) }
}
async function enter(m) {
  await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go'); await m.until("d.dice.scene === 'story' && d.chapterFull", '回到正文')
  if (await m.is('d.chapterGate.show')) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章') }
  await m.adv(3000); await m.ev((TOP) => { const r = document.querySelector('#phone .chfull__scroll'); r.scrollTop = TOP; r.dispatchEvent(new Event('scroll')) }, TOP)
  await m.until('d.dice.air', '会动的那一层'); await m.adv(1000)
}
module.exports = {
  正文: {
    prep: (s) => { opened(s); s.stop(1) },
    async mini(m) {
      await enter(m); await m.ev(SEED)
      if (process.env.SKY_LOG) console.log(JSON.stringify(await m.ev(() => { const d = window.M7N.self.data; return { edge: d.dice.edge, lock: d.dice.lock, quiz: d.quiz, scene: d.dice.scene, gate: d.chapterGate.show, on: d.dice.air.k, kb: JSON.stringify(d.dice.air).length / 1024 | 0 } })))
      await reel('mini', (ms) => m.adv(ms, ms), () => m.page.screenshot({ type: 'jpeg', quality: 95 }), async (t) => { if (t % 240 === 0 && process.argv.includes('paper')) await m.ev((x) => window.M7N.self.setData({ tilt: x.toFixed(1) + ',0.0' }), lean(t)); await m.ev(() => window.SHOT.run(0)) })
    },
    async web(w) {
      await w.ev(() => document.documentElement.style.setProperty('--fit', 1))
      await w.go('pic'); await w.adv(6000); await w.ev((TOP) => { document.querySelector('#ph .rd').scrollTop = TOP }, TOP); await w.adv(3000); await w.ev(SEED); await w.ev(() => { S.world.nextShoot = S.world.t + 5 })
      const box = await w.box()
      await reel('web', (ms) => w.page.evaluate((n) => window.__vt.adv(n, 20), ms), () => w.page.screenshot({ type: 'jpeg', quality: 95, clip: box }), async (t) => { if (process.argv.includes('paper')) await w.ev((x) => { TILT.x = x; TILT.y = 0 }, lean(t)) })
    },
  },
  量: {
    prep: (s) => { opened(s); s.stop(1) },
    async mini(m) {
      fs.mkdirSync(DIR, { recursive: true }); const snap = async (n) => { await m.ev(() => window.SHOT.run(0)); await m.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); fs.writeFileSync(path.join(DIR, n + '.png'), await m.page.screenshot()) }
      const set = (d) => m.ev((x) => window.M7N.self.setData(x), d), all = (f, a) => m.ev(([s, b]) => { const go = (r) => r.querySelectorAll('*').forEach((e) => { new Function('e', 'a', s)(e, b); if (e.shadowRoot) go(e.shadowRoot) }); go(document.querySelector('#phone')) }, [f, a])
      // 当成 Skyline：背景自己跟滚的那几样不要，两头的底留着
      await m.ev(() => { const p = window.M7N.self; p._sky = true; p._skyBind = p._skyDots = p._skyReset = p._skyWatch = () => {}; p._skyLineIds = () => null; p._skyTop = { value: 0 }; p._skyGx = { value: 0 }; p._skyGy = { value: 0 } })
      await enter(m); await m.adv(1500)
      const hide = document => { const s = document.createElement('style'); s.textContent = '*{visibility:hidden!important}.pw-bg,.pw-sheet,.pw-sheet *,.look-tex,.sa,.sa *,.sv,.sv *{visibility:visible!important}'; return s }
      await m.ev((src) => { const h = new Function('return ' + src)(); const go = (r) => { r.append(h(document)); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) go(e.shadowRoot) }) }; go(document.querySelector('#phone')) }, hide.toString())
      await set({ 'dice.lock': true }); await m.adv(1200); await snap('整张')
      await set({ sky: true }); await m.adv(200)
      const top = await m.ev(() => { const r = document.querySelector('#phone .chfull__scroll'); window.M7N.self._skyTop.value = r.scrollTop; window.M7N.self._diceLook.view(); return r.scrollTop })
      await m.adv(4000); await snap('两头'); console.log('滚到', top, JSON.stringify(await m.ev(() => { const v = window.M7N.self.selectAllComponents('.dice-veil').pop(); return { edge: window.M7N.self.data.dice.edge, bands: v && v.data.bands.length, air: v && v.selectComponent('.sv__air') && v.selectComponent('.sv__air').data.list.map((x) => x.k), nodes: v && v.__inst.el.querySelectorAll('*').length } })))
      if (await m.ev(() => !!window.M7N.self.data.dice.air.flash)) { await set({ sky: false }); await m.adv(1200); await m.ev(() => { const s = document.createElement('style'); s.textContent = '.wfx,.wfx *{visibility:visible!important}'; const p = window.M7N.self.__inst.el; (p.shadowRoot || p).append(s) }); await all("if (e.classList.contains('sa__flash')) { e.getAnimations().forEach((x) => x.cancel()); e.style.opacity = 1 }"); await snap('最亮') }
    },
  },
}
