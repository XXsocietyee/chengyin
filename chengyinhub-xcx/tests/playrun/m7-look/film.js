'use strict'
// 录像：同一只手同一时刻，背包从拉起、换到线索、换到任务、换回物品、点开一件、返回、收下。左网页右小程序各录一份，时间都从 0 算。
// 由 shoot.js --film 目录 --state 录像 带起来；两边录完用 film-pack.js 拼。每一帧顺手量：暗幕多深、面板露出来的那块、内容清出来多少、页签滑到哪。做法照 m7-q/film.js。
const fs = require('node:fs'), path = require('node:path')
const STEP = 33, HOLD = 3   // 手指按住 3 帧（99 毫秒）再松
/** [第几帧按下, 名字, 网页, 小程序] */
const HAND = [[10, '拉起', '.cb[aria-label="背包"]', '.ptb-bag'], [60, '线索', '.bag2__tab[data-k="clues"]', '.pb-tab[aria-label="线索"]'], [100, '任务', '.bag2__tab[data-k="tasks"]', '.pb-tab[aria-label="任务"]'],
  [140, '物品', '.bag2__tab[data-k="items"]', '.pb-tab[aria-label="物品"]'], [180, '点开一件', '.bag2__slot.has', '.pb-slot.has'], [220, '返回', '.bag2__back', '.pb-back'], [260, '收下', '.sh__x', '.pb-x']], END = 290
const READ = (root) => {
  const host = document.querySelector(root), base = host.getBoundingClientRect(), k = base.width / host.offsetWidth, one = (s) => [...host.querySelectorAll(s)].filter((e) => e.offsetWidth).pop(), n = (v) => Math.round(v * 10) / 10
  const sh = one('.sh'), veil = sh && sh.closest('.shw'), ind = one('.bag2__ind, .pb-ind'), box = (e) => { const r = e.getBoundingClientRect(); return [n((r.left - base.left) / k), n((r.top - base.top) / k), n(r.width / k), n(r.height / k)] }
  if (!sh || getComputedStyle(sh).visibility === 'hidden') return { on: 0 }
  const c = getComputedStyle(sh), m = /inset\(([^)r]*)/.exec(c.clipPath), q = m ? m[1].trim().split(/\s+/).map(parseFloat) : [0], [t, r = t, b = t, l = r] = q, [x, y, w, h] = box(sh), in_ = one('.sh__b')
  const a = /[\d.]+(?=\)$)/.exec(getComputedStyle(veil).backgroundColor), s = in_ && getComputedStyle(in_)
  return { on: 1, veil: a ? +a[0] : 0, see: [n(x + l), n(y + t), n(w - l - r), n(h - t - b)], op: s ? +(+s.opacity).toFixed(2) : null, blur: s ? parseFloat((/blur\(([\d.]+)/.exec(s.filter) || [0, 0])[1]) : 0, ind: ind ? box(ind)[0] : null, bar: +getComputedStyle(one('.sh__g')).opacity }
}
const roll = (dir, x) => async () => {
  fs.mkdirSync(dir, { recursive: true }); const log = [], act = new Map(HAND.flatMap((h) => [[h[0], ['down', h]], [h[0] + HOLD, ['up', h]]]))
  for (let i = 0; i <= END; i += 1) { if (act.has(i)) await x[act.get(i)[0]](act.get(i)[1]); if (i) await x.adv(STEP); log.push(Object.assign({ t: i * STEP }, await x.read())); await x.png(path.join(dir, String(i).padStart(4, '0') + '.png')) }
  fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify(log).replace(/\{"t"/g, '\n{"t"'))
}
/** base = m7-bag 的「背包物品」：prep 摆好样例，open 走到背包还没拉起的那一刻 */
const state = (base, out, look) => ({ prep: base.prep,
  async mini(m) {
    await base.mini(m, true)
    await roll(path.join(out, look, 'mini'), { down: (h) => m.ev((s) => window.SHOT.live.step({ down: s }), h[3]), up: () => m.ev(() => window.SHOT.live.step({ up: 1 })), adv: (ms) => m.adv(ms, 11), read: () => m.ev(READ, '#phone'), png: async (f) => { await m.ev(() => window.SHOT.run(0)); await m.page.screenshot({ path: f }) } })()
  },
  async web(w) {
    await base.web(w, true)
    await w.page.addStyleTag({ content: '.qz-f,.side,.twb,.twp{display:none!important}html,body,.stage{padding:0!important;margin:0!important;overflow:hidden!important}.fitbox{--fit:1!important;position:fixed!important;left:0;top:0;margin:0!important}.fitbox::before{display:none!important}' }); await w.page.setViewportSize({ width: 390, height: 844 }); await w.adv(200)
    const box = await w.box(), at = async (s) => { const b = await w.page.locator('#ph ' + s).first().boundingBox({ timeout: 2000 }); return [b.x + b.width / 2, b.y + b.height / 2] }
    await roll(path.join(out, look, 'web'), { down: async (h) => { await w.page.mouse.move(...await at(h[2])); await w.page.mouse.down() }, up: () => w.page.mouse.up(), adv: (ms) => w.page.evaluate((n) => window.__vt.adv(n, 11), ms), read: () => w.ev(READ, '#ph'), png: (f) => w.page.screenshot({ path: f, clip: box }) })()
  } })
module.exports = { state, HAND, STEP, HOLD }
