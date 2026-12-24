'use strict'
const { one, createServer } = require('../../../../../chengyinhub-xcx/pages/playrun/components/run-duel/demo.js')
const { RUN } = require('../../../../../chengyinhub-xcx/pages/playrun/components/run-ball/demo.js')
const { PET_BASE } = require('../../../../../chengyinhub-xcx/pages/playrun/skins/assets-manifest.js')
const assets = { [PET_BASE]: '/__pets/' }
const duel = (c) => { const s = one(c); return { component: true, assets, props: (q) => ({ duel: s.props(q).run, kind: c.kind }) } }
module.exports = { createServer, scenes: {
  start: duel({ kind: 'first', dice: [15] }), start4: duel({ kind: 'first', dice: [4] }), start20: duel({ kind: 'first', dice: [20] }), ...Object.fromEntries([1, 7, 14].map((n) => ['start' + n, duel({ kind: 'first', dice: [n] })])),
  mid: duel({ kind: 'mid', dice: [7], stat: { hp: 5, sta: 9, luck: 4 }, deeds: [], clue: false, say: '砸到我了！要不要看看写的什么？' }), mid18: duel({ kind: 'mid', dice: [18], stat: { hp: 5, sta: 9, luck: 4 }, deeds: [], clue: false }),
  hp: { component: true, assets, props: { ball: RUN.hp } }, sta: { component: true, assets, props: { ball: RUN.sta } },
} }
