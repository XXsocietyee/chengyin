'use strict'
// 真故事页里打开背包、线索、证据卡。两边摆成同一份：走完三站（带前两张照片），三站都一次答对，有东西。做法同 m7-aa/states.js。
const fs = require('node:fs'), path = require('node:path')
const { opened, enter, gate, inStory } = require('../m7-aa/states.js').kit
const SENT = [['image', { optionId: 'c' }], ['spell', { text: '渡口' }], ['order', { order: ['a', 'b', 'c', 'd'] }], ['match', { pairs: [['a', '1']] }], ['sorting', { placement: { a: 'x', b: 'y', c: 'z', d: 'x' } }], ['choice', { optionId: 'c' }]]
const SAID = ['圈对了 · 第 3 张', '渡口', '末班船', '全部连上', '分清 4 条', '她以为带子没送到']   // 网页每一站自己记的那句
const PICS = ['counter', 'postcard', 'radio', 'tape-a']
/** 玩家拍的照片拿原型那几张顶着 */
const photos = (m) => m.page.route('https://shot.test/*', (r) => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(path.join(path.resolve(process.argv[process.argv.indexOf('--proto') + 1]), 'run/site/assets/sample', path.basename(r.request().url()))) }))
const CFG = { 0: { qa: { options: ['a', 'b', 'c', 'd'].map((id) => ({ id, imageUrl: 'x' })) } }, 5: { qa: { options: [{ id: 'c', text: SAID[5] }] } } }
/** 走完 n 站，都一次答对；头 shots 站拍过照片 */
const ready = (n, shots, more) => (s) => {
  opened(s)
  for (let i = 1; i <= n; i += 1) { s.call('GET', '/dev/stop', { stop: i, kind: SENT[i - 1][0], clean: 1, payload: JSON.stringify(SENT[i - 1][1]) }); s.done.add(i) }
  const old = s.answer.bind(s); s.answer = (r) => { const a = old(r)
    if (r.url === '/api/play/nodes') a.data.nodes.forEach((x, i) => { if (CFG[i]) x.advancedConfigJson = JSON.stringify(Object.assign({ enabled: true }, CFG[i])); if (i < shots) x.picUrl = 'https://shot.test/' + PICS[i] + '.jpg' })
    if (r.url.includes('/check/run/') && a && a.data && a.data.words) a.data.words.forEach((x) => { x.text = SAID[2] })   // 假服务器给的词是「灯」，换成这条故事里的
    return a }
  if (more) more(s)
}
const page = async (m) => { await photos(m); await enter(m); await m.adv(600); await gate(m); await inStory(m); await m.adv(3000); if (m.locate) await m.locate() }
const bag = async (m, tab) => { await page(m); await m.tap('.ptb-bag'); await m.adv(1500); if (tab) { await m.tap('.pb-tab[aria-label="' + tab + '"]'); await m.adv(900) } }
/** 右上「更多」里那一行 */
const more = async (m, label) => { await page(m); await m.tap('[aria-label="游玩工具"]'); await m.adv(1200); await m.ev((l) => document.querySelector('#phone .drow[aria-label^="' + l + '"]').scrollIntoView({ block: 'center' }), label); await m.adv(200); await m.tap('.drow[aria-label^="' + label + '"]'); await m.adv(1500) }
const web = (o) => async (w, still) => {
  await w.go('mid', 14); await w.adv(1500)
  const stat = o.stat
  await w.ev(([v, said, pics]) => {
    S.stops.forEach((s, i) => { s.done = i < v.done; s.shown = s.done; if (s.done) s.result = said[i] }); S.si = v.done; S.ci = S.stops[Math.min(v.done, S.stops.length - 1)].ci; S.stamps = S.stops.map((_, i) => i).filter((i) => i < v.done); S.trace = v.done
    const s = ST(); [s.hp, s.sta, s.luck] = v.stat; s.items = ['cake', 'charm', 'ticket', 'plaster', 'tea', 'cake'].slice(0, v.done).map((id, i) => ({ id, from: S.stops[i].n.name.slice(0, 8) })); s.pending = []
    S.photos = pics.slice(0, v.shots).map((src, i) => ({ src, name: S.stops[i].n.name })); S.clues = v.clue === false ? [] : [{ id: 'peng', t: RUN.R().clue, who: '阿蓬', av: '蓬', time: '线索' }]; openChapter()
  }, [Object.assign({}, o, { stat }), SAID, PICS.map((n) => 'assets/sample/' + n + '.jpg')]); await w.adv(3000); if (still) return
  if (/list|photos/.test(o.open)) { await w.ev((v) => { document.querySelector('#ph .cb[aria-label="工具"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); document.dispatchEvent(new PointerEvent('pointerup')); if (v.open === 'list') cluesList(); else evidence() }, o); await w.adv(1500) } else { await w.tap('.cb[aria-label="背包"]'); await w.adv(1500); if (o.open !== 'items') { await w.tap('.bag2__tab[data-k="' + o.open + '"]'); await w.adv(900) } }   // 真的按下去开：横条、内容怎么清出来都跟按下的那一下走
}
const STAT = (n) => [4, 7 - n, 5]   // 小程序那边由假服务器算，这里照抄：分点 4、7、4，一站扣一点体力，答对加幸运（满 5）
module.exports = {
  背包物品: { prep: ready(3, 2),
    async mini(m, still) { if (still) return page(m); await bag(m); await m.snap('物品'); await m.tap('.pb-slot.has'); await m.adv(900); await m.snap('点开一件') },
    async web(w, still) { await web({ done: 3, shots: 2, stat: STAT(3), open: 'items' })(w, still); if (still) return; await w.snap('物品'); await w.tap('.bag2__slot.has'); await w.adv(900); await w.snap('点开一件') } },
  背包线索任务: { prep: ready(4, 2),
    async mini(m) { await bag(m, '线索'); await m.snap('线索'); await m.tap('.pb-tab[aria-label="任务"]'); await m.adv(900); await m.snap('任务') },
    async web(w) { await web({ done: 4, shots: 2, stat: STAT(4), open: 'clues' })(w); await w.snap('线索'); await w.tap('.bag2__tab[data-k="tasks"]'); await w.adv(900); await w.snap('任务') } },
  本局线索: { prep: ready(3, 2), mini: (m) => more(m, '本局线索'), web: web({ done: 3, shots: 2, stat: STAT(3), open: 'list' }) },
  证据卡: { prep: ready(4, 4), mini: (m) => more(m, '证据卡'), web: web({ done: 4, shots: 4, stat: STAT(4), open: 'photos' }) },
  证据卡空: { prep: ready(1, 0), mini: (m) => more(m, '证据卡'), web: web({ done: 1, shots: 0, stat: STAT(1), open: 'photos' }) },
}
