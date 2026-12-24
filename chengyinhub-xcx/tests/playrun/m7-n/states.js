'use strict'
// 每个状态：prep 先在假服务器上走到这里，mini 在真页面上走（手指点真的按钮），web 让原型走到同一步。
// 掷出几点两边都是定好的：开局 15，路上 14，结尾 18（加上带着的东西就过了），LOSE 是没掷过；点数不大于幸运的一律算过，所以 LOSE 不能太小。
// 开了掷骰的现在没有出发页，进来直接到骰子；还有的话（老一点的分支）照点
const enter = async (m) => { await m.until("d.dice.ready && (d.storyIntro.show || d.dice.scene !== 'boot')", '进来'); if (await m.is('d.storyIntro.show')) await m.tap('.st-intro__go') }
const START = 15, MID = 14, END = 18, LOSE = 5, AFTER = 3   // 骰子长在第 3 站后面，和合同的 rules.js 一样
/** 假服务器上先走过这些 */
const opened = (s) => { s.dice(START); s.op('start', { pet: 'peng' }); const r = s.run(); if (!r.start.final) s.op('accept', { at: 'start' }); s.op('points', r.suggest || s.run().suggest) }
const walked = (s, n) => { opened(s); s.stop(n) }
const rolled = (s, at, n) => { s.dice(n); s.op('roll', { at }); const d = s.run()[at]; if (!d.final) s.op('accept', { at }) }
const sided = (s) => s.op('side', { seq: s.run().side.tries, payload: JSON.stringify({ optionId: 'a' }) })
const inStory = (m) => m.until("d.dice.scene === 'story' && d.dice.ready && d.chapterFull", '回到正文')
// 第三站是在真页面上走完的：正文停在这一章，骰子、支线都在眼前。重进的人会直接到下一章的封面，那是另一个状态
const atThree = (s) => walked(s, AFTER - 1)
const three = async (m, more) => { await enter(m); await inStory(m); await m.stop(); if (more) { more(m.srv); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(900) } }
const midDone = (s) => rolled(s, 'mid', MID)
const webMid = async (w) => { await w.go('mid', MID); await w.adv(2600) }
const webSide = async (w) => { await w.go('side'); await w.adv(2600) }
const cast = async (w, ms) => { await w.until("DICE.cur && DICE.cur.st === 'wait'", '能掷'); await w.ev(() => DICE.cur.cast()); await w.adv(ms) }

const UP = [195, 610, 195, 330]   // 手指从自己那颗往上推
const open1 = async (m) => { await enter(m); await m.until("d.dice.scene === 'open'", '开局'); await m.adv(2600, 48) }
const openMid = async (m) => { await m.scroll('.sd__die', 440); await m.adv(900); await m.tap('.sd__hit'); await m.until("d.dice.scene === 'duel'", '掷骰') }
// 最后一站也在真页面上走完
const atEight = (s) => { walked(s, AFTER); midDone(s); sided(s); s.stop(7) }
const eight = async (m) => { await enter(m); await m.adv(900); await m.ev(() => { const p = window.M7N.self; if (p.data.chapterGate.show) p.setData({ chapterGate: { show: false } }) }); await inStory(m); await m.stop(); await m.adv(600) }
const openEnd = async (m) => { await m.scroll('.sd-end', 420); await m.adv(1200); await m.ev(() => 0); await m.until("d.dice.scene === 'duel' || document.querySelector('#phone .sd__hit--end')", '结尾那颗'); if ((await m.now()).scene !== 'duel') await m.tap('.sd__hit--end'); await m.until("d.dice.scene === 'duel'", '掷骰') }
/** 结局正文讲完，往下到最后一屏 */
const toLast = async (m, n) => { await eight(m); await openEnd(m); await m.adv(2600); m.srv.dice(n, 2); await m.drag(UP, 240); await m.until("M.part('run-duel') && M.part('run-duel').data.ask || d.dice.scene === 'read' || d.dice.scene === 'ending'", '掷出来'); if ((await m.now()).scene === 'duel') await m.tap('.dz__quit'); await m.until("d.dice.scene === 'read' || d.dice.scene === 'ending'", '结局'); await m.adv(1600)
  const last = "M.part('story-ending') && M.part('story-ending').data.at === 'last'"; if (m.srv.run().ending.replace) return   // 没掷过：整段换掉，直接到最后一屏
  await m.until("d.dice.scene === 'read' && d.chapter.ending", '原来的结局'); await m.adv(1600); await m.ev(() => window.M7N.self.onStoryDone()); await m.until(last, '最后一屏') }

