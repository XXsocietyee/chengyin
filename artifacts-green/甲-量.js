'use strict'
// 护照那一刻账上都有谁。SPEED=3 LIST=1 node artifacts-green/甲-量.js stardust still 0：外观、走法（said 写过话 mute 没写过 still 减弱动态）、画布再晚还几毫秒、走几趟
// 台子的钟缺省快十倍，机器一慢路线图就备不完，数会偏小；SPEED=3 才量得到最高的那一刻
const R = require('node:path').join(__dirname, '../chengyinhub-xcx/tests/playrun') + '/', [,, style, way, late, times] = process.argv
const M = require('node:module'), cp = M.prototype._compile; M.prototype._compile = function (src, f) { if (process.env.SPEED && /story-page\/mount\.js$/.test(f)) src = src.replace('const SPEED = 10', 'const SPEED = ' + process.env.SPEED); return cp.call(this, src, f) }
const { play, createBook } = require(R + 'mem/game.js'), { mock } = require(R + 'story-page/kit.js'), { rest } = require(R + 'mem/allow.js')
let n = 0
const mute = () => { const user = 'mute' + process.pid + (n += 1); return { user, serve: (r) => { if (!r.url.startsWith('/api/play/check/run/')) return false; const a = mock.call(user, r.method, r.url, Object.fromEntries(Object.entries(r.data || {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))), d = a && a.data, run = d && (d.run || d); if (run && run.echo) run.echo = []; r.success(a); return true } } }
const W = { said: () => ({}), mute, still: () => ({ reduced: true }) }
;(async () => { for (let i = 0; i < Number(times || 1); i++) { const b = createBook(), left = rest(await play(style, b, undefined, { ...W[way](), late: Number(late), at: (w, name) => (process.env.DWELL && name === 'last' ? new Promise((r) => setTimeout(r, Number(process.env.DWELL))) : undefined) }))
  const m = Object.fromEntries([...b.marks].map(([k, v]) => [k, +(v.bytes / 1048576).toFixed(1)]))
  console.log(JSON.stringify({ style, way, late, peak: +b.peak.mb.toFixed(1), at: b.peak.at, m, left: left.length, used: b.used.length }))
  if (process.env.LIST) { const pp = b.marks.get('passport'); if (pp) for (const x of pp.list) console.log('   ', x.mb, x.what, x.size, x.by) } }
  process.exit(0) })()
