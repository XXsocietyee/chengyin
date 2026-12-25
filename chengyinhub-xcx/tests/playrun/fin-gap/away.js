'use strict'
// 最后一掷收场到那句话写完，中间切后台 5 秒再回来：接着刚才那一笔往下写，不跳、不重放、不黑。五个时刻、四套。真的页面、总控、流程
const test = require('node:test'), assert = require('node:assert/strict'), { open, toEnd } = require('./road.js')
const ms = (n) => new Promise((r) => setTimeout(r, n)), AWAY = 5000
/** 什么时候切走。c 总控，e 结局那个组件 */
const WHEN = {
  刚定下来接哪一屏: (c) => c._s.tale === 'ink' && !c._s.bare,
  大骰子的画布刚还: (c, e) => (c._s.bare || c._s.scene === 'ending') && !!e,   // 还掉就挂上结局那一屏；机器卡过头时和换屏并成一拍，认刚挂上的那一刻
  写到一半: (c, e) => !!e && e._flow.ink(Date.now()) >= 0.45,
  写完停着: (c, e) => !!e && e._flow.ink(Date.now()) >= 1 && e._flow.s.at === 'solo',
  正往下一屏走: (c, e) => !!e && e._flow.s.at === 'gone' && !e._flow.s.ready,
}
module.exports = (style) => test(style + ' 五个时刻切走 5 秒再回来', async (t) => {
  for (const [name, now] of Object.entries(WHEN)) {
    const w = await open({ rolls: [15, 19, 18], look: { style, palette: 'DEFAULT' }, ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } })
    try {
      w.page._playOwner = w.page._playMember(); await toEnd(w); const c = w.stage.c, kid = () => c.kids['story-ending']; let made = 0, was = null, eye = () => {}; const count = () => { const e = kid(); if (e && e !== was) { was = e; made += 1; const step = e._run; e._run = function (x) { const r = step.call(e, x); Promise.resolve().then(() => eye()); return r } } }
      await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1)
      /* 总控每办完一件事就看一眼，到时候了当场切走：钟快十倍，隔一会儿看一眼会错过「画布刚还」那一下 */
      const go = c._go, snap = {}; let gone = false
      const look = () => { count(); const e = kid() && kid()._flow ? kid() : null; if (gone || !now(c, e)) return; gone = true; const t0 = Date.now(); Object.assign(snap, { e, ink: e ? e._flow.ink(t0) : -1, left: e ? e._flow.due() - t0 : 0 }); w.hide() }
      eye = look   // 结局那个组件自己每走一步也看
      c._go = function (x) { const r = go.call(c, x); if (!gone) Promise.resolve().then(look); return r }
      const from = Date.now(); void w.tap('run-duel'); while (!gone) { if (Date.now() - from > 90000) throw new Error('等不到：' + name); await new Promise(setImmediate); look() }
      const e0 = snap.e, ink0 = snap.ink, left0 = snap.left
      await ms(AWAY); if (name !== '正往下一屏走') assert.ok(!kid() || kid()._flow.s.at === 'solo', name + '：在后台自己走了'); w.show(); count()
      if (name === '正往下一屏走') { await w.until(() => { count(); return w.scene === 'read' }, name + ' 接着往下', 3000); assert.equal(made, 1, name + ' 重放了'); assert.ok(w.page.data.chapter.ending || !w.page.data.dice.on || w.page.data.dice.veil || w.page._diceWait(), '露了旧正文'); continue }
      if (!kid()) await w.until(() => { count(); return !!kid() }, name + ' 回来接上', 800)
      const e = kid(), t1 = Date.now(), ink1 = e._flow.ink(t1); assert.equal(e._flow.s.at, 'solo', name + ' 跳了'); assert.equal(e.data.on, true, name + ' 黑了')
      if (e0 && ink0 >= 0) { assert.ok(ink1 >= ink0 - 0.001 && ink1 <= ink0 + 0.12, `${name}：切走时写到 ${ink0.toFixed(2)}，回来是 ${ink1.toFixed(2)}`); assert.ok(Math.abs(e._flow.due() - t1 - left0) < 250, `${name}：还该停 ${Math.round(left0)}，回来剩 ${Math.round(e._flow.due() - t1)}`) } else assert.ok(ink1 < 0.12, name + '：没人看的时候写了 ' + ink1)
      await w.until(() => { count(); return e._flow && e._flow.ink(Date.now()) >= 0.99 || w.scene === 'read' }, '写完', 6000); assert.equal(made, 1, name + ' 重放了'); assert.equal(e._flow.s.at, 'solo', name + ' 没写完就走了')
      await w.until(() => w.scene === 'read', '接着往下', 6000); assert.equal(made, 1)
    } finally { w.close() }
  }
})
