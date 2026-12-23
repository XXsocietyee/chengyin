'use strict'
const { ok, un, miss, COMP } = require('../lib/ctx'), { strip } = require('./10-static'), P = require('../lib/play'), { phone } = require('../lib/env'), M = P.M, O = require('./05-open-points'), Bl = require('./06-ball')
exports.meta = { id: 13, area: Object.keys(COMP), title: '宠物不写死', basis: 'RULES 第 8 节 4「不许写死阿蓬的图和名字；台词里的名字用变量」；接口第 6 节' }
const ALL = Object.values(P.NAMES)
exports.run = async ctx => {
  const js = ctx.keys().filter(k => /components\/run-(die|duel|open|points|win|ball|feel)\//.test(k) && !/\/(test|stub)\/|demo\.js$/.test(k)); if (!js.length) return [miss('没有写死的名字', '还没有本组文件')]; const o = [], h = []
  for (const k of js) strip(ctx.files[k]).split('\n').forEach((s, i) => { const at = k.split('/').slice(3).join('/') + ':' + (i + 1); if (ALL.every(x => s.includes(x))) return; /* 五个都在的是名字表，不算写死 */ if (/阿蓬/.test(s) && !/petName|value\s*:/.test(s)) h.push(at); else if (/['"`/]peng['"`/]/.test(s.replace(/(value\s*:|\|\||\?\?|=|DEFAULT\w*\s*:)\s*['"]peng['"]/g, ''))) h.push(at) }); o.push(ok('产品代码里没有写死的「阿蓬」/ peng', !h.length, h.slice(0, 5).join('、') || js.length + ' 个文件，默认值除外'))
  const bad = []; let said = 0
  for (const pet in P.NAMES) { const nm = P.NAMES[pet], see = (w, s) => { ALL.forEach(x => { if (x !== nm && s.includes(x)) bad.push(`${w}：选的是${nm}，出现了${x}`) }); if (s.includes(nm)) said++ }, txt = q => M.text(q.h.render()) + q.h.nodes(() => true).map(n => n.attrs['aria-label'] || '').join() + JSON.stringify(q.host.petLog.filter(l => l[0] === 'say'))
    if (ctx.has('duel')) { const q = await P.duel(ctx.files, 'mid', { reduced: true, enter: 500, sv: { n: 7, pet, pts: { hp: 2, sta: 8, luck: 3 } }, choose: 'no' }); see('较量', txt(q) + (q.askNodes || []).join()); q.h.detach() }
    for (const c of ['open', 'win', 'ball']) if (ctx.has(c)) { const host = phone(ctx.files), sv = new P.Server('start', { n: 3, pet }); sv.act({ type: 'start' }); const run = c === 'ball' ? { ...P.S['没心了'], pet } : sv.view(), hh = host.mount(P.D + COMP[c], { show: true, look: 'paper', pal: 'default', run, result: run, reduced: false, data: { kind: 'start', at: 'start', say: run.say, zero: ['hp'] }, geo: O.geo, pet, petName: nm }); let s = ''; for (let i = 0; i < 12; i++) { await host.clock.run(300); s += txt({ h: hh, host }) } see(COMP[c], s); hh.detach() } }
  return o.concat(ok('五个宠物各换一遍，名字跟着变', !bad.length, [...new Set(bad)].slice(0, 3).join('；') || (said ? `读到本名 ${said} 次，没有串名` : '画面上没用到名字，也没有串名')))
}
