/* 每个状态的假数据。steps 按先后一条条塞给 data。只有这里的数字是编的。 */
const ev = (id, type, k, from, to, at) => ({ id, type, k, from, to, at });
const scene = (event, at) => ({ at, mount(env) {
  const { makePlayer } = require('./engine/player.js'), { tone } = require('./engine/tone.js'), k = env.W / 390, cv = env.canvas(env.W, env.H, 0, 0), no = () => {}; cv.width = env.W * 2; cv.height = env.H * 2;
  const out = { row: no, icon: no, last: no, bye: no, hit: no, dim: no, feel: no, done: no, close: no, open: (b, cb) => { cv.style.left = b.x * k + 'px'; cv.style.top = b.y * k + 'px'; cv.style.width = b.w * k + 'px'; cv.style.height = b.h * k + 'px'; cv.width = b.w * k * 2; cv.height = b.h * k * 2; cb({ ctx: cv.getContext('2d'), px: k * 2 }); } };
  const p = makePlayer({ clock: env.clock, out, view: { H: env.H / k, right: 106, top: 63 }, skin: tone(env.look, env.pal), reduced: env.reduced }); p.set({ show: true }); p.push(event); return { free: () => p.free() };
} });
/* 真组件：顶上那颗心配数字。lose 扣到 n，gain 加到 n */
const PAL = { paper: 'yellow' }, real = (event, steps, more) => ({ component: true, props: ({ look }) => ({ pal: PAL[look] || 'default', run: { caps: { hp: 5 } }, data: { event, ...more } }), steps });
module.exports = {
  looks: ['stardust', 'paper', 'survival', 'cyber'], pals: ['default', 'red', 'yellow', 'blue', 'white'],
  states: {
    掉一颗心: [{ event: ev('a1', 'lose', 'hp', 3, 2) }],
    掉到只剩一颗: [{ event: ev('b1', 'lose', 'hp', 2, 1) }],
    只剩一颗: [{ event: ev('c1', 'last', 'hp', 1, 1) }],
    只剩一颗又做完了: [{ event: ev('d1', 'last', 'hp', 1, 1) }, { event: ev('d1', 'last', 'hp', 1, 1), over: true }],
    掉光: [{ event: ev('e1', 'lose', 'hp', 1, 0) }],
    连掉两颗: [{ event: ev('f1', 'lose', 'hp', 3, 2) }, { event: ev('f2', 'lose', 'hp', 2, 1) }],
    得一颗星: [{ event: ev('g1', 'gain', 'luck', 2, 3) }],
    星已经满了: [{ event: ev('h1', 'gain', 'luck', 5, 5) }],
    心回来: [{ event: ev('i1', 'gain', 'hp', 0, 2) }],
    体力回来: [{ event: ev('j1', 'gain', 'sta', 0, 3) }],
    掷出二十: [{ event: ev('k1', 'nova') }],
    同一件来两次: [{ event: ev('l1', 'lose', 'hp', 4, 3) }, { event: ev('l1', 'lose', 'hp', 4, 3) }]
  },
  /* 给 scripts/dice-shot 用：只有画布那一层，上面那排图标是普通视图，不在里面 */
  scenes: {
    HP扣一点: real(ev('h1', 'lose', 'hp', 5, 4), [{ wait: 200 }, { shot: '平时' }, { wait: 280 }, { shot: '扣一点中间' }, { wait: 420 }, { shot: '碎开' }]),
    HP只剩1: real(ev('h2', 'last', 'hp', 1, 1), [{ wait: 620 + 150 }, { shot: '只剩1' }]),
    HP加回来: real(ev('h3', 'gain', 'hp', 2, 3), [{ wait: 1120 }, { shot: '拼好飞回' }, { wait: 260 }, { shot: '加回来中间' }, { wait: 700 }, { shot: '加完' }]),
    HP浅底: real(ev('h4', 'lose', 'hp', 3, 2), [{ wait: 480 }, { shot: '浅底扣一点' }], { bg: '#fff8ea', tint: '#2a2420' }),
    lose: scene(ev('s1', 'lose', 'hp', 3, 2), [350, 600, 900]), gain: scene(ev('s2', 'gain', 'luck', 2, 3), [200, 500]), nova: scene(ev('s3', 'nova'), [300]) }
};
