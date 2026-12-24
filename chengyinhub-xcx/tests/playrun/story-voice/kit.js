'use strict'
// 真的故事页（m7-aa/kit.js）加上声音和念头：服务器按当时的生命、幸运挑句子，认领念头、走够步都在这里假装。句子全是占位的。
const base = require('../m7-aa/kit.js'), { opening, open: start, sleep } = base
const SAY = { 规矩: '先敲门。', 窗外: '雨小了。', 心: '别回头。' }, LOW = '还剩一口气。'
const T = { key: 'door', name: '门后', desc: '有人来过。', need: 100 }
/** 第一章：正文 → 规矩、窗外、心 → 念头 → 第 1 站 … s 是服务器手里的东西 */
function body(s) {
  return (d) => {
    if (s.look) d.look = { style: s.look.toUpperCase() }
    const hp = s.hp == null ? 3 : s.hp, heart = hp === 1 ? { type: 'voice', key: 'v3b', who: '心', content: LOW, when: { op: 'LTE' } } : { type: 'voice', key: 'v3a', who: '心', content: SAY.心, when: { op: 'GT' } }
    const more = [{ type: 'voice', key: 'v1', who: '规矩', content: SAY.规矩 }, { type: 'voice', key: 'v2', who: '窗外', content: SAY.窗外 }].concat(s.none ? [] : heart, s.t === false ? [] : { type: 'thought', key: 'h1', thoughtKey: T.key })
    d.chapters[0].blocks.splice(1, 0, ...more)
    d.routeState.thoughts = s.thoughts || []; d.routeState.thoughtCount = 1
    if (s.after) s.after(d)
  }
}
function serve(s) {
  return (r) => {
    if (r.url !== '/api/play/journey/thought/sync') return false
    s.sync = (s.sync || []).concat(r.data)
    if (s.lost) { r.fail({ errMsg: 'request:fail' }); return true }
    if ((r.data.claim || []).includes(T.key) && !s.thoughts) s.thoughts = [Object.assign({ progress: 0, done: false }, T)]
    r.success({ code: 200, data: Object.assign({}, s.route, { thoughts: s.thoughts || [], thoughtCount: 1 }) }); return true
  }
}
async function open(s = {}, o = {}) {
  const w = await start(Object.assign({ body: (d) => { body(s)(d); s.route = d.routeState }, serve: serve(s), wx: (wx) => { wx.getSetting = (q) => q.success({ authSetting: { 'scope.werun': s.run !== undefined } }); wx.login = (q) => q.success({ code: 'c' }); wx.getWeRunData = (q) => (s.run ? q.success({ encryptedData: 'e', iv: 'i' }) : q.fail({ errMsg: 'fail' })) } }, o))
  w.s = s; w.pets = []; w.gains = []
  w.rows = () => w.page.data.chapterParas.filter((p) => p.v).map((p) => (p.kind === 'voice' ? p.v.who + '：' + p.v.text : p.v.done ? '想通了：' + p.v.name : p.v.name + '：' + p.v.text))
  w.row = (k) => w.page.data.chapterParas.find((p) => p.v && (p.v.k.includes(k) || p.v.who === k))
  w.hear = (k, lit) => w.page.onDiceAct({ detail: { type: 'heard', payload: { k: w.row(k).v.k, lit: !!lit, ms: 800 } } })
  w.again = async () => { w.page.openChapterFull(); await sleep(30) }
  const show = w.page._showGains; w.page._showGains = function (l) { w.gains.push(...l.map((x) => x.t + ' ' + x.s)); return show.call(this, l) }
  return w
}
const read = async (w) => { await opening(w); await w.until(() => w.page.data.chapterParas.some((p) => p.kind === 'voice'), '正文铺好'); await sleep(60) }
module.exports = Object.assign({}, base, { open, read, T, SAY, LOW })
