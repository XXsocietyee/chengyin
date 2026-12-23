'use strict'
const fs = require('fs'), path = require('path'), { readTree } = require('./env')
const COMP = { die: 'run-die', duel: 'run-duel', open: 'run-open', points: 'run-points', win: 'run-win', ball: 'run-ball', feel: 'run-feel' }
/* files：先认内存里的（假件），没有再去盘上按需读，这样组件引用公共模块也能装上 */
function lazy(root, mem) {
  const c = mem ? { ...mem } : readRel(root), read = k => { if (typeof k !== 'string') return undefined; if (k in c) return c[k]; const p = path.join(root, k); if (/\.(js|json|wxml|wxss|wxs)$/.test(k) && fs.existsSync(p) && fs.statSync(p).isFile()) return c[k] = fs.readFileSync(p, 'utf8'); return undefined }
  return new Proxy(c, { has: (t, k) => read(k) !== undefined, get: (t, k) => read(k) })
}
const readRel = root => { const o = {}, t = readTree(path.join(root, 'pages/playrun')); for (const k in t) o['pages/playrun/' + k] = t[k]; return o }
function make({ xcx, fake, repo }) {
  const mem = fake ? require('../fixtures').build(fake) : null, files = lazy(xcx, mem), P = 'pages/playrun/', B = P + 'components/'
  return { files, mem, xcx, repo, P, B, COMP, keys: () => Object.keys(files).filter(k => k.startsWith(P)), comp: a => B + COMP[a], has: a => a === 'haptic' ? (P + 'core/haptic.js') in files : (B + COMP[a] + '/index.js') in files, engine: a => (B + COMP[a] + '/engine/' + (a === 'win' ? 'win' : a) + '.js') in files }
}
const row = (item, res, ev) => ({ item, res, ev: String(ev == null ? '' : ev) }), ok = (i, c, e) => row(i, c ? '过' : '没过', e), un = (i, e) => row(i, '未验', e), miss = (i, e) => row(i, '缺文件', e)
module.exports = { make, COMP, ok, un, miss, row, readTree }