module.exports = {
  开局等着掷: {
    async mini(m) { await enter(m); await m.until("d.dice.scene === 'open'", '开局'); await m.adv(5200, 48) },
    async web(w) { await w.go('start'); await w.adv(5200) },
  },
  开局掷出来: {
    prep: (s) => s.dice(START),
    async mini(m) { await open1(m); await m.drag(UP, 240); await m.adv(4200, 32) },
    async web(w) { await w.go('start', START); await cast(w, 4200) },
  },
  领线索: {
    prep: (s) => s.dice(START),
    async mini(m) { await open1(m); await m.drag(UP, 240); await m.until("M.part('run-open') && M.part('run-open').data.btn", '收下的按钮'); await m.adv(900) },
    async web(w) { await w.go('start', START); await cast(w, 600); await w.until("document.querySelector('#ph .dz__clue')", '收下的按钮'); await w.adv(900) },
  },
  分点: {
    prep: (s) => s.dice(START),
    async mini(m) { await open1(m); await m.drag(UP, 240); await m.until("M.part('run-open') && M.part('run-open').data.btn", '收下的按钮'); await m.adv(400); await m.tap('.ro__btn'); await m.until("M.part('run-points') && M.part('run-points').data.ready", '分好的点'); await m.adv(1200) },
    async web(w) { await w.go('start', START); await cast(w, 600); await w.until("document.querySelector('#ph .dz__clue')", '收下的按钮'); await w.adv(400); await w.ev(() => [...document.querySelectorAll('#ph button')].find((b) => b.textContent === '收进背包').click()); await w.adv(5200) },
  },
  读正文带角落宠物: {
    prep: atThree,
    async mini(m) { await three(m); await m.scroll('.sd__die', 640); await m.adv(3600) },
    async web(w) { await webMid(w); await w.scroll('.dz-dot', 640); await w.adv(3600) },
  },
  路上骰子等着掷: {
    prep: atThree,
    async mini(m) { await three(m); await openMid(m); await m.adv(4600) },
    async web(w) { await webMid(w); await w.tap('.dz-dot'); await w.adv(4600) },
  },
  掷骰整屏: {
    prep: atThree,
    async mini(m) { await three(m); await openMid(m); await m.adv(2600); m.srv.dice(MID); await m.drag(UP, 240); await m.adv(4200) },
    async web(w) { await webMid(w); await w.tap('.dz-dot'); await cast(w, 4200) },
  },
  掷完回正文: {
    prep: atThree,
    async mini(m) { await three(m); await openMid(m); await m.adv(2600); m.srv.dice(MID); await m.drag(UP, 240); await m.until("d.dice.scene === 'story'", '回正文'); await m.adv(2600) },
    async web(w) { await webMid(w); await w.tap('.dz-dot'); await cast(w, 4200); await w.until('S.run.mid', '回正文'); await w.adv(3200) },
  },
  支线入口: {
    prep: atThree,
    async mini(m) { await three(m, midDone); await m.scroll('.sd__go', 440); await m.adv(1600) },
    web: webSide,
  },
  支线题开着: {
    prep: atThree,
    async mini(m) { await three(m, midDone); await m.scroll('.sd__go', 440); await m.adv(900); await m.tap('.sd__go'); await m.until("d.dice.scene === 'quiz'", '题打开'); await m.adv(4200) },
    async web(w) { await webSide(w); await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.adv(3000) },
  },
  支线做完: {
    prep: atThree,
    async mini(m) { await three(m, (s) => { midDone(s); sided(s) }); await m.scroll('.dice-side', 400); await m.adv(2400) },
    async web(w) { await webSide(w); await w.tap('.nx[data-i="-1"]'); await w.until("JN.X() && JN.X().ph === 'play'", '题打开'); await w.ev(() => { QUIZ.play(true) }); await w.until("JN.X() && JN.X().ph === 'read'", '写完', 40000); await w.adv(1500); await w.tap('.jn button:text-is("继续")'); await w.until('S.run.side === 1', '收题'); await w.adv(2600); await w.scroll('.nx[data-i="-1"]', 400); await w.adv(1200) },
  },
  结尾骰子: {
    prep: atEight,
    async mini(m) { await eight(m); await openEnd(m); await m.adv(4600) },
    async web(w) { await w.go('end', END); await w.adv(5200) },
  },
  结局: {
    prep: atEight,
    async mini(m) { await eight(m); await openEnd(m); await m.adv(2600); m.srv.dice(END); await m.drag(UP, 240); await m.until("M.part('story-ending') && M.part('story-ending').data.at === 'solo'", '写过的那句单独一屏'); await m.adv(1300, 32) },   // 只停一秒半，写完那一刻拍
    async web(w) { await w.go('end', END); await cast(w, 4200); await w.until('S.inEnding && S.run.end', '结局'); await w.adv(5200) },
  },
  纪念卡正面: {
    prep: atEight,
    async mini(m) { await toLast(m, END); await m.adv(4200); await m.tap('.se__take'); await m.until("d.dice.scene === 'card'", '纪念卡'); await m.adv(4200) },
    async web(w) { await w.go('fin'); await w.adv(5200) },
  },
  宠物模式: {
    prep(s) { walked(s, 1) },
    async mini(m) { await enter(m); await inStory(m); await m.adv(1200); await m.ev(() => window.M7N.stage().tell('pet-open')); await m.until("d.dice.scene === 'pet'", '宠物模式'); await m.adv(3200) },
    async web(w) { await w.go('mid', MID); await w.adv(2000); await w.tap('.pt__hit'); await w.adv(3200) },
  },
  结局最后一屏: {
    prep: atEight,
    async mini(m) { await toLast(m, END); await m.adv(3000) },
    async web(w) { await w.go('end', END); await cast(w, 4200); await w.until('S.inEnding && S.run.end', '结局'); await w.adv(2000); await w.scroll('.ec-last', 260); await w.adv(2600) },
  },
  没掷的骰子跟到后面的章: {
    prep: (s) => walked(s, AFTER),
    async mini(m) { await enter(m); await m.until("d.chapterGate && d.chapterGate.show || d.dice.scene === 'story'", '下一章'); await m.adv(1200); await m.ev(() => { const p = window.M7N.self; if (p.data.chapterGate.show) p.setData({ chapterGate: { show: false } }) }); await inStory(m); await m.adv(1200); await m.scroll('.sd__die', 440); await m.adv(1600) },
  },
  没掷过的结局整段换掉: {
    prep: atEight,
    async mini(m) { await toLast(m, LOSE); await m.adv(3000) },
    async web(w) { await w.go('end', LOSE); await cast(w, 4200); await w.until("DICE.cur && DICE.cur.st === 'ask'", '问要不要再掷'); await w.adv(600); await w.ev(() => [...document.querySelectorAll('#ph button')].find((b) => b.textContent.includes('认了')).click()); await w.until('S.inEnding && S.run.end', '结局', 30000); await w.adv(2000); await w.scroll('.ec-last', 260); await w.adv(2600) },
  },
}
