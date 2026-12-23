'use strict'
// 十四个小游戏 × 五只宠物，真的宠物模式组件（借 run-pet-mode 自己测试里会玩、不会玩的两种手）。
// 每个：赢、输、玩到一半退出（组件里的 ✕、返回键）、减弱动态；收掉以后画布、图、定时器都要放掉；画面上的字不许有剧情和地点。
const path = require('node:path'), fs = require('node:fs')
const X = path.join(path.resolve(process.env.ROOT), 'chengyinhub-xcx'), DIR = path.join(X, 'pages/playrun/components/run-pet-mode')
const { createEnv } = require(path.join(X, 'tests/playrun/pet/lib/host.js'))
// 那两份测试没有导出，照原文把几个常量取出来
function grab(file, want) {
  const vm = require('node:vm'), Mod = require('node:module'), req = Mod.createRequire(file), src = fs.readFileSync(file, 'utf8')
  const until = file.endsWith('mode.test.js') ? src.indexOf('const rows = []') : src.indexOf('const seedFor')
  return vm.runInThisContext('(function(require,module,process){' + src.slice(0, until) + '\nreturn {' + want.join(',') + '}})', { filename: file })(req, { exports: {} }, { argv: [], env: {}, exit() {} })
}
const A = grab(path.join(DIR, 'test/mode.test.js'), ['LEG', 'BOT']), B = grab(path.join(DIR, 'test/extra-demo.js'), ['GOOD', 'POOR']), LEG = Object.assign({}, require(path.join(DIR, 'test/extra-demo.js')).LEG, A.LEG)
const hand = (id, win) => (A.BOT[id] ? A.BOT[id][win ? 'win' : 'lose'] : (win ? B.GOOD : B.POOR)[id])
const PETS = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' }, SECRET = ['某某书店', '她在雨里等了一夜', '答案是灯']
const RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], items: [] }
function open(play, pet, reduced, seed) {
  const e = createEnv({ root: X }); const i = e.make('pages/playrun/components/run-pet-mode/index', { show: true, look: 'paper', pet, reduced, run: Object.assign({ pet, road: { now: 3, name: SECRET[0] }, say: { mid: SECRET[1] } }, RUN), data: { leg: Object.assign({ play, stop: 3, m: 0, m0: 300, arrived: true, got: true, carry: 'card', name: SECRET[0], hint: SECRET[2] }, LEG[play]), place: SECRET[0], anchor: { ch: 1, y: 42 }, seed, art: { base: 'x/' } } })
  const said = [], tell = i.self.tell; i.self.tell = function (m, a, ...r) { if (m === 'say') said.push(String(a)); return tell.call(this, m, a, ...r) }
  return { e, i, said }
}
const cls = (x, c) => x.i.find((n) => String(n.at.class || '').split(/\s+/).includes(c))
async function begin(x) { await x.e.clock.wait(1500); x.i.self.start(); await x.e.clock.wait(60); if (!x.i.self.gs) throw new Error('没开起来') }
const words = (x) => x.i.text() + '|' + x.said.join('|') + '|' + x.i.find((n) => n.at['aria-label']).map((n) => n.at['aria-label']).join('|')
function look(x, pet, bag) { const t = words(x); for (const s of SECRET) if (t.includes(s)) bag.add('出现剧情或地点：' + s); for (const [k, n] of Object.entries(PETS)) if (k !== pet && t.includes(n)) bag.add('出现别只的名字：' + n) }
async function play(x, bot, pet, bag, max = 5000) {
  const m = {}, s0 = x.i.self; let n = 0
  while (s0.gs && n++ < max) { const s = s0.gs, v = s0.g.view(s); for (const ev of [].concat(bot(s, v, m) || [])) { if (ev.type === 'pick') s0.tapOption({ currentTarget: { dataset: { i: ev.i } } }); else if (ev.type === 'btn') s0.tapBtn(); else if (ev.type === 'hold') (ev.on ? s0.holdOn() : s0.holdOff()); else s0.feed(ev.type, ev) ; if (!s0.gs) break } if (n % 20 === 0) look(x, pet, bag); await x.e.clock.tick(32) }
  if (s0.gs) throw new Error('玩不完 st=' + s0.gs.st)
}
function freed(x) {
  const out = [], big = x.e.canvases.filter((c) => c.width > 1 && c.height > 1)
  if (x.e.clock.count()) out.push('定时器还有 ' + x.e.clock.count()); const g = x.e.gone(); if (g.rafs) out.push('动画循环 ' + g.rafs); return { out, big, img: g.images }
}
const mb = (l) => l.reduce((a, c) => a + c.width * c.height * 4 / 1048576, 0)
let leak = 0, leakN = 0   // 一局下来丢掉没缩小的离屏画布，最多多少
let bad = 0; const row = (name, r) => { if (r) bad += 1; console.log((r ? '坏　' : '好　') + name + (r ? '\n      ' + r : '')) }
;(async () => {
  const ids = Object.keys(LEG).filter((id, k) => { const [a, b] = (process.env.PART || '1/1').split('/').map(Number); return k % b === a - 1 }), pets = Object.keys(PETS)
  for (const id of ids) for (const [k, pet] of pets.entries()) for (const reduced of k ? [k % 2 === 0] : [false, true]) {
    const name = id + ' ' + PETS[pet] + (reduced ? ' 减弱动态' : ''), bag = new Set(); let why = ''
    try {
      for (const win of [true, false]) {
        const bot = hand(id, win); if (!bot) continue; let x, end, seed = 5
        for (; seed < 40; seed++) { x = open(id, pet, reduced, seed); await begin(x); await play(x, bot, pet, bag); await x.e.clock.wait(1300); end = x.i.self.data.end; if (!end) throw new Error('没有收场那一屏'); if (end.win === win || !/^(dice|d20)$/.test(id)) break; x.i.destroy() }
        if (end.win !== win && !/watch|ask/.test(id)) throw new Error((win ? '该赢没赢' : '该输没输')); look(x, pet, bag)
        const acts = x.i.events.filter((q) => q.n === 'act' && q.d.type === 'pet.play'); if (acts.length !== (end.win ? 1 : 0)) throw new Error('pet.play 发了 ' + acts.length)
        const b = cls(x, 'rm__btn'); if (b.length !== 2) throw new Error('收场没有两个按钮'); x.i.tap(b[0]); await x.e.clock.wait(100); if (!x.i.self.gs) throw new Error('再来没开始'); if (!x.i.self.back()) throw new Error('玩着按返回没回去')
        if (x.i.events.filter((q) => q.n === 'done').length !== 1) throw new Error('done 不是一次'); x.i.props({ show: false }); await x.e.clock.wait(50); const f = freed(x); if (f.out.length) throw new Error(f.out.join()); x.i.destroy(); await x.e.clock.wait(50); const g = freed(x); if (g.big.length) leak = Math.max(leak, mb(g.big)), leakN = Math.max(leakN, g.big.length); if (g.img) throw new Error('图没放 ' + g.img); if (x.e.errors.length) throw x.e.errors[0]
      }
      const y = open(id, pet, reduced, 5); await begin(y); await y.e.clock.wait(900); if (y.i.self.gs) y.i.tap(cls(y, 'rm__quit')[0]); await y.e.clock.wait(200); if (y.i.self.gs) throw new Error('✕ 退不出'); if (y.i.self.data.face !== 'arrive') throw new Error('退出后不在到站那一屏 ' + y.i.self.data.face); y.i.self.start(); if (!y.i.self.gs) throw new Error('退出后不能再开'); y.i.destroy(); const g = freed(y); if (g.out.length || g.img) throw new Error('半路走掉没放干净 ' + g.out + ' 图 ' + g.img); if (y.e.errors.length) throw y.e.errors[0]
    } catch (e) { why = String(e.message).split('\n')[0] + (process.env.V ? e.stack : '') }
    if (leakN) { bag.add('走掉以后还有 ' + leakN + ' 块离屏画布没缩小，约 ' + leak.toFixed(1) + ' MB'); leak = leakN = 0 }
    row(name, [why, ...bag].filter(Boolean).join('；'))
  }
  console.log(bad ? '—— ' + bad + ' 条不对' : '—— 全过'); process.exit(bad ? 1 : 0)
})()
