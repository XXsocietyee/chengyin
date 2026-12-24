'use strict'
// 每一条的两边：到了起点以后各走一样多的毫秒。f(名字) 拍一格，f.film(名字, 毫秒) 录一段（不带 --film 时只走时间）。
// 进题、章首、支线、做完的站、圆记号沿用 m7-u 的走法。
const opened = (s) => { s.dice(15); s.op('start', { pet: 'peng' }); const r = s.run(); if (!r.start.final) s.op('accept', { at: 'start' }); s.op('points', r.suggest || s.run().suggest) }
const walked = (n) => (s) => { opened(s); s.stop(n) }
const enter = async (m) => { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go'); await m.until("d.dice.scene === 'story' && d.dice.ready && d.chapterFull", '回到正文'); await m.adv(900) }
/** 一毫秒一毫秒往前挪，条件一成立就停：两边的起点才对得上 */
const edge = async (z, cond, why, ms = 4000) => { for (let t = 0; t < ms; t += 16) { if (await z.is(cond)) return; await z.adv(16, 16) } throw new Error('等不到：' + why) }
const mid = async (m) => { await enter(m); await m.stop(); m.srv.dice(14); m.srv.op('roll', { at: 'mid' }); if (!m.srv.run().mid.final) m.srv.op('accept', { at: 'mid' }); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(900) }
const side = async (w) => { await w.go('side'); await w.adv(2600) }

// 进题：两边站着同样几行字，最后一行的底边一样高
const PARAS = ['你把登记簿翻到最后一页。', '封皮上的字被水洇开了，只剩下一半。', '灯还开着，外面的雨没有停。']
const KIT = { type: 'hangman', inputMode: 'pool', title: '登记簿封皮上写着什么？', slots: Array.from('失物招领处', (ch, i) => (i === 1 || i === 3 ? { i, kind: 'BLANK', ch: '' } : { i, kind: 'GIVEN', ch })), pool: ['物', '领', '人', '牌', '令', '勿', '头', '票'], attempts: 0 }
const AT = [160, 480, 720, 900]

/** 听读那颗：样例没有配音，直接把它放上来 */
const pill = (m) => m.ev(() => window.M7N.self.setData({ kitReady: true, themeBgmOn: true, 'walkPill.voice': 'k', 'walkPill.on': 1 }))
const down = (z, sel) => (d) => z.ev(([n, q]) => { const r = document.querySelector(q); r.scrollTop += n; r.dispatchEvent(new Event('scroll')) }, [d, sel])
const MINI = '#phone .chfull__scroll', WEB = '#ph .rd'
const swipeWeb = async (w, x0, x1, y) => { const b = await w.box(); await w.page.mouse.move(b.x + x0, b.y + y); await w.page.mouse.down(); for (let i = 1; i <= 5; i += 1) await w.page.mouse.move(b.x + x0 + (x1 - x0) * i / 5, b.y + y); await w.page.mouse.up() }

module.exports = {
  进题: {
    prep: walked(1),
    async mini(m, f) {
      await enter(m)
      await m.ev((t) => new Promise((ok) => { const p = window.M7N.self; p.setData({ chapterRoute: { count: 0, stops: [] }, chapterParas: t.map((text, i) => ({ kind: 'text', text, i, in: true, d: 0, bk: 'q' + i, blk: 'q' })).concat({ kind: 'game', nodeId: 9002, i: 3, text: '', in: true, d: 0 }) }, ok) }), PARAS)
      await m.adv(1200); 
      await m.ev(() => { const a = [...document.querySelectorAll('#phone .chfull__para')].pop(), r = document.querySelector('#phone .chfull__scroll'); r.scrollTop += a.getBoundingClientRect().bottom - 460; r.dispatchEvent(new Event('scroll')) }); await m.adv(900)
      await m.ev(() => { window.M7N.self._quizFetch() }); await m.until('M.self._quizC', '题面取回来')
      await m.ev((kit) => { const p = window.M7N.self; p.data.playKit = { kit, show: true, quiz: 'on' }; p.data.advancedPlay = Object.assign({}, p.data.advancedPlay, { node: { nodeId: 9002 } }); p.setData({ playKit: p.data.playKit }); p._quizOpen('k', kit, 0) }, KIT)
      await edge(m, "document.querySelector('#phone .qs__entry')", '过场开始'); let t = 0
      for (const at of AT) { await m.adv(at - t, 16); t = at; await f(at + ' 毫秒') }
    },
    async web(w, f) {
      await w.go('mid', 14); await w.adv(1200)
      await w.ev(([t, look]) => { const s = S.stops[2], rd = SCR.querySelector('.rd'), k = rd.querySelector('.nx[data-i="' + s.i + '"]'); rd.querySelectorAll('.ln,.hero,.ec,.cr,.jn-st').forEach((e) => { if (!k.contains(e)) e.style.display = 'none' }); const b = h('div', { class: 'jn-st' }, ...t.map((x) => { const l = h('p', { class: 'ln', text: x }); l._revealed = true; return l })); k.before(b); k.style.display = 'none'; k.classList.remove('ec', 'done')
        const l = b.lastElementChild, z = rd.getBoundingClientRect().height / rd.clientHeight; rd.scrollTop += (l.getBoundingClientRect().bottom - rd.getBoundingClientRect().top) / z - 460; rd.dispatchEvent(new Event('scroll')); window.__st = s; s.done = false; s.result = ''; s.n = { ...s.n }; s.n._jn = { k: 'spell', q: '登记簿封皮上写着什么？', ok: '', no: '再想想。', h: [], n: '', ans: '失物招领处', pool: ['物', '领', '人', '牌', '令', '勿', '头', '票'] } }, [PARAS])
      await w.adv(900); await w.ev(() => { playStop(window.__st, () => {}) }); await w.adv(560); await w.ev(() => { SCR.querySelector('.jn-st').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) })
      await edge(w, "document.querySelector('#ph .jn-e')", '过场开始'); let t = 0
      for (const at of AT) { await w.adv(at - t, 16); t = at; await f(at + ' 毫秒') }
    },
  },
  章首: {
    prep: opened,
    async mini(m, f) { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go'); await m.until('d.chapterGate.show', '第一章的封面'); await m.adv(900); await m.tap('.cf__go'); await m.until("!d.chapterGate.show && d.dice.scene === 'story'", '翻开'); await m.adv(6000); await m.ev(() => { const r = document.querySelector('#phone .chfull__scroll'), e = r.querySelector('.chh'); r.scrollTop += e.getBoundingClientRect().top - 200; r.dispatchEvent(new Event('scroll')) }); await m.adv(1200); await f('章首') },
    async web(w, f) { await w.go('whole'); await w.adv(600); await w.ev(() => { S.run = { start: { n: 15, ok: false } }; S.ci = 0; openChapter() }); await w.adv(6000); await w.scroll('.chh', 200); await w.adv(1200); await f('章首') },
  },
  支线: {
    prep: walked(2),
    async mini(m, f) { await mid(m); await m.scroll('.sd__go', 420); await edge(m, "document.querySelector('#phone .sd.is-tap')", '箭头往右'); if (f.on) { await f.film('全程', 2900); return } for (const t of [0, 432, 400, 2000]) { await m.adv(t, 16); await f('箭头起步后 ' + (t === 400 ? 832 : t === 2000 ? 2832 : t) + ' 毫秒') } },
    async web(w, f) { await side(w); await w.ev(() => { const r = document.querySelector('#ph .rd'); r.querySelector('.rd__in').style.paddingTop = '700px' }); await w.scroll('.ec-side', 429)
      const a = "(() => { const e = document.querySelector('#ph .ec-side .nx__t'), a = e.getAnimations({ subtree: true }).find((q) => q.animationName === 'ecs'); return a && a.currentTime % 2600 >= 1430 && a.currentTime % 2600 < 1450 })()"
      await edge(w, a, '箭头往右'); if (f.on) { await f.film('全程', 2900); return } for (const t of [0, 432, 400, 2000]) { await w.adv(t, 16); await f('箭头起步后 ' + (t === 400 ? 832 : t === 2000 ? 2832 : t) + ' 毫秒') } },
  },
  做完的站: {
    prep: walked(2),
    async mini(m, f) { await mid(m); m.srv.op('side', { seq: m.srv.run().side.tries, payload: JSON.stringify({ optionId: 'a' }) }); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(1500); await m.scroll('.sd .ec', 330); await m.adv(1500); await f('支线做完') },
    async web(w, f) { await side(w); await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.ev(() => { QUIZ.play(true) }); await w.until("JN.X() && JN.X().ph === 'read'", '写完', 40000); await w.adv(1500); await w.tap('.jn button:text-is("继续")'); await w.until('S.run.side === 1', '收题'); await w.adv(2600); await w.scroll('.nx[data-i="-1"] .nx__r', 330); await w.adv(1500); await f('支线做完') },
  },
  圆记号: {
    prep: walked(1),
    async mini(m, f) { await enter(m); const src = require('node:fs').readFileSync(require.resolve('../../../pages/playrun/components/story-echo/dot.js'), 'utf8'), look = (await m.now()).look || await m.ev(() => window.M7N.self.data.dice.look), { skin } = require('../../../pages/playrun/skins/index.js'), { ink, bg } = skin(look, 'default')
      await m.ev(([src, look, ink, bg, C]) => { const o = {}; new Function('module', src)(o); const d = o.exports, b = document.createElement('div'); b.style.cssText = 'position:absolute;left:0;top:100px;width:390px;height:100px;z-index:9999;display:flex;justify-content:space-around;align-items:center;background:' + bg
        C.forEach(([misses, clean]) => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = Math.ceil(d.SIZE * 3); c.style.cssText = 'width:80px;height:80px'; g.setTransform(3, 0, 0, 3, d.SIZE * 1.5, d.SIZE * 1.5); d.paint(g, { look, ink, misses, clean, scale: 3 }); b.append(c) }); document.getElementById('phone').append(b) }, [src, look, ink, bg, MARK]); await f('错 0、2、5、9 次；一次答对占 0、四分之一、五成、全部') },
    async web(w, f) { await w.go('mid', 14); await w.adv(1200); await w.ev((C) => { const b = h('div'); b.style.cssText = 'position:absolute;left:0;top:100px;width:390px;height:100px;z-index:9999;display:flex;justify-content:space-around;align-items:center;background:var(--bg)'
      const all = S.stops; C.forEach(([n, r]) => { S.wrong = n; S.stops = [0, 1, 2, 3].map((i) => ({ n: { _jn: { k: 'choice' } }, done: i < r * 4 })); const c = DOT.face(4.5); c.style.cssText = 'width:80px;height:80px'; b.append(c) }); S.stops = all; ph().append(b) }, MARK); await f('错 0、2、5、9 次；一次答对占 0、四分之一、五成、全部') },
  },
  支线进题: {
    prep: walked(2),
    async mini(m, f) { await mid(m); await m.scroll('.sd__go', 560); await m.adv(1600); await f('点之前'); await m.tap('.sd__go'); await edge(m, "document.querySelector('#phone .qs__entry')", '过场开始'); if (f.on) { await f.film('全程', 1500); return } let t = 0; for (const at of AT.concat(1500)) { await m.adv(at - t, 16); t = at; await f('过场 ' + at + ' 毫秒') }
      await m.adv(1500); await m.ev(() => window.M7N.self.openLeaveConfirm()); await m.adv(200, 16); await f('按返回 200 毫秒'); await m.adv(1300, 32); await f('回到那几行') },
    async web(w, f) { await side(w); await w.scroll('.nx[data-i="-1"]', 560); await w.adv(1600); await f('点之前'); await w.tap('.nx[data-i="-1"]'); await edge(w, "document.querySelector('#ph .jn-e')", '过场开始'); if (f.on) { await f.film('全程', 1500); return } let t = 0; for (const at of AT.concat(1500)) { await w.adv(at - t, 16); t = at; await f('过场 ' + at + ' 毫秒') }
      await w.adv(1500); await w.ev(() => { JN.leave() }); await w.adv(200, 16); await f('按返回 200 毫秒'); await w.adv(1300); await f('回到那几行') },
  },
  章末: {
    prep: walked(2),
    async mini(m, f) { await mid(m); m.srv.op('side', { seq: m.srv.run().side.tries, payload: JSON.stringify({ optionId: 'a' }) }); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(1500); await m.scroll('.dice-side', 300); await m.adv(2600); await f('本章走完')
      for (const left of [300, 120]) { await m.ev((n) => { const r = document.querySelector('#phone .chfull__scroll'); r.scrollTop = r.scrollHeight - r.clientHeight - n; r.dispatchEvent(new Event('scroll')) }, left); await m.adv(500, 16); await f('离章底 ' + left) }
      await m.ev(() => { const r = document.querySelector('#phone .chfull__scroll'); r.scrollTop = r.scrollHeight; r.dispatchEvent(new Event('scroll')) }); await m.until("d.chapter.id === 702 && !d.dice.fly", '进下一章'); await m.adv(3000); await f('进了下一章') },
    async web(w, f) { await side(w); await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.ev(() => { QUIZ.play(true) }); await w.until("JN.X() && JN.X().ph === 'read'", '写完', 40000); await w.adv(1500); await w.tap('.jn button:text-is("继续")'); await w.until('S.run.side === 1', '收题'); await w.adv(2600); await w.scroll('.nx[data-i="-1"]', 300); await w.adv(2600); await f('本章走完')
      for (const left of [300, 120]) { for (let i = 0; i < 6; i += 1) { await w.ev((n) => { const r = document.querySelector('#ph .rd'); r.scrollTop = r.scrollHeight - r.clientHeight - n; r.dispatchEvent(new Event('scroll')) }, left); await w.adv(80) } /* 审阅栏自己会把它滚回支线，按住 */ await f('离章底 ' + left) }
      await w.ev(() => { const r = document.querySelector('#ph .rd'); r.dispatchEvent(new WheelEvent('wheel')); r.scrollTop = r.scrollHeight; r.dispatchEvent(new Event('scroll')) }); await w.until('S.ci === 1', '进下一章'); await w.adv(3800); await f('进了下一章') },
  },
  红印: {
    looks: ['paper'], prep: walked(2),
    async mini(m, f) { await enter(m); await m.adv(3000); await f('走完两站'); m.srv.stop(3); await m.ev(() => { window.M7N.self.loadData() }); if (f.on) { await f.film('全程', 1200); return } await m.adv(1800); await f('走完三站') },
    async web(w, f) { await w.go('mid', 14); await w.adv(4200); await w.ev(() => { S.trace = 2; S.sealsEl.innerHTML = '<i></i><i></i>' }); await w.adv(300); await f('走完两站'); await w.ev(() => { setTimeout(() => { S.trace = 3; S.sealsEl.append(h('i')) }, 280) }); if (f.on) { await f.film('全程', 1200); return } await w.adv(1800); await f('走完三站') },
  },
  听读: {
    prep: walked(1),
    async mini(m, f) {
      await enter(m); await m.adv(3000); await pill(m); await m.ev(() => { const c = window.M7N.part('run-pet'); c.hush(); c.__say = c.say; c.say = () => {} }); await m.adv(1500, 16); const go = down(m, MINI); await go(-300); await m.adv(1200, 16); await f('停着')
      await go(12); await m.adv(16, 16); await go(12); if (f.on) { await f.film('全程', 2000); return } await m.adv(700, 16); await f('往下读，停 700 毫秒'); await m.adv(900, 16); await f('停 1600 毫秒')
      await m.ev((t) => window.M7N.part('run-pet').__say(t, { ms: 6000 }), LONG); await m.adv(900, 16); await f('宠物说长话'); await m.adv(6500, 32); await f('说完了')
    },
    async web(w, f) {
      await w.go('mid', 14); await w.adv(3600); const go = down(w, WEB); await go(-300); await w.adv(1200); await f('停着')
      await go(12); await w.adv(16, 16); await go(12); if (f.on) { await f.film('全程', 2000); return } await w.adv(700, 16); await f('往下读，停 700 毫秒'); await w.adv(900, 16); await f('停 1600 毫秒')
      await w.ev((t) => PET.p.say(t, 6000), LONG); await w.adv(900, 16); await f('宠物说长话'); await w.adv(6500); await f('说完了')
    },
  },
  左右滑: {
    prep: walked(1),
    async mini(m, f) { await enter(m); await m.adv(3600); await f('正文'); await m.drag([300, 420, 200, 426], 100); await f.film('往左', 1500); await m.adv(1600); await f('往左滑以后'); await m.drag([120, 300, 230, 304], 100); await f.film('往右', 1500); await m.adv(1200); await f('再往右滑') },
    async web(w, f) { await w.go('mid', 14); await w.adv(4200); await f('正文'); await swipeWeb(w, 300, 200, 420); await f.film('往左', 1500); await w.adv(1600); await f('往左滑以后'); await swipeWeb(w, 120, 230, 300); await f.film('往右', 1500); await w.adv(1200); await f('再往右滑') },
  },
}
const MARK = [[0, 0], [2, .25], [5, .5], [9, 1]]
const LONG = '这儿有个味道，跟上次在渡口闻到的一样，你要不要再往前走两步，看看那盏灯底下还有没有别的东西？我觉得有。'
