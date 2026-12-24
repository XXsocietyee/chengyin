'use strict'
// 停稳那一帧，两边同一个东西量同样的几样：离屏顶多远、宽、高、字色、底色、圆角、字距、字号。都换成 390 宽的 px。
const fs = require('node:fs'), path = require('node:path')
/** 名字：[网页选择器, 小程序选择器]。选择器后面的 @n 是第几个，:: 后面是伪元素 */
const PAIRS = {
  返回钮: ['.hud2__nav .cb, .tophd .cb', '.rd-back::before'], 面板: ['.sh', '.sh'], 面板纸: ['.sh::before', '.sh::before'], 小横条: ['.sh__g', '.sh__g'], 眉标: ['.sh__k', '.pb-k, .sh__k'], 关闭: ['.sh__x', '.pb-x, .sh__x'], 标题: ['.sh h2', '.sh__h2'],
  读数格: ['.sh .stats__c', '.pb-st'], 读数: ['.sh .stats__c b', '.pb-st__v'], 收藏标题: ['.stamprow__h b', '.pb-sr__t'], 收藏数: ['.stamprow__h span', '.pb-sr__c'], 收藏一枚: ['.stamprow__l > *', '.pb-sr__it'],
  邮票图: ['.stamp__pic', '.pst__pic'], 邮票名: ['.stamp__b, .pstamp b', '.pst__b'], 邮票脚: ['.stamp__ft, .stamp__f', '.pst__ft'], 星图盘: ['.tok__disc', '.tok__disc'], 星图名: ['.tok__n', '.tok__n'], 天气盘: ['.pin__b', '.pin__b'], 天气釉: ['.pin__en', '.pin__en'], 天气带: ['.pin__rb', '.pin__rb'], 车票: ['.tkt__c', '.tkt__c'], 车票名: ['.tkt__b, .tkt b', '.tkt__b'],
  进度: ['.gpill', '.theme-gpill'], 进度条: ['.gpill i', '.theme-gpill__i'], 数值线: ['.sh .stats__c i', '.pb-st__bar'], 数值芯: ['.sh .stats__c i::after', '.pb-st__fill'], 数值线2: ['.sh .stats__c i@1', '.pb-st__bar@1'], 米数: ['.nav__d', '.compass__dist'],
  页签条: ['.bag2__tabs', '.pb-tabs'], 选中块: ['.bag2__ind', '.pb-ind'], 选中字: ['.bag2__tab.on', '.pb-tab.on'], 没选中字: ['.bag2__tab:not(.on)', '.pb-tab:not(.on)'], 已用: ['.bag2__cap', '.pb-cap'], 格子: ['.bag2__slot', '.pb-slot'], 格子图: ['.bag2__slot .itile', '.pb-slot .pb-art, .pb-slot .pb-tile'], 格子名: ['.bag2__slot span:not(.itile)', '.pb-slot__n'], 末格: ['.bag2__slot@5', '.pb-slot@5'],
  详情图: ['.bag2__det .itile', '.pb-det__art, .pb-tile--l'], 详情名: ['.bag2__det > b', '.pb-det__b'], 三项: ['.bag2__kv div', '.pb-kv__c'], 丢弃: ['.sh .acts .sbtn2:not(.pri)', '.pb-sbtn:not(.pri)'], 使用: ['.sh .sbtn2.pri', '.pb-sbtn.pri, .ls-go--pri'], 返回背包: ['.bag2__back', '.pb-back'],
  线索卡: ['.bag2__clue', '.pb-clue'], 线索图: ['.bag2__clue img', '.pb-clue__img'], 线索字: ['.bag2__clue span', '.pb-clue .tb-name, .pb-clue .tb-clue-copy'], 线索卡3: ['.bag2__clue@2', '.pb-clue@2'], 任务1: ['.bag2__task', '.pb-task'], 任务2: ['.bag2__task@1', '.pb-task@1'], 任务3: ['.bag2__task@2', '.pb-task@2'], 任务圆: ['.bag2__task i', '.pb-task__i'], 任务名: ['.bag2__task b', '.pb-task .pb-row__b'], 任务句: ['.bag2__task span', '.pb-task .pb-row__s'],
  行: ['.sh .row', '.ls-row'], 行头: ['.sh .row__i', '.ls-i'], 行字: ['.sh .row__b b', '.ls-t'], 行小字: ['.sh .row__b small', '.ls-d'], 照片: ['.sh .slot', '.ls-slot'], 照片4: ['.sh .slot@3', '.ls-slot@3'], 照片图: ['.sh .slot img', '.ls-slot__img'], 空: ['.sh .sub', '.ls-sub'],
}
const inPage = ([root, list]) => {
  const host = document.querySelector(root), base = host.getBoundingClientRect(), k = base.width / host.offsetWidth, r1 = (n) => Math.round(n * 10) / 10, out = {}
  for (const [name, sel] of list) {
    const [s, n] = sel.split('@'), [css, pseudo] = s.split('::'), e = [...host.querySelectorAll(css)][+n || 0]; if (!e) continue
    const c = getComputedStyle(e, pseudo ? '::' + pseudo : null), b = e.getBoundingClientRect(); if (!b.width) continue
    out[name] = { 上: r1((b.top - base.top) / k), 左: r1((b.left - base.left) / k), 宽: r1(b.width / k), 高: r1(b.height / k), 字色: c.color, 底: c.backgroundColor, 底图: c.backgroundImage.replace(/url\("?([^")]{0,40})[^)]*\)/g, 'url($1…)').slice(0, 160), 圆角: c.borderTopLeftRadius, 字距: c.letterSpacing, 字号: c.fontSize, 粗: c.fontWeight, 行高: c.lineHeight, 字体: c.fontFamily.slice(0, 30), 影: c.boxShadow.slice(0, 200), 透: c.opacity, 剪: c.clipPath.slice(0, 40), 罩: (c.maskImage || c.webkitMaskImage || '').slice(0, 60) }
  }
  return out
}
/** 罗盘：网页这一站还有几米、指针朝哪（样例走完 n 站时原型自己算的）。小程序把下一站放在离玩家这么远、这个方位，两边就是同一个数 */
const WAY = { 1: [210, 39], 3: [140, 44], 4: [210, 48] }, ME = { latitude: 31.2, longitude: 121.4 }
const place = (s) => { const old = s.answer.bind(s); s.answer = (r) => { const a = old(r)
  if (r.url === '/api/play/nodes') a.data.nodes.forEach((x, i) => { const [m, deg] = (i === s.done.size && WAY[i]) || [900 + i * 90, 40 * i], q = deg * Math.PI / 180; x.latitude = ME.latitude + m * Math.cos(q) / 111194.93; x.longitude = ME.longitude + m * Math.sin(q) / 111194.93 / Math.cos(ME.latitude * Math.PI / 180) })
  return a } }
