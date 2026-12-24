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
/** 给 scripts/dice-shot 用：真组件，没有宠物 */
const scene = (run, shots, data) => ({ component: true, props: { run, data: data || {}, petName: '阿蓬' }, steps: shots.flatMap(([ms, shot]) => [{ wait: ms }, { shot }]) })
const back = (stat) => (run) => ({ ...run, stateVersion: 99, stat: { ...run.stat, ...stat }, zero: [], heals: { hp: 9, sta: 9 } })
const scenes = {
  HP归零: scene(RUN.hp, [[1500, '恢复球'], [2500, '撞到']]), 体力归零: scene(RUN.sta, [[3000, '撞到']]), 两样都没了: scene(RUN.all, [[3000, '撞到']]), 答错过的球: scene(RUN.hp, [[900, '缺口']], { from: { x: 120, y: 420 }, marks: { bad: 3, ok: 0.5 } }),
  补回来: { component: true, props: { run: RUN.one, petName: '阿蓬' }, steps: [{ wait: 12000 }, { server: back({ hp: 1 }) }, { wait: 500 }, { shot: '好了' }] },
}
module.exports = { RUN, STATES, reply, scenes }
