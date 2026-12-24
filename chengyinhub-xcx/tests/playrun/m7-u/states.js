'use strict'
// 这一单要对的几处。两边同一个假时间：到了起点以后各走一样多的毫秒，再各拍一格。f(名字) 就是拍一格。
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

module.exports = {
  进题: {
    looks: ['stardust', 'paper', 'survival', 'cyber'], cut: [0, 150, 390, 560],
    prep: walked(1),
    async mini(m, f) {
      await enter(m)
      await m.ev((t) => new Promise((ok) => { const p = window.M7N.self; p.setData({ chapterRoute: { count: 0, stops: [] }, chapterParas: t.map((text, i) => ({ kind: 'text', text, i, in: true, d: 0, bk: 'q' + i })) }, ok) }), PARAS)
      await m.adv(1200); 
      await m.ev(() => { const a = [...document.querySelectorAll('#phone .chfull__para')].pop(), r = document.querySelector('#phone .chfull__scroll'); r.scrollTop += a.getBoundingClientRect().bottom - 460; r.dispatchEvent(new Event('scroll')) }); await m.adv(900)
      await m.ev(() => { window.M7N.self._quizFetch() }); await m.until('M.self._quizC', '题面取回来')
      await m.ev((kit) => { const p = window.M7N.self; p.data.playKit = { kit, show: true, quiz: 'on' }; p.setData({ playKit: p.data.playKit }); p._quizOpen('k', kit, 0) }, KIT)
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
    looks: ['paper'], cut: [0, 60, 390, 440],
    prep: opened,
    async mini(m, f) { await enter(m); await m.ev(() => window.M7N.self.setData({ chapterGate: { show: false } })); await m.adv(4000); await m.ev(() => { const r = document.querySelector('#phone .chfull__scroll'), e = r.querySelector('.chh'); r.scrollTop += e.getBoundingClientRect().top - 200; r.dispatchEvent(new Event('scroll')) }); await m.adv(1200); await f('纸本') },
    async web(w, f) { await w.go('whole'); await w.adv(600); await w.ev(() => { S.run = { start: { n: 15, ok: false } }; S.ci = 0; openChapter() }); await w.adv(6000); await w.scroll('.chh', 200); await w.adv(1200); await f('纸本') },
  },
  支线: {
    looks: ['stardust', 'paper', 'survival'], cut: [0, 380, 390, 120], prep: walked(2),
    async mini(m, f) { await mid(m); await m.scroll('.sd__go', 420); await edge(m, "document.querySelector('#phone .sd.is-tap')", '箭头往右'); for (const t of [0, 432, 400, 2000]) { await m.adv(t, 16); await f('箭头起步后 ' + (t === 400 ? 832 : t === 2000 ? 2832 : t) + ' 毫秒') } },
    async web(w, f) { await side(w); await w.ev(() => { const r = document.querySelector('#ph .rd'); r.querySelector('.rd__in').style.paddingTop = '700px' }); await w.scroll('.ec-side', 429)
      const a = "(() => { const e = document.querySelector('#ph .ec-side .nx__t'), a = e.getAnimations({ subtree: true }).find((q) => q.animationName === 'ecs'); return a && a.currentTime % 2600 >= 1430 && a.currentTime % 2600 < 1450 })()"
      await edge(w, a, '箭头往右'); for (const t of [0, 432, 400, 2000]) { await w.adv(t, 16); await f('箭头起步后 ' + (t === 400 ? 832 : t === 2000 ? 2832 : t) + ' 毫秒') } },
  },
  做完的站: {
    looks: ['paper', 'survival'], cut: [0, 150, 390, 520], prep: walked(2),
    async mini(m, f) { await mid(m); m.srv.op('side', { seq: m.srv.run().side.tries, payload: JSON.stringify({ optionId: 'a' }) }); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(1500); await m.scroll('.sd .ec', 330); await m.adv(1500); await f('支线做完') },
    async web(w, f) { await side(w); await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.ev(() => { QUIZ.play(true) }); await w.until("JN.X() && JN.X().ph === 'read'", '写完', 40000); await w.adv(1500); await w.tap('.jn button:text-is("继续")'); await w.until('S.run.side === 1', '收题'); await w.adv(2600); await w.scroll('.nx[data-i="-1"] .nx__r', 330); await w.adv(1500); await f('支线做完') },
  },
  红印: {
    looks: ['paper'], cut: [0, 60, 390, 260], prep: walked(2),
    async mini(m, f) { await enter(m); await m.adv(600); await f('走完两站'); await m.stop(); await m.adv(900); await f('走完三站') },
    async web(w, f) { await w.go('mid', 14); await w.adv(4200); await w.ev(() => { S.trace = 2; S.sealsEl.innerHTML = '<i></i><i></i>' }); await w.adv(300); await f('走完两站'); await w.ev(() => { S.trace = 3; S.sealsEl.append(h('i')) }); await w.adv(300); await f('走完三站') },
  },
  听读: {
    looks: ['stardust'], cut: [0, 560, 390, 284], prep: walked(1),
    async mini(m, f) {
      await enter(m); await m.ev(() => window.M7N.self.setData({ kitReady: true, themeBgmOn: true, 'walkPill.voice': 'k', 'walkPill.on': 1 })); await m.adv(1500, 16); await f('停着')
      const go = (d) => m.ev((n) => { const r = document.querySelector('#phone .chfull__scroll'); r.scrollTop += n; r.dispatchEvent(new Event('scroll')) }, d)
      await go(-300); await m.adv(1200, 16); await go(12); await m.adv(16, 16); await go(12); await m.adv(600, 16); await f('往下读，停 600 毫秒'); await m.adv(900, 16); await f('停 1500 毫秒')
      await m.ev((t) => window.M7N.part('run-pet').say(t, { ms: 6000 }), LONG); await m.adv(900, 16); await f('宠物说长话')
    },
    async web(w, f) {
      await w.go('mid', 14); await w.adv(3600); await f('停着'); const go = (d) => w.ev((n) => { const r = document.querySelector('#ph .rd'); r.scrollTop += n; r.dispatchEvent(new Event('scroll')) }, d)
      await go(-300); await w.adv(1200); await go(12); await w.adv(16, 16); await go(12); await w.adv(600, 16); await f('往下读，停 600 毫秒'); await w.adv(900, 16); await f('停 1500 毫秒')
      await w.ev((t) => PET.p.say(t, 6000), LONG); await w.adv(900, 16); await f('宠物说长话')
    },
  },
  圆记号: {
    looks: ['stardust', 'paper', 'survival', 'cyber'], cut: [0, 100, 390, 100], prep: walked(1),
    async mini(m, f) { await enter(m); const src = require('node:fs').readFileSync(require.resolve('../../../pages/playrun/components/story-echo/dot.js'), 'utf8'), look = (await m.now()).look || await m.ev(() => window.M7N.self.data.dice.look), { skin } = require('../../../pages/playrun/skins/index.js'), { ink, bg } = skin(look, 'default')
      await m.ev(([src, look, ink, bg, C]) => { const o = {}; new Function('module', src)(o); const d = o.exports, b = document.createElement('div'); b.style.cssText = 'position:absolute;left:0;top:100px;width:390px;height:100px;z-index:9999;display:flex;justify-content:space-around;align-items:center;background:' + bg
        C.forEach(([misses, clean]) => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = Math.ceil(d.SIZE * 3); c.style.cssText = 'width:80px;height:80px'; g.setTransform(3, 0, 0, 3, d.SIZE * 1.5, d.SIZE * 1.5); d.paint(g, { look, ink, misses, clean, scale: 3 }); b.append(c) }); document.getElementById('phone').append(b) }, [src, look, ink, bg, MARK]); await f('错 0、2、5、9 次；一次答对占 0、四分之一、五成、全部') },
    async web(w, f) { await w.go('mid', 14); await w.adv(1200); await w.ev((C) => { const b = h('div'); b.style.cssText = 'position:absolute;left:0;top:100px;width:390px;height:100px;z-index:9999;display:flex;justify-content:space-around;align-items:center;background:var(--bg)'
      const all = S.stops; C.forEach(([n, r]) => { S.wrong = n; S.stops = [0, 1, 2, 3].map((i) => ({ n: { _jn: { k: 'choice' } }, done: i < r * 4 })); const c = DOT.face(4.5); c.style.cssText = 'width:80px;height:80px'; b.append(c) }); S.stops = all; ph().append(b) }, MARK); await f('错 0、2、5、9 次；一次答对占 0、四分之一、五成、全部') },
  },
  左右滑: {
    looks: ['stardust'], cut: [0, 0, 390, 844], prep: walked(1),
    async mini(m, f) { await enter(m); await m.adv(1500); await f('正文'); await m.drag([300, 420, 200, 426], 200); await m.adv(3000); await f('往左滑以后'); await m.drag([120, 300, 230, 304], 200); await m.adv(2200); await f('再往右滑') },
  },
}
const MARK = [[0, 0], [2, .25], [5, .5], [9, 1]]
const LONG = '这儿有个味道，跟上次在渡口闻到的一样，你要不要再往前走两步，看看那盏灯底下还有没有别的东西？我觉得有。'
