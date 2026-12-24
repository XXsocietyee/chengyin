// 「整条路」逐帧录：真故事页走进题、答错、答对、点继续、落回故事。左网页右小程序各录一份，时间都从同一下手算起。
// 由 shoot.js --film 目录 带起来，状态名是「连线-整条路」。录的是开着掷骰的主题（prep(kind, true)），先录网页再录小程序：网页那边画好的路线图、东西的图存在 map.json 里给小程序用。
'use strict'
const fs = require('node:fs'), path = require('node:path')
const STEP = 33, PART = process.env.FILM_PART || '1234'   // 90 秒一截的机器上分几次录：只存点到的几段，别的照走不存

// 在页面里量：滚到哪、这一站最后一行、小记号、成品图、正文和标题的透明度
const MINI = () => {
  const root = document.querySelector('#phone'), o = root.getBoundingClientRect(), k = o.width / 390, one = (s) => root.querySelector(s)
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [(r.left - o.left) / k, (r.top - o.top) / k, r.width / k, r.height / k].map((v) => Math.round(v * 100) / 100) }
  const op = (e) => { let v = 1; for (; e && e !== root; e = e.parentElement) v *= Number(getComputedStyle(e).opacity); return Math.round(v * 100) / 100 }
  const seen = (e) => { const r = rect(e), c = e && getComputedStyle(e); return e && r[2] ? { r, o: op(e), b: Math.round((parseFloat((/blur\(([\d.]+)/.exec(c.filter) || [])[1]) || 0) * 10) / 10 } : null }
  // 正文每一行：头几个字、在哪、多浓、多糊；一个字一个字出的，数出来几个
  const lines = [...root.querySelectorAll('.chfull__para')].map((e) => { const r = rect(e); if (r[1] > 844 || r[1] + r[3] < 90) return null; const cs = [...e.querySelectorAll('.tfx__c')], a = seen(e); if (!a) return null; if (cs.length) { const v = cs.map((c) => Number(getComputedStyle(c).opacity)); a.b = Math.max(a.b, ...cs.map((c) => Math.round((parseFloat((/blur\(([\d.]+)/.exec(getComputedStyle(c).filter) || [])[1]) || 0) * 10) / 10)); a.o = Math.round(a.o * v.reduce((x, y) => x + y, 0) / v.length * 100) / 100 } return [(e.textContent || '').trim().slice(0, 5), r[1], a.o, a.b] }).filter(Boolean)
  const sc = one('.chfull__scroll'), marks = [...root.querySelectorAll('.ec__m')], img = one('.qs__img'), own = [...root.querySelectorAll('.chfull__para')].filter((e) => getComputedStyle(e).visibility === 'hidden')
  return { sc: sc && sc.scrollTop, stage: op(one('.chfull__stage')), hd: op(one('.fx-story__hd')), mark: rect(marks[marks.length - 1]), img: rect(img), io: img ? op(img) : null, hid: own.length, lock: window.M7N.self.data.quiz.lock || false, hand: window.__hand || 0, blank: one('.chfull') ? 0 : 1, wp: JSON.stringify(window.M7N.self.data.walkPill), tall: window.M7N.self.data.dice.tall, lines, card: seen(one('.st')), pill: seen(one('.wp__y')), say: seen(one('.rs__pet .rp__say') || one('.rp__say')), back: rect(one('.qs__disc') || one('.cyb__disc, .cyb')), pet: seen(one('.rs__pet .rp__cv')), pq: seen(one('.qs__pet .rp__cv')), hint: rect(one('.qs__hint')), go: seen(one('.qs__go')), title: seen(one('.fx-story__hd')), msg: seen(one('.qs__say')), stem: seen(one('.qs__stem')) }
}
const WEB = () => {
  const root = document.querySelector('#ph'), o = root.getBoundingClientRect(), k = o.width / 390, one = (s) => root.querySelector(s)
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [(r.left - o.left) / k, (r.top - o.top) / k, r.width / k, r.height / k].map((v) => Math.round(v * 100) / 100) }
  const op = (e) => { let v = 1; for (; e && e !== root; e = e.parentElement) v *= Number(getComputedStyle(e).opacity); return Math.round(v * 100) / 100 }
  const seen = (e) => { const r = rect(e), c = e && getComputedStyle(e); return e && r[2] ? { r, o: op(e), b: Math.round((parseFloat((/blur\(([\d.]+)/.exec(c.filter) || [])[1]) || 0) * 10) / 10 } : null }
  // 正文每一行：头几个字、在哪、多浓、多糊；一个字一个字出的，数出来几个
  const lines = [...root.querySelectorAll('.rd .ln')].map((e) => { const r = rect(e); if (!r[3] || r[1] > 844 || r[1] + r[3] < 90) return null; const ll = [...e.querySelectorAll('.ll')], cs = ll.length ? ll : [...e.querySelectorAll('.lcs')], a = seen(e); if (!a) return null; const k = cs.length ? cs.map((c) => [Number(getComputedStyle(c).opacity), parseFloat((/blur\(([\d.]+)/.exec(getComputedStyle(c).filter) || [])[1]) || 0]) : null; if (k) { a.o = Math.round(a.o * k.reduce((x, y) => x + y[0], 0) / k.length * 100) / 100; a.b = Math.max(a.b, ...k.map((y) => y[1])) } return [(e.textContent || '').trim().slice(0, 5), r[1], a.o, a.b, getComputedStyle(e).clipPath.slice(0, 40)] }).filter(Boolean)
  const sc = one('.rd'), marks = [...root.querySelectorAll('.ec-m')], me = typeof JN !== 'undefined' && JN.X(), out = me && me.out || one('.jn__out, .jnout')
  return { sc: sc && sc.scrollTop, stage: op(sc), mark: rect(marks[marks.length - 1]), img: rect(one('.jn-o') || out), ph: me && me.ph || '', hand: window.__hand || 0, lines, card: seen(one('.nx:not(.done):not(.ec-side)')), pill: seen(one('.walkpill')), pet: seen(one('.pt')), say: seen(one('.pt__bub.on') || one('.pt__bub')), pq: seen(one('.jn .pt, .jn-pet, .jnp')), msg: seen(one('.jn-m')), stem: seen(one('.jn-q')), back: rect(one('.tophd .cb')), hint: rect(one('.jn-h')), go: seen(one('.jn-go')), title: seen(one('.tophd__t')) }
}

// 两边都真的在画布上拖，同一只手：从条的 300 处按下，560 毫秒拖到那一行、往左推 40 像素贴上，停 66 毫秒松手，等这一对判完、话说完再拖下一对。
// 网页自己的示范（quiz.js match）只拖到位，最后靠 Q.go 替玩家推上去，录像不用它。没推上去就报错，不替手点
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2), PUSH = 40
async function pull(r, k, side) {
  const [a, b] = await side.path(k), at = (u) => a.map((v, j) => v + (b[j] - v) * ease(u))
  await side.hand('Down', at(0)); for (let j = 1; j <= 17; j += 1) { await side.hand('Move', at(j / 17)); await r.roll(STEP) } await r.roll(66); await side.hand('Up', at(1)); await r.roll(264)
  if (!await side.on(k)) throw new Error('第 ' + (k + 1) + ' 对没推上去')
}
const KID = 'const sh = new Function("M", "return " + a.sh)(window.M7N), q = sh._kid(), g = q.r.m.g, D = q.data.data;'
const PULL = {
  async match(m, z, r, ok) {
    const ask = (js, a) => m.ev(([k, j, b]) => new Function('a', k + j)(b), [KID, js, Object.assign({ sh: z.SHELL }, a)]), yes = z.DEFS.match.right.pairs, n0 = m.srv.adv.sent.filter((x) => x[0] === 'check').length
    // 答错拖的是下一行该配的那条
    const side = {
      path: (k) => ask('const id = (a.yes.find((p) => (p[0] === D.left[a.k].id) === a.ok) || [])[1], i = D.right.findIndex((x) => x.id === id), b = q.r.boxes(), s = b.right[i], t = b.left[a.k], x = 300 + g.S.find((v) => v.i === i).x; return [[x, q.top + s.y + s.h / 2], [x - a.push, q.top + t.y + t.h / 2]]', { k, yes, ok, push: PUSH }),
      hand: (name, p) => ask((name === 'Move' ? '' : 'window.__hand = ' + (name === 'Down' ? 1 : 0) + ';') + 'q["on" + a.name]({ changedTouches: [{ identifier: 1, clientX: a.p[0], clientY: a.p[1] }] })', { name, p }),
      on: (k) => m.srv.adv.sent.filter((x) => x[0] === 'check').length === n0 + k + 1,   // 每推上去一对，刚好多发一次 check/run/check
    }
    for (let k = 0; k < (ok ? yes.length : 1); k += 1) {
      const d = (r.downs[k] || 0) - STEP; if (d > r.now()) await r.roll(d - r.now()); else if (r.downs.length && r.now() - d > STEP) console.log('第 ' + (k + 1) + ' 下比网页晚 ' + (r.now() - d) + ' 毫秒')
      await pull(r, k, side); if (!ok) return
      await r.roll(3500, () => ask('const h = new Function("M", "return " + a.sh)(window.M7N)._m.view().ph; return h === "read" || D.done.pairs.some((p) => p[0] === D.left[a.k].id)', { k })); await r.roll(330)
    }
  },
}
const WEBPULL = {
  async match(w, r, ok) {
    const ask = (js, a) => w.ev(([j, b]) => (0, eval)('(function (a) { const Q = JN.test.match, G = Q.G(), cv = G && G.x.live.querySelector("canvas");' + j + '})')(b), [js, a || {}])
    const side = {
      path: (k) => ask('const s = G.S.find((s) => !s.done && (s.i === a.k) === a.ok), px = (x, y) => [(x + G.ox - 195) * G.sc + 195, y * G.sc + G.top + G.oy]; return [px(300 + s.x, (s.slot + 0.5) * G.H), px(300 + s.x - a.push, (a.k + 0.5) * G.H)]', { k, ok, push: PUSH }),
      hand: (name, p) => ask('window.__hand = a.name === "Up" ? 0 : 1; const b = document.querySelector("#ph").getBoundingClientRect(); cv.setPointerCapture = cv.releasePointerCapture = () => {}; cv.dispatchEvent(new PointerEvent("pointer" + a.name.toLowerCase(), { pointerId: 91, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: a.name === "Up" ? 0 : 1, clientX: b.left + a.p[0], clientY: b.top + a.p[1] }))', { name, p }),
      on: (k) => ask('const R = G.R[a.k]; return !!(R.t || R.ok || R.off)', { k }),
    }
    await r.roll(495)
    for (let k = 0; k < (ok ? 4 : 1); k += 1) { await pull(r, k, side); if (!ok) return; await r.roll(3500, () => ask('return !G || JN.X().ph === "read" || !!(G.R[a.k].ok && G.R[a.k].said)', { k })); await r.roll(330) }
  },
}

// 别的题的手从外面接进来：FILM_HANDS 是那个文件，给 { mini, web, prep, site, look, eyes, start }，见 m7-types-b/hands.js
const MORE = process.env.FILM_HANDS ? require(process.env.FILM_HANDS) : null
if (MORE) { Object.assign(PULL, MORE.mini); Object.assign(WEBPULL, MORE.web) }
const seen = async (ev, own, side) => Object.assign(await ev(own), MORE ? await ev(([f, a]) => new Function('return (' + f + ')')()(...a), [MORE.look.toString(), MORE.eyes[side]]) : null)

function states(STATES, z) {
  if (MORE) MORE.start(z)
  const reel = (who, look, clip, x) => {
    const dir = path.join(z.FILM, clip, who), on = PART.includes(clip[0]); if (on) fs.mkdirSync(dir, { recursive: true }); const log = []
    let t = 0
    // 网页那边手指按下的时刻，先录网页再录小程序，两边每一下都从同一帧按下去
    let downs = []; try { downs = JSON.parse(fs.readFileSync(path.join(z.FILM, clip, 'web/frames.json'), 'utf8')).reduce((a, x, i, l) => (x.hand && !(l[i - 1] || {}).hand ? a.concat(x.t) : a), []) } catch (e) { if (who === 'mini' && /[23]/.test(clip[0])) console.log(clip + '：网页还没录，小程序照自己的节拍') }
    return {
      downs, now: () => t,
      /** 走 ms，每 33 毫秒一帧。试录时 FILM_MAX=900 只录每段收尾的前 900 毫秒 */
      async roll(ms, till) { if (process.env.FILM_MAX && !till) ms = Math.min(ms, Number(process.env.FILM_MAX)); const end = t + ms; while (t < end) { await x.adv(STEP); t += STEP; await this.shot(); if (till && await till()) return true } return !till },
      async shot() { if (!on) return null; const at = Object.assign({ t }, await x.read()); log.push(at); await x.png(path.join(dir, String(t).padStart(5, '0') + '.png')); return at },
      save() { if (on) fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify(log)) }, done: () => !Object.keys(z.STOP).length || [...PART].every((c) => c <= clip[0]),
    }
  }
  Object.keys(z.STOP).forEach((kind) => {
    STATES[z.NAME[kind] + '-整条路'] = {
      prep: MORE ? MORE.prep(kind, z.prep) : z.prep(kind, true),
      async mini(m) {
        // 宠物、站上那样东西、它头上那张纸：线上的图这里取不到，用原型那几张
        const pics = JSON.parse(fs.readFileSync(path.join(z.FILM, 'map.json'), 'utf8')).pics, dir = path.join(require('node:os').tmpdir(), 'm7n-pets')
        await m.page.route('**/upload/xfer-20261223/**', (q) => { const u = q.request().url(), p = /pic\/([\w-]+?)(-all)?\.webp/.exec(u), f = path.join(dir, u.split('/pets5-1/')[1] || 'x'); if (p && pics[p[1]]) return q.fulfill({ body: Buffer.from(pics[p[1]].split(',')[1], 'base64'), contentType: 'image/png' }); return fs.existsSync(f) && fs.statSync(f).isFile() ? q.fulfill({ body: fs.readFileSync(f), contentType: 'image/webp' }) : q.fallback() })
        const cam = (clip) => reel('mini', '', clip, { adv: (ms) => m.adv(ms, ms), read: async () => Object.assign(await seen(m.ev, MINI, 'mini'), { checks: m.srv.adv.sent.filter((x) => x[0] === 'check').length }), png: async (f) => { await m.ev(() => window.SHOT.run(0)); await m.page.screenshot({ path: f }) } })
        const ph = () => m.ev((s) => new Function('M', 'return ' + s)(window.M7N), z.PH), id = 9000 + z.STOP[kind]
        await m.ev(() => { const go = Element.prototype.scrollTo; Element.prototype.scrollTo = function (o, b) { if (o && typeof o === 'object' && 'animated' in o) return go.call(this, { top: o.top, behavior: o.animated ? 'smooth' : 'instant' }); return go.apply(this, arguments) } })   // 微信的 scrollTo 用 animated，浏览器用 behavior
        if (MORE) await MORE.land(m)
        await m.until('d.storyIntro.show || d.dice.on && d.chapterParas.length', '出发页或故事'); if (await m.is('d.storyIntro.show')) await m.tap('.st-intro__go');   // 开了掷骰不出「看路线，出发」
    await m.until("d.chapterFull && d.chapterParas.some((p) => String(p.nodeId) === '" + id + "' && /^(game|kit)$/.test(p.kind))", '读到这一站')
        // 路线图：真主题在 OSS 上有烘好的一张；样例没有，用网页那边画的同一张
        const map = JSON.parse(fs.readFileSync(path.join(z.FILM, 'map.json'), 'utf8')); await m.ev((x) => { const p = window.M7N.self; p._flyLayout = p._flyRF().layoutFromManifest(x.map); p._flyFlat = x.img }, map)
        await m.adv(2600, 32); if (await m.ev(() => window.M7N.self.data.chapterGate.show)) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章'); await m.adv(1200, 32) }
        await m.adv(9000, 64); await m.ev(() => { window.M7N.self._narrAt = Date.now() + 1e6; if (window.M7N.self._storyNarration) window.M7N.self._storyNarration.stop() })   // 没点「边走边听」，不念； 进来那几句说完、「边走边听」滑上来，都停稳了再开始
        if (MORE) await MORE.stand(m, id)
        await m.ev((n) => { const p = window.M7N.self; if (p._autoInlined) delete p._autoInlined[n]; if (p._quizDid) delete p._quizDid[n]; p._autoInline(n) }, id);   // 假服务器是从前三站走完重进的，重进不自己开题；录的是一路走到这一站，把那个记号拿掉
        for (let i = 0; !await m.is('d.quiz.lock'); i += 1) { if (i > 500) throw new Error('等不到决定开题'); await m.adv(STEP, STEP) }
        let r = cam('1-进题'); await r.shot(); await r.roll(3600, async () => (await ph()) === 'play' && (!MORE || await MORE.up.mini(m, kind))); await r.roll(800); r.save()
        if (kind !== 'story') { r = cam('2-答错'); await (PULL[kind] ? PULL[kind](m, z, r, false) : z.give(m, kind, false)); await r.roll(3000); r.save(); if (r.done()) return; await m.adv(1200, 32) }
        r = cam('3-答对'); await (PULL[kind] ? PULL[kind](m, z, r, true) : z.give(m, kind, true)); await r.roll(9000, async () => (await ph()) === 'read'); await r.roll(1500); r.save(); if (r.done()) return
        r = cam('4-回故事'); await r.shot(); await m.ev((s) => { const c = new Function('M', 'return ' + s)(window.M7N); c._m.next(c._clk.now()); c._flush(); return window.M7N.adv(1, 1) }, z.SHELL); await r.roll(4200); r.save()
      },
      async web(w) {
        const look = process.argv[process.argv.indexOf('--look') + 1]   // 页面上的主题要到开章才换，不能从页面读
        const t0 = Date.now(), at = (x) => process.env.FILM_LOG && console.log('网页', x, Date.now() - t0); at('开了')
        await w.page.addStyleTag({ content: '.qz-f,.side,.twb,.twp{display:none!important}html,body,.stage{padding:0!important;margin:0!important;overflow:hidden!important}.fitbox{--fit:1!important;position:fixed!important;left:0;top:0;margin:0!important}.fitbox::before{display:none!important}' }); await w.page.setViewportSize({ width: 390, height: 844 })   // 示范用的手指点不进录像，小程序那边也没有
        const box = await w.box(), cam = (clip) => reel('web', '', clip, { adv: (ms) => w.page.evaluate((n) => window.__vt.adv(n, n), ms), read: () => seen(w.ev, WEB, 'web'), png: (f) => w.page.screenshot({ path: f, clip: box }) })
        const ph = () => w.ev(() => { const x = typeof JN !== 'undefined' && JN.X(); return x ? x.ph : '' }), play = async (r, ok) => WEBPULL[kind] ? WEBPULL[kind](w, r, ok) : w.ev((a) => { (window.QUIZ || (0, eval)('QUIZ')).play(a) }, ok)
        await w.ev(() => { JN.seedless = () => [2, 3, 0, 1] })   // 右边那几条的先后定死，和小程序的假服务器一样（shoot.js DEFS.match）
        // 站在这一站前面：前面几站都算走过。只用示例那条路线
        await w.ev(([i, lk]) => { const pal = ''; RP.set(GAMES.findIndex((g) => g.id === '9900001'), lk, pal); RP.go('snd'); for (let j = 0; j < i; j += 1) { S.stops[j].done = true; S.stops[j].result = '已完成' } S.si = i; S.ci = S.stops[i].ci; openChapter() }, [z.STOP[kind] - 1, look])
        if (MORE) await MORE.site(w)
        if (await w.ev(() => document.querySelector('#ph').dataset.look) !== look) throw new Error('网页不是 ' + look)
        fs.mkdirSync(z.FILM, { recursive: true })
        fs.writeFileSync(path.join(z.FILM, 'map.json'), JSON.stringify(await w.ev(() => {
          const L = cityLayout(S.g), P = 400, W = (N - 1) * SP + P * 2, cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = cv.height = W; g.fillStyle = MAPKIND.dark.bg; g.fillRect(0, 0, W, W); g.translate(P, P); drawProcedural(g, L, MAPKIND.dark, 1)
          return { map: { W, H: W, path: L.path.map((p) => [p.x + P, p.y + P]), stops: L.stopPts.map((p) => [p.x + P, p.y + P, p.k]), km: S.g.km, img: { dark: 'x', light: 'x' } }, img: cv.toDataURL('image/jpeg', 0.9), pics: Object.fromEntries(LEGS.R[S.g.id].stops.map((x) => ['o-' + x.o, PLAY3.pic('o', x.o)]).concat([['c-' + LEGS.R[S.g.id].carry, PLAY3.pic('c', LEGS.R[S.g.id].carry)]])) }
        })))
        at('站好'); await w.page.evaluate(() => window.__vt.adv(1600, 320)); at('走 1600'); await w.scroll('.nx[data-i="' + (z.STOP[kind] - 1) + '"]', 480)
        // 点「到了，开始」：这一站的话先一行行出来，读完（再点一下）才开题。从那一下点算起，和小程序「决定开题」是同一刻
        await w.tap('.nx[data-i="' + (z.STOP[kind] - 1) + '"] .nx__go'); await w.page.evaluate(() => window.__vt.adv(800, 160)); await w.ev(() => { const b = [...document.querySelectorAll('#ph button')].find((x) => x.textContent === '我已经到了'); if (b) b.click() }); await w.page.evaluate((n) => window.__vt.adv(n, 130), MORE ? await MORE.settle(w) : 2600); at('滚好 ' + JSON.stringify(await w.box()))
        let r = cam('1-进题'); await r.shot(); await w.page.evaluate(() => document.querySelector('#ph .rd').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); await r.roll(5200, async () => (await ph()) === 'play' && (!MORE || await MORE.up.web(w, kind))); await r.roll(800); r.save()
        if (kind !== 'story') { r = cam('2-答错'); await play(r, false); await r.roll(3000); r.save(); if (r.done()) return; await w.until("JN.X() && JN.X().ph === 'play'", '又能玩', 9000); await w.page.evaluate(() => window.__vt.adv(1200, 32)) }
        r = cam('3-答对'); await play(r, true); await r.roll(9000, async () => (await ph()) === 'read'); await r.roll(1500); r.save(); if (r.done()) return
        r = cam('4-回故事'); await r.shot()
        await w.page.evaluate(async () => { JN.done(); const im = document.querySelector('#ph .jnim'); if (im) await im.decode().catch(() => 0); await Promise.resolve(); await window.__vt.adv(1, 1) }); await r.roll(4200); r.save()   // 成品图解码是真时间：等它好了马上停住表，别让它先飞一截
      },
    }
  })
}
module.exports = { states, PULL, WEBPULL }   // 别的题的手势往这两张表里加，见 ../m7-types-a
