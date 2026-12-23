'use strict'
const { ok, un, miss } = require('../lib/ctx'), { phone } = require('../lib/env')
exports.meta = { id: 8, area: ['haptic'], title: '震动', basis: '接口第 8 节名字表；RULES 第 3 节「震动只走 feel 事件」' }
const NAMES = exports.NAMES = 'grab shake bounce slam crit luck tick leap win lose loss gain last right burn hit kick heal press drag big close stomp clue crack wall'.split(' ')
exports.run = async ctx => {
  const o = [], bad = []; for (const f of ctx.keys()) if (/components\/run-(die|duel|open|points|win|ball|feel)\/(?!test|stub|demo)/.test(f) && f.endsWith('.js')) { const s = ctx.files[f]; for (const m of s.matchAll(/(?:triggerEvent\(\s*['"]feel['"]\s*,\s*\{\s*name\s*:\s*|\bfeel\(\s*)['"]([\w-]+)['"]/g)) if (!NAMES.includes(m[1])) bad.push(f.split('/').slice(3).join('/') + ' 用了 ' + m[1]); if (/wx\s*\.\s*vibrate/.test(s)) bad.push(f.split('/').slice(3).join('/') + ' 自己调了 wx.vibrate') }
  o.push(ok('组件发出的名字都在表里、不自己震', !bad.length, bad.slice(0, 4).join('；') || '静态查过'))
  if (!ctx.has('haptic')) return o.concat(miss('每个名字都在、关掉零调用', 'core/haptic.js'))
  const host = phone(ctx.files), E = host.loader.load(ctx.P + 'core/haptic.js'), fn = ['play', 'fire', 'feel', 'buzz', 'haptic', 'run', 'default'].map(k => E[k]).find(f => typeof f === 'function') || (typeof E === 'function' ? E : null)
  if (!fn) return o.concat(un('每个名字都在、关掉零调用', '导出里没有 play / fire / feel / buzz'))
  const quiet = []; for (const n of NAMES) { const b = host.book.vibrate; await fn(n); await host.clock.run(1500); if (host.book.vibrate === b) quiet.push(n) } o.push(ok('第 8 节每个名字都会震', !quiet.length, quiet.length ? '没震：' + quiet.join(' ') : NAMES.length + ' 个名字都震了'))
  const off = E.setEnabled ? () => E.setEnabled(false) : E.enable ? () => E.enable(false) : E.setOn ? () => E.setOn(false) : E.off || (E.mute && (() => E.mute(true))); if (!off) return o.concat(un('关掉后零调用', '导出里没有 setEnabled / enable / setOn / off / mute')); fn('crit'); off(); const b = host.book.vibrate; for (const n of NAMES) fn(n); await host.clock.run(3000); return o.concat(ok('关掉后零调用（正在震的也停）', host.book.vibrate === b, `关掉以后又震 ${host.book.vibrate - b} 次`))
}