/** 手机报了一次位置：页面自己存位置、算米数和指针 */
const locate = (v) => async () => { await v.ev((me) => { const p = window.M7N.self; p._loc = Object.assign({ accuracy: 8 }, me); p._onFlowLocation(); p.setData({ storyDistText: p._distText(p.data.nextNode) }) }, ME); await v.adv(900) }
const DIAL = () => { const d = document.querySelector('#ph .compass'), t = document.querySelector('#ph .nav__d'), n = document.querySelector('#phone .flow-needle'), m = document.querySelector('#phone .compass__dist'); return d ? [t.textContent, Math.round((parseFloat(d.style.getPropertyValue('--a')) + 360) % 360)] : [m && m.textContent, n && n.style.transform] }
const one = (v, i, root) => ({ __proto__: v, n: 0, locate: i ? locate(v) : null, async snap(n) { this.n += 1; await v.snap(n); const got = await v.ev(inPage, [root, Object.entries(PAIRS).map(([k, s]) => [k, s[i]])]); got.罗盘 = await v.ev(DIAL); (v.got = v.got || {})[n] = got; SAVE(n, i, got) } })
/** 没自己拍的状态，停稳了拍一帧，用状态的名字 */
const go = (f, i, root, name) => async (v) => { const o = one(v, i, root); await f(o); if (!o.n && name !== '录像') await o.snap(name) }
let SAVE = () => {}
function wrap(states, out) {
  const file = path.join(path.resolve(out), '量.json'), look = process.argv[process.argv.indexOf('--look') + 1], all = {}; if (fs.existsSync(file)) Object.assign(all, JSON.parse(fs.readFileSync(file, 'utf8')))
  SAVE = (n, i, got) => { const a = all[look + ' ' + n] = all[look + ' ' + n] || {}; a[i ? '小程序' : '网页'] = got; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(all, null, 1)) }
  return Object.fromEntries(Object.entries(states).map(([k, s]) => [k, { prep: (x) => { s.prep(x); place(x) }, web: go(s.web, 0, '#ph', k), mini: go(s.mini, 1, '#phone', k) }]))
}
module.exports = { wrap, PAIRS }
