// 「整条路」逐帧录：真故事页走进题、答错、答对、点继续、落回故事。左网页右小程序各录一份，时间都从同一下手算起。
// 由 shoot.js --film 目录 带起来，状态名是「连线-整条路」。
'use strict'
const fs = require('node:fs'), path = require('node:path')
const STEP = 33, PART = process.env.FILM_PART || '1234'   // 90 秒一截的机器上分几次录：只存点到的几段，别的照走不存

// 在页面里量：滚到哪、这一站最后一行、小记号、成品图、正文和标题的透明度
const MINI = () => {
  const root = document.querySelector('#phone'), o = root.getBoundingClientRect(), k = o.width / 390, one = (s) => root.querySelector(s)
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [(r.left - o.left) / k, (r.top - o.top) / k, r.width / k, r.height / k].map((v) => Math.round(v * 100) / 100) }
  const op = (e) => { let v = 1; for (; e && e !== root; e = e.parentElement) v *= Number(getComputedStyle(e).opacity); return Math.round(v * 100) / 100 }
  const sc = one('.chfull__scroll'), marks = [...root.querySelectorAll('.ec__m')], img = one('.qs__img'), own = [...root.querySelectorAll('.chfull__para')].filter((e) => getComputedStyle(e).visibility === 'hidden')
  return { sc: sc && sc.scrollTop, stage: op(one('.chfull__stage')), hd: op(one('.fx-story__hd')), mark: rect(marks[marks.length - 1]), img: rect(img), io: img ? op(img) : null, hid: own.length, lock: window.M7N.self.data.quiz.lock || false, hand: window.__hand || 0, blank: one('.chfull') ? 0 : 1 }
}
const WEB = () => {
  const root = document.querySelector('#ph'), o = root.getBoundingClientRect(), k = o.width / 390, one = (s) => root.querySelector(s)
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [(r.left - o.left) / k, (r.top - o.top) / k, r.width / k, r.height / k].map((v) => Math.round(v * 100) / 100) }
  const op = (e) => { let v = 1; for (; e && e !== root; e = e.parentElement) v *= Number(getComputedStyle(e).opacity); return Math.round(v * 100) / 100 }
  const sc = one('.rd'), marks = [...root.querySelectorAll('.ec-m')], me = typeof JN !== 'undefined' && JN.X(), out = me && me.out || one('.jn__out, .jnout')
  return { sc: sc && sc.scrollTop, stage: op(sc), mark: rect(marks[marks.length - 1]), img: rect(out), ph: me && me.ph || '', hand: window.__hand || 0 }
}

// 小程序这边真的在画布上拖，和网页的示范同一套走法：按下、560 毫秒拖到位、松手，等这一对判完再拖下一对
const KID = 'const sh = new Function("M", "return " + a.sh)(window.M7N), q = sh._kid(), g = q.r.m.g, D = q.data.data;'
// 对的那几对发过几次 check/run/check
const asks = (m) => m.srv.adv.sent.filter((x) => x[0] === 'check').length - (m.bad || 0)
const PULL = {
  async match(m, z, r, ok) {
    const ask = (js, a) => m.ev(([k, j, b]) => new Function('a', k + j)(b), [KID, js, Object.assign({ sh: z.SHELL }, a)])
    const n = await ask('return D.left.length'), yes = z.DEFS.match.right.pairs
    for (let k = 0; k < n; k += 1) {
      const P = await ask('const id = (a.yes.find((p) => p[0] === D.left[a.k].id) || [])[1], i = D.right.findIndex((x) => a.ok ? x.id === id : x.id !== id && !D.done.pairs.some((p) => p[1] === x.id)), b = q.r.boxes(), s = b.right[i], t = b.left[a.k], y0 = q.top + s.y + s.h / 2, y1 = q.top + t.y + t.h / 2, x = s.x + s.w / 2; return { i, P: Math.abs(y1 - y0) < 8 ? [[x, y1], [x - 40, y1]] : [[x, y0], [x, y1]] }', { k, yes, ok })
      if (r.downs[ok ? k : 0] > r.now()) await r.roll(r.downs[ok ? k : 0] - r.now())
      const at = (u) => { const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; return P.P[0].map((v, j) => v + (P.P[1][j] - v) * e) }
      const hand = (name, p) => ask((name === 'onMove' ? '' : 'window.__hand = ' + (name === 'onDown' ? 1 : 0) + ';') + 'q[a.name]({ changedTouches: [{ identifier: 1, clientX: a.p[0], clientY: a.p[1] }] })', { name, p })
      await hand('onDown', at(0)); for (let j = 1; j <= 17; j += 1) { await hand('onMove', at(j / 17)); await r.roll(STEP) } await r.roll(66); await hand('onUp', at(1)); await r.roll(264)
      if (!ok) { m.bad = 1; return }
      if (!await ask('const R = g.R[a.k]; return !!(R.t || R.ok)', { k })) throw new Error('第 ' + (k + 1) + ' 对没拖上去')   // 只算手指拖上去的，不替它点
      await r.roll(3500, () => ask('const h = new Function("M", "return " + a.sh)(window.M7N)._m.view().ph; return h === "read" || D.done.pairs.some((p) => p[0] === D.left[a.k].id)', { k })); await r.roll(330)
      if (asks(m) !== k + 1) throw new Error('拖了 ' + (k + 1) + ' 对，发了 ' + asks(m) + ' 次 check')
    }
  },
}

