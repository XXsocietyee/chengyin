'use strict'
const { ok, miss } = require('../lib/ctx'), st = require('./10-static')
exports.meta = { id: 12, area: [], title: '旧主题', basis: '任务书第 12 条「不碰 pages/play、app.json」；RULES 第 3 节公用文件只有 M0 改' }
const RE = /^chengyinhub-xcx\/(pages\/play\/|app\.(json|js|wxss)$|custom-tab-bar\/|utils\/|behaviors\/|components\/)/
exports.run = async ctx => { if (ctx.mem) { const l = (ctx.changed || []).filter(f => RE.test(f)); return [ok('不碰 pages/play 和 app.json', !l.length, l[0] || '假件')] } const bs = st.branches(ctx.repo); if (!bs.length) return [miss('不碰 pages/play 和 app.json', '远端还没有本组分支')]; const h = bs.flatMap(b => st.changed(ctx.repo, b).filter(f => RE.test(f)).map(f => b.split('/').pop() + '：' + f)); return [ok('不碰 pages/play 和 app.json', !h.length, h.slice(0, 4).join('、') || bs.length + ' 个分支')] }
