'use strict'
// 每个状态的假数据。一局状态的形状照 contract/dice-run/samples.json 的「没心了」「没体力了」，只留用得到的字段。
const base = (o) => ({ v: 1, enabled: true, sessionId: '9000001', stateVersion: 3, pet: 'peng', phase: 'PLAY', canRoll: '', stat: { hp: 4, sta: 6, luck: 2 }, caps: { hp: 5, sta: 10, luck: 5 }, zero: [], heals: { hp: 0, sta: 0 }, healTo: { hp: 2, sta: 3, hits: 3, ball: { hits: 60, n: 1, wait: 12 } }, ...o })
const RUN = {
  hp: base({ stat: { hp: 0, sta: 9, luck: 4 }, zero: ['hp'] }),
  sta: base({ stateVersion: 5, stat: { hp: 1, sta: 0, luck: 2 }, zero: ['sta'] }),
  all: base({ stateVersion: 8, stat: { hp: 0, sta: 0, luck: 0 }, zero: ['hp', 'sta'], heals: { hp: 1, sta: 2 } }),
  old: base({ stat: { hp: 0, sta: 9, luck: 4 }, zero: ['hp'], healTo: { hp: 2, sta: 3, hits: 3 } }),   // 还不认新玩法的后端
  oldAll: base({ stateVersion: 8, stat: { hp: 0, sta: 0, luck: 0 }, zero: ['hp', 'sta'], heals: { hp: 1, sta: 2 }, healTo: { hp: 2, sta: 3, hits: 3 } }),
  off: { v: 1, enabled: false },
}
/** 服务器收到 heal 以后回的那一份（只给 demo 和测试用） */
function reply(run, payload) {
  const list = payload.what === 'all' ? ['hp', 'sta'] : [payload.what], seq = list.reduce((a, k) => a + run.heals[k], 0)
  if (seq !== payload.seq) return run   // 已经补过了，原样回
  const r = JSON.parse(JSON.stringify(run)); r.stateVersion++
  list.forEach((k) => { r.heals[k]++; r.stat[k] = payload.ball ? r.stat[k] + r.healTo.ball.n : Math.max(r.stat[k], r.healTo[k]) }); r.zero = r.zero.filter((k) => list.indexOf(k) < 0)
  return r
}
const STATES = [
  { name: '没心了', props: { run: RUN.hp } }, { name: '没体力了', props: { run: RUN.sta } }, { name: '两样都没了', props: { run: RUN.all } },
  { name: '旧后端', props: { run: RUN.old } }, { name: '旧后端两样', props: { run: RUN.oldAll } }, { name: '减弱动态', props: { run: RUN.hp, reduced: true } },
  { name: '答错过三次的球', props: { run: RUN.hp, data: { marks: { bad: 3, ok: 0.5 } } } }, { name: '没开掷骰', props: { run: RUN.off } },
]
/** 给 scripts/dice-shot 用：真组件，没有宠物。shake 是摇几毫秒，手机的读数 20 毫秒一条 */
const wx = { getPrivacySetting: (o) => o.success({ needAuthorization: false }) }
// 数满就停止监听。tryShake 会跟着停，不向已释放的监听器继续发读数。
const finish = [{ call: ['tryShake', 13000, 2.5] }, { wait: 13000 }, { expect: 'act', type: 'heal' }]
/* 模拟的手：一秒来回三趟半，方向慢慢变，手歇一下再来 */
const hand = (i, a) => { const t = i / 50, on = t % 3 < 2.4 ? 1 : 0, s = Math.sin(t * 22) * a * on, th = t * 0.9; return { x: Math.cos(th) * s, y: 0.8 + Math.sin(th) * s * 0.8, z: 0.5 } }
let beat = 0
const shake = (ms) => Array.from({ length: ms / 20 }, () => [{ emit: ['AccelerometerChange', hand(beat++, 1.7)] }, { wait: 20 }]).flat()
const still = { emit: ['AccelerometerChange', { x: 0, y: 0.8, z: 0.5 }] }
const scene = (run, steps, data) => ({ component: true, wx, props: { run, data: data || {}, petName: '阿蓬' }, steps: [{ wait: 100 }, still].concat(steps) })
const rest = [{ wait: 2100 }, { shot: '开场' }], from = { x: 120, y: 420 }
const scenes = {
  HP归零: scene(RUN.hp, rest), 体力归零: scene(RUN.sta, rest), 两样都没了: scene(RUN.all, rest), 旧后端两样: scene(RUN.oldAll, rest),
  答错过的球: scene(RUN.hp, [{ wait: 900 }, { shot: '缺口' }], { from, marks: { bad: 3, ok: 0.5 } }), 接着数: scene(RUN.hp, rest, { kept: { at: '9000001:hp:0', left: 7 } }),
  摇着: scene(RUN.hp, [...shake(7000), { shot: '摇着' }], { from }),
  补上: scene(RUN.hp, [...finish, { wait: 300 }, { server: (run, act) => reply(run, act.payload) }, { wait: 300 }, { shot: '补上' }], { from, kept: { at: '9000001:hp:0', left: 9 } }),
  没连上: scene(RUN.sta, [...finish, { shot: '等' }], { from, kept: { at: '9000001:sta:0', left: 5 } }),
  摇不了: { ...scene(RUN.hp, []), wx: { getPrivacySetting: (o) => o.success({ needAuthorization: false }) }, steps: [{ wait: 5400 }, { shot: '说清楚' }] },
}
module.exports = { RUN, STATES, reply, scenes, hand }
