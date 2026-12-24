'use strict'
// 每个状态的假数据。一局状态的形状照 contract/dice-run/samples.json 的「没心了」「没体力了」，只留用得到的字段。
const base = (o) => ({ v: 1, enabled: true, sessionId: '9000001', stateVersion: 3, pet: 'peng', phase: 'PLAY', canRoll: '', stat: { hp: 4, sta: 6, luck: 2 }, caps: { hp: 5, sta: 10, luck: 5 }, zero: [], heals: { hp: 0, sta: 0 }, healTo: { hp: 2, sta: 3, hits: 3 }, ...o })
const RUN = {
  hp: base({ stat: { hp: 0, sta: 9, luck: 4 }, zero: ['hp'] }),
  sta: base({ stateVersion: 5, stat: { hp: 1, sta: 0, luck: 2 }, zero: ['sta'] }),
  all: base({ stateVersion: 8, stat: { hp: 0, sta: 0, luck: 0 }, zero: ['hp', 'sta'], heals: { hp: 1, sta: 2 } }),
  max: base({ stateVersion: 9, stat: { hp: 0, sta: 0, luck: 0 }, zero: ['hp', 'sta'], healTo: { hp: 5, sta: 5, hits: 6 } }),
  one: base({ stat: { hp: 0, sta: 9, luck: 0 }, zero: ['hp'], healTo: { hp: 1, sta: 1, hits: 1 } }),
  off: { v: 1, enabled: false },
}
/** 服务器收到 heal 以后回的那一份（只给 demo 和测试用） */
function reply(run, payload) {
  const list = payload.what === 'all' ? ['hp', 'sta'] : [payload.what], seq = list.reduce((a, k) => a + run.heals[k], 0)
  if (seq !== payload.seq) return run   // 已经补过了，原样回
  const r = JSON.parse(JSON.stringify(run)); r.stateVersion++
  list.forEach((k) => { r.heals[k]++; r.stat[k] = Math.max(r.stat[k], r.healTo[k]) }); r.zero = r.zero.filter((k) => list.indexOf(k) < 0)
  return r
}
const STATES = [
  { name: '没心了', props: { run: RUN.hp } }, { name: '没体力了', props: { run: RUN.sta } }, { name: '两样都没了', props: { run: RUN.all } },
  { name: '填到最满', props: { run: RUN.max } }, { name: '一颗一下', props: { run: RUN.one } }, { name: '减弱动态', props: { run: RUN.hp, reduced: true } },
  { name: '答错过三次的球', props: { run: RUN.hp, data: { marks: { bad: 3, ok: 0.5 } } } }, { name: '没开掷骰', props: { run: RUN.off } },
]
/** 给 scripts/dice-shot 用：只有画布那一层，宠物和气泡不画 */
const scene = (run, at, data) => ({ at, mount(env) {
  const F = require('./engine/fields.js'), { layout } = require('./engine/layout.js'), { createGame } = require('./engine/game.js'), { createPainter } = require('./engine/draw.js'), { tone } = require('./engine/tone.js')
  const job = F.job(run), lay = layout(env.W, env.H, env.dpr, job, data), cv = env.canvas(env.W, lay.canvas.height, 0, lay.canvas.top); cv.width = lay.canvas.pw; cv.height = lay.canvas.ph
  const g = createGame({ job, lay, seed: 3, reduced: env.reduced, emit() {} }), paint = createPainter({ ctx: cv.getContext('2d'), lay, skin: tone(env.look, env.pal), marks: data && data.marks }); let last = env.clock.now(), id = 0
  const loop = () => { const t = env.clock.now(); g.tick(t - last); last = t; paint(g.view()); id = env.clock.raf(loop) }; loop()
  return { free() { env.clock.caf(id); g.free() } }
} })
const scenes = { hp: scene(RUN.hp, [700, 3000]), sta: scene(RUN.sta, [3000]), all: scene(RUN.all, [3000]), from: scene(RUN.hp, [200], { from: { x: 120, y: 420 }, marks: { bad: 3, ok: 0.5 } }) }
/* 真组件，连气泡一起 */
scenes.HP归零 = { component: true, props: { run: RUN.hp, petName: '阿蓬' }, steps: [{ wait: 1500 }, { shot: '恢复球' }] }
module.exports = { RUN, STATES, reply, scenes }
