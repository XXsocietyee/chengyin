// 并排图：左网页原型，右小程序真的 pages/play。章底四套主题、换章三帧、还差一站点结局。
// 用法：node shoot.js --tool <origin/dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n [--state 章底] [--look stardust] --out 目录    运行环境、拼图都是 M7-n 的，这里只给状态
'use strict'
const path = require('node:path'), fs = require('node:fs'), Module = require('node:module'), X = path.join(__dirname, '../../..')
const at = process.argv.indexOf('--tool'); if (at < 0) throw new Error('要给 --tool'); const TOOL = path.resolve(process.argv.splice(at, 2)[1]); process.argv.push('--root', X)

const LAST = 3   // 样例第一章走完的那一站（骰子也长在它后面）
const opened = (s) => { s.dice(15); s.op('start', { pet: 'peng' }); if (!s.run().start.final) s.op('accept', { at: 'start' }); s.op('points', s.run().suggest) }
const prep = (n) => (s) => { opened(s); s.stop(n - 1) }
const rolled = async (m) => { m.srv.dice(14); m.srv.op('roll', { at: 'mid' }); if (!m.srv.run().mid.final) m.srv.op('accept', { at: 'mid' }); await m.ev(() => window.M7N.stage().tell('stopped')); await m.adv(900) }
const enter = async (m) => { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go'); await m.until("d.dice.scene === 'story' && d.chapterFull", '正文'); await m.adv(600); await m.ev(() => { const p = window.M7N.self; if (p.data.chapterGate.show) p.setData({ chapterGate: { show: false } }) }); await m.stop() }
/** 滑到底：分几下滑，露出来的跟着手指走 */
const down = (m) => m.ev(async () => { const r = document.querySelector('#phone .chfull__scroll'); for (let i = 0; i < 60; i += 1) { const a = r.scrollTop; r.scrollTop += 160; await window.M7N.vt.adv(48, 16); if (r.scrollTop === a) return } })
const hold = (on) => (m) => m.ev((v) => { window.M7N.self._wayGo0 = window.M7N.self._wayGo0 || window.M7N.self._wayGo; window.M7N.self._wayGo = v ? function (f) { window.M7N.from = f } : window.M7N.self._wayGo0 }, on)
const web1 = async (w) => { await w.go('mid', 14); await w.adv(2000); await w.ev(() => { S.stops.forEach((s) => { if (s.ci === S.ci) s.done = true }); S.run.mid = { n: 14, total: 18, ok: true, need: 16 }; openChapter() }); await w.adv(1500) }
const webDown = (w, stay) => w.ev(async (keep) => { const r = document.querySelector('#ph .rd'); if (keep) { window.__lv = leaveChapter; leaveChapter = () => {} } for (let i = 0; i < 80; i += 1) { const a = r.scrollTop; r.dispatchEvent(new Event('touchmove')); r.scrollTop += 160; await window.__vt.adv(48, 16); if (r.scrollTop === a) return } }, stay)
const frame = (ms) => ({ prep: prep(LAST),
  async mini(m) { await enter(m); await rolled(m); await hold(true)(m); await down(m); await m.until('M.from', '停稳'); await hold(false)(m); await m.ev(() => { const M = window.M7N; M.self._wayGo(M.from) }); await m.until('d.dice.fly && d.dice.fly.fly.to', '起飞'); await m.adv(ms, 16) },
  async web(w) { await web1(w); await webDown(w, true); await w.adv(400); await w.ev(() => { leaveChapter = window.__lv; leaveChapter() }); await w.adv(ms, 16) } })
const STATES = {
  章底: { prep: prep(LAST), async mini(m) { await enter(m); await rolled(m); await hold(true)(m); await down(m); await m.adv(600) }, async web(w) { await web1(w); await webDown(w, true); await w.adv(600) } },
  换章一: frame(16), 换章二: frame(380), 换章三: frame(900),
  还差一站: {   // 第八站不在正文里：讲到底了，它还没走
    prep(s) { opened(s); s.stop(3); s.dice(14); s.op('roll', { at: 'mid' }); if (!s.run().mid.final) s.op('accept', { at: 'mid' }); s.stop(6); const old = s.answer.bind(s); s.answer = (r) => { const x = old(r); if (r.url === '/api/play/nodes') { const c = x.data.chapters[2], i = c.blocks.findIndex((b) => b.nodeId === 9008); if (i >= 0) c.blocks = c.blocks.slice(0, i) } return x } },
    async mini(m) {   // 截图环境没有页栈，轻提示退回了 wx.showToast：转给页面自己那个组件画
      await enter(m); await m.until('d.dice.end && d.dice.end.early', '结尾那颗'); await m.ev(() => { window.M7N.R.fake.showToast = (o) => window.M7N.self.selectComponent('#cy-toast').show(o) }); await down(m); await m.adv(900); await m.tap('.sd__hit--end'); await m.adv(400) },
    async web(w) { await w.go('end', 18); await w.adv(200); await w.ev(() => { S.stops.filter((s) => s.ci === S.ci).pop().done = false }); await webDown(w, false); await w.adv(500) } },
}
const put = (file, exports) => { const m = new Module(file); m.filename = file; m.loaded = true; m.exports = exports; require.cache[file] = m }
put(path.join(TOOL, 'states.js'), STATES)
require(path.join(TOOL, 'shoot.js'))
