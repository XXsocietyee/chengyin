'use strict'
// 开局掷完到分点。假服务器是 run-duel/demo.js 那一台，分好的数它不收，这里只看画面
const { one, createServer } = require('../../../../../chengyinhub-xcx/pages/playrun/components/run-duel/demo.js')
const { PET_BASE } = require('../../../../../chengyinhub-xcx/pages/playrun/skins/assets-manifest.js')
const assets = { [PET_BASE]: '/__pets/' }, tuneSuggest = (r) => { if (r && r.start && !r.suggest) { const N = r.start.base, q = Math.round(N * 0.25), v = { hp: q, luck: q, sta: N - 2 * q }; while (v.sta > 10) { v.sta--; if (v.hp < 5) v.hp++; else v.luck++ } r.suggest = v; r.caps = { hp: 5, sta: 10, luck: 5 }; r.enabled = true } return r }
const duel = (n) => { const s = one({ kind: 'first', dice: [n] }); return { component: true, assets, props: (q) => ({ duel: tuneSuggest(s.props(q).run), kind: 'first' }) } }
module.exports = { createServer, tuneSuggest, scenes: Object.fromEntries([3, 8, 14, 16, 20].map((n) => ['p' + n, duel(n)])) }
