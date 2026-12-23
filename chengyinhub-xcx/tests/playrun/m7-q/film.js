// 「整条路」逐帧录：真故事页走进题、答错、答对、点继续、落回故事。左网页右小程序各录一份，时间都从同一下手算起。
// 由 shoot.js --film 目录 带起来，状态名是「连线-整条路」。
'use strict'
const fs = require('node:fs'), path = require('node:path')
const STEP = 33

// 在页面里量：滚到哪、这一站最后一行、小记号、成品图、正文和标题的透明度
const MINI = () => {
  const root = document.querySelector('#phone'), o = root.getBoundingClientRect(), k = o.width / 390, one = (s) => root.querySelector(s)
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [(r.left - o.left) / k, (r.top - o.top) / k, r.width / k, r.height / k].map((v) => Math.round(v * 100) / 100) }
  const op = (e) => { let v = 1; for (; e && e !== root; e = e.parentElement) v *= Number(getComputedStyle(e).opacity); return Math.round(v * 100) / 100 }
  const sc = one('.chfull__scroll'), marks = [...root.querySelectorAll('.ec__m')], img = one('.qs__img'), own = [...root.querySelectorAll('.chfull__para')].filter((e) => getComputedStyle(e).visibility === 'hidden')
  return { sc: sc && sc.scrollTop, stage: op(one('.chfull__stage')), hd: op(one('.fx-story__hd')), mark: rect(marks[marks.length - 1]), img: rect(img), io: img ? op(img) : null, hid: own.length, lock: window.M7N.self.data.quiz.lock || false, blank: one('.chfull') ? 0 : 1 }
}
const WEB = () => {
  const root = document.querySelector('#ph'), o = root.getBoundingClientRect(), k = o.width / 390, one = (s) => root.querySelector(s)
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [(r.left - o.left) / k, (r.top - o.top) / k, r.width / k, r.height / k].map((v) => Math.round(v * 100) / 100) }
  const op = (e) => { let v = 1; for (; e && e !== root; e = e.parentElement) v *= Number(getComputedStyle(e).opacity); return Math.round(v * 100) / 100 }
  const sc = one('.rd'), marks = [...root.querySelectorAll('.ec-m')], me = typeof JN !== 'undefined' && JN.X(), out = me && me.out || one('.jn__out, .jnout')
  return { sc: sc && sc.scrollTop, stage: op(sc), mark: rect(marks[marks.length - 1]), img: rect(out), ph: me && me.ph || '' }
}

function states(STATES, z) {
  const reel = (who, look, clip, x) => {
    const dir = path.join(z.FILM, clip, who); fs.mkdirSync(dir, { recursive: true }); const log = []
    let t = 0
    return {
      /** 走 ms，每 33 毫秒一帧 */
      async roll(ms, till) { const end = t + ms; for (; t < end; t += STEP) { await x.adv(STEP); await this.shot(); if (till && await till()) return true } return !till },
      async shot() { const at = Object.assign({ t }, await x.read()); log.push(at); await x.png(path.join(dir, String(t).padStart(5, '0') + '.png')); return at },
      save() { fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify(log)) },
    }
  }
  Object.keys(z.STOP).forEach((kind) => {
    STATES[z.NAME[kind] + '-整条路'] = {
      prep: z.prep(kind),
      async mini(m) {
        const cam = (clip) => reel('mini', '', clip, { adv: (ms) => m.adv(ms, ms), read: () => m.ev(MINI), png: async (f) => { await m.ev(() => window.SHOT.run(0)); await m.page.screenshot({ path: f }) } })
        const ph = () => m.ev((s) => new Function('M', 'return ' + s)(window.M7N), z.PH), id = 9000 + z.STOP[kind]
        await m.ev(() => { const go = Element.prototype.scrollTo; Element.prototype.scrollTo = function (o, b) { if (o && typeof o === 'object' && 'animated' in o) return go.call(this, { top: o.top, behavior: o.animated ? 'smooth' : 'instant' }); return go.apply(this, arguments) } })   // 微信的 scrollTo 用 animated，浏览器用 behavior
        await m.until('d.storyIntro.show', '出发页'); await m.tap('.st-intro__go'); await m.until("d.chapterFull && d.chapterParas.some((p) => String(p.nodeId) === '" + id + "' && /^(game|kit)$/.test(p.kind))", '读到这一站')
        await m.adv(2600, 32); if (await m.ev(() => window.M7N.self.data.chapterGate.show)) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章'); await m.adv(1200, 32) }
        await m.ev((n) => window.M7N.self._autoInline(n), id); await m.until('d.quiz.lock', '决定开题', 16000)
        let r = cam('1-进题'); await r.shot(); await r.roll(3600, async () => (await ph()) === 'play'); await r.roll(800); r.save()
        if (kind !== 'story') { r = cam('2-答错'); await z.give(m, kind, false); await r.roll(3000); r.save(); await m.adv(1200, 32) }
        r = cam('3-答对'); await z.give(m, kind, true); await r.roll(9000, async () => (await ph()) === 'read'); await r.roll(1500); r.save()
        r = cam('4-回故事'); await m.ev((s) => { const c = new Function('M', 'return ' + s)(window.M7N); c._m.next(c._clk.now()); c._flush() }, z.SHELL); await r.shot(); await r.roll(1800); r.save()
      },
      async web(w) {
        const box = await w.box(), cam = (clip) => reel('web', '', clip, { adv: (ms) => w.page.evaluate((n) => window.__vt.adv(n, n), ms), read: () => w.ev(WEB), png: (f) => w.page.screenshot({ path: f, clip: box }) })
        const ph = () => w.ev(() => { const x = typeof JN !== 'undefined' && JN.X(); return x ? x.ph : '' }), play = (ok) => w.ev((a) => { (window.QUIZ || (0, eval)('QUIZ')).play(a) }, ok)
        // 站在这一站前面：前面几站都算走过。只用示例那条路线
        await w.ev((i) => { const [lk, pal] = [document.querySelector('#ph').dataset.look, '']; RP.set(GAMES.findIndex((g) => g.id === '9900001'), lk, pal); RP.go('snd'); for (let j = 0; j < i; j += 1) { S.stops[j].done = true; S.stops[j].result = '已完成' } S.si = i; S.ci = S.stops[i].ci; openChapter() }, z.STOP[kind] - 1)
        await w.adv(1600); await w.scroll('.nx[data-i="' + (z.STOP[kind] - 1) + '"]', 480); await w.adv(900)
        let r = cam('1-进题'); await r.shot(); await w.tap('.nx[data-i="' + (z.STOP[kind] - 1) + '"] button'); await r.roll(5200, async () => (await ph()) === 'play'); await r.roll(800); r.save()
        if (kind !== 'story') { r = cam('2-答错'); await play(false); await r.roll(3000); r.save(); await w.until("JN.X() && JN.X().ph === 'play'", '又能玩', 9000) }
        r = cam('3-答对'); await play(true); await r.roll(9000, async () => (await ph()) === 'read'); await r.roll(1500); r.save()
        r = cam('4-回故事'); await w.ev(() => JN.done()); await r.shot(); await r.roll(1800); r.save()
      },
    }
  })
}
module.exports = { states }
