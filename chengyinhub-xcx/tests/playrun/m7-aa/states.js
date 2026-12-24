'use strict'
// 每个状态：prep 先在假服务器上走到这里，mini 在真页面上走（手指点真的按钮），web 让原型走到同一步，snap 拍一帧。做法同 M7-n 的 states.js。
const START = 15, MID = 14
const opened = (s) => { s.dice(START); s.op('start', { pet: 'peng' }); if (!s.run().start.final) s.op('accept', { at: 'start' }); s.op('points', s.run().suggest) }
const midDone = (s) => { s.dice(MID); s.op('roll', { at: 'mid' }); if (!s.run().mid.final) s.op('accept', { at: 'mid' }) }
const sided = (s) => s.op('side', { seq: s.run().side.tries, payload: JSON.stringify({ optionId: 'a' }) })
const enter = async (m, more) => { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); if (more) await more(); await m.tap('.st-intro__go') }
/** 封面盖着就点「开始阅读」 */
const gate = async (m) => { if (await m.is('d.chapterGate.show')) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章') } }
const inStory = (m) => m.until("d.dice.scene === 'story' && d.chapterFull", '回到正文')
/** 第三站在真页面上走完，支线就在眼前 */
const side = async (m) => { await enter(m); await inStory(m); await m.stop(); midDone(m.srv); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(900); await m.scroll('.sd__go', 440); await m.adv(1600) }
/** 点一下写到一多半，再点一下写完 */
const write = async (m) => { const at = await m.ev(() => { const r = document.querySelector('#phone .qst__key').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }); await m.tap(at); await m.adv(1500); await m.tap(at) }
const webSide = async (w) => { await w.go('side'); await w.adv(2600) }
const writeWeb = async (w) => { await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.ev(() => { QUIZ.play(true) }); await w.until("JN.X() && JN.X().ph === 'read'", '写完', 40000); await w.adv(1500); await w.tap('.jn button:text-is("继续")'); await w.until('S.run.side === 1', '收题'); await w.adv(2600) }
const PH = "M.stage().selectComponent('#q-shell') && M.stage().selectComponent('#q-shell')._m.view().ph"

module.exports = {
  支线开合: {
    prep: (s) => { opened(s); s.stop(2) },
    async mini(m) {
      await side(m); await m.snap('点之前'); await m.tap('.sd__go'); await m.until('d.dice.veil', '收起'); await m.adv(130, 16); await m.snap('收起到一半')
      await m.until(PH + " === 'play'", '题打开'); await m.adv(3000); await m.snap('题开着')
      await write(m); await m.until(PH + " === 'read'", '写完', 40000); await m.adv(3000); await m.snap('读回复')
      await m.tap('.qs__go'); await m.adv(140, 16); await m.snap('飞回去 140 毫秒'); await m.adv(200, 16); await m.snap('飞回去 340 毫秒'); await m.adv(1600, 32); await m.snap('落定')
    },
    async web(w) {
      await webSide(w); await w.scroll('.nx[data-i="-1"]', 440); await w.adv(900); await w.snap('点之前'); await w.tap('.nx[data-i="-1"]'); await w.adv(130); await w.snap('收起到一半')
      await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.adv(3000); await w.snap('题开着'); await w.ev(() => { QUIZ.play(true) }); await w.until("JN.X() && JN.X().ph === 'read'", '写完', 40000); await w.adv(3000); await w.snap('读回复')
      await w.tap('.jn button:text-is("继续")'); await w.adv(140); await w.snap('飞回去 140 毫秒'); await w.adv(200); await w.snap('飞回去 340 毫秒'); await w.adv(1600); await w.snap('落定')
    },
  },
  翻回前一章: {
    prep: (s) => { opened(s); s.stop(3); midDone(s); sided(s) },
    async mini(m) { await enter(m); await m.adv(900); await gate(m); await inStory(m); await m.adv(1500); await m.snap('在第二章'); await m.scroll('.chprior__h', 170); await m.adv(600); await m.scroll('.dice-side', 330); await m.adv(1500); await m.snap('翻回第一章') },
    async web(w) { await webSide(w); await writeWeb(w); await w.ev(() => { S.ci = 1; openChapter() }); await w.adv(3600); await w.snap('在第二章'); await w.ev(() => { S.ci = 0; openChapter() }); await w.adv(3600); await w.scroll('.nx[data-i="-1"]', 330); await w.adv(1200); await w.snap('翻回第一章') },
  },
  支线题按返回: {
    prep: (s) => { opened(s); s.stop(2) },
    async mini(m) { await side(m); await m.snap('点之前'); await m.tap('.sd__go'); await m.until(PH + " === 'play'", '题打开'); await m.adv(1500); await m.snap('题开着'); await m.ev(() => window.M7N.self.openLeaveConfirm()); await m.adv(120, 16); await m.snap('按返回 120 毫秒'); await m.adv(900, 32); await m.snap('回到原来那一行'); await m.tap('.sd__go'); await m.until(PH + " === 'play'", '题又打开'); await m.adv(1500); await m.snap('再点') },
    async web(w) { await webSide(w); await w.scroll('.nx[data-i="-1"]', 440); await w.adv(900); await w.snap('点之前'); await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.adv(1500); await w.snap('题开着'); await w.ev(() => { JN.leave() }); await w.adv(120); await w.snap('按返回 120 毫秒'); await w.adv(900); await w.snap('回到原来那一行'); await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题又打开'); await w.adv(1500); await w.snap('再点') },
  },
  重进: {
    prep: (s) => { opened(s); s.stop(4) },
    async mini(m) { await enter(m); await m.adv(600); await gate(m); await inStory(m); for (const [ms, n] of [[300, '进来 0.3 秒'], [700, '1 秒'], [2000, '3 秒'], [6000, '9 秒，题没有自己开']]) { await m.adv(ms, 32); await m.snap(n) } },
    async web(w) { await w.go('mid', MID); await w.adv(600); await w.ev(() => { S.run.mid = S.run.mid || null; S.stops.forEach((s, i) => { if (i < 4) { s.done = true; s.result = s.result || '已完成' } }); S.si = 4; S.ci = 1; openChapter() }); for (const [ms, n] of [[300, '进来 0.3 秒'], [700, '1 秒'], [2000, '3 秒'], [6000, '9 秒，题没有自己开']]) { await w.adv(ms); await w.snap(n) } },
  },
  点图: {
    prep: (s) => { opened(s) },
    async mini(m) { await enter(m); await m.adv(600); await gate(m); await inStory(m); await m.adv(3000); await m.scroll('.hero', 300); await m.adv(1500); await m.scroll('.hero', 260); await m.adv(120); await m.snap('刚滑停'); await m.tap('.hero'); for (const [ms, n] of [[60, '点后 60 毫秒'], [80, '140 毫秒'], [120, '260 毫秒'], [900, '停稳']]) { await m.adv(ms, 16); await m.snap(n) } },
    async web(w) { await w.go('mid', MID); await w.adv(600); await w.ev(() => { S.ci = 0; openChapter() }); await w.adv(3000); await w.scroll('.hero', 300); await w.adv(1500); await w.scroll('.hero', 260); await w.adv(120); await w.snap('刚滑停'); await w.tap('.hero'); for (const [ms, n] of [[60, '点后 60 毫秒'], [80, '140 毫秒'], [120, '260 毫秒'], [900, '停稳']]) { await w.adv(ms); await w.snap(n) } },
  },
  听读: {
    prep: (s) => { opened(s); s.stop(3); const old = s.answer.bind(s); s.answer = (r) => { const a = old(r); if (r.url === '/api/play/nodes') { let n = 0; a.data.chapters.forEach((c) => { c.blocks = [].concat(...c.blocks.map((b) => (b.type === 'text' ? b.content.split(/\n+/).filter((x) => x.trim()).map((x, i) => Object.assign({}, b, { key: b.key + '-' + i, content: x, voice: 'https://shot.test/' + (n += 1) + '.mp3' })) : [b]))) }) } return a } },
    async mini(m) {
      await m.ev(() => { const on = {}, g = window.__bg = { paused: true, src: '', play() { g.paused = false }, pause() { g.paused = true }, stop() { g.paused = true }, end() { on.Ended && on.Ended() } }; ['Play', 'Pause', 'Stop', 'Ended', 'Error'].forEach((k) => { g['on' + k] = (f) => { on[k] = f } }) })
      await enter(m); await m.adv(300); await gate(m); await inStory(m); await m.until('d.narrKey', '开始念', 20000)
      for (const n of ['第一段', '第二段', '第三段', '第四段']) { await m.adv(1200, 32); await m.snap(n); await m.ev(() => window.__bg.end()); await m.adv(500, 32) }
    },
    async web(w) {
      await w.go('mid', MID); await w.adv(600); await w.ev(() => { window.speechSynthesis && (speechSynthesis.speak = (u) => { window.__say = u }, speechSynthesis.cancel = () => {}); S.stops.forEach((s, i) => { if (i < 3) s.done = true }); S.si = 3; S.ci = 1; openChapter() }); await w.adv(5000); await w.ev(() => { sndSet('voice', true) })
      for (const n of ['第一段', '第二段', '第三段', '第四段']) { await w.adv(1200); await w.snap(n); await w.ev(() => { const u = window.__say; window.__say = null; if (u && u.onend) u.onend() }); await w.adv(500) }
    },
  },
  章首出字: {
    prep: (s) => { opened(s); s.stop(3) },
    async mini(m) { await enter(m); await m.until('d.chapterGate.show || d.dice.scene === "story"', '下一章'); await m.adv(1200); await gate(m); await inStory(m); for (const [ms, n] of [[200, '0.2 秒'], [300, '0.5 秒'], [500, '1 秒'], [1000, '2 秒'], [3000, '5 秒']]) { await m.adv(ms, 32); await m.snap(n) } },
    async web(w) { await w.go('mid', MID); await w.adv(600); await w.ev(() => { S.stops.forEach((s, i) => { if (i < 3) s.done = true }); S.si = 3; S.ci = 1; openChapter() }); for (const [ms, n] of [[200, '0.2 秒'], [300, '0.5 秒'], [500, '1 秒'], [1000, '2 秒'], [3000, '5 秒']]) { await w.adv(ms); await w.snap(n) } },
  },
}
Object.defineProperty(module.exports, 'kit', { value: { opened, midDone, sided, enter, gate, inStory, side, write, webSide, PH } })
