'use strict'
// 开了掷骰的主题，屏上露没露老块。不另写一份显示条件：真的 index.wxml（连它 include 的）照页面此刻的数据排一遍，看老块在不在。
// 每次 setData 都看一眼：小程序里一次 setData 就可能画一格，两次之间那一格也算。
const path = require('node:path'), draw = require('../story-page/film-draw.js')
// 老块 → 认它的类名或标签。盖在它上面的另有一层时（加载中 200 层），底下的不算露
const OLD = {
  加载中: (t, c) => c('play-loading'), 地图态: (t, c) => c('dlist') || c('navtop') || c('rail') || t === 'cy-map-address-search', 站点卡: (t, c) => c('sheet--game') || c('sheet--story') || c('mask--story'),
  出发页: (t, c) => c('st-intro'), 开机: (t, c) => c('st-boot'), 初始状态: (t, c) => c('st-stats'), 等待放行: (t, c) => c('chhold'), 集合屏: (t, c) => c('leadgather'), 老选单: (t, c, a) => t === 'cy-option-sheet' && a.show === true,
  老任务页: (t, c) => c('gp2'), 通关面板: (t, c) => c('finsheet') || c('finmask'), 本局完成: (t, c) => c('pv-ending'), 城市故事: (t, c) => c('ending'), 徽章整屏: (t, c) => c('woo'), 掉落卡: (t, c) => c('rdrop'), 彩带: (t, c) => c('couponburst'),
  老横条: (t, c, a) => c('play-timebar') && !/background: ?none/.test(a.css), 整页空态: (t, c) => c('play-empty'), 开始弹窗: (t, c) => c('ks') || c('lk-popwrap'), 老玩法卡: (t, c) => c('chfull__kitcard') || c('chfull__camcard'),
  老彩片: (t, c, a) => t === 'cy-celebrate' && !!a['event-key'], 去起点: (t, c, a) => a.catchtap === 'onGoStartNav' && !a.hid, 空位自带卡: (t, c, a) => /^onSeat(Go|Nav)$/.test(a.catchtap || '') && !a.hid, 老玩法面板: (t, c, a) => /^cy-playkit$/.test(t) && a.show === true && !!a.kit, 玩法准备面板: (t, c, a) => t === 'cy-advanced-game' && a.show === true && !a['hide-panel'],
  老翻卡: (t, c, a) => t === 'cy-fragment' && a.show === true, 勋章屏: (t, c, a) => t === 'cy-medal-screen' && a.show === true, 老检定: (t, c, a) => t === 'cy-playkit-journey-check' && a.show === true,
}

const calc = new Map(), run = (e, d) => { let f = calc.get(e); if (!f) { f = new Function('d', 'with(d){return (' + e + ')}'); calc.set(e, f) } try { return f(d) } catch (x) { return undefined } }   // 空值的字段小程序不报错
const val = (s, d) => { if (s == null) return true; const one = /^\{\{((?:(?!\}\})[\s\S])*)\}\}$/.exec(s); return one ? run(one[1], d) : s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = run(e, d); return v == null ? '' : v }) }
const scope = (d) => new Proxy(d, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : globalThis[k]) })
function walk(list, d, L, see, hid) {
  let hit = false
  for (const n of list) {
    const a = n.attrs; if (!n.tag || n.tag === 'wxs' || n.tag === 'template') continue
    if ('wx:if' in a && !a['wx:for']) { hit = !!val(a['wx:if'], d); if (!hit) continue } else if ('wx:elif' in a) { if (hit) continue; hit = !!val(a['wx:elif'], d); if (!hit) continue } else if ('wx:else' in a) { if (hit) continue; hit = true }
    const one = (e) => {
      if (n.tag === 'include') { const f = path.join(L.dir, a.src), I = draw.load(f); walk(I.tree, scope(Object.assign(Object.create(e), I.mods)), I, see, hid); return }
      const at = {}; ['class', 'show', 'kit', 'hide-panel', 'catchtap', 'event-key', 'hold', 'drop'].forEach((k) => { if (k in a) at[k] = val(a[k], e) })
      at.css = String(val(a.style || '', e)); at.hid = hid || /visibility: ?hidden/.test(String(val(a.style || '', e))) || a.class && /^chfull |chfull__stage/.test(a.class) && !!d.order && d.order !== 'read' && !(d.chapterGate.show && d.chapterGate.under)
      see(n.tag, at); walk(n.kids, e, L, see, at.hid)
    }
    if (a['wx:for']) { const l = val(a['wx:for'], d), item = a['wx:for-item'] || 'item', index = a['wx:for-index'] || 'index'; (Array.isArray(l) ? l : []).forEach((v, i) => { const e = scope(Object.assign(Object.create(d), { [item]: v, [index]: i })); if (!('wx:if' in a) || val(a['wx:if'], e)) one(e) }) } else one(d)
  }
}
/** 屏上每个标签的类名，挨个给 f */
function walkAll(data, f, g) { const L = draw.load(draw.PLAY); walk(L.tree, scope(Object.assign(Object.create(data), L.mods)), L, (tag, at) => { f(String(at.class || '').split(/\s+/)); if (g) g(tag, at) }) }
/** 屏上有哪几块老的 */
function old(data) {
  const L = draw.load(draw.PLAY), out = new Set()
  walk(L.tree, scope(Object.assign(Object.create(data), L.mods)), L, (tag, at) => { const cls = String(at.class || '').split(/\s+/), c = (x) => cls.includes(x); Object.keys(OLD).forEach((k) => { if (OLD[k](tag, c, at)) out.add(k) }) })
  if (data.enterIn && data.enterIn.on) return []   // 从票夹演着进来那一层 890，盖住全部
  if (out.has('加载中')) return ['加载中']
  return [...out]
}
/** 记下每次写数据以后露着什么。rows = [[毫秒, 走到哪, 老块…]]，变了才记 */
function watch(page) {
  const rows = [], raw = page.setData, t0 = Date.now()
  page.setData = function (p, cb) { raw.call(page, p, () => { const d = page.data, now = old(d), was = rows[rows.length - 1], s = [d.order || '', d.dice.on ? d.dice.scene : '没开', now.join('、')]; if (!was || was[2] !== s[1] || was[3] !== s[2] || was[1] !== s[0]) rows.push([Math.round(Date.now() - t0), ...s]); if (cb) cb() }) }
  return rows
}
module.exports = { old, watch, walkAll, OLD }
