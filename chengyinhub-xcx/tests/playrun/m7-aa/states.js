'use strict'
// 每个状态：prep 先在假服务器上走到这里，mini 在真页面上走（手指点真的按钮），web 让原型走到同一步，snap 拍一帧。做法同 M7-n 的 states.js。
const START = 15, MID = 14
const opened = (s) => { s.dice(START); s.op('start', { pet: 'peng' }); if (!s.run().start.final) s.op('accept', { at: 'start' }); s.op('points', s.run().suggest) }
const midDone = (s) => { s.dice(MID); s.op('roll', { at: 'mid' }); if (!s.run().mid.final) s.op('accept', { at: 'mid' }) }
const sided = (s) => s.op('side', { seq: s.run().side.tries, payload: JSON.stringify({ optionId: 'a' }) })
const enter = async (m, more) => { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); if (more) await more(); await m.tap('.st-intro__go') }
const gate = (m) => m.ev(() => { const p = window.M7N.self; if (p.data.chapterGate.show) p.setData({ chapterGate: { show: false } }) })
const inStory = (m) => m.until("d.dice.scene === 'story' && d.chapterFull", '回到正文')
/** 第三站在真页面上走完，支线就在眼前 */
const side = async (m) => { await enter(m); await inStory(m); await m.stop(); midDone(m.srv); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(900); await m.scroll('.sd__go', 440); await m.adv(1600) }
/** 点一下写到一多半，再点一下写完 */
const write = async (m) => { const at = await m.ev(() => { const r = document.querySelector('#phone .qst__key').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }); await m.tap(at); await m.adv(1500); await m.tap(at) }
const webSide = async (w) => { await w.go('side'); await w.adv(2600) }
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
}
Object.defineProperty(module.exports, 'kit', { value: { opened, midDone, sided, enter, gate, inStory, side, write, webSide, PH } })
