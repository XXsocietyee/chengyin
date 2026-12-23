'use strict'
// 每个状态：prep 先在假服务器上走到这里，mini 在真页面上走（手指点真的按钮），web 让原型走到同一步。
const enter = async (m) => { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go') }
module.exports = {
  开局等着掷: {
    async mini(m) { await enter(m); await m.until("d.dice.scene === 'open'", '开局'); await m.adv(5200, 48) },
    async web(w) { await w.go('start'); await w.adv(5200) },
  },
}