function states(STATES, z) {
  const reel = (who, look, clip, x) => {
    const dir = path.join(z.FILM, clip, who), on = PART.includes(clip[0]); if (on) fs.mkdirSync(dir, { recursive: true }); const log = []
    let t = 0
    // 网页那边手指按下的时刻，先录网页再录小程序，两边每一下都从同一帧按下去
    let downs = []; try { downs = JSON.parse(fs.readFileSync(path.join(z.FILM, clip, 'web/frames.json'), 'utf8')).reduce((a, x, i, l) => (x.hand && !(l[i - 1] || {}).hand ? a.concat(x.t) : a), []) } catch (e) { if (who === 'mini' && /[23]/.test(clip[0])) console.log(clip + '：网页还没录，小程序照自己的节拍') }
    return {
      downs, now: () => t,
      /** 走 ms，每 33 毫秒一帧 */
      async roll(ms, till) { const end = t + ms; for (; t < end; t += STEP) { await x.adv(STEP); await this.shot(); if (till && await till()) return true } return !till },
      async shot() { if (!on) return null; const at = Object.assign({ t }, await x.read()); log.push(at); await x.png(path.join(dir, String(t).padStart(5, '0') + '.png')); return at },
      save() { if (on) fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify(log)) }, done: () => !Object.keys(z.STOP).length || [...PART].every((c) => c <= clip[0]),
    }
  }
  Object.keys(z.STOP).forEach((kind) => {
    STATES[z.NAME[kind] + '-整条路'] = {
      prep: z.prep(kind),
      async mini(m) {
        const cam = (clip) => reel('mini', '', clip, { adv: (ms) => m.adv(ms, ms), read: async () => Object.assign(await m.ev(MINI), { checks: m.srv.adv.sent.filter((x) => x[0] === 'check').length }), png: async (f) => { await m.ev(() => window.SHOT.run(0)); await m.page.screenshot({ path: f }) } })
        const ph = () => m.ev((s) => new Function('M', 'return ' + s)(window.M7N), z.PH), id = 9000 + z.STOP[kind]
        await m.ev(() => { const go = Element.prototype.scrollTo; Element.prototype.scrollTo = function (o, b) { if (o && typeof o === 'object' && 'animated' in o) return go.call(this, { top: o.top, behavior: o.animated ? 'smooth' : 'instant' }); return go.apply(this, arguments) } })   // 微信的 scrollTo 用 animated，浏览器用 behavior
        await m.until('d.storyIntro.show', '出发页'); await m.tap('.st-intro__go'); await m.until("d.chapterFull && d.chapterParas.some((p) => String(p.nodeId) === '" + id + "' && /^(game|kit)$/.test(p.kind))", '读到这一站')
        await m.adv(2600, 32); if (await m.ev(() => window.M7N.self.data.chapterGate.show)) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章'); await m.adv(1200, 32) }
        await m.ev((n) => window.M7N.self._autoInline(n), id); await m.until('d.quiz.lock', '决定开题', 16000)
        let r = cam('1-进题'); await r.shot(); await r.roll(3600, async () => (await ph()) === 'play'); await r.roll(800); r.save()
        if (kind !== 'story') { r = cam('2-答错'); await (PULL[kind] ? PULL[kind](m, z, r, false) : z.give(m, kind, false)); await r.roll(3000); r.save(); if (r.done()) return; await m.adv(1200, 32) }
        r = cam('3-答对'); await (PULL[kind] ? PULL[kind](m, z, r, true) : z.give(m, kind, true)); await r.roll(9000, async () => (await ph()) === 'read'); await r.roll(1500); r.save(); if (r.done()) return
        r = cam('4-回故事'); await m.ev((s) => { const c = new Function('M', 'return ' + s)(window.M7N); c._m.next(c._clk.now()); c._flush() }, z.SHELL); await r.shot(); await r.roll(4200); r.save()
      },
      async web(w) {
        await w.ev(() => { window.__hand = 0; addEventListener('pointerdown', (e) => { if (e.pointerId === 91) window.__hand = 1 }, true); addEventListener('pointerup', (e) => { if (e.pointerId === 91) window.__hand = 0 }, true) })
        const t0 = Date.now(), at = (x) => process.env.FILM_LOG && console.log('网页', x, Date.now() - t0); at('开了')
        await w.page.addStyleTag({ content: '.qz-f,.side,.twb,.twp{display:none!important}html,body,.stage{padding:0!important;margin:0!important;overflow:hidden!important}.fitbox{--fit:1!important;position:fixed!important;left:0;top:0;margin:0!important}.fitbox::before{display:none!important}' }); await w.page.setViewportSize({ width: 390, height: 844 })   // 示范用的手指点不进录像，小程序那边也没有
        const box = await w.box(), cam = (clip) => reel('web', '', clip, { adv: (ms) => w.page.evaluate((n) => window.__vt.adv(n, n), ms), read: () => w.ev(WEB), png: (f) => w.page.screenshot({ path: f, clip: box }) })
        const ph = () => w.ev(() => { const x = typeof JN !== 'undefined' && JN.X(); return x ? x.ph : '' }), play = (ok) => w.ev((a) => { (window.QUIZ || (0, eval)('QUIZ')).play(a) }, ok)
        // 站在这一站前面：前面几站都算走过。只用示例那条路线
        await w.ev((i) => { const [lk, pal] = [document.querySelector('#ph').dataset.look, '']; RP.set(GAMES.findIndex((g) => g.id === '9900001'), lk, pal); RP.go('snd'); for (let j = 0; j < i; j += 1) { S.stops[j].done = true; S.stops[j].result = '已完成' } S.si = i; S.ci = S.stops[i].ci; openChapter() }, z.STOP[kind] - 1)
        at('站好'); await w.page.evaluate(() => window.__vt.adv(1600, 320)); at('走 1600'); await w.scroll('.nx[data-i="' + (z.STOP[kind] - 1) + '"]', 480)
        // 点「到了，开始」：这一站的话先一行行出来，读完（再点一下）才开题。从那一下点算起，和小程序「决定开题」是同一刻
        await w.tap('.nx[data-i="' + (z.STOP[kind] - 1) + '"] .nx__go'); await w.page.evaluate(() => window.__vt.adv(2000, 200)); at('滚好 ' + JSON.stringify(await w.box()))
        let r = cam('1-进题'); await r.shot(); await w.page.evaluate(() => document.querySelector('#ph .rd').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); await r.roll(5200, async () => (await ph()) === 'play'); await r.roll(800); r.save()
        if (kind !== 'story') { r = cam('2-答错'); await play(false); await r.roll(3000); r.save(); if (r.done()) return; await w.until("JN.X() && JN.X().ph === 'play'", '又能玩', 9000) }
        r = cam('3-答对'); await play(true); await r.roll(9000, async () => (await ph()) === 'read'); await r.roll(1500); r.save(); if (r.done()) return
        r = cam('4-回故事'); await w.ev(() => JN.done()); await r.shot(); await r.roll(4200); r.save()
      },
    }
  })
}
module.exports = { states }
